const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const { BALANCE } = require('../artifacts/ability-tests/game/config/balance.js');
const { enemyDamageMultiplier, scaledEnemyHealth } = require('../artifacts/ability-tests/game/core/EnemyScaling.js');
const { getTreasure, TREASURES, TREASURE_EFFECTS } = require('../artifacts/ability-tests/game/config/treasures.js');
const { TreasureRun } = require('../artifacts/ability-tests/game/core/TreasureRun.js');
const { GameManager } = require('../artifacts/ability-tests/game/core/GameManager.js');
const { CombatResolver } = require('../artifacts/ability-tests/game/core/CombatResolver.js');
const { ChestDrops } = require('../artifacts/ability-tests/game/core/ChestDrops.js');
const { MidnightBehavior } = require('../artifacts/ability-tests/game/core/MidnightBehavior.js');
const { FrankieFlock } = require('../artifacts/ability-tests/game/core/FrankieFlock.js');
const { TobiasSwim } = require('../artifacts/ability-tests/game/core/TobiasSwim.js');
const { SceneryNavigation } = require('../artifacts/ability-tests/game/core/SceneryNavigation.js');
const { BossSchedule, BOSS_WAIT_MS } = require('../artifacts/ability-tests/game/core/BossSchedule.js');
const { WOODLAND_SHRINE_REWARD } = require('../artifacts/ability-tests/game/core/RunEvents.js');
const { MarketProgress, emptyMarketProfile, goldForLevel } = require('../artifacts/ability-tests/game/core/MarketProgress.js');
const { UpgradeSystem } = require('../artifacts/ability-tests/game/systems/UpgradeSystem.js');

function loadTsWithPhaserMock() {
  const emittedEvents = [];
  const noop = () => undefined;
  const makeGraphics = () => {
    const target = { destroy: noop };
    const g = new Proxy(target, {
      get(obj, prop) {
        if (prop in obj) return obj[prop];
        return () => g;
      }
    });
    return g;
  };
  const makeSprite = (x, y, texture) => {
    const sprite = {
      x,
      y,
      texture: { key: texture },
      rotation: 0,
      alpha: 1,
      displayWidth: 30,
      displayHeight: 30,
      originY: 0.5,
      flipX: false,
      visible: true,
      data: {},
      anims: { isPaused: false, currentAnim: null, play: noop, setProgress: noop, stop() { this.isPaused = true; }, pause() { this.isPaused = true; }, resume() { this.isPaused = false; } },
      setData(k, v) { this.data[k] = v; return this; },
      getData(k) { return this.data[k]; },
      setDisplaySize(w, h) { this.displayWidth = w; this.displayHeight = h; return this; },
      setDepth() { return this; },
      setScale() { return this; },
      setOrigin() { return this; },
      setFlipX(f) { this.flipX = f; return this; },
      setRotation(r) { this.rotation = r; return this; },
      setPosition(nx, ny) { this.x = nx; this.y = ny; return this; },
      setAlpha(a) { this.alpha = a; return this; },
      setTint() { return this; },
      setVisible(v) { this.visible = v; return this; },
      play(key) { this.anims.currentAnim = { key }; return this; },
      destroy: noop
    };
    return sprite;
  };

  const scene = {
    events: { emit(event, ...args) { emittedEvents.push({ event, args }); } },
    textures: {
      exists: () => true,
      get: () => ({ getSourceImage: () => ({ width: 32, height: 32 }), setFilter: noop }),
      getFrame: () => ({ realHeight: 64 })
    },
    add: {
      graphics: () => makeGraphics(),
      container: (x, y, children = []) => ({
        x, y,
        list: children,
        getAt(i) { return this.list[i]; },
        setDepth() { return this; },
        setPosition(nx, ny) { this.x = nx; this.y = ny; return this; },
        destroy: noop
      }),
      image: (x, y, texture) => ({
        x, y, texture, width: 32, height: 32,
        setDepth() { return this; },
        setOrigin() { return this; },
        setTint() { return this; },
        setDisplaySize() { return this; },
        setVisible() { return this; },
        setRotation() { return this; },
        setPosition(nx, ny) { this.x = nx; this.y = ny; return this; },
        destroy: noop
      }),
      ellipse: (x, y) => ({
        x, y,
        setDepth() { return this; },
        setPosition(nx, ny) { this.x = nx; this.y = ny; return this; },
        setScale() { return this; },
        destroy: noop
      }),
      sprite: (x, y, texture) => {
        const s = makeSprite(x, y, texture);
        s.scene = scene;
        return s;
      }
    }
  };

  const phaser = {
    Math: {
      Clamp: (v, min, max) => Math.max(min, Math.min(max, v)),
      Linear: (a, b, t) => a + (b - a) * t
    },
    Textures: { FilterMode: { LINEAR: 1, NEAREST: 0 } }
  };

  const cache = new Map();
  function load(relPath) {
    const filename = path.resolve(relPath);
    if (cache.has(filename)) return cache.get(filename).exports;
    const mod = { exports: {} };
    cache.set(filename, mod);
    const source = fs.readFileSync(filename, 'utf8');
    const code = ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true }
    }).outputText;
    vm.runInNewContext(code, {
      module: mod,
      exports: mod.exports,
      Math,
      Number,
      Set,
      Map,
      Array,
      Object,
      Infinity,
      performance,
      console,
      window: {
        matchMedia: () => ({ matches: false, addEventListener: noop, removeEventListener: noop })
      },
      document: {
        createElement: () => {
          const el = {
            className: '',
            hidden: false,
            textContent: '',
            innerHTML: '',
            style: {},
            setAttribute: noop,
            querySelector: () => el,
            remove: noop
          };
          return el;
        },
        querySelector: () => ({ append: noop }),
        getElementById: () => ({ append: noop })
      },
      require(specifier) {
        if (specifier === 'phaser') return phaser;
        if (/\.(png|jpe?g|webp|gif|svg)$/i.test(specifier)) return specifier;
        const base = path.resolve(path.dirname(filename), specifier);
        if (fs.existsSync(`${base}.ts`)) return load(`${base}.ts`);
        if (fs.existsSync(base) && fs.statSync(base).isFile()) return require(base);
        return require(specifier);
      }
    });
    return mod.exports;
  }

  return { scene, emittedEvents, load };
}

test('Stage 2 market bonuses scale magnet radius, extra chest drops, and all four companion charms', () => {
  const profile = {
    ...emptyMarketProfile(),
    ranks: {
      'wayfinder-stone': 2,
      'mooncat-bell': 50,
      'midnight-collar': 50,
      'frankie-whistle': 50,
      'tobias-lure': 50
    }
  };

  // Wayfinder Stone rank 2: +40% magnetMultiplier (1.4x) and +10% extraChestChance (0.10)
  const hailey = new GameManager('spell', profile, 'hailey');
  assert.ok(Math.abs(hailey.playerStats.xpMagnetRangeMultiplier - 1.35 * 1.4) < 1e-6);
  assert.ok(Math.abs(hailey.marketBonuses.extraChestChance - 0.10) < 1e-6);

  // ChestDrops applies bonusChance on top of base 40%
  const nav = new SceneryNavigation(false);
  const baseDrops = new ChestDrops(nav, () => 0.45);
  baseDrops.advanceToLevel(2);
  assert.equal(baseDrops.pending, 0);
  const luckyDrops = new ChestDrops(nav, () => 0.45);
  luckyDrops.advanceToLevel(2, hailey.marketBonuses.extraChestChance);
  assert.equal(luckyDrops.pending, 2);

  // XPOrb uses magnetMultiplier when pulling orbs beyond base magnetRange
  const { scene, load } = loadTsWithPhaserMock();
  const { XPOrb } = load('src/game/entities/XPOrb.ts');
  const distBeyondBase = BALANCE.xp.magnetRange + 35; // 185px: outside 150px base, inside 150 * 1.4 = 210px
  const orb = new XPOrb(scene, distBeyondBase, 0, 5);
  orb.update(100, { x: 0, y: 0 }, 1);
  assert.equal(orb.position.x, distBeyondBase, 'orb stays put without magnetMultiplier');
  orb.update(100, { x: 0, y: 0 }, 1.4);
  assert.ok(orb.position.x < distBeyondBase, 'orb pulls toward player when magnetMultiplier expands range');

  // Companion damage multipliers for Mystery, Midnight, Frankie, Tobias
  const wizBase = new GameManager('spell', undefined, 'wizard');
  const wizCharmed = new GameManager('spell', profile, 'wizard');
  assert.ok(Math.abs(wizCharmed.playerStats.mysteryDamage - wizBase.playerStats.mysteryDamage * 1.3) < 1e-6);

  const midBase = new MidnightBehavior({ x: 0, y: 0 }, undefined, new GameManager('spell', undefined, 'hailey').playerStats);
  const midCharmed = new MidnightBehavior({ x: 0, y: 0 }, undefined, hailey.playerStats);
  assert.equal(midCharmed.swatPower.damage, Math.round(midBase.swatPower.damage * 1.3));

  const frankBase = new FrankieFlock(new GameManager('spell', undefined, 'sheldon').playerStats);
  const frankCharmed = new FrankieFlock(new GameManager('spell', profile, 'sheldon').playerStats);
  assert.equal(frankCharmed.damage, Math.round(frankBase.damage * 1.3));

  const tobBase = new TobiasSwim(new GameManager('spell', undefined, 'ron').playerStats);
  const tobCharmed = new TobiasSwim(new GameManager('spell', profile, 'ron').playerStats);
  assert.equal(tobCharmed.damage, Math.round(tobBase.damage * 1.3));
});

function loadGameScene(dependencies) {
  const source = fs.readFileSync(path.resolve(__dirname, '../src/game/phaser/scenes/GameScene.ts'), 'utf8');
  const code = ts.transpileModule(source.replaceAll('import.meta.env.DEV', 'false'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true }
  }).outputText;
  const exports = {};
  vm.runInNewContext(code, { exports, require: id => dependencies[id] ?? {} });
  return new exports.GameScene();
}

test('scheduled boss fights play their own music and award qualifying Legendary treasures alongside the chest', () => {
  const requests = [];
  const prefetches = [];
  const dependencies = {
    phaser: { Scene: class {} },
    '../../systems/AudioSystem': { audioSystem: {
      setMusicMode: (...args) => requests.push(args),
      prefetchMusic: (...args) => prefetches.push(args),
      play() {}
    } },
    '../../entities/EnemyController': { EnemyController: class {} },
    '../../entities/XPOrb': { XPOrb: class {} },
    '../../config/squirrelChief': { SQUIRREL_CHIEF: { xp: 1 } },
    '../../config/ovenBoss': { OVEN: { xp: 1 } },
    '../../config/stagBoss': { STAG: { xp: 1 } },
    '../../config/buzzardBoss': { BUZZARD: { xp: 1 } },
    '../../config/kingBoss': { KING: { xp: 1 } },
    '../../config/siltbeakBoss': { SILTBEAK: { xp: 500 } }
  };
  const scene = loadGameScene(dependencies);
  scene.gameManager = new GameManager('spell', undefined, 'wizard', new BossSchedule());
  scene.simulateBossSchedule = true;
  scene.player = { position: { x: 1, y: 1 } };
  scene.events = { emit() {} };
  scene.abilities = { simulation: { noteKill() {} } };
  scene.runEvents = { announce() {} };
  const drops = [];
  scene.chestSystem = {
    dropChest(_position, _carrier, treasure, bossReward) { drops.push({ kind: 'chest', treasure, bossReward }); },
    dropBoss(_position, treasure) { drops.push({ kind: 'boss', treasure }); }
  };
  let hasRelicChoices = true;
  scene.upgradeSystem = { getBossChoices: () => hasRelicChoices ? [{}] : [] };
  let keepWandering;
  scene.uiManager = { showVictory(continueRun) { keepWandering = continueRun; }, hideOverlay() {} };
  const encounters = { chief: 'squirrelChief', oven: 'oven', stag: 'stag', buzzard: 'buzzard', king: 'king', siltbeak: 'siltbeak' };
  for (const system of Object.values(encounters)) {
    scene[system] = {
      spawnEncounter(position, enemies) {
        this.boss = { position, isBoss: true, isDead: false };
        enemies.push(this.boss);
      },
      legendaryChallengeComplete: system === 'stag' || system === 'buzzard',
      defeated() {}
    };
  }

  scene.syncBattleMusic();
  assert.deepEqual(requests.at(-1), ['woods']);
  assert.deepEqual(prefetches, []);
  for (const id of [...Object.keys(encounters), 'oven']) {
    scene.gameManager.elapsedMs += BOSS_WAIT_MS - 10_000;
    scene.syncBattleMusic();
    assert.deepEqual(prefetches.at(-1), ['boss', id]);
    assert.deepEqual(requests.at(-1), ['woods']);
    scene.gameManager.elapsedMs += 10_000;
    scene.spawnDueBoss();
    assert.deepEqual(requests.at(-1), ['boss', id]);
    const { boss } = scene[encounters[id]];
    boss.isDead = true;
    scene.syncBattleMusic();
    assert.deepEqual(requests.at(-1), ['woods'], 'a stale scheduled boss ID does not play its theme');
    hasRelicChoices = id !== 'buzzard';
    scene.killEnemy(boss);
    assert.deepEqual(requests.at(-1), ['woods']);
    if (id === 'stag') assert.deepEqual(drops.at(-1), { kind: 'boss', treasure: 'borrowed-herd-banner' });
    if (id === 'buzzard') assert.deepEqual(drops.at(-1), { kind: 'chest', treasure: 'autumn-hourglass', bossReward: true });
    if (id === 'chief') assert.equal(drops.at(-1).bossReward, true);
    if (id === 'oven') assert.equal(drops.at(-1).treasure, undefined);
    if (id === 'king') {
      assert.equal(scene.gameManager.victorious, true);
      scene.showVictory();
      scene.togglePause();
      assert.equal(scene.gameManager.victoryChoicePending, true);
      assert.equal(scene.gameManager.bossSchedule.upcoming(scene.gameManager.elapsedMs), undefined);
      keepWandering();
      assert.equal(scene.gameManager.bossSchedule.upcoming(scene.gameManager.elapsedMs).id, 'siltbeak');
    }
  }

  scene.enemies.push({ isBoss: true, isDead: false });
  scene.syncBattleMusic();
  assert.deepEqual(requests.at(-1), ['boss'], 'an unscheduled encounter uses the generic boss score');

  const bossProjectile = { damageSource: 'boss-direct', isDead: false };
  const enemyProjectile = { damageSource: 'direct', isDead: false };
  scene.acorns.push(bossProjectile, enemyProjectile);
  scene.spawnDueBoss(true);
  assert.equal(bossProjectile.isDead, true, 'skipping a countdown retires the previous boss projectiles');
  assert.equal(enemyProjectile.isDead, false);
});

test('the run presents one chest menu, preserves its treasure on reroll, and applies only the selected card', () => {
  const scene = loadGameScene({
    phaser: { Scene: class {} },
    '../../systems/AudioSystem': { audioSystem: { play() {} } },
    '../../config/abilities': require('../artifacts/ability-tests/game/config/abilities.js'),
    '../../config/bossAbilities': require('../artifacts/ability-tests/game/config/bossAbilities.js'),
    '../../config/companions': require('../artifacts/ability-tests/game/config/companions.js'),
    '../../core/UpgradeProgress': require('../artifacts/ability-tests/game/core/UpgradeProgress.js')
  });
  const game = new GameManager();
  scene.gameManager = game;
  scene.upgradeSystem = new UpgradeSystem(() => .5);
  scene.practiceRun = true;
  scene.player = { position: { x: 0, y: 0 } };
  scene.events = { emit() {} };
  scene.abilities = { sync() {} };
  const menus = [];
  scene.uiManager = {
    showLevelUp(choices, choose, source, _note, actions) {
      menus.push({ choices, choose, source, actions });
    }
  };

  assert.equal(game.openChestUpgrade('chest', 'honeycomb-jar'), true);
  scene.showLevelUpOnce();
  const normal = menus.at(-1);
  assert.equal(normal.source, 'chest');
  assert.equal(normal.choices.length, 3);
  assert.ok(normal.choices.some(choice => choice.id === 'honeycomb-jar'));
  const rerolled = normal.actions.onReroll();
  assert.ok(rerolled.some(choice => choice.id === 'honeycomb-jar'));
  const ordinary = rerolled.find(choice => !getTreasure(choice.id));
  normal.choose(ordinary);
  assert.equal(game.playerStats.upgradeCounts[ordinary.id], 1);
  assert.equal(game.playerStats.upgradeCounts['honeycomb-jar'] ?? 0, 0);
  assert.equal(game.state, 'Playing');
  assert.equal(menus.length, 1);

  assert.equal(game.openChestUpgrade('boss', 'autumn-hourglass'), false);
  game.update(6000);
  assert.equal(game.state, 'LevelUpPaused');
  scene.showLevelUpOnce();
  const boss = menus.at(-1);
  assert.equal(boss.source, 'boss');
  assert.equal(boss.choices.length, 3);
  boss.choose(boss.choices.find(choice => choice.id === 'autumn-hourglass'));
  assert.equal(game.playerStats.upgradeCounts['autumn-hourglass'], 1);
  assert.ok(Object.values(game.playerStats.bossAbilityRanks).every(rank => rank === 0));
  assert.equal(game.state, 'Playing');
  assert.equal(menus.length, 2);

  game.addXp(game.xpToNextLevel);
  game.update(10000);
  scene.showLevelUpOnce();
  const level = menus.at(-1);
  assert.equal(level.source, 'level');
  assert.ok(level.choices.every(choice => !getTreasure(choice.id)));
});

test('Stage 2 CollisionSystem + CombatResolver attribute projectile & boss damage into breakdown', () => {
  const { load } = loadTsWithPhaserMock();
  const { CollisionSystem } = load('src/game/systems/CollisionSystem.ts');

  const game = new GameManager('crossbow', undefined, 'wizard');
  const combat = new CombatResolver(
    () => {},
    (amount, source) => game.recordDamage(source, amount)
  );
  const collisions = new CollisionSystem();

  const bossEnemy = {
    id: 101,
    isBoss: true,
    isDead: false,
    position: { x: 200, y: 200 },
    radius: 30,
    health: 500,
    takeDamage(amount) {
      this.health -= amount;
      this.isDead = this.health <= 0;
      return this.isDead;
    },
    separate: () => undefined
  };

  let hitMarked = 0;
  const projectile = {
    isDead: false,
    position: { x: 205, y: 200 },
    radius: 10,
    damage: 42,
    source: 'weapon',
    hitEnemyIds: new Set(),
    markHit: () => { hitMarked++; },
    spawnSplits: () => undefined
  };

  collisions.update(
    1000,
    { isDashing: false, isHitInvulnerable: false, position: { x: 0, y: 0 }, radius: 14 },
    game,
    [bossEnemy],
    [projectile],
    [],
    combat.damage,
    []
  );

  // Ability and companion hits share the same damage multiplier and attribution.
  combat.damage(bossEnemy, 18, 'firefly-orbit');
  combat.damage(bossEnemy, 12, 'companion');

  assert.equal(hitMarked, 1);
  assert.equal(bossEnemy.health, 356);
  const breakdown = game.getDamageBreakdown();
  assert.deepEqual(breakdown.map(entry => [entry.id, entry.damage]), [
    ['weapon', 84],
    ['firefly-orbit', 36],
    ['companion', 24]
  ]);
});

test('Stage 2 Woodland Shrine reward syncs HP, frenzy speed, bonusGold, XP, and shrine compass style', () => {
  const { scene, load } = loadTsWithPhaserMock();
  const { PlayerController } = load('src/game/entities/PlayerController.ts');
  const { getPlayerCharacter } = load('src/game/config/playerCharacters.ts');
  const { COMPASS_STYLES } = load('src/game/systems/CompassSystem.ts');

  assert.ok(COMPASS_STYLES.shrine, 'CompassSystem defines style for shrine targets');

  const baseGame = new GameManager('spell', undefined, 'wizard');
  const boostedGame = new GameManager('spell', undefined, 'wizard');
  boostedGame.playerStats.health = 50;
  boostedGame.grantShrineReward(WOODLAND_SHRINE_REWARD);

  assert.equal(boostedGame.playerStats.health, 50 + WOODLAND_SHRINE_REWARD.heal);
  assert.equal(boostedGame.bonusGold, WOODLAND_SHRINE_REWARD.bonusGold);
  assert.ok(boostedGame.playerStats.shrineMoveSpeedBonus > 0);
  assert.ok(boostedGame.xp >= WOODLAND_SHRINE_REWARD.xpBurst);

  const wizard = getPlayerCharacter('wizard');
  const normalPlayer = new PlayerController(scene, baseGame.playerStats, wizard, 1600, 1600);
  const shrinePlayer = new PlayerController(scene, boostedGame.playerStats, wizard, 1600, 1600);
  normalPlayer.update(200, { x: 1, y: 0 });
  shrinePlayer.update(200, { x: 1, y: 0 });
  assert.ok(shrinePlayer.position.x > normalPlayer.position.x, 'shrineMoveSpeedBonus increases movement distance');

  // MarketProgress settleRun banks bonusGold alongside level gold
  const storageMap = new Map();
  const mockStorage = {
    getItem: k => storageMap.has(k) ? storageMap.get(k) : null,
    setItem: (k, v) => storageMap.set(k, String(v))
  };
  const market = new MarketProgress(mockStorage);
  const settled = market.settleRun(boostedGame.runId, 10, boostedGame.bonusGold);
  assert.equal(settled.status, 'awarded');
  assert.equal(settled.goldEarned, goldForLevel(10) + WOODLAND_SHRINE_REWARD.bonusGold);
});

test('Stage 2 weapon shots, chests, and rare rocks emit audio:play SFX events', () => {
  const { scene, emittedEvents, load } = loadTsWithPhaserMock();
  const { WeaponSystem } = load('src/game/systems/WeaponSystem.ts');
  const { ChestSystem } = load('src/game/systems/ChestSystem.ts');
  const { RareRockSystem } = load('src/game/systems/RareRockSystem.ts');

  const nav = new SceneryNavigation(false);
  const targetEnemy = { id: 1, isDead: false, position: { x: 180, y: 0 }, radius: 12 };

  for (const weaponId of ['spell', 'crossbow', 'boomerang', 'lantern']) {
    emittedEvents.length = 0;
    const gm = new GameManager(weaponId, undefined, 'wizard');
    const ws = new WeaponSystem(scene);
    ws.update(500, { x: 0, y: 0 }, gm.playerStats, [targetEnemy], []);
    assert.ok(
      emittedEvents.some(e => e.event === 'audio:play' && e.args[0] === `shot-${weaponId}`),
      `expected shot-${weaponId} audio:play event`
    );
  }

  // ChestSystem emits 'chest' on pickup
  emittedEvents.length = 0;
  const chestSystem = new ChestSystem(scene, nav);
  const chestRolls = [.99, .05, .5];
  chestSystem.drops = new ChestDrops(nav, () => chestRolls.shift());
  const gmChest = new GameManager('spell', undefined, 'wizard');
  chestSystem.dropChest({ x: 500, y: 500 }, 'elite');
  const collected = chestSystem.update(16, { x: 500, y: 500 }, gmChest);
  assert.ok(collected);
  assert.ok(emittedEvents.some(e => e.event === 'audio:play' && e.args[0] === 'chest'));
  assert.equal(gmChest.upgradeSource, 'chest');
  assert.equal(getTreasure(collected.treasure).rarity, 'rare');
  assert.equal(gmChest.upgradeTreasure, collected.treasure);
  assert.equal(collected.carrier, 'elite');
  assert.deepEqual({ ...collected.position }, { x: 500, y: 500 });
  gmChest.resumeAfterUpgrade();
  assert.equal(chestSystem.update(16, { x: 500, y: 500 }, gmChest), undefined);

  // RareRockSystem emits 'rock' on pickup
  emittedEvents.length = 0;
  const wallet = new MarketProgress(null);
  const rocks = new RareRockSystem(scene, nav, wallet, true);
  const dropped = rocks.drops.spawnNear({ x: 800, y: 800 });
  assert.ok(dropped);
  rocks.update(16, dropped.position, true);
  assert.ok(emittedEvents.some(e => e.event === 'audio:play' && e.args[0] === 'rock'));
});

test('earned chests are never free: each roll sends a golden elite carrier instead, retrying until one spawns', () => {
  const { scene, load } = loadTsWithPhaserMock();
  const { ChestSystem } = load('src/game/systems/ChestSystem.ts');
  const chestSystem = new ChestSystem(scene, new SceneryNavigation(false));
  const gm = new GameManager('spell', undefined, 'wizard');
  let carriers = 0, canSpawn = false;
  chestSystem.spawnCarrier = () => { if (!canSpawn) return false; carriers++; return true; };
  chestSystem.drops.advanceToLevel(gm.level);   // settle this level's own roll first
  chestSystem.drops.pending = 2;

  chestSystem.update(16, { x: 500, y: 500 }, gm);
  assert.equal(carriers, 0); assert.equal(chestSystem.drops.pending, 2, 'a failed spawn keeps the chest owed');
  assert.equal(chestSystem.drops.chests.length, 0, 'no free chest is placed');

  canSpawn = true;
  chestSystem.update(500, { x: 500, y: 500 }, gm);
  assert.equal(carriers, 1); assert.equal(chestSystem.drops.pending, 1);
  chestSystem.update(500, { x: 500, y: 500 }, gm);
  assert.equal(carriers, 2); assert.equal(chestSystem.drops.pending, 0);
  assert.equal(chestSystem.drops.chests.length, 0, 'chests only appear when the elite falls');
});

test('Stage 2 lead and reinforcement squirrels close in on opposite flanks', () => {
  const { scene, load } = loadTsWithPhaserMock();
  const { EnemySpawner } = load('src/game/systems/EnemySpawner.ts');
  const nav = new SceneryNavigation(false);
  const spawner = new EnemySpawner(scene, nav);
  const camera = { worldView: { left: 960, right: 2240, top: 1240, bottom: 1960 } };
  const player = { x: 1600, y: 1600 };
  const enemies = [];

  spawner.spawnEnemy = () => undefined;
  const spawned = spawner.spawnOpeningPack(player, camera, 0, enemies, BALANCE.spawner.openingPackCount);
  assert.equal(spawned.length, 3);
  spawner.update(BALANCE.spawner.openingReinforcementDelayMs, player, camera, enemies, 0, 5);
  assert.equal(enemies.length, 7);
  assert.ok(enemies.slice(0, 3).every(e => e.position.x < player.x));
  assert.ok(enemies.slice(3).every(e => e.position.x > player.x));
  assert.ok(spawned.every(e => e.maxHealth === BALANCE.enemy.health && e.contactDamage === BALANCE.enemy.contactDamage));
  for (const squirrel of enemies.slice(spawned.length)) {
    assert.equal(squirrel.maxHealth, scaledEnemyHealth(BALANCE.enemy.health, 5, 0));
    assert.equal(squirrel.contactDamage, Math.round(BALANCE.enemy.contactDamage * enemyDamageMultiplier(5)));
  }
  for (const squirrel of enemies) {
    assert.equal(squirrel.variant, 'brown');
    const distBefore = Math.hypot(squirrel.position.x - player.x, squirrel.position.y - player.y);
    squirrel.update(100, player, 0);
    const distAfter = Math.hypot(squirrel.position.x - player.x, squirrel.position.y - player.y);
    assert.ok(distAfter < distBefore, 'opening ambush squirrels immediately close in on the player');
  }
});

test('Stage 2 timed Squirrel Chief encounter, attacks, and defeat rewards', () => {
  const { scene, emittedEvents, load } = loadTsWithPhaserMock();
  const { SquirrelChiefSystem } = load('src/game/systems/SquirrelChiefSystem.ts');
  const { SQUIRREL_CHIEF } = load('src/game/config/squirrelChief.ts');
  const { ChestSystem } = load('src/game/systems/ChestSystem.ts');
  const { XPOrb } = load('src/game/entities/XPOrb.ts');

  const nav = new SceneryNavigation(false);
  const gm = new GameManager('spell', undefined, 'wizard');
  const chestSystem = new ChestSystem(scene, nav);
  const enemies = [];
  const xpOrbs = [];
  const firedAcorns = [];

  const squirrelChief = new SquirrelChiefSystem(
    scene,
    gm,
    nav,
    (damage) => gm.damagePlayer(damage),
    (origin, directions, speed) => {
      for (const d of directions) firedAcorns.push({ origin, direction: d, speed });
    }
  );

  const player = { x: 1600, y: 1600 };
  squirrelChief.update(16, player, 18);
  assert.equal(squirrelChief.boss, undefined);

  gm.update(BOSS_WAIT_MS);
  assert.equal(gm.bossSchedule.startDue(gm.elapsedMs)?.id, 'chief');
  squirrelChief.spawnEncounter(player, enemies);
  assert.ok(squirrelChief.boss, 'Squirrel Chief spawns on request at level 1');
  assert.equal(enemies.length, 1);
  assert.equal(squirrelChief.boss.health, SQUIRREL_CHIEF.health);
  assert.ok(emittedEvents.some(e => e.event === 'audio:play' && e.args[0] === 'boss-spawn'));

  // Advance through arrival -> stalking -> barrageWindup -> fires 5 acorns
  squirrelChief.update(SQUIRREL_CHIEF.introductionMs + 10, player, 18);
  squirrelChief.update(SQUIRREL_CHIEF.stalkMs + 10, player, 18);
  assert.equal(squirrelChief.encounter.phase, 'barrageWindup');
  squirrelChief.update(SQUIRREL_CHIEF.barrageWindupMs + 10, player, 18);
  assert.equal(firedAcorns.length, SQUIRREL_CHIEF.barrageCount);

  // Advance through stalking -> chargeWindup -> charging -> catchBreath (1.3x vulnerability)
  squirrelChief.update(SQUIRREL_CHIEF.stalkMs + SQUIRREL_CHIEF.barrageRestMs + 10, player, 18);
  assert.equal(squirrelChief.encounter.phase, 'chargeWindup');
  squirrelChief.update(SQUIRREL_CHIEF.chargeWindupMs + 10, player, 18);
  assert.equal(squirrelChief.encounter.phase, 'charging');
  squirrelChief.update(1000, player, 18);
  assert.equal(squirrelChief.encounter.phase, 'catchBreath');
  squirrelChief.boss.update(16, { x: 1600, y: 1600 });
  assert.equal(squirrelChief.boss.vulnerability, SQUIRREL_CHIEF.vulnerableMultiplier);

  // Defeat via CombatResolver (mirroring GameScene.killEnemy wiring)
  const combat = new CombatResolver(enemy => {
    gm.recordKill();
    if (enemy === squirrelChief.boss) {
      squirrelChief.defeated();
      assert.equal(gm.bossSchedule.defeat('chief', gm.elapsedMs), true);
      chestSystem.dropChest(enemy.position);
      gm.bonusGold += 3;
      xpOrbs.push(new XPOrb(scene, enemy.position.x, enemy.position.y, SQUIRREL_CHIEF.xp));
    }
  });
  combat.damage(squirrelChief.boss, squirrelChief.boss.health);
  assert.equal(squirrelChief.encounter.defeated, true);
  assert.equal(gm.getHudSnapshot().nextBossName, 'Oven');
  assert.equal(gm.getHudSnapshot().nextBossRemainingMs, BOSS_WAIT_MS);
  assert.equal(chestSystem.drops.chests.length, 1, 'defeating Squirrel Chief drops a guaranteed chest');
  assert.equal(gm.bonusGold, 3);
  assert.equal(xpOrbs.length, 1);
  assert.equal(xpOrbs[0].value, SQUIRREL_CHIEF.xp);
  squirrelChief.destroy();
});

test('Stage 2 recordKill() drives combo damage in CollisionSystem, combo XP in GameManager, and consumeWakingReward()', () => {
  const { load } = loadTsWithPhaserMock();
  const { CollisionSystem } = load('src/game/systems/CollisionSystem.ts');

  const gm = new GameManager('spell', undefined, 'wizard');
  const initialRerolls = gm.rerollsRemaining;
  const collisions = new CollisionSystem();
  const combat = new CombatResolver(
    () => gm.recordKill(),
    (amount, source) => gm.recordDamage(source, amount)
  );

  // Build a 10-kill streak -> 1.10x damage and XP multiplier
  for (let i = 0; i < 10; i++) gm.recordKill();
  assert.equal(gm.comboCount, 10);
  assert.ok(Math.abs(gm.getComboDamageMultiplier() - 1.1) < 1e-9);

  const enemy = {
    id: 501,
    isDead: false,
    position: { x: 100, y: 100 },
    radius: 15,
    health: 200,
    takeDamage(amount) {
      this.health -= amount;
      this.isDead = this.health <= 0;
      return this.isDead;
    }
  };
  const projectile = {
    isDead: false,
    position: { x: 100, y: 100 },
    radius: 8,
    damage: 20,
    source: 'weapon',
    hitEnemyIds: new Set(),
    markHit() { this.isDead = true; },
    spawnSplits() {}
  };

  collisions.update(
    500,
    { isDashing: false, isHitInvulnerable: false, position: { x: 0, y: 0 }, radius: 18 },
    gm,
    [enemy],
    [projectile],
    [],
    combat.damage,
    []
  );
  // The combo bonus and global damage multiplier stack.
  assert.ok(Math.abs(enemy.health - 156) < 1e-6, 'CollisionSystem scales projectile damage by combo multiplier');

  // Complete remaining 18 kills within 90s to trigger Woods are waking reward (28 total)
  for (let i = 0; i < 18; i++) gm.recordKill();
  assert.equal(gm.wakingCompleted, true);
  assert.equal(gm.consumeWakingReward(), true);
  assert.equal(gm.consumeWakingReward(), false);
  assert.equal(gm.rerollsRemaining, initialRerolls + 1);
  assert.equal(gm.bonusGold, 8);
});

test('Stage 2 Level 3 dispatches a golden hedgehog before other elite carriers', () => {
  const { scene, load } = loadTsWithPhaserMock();
  const { ChestSystem } = load('src/game/systems/ChestSystem.ts');
  const { EnemyController } = load('src/game/entities/EnemyController.ts');
  const { RunEventSystem } = load('src/game/systems/RunEventSystem.ts');

  const nav = new SceneryNavigation(false);
  const chestSystem = new ChestSystem(scene, nav);
  const runEvents = new RunEventSystem(scene, nav);
  chestSystem.drops = new ChestDrops(nav, () => 0.99);
  const player = { x: 1600, y: 1600 };
  const camera = { worldView: { left: 960, right: 2240, top: 1240, bottom: 1960 } };
  const enemies = [];
  const spawner = {
    spawnEnemy: () => new EnemyController(scene, 700, 1600, 0, nav, undefined, 'brown', 3)
  };

  const gm = new GameManager('spell', undefined, 'wizard');
  chestSystem.spawnCarrier = kind => runEvents.spawnElite(gm.level, 0, player, camera, enemies, spawner, kind);
  gm.level = 2;
  chestSystem.update(500, player, gm);
  assert.equal(enemies.length, 0, 'no guaranteed carrier at level 2');
  runEvents.update(BALANCE.elite.firstMs - 1000, true, gm.level, 0, player, camera, enemies, spawner);

  gm.level = 3;
  chestSystem.drops.pending++;
  chestSystem.update(500, player, gm);
  assert.deepEqual(enemies.map(enemy => enemy.variant), ['hedgehog']);
  assert.equal(enemies[0].elite, true);
  assert.equal(enemies[0].featuredChestCarrier, true);
  assert.equal(chestSystem.drops.pending, 1);
  assert.equal(chestSystem.drops.chests.length, 0);

  runEvents.update(1000, true, gm.level, 0, player, camera, enemies, spawner);
  chestSystem.update(500, player, gm);
  assert.equal(enemies.length, 1, 'both elite sources wait through the featured encounter opening');
  assert.equal(chestSystem.drops.pending, 1);

  runEvents.update(7500, true, gm.level, 0, player, camera, enemies, spawner);
  chestSystem.update(500, player, gm);
  assert.deepEqual(enemies.map(enemy => enemy.variant), ['hedgehog', 'brown', 'brown']);
  assert.deepEqual(enemies.map(enemy => enemy.featuredChestCarrier), [true, false, false]);
  assert.equal(chestSystem.drops.pending, 0);
  runEvents.destroy();
});

test('stampede lanes resolve after contact, including a final-step hit absorbed by a ward', () => {
  const { scene, load } = loadTsWithPhaserMock();
  const { RunEventSystem } = load('src/game/systems/RunEventSystem.ts');
  const { CollisionSystem } = load('src/game/systems/CollisionSystem.ts');
  const runEvents = new RunEventSystem(scene, new SceneryNavigation(false, false, true));
  const game = new GameManager('spell');
  game.playerStats.abilityRanks['barkskin-ward'] = 1;
  const player = { x: 1600, y: 1600 };
  const enemies = [];
  const lanes = runEvents.launchStampede(player, 2, 1, 1);
  assert.deepEqual(Array.from(lanes, read => read()), ['pending', 'pending']);

  const frameMs = 6000;
  runEvents.update(frameMs, false, 1, 0, player, undefined, enemies, undefined);
  assert.equal(enemies.length, 2);
  for (const enemy of enemies) enemy.update(frameMs, player, 0);
  assert.deepEqual(Array.from(lanes, read => read()), ['pending', 'pending'], 'movement finished but contact is still pending');

  const collisions = new CollisionSystem();
  const health = game.playerStats.health;
  collisions.update(frameMs, { position: enemies[1].position, radius: 18 }, game, enemies, [], [], () => {});
  assert.equal(game.playerStats.health, health, 'the ward absorbed the hit');
  assert.deepEqual(Array.from(lanes, read => read()), ['dodged', 'hit']);
  collisions.update(frameMs + 1000, { position: enemies[0].position, radius: 18 }, game, enemies, [], [], () => {});
  assert.deepEqual(Array.from(lanes, read => read()), ['dodged', 'hit'], 'normal contact later cannot spoil a dodge');
  runEvents.destroy();
});

test('Stage 2 opening squirrels handle a zeroed camera view and ring enemies scale with player level', () => {
  const { scene, load } = loadTsWithPhaserMock();
  scene.add.sprite = (x, y, texture) => ({
    x,
    y,
    scene,
    texture: { key: texture },
    displayHeight: 36,
    originY: 0.5,
    anims: { isPaused: false, pause() { this.isPaused = true; }, resume() { this.isPaused = false; }, stop() { this.isPaused = true; } },
    data: {},
    setData(k, v) { this.data[k] = v; return this; },
    getData(k) { return this.data[k]; },
    setTint(c) { this.tint = c; return this; },
    setDepth() { return this; },
    setScale() { return this; },
    setPosition(nx, ny) { this.x = nx; this.y = ny; return this; },
    play() { return this; },
    destroy: () => undefined
  });
  const phaserMod = load('src/game/systems/EnemySpawner.ts');
  const { EnemySpawner } = phaserMod;
  const { RunEventSystem } = load('src/game/systems/RunEventSystem.ts');

  const nav = new SceneryNavigation(false);
  const spawner = new EnemySpawner(scene, nav);
  const player = { x: 1600, y: 1600 };

  // Frame-0 camera with zeroed worldView still places the lead flank relative to the player.
  const zeroViewCamera = { width: 1280, height: 720, worldView: { left: 0, right: 0, top: 0, bottom: 0 } };
  const opening = [];
  spawner.spawnOpeningPack(player, zeroViewCamera, 0, opening, 7);
  assert.equal(opening.length, 3);
  for (const squirrel of opening) {
    assert.ok(squirrel.position.x < player.x);
    assert.ok(Math.abs(Math.hypot(squirrel.position.x - player.x, squirrel.position.y - player.y) -
      BALANCE.spawner.openingLeadDistance) < 0.001);
  }

  // Ring enemies use the current level for their variant and stats.
  const runEvents = new RunEventSystem(scene, nav);
  const lv1Ring = [];
  const lv10Ring = [];
  runEvents.trigger({ kind: 'ring', count: 4 }, 1, 0, player, zeroViewCamera, lv1Ring, spawner);
  runEvents.trigger({ kind: 'ring', count: 4 }, 10, 0, player, zeroViewCamera, lv10Ring, spawner);
  assert.equal(lv1Ring[0].maxHealth, BALANCE.enemy.health);
  assert.equal(lv1Ring[0].contactDamage, BALANCE.enemy.contactDamage);
  assert.equal(lv10Ring[0].maxHealth, scaledEnemyHealth(BALANCE.deer.fawn.health, 10, 0));
  assert.equal(lv10Ring[0].contactDamage, Math.round(BALANCE.deer.fawn.contactDamage * enemyDamageMultiplier(10)));
  runEvents.destroy();
});

function figurine(position, details = {}) {
  return { id: 1, position, radius: 12, isDead: false, elite: false, isBoss: false, displace() {}, ...details };
}

function setupTreasure(navigation = {}) {
  const { load } = loadTsWithPhaserMock();
  const { TreasureSystem } = load('src/game/systems/TreasureSystem.ts');
  const drawn = new Set();
  const methods = ['clear', 'setDepth', 'setOrigin', 'setTint', 'setAlpha', 'setPosition', 'play',
    'fillStyle', 'lineStyle', 'fillEllipse', 'fillCircle', 'fillTriangle', 'fillRoundedRect', 'lineBetween', 'strokeEllipse'];
  const drawObject = () => {
    const view = { destroy: () => drawn.delete(view) };
    for (const method of methods) view[method] = () => view;
    drawn.add(view);
    return view;
  };
  const scene = { add: { graphics: drawObject, sprite: drawObject }, events: { emit() {} } };
  const ground = { isDry: () => true, blocked: () => false, clear: () => true, nearestDry: p => p, ...navigation };
  const stats = new GameManager().playerStats;
  return { treasure: new TreasureSystem(scene, ground, stats), drawn, stats };
}

test('the treasure catalog offers exactly two treasures of each rarity with unique IDs', () => {
  assert.equal(new Set(TREASURES.map(item => item.id)).size, 6);
  for (const rarity of ['rare', 'epic', 'legendary']) {
    assert.equal(TREASURES.filter(item => item.rarity === rarity).length, 2);
  }
});

test('Pocket Scarecrow diverts nearby regular foes for two seconds on a twelve-second cooldown', () => {
  const { treasure, stats } = setupTreasure();
  const player = { x: 80, y: 0 }, origin = { x: 0, y: 0 };
  const nearby = figurine({ x: 50, y: 0 });
  stats.upgradeCounts['pocket-scarecrow'] = 1;
  treasure.dash(0, origin, { x: 1, y: 0 });
  assert.deepEqual({ ...treasure.targetFor(nearby, player) }, origin);
  assert.equal(treasure.targetFor(figurine(nearby.position, { elite: true }), player), player);
  assert.equal(treasure.targetFor(figurine(nearby.position, { isBoss: true }), player), player);
  treasure.update(2_000, 1, player, 12, [], () => {}, () => {});
  assert.equal(treasure.targetFor(nearby, player), player);
  treasure.dash(11_999, origin, { x: 1, y: 0 });
  assert.equal(treasure.targetFor(nearby, player), player);
  treasure.dash(12_000, origin, { x: 1, y: 0 });
  assert.deepEqual({ ...treasure.targetFor(nearby, player) }, origin);
});

test('Honeycomb Jar requires returning to the hit location and cannot be farmed during its cooldown', () => {
  const { treasure, stats } = setupTreasure();
  const location = { x: 0, y: 0 }, away = { x: 45, y: 0 };
  const heals = [];
  const visit = (now, position) => treasure.update(now, 1, position, 12, [], () => {}, heal => heals.push(heal));
  stats.upgradeCounts['honeycomb-jar'] = 1;
  treasure.tookDamage(0, location);
  visit(100, location);
  assert.deepEqual(heals, []);
  visit(200, away);
  visit(300, location);
  assert.deepEqual(heals, [8]);
  treasure.tookDamage(19_999, location);
  visit(20_000, away);
  visit(20_500, location);
  assert.deepEqual(heals, [8]);
  treasure.tookDamage(21_000, location);
  visit(21_500, away);
  visit(22_000, location);
  assert.deepEqual(heals, [8, 8]);
});

test('Traveling Marionette starts charging on acquisition and keeps its charge when another treasure is learned', () => {
  const stats = new GameManager().playerStats;
  const run = new TreasureRun(stats);
  run.noteCrystals(30);
  stats.upgradeCounts['traveling-marionette'] = 1;
  run.noteCrystals(11);
  assert.equal(run.echoReady, false);
  run.noteCrystals(5);
  assert.equal(run.crystals, 12);
  assert.equal(run.echoReady, true);
  stats.upgradeCounts['honeycomb-jar'] = 1;
  assert.equal(run.echoReady, true);
  assert.equal(run.crystals, 12);
  assert.equal(run.dropHoneycomb(0), true);
});

test('Traveling Marionette echoes one real volley from the companion at half damage', () => {
  const { scene, load } = loadTsWithPhaserMock();
  const { WeaponSystem } = load('src/game/systems/WeaponSystem.ts');
  for (const weaponId of ['spell', 'crossbow', 'boomerang', 'lantern']) {
    const weapons = new WeaponSystem(scene);
    const game = new GameManager(weaponId);
    game.playerStats.projectileCount = 2;
    const player = { x: 20, y: 60 }, companion = { x: 440, y: 70 };
    const enemies = [{ isDead: false, position: { x: 240, y: 65 } }];
    const projectiles = [];
    assert.equal(weapons.update(100, player, game.playerStats, enemies, projectiles, undefined, companion), false);
    assert.equal(weapons.update(500, player, game.playerStats, enemies, projectiles, undefined, companion), true);
    assert.equal(projectiles.length, 4);
    assert.ok(projectiles.slice(0, 2).every(shot => shot.source === 'weapon' && shot.position.x < 100));
    assert.ok(projectiles.slice(2).every(shot => shot.source === 'traveling-marionette'
      && shot.position.x > 350 && shot.damage === projectiles[0].damage / 2));
    assert.equal(weapons.update(16, player, game.playerStats, enemies, projectiles, undefined, companion), false);
    assert.equal(projectiles.length, 4);
  }
});

test('Mothkeeper’s Pin places a reachable dry cache and can release it only once per run', () => {
  const { treasure, stats } = setupTreasure({ isDry: p => p.y > 10, clear: (_from, to) => to.x > 0 });
  const start = { x: 0, y: 0 };
  assert.equal(treasure.revealCache(start, start, 12), false);
  stats.upgradeCounts['mothkeepers-pin'] = 1;
  assert.equal(treasure.revealCache(start, start, 12), true);
  const cache = treasure.cachePosition;
  assert.ok(cache.x > 0 && cache.y > 10);
  stats.upgradeCounts['pocket-scarecrow'] = 1;
  assert.equal(treasure.update(0, 1, cache, 12, [], () => {}, () => {}), true);
  assert.equal(treasure.update(1, 1, cache, 12, [], () => {}, () => {}), false);
  assert.equal(treasure.revealCache(start, start, 12), false);
});

test('Banner and Scarecrow trigger on the same dash and recharge independently', () => {
  const { treasure, drawn, stats } = setupTreasure();
  const origin = { x: 0, y: 0 }, direction = { x: 1, y: 0 };
  const player = { x: 80, y: 0 };
  const enemies = [figurine({ x: 180, y: 0 }), figurine({ x: 220, y: 100 }, { id: 2 })];
  const hits = [];
  const tick = now => treasure.update(now, 10, origin, 12, enemies,
    (enemy, damage, source) => hits.push({ id: enemy.id, damage, source }), () => {});
  stats.upgradeCounts['borrowed-herd-banner'] = 1;
  stats.upgradeCounts['pocket-scarecrow'] = 1;
  treasure.dash(0, origin, direction);
  assert.equal(drawn.size, 4);
  assert.deepEqual({ ...treasure.targetFor(enemies[0], player) }, origin);
  tick(310);
  tick(500);
  tick(830);
  assert.deepEqual(hits, [{ id: 1, damage: 120, source: 'borrowed-herd-banner' }]);
  assert.equal(drawn.size, 1);
  tick(2_000);
  assert.equal(treasure.targetFor(enemies[0], player), player);
  treasure.dash(12_000, origin, direction);
  assert.deepEqual({ ...treasure.targetFor(enemies[0], player) }, origin);
  assert.equal(drawn.size, 1);
  treasure.dash(29_999, origin, direction);
  assert.equal(drawn.size, 1);
  treasure.dash(30_000, origin, direction);
  assert.equal(drawn.size, 4);
  treasure.destroy();
  assert.equal(drawn.size, 0);
});

test('Autumn Hourglass finds a safe old position and stays spent after learning another treasure', () => {
  const { treasure, stats } = setupTreasure({ isDry: p => p.x >= 0 });
  stats.upgradeCounts['autumn-hourglass'] = 1;
  for (let now = 0; now <= 4_000; now += 250) {
    if (now === 2_000) stats.upgradeCounts['mothkeepers-pin'] = 1;
    treasure.update(now, 1, { x: now / 10, y: 0 }, 12, [], () => {}, () => {});
  }
  const enemy = figurine({ x: 100, y: 0 });
  const landing = treasure.rewind(4_000, { x: 400, y: 0 }, 12, [enemy]);
  assert.deepEqual({ ...landing }, { x: 125, y: 0 });
  assert.equal(TREASURE_EFFECTS.hourglass.healthFraction, .25);
  stats.upgradeCounts['pocket-scarecrow'] = 1;
  assert.equal(treasure.rewind(4_001, { x: 400, y: 0 }, 12, []), undefined);
});
