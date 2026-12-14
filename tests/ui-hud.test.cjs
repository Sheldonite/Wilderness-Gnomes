const test = require('node:test');
const assert = require('node:assert/strict');
const { GameManager } = require('../artifacts/ability-tests/game/core/GameManager.js');
const { SoundPreferences } = require('../artifacts/ability-tests/game/core/SoundPreferences.js');
const { UpgradeSystem } = require('../artifacts/ability-tests/game/systems/UpgradeSystem.js');
const { UIManager } = require('../artifacts/ability-tests/game/ui/UIManager.js');
const { icon } = require('../artifacts/ability-tests/game/ui/icons.js');

const CHARACTER = {
  id: 'wizard',
  name: 'Nick',
  textureKey: 'player',
  scale: 0.4,
  idleAnimation: { key: 'player-idle-down' },
  aura: false,
  companionId: 'mystery',
  blurb: 'A spark of woodland magic.',
  animationForDirection: () => ({ key: 'player-idle-down' })
};

const VOID_TAGS = new Set(['img', 'br', 'hr', 'input', 'meta', 'link']);

class MiniClassList {
  constructor(el) {
    this.el = el;
    this.set = new Set();
  }
  syncFromAttr(val) {
    this.set = new Set(String(val || '').split(/\s+/).filter(Boolean));
  }
  add(...tokens) {
    for (const t of tokens) if (t) this.set.add(t);
    this.el._attrs.class = Array.from(this.set).join(' ');
  }
  remove(...tokens) {
    for (const t of tokens) this.set.delete(t);
    this.el._attrs.class = Array.from(this.set).join(' ');
  }
  toggle(token, force) {
    const on = force === undefined ? !this.set.has(token) : Boolean(force);
    if (on) this.set.add(token);
    else this.set.delete(token);
    this.el._attrs.class = Array.from(this.set).join(' ');
    return on;
  }
  contains(token) {
    return this.set.has(token);
  }
}

class MiniText {
  constructor(text) {
    this.nodeType = 3;
    this.text = text;
    this.parentElement = null;
  }
  get textContent() {
    return this.text;
  }
  set textContent(v) {
    this.text = String(v ?? '');
  }
  remove() {
    const p = this.parentElement;
    if (!p) return;
    p.childNodes = p.childNodes.filter(n => n !== this);
    this.parentElement = null;
  }
  toHTML() {
    return this.text;
  }
}

class MiniElement {
  constructor(tagName) {
    this.nodeType = 1;
    this.tagName = tagName.toUpperCase();
    this.children = [];
    this.childNodes = [];
    this.parentElement = null;
    this._attrs = {};
    this.classList = new MiniClassList(this);
    this.style = {};
    this.listeners = new Map();
    this.disabled = false;
    this.hidden = false;
    this.title = '';
    this.type = '';
    this.tabIndex = 0;
    this.isContentEditable = false;
    this._rect = { left: 0, top: 0, width: 116, height: 116 };
  }

  get className() {
    return this._attrs.class || '';
  }
  set className(v) {
    this._attrs.class = String(v || '');
    this.classList.syncFromAttr(this._attrs.class);
  }
  get id() {
    return this._attrs.id || '';
  }
  set id(v) {
    this._attrs.id = String(v || '');
  }
  get value() {
    if (this.tagName === 'OUTPUT') return this.textContent;
    return this._value ?? this.getAttribute('value') ?? '';
  }
  set value(v) {
    if (this.tagName === 'OUTPUT') this.textContent = v;
    else this._value = String(v);
  }
  get valueAsNumber() {
    return this.value === '' ? NaN : Number(this.value);
  }
  setAttribute(name, value) {
    const str = String(value);
    this._attrs[name] = str;
    if (name === 'class') this.classList.syncFromAttr(str);
    else if (name === 'style') {
      for (const decl of str.split(';')) {
        const idx = decl.indexOf(':');
        if (idx === -1) continue;
        const prop = decl.slice(0, idx).trim();
        const val = decl.slice(idx + 1).trim();
        if (prop) this.style[prop] = val;
      }
    }
    else if (name === 'hidden') this.hidden = true;
    else if (name === 'disabled') this.disabled = true;
    else if (name === 'title') this.title = str;
    else if (name === 'id') this._attrs.id = str;
  }
  getAttribute(name) {
    if (name === 'hidden') return this.hidden ? '' : null;
    if (name === 'disabled') return this.disabled ? '' : null;
    return Object.prototype.hasOwnProperty.call(this._attrs, name) ? this._attrs[name] : null;
  }
  append(...nodes) {
    for (const node of nodes) {
      if (typeof node === 'string') {
        const t = new MiniText(node);
        t.parentElement = this;
        this.childNodes.push(t);
      } else if (node) {
        if (node.parentElement) node.remove();
        node.parentElement = this;
        this.childNodes.push(node);
        if (node.nodeType === 1) this.children.push(node);
      }
    }
  }
  remove() {
    const p = this.parentElement;
    if (!p) return;
    p.childNodes = p.childNodes.filter(n => n !== this);
    p.children = p.children.filter(n => n !== this);
    this.parentElement = null;
  }
  get textContent() {
    return this.childNodes.map(n => n.textContent).join('');
  }
  set textContent(v) {
    this.childNodes = [];
    this.children = [];
    if (v !== undefined && v !== null && v !== '') this.append(String(v));
  }
  get innerHTML() {
    return this.childNodes.map(n => n.toHTML()).join('');
  }
  set innerHTML(html) {
    this.childNodes = [];
    this.children = [];
    const parsed = parseFragment(String(html || ''));
    for (const child of parsed) this.append(child);
  }
  insertAdjacentHTML(position, html) {
    const nodes = parseFragment(String(html || ''));
    if (position === 'beforeend') {
      for (const n of nodes) this.append(n);
      return;
    }
    const p = this.parentElement;
    if (!p) return;
    const idx = p.childNodes.indexOf(this);
    const insertAt = position === 'beforebegin' ? idx : idx + 1;
    p.childNodes.splice(insertAt, 0, ...nodes);
    for (const n of nodes) n.parentElement = p;
    p.children = p.childNodes.filter(n => n.nodeType === 1);
  }
  toHTML() {
    const tag = this.tagName.toLowerCase();
    const attrs = Object.entries(this._attrs).map(([k, v]) => ` ${k}="${v}"`).join('');
    if (VOID_TAGS.has(tag)) return `<${tag}${attrs}>`;
    return `<${tag}${attrs}>${this.innerHTML}</${tag}>`;
  }
  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(fn);
  }
  removeEventListener(type, fn) {
    this.listeners.get(type)?.delete(fn);
  }
  dispatchEvent(event) {
    event.target = event.target || this;
    event.currentTarget = this;
    event.preventDefault = event.preventDefault || (() => { event.defaultPrevented = true; });
    const list = Array.from(this.listeners.get(event.type) || []);
    for (const fn of list) fn(event);
    return !event.defaultPrevented;
  }
  click() {
    this.dispatchEvent({ type: 'click', detail: 1, isTrusted: true });
  }
  focus() {
    if (global.document) global.document.activeElement = this;
  }
  blur() {
    if (global.document && global.document.activeElement === this) global.document.activeElement = null;
  }
  getBoundingClientRect() {
    return this._rect;
  }
  querySelectorAll(selector) {
    const groups = selector.split(',').map(s => s.trim()).filter(Boolean);
    const results = [];
    const seen = new Set();
    const walk = (node) => {
      for (const child of node.children) {
        if (groups.some(g => matchesSelector(child, g)) && !seen.has(child)) {
          seen.add(child);
          results.push(child);
        }
        walk(child);
      }
    };
    walk(this);
    return results;
  }
  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }
}

function matchesSimple(el, part) {
  let rem = part;
  if (rem.endsWith(':not(:disabled)')) {
    if (el.disabled) return false;
    rem = rem.slice(0, -':not(:disabled)'.length);
  }
  const classes = [];
  rem = rem.replace(/\.([a-zA-Z0-9_-]+)/g, (_, cls) => { classes.push(cls); return ''; });
  const attrs = [];
  rem = rem.replace(/\[([a-zA-Z0-9_-]+)="?([^"\]]+)"?\]/g, (_, k, v) => { attrs.push([k, v]); return ''; });
  if (rem && el.tagName.toLowerCase() !== rem.toLowerCase()) return false;
  for (const cls of classes) if (!el.classList.contains(cls)) return false;
  for (const [k, v] of attrs) if (el.getAttribute(k) !== v) return false;
  return true;
}

function matchesSelector(el, selector) {
  const parts = selector.trim().split(/\s+/);
  let current = el;
  for (let i = parts.length - 1; i >= 0; i--) {
    if (i === parts.length - 1) {
      if (!matchesSimple(current, parts[i])) return false;
    } else {
      let ancestor = current.parentElement;
      while (ancestor && !matchesSimple(ancestor, parts[i])) ancestor = ancestor.parentElement;
      if (!ancestor) return false;
      current = ancestor;
    }
  }
  return true;
}

function parseFragment(html) {
  const root = new MiniElement('div');
  const stack = [root];
  const tokenRe = /<(\/?)([a-zA-Z0-9-]+)([^>]*)>|([^<]+)/g;
  let match;
  while ((match = tokenRe.exec(html)) !== null) {
    if (match[4] !== undefined) {
      const parent = stack[stack.length - 1];
      parent.append(decodeEntities(match[4]));
      continue;
    }
    const closing = Boolean(match[1]);
    const tag = match[2].toLowerCase();
    const rawAttrs = match[3] || '';
    if (closing) {
      while (stack.length > 1 && stack[stack.length - 1].tagName.toLowerCase() !== tag) stack.pop();
      if (stack.length > 1) stack.pop();
      continue;
    }
    const el = new MiniElement(tag);
    const attrRe = /([a-zA-Z0-9_:-]+)(?:="([^"]*)"|='([^']*)')?/g;
    let attr;
    while ((attr = attrRe.exec(rawAttrs)) !== null) {
      const name = attr[1];
      if (!name || name === '/') continue;
      const val = attr[2] ?? attr[3] ?? '';
      el.setAttribute(name, decodeEntities(val));
    }
    stack[stack.length - 1].append(el);
    if (!VOID_TAGS.has(tag) && !rawAttrs.trim().endsWith('/')) {
      stack.push(el);
    }
  }
  return root.childNodes.map(node => {
    node.parentElement = null;
    return node;
  });
}

function decodeEntities(text) {
  return text
    .replace(/&rarr;/g, '→')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function setupDom({ coarse = false } = {}) {
  const uiRoot = new MiniElement('div');
  uiRoot.id = 'ui-root';
  const windowListeners = new Map();
  const prevWindow = global.window;
  const prevDocument = global.document;
  const prevHTMLElement = global.HTMLElement;

  const mockWindow = {
    addEventListener(type, fn) {
      if (!windowListeners.has(type)) windowListeners.set(type, new Set());
      windowListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      windowListeners.get(type)?.delete(fn);
    },
    dispatchEvent(event) {
      event.preventDefault = event.preventDefault || (() => { event.defaultPrevented = true; });
      for (const fn of Array.from(windowListeners.get(event.type) || [])) fn(event);
    },
    matchMedia(query) {
      return { matches: query.includes('coarse') ? coarse : false };
    }
  };

  const mockDocument = {
    activeElement: null,
    getElementById(id) {
      return id === 'ui-root' ? uiRoot : null;
    },
    createElement(tag) {
      return new MiniElement(tag);
    }
  };

  global.window = mockWindow;
  global.document = mockDocument;
  global.HTMLElement = MiniElement;

  const teardown = () => {
    global.window = prevWindow;
    global.document = prevDocument;
    global.HTMLElement = prevHTMLElement;
  };

  return { uiRoot, mockWindow, mockDocument, windowListeners, teardown };
}

test('the Mothkeeper cache resolves one reward and closes before granting it', () => {
  const dom = setupDom();
  try {
    const ui = new UIManager(new GameManager(), () => {}, CHARACTER, 'p.png', 'c.png');
    const choices = [];
    const choose = value => {
      assert.equal(dom.uiRoot.querySelector('.treasure-cache-panel'), null);
      choices.push(value);
    };

    ui.showTreasureCache(choose);
    const restore = dom.uiRoot.querySelector('.treasure-cache-panel .primary-button');
    assert.equal(dom.mockDocument.activeElement, restore);
    assert.match(restore.textContent, /Restore 25 HP/);
    const gold = dom.uiRoot.querySelector('.treasure-cache-panel .text-button');
    assert.match(gold.textContent, /Take 5 Gold/);
    gold.click();
    gold.click();
    assert.deepEqual(choices, [true]);
    ui.showTreasureCache(choose);
    dom.uiRoot.querySelector('.treasure-cache-panel .primary-button').click();
    assert.deepEqual(choices, [true, false]);
    ui.destroy();
  } finally {
    dom.teardown();
  }
});

test('treasure HUD status stays visible alongside run updates and clears when removed', () => {
  const dom = setupDom();
  try {
    const game = new GameManager();
    const ui = new UIManager(game, () => {}, CHARACTER, 'p.png', 'c.png');
    const strip = dom.uiRoot.querySelector('.status-strip');
    const treasure = strip.querySelector('.treasure-pill');
    assert.equal(treasure.hidden, true);
    ui.setTreasureStatus('Traveling Marionette', '4/12 crystals');
    assert.equal(strip.hidden, false);
    assert.equal(treasure.hidden, false);
    assert.match(treasure.textContent, /Traveling Marionette 4\/12 crystals/);
    ui.update(game.getHudSnapshot());
    assert.equal(strip.hidden, false);
    ui.setTreasureStatus('');
    assert.equal(treasure.hidden, true);
    assert.equal(treasure.textContent, '');
    ui.destroy();
  } finally {
    dom.teardown();
  }
});

test('single-pick treasures share upgrade choices, receipts, and build lists with abilities', () => {
  const dom = setupDom();
  try {
    const game = new GameManager();
    const stats = game.playerStats;
    stats.abilityRanks['firefly-orbit'] = 1;
    stats.abilityRanks['woodland-magnet'] = 1;
    const upgrades = new UpgradeSystem(() => .5);
    const ui = new UIManager(game, () => {}, CHARACTER, 'p.png', 'c.png');
    const pick = choice => upgrades.applyUpgrade(choice, stats);
    ui.showLevelUp(upgrades.getChoices(stats, 'traveling-marionette'), pick, 'chest');
    assert.equal(dom.uiRoot.querySelectorAll('.upgrade-card').length, 3);
    const epic = dom.uiRoot.querySelector('.upgrade-card.treasure-upgrade');
    assert.ok(epic.classList.contains('rarity-epic'));
    assert.match(epic.querySelector('.upgrade-category').textContent, /EPIC TREASURE/);
    assert.match(epic.querySelector('.upgrade-identity').textContent, /Traveling Marionette/);
    assert.match(epic.querySelector('.upgrade-description').textContent, /echo your next weapon volley/);
    assert.equal(epic.querySelector('.upgrade-progress'), null);
    epic.click();
    assert.match(dom.uiRoot.querySelector('.upgrade-receipt').textContent, /Traveling Marionette.*Epic treasure.*echo your next weapon volley/s);

    stats.bossAbilityRanks.crownfire = 3;
    stats.bossAbilityRanks.stormcall = 3;
    ui.showLevelUp(upgrades.getBossChoices(stats, 'autumn-hourglass'), pick, 'boss');
    assert.equal(dom.uiRoot.querySelector('.upgrade-header h2').textContent, 'Boss rewards');
    assert.equal(dom.uiRoot.querySelector('.upgrade-panel .panel-intro').textContent, 'Choose one upgrade.');
    const build = dom.uiRoot.querySelector('.upgrade-owned-list');
    assert.match(build.textContent, /Traveling Marionette.*Epic treasure/s);
    assert.doesNotMatch(build.querySelector('.treasure-upgrade').textContent, /1×/);
    const bossChoices = dom.uiRoot.querySelectorAll('.upgrade-card');
    const filler = bossChoices.find(card => !card.classList.contains('treasure-upgrade') && !card.classList.contains('boss-relic'));
    assert.doesNotMatch(filler.querySelector('.upgrade-select').textContent, /Claim relic/);
    assert.match(dom.uiRoot.querySelector('.boss-relic .upgrade-select').textContent, /Claim relic/);
    dom.uiRoot.querySelector('.rarity-legendary.upgrade-card').click();

    ui.showPaused(() => {}, () => {});
    const journal = dom.uiRoot.querySelector('.ability-journal');
    assert.match(journal.textContent, /Firefly Orbit.*Woodland Magnet/s);
    assert.match(journal.textContent, /Traveling Marionette.*Epic treasure.*echo your next weapon volley/s);
    assert.match(journal.textContent, /Autumn Hourglass.*Legendary treasure.*rewinding 3 seconds/s);
    ui.destroy();
  } finally {
    dom.teardown();
  }
});

test('icons.ts provides distinct inline SVGs for all new HUD, weapon, and event icons', () => {
  const leafSvg = icon('leaf');
  const required = ['reroll', 'dash', 'sound-on', 'sound-off', 'aim', 'boomerang', 'lantern', 'shrine', 'shield'];
  for (const name of required) {
    const svg = icon(name);
    assert.ok(svg.startsWith('<svg '), `${name} should render an inline <svg>`);
    assert.ok(svg.includes('</svg>'), `${name} should close </svg>`);
    assert.notEqual(svg, leafSvg, `${name} should have its own custom path and not fall back to leaf`);
  }
  assert.notEqual(icon('sound-on'), icon('sound-off'));
});

test('UIManager constructor and update stay backward-compatible without options or optional snapshot fields', () => {
  const dom = setupDom();
  try {
    const game = new GameManager('spell', undefined, 'wizard');
    let pausedCalls = 0;
    const ui = new UIManager(game, () => { pausedCalls++; }, CHARACTER, 'p.png', 'c.png');
    // Omit optional boss and waking fields to verify bare-snapshot compatibility.
    const {
      nextBossRemainingMs: _bossTime,
      nextBossName: _name,
      wakingProgress: _wp,
      wakingRemainingMs: _wr,
      wakingKills: _wk,
      wakingGoal: _wg,
      wakingCompleted: _wc,
      ...bareSnap
    } = game.getHudSnapshot();
    ui.update(bareSnap);

    assert.equal(dom.uiRoot.querySelector('.health-value').textContent, '100 / 100');
    assert.equal(dom.uiRoot.querySelector('.level-seal').textContent, '1');
    assert.equal(dom.uiRoot.querySelector('.status-strip').hidden, true);
    assert.equal(dom.uiRoot.querySelector('.touch-controls').hidden, true);

    ui.update({ ...bareSnap, health: 100.375, maxHealth: 100.375 });
    assert.equal(dom.uiRoot.querySelector('.health-value').textContent, '100.375 / 100.375');

    dom.uiRoot.querySelector('.pause-button').click();
    assert.equal(pausedCalls, 1);
    ui.destroy();
    assert.equal(dom.uiRoot.children.length, 0);
  } finally {
    dom.teardown();
  }
});

test('XP label only appends a count when a reward is queued', () => {
  const dom = setupDom();
  try {
    const game = new GameManager();
    const ui = new UIManager(game, () => {}, CHARACTER, 'p.png', 'c.png');
    const snapshot = { ...game.getHudSnapshot(), xp: 30, xpToNextLevel: 100 };
    const label = dom.uiRoot.querySelector('.xp-value');
    for (const pendingUpgrades of [undefined, 2, 1, 0]) {
      ui.update({ ...snapshot, pendingUpgrades });
      assert.equal(label.textContent, '30 / 100 XP' + (pendingUpgrades ? ` · ${pendingUpgrades} queued` : ''));
      assert.equal(dom.uiRoot.querySelector('.xp-track').getAttribute('aria-valuenow'), '30');
    }
    ui.destroy();
  } finally {
    dom.teardown();
  }
});

test('in-run gold HUD updates the total and current run independently', () => {
  const dom = setupDom();
  try {
    const game = new GameManager();
    const ui = new UIManager(game, () => {}, CHARACTER, 'p.png', 'c.png');
    const snapshot = game.getHudSnapshot();
    const gold = dom.uiRoot.querySelector('.hud-top-right .hud-gold');
    const total = gold.querySelector('.hud-gold-total');
    const earned = gold.querySelector('.hud-gold-run');
    const format = new Intl.NumberFormat();

    ui.update({ ...snapshot, goldBalance: 1250, runGold: 0 });
    assert.equal(total.textContent, format.format(1250));
    assert.equal(earned.textContent, format.format(0));

    ui.update({ ...snapshot, goldBalance: 1250, runGold: 7 });
    assert.equal(total.textContent, format.format(1250));
    assert.equal(earned.textContent, format.format(7));

    ui.update({ ...snapshot, goldBalance: 1257, runGold: 7 });
    assert.equal(total.textContent, format.format(1257));
    assert.equal(earned.textContent, format.format(7));
    ui.destroy();
  } finally {
    dom.teardown();
  }
});

test('in-run status strip displays dash, Barkskin ward, active buffs, and the boss countdown', () => {
  const dom = setupDom();
  try {
    const game = new GameManager('spell', undefined, 'ron');
    let dashCount = 0;
    const ui = new UIManager(game, () => {}, CHARACTER, 'p.png', 'c.png', {
      onDash: () => { dashCount++; }
    });

    const baseSnap = game.getHudSnapshot();
    ui.update(baseSnap);
    const bossPill = dom.uiRoot.querySelector('.boss-milestone-pill');
    assert.equal(bossPill.querySelector('span').textContent, 'Next Boss in 1:00');
    assert.equal(bossPill.querySelector('small').textContent, 'Squirrel Chief');
    ui.update({
      ...baseSnap,
      dashCooldownRatio: 0,
      wardStatus: 'ready',
      wardLeaves: 4,
      wardMaxLeaves: 4,
      shoutRemainingMs: 3200,
      harvestBonus: 0.35,
      nextBossRemainingMs: 58401,
      nextBossName: 'The Woodland Oven'
    });

    const strip = dom.uiRoot.querySelector('.status-strip');
    assert.equal(strip.hidden, false);

    const dashPill = dom.uiRoot.querySelector('.dash-pill');
    assert.equal(dashPill.hidden, false);
    assert.ok(dashPill.classList.contains('is-ready'));
    assert.match(dashPill.textContent, /Dash/);
    assert.match(dashPill.textContent, /Ready/);
    dashPill.click();
    assert.equal(dashCount, 1);

    const wardPill = dom.uiRoot.querySelector('.ward-pill');
    assert.equal(wardPill.hidden, false);
    assert.equal(wardPill.querySelectorAll('.ward-pips i.on').length, 4);
    assert.match(wardPill.textContent, /4\/4/);

    assert.equal(dom.uiRoot.querySelector('.shout-pill').hidden, false);
    assert.match(dom.uiRoot.querySelector('.shout-pill').textContent, /3\.2s/);
    assert.equal(dom.uiRoot.querySelector('.harvest-pill').hidden, false);
    assert.match(dom.uiRoot.querySelector('.harvest-pill').textContent, /\+35%/);
    assert.equal(bossPill.hidden, false);
    assert.equal(bossPill.getAttribute('role'), 'timer');
    assert.equal(bossPill.querySelector('span').textContent, 'Next Boss in 0:59');
    assert.equal(bossPill.querySelector('small').textContent, 'The Woodland Oven');
    assert.equal(bossPill.getAttribute('aria-label'), 'Next Boss in 0:59 (The Woodland Oven)');

    ui.update({ ...baseSnap, nextBossRemainingMs: 58000 });
    assert.equal(bossPill.querySelector('span').textContent, 'Next Boss in 0:58');
    ui.update({ ...baseSnap, nextBossRemainingMs: 1 });
    assert.equal(bossPill.querySelector('span').textContent, 'Next Boss in 0:01');
    ui.update({ ...baseSnap, nextBossRemainingMs: 0, nextBossName: undefined });
    assert.equal(bossPill.querySelector('span').textContent, 'Next Boss in 0:00');
    assert.equal(bossPill.querySelector('small'), null);

    // Cooldown and recharging indicators still update when the countdown is hidden.
    ui.update({
      ...baseSnap,
      dashCooldownRatio: 0.6,
      wardStatus: 'recharging',
      wardLeaves: 1,
      wardMaxLeaves: 4,
      shoutRemainingMs: 0,
      harvestBonus: 0,
      nextBossRemainingMs: undefined,
      nextBossName: undefined
    });
    assert.ok(dashPill.classList.contains('is-cooling'));
    assert.match(dashPill.textContent, /40%/);
    assert.equal(wardPill.querySelectorAll('.ward-pips i.on').length, 1);
    assert.ok(wardPill.classList.contains('ward-recharging'));
    assert.equal(dom.uiRoot.querySelector('.shout-pill').hidden, true);
    assert.equal(dom.uiRoot.querySelector('.harvest-pill').hidden, true);
    assert.equal(dom.uiRoot.querySelector('.boss-milestone-pill').hidden, true);

    ui.destroy();
  } finally {
    dom.teardown();
  }
});

test('top-right mute and aim mode toggles respond to clicks and M/F keys', () => {
  const dom = setupDom();
  try {
    const game = new GameManager('spell', undefined, 'wizard');
    let muted = false;
    let manualAim = false;
    const ui = new UIManager(game, () => {}, CHARACTER, 'p.png', 'c.png', {
      initialMuted: false,
      initialManualAim: false,
      onToggleMute: () => { muted = !muted; return muted; },
      onToggleAimMode: () => { manualAim = !manualAim; return manualAim; }
    });

    const muteBtn = dom.uiRoot.querySelector('.mute-button');
    const aimBtn = dom.uiRoot.querySelector('.aim-button');
    assert.equal(muteBtn.getAttribute('aria-pressed'), 'false');
    assert.match(aimBtn.textContent, /Auto/);

    muteBtn.click();
    assert.equal(muted, true);
    assert.equal(ui.isMuted(), true);
    assert.equal(muteBtn.getAttribute('aria-pressed'), 'true');
    assert.ok(muteBtn.classList.contains('is-muted'));

    dom.mockWindow.dispatchEvent({ type: 'keydown', key: 'm' });
    assert.equal(muted, false);
    assert.equal(ui.isMuted(), false);

    aimBtn.click();
    assert.equal(manualAim, true);
    assert.equal(ui.isManualAim(), true);
    assert.match(aimBtn.textContent, /Cursor/);
    assert.ok(aimBtn.classList.contains('is-manual'));

    dom.mockWindow.dispatchEvent({ type: 'keydown', key: 'F' });
    assert.equal(manualAim, false);
    assert.match(aimBtn.textContent, /Auto/);

    // F should not toggle aim while an overlay is open
    ui.showPaused(() => {}, () => {});
    dom.mockWindow.dispatchEvent({ type: 'keydown', key: 'f' });
    assert.equal(manualAim, false);

    ui.destroy();
  } finally {
    dom.teardown();
  }
});

test('the pause screen adjusts independent audio channels and reopens with saved levels', () => {
  const dom = setupDom();
  const saved = new Map();
  const storage = {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, value)
  };
  let preferences = new SoundPreferences(storage);
  preferences.setVolumes({ musicVolume: 0.38, sfxVolume: 0.64 });
  const game = new GameManager('spell', undefined, 'wizard');
  const ui = new UIManager(game, () => {}, CHARACTER, 'p.png', 'c.png', {
    audioSettings: {
      getVolumes: () => preferences.current,
      setVolumes: patch => { preferences.setVolumes(patch); }
    }
  });

  try {
    ui.showPaused(() => {}, () => {});
    const panel = dom.uiRoot.querySelector('.pause-panel');
    const music = panel.querySelector('input[name="musicVolume"]');
    const effects = panel.querySelector('input[name="sfxVolume"]');
    const musicValue = music.parentElement.querySelector('output');
    const effectsValue = effects.parentElement.querySelector('output');
    assert.match(panel.textContent, /Music/);
    assert.match(panel.textContent, /Sound Effects/i);
    for (const slider of [music, effects]) {
      assert.equal(slider.getAttribute('type'), 'range');
      assert.equal(slider.getAttribute('min'), '0');
      assert.equal(slider.getAttribute('max'), '100');
    }
    assert.equal(music.value, '38');
    assert.equal(effects.value, '64');
    assert.equal(musicValue.textContent, '38%');
    assert.equal(effectsValue.textContent, '64%');

    music.value = '0';
    music.dispatchEvent({ type: 'input' });
    assert.equal(preferences.musicVolume, 0);
    assert.equal(preferences.sfxVolume, 0.64);
    assert.equal(musicValue.textContent, '0%');
    assert.equal(effectsValue.textContent, '64%');

    effects.value = '100';
    effects.dispatchEvent({ type: 'input' });
    assert.equal(preferences.musicVolume, 0);
    assert.equal(preferences.sfxVolume, 1);
    assert.equal(musicValue.textContent, '0%');
    assert.equal(effectsValue.textContent, '100%');

    const focusable = panel.querySelectorAll('button,input[type="range"]');
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    first.focus();
    dom.mockWindow.dispatchEvent({ type: 'keydown', key: 'Tab', target: first, shiftKey: true });
    assert.equal(dom.mockDocument.activeElement, last);
    dom.mockWindow.dispatchEvent({ type: 'keydown', key: 'Tab', target: last });
    assert.equal(dom.mockDocument.activeElement, first);

    ui.hideOverlay();
    preferences = new SoundPreferences(storage);
    ui.showPaused(() => {}, () => {});
    const reopened = dom.uiRoot.querySelector('.pause-panel');
    assert.equal(reopened.querySelector('input[name="musicVolume"]').value, '0');
    assert.equal(reopened.querySelector('input[name="sfxVolume"]').value, '100');
  } finally {
    ui.destroy();
    dom.teardown();
  }
});

test('showLevelUp accepts clicks for selecting, rerolling and skipping upgrades', () => {
  const dom = setupDom();
  try {
    const game = new GameManager('spell', undefined, 'wizard');
    const upgrades = new UpgradeSystem(() => 0.1);
    const all = upgrades.getAvailable(game.playerStats);
    const firstBatch = all.slice(0, 3);
    const secondBatch = all.slice(3, 6);

    let chosen = null;
    let picks = 0;
    let rerollsLeft = 1;
    let skipped = 0;

    const ui = new UIManager(game, () => {}, CHARACTER, 'p.png', 'c.png');
    ui.showLevelUp(firstBatch, choice => { chosen = choice; picks++; }, 'level', undefined, {
      rerollsRemaining: rerollsLeft,
      onReroll: () => {
        if (rerollsLeft <= 0) return undefined;
        rerollsLeft--;
        return secondBatch;
      },
      onSkip: () => { skipped++; }
    });

    const cardsBefore = dom.uiRoot.querySelectorAll('.upgrade-card');
    assert.equal(cardsBefore.length, 3);
    assert.match(cardsBefore[0].textContent, new RegExp(firstBatch[0].title.split(':')[0]));
    const rerollBtn = dom.uiRoot.querySelector('.reroll-button');
    assert.equal(rerollBtn.disabled, false);
    assert.match(rerollBtn.textContent, /1/);

    const skipBtn = dom.uiRoot.querySelector('.skip-button');
    assert.equal(cardsBefore[0].getAttribute('aria-keyshortcuts'), null);
    assert.equal(dom.uiRoot.querySelector('.storybook-overlay').querySelectorAll('kbd').length, 0);
    for (const key of ['1', '2', '3', 'r', 's', '0', 'Enter', ' ']) {
      dom.mockWindow.dispatchEvent({ type: 'keydown', key });
    }
    for (const button of [cardsBefore[0], rerollBtn, skipBtn]) {
      button.dispatchEvent({ type: 'click', detail: 0, isTrusted: true });
      button.dispatchEvent({ type: 'click', detail: 1, isTrusted: false });
    }
    assert.equal(chosen, null);
    assert.equal(rerollsLeft, 1);
    assert.equal(skipped, 0);
    assert.equal(dom.uiRoot.querySelector('.upgrade-card'), cardsBefore[0]);

    rerollBtn.click();
    const cardsAfter = dom.uiRoot.querySelectorAll('.upgrade-card');
    assert.equal(cardsAfter.length, 3);
    assert.ok(cardsAfter[0].classList.contains('is-rerolled'));
    assert.match(cardsAfter[0].textContent, new RegExp(secondBatch[0].title.split(':')[0]));
    assert.equal(rerollBtn.disabled, true);
    assert.match(rerollBtn.textContent, /0/);

    cardsBefore[0].click();
    assert.equal(chosen, null);
    cardsAfter[0].click();
    cardsAfter[0].click();
    assert.equal(picks, 1);
    assert.equal(chosen?.id, secondBatch[0].id);
    assert.equal(dom.uiRoot.querySelector('.storybook-overlay'), null);

    ui.showLevelUp(firstBatch, () => {}, 'level', undefined, {
      rerollsRemaining: 0,
      onReroll: () => secondBatch,
      onSkip: () => { skipped++; }
    });
    assert.equal(dom.uiRoot.querySelector('.reroll-button').disabled, true);
    dom.uiRoot.querySelector('.skip-button').click();
    assert.equal(skipped, 1);
    assert.equal(dom.uiRoot.querySelector('.storybook-overlay'), null);
    assert.equal(dom.uiRoot.querySelector('.upgrade-receipt').hidden, false);

    ui.destroy();
  } finally {
    dom.teardown();
  }
});

test('a level batch keeps one dialog, refreshes choices, and accepts one action per pick', () => {
  const dom = setupDom();
  try {
    const game = new GameManager();
    const upgrades = new UpgradeSystem();
    const stats = game.playerStats;
    const ui = new UIManager(game, () => {}, CHARACTER, 'p.png', 'c.png');
    const pause = dom.uiRoot.querySelector('.pause-button');
    pause.focus();
    let picked = 0, skipped = 0, rerolls = 0;
    const offers = () => upgrades.getAvailable(stats).filter(choice => choice.id === 'firefly-orbit');
    const render = pickNumber => ui.showLevelUp(offers(), choice => {
      upgrades.applyUpgrade(choice, stats);
      picked++;
    }, 'level', pickNumber === 1 ? 'Mystery grew' : undefined, {
      pickNumber, pickCount: 3, rerollsRemaining: 1,
      onSkip: () => { skipped++; },
      onReroll: () => { rerolls++; return offers(); }
    });
    const clickAt = (button, timeStamp, detail = 1) =>
      button.dispatchEvent({ type: 'click', detail, isTrusted: true, timeStamp, clientX: 120, clientY: 80 });
    render(1);
    const overlay = dom.uiRoot.querySelector('.storybook-overlay');
    const panel = overlay.querySelector('.upgrade-panel');
    const receipt = dom.uiRoot.querySelector('.upgrade-receipt');
    assert.equal(panel.querySelector('h2').textContent, 'Level up ×3');
    assert.equal(panel.querySelector('.panel-intro').textContent, 'Pick 1 of 3');
    assert.match(panel.querySelector('.companion-growth').textContent, /Mystery grew/);
    const oldCard = panel.querySelector('.upgrade-card');
    const oldSkip = panel.querySelector('.skip-button');
    const oldReroll = panel.querySelector('.reroll-button');
    clickAt(oldCard, 1000);
    oldCard.click();
    oldSkip.click();
    assert.equal(picked, 1);
    assert.equal(skipped, 0);
    assert.equal(receipt.hidden, true);
    assert.equal(dom.uiRoot.querySelector('.storybook-overlay'), overlay);
    render(2);
    assert.equal(dom.uiRoot.querySelector('.upgrade-panel'), panel);
    assert.equal(panel.querySelector('.panel-intro').textContent, 'Pick 2 of 3');
    assert.equal(panel.querySelector('.companion-growth'), null);
    assert.equal(panel.querySelector('.upgrade-rank-value').textContent, '2/10');
    assert.equal(panel.querySelectorAll('.levelup-actions').length, 1);
    oldCard.click();
    oldReroll.click();
    oldSkip.click();
    clickAt(panel.querySelector('.upgrade-card'), 1100); // same position, new card
    clickAt(panel.querySelector('.upgrade-card'), 1400, 2);
    assert.deepEqual([picked, skipped, rerolls], [1, 0, 0]);
    panel.querySelector('.reroll-button').click();
    assert.equal(rerolls, 1);
    clickAt(panel.querySelector('.skip-button'), 1600);
    assert.equal(skipped, 1);
    assert.equal(receipt.hidden, true);
    render(3);
    assert.equal(dom.uiRoot.querySelector('.upgrade-panel'), panel);
    assert.equal(panel.querySelector('.panel-intro').textContent, 'Pick 3 of 3');
    clickAt(panel.querySelector('.upgrade-card'), 2000);
    assert.equal(stats.abilityRanks['firefly-orbit'], 2);
    assert.equal(dom.uiRoot.querySelector('.storybook-overlay'), null);
    assert.equal(global.document.activeElement, pause);
    assert.equal(receipt.hidden, false);
    assert.match(receipt.textContent, /Firefly Orbit.*Rank 2\/10/);
    ui.destroy();
  } finally {
    dom.teardown();
  }
});

test('instant chest receipts preserve each applied rank and stat without stopping the run', () => {
  const dom = setupDom({ coarse: true });
  try {
    const game = new GameManager();
    const stats = game.playerStats;
    const upgrades = new UpgradeSystem();
    const ui = new UIManager(game, () => {}, CHARACTER, 'p.png', 'c.png');
    const receipt = dom.uiRoot.querySelector('.upgrade-receipt');
    const grant = id => {
      const choice = upgrades.getAvailable(stats).find(option => option.id === id);
      upgrades.applyUpgrade(choice, stats);
      ui.showChestUpgrade(choice);
    };
    const updateAt = ms => { game.elapsedMs = ms; ui.update(game.getHudSnapshot()); };
    stats.level = 10;
    stats.abilityRanks['bramble-snare'] = 3;
    grant('bramble-snare');
    grant('bramble-snare');
    grant('fire-rate');
    assert.equal(game.state, 'Playing');
    assert.equal(dom.uiRoot.querySelector('.storybook-overlay'), null);
    assert.equal(dom.uiRoot.querySelector('.touch-controls').hidden, false);
    assert.equal(receipt.hidden, false);
    assert.ok(receipt.classList.contains('is-chest'));
    assert.match(receipt.textContent, /Bramble Snare · Rank 3 → 4/);
    updateAt(2499);
    assert.doesNotMatch(receipt.textContent, /Thornwall/);
    updateAt(2500);
    assert.match(receipt.textContent, /Awakened · Thornwall.*Bramble Snare · Rank 4 → 5.*block shots/s);
    updateAt(5000);
    assert.match(receipt.textContent, /Quicker Hex.*0\.72s between shots/);
    updateAt(7500);
    assert.equal(receipt.hidden, true);
    stats.abilityRanks['acorn-shower'] = 9;
    grant('acorn-shower');
    assert.match(receipt.textContent, /Ascended · Worldtree Fall.*Rank 9 → 10/);
    ui.destroy();
  } finally {
    dom.teardown();
  }
});

test('showLevelUp shows the resulting rank and reserves flames for the Awakening offer', () => {
  const dom = setupDom();
  try {
    const game = new GameManager('spell', undefined, 'wizard');
    const upgrades = new UpgradeSystem();
    const stats = game.playerStats;
    stats.level = 10;
    stats.abilityRanks['firefly-orbit'] = 1;
    stats.abilityRanks['bramble-snare'] = 4;
    stats.abilityRanks['spore-trail'] = 5;
    stats.abilityRanks['acorn-shower'] = 9;
    stats.upgradeCounts['move-speed'] = 2;

    const available = upgrades.getAvailable(stats);
    const offer = id => available.find(choice => choice.id === id);
    const ui = new UIManager(game, () => {}, CHARACTER, 'p.png', 'c.png');
    ui.showLevelUp([
      offer('firefly-orbit'), offer('woodland-magnet'), offer('move-speed')
    ], choice => upgrades.applyUpgrade(choice, stats), 'level', undefined, {
      rerollsRemaining: 1,
      onReroll: () => [offer('bramble-snare'), offer('spore-trail'), offer('acorn-shower')]
    });

    const [repeat, newAbility, stat] = dom.uiRoot.querySelectorAll('.upgrade-card');
    assert.equal(repeat.querySelector('.upgrade-rank-value')?.textContent, '2/10');
    assert.equal(newAbility.querySelector('.upgrade-rank-value')?.textContent, '1/10');
    assert.equal(stat.querySelector('.upgrade-rank-value'), null);
    assert.equal(stat.querySelector('.upgrade-pick-value')?.textContent, '3×');
    assert.equal(dom.uiRoot.querySelectorAll('.upgrade-awakening-flames').length, 0);

    dom.uiRoot.querySelector('.reroll-button').click();
    const [awakening, postAwakening, ascension] = dom.uiRoot.querySelectorAll('.upgrade-card');
    assert.equal(awakening.querySelector('.upgrade-rank-value')?.textContent, '5/10');
    assert.ok(awakening.classList.contains('is-rerolled'));
    assert.ok(awakening.classList.contains('is-awakening'));
    assert.match(awakening.textContent, /AWAKENING/);
    assert.equal(awakening.querySelector('.upgrade-awakening-flames')?.getAttribute('aria-hidden'), 'true');
    assert.equal(postAwakening.querySelector('.upgrade-rank-value')?.textContent, '6/10');
    assert.equal(postAwakening.classList.contains('is-awakening'), false);
    assert.equal(ascension.querySelector('.upgrade-rank-value')?.textContent, '10/10');
    assert.ok(ascension.classList.contains('is-ascension'));
    assert.match(ascension.textContent, /ASCENSION/);
    assert.equal(dom.uiRoot.querySelectorAll('.upgrade-awakening-flames').length, 1);

    awakening.click();
    assert.equal(stats.abilityRanks['bramble-snare'], 5);
    const awakeningReceipt = dom.uiRoot.querySelector('.upgrade-receipt');
    assert.match(awakeningReceipt.textContent, /Thornwall/);
    assert.match(awakeningReceipt.textContent, /5\/10/);

    assert.match(ascension.querySelector('.upgrade-select').textContent, /Ascend ability/i);
    ui.showLevelUp([offer('acorn-shower')], choice => upgrades.applyUpgrade(choice, stats));
    dom.uiRoot.querySelector('.is-ascension').click();
    assert.equal(stats.abilityRanks['acorn-shower'], 10);
    const receipt = dom.uiRoot.querySelector('.upgrade-receipt');
    assert.ok(receipt.classList.contains('is-ascension'));
    assert.match(receipt.textContent, /Ascension complete/i);
    assert.match(receipt.textContent, /Rank 10\/10/);
    assert.match(receipt.textContent, /Worldtree Fall/);

    ui.showLevelUp(upgrades.getBossChoices(stats), () => {}, 'boss');
    const relic = dom.uiRoot.querySelector('.boss-relic');
    assert.equal(relic.querySelector('.upgrade-rank-value')?.textContent, '1/3');
    assert.equal(relic.querySelector('.upgrade-awakening-flames'), null);

    ui.destroy();
  } finally {
    dom.teardown();
  }
});

test('showGameOver renders sorted HOW YOU FOUGHT damage breakdown bars', () => {
  const dom = setupDom();
  try {
    const game = new GameManager('spell', undefined, 'wizard');
    const ui = new UIManager(game, () => {}, CHARACTER, 'p.png', 'c.png');

    ui.showGameOver(() => {}, () => {}, undefined, [
      { id: 'firefly-orbit', label: 'Firefly Orbit', damage: 2500 },
      { id: 'weapon', label: 'Spell Charm', damage: 5000 },
      { id: 'crownfire', label: 'Crownfire', damage: 1500 },
      { id: 'companion', label: 'Mystery', damage: 1000 },
      { id: 'barkskin-ward', label: 'Barkskin Ward', damage: 0 }
    ]);

    const section = dom.uiRoot.querySelector('.damage-breakdown');
    assert.ok(section, 'Damage breakdown section should render');
    assert.match(section.textContent, /HOW YOU FOUGHT/);
    assert.match(section.textContent, /10,000 total/);

    const rows = section.querySelectorAll('.breakdown-row');
    assert.equal(rows.length, 4, 'Zero-damage entries should be excluded');
    assert.match(rows[0].querySelector('.breakdown-label').textContent, /Spell Charm/);
    assert.match(rows[0].querySelector('.breakdown-values').textContent, /5,000/);
    assert.match(rows[0].querySelector('.breakdown-values').textContent, /50%/);
    assert.equal(rows[0].querySelector('.breakdown-track i').style.width, '100.0%');

    assert.match(rows[1].querySelector('.breakdown-label').textContent, /Firefly Orbit/);
    assert.match(rows[1].querySelector('.breakdown-values').textContent, /25%/);
    assert.equal(rows[1].querySelector('.breakdown-track i').style.width, '50.0%');

    assert.match(rows[2].querySelector('.breakdown-label').textContent, /Crownfire/);
    assert.match(rows[3].querySelector('.breakdown-label').textContent, /Mystery/);

    // Without breakdown entries > 0, no HOW YOU FOUGHT section appears
    ui.showGameOver(() => {}, () => {}, undefined, [{ id: 'weapon', label: 'Spell Charm', damage: 0 }]);
    assert.equal(dom.uiRoot.querySelector('.damage-breakdown'), null);

    ui.destroy();
  } finally {
    dom.teardown();
  }
});

test('touch virtual joystick reveals on touchstart, normalizes vector [-1..1], and triggers mobile dash', () => {
  const domDesktop = setupDom({ coarse: false });
  try {
    const game = new GameManager('spell', undefined, 'wizard');
    let dashTaps = 0;
    const ui = new UIManager(game, () => {}, CHARACTER, 'p.png', 'c.png', {
      onDash: () => { dashTaps++; }
    });

    const controls = domDesktop.uiRoot.querySelector('.touch-controls');
    assert.equal(controls.hidden, true, 'Hidden initially on fine-pointer desktop');
    assert.deepEqual(ui.getTouchMoveVector(), { x: 0, y: 0 });

    // First touchstart on .game-ui reveals touch controls
    const gameUi = domDesktop.uiRoot.querySelector('.game-ui');
    gameUi.dispatchEvent({ type: 'touchstart', changedTouches: [] });
    assert.equal(controls.hidden, false);

    // Drag joystick base centered at (58, 58) with radius ~48.72px
    const base = domDesktop.uiRoot.querySelector('.joystick-base');
    base._rect = { left: 0, top: 0, width: 116, height: 116 };

    // Inside deadzone -> (0, 0)
    base.dispatchEvent({ type: 'touchstart', changedTouches: [{ identifier: 1, clientX: 60, clientY: 59 }] });
    assert.deepEqual(ui.getTouchMoveVector(), { x: 0, y: 0 });

    // Drag far right -> clamped to { x: 1, y: 0 }
    domDesktop.mockWindow.dispatchEvent({ type: 'touchmove', changedTouches: [{ identifier: 1, clientX: 258, clientY: 58 }] });
    const rightVec = ui.getTouchMoveVector();
    assert.ok(Math.abs(rightVec.x - 1) < 1e-6);
    assert.ok(Math.abs(rightVec.y) < 1e-6);

    // Drag diagonal -> normalized within unit circle [-1..1]
    domDesktop.mockWindow.dispatchEvent({ type: 'touchmove', changedTouches: [{ identifier: 1, clientX: 88, clientY: 88 }] });
    const diagVec = ui.getTouchMoveVector();
    assert.ok(diagVec.x > 0 && diagVec.x <= 1);
    assert.ok(diagVec.y > 0 && diagVec.y <= 1);
    assert.ok(Math.hypot(diagVec.x, diagVec.y) <= 1.0001);

    // Release -> resets to (0, 0)
    domDesktop.mockWindow.dispatchEvent({ type: 'touchend', changedTouches: [{ identifier: 1, clientX: 88, clientY: 88 }] });
    assert.deepEqual(ui.getTouchMoveVector(), { x: 0, y: 0 });

    // Mobile dash button triggers once on pointerdown + click
    const dashBtn = domDesktop.uiRoot.querySelector('.touch-dash-button');
    dashBtn.dispatchEvent({ type: 'pointerdown', button: 0, pointerType: 'touch' });
    dashBtn.click();
    assert.equal(dashTaps, 1);

    ui.destroy();
  } finally {
    domDesktop.teardown();
  }

  // Coarse-pointer screens show touch controls immediately
  const domCoarse = setupDom({ coarse: true });
  try {
    const game = new GameManager('spell', undefined, 'wizard');
    const ui = new UIManager(game, () => {}, CHARACTER, 'p.png', 'c.png');
    assert.equal(domCoarse.uiRoot.querySelector('.touch-controls').hidden, false);
    ui.destroy();
  } finally {
    domCoarse.teardown();
  }
});

test('Woods are Waking meter and Kill-Streak Combo badge render, update, complete, and hide cleanly', () => {
  const dom = setupDom();
  try {
    const game = new GameManager('spell', undefined, 'wizard');
    const ui = new UIManager(game, () => {}, CHARACTER, 'p.png', 'c.png');

    // Omitted fields -> both pills remain hidden
    const {
      wakingProgress: _wp,
      wakingRemainingMs: _wr,
      wakingKills: _wk,
      wakingGoal: _wg,
      wakingCompleted: _wc,
      ...baseSnap
    } = game.getHudSnapshot();
    ui.update(baseSnap);
    const wakingPill = dom.uiRoot.querySelector('.waking-pill');
    const comboPill = dom.uiRoot.querySelector('.combo-pill');
    assert.equal(wakingPill.hidden, true);
    assert.equal(comboPill.hidden, true);

    // Active waking meter (>60s) + combo below threshold (<2)
    ui.update({
      ...baseSnap,
      wakingKills: 12,
      wakingGoal: 28,
      wakingRemainingMs: 72000,
      wakingProgress: 12 / 28,
      wakingCompleted: false,
      comboCount: 1,
      comboMultiplier: 1,
      comboTimerRatio: 0.9
    });
    assert.equal(dom.uiRoot.querySelector('.status-strip').hidden, false);
    assert.equal(wakingPill.hidden, false);
    assert.match(wakingPill.textContent, /12 \/ 28/);
    assert.match(wakingPill.textContent, /1:12/);
    assert.equal(wakingPill.querySelector('.pill-progress').style.transform, 'scaleX(0.429)');
    assert.equal(comboPill.hidden, true, 'Combo badge stays hidden below 2x');

    // Update waking meter (<60s) + active combo without bonus multiplier
    ui.update({
      ...baseSnap,
      wakingKills: 24,
      wakingGoal: 28,
      wakingRemainingMs: 45000,
      wakingProgress: 24 / 28,
      wakingCompleted: false,
      comboCount: 4,
      comboMultiplier: 1,
      comboTimerRatio: 0.75
    });
    assert.match(wakingPill.textContent, /24 \/ 28/);
    assert.match(wakingPill.textContent, /45s/);
    assert.equal(comboPill.hidden, false);
    assert.match(comboPill.textContent, /4x Streak/);
    assert.equal(comboPill.classList.contains('is-hot'), false);
    assert.equal(comboPill.querySelector('.pill-progress').style.transform, 'scaleX(0.750)');

    // Waking completed celebration + hot combo with multiplier
    ui.update({
      ...baseSnap,
      wakingKills: 28,
      wakingGoal: 28,
      wakingRemainingMs: 0,
      wakingProgress: 1,
      wakingCompleted: true,
      comboCount: 10,
      comboMultiplier: 1.1,
      comboTimerRatio: 0.5
    });
    assert.equal(wakingPill.hidden, false);
    assert.ok(wakingPill.classList.contains('is-complete'));
    assert.match(wakingPill.textContent, /Woods Awakened! \+1 Reroll · \+8g/);
    assert.equal(comboPill.hidden, false);
    assert.ok(comboPill.classList.contains('is-hot'));
    assert.match(comboPill.textContent, /10x Streak · \+10%/);
    assert.equal(comboPill.querySelector('.pill-progress').style.transform, 'scaleX(0.500)');

    // Expired / reset -> both hide cleanly
    ui.update({
      ...baseSnap,
      wakingKills: 28,
      wakingGoal: 28,
      wakingRemainingMs: 0,
      wakingCompleted: false,
      comboCount: 0,
      comboMultiplier: 1,
      comboTimerRatio: 0
    });
    assert.equal(wakingPill.hidden, true);
    assert.equal(comboPill.hidden, true);

    ui.destroy();
  } finally {
    dom.teardown();
  }
});
