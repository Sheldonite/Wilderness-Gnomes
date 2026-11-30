const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');
const market = require('../artifacts/ability-tests/game/core/MarketProfile.js');

const mainSource = fs.readFileSync(path.join(__dirname, '../electron/main.cjs'), 'utf8');
const savesSource = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/desktop/saves.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS }
}).outputText;
const walletKey = market.MARKET_STORAGE_KEY;

async function electronFixture(t, fetch) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'wilderness-gnomes-tests-'));
  t.after(() => fs.rmSync(profile, { recursive: true, force: true }));
  const dist = path.join(profile, 'dist');
  fs.mkdirSync(dist);
  fs.writeFileSync(path.join(dist, 'index.html'), 'Built-in game');
  const handlers = new Map();
  const messages = [];
  const loaded = [];
  class BrowserWindow {
    webContents = {
      setWindowOpenHandler() {},
      send: (channel, message) => messages.push({ channel, ...message })
    };
    once() {}
    isDestroyed() { return false; }
    async loadFile(file) {
      if (!fs.existsSync(file)) throw new Error('Page missing');
      loaded.push(file);
    }
  }
  const stub = {
    app: { getPath: () => profile, getVersion: () => '0.0.0', whenReady: async () => {}, on() {} },
    BrowserWindow,
    ipcMain: { on: (name, fn) => handlers.set(name, fn), handle: (name, fn) => handlers.set(name, fn) }
  };
  vm.runInNewContext(mainSource, {
    require: id => id === 'electron' ? stub : require(id),
    __dirname: path.join(profile, 'electron'),
    process: { pid: process.pid, env: {} },
    Buffer,
    fetch
  });
  await Promise.resolve();
  const invoke = (channel, ...args) => handlers.get(channel)({}, ...args);
  const sendSync = (channel, ...args) => {
    const event = {};
    handlers.get(channel)(event, ...args);
    return event.returnValue;
  };
  return { profile, dist, loaded, messages, invoke, sendSync };
}

function saveDocument(keys) {
  return JSON.stringify({ entries: keys });
}

test('desktop recovers a malformed wallet, retries the mirror, and persists deletion', async t => {
  const { profile, invoke, sendSync } = await electronFixture(t);
  const saves = path.join(profile, 'saves');
  const primary = path.join(saves, 'progress.json');
  const previous = path.join(saves, 'progress.previous.json');
  const malformed = '{invalid market profile';
  const good = JSON.stringify({ ...market.emptyMarketProfile(), gold: 84 });
  fs.mkdirSync(saves);
  fs.writeFileSync(primary, '{"entries":null}');
  fs.writeFileSync(previous, saveDocument({ [walletKey]: good }));
  assert.equal(sendSync('saves:load')[walletKey], good);
  fs.writeFileSync(primary, saveDocument({ [walletKey]: malformed }));

  const data = new Map([[walletKey, malformed]]);
  const localStorage = {
    get length() { return data.size; },
    key: index => [...data.keys()][index],
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value)
  };
  const timers = [];
  const listeners = new Map();
  const exports = {};
  let writes = 0;
  const window = {
    desktop: {
      loadSaves: () => sendSync('saves:load'),
      loadPreviousSaves: () => sendSync('saves:load-previous'),
      storeSaves: async (...args) => ++writes === 1 ? false : invoke('saves:store', ...args),
      storeSavesSync: (...args) => sendSync('saves:store-sync', ...args)
    },
    addEventListener: (name, fn) => listeners.set(name, fn)
  };
  const runSavesModule = () => vm.runInNewContext(savesSource, {
    exports, localStorage, window,
    require: () => market,
    setInterval: fn => timers.push(fn)
  });
  runSavesModule();
  assert.equal(data.get(walletKey), good);
  assert.equal(data.get(market.MARKET_CORRUPT_BACKUP_KEY), malformed);
  exports.mirrorDesktopSaves();
  await new Promise(resolve => setImmediate(resolve));
  await timers[0]();
  assert.equal(writes, 2);
  assert.equal(JSON.parse(fs.readFileSync(primary)).entries[walletKey], good);
  assert.equal(JSON.parse(fs.readFileSync(previous)).entries[walletKey], good);

  data.clear();
  listeners.get('beforeunload')();
  assert.deepEqual(Object.keys(sendSync('saves:load')), []);
  runSavesModule();
  assert.equal(data.has(walletKey), false);
});

function bundledFile(path, contents) {
  return { path, size: Buffer.byteLength(contents), sha256: createHash('sha256').update(contents).digest('hex') };
}

test('desktop stages updates, recovers corrupt cached assets, and rolls back failed navigation', async t => {
  const files = new Map([['index.html', 'Downloaded game'], ['assets/map.png', 'Valid map']]);
  const manifest = { commit: 'first-download', files: [...files].map(([file, contents]) => bundledFile(file, contents)) };
  const requests = [];
  const { profile, dist, loaded, messages, invoke } = await electronFixture(t, async url => {
    const requested = new URL(url).pathname.split('/Wilderness-Gnomes/')[1];
    requests.push(requested);
    if (requested === 'bundle-manifest.json') return { ok: true, json: async () => manifest };
    assert.ok(files.has(requested));
    return { ok: true, arrayBuffer: async () => Buffer.from(files.get(requested)) };
  });
  fs.mkdirSync(path.join(dist, 'assets'));
  fs.writeFileSync(path.join(dist, 'assets/map.png'), 'Corrupt map');
  fs.writeFileSync(path.join(dist, 'bundle-manifest.json'), JSON.stringify({ commit: 'built-in', files: manifest.files }));
  const bundles = path.join(profile, 'bundles');
  const pointer = path.join(bundles, 'current.json');
  const first = path.join(bundles, manifest.commit);
  await invoke('bundle:check');
  await invoke('bundle:download');
  assert.ok(requests.includes('assets/map.png'));
  assert.equal(messages.at(-1).status, 'ready');
  assert.equal(loaded.length, 1);
  assert.equal(fs.existsSync(pointer), false);
  await invoke('bundle:apply');
  assert.equal(loaded.at(-1), path.join(first, 'index.html'));
  assert.equal(JSON.parse(fs.readFileSync(pointer)).commit, manifest.commit);

  manifest.commit = 'second-download';
  const second = path.join(bundles, manifest.commit);
  await invoke('bundle:check');
  await invoke('bundle:download');
  assert.equal(loaded.at(-1), path.join(first, 'index.html'));
  assert.equal(fs.existsSync(path.join(first, 'assets/map.png')), true);
  fs.unlinkSync(path.join(second, 'index.html'));
  await invoke('bundle:apply');
  assert.equal(messages.at(-1).status, 'error');
  assert.equal(loaded.at(-1), path.join(first, 'index.html'));
  assert.equal(JSON.parse(fs.readFileSync(pointer)).commit, 'first-download');

  await invoke('bundle:check');
  await invoke('bundle:download');
  await invoke('bundle:apply');
  assert.equal(loaded.at(-1), path.join(second, 'index.html'));
  assert.equal(JSON.parse(fs.readFileSync(pointer)).previousCommit, 'first-download');
  assert.equal(fs.existsSync(path.join(first, 'assets/map.png')), true);
});
