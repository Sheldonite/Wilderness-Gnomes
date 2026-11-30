// Desktop shell: hosts the built game, mirrors save data to a file that survives updates,
// pulls newer builds of main from GitHub Pages on request, and can update the shell itself
// from GitHub Releases as a fallback.
const { app, BrowserWindow, ipcMain, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const DEV_URL = process.env.WILDERNESS_DEV_URL;
const PAGES_URL = process.env.WILDERNESS_BUNDLE_URL || 'https://sheldonite.github.io/Wilderness-Gnomes/';
const BUILT_IN_DIST = path.join(__dirname, '..', 'dist');

function writeAtomically(file, contents) {
  const temp = file + '.' + process.pid + '.tmp';
  try {
    fs.writeFileSync(temp, contents);
    fs.renameSync(temp, file);
  } finally {
    try { fs.rmSync(temp, { force: true }); } catch { /* best-effort cleanup */ }
  }
}

// ---- saves -------------------------------------------------------------------------------
const savesDir = () => path.join(app.getPath('userData'), 'saves');
const savePath = () => path.join(savesDir(), 'progress.json');
const backupPath = () => path.join(savesDir(), 'progress.previous.json');

function validSaveEntries(entries) {
  return Boolean(entries && typeof entries === 'object' && !Array.isArray(entries)
    && Object.entries(entries).every(([key, value]) => key.startsWith('wilderness-gnomes') && typeof value === 'string'));
}

function readSaveFile(file) {
  try {
    const contents = fs.readFileSync(file, 'utf8');
    const data = JSON.parse(contents);
    if (validSaveEntries(data?.entries)) return { contents, entries: data.entries };
  } catch { /* a missing or unreadable copy can be skipped */ }
  return null;
}

function readSaves() {
  return (readSaveFile(savePath()) ?? readSaveFile(backupPath()))?.entries ?? {};
}

function writeSaves(entries, preservePrevious) {
  if (!validSaveEntries(entries)) return false;
  try {
    const target = savePath();
    const prior = readSaveFile(target);
    if (prior && Object.keys(prior.entries).length === Object.keys(entries).length
      && Object.entries(entries).every(([key, value]) => prior.entries[key] === value)) return true;
    fs.mkdirSync(savesDir(), { recursive: true });
    if (prior && preservePrevious !== true) writeAtomically(backupPath(), prior.contents);
    writeAtomically(target, JSON.stringify({ savedAt: new Date().toISOString(), version: app.getVersion(), entries }, null, 2));
    return true;
  } catch { return false; }
}

// ---- game bundles ------------------------------------------------------------------------
// The exe ships with the dist/ it was built from. Newer builds of main are downloaded into
// userData/bundles/<commit>/ and the folder named in bundles/current.json is what loads.
const bundlesDir = () => path.join(app.getPath('userData'), 'bundles');
const currentPointer = () => path.join(bundlesDir(), 'current.json');
const validCommit = commit => typeof commit === 'string' && /^[\w-]{1,80}$/.test(commit);
const bundleDir = commit => path.join(bundlesDir(), commit);
let displayedBundleDir;

function readManifest(dir) {
  try { return JSON.parse(fs.readFileSync(path.join(dir, 'bundle-manifest.json'), 'utf8')); } catch { return null; }
}

function readBundlePointer() {
  try {
    const { commit, previousCommit } = JSON.parse(fs.readFileSync(currentPointer(), 'utf8'));
    return [commit, previousCommit].filter(validCommit);
  } catch { /* no downloaded bundle yet */ }
  return [];
}

function startupBundleDirs() {
  const downloaded = readBundlePointer().map(bundleDir).filter(dir => fs.existsSync(path.join(dir, 'index.html')));
  return [...new Set([...downloaded, BUILT_IN_DIST])];
}

function displayedCommit() {
  return readManifest(displayedBundleDir ?? startupBundleDirs()[0])?.commit ?? 'unknown';
}

function validBundleFile(file) {
  return file && typeof file.path === 'string' && !/[\\:]/.test(file.path)
    && file.path.split('/').every(piece => piece && !/[ .]$/.test(piece))
    && Number.isSafeInteger(file.size) && file.size >= 0
    && typeof file.sha256 === 'string' && /^[a-f0-9]{64}$/.test(file.sha256);
}

async function fetchRemoteManifest() {
  const response = await fetch(PAGES_URL + 'bundle-manifest.json?t=' + Date.now(), { cache: 'no-store' });
  if (!response.ok) throw new Error('GitHub Pages answered ' + response.status);
  const manifest = await response.json();
  if (!manifest || !validCommit(manifest.commit) || !Array.isArray(manifest.files)
    || !manifest.files.every(validBundleFile) || !manifest.files.some(file => file.path === 'index.html')) {
    throw new Error('Unexpected manifest');
  }
  const paths = new Set(manifest.files.map(file => file.path.toLowerCase()));
  if (paths.size !== manifest.files.length || paths.has('bundle-manifest.json')) throw new Error('Unexpected manifest');
  return manifest;
}

function matchesBundleFile(data, file) {
  return data.length === file.size && crypto.createHash('sha256').update(data).digest('hex') === file.sha256;
}

function readBundleFile(dir, file) {
  try {
    const data = fs.readFileSync(path.join(dir, file.path));
    if (matchesBundleFile(data, file)) return data;
  } catch { /* fetch an intact copy if the cached file is unreadable */ }
  return null;
}

async function downloadBundle(manifest, report) {
  fs.mkdirSync(bundlesDir(), { recursive: true });
  const target = bundleDir(manifest.commit);
  const temp = fs.mkdtempSync(target + '.tmp-');
  try {
    const total = manifest.files.reduce((n, f) => n + f.size, 0);
    let done = 0;
    const source = displayedBundleDir ?? startupBundleDirs()[0];
    const local = readManifest(source);
    const reusable = new Map((Array.isArray(local?.files) ? local.files : []).map(f => [f.path, f.sha256]));
    for (const file of manifest.files) {
      const destination = path.join(temp, file.path);
      fs.mkdirSync(path.dirname(destination), { recursive: true });
      let data = reusable.get(file.path) === file.sha256 ? readBundleFile(source, file) : null;
      if (!data) {
        const url = PAGES_URL + file.path.split('/').map(encodeURIComponent).join('/') + '?v=' + file.sha256.slice(0, 8);
        const response = await fetch(url, { cache: 'no-store' });
        if (!response.ok) throw new Error(file.path + ': ' + response.status);
        data = Buffer.from(await response.arrayBuffer());
        if (!matchesBundleFile(data, file)) throw new Error(file.path + ' failed its checksum');
      }
      fs.writeFileSync(destination, data);
      done += file.size;
      report(total === 0 ? 100 : Math.round(done / total * 100));
    }
    fs.writeFileSync(path.join(temp, 'bundle-manifest.json'), JSON.stringify(manifest, null, 1));
    fs.rmSync(target, { recursive: true, force: true });
    fs.renameSync(temp, target);
  } finally {
    try { fs.rmSync(temp, { recursive: true, force: true }); } catch { /* best-effort cleanup */ }
  }
}

function pruneBundles(commit, previousCommit) {
  try {
    for (const entry of fs.readdirSync(bundlesDir(), { withFileTypes: true })) {
      if (entry.isDirectory() && entry.name !== commit && entry.name !== previousCommit) {
        fs.rmSync(bundleDir(entry.name), { recursive: true, force: true });
      }
    }
  } catch { /* the game is already running from the newly applied bundle */ }
}

function stagedBundleMatches(manifest) {
  const dir = bundleDir(manifest.commit);
  if (readManifest(dir)?.commit !== manifest.commit) return false;
  return manifest.files.every(file => readBundleFile(dir, file) !== null);
}

async function loadStartupGame(win) {
  if (DEV_URL) return win.loadURL(DEV_URL);
  let failure;
  for (const dir of startupBundleDirs()) {
    try {
      await loadGame(win, dir);
      return;
    } catch (error) { failure = error; }
  }
  throw failure;
}

// ---- window ------------------------------------------------------------------------------
function createWindow() {
  const win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 900, minHeight: 600, show: false, autoHideMenuBar: true,
    backgroundColor: '#182e23', title: 'Wilderness Gnomes',
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: false }
  });
  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  void loadStartupGame(win).catch(error => console.error('Could not load Wilderness Gnomes:', error));
  return win;
}

function loadGame(win, dir) {
  displayedBundleDir = dir;
  return win.loadFile(path.join(dir, 'index.html'));
}

function setupBundleUpdates(win) {
  const send = (status, detail = {}) => { if (!win.isDestroyed()) win.webContents.send('bundle:status', { status, ...detail }); };
  const reportError = error => send('error', { message: String(error?.message ?? error) });
  let pending = null;
  let ready = null;
  let busy = false;
  const runUpdate = operation => async () => {
    if (busy) return;
    busy = true;
    try { await operation(); } catch (error) { reportError(error); }
    finally { busy = false; }
  };
  ipcMain.handle('bundle:check', runUpdate(async () => {
    if (DEV_URL) return reportError('Game updates are unavailable while connected to the development server.');
    send('checking');
    if (ready) return send('ready', { commit: ready.commit });
    pending = null;
    const remote = await fetchRemoteManifest();
    if (remote.commit === displayedCommit()) return send('none', { commit: remote.commit, builtAt: remote.builtAt });
    if (stagedBundleMatches(remote)) {
      ready = remote;
      send('ready', { commit: remote.commit });
    } else {
      pending = remote;
      send('available', { commit: remote.commit, builtAt: remote.builtAt, size: remote.files.reduce((n, f) => n + f.size, 0) });
    }
  }));
  ipcMain.handle('bundle:download', runUpdate(async () => {
    if (!pending) return reportError('Check for updates first.');
    send('downloading', { percent: 0 });
    await downloadBundle(pending, percent => send('downloading', { percent }));
    ready = pending;
    pending = null;
    send('ready', { commit: ready.commit });
  }));
  ipcMain.handle('bundle:apply', runUpdate(async () => {
    if (!ready) return reportError('Download an update first.');
    const { commit } = ready;
    const previousDir = displayedBundleDir ?? startupBundleDirs()[0];
    const previousCommit = previousDir === BUILT_IN_DIST ? undefined : path.basename(previousDir);
    try {
      await loadGame(win, bundleDir(commit));
      writeAtomically(currentPointer(), JSON.stringify({ commit, previousCommit, installedAt: new Date().toISOString() }));
    } catch (error) {
      ready = null;
      if (!win.isDestroyed()) {
        try { await loadGame(win, previousDir); }
        catch {
          if (previousDir !== BUILT_IN_DIST && !win.isDestroyed()) {
            await loadGame(win, BUILT_IN_DIST).catch(() => {});
          }
        }
      }
      throw error;
    }
    ready = null;
    pruneBundles(commit, previousCommit);
  }));
}

function setupShellUpdater(win) {
  const send = (status, detail = {}) => { if (!win.isDestroyed()) win.webContents.send('updates:status', { status, ...detail }); };
  if (!app.isPackaged) {
    ipcMain.handle('updates:check', () => send('unsupported', { message: 'Shell updates only work in the installed app.' }));
    ipcMain.handle('updates:download', () => {});
    ipcMain.handle('updates:install', () => {});
    return;
  }
  const { autoUpdater } = require('electron-updater');
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('checking-for-update', () => send('checking'));
  autoUpdater.on('update-available', info => send('available', { version: info.version }));
  autoUpdater.on('update-not-available', () => send('none'));
  autoUpdater.on('download-progress', p => send('downloading', { percent: Math.round(p.percent) }));
  autoUpdater.on('update-downloaded', info => send('downloaded', { version: info.version }));
  autoUpdater.on('error', error => send('error', { message: String((error && error.message) || error) }));
  ipcMain.handle('updates:check', () => autoUpdater.checkForUpdates().catch(() => {}));
  ipcMain.handle('updates:download', () => autoUpdater.downloadUpdate().catch(() => {}));
  ipcMain.handle('updates:install', () => autoUpdater.quitAndInstall(false, true));
}

ipcMain.on('saves:load', event => { event.returnValue = readSaves(); });
ipcMain.on('saves:load-previous', event => { event.returnValue = readSaveFile(backupPath())?.entries ?? {}; });
ipcMain.handle('saves:store', (_event, entries, preservePrevious) => writeSaves(entries, preservePrevious));
ipcMain.on('saves:store-sync', (event, entries, preservePrevious) => {
  event.returnValue = writeSaves(entries, preservePrevious);
});
ipcMain.on('app:info', event => { event.returnValue = { version: app.getVersion(), commit: displayedCommit() }; });

app.whenReady().then(() => {
  const win = createWindow();
  setupBundleUpdates(win);
  setupShellUpdater(win);
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => app.quit());
