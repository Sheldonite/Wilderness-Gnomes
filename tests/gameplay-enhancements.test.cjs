const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const { BALANCE } = require('../artifacts/ability-tests/game/config/balance.js');
const { ABILITIES } = require('../artifacts/ability-tests/game/config/abilities.js');
const { WEAPON_IDS, WEAPONS, getWeapon } = require('../artifacts/ability-tests/game/config/weapons.js');
const { PLAYER_CHARACTERS, getPlayerCharacter } = require('../artifacts/ability-tests/game/config/playerCharacters.js');
const { describeCompanionRank } = require('../artifacts/ability-tests/game/config/companions.js');
const { GameManager } = require('../artifacts/ability-tests/game/core/GameManager.js');
const { CombatResolver } = require('../artifacts/ability-tests/game/core/CombatResolver.js');
const { FrankieFlock } = require('../artifacts/ability-tests/game/core/FrankieFlock.js');
const { TobiasSwim } = require('../artifacts/ability-tests/game/core/TobiasSwim.js');
const { AbilitySimulation } = require('../artifacts/ability-tests/game/core/AbilitySimulation.js');
const { BossSchedule, BOSS_WAIT_MS } = require('../artifacts/ability-tests/game/core/BossSchedule.js');
const { RunEvents, WOODLAND_SHRINE_REWARD } = require('../artifacts/ability-tests/game/core/RunEvents.js');
const { SceneryNavigation } = require('../artifacts/ability-tests/game/core/SceneryNavigation.js');
const { UpgradeSystem } = require('../artifacts/ability-tests/game/systems/UpgradeSystem.js');

function loadWithPhaserMocks(extraGlobals = {}) {
  const createdTextures = new Map();
  const emittedEvents = [];

  const noop = () => undefined;
  const makeGraphics = () => {
    const g = {
      clear: () => g,
      setDepth: () => g,
      setPosition: () => g,
      lineStyle: () => g,
      fillStyle: () => g,
      fillCircle: () => g,
      strokeCircle: () => g,
      fillPoints: () => g,
      fillTriangle: () => g,
      lineBetween: () => g,
      beginPath: () => g,
      moveTo: () => g,
      arc: () => g,
      closePath: () => g,
      fillPath: () => g,
      strokePath: () => g,
      destroy: noop
    };
    return g;
  };
  const makeContext = () => {
    const base = {
      getImageData: (_x, _y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      createRadialGradient: () => ({ addColorStop: noop }),
      createLinearGradient: () => ({ addColorStop: noop })
    };
    return new Proxy(base, {
      get(target, prop) {
        if (prop in target) return target[prop];
        return noop;
      }
    });
  };

  const scene = {
    tweens: { add: noop },
    events: {
      emit(event, ...args) {
        emittedEvents.push({ event, args });
      }
    },
    textures: {
      exists: key => createdTextures.has(key),
      get: key => createdTextures.get(key) ?? { getSourceImage: () => ({ width: 32, height: 32 }), setFilter: noop },
      createCanvas: (key, width, height) => {
        const entry = {
          key,
          width,
          height,
          context: makeContext(),
          add: noop,
          refresh: noop,
          setFilter: noop
        };
        createdTextures.set(key, entry);
        return entry;
      }
    },
    add: {
      graphics: () => makeGraphics(),
      image: (x, y, texture) => ({
        x, y, texture,
        setDepth() { return this; },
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
        const sprite = {
          x,
          y,
          scene,
          texture: { key: texture },
          rotation: 0,
          alpha: 1,
          tint: undefined,
          displayWidth: 30,
          displayHeight: 30,
          flipX: false,
          anims: { currentAnim: null, play: noop, setProgress: noop, stop: noop },
          setDisplaySize(w, h) { this.displayWidth = w; this.displayHeight = h; return this; },
          setDepth() { return this; },
          setScale() { return this; },
          setFlipX(f) { this.flipX = f; return this; },
          setRotation(r) { this.rotation = r; return this; },
          setPosition(nx, ny) { this.x = nx; this.y = ny; return this; },
          setAlpha(a) { this.alpha = a; return this; },
          setTint(c) { this.tint = c; return this; },
          play(key) { this.anims.currentAnim = { key }; return this; },
          destroy: noop
        };
        return sprite;
      }
    }
  };

  const phaser = {
    Math: {
      Clamp: (v, min, max) => Math.max(min, Math.min(max, v))
    },
    Textures: { FilterMode: { LINEAR: 1, NEAREST: 0 } }
  };

  const elements = [];
  const doc = {
    createElement: () => {
      const el = { className: '', hidden: false, textContent: '', attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, remove: noop };
      elements.push(el);
      return el;
    },
    getElementById: () => ({ append: noop })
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
      window: { matchMedia: () => ({ matches: false, addEventListener: noop, removeEventListener: noop }) },
      document: doc,
      ...extraGlobals,
      require: id => {
        if (id === 'phaser') return phaser;
        if (id.includes('?') || /\.(png|jpg|jpeg|webp|svg|ogg|mp3|wav)$/i.test(id)) return id;
        const resolved = path.resolve(path.dirname(filename), id);
        if (fs.existsSync(`${resolved}.ts`)) return load(`${resolved}.ts`);
        return require(resolved);
      }
    }, { filename });
    return mod.exports;
  }

  return { load, scene, createdTextures, emittedEvents };
}

function makeEnemy(id, x, y, hp = 500, radius = 16) {
  return {
    id,
    isDead: false,
    position: { x, y },
    radius,
    hp,
    hits: 0,
    slowMultiplier: 1,
    takeDamage(amount) {
      this.hits += 1;
      this.hp -= amount;
      return this.hp <= 0;
    },
    displace(dx, dy) {
      this.position.x += dx;
      this.position.y += dy;
    }
  };
}

test('shop weapon configs and storybook textures load cleanly', () => {
  assert.deepEqual(WEAPON_IDS, ['spell', 'crossbow', 'boomerang', 'lantern', 'sword']);
  assert.equal(getWeapon('boomerang').name, 'Timber Boomerang');
  assert.equal(getWeapon('boomerang').behavior, 'boomerang');
  assert.equal(getWeapon('boomerang').texture, 'boomerang-blade');
  assert.equal(getWeapon('lantern').name, "Will-o'-Wisp Lantern");
  assert.equal(getWeapon('lantern').behavior, 'lantern');
  assert.equal(getWeapon('lantern').texture, 'lantern-orb');
  assert.equal(getWeapon('sword').name, 'Briarblade Sword');
  assert.equal(getWeapon('sword').behavior, 'sword');
  assert.equal(getWeapon('unknown').id, 'spell');

  const { load, scene, createdTextures } = loadWithPhaserMocks();
  const { createStorybookTextures } = load('src/game/phaser/storybookTextures.ts');
  createStorybookTextures(scene);
  assert.ok(createdTextures.has('boomerang-blade'));
  assert.ok(createdTextures.has('lantern-orb'));
  assert.ok(createdTextures.has('briarblade-sword'));
});

test('Ricochet milestones ready one upgraded volley without bypassing auto-aim or the next cooldown', () => {
  const { load, scene } = loadWithPhaserMocks();
  const { WeaponSystem } = load('src/game/systems/WeaponSystem.ts');
  const player = { x: 0, y: 0 }, target = makeEnemy(1, 100, 0);
  for (const [rank, tier] of [[5, 0], [10, 1]]) {
    const stats = new GameManager().playerStats;
    const weapon = new WeaponSystem(scene), shots = [];
    stats.abilityRanks['ricochet-charm'] = rank - 1;
    weapon.update(350, player, stats, [target], shots);
    assert.equal(shots.length, 1);
    stats.abilityRanks['ricochet-charm'] = rank;
    weapon.readyVolley();
    weapon.update(16, player, stats, [], shots);
    assert.equal(shots.length, 1, 'waits for a target');
    weapon.update(16, player, stats, [target], shots);
    weapon.update(16, player, stats, [target], shots);
    assert.equal(shots.length, 2, 'only one immediate shot');
    shots[1].markHit(target.id, [target]);
    shots[1].spawnSplits(shots);
    assert.equal(shots.length, 2 + ABILITIES.ricochet.chain[tier].splitCount);
  }
});

test('an acorn milestone readies the new cast on resume, keeping its targeting and warning', () => {
  const { load, scene } = loadWithPhaserMocks();
  const { AbilitySystem } = load('src/game/systems/AbilitySystem.ts');
  const player = { x: 0, y: 0 }, target = makeEnemy(1, 150, 0);
  for (const [rank, kind] of [[5, 'oak'], [10, 'worldtree']]) {
    const stats = new GameManager().playerStats;
    const system = new AbilitySystem(scene, stats);
    const sim = system.simulation;
    stats.abilityRanks['acorn-shower'] = rank - 1;
    stats.abilityRanks['bramble-snare'] = 5;
    system.sync(player, 'locked');
    stats.abilityRanks['acorn-shower'] = rank;
    system.sync(player, 'locked');
    system.awaken('acorn-shower');
    system.update(16, player, [], [], assert.fail);
    assert.equal(sim.acorns.length, 0);
    system.update(16, player, [target], [], assert.fail);
    assert.equal(sim.acorns.length, 1);
    assert.equal(sim.acorns[0].oak, kind);
    assert.equal(sim.acorns[0].landsAt, sim.elapsedMs + ABILITIES.acorn.warningMs);
    assert.equal(sim.brambles.length, 0, 'other abilities keep their cooldowns');
    system.update(16, player, [target], [], assert.fail);
    assert.equal(sim.acorns.length, 1, 'normal cooldown resumes');
  }
});

test('WeaponSystem supports manualAim override, auto-aim default, Nick power, and shrine frenzy', () => {
  const { load, scene } = loadWithPhaserMocks();
  const { WeaponSystem } = load('src/game/systems/WeaponSystem.ts');

  const gm = new GameManager('spell', undefined, 'wizard'); // Nick: 1.15x spellPowerMultiplier
  const ws = new WeaponSystem(scene);
  const enemies = [makeEnemy(1, 200, 0), makeEnemy(2, 0, 400)];
  const projectiles = [];

  // Default auto-aim targets nearest enemy at (200, 0) once cooldown elapses.
  ws.update(400, { x: 0, y: 0 }, gm.playerStats, enemies, projectiles);
  assert.equal(projectiles.length, 1);
  assert.equal(projectiles[0].source, 'weapon');
  assert.ok(Math.abs(projectiles[0].damage - 18 * 1.15) < 1e-6);
  assert.ok(Math.abs(ws.aimAngle - 0) < 1e-6);

  // Manual aim overrides nearest enemy even at south (0, 100) and fires with empty enemy list too.
  ws.update(900, { x: 0, y: 0 }, gm.playerStats, [], projectiles, { x: 0, y: 100 });
  assert.equal(projectiles.length, 2);
  assert.ok(Math.abs(ws.aimAngle - Math.PI / 2) < 1e-6);

  // Shrine attack speed bonus shrinks subsequent cooldown from 850ms to 850 / 1.25 = 680ms.
  gm.playerStats.shrineAttackSpeedBonus = 0.25;
  ws.update(850, { x: 0, y: 0 }, gm.playerStats, enemies, projectiles); // fires shot #3 & arms 680ms cooldown
  assert.equal(projectiles.length, 3);
  ws.update(700, { x: 0, y: 0 }, gm.playerStats, enemies, projectiles); // 700ms >= 680ms fires shot #4!
  assert.equal(projectiles.length, 4);
});

test('sword cleaves nearby foes and its treasures extend the sweep and empower one swing after a dash', () => {
  const { load, scene, emittedEvents } = loadWithPhaserMocks();
  const { WeaponSystem } = load('src/game/systems/WeaponSystem.ts');
  const gm = new GameManager('sword', undefined, 'sheldon');
  const weapon = new WeaponSystem(scene);
  const player = { x: 0, y: 0 };
  const front = makeEnemy(1, 45, 0, 1000, 5);
  const side = makeEnemy(2, 44, 31, 1000, 5);
  const distant = makeEnemy(3, 118, 0, 1000, 5);
  const flank = makeEnemy(4, 22, 65, 1000, 5);
  const rear = makeEnemy(5, -45, 0, 1000, 5);
  const enemies = [front, side, distant, flank, rear];
  const projectiles = [];
  const resolver = new CombatResolver(() => undefined);
  const damage = gm.playerStats.projectileDamage * BALANCE.combat.damageMultiplier;
  const swing = (deltaMs, targets = enemies) => weapon.update(
    deltaMs, player, gm.playerStats, targets, projectiles, undefined, undefined, resolver.damage);

  swing(400, [distant]);
  assert.equal(weapon.consumeShot(), false);
  swing(0);
  assert.equal(weapon.consumeShot(), true);
  assert.deepEqual(enemies.map(enemy => enemy.hits), [1, 1, 0, 0, 0]);
  assert.equal(front.hp, 1000 - damage);
  assert.equal(projectiles.length, 0);
  assert.ok(emittedEvents.some(event => event.event === 'audio:play' && event.args[0] === 'shot-sword'));

  Object.assign(gm.playerStats.upgradeCounts, { 'briar-reach': 1, 'wide-cut': 1, riposte: 1 });
  weapon.onDash(gm.playerStats);
  swing(gm.playerStats.weaponCooldownMs);
  assert.deepEqual(enemies.map(enemy => enemy.hits), [2, 2, 1, 1, 0]);
  assert.equal(front.hp, 1000 - damage * 2.75);
  swing(gm.playerStats.weaponCooldownMs);
  assert.equal(front.hp, 1000 - damage * 3.75);
});

test('sword rolls for one HP per damaging hit, including a finishing hit, and caps healing', () => {
  const { load, scene } = loadWithPhaserMocks();
  const { WeaponSystem } = load('src/game/systems/WeaponSystem.ts');
  const { playerStats: stats } = new GameManager('sword');
  const player = { x: 0, y: 0 };
  const front = { ...makeEnemy(1, 38, 0), get health() { return this.hp; } };
  const side = { ...makeEnemy(2, 45, 16), get health() { return this.hp; } };
  const distant = { ...makeEnemy(3, 150, 0), get health() { return this.hp; } };
  const rolls = [0.32, 1 / 3, 0];
  const weapon = new WeaponSystem(scene, () => rolls.shift());
  const resolver = new CombatResolver(() => undefined);
  const swing = (targets, dealDamage = resolver.damage) =>
    weapon.update(stats.weaponCooldownMs, player, stats, targets, [], { x: 100, y: 0 }, undefined, dealDamage);

  stats.health = 80;
  swing([front, side, distant]);
  assert.deepEqual([front.hits, side.hits, distant.hits], [1, 1, 0]);
  assert.equal(stats.health, 81);
  assert.deepEqual(rolls, [0]);
  swing([front], () => {});
  assert.equal(stats.health, 81);
  assert.deepEqual(rolls, [0]);

  stats.health = stats.maxHealth - 0.5;
  front.hp = 1;
  swing([front]);
  assert.equal(front.isDead, true);
  assert.equal(stats.health, stats.maxHealth);
  assert.equal(rolls.length, 0);
});

test('boomerang arcs out, returns to moving playerAnchor, and strikes an enemy on both passes', () => {
  const { load, scene } = loadWithPhaserMocks();
  const { WeaponSystem } = load('src/game/systems/WeaponSystem.ts');
  const { CollisionSystem } = load('src/game/systems/CollisionSystem.ts');

  const gm = new GameManager('boomerang', undefined, 'sheldon');
  const ws = new WeaponSystem(scene);
  const hits = [];
  const resolver = new CombatResolver(() => undefined, (amount, source, target) => {
    hits.push({ id: target.id, amount, source });
    gm.recordDamage(source, amount);
  });
  const collisions = new CollisionSystem(scene);

  const player = { x: 0, y: 0 };
  const playerBody = { position: player, radius: 14 };
  const target = makeEnemy(1, 140, 0, 1000, 20);
  const projectiles = [];

  ws.update(400, player, gm.playerStats, [target], projectiles, { x: 200, y: 0 });
  assert.equal(projectiles.length, 1);

  let timeMs = 0;
  const checkHits = () => {
    collisions.update(timeMs, playerBody, gm, [target], projectiles, [], resolver.damage);
  };

  for (let step = 0; step < 50; step += 1) {
    timeMs += 40;
    // Move player slightly north mid-flight to verify live playerAnchor tracking.
    if (step === 15) player.y = -20;
    for (const p of projectiles) p.update(40);
    ws.update(0, player, gm.playerStats, [target], projectiles);
    checkHits();
    if (projectiles[0].isDead) break;
  }

  assert.equal(target.hits, 2, 'boomerang should hit once outbound and once returning');
  assert.equal(hits.length, 2);
  assert.ok(hits.every(h => h.source === 'weapon'));
  assert.ok(hits.every(h => h.amount === WEAPONS.boomerang.projectileDamage * 2));
  assert.equal(projectiles[0].isDead, true, 'boomerang should be caught upon returning to player');
});

test('lantern orbs deal AoE ember splash on impact and on expiry', () => {
  const { load, scene } = loadWithPhaserMocks();
  const { Projectile } = load('src/game/entities/Projectile.ts');
  const { CollisionSystem } = load('src/game/systems/CollisionSystem.ts');

  const gm = new GameManager('lantern', undefined, 'ron');
  const arm = WEAPONS.lantern;
  const collisions = new CollisionSystem(scene);
  const events = [];
  const resolver = new CombatResolver(() => undefined, (amount, source, target) => {
    events.push({ id: target.id, amount, source });
  });

  // Impact splash test: orb hits enemy 1 directly, burst splashes enemy 2 (within 84px), misses enemy 3 (200px away).
  const e1 = makeEnemy(1, 10, 0, 500, 15);
  const e2 = makeEnemy(2, 60, 0, 500, 15);
  const e3 = makeEnemy(3, 220, 0, 500, 15);
  const orb = new Projectile(scene, 0, 0, { x: 200, y: 0 }, 1000, arm.projectileDamage, 0, {
    behavior: 'lantern',
    radius: arm.projectileRadius,
    splashRadius: arm.splashRadius,
    splashDamageRatio: arm.splashDamageRatio,
    source: 'weapon'
  });
  const projectiles = [orb];
  const safePlayer = { position: { x: -500, y: 0 }, radius: 14 };
  collisions.update(100, safePlayer, gm, [e1, e2, e3], projectiles, [], resolver.damage);

  assert.equal(e1.hits, 1);
  assert.equal(e2.hits, 1);
  assert.equal(e3.hits, 0);
  assert.equal(events[0].amount, arm.projectileDamage * 2);
  assert.equal(events[1].amount, Math.round(arm.projectileDamage * arm.splashDamageRatio) * 2);

  // Expiry splash test: orb expires without hitting first, bursts in-place and damages nearby enemy 4.
  const e4 = makeEnemy(4, 240, 0, 500, 16);
  const expiringOrb = new Projectile(scene, 0, 0, { x: 200, y: 0 }, 1000, 40, 0, {
    behavior: 'lantern',
    radius: 10,
    splashRadius: 80,
    splashDamageRatio: 0.75,
    source: 'weapon'
  });
  expiringOrb.update(1000); // moves to x=200 and transforms in-place to burst!
  assert.equal(expiringOrb.isDead, false);
  collisions.update(1100, safePlayer, gm, [e4], [expiringOrb], [], resolver.damage);
  assert.equal(e4.hits, 1);
  assert.equal(e4.hp, 440);
});

test('the lantern and boomerang use Ricochet ranks and release the awakened split after their chain', () => {
  const { load, scene } = loadWithPhaserMocks();
  const { WeaponSystem } = load('src/game/systems/WeaponSystem.ts');
  const { CollisionSystem } = load('src/game/systems/CollisionSystem.ts');
  const player = { position: { x: 0, y: 0 }, radius: 18 };

  for (const weaponId of ['boomerang', 'lantern']) for (const rank of [1, 5, 10]) {
    const game = new GameManager(weaponId, undefined, 'sheldon');
    game.playerStats.abilityRanks['ricochet-charm'] = rank;
    const first = makeEnemy(1, 90, 0);
    const second = makeEnemy(2, 90, 135);
    const enemies = [first, second];
    const projectiles = [];
    const weapon = new WeaponSystem(scene);
    const collisions = new CollisionSystem();
    const resolver = new CombatResolver(() => undefined);
    weapon.update(350, player.position, game.playerStats, enemies, projectiles);
    const original = projectiles[0];
    for (let time = 16; time <= 800 && second.hits === 0; time += 16) {
      for (const projectile of projectiles) projectile.update(16);
      collisions.update(time, player, game, enemies, projectiles, [], resolver.damage);
    }

    assert.equal(first.hp, 500 - WEAPONS[weaponId].projectileDamage * 2);
    const retention = rank >= 5 ? 1 : ABILITIES.ricochet.retention;
    assert.ok(Math.abs(second.hp - (500 - WEAPONS[weaponId].projectileDamage * retention * 2)) < 1e-6);
    const splashCount = weaponId === 'lantern' ? 2 : 0;
    const splitCount = rank >= 5 ? ABILITIES.ricochet.chain[rank === 5 ? 0 : 1].splitCount : 0;
    assert.equal(projectiles.length, 1 + splashCount + splitCount);
    assert.equal(original.isDead, weaponId === 'lantern');
  }
});

test('a crossbow quarrel hits the nearest enemy in the muzzle path before piercing farther targets', () => {
  const { load, scene } = loadWithPhaserMocks();
  const { WeaponSystem } = load('src/game/systems/WeaponSystem.ts');
  const { CollisionSystem } = load('src/game/systems/CollisionSystem.ts');
  const game = new GameManager('crossbow', undefined, 'sheldon');
  const player = { position: { x: 0, y: 0 }, radius: 18 };
  const near = makeEnemy(1, 30, 0);
  const far = makeEnemy(2, 90, 0);
  const enemies = [far, near];
  const projectiles = [];
  const resolver = new CombatResolver(() => undefined);
  new WeaponSystem(scene).update(350, player.position, game.playerStats, enemies, projectiles);
  assert.equal(projectiles[0].position.x, WEAPONS.crossbow.muzzleOffset);
  projectiles[0].update(64);
  new CollisionSystem().update(64, player, game, enemies, projectiles, [], resolver.damage);
  assert.equal(near.hp, 500 - WEAPONS.crossbow.projectileDamage * 2);
  assert.equal(far.hp, 500 - WEAPONS.crossbow.projectileDamage * WEAPONS.crossbow.extraTargetRetention * 2);
});

test('one collision frame can only apply one body hit and direct damage still bypasses that protection', () => {
  const { load } = loadWithPhaserMocks();
  const { CollisionSystem } = load('src/game/systems/CollisionSystem.ts');
  const game = new GameManager();
  const player = { position: { x: 0, y: 0 }, radius: 18 };
  const enemies = [[27, 0], [-27, 0], [0, 27], [0, -27]].map(([x, y], id) => ({
    ...makeEnemy(id, x, y), contactDamage: 11, lastContactDamageAt: -Infinity
  }));
  new CollisionSystem().update(0, player, game, enemies, [], [], () => {});
  assert.equal(game.playerStats.health, 78);
  game.damagePlayer(5, 'direct');
  assert.equal(game.playerStats.health, 68);
  game.update(BALANCE.player.contactInvulnerabilityMs);
  game.damagePlayer(11, 'contact');
  assert.equal(game.playerStats.health, 46);
});

test('Briar Guard rolls exclusive melee outcomes and leaves Barkskin charged on success', () => {
  let roll = .1;
  let rolls = 0;
  const game = new GameManager('sword', undefined, undefined, undefined, () => { rolls++; return roll; });
  const stats = game.playerStats;
  stats.abilityRanks['briar-guard'] = 1;
  stats.abilityRanks['barkskin-ward'] = 1;
  assert.deepEqual(game.damagePlayer(10, 'contact'), { kind: 'dodge' });
  assert.equal(stats.health, 100);
  assert.equal(game.wardStatus, 'ready');
  assert.equal(game.damagePlayer(10, 'contact'), undefined);
  assert.equal(rolls, 1, 'overlapping contact never triggers another roll during protection');

  game.update(BALANCE.player.contactInvulnerabilityMs);
  roll = .15;
  assert.deepEqual(game.damagePlayer(10, 'boss-melee'), { kind: 'parry', counterDamage: stats.projectileDamage * .5 });
  assert.equal(game.wardStatus, 'ready');
  assert.equal(stats.health, 100);

  for (const source of ['direct', 'boss-direct']) {
    const health = stats.health;
    game.damagePlayer(10, source);
    assert.ok(stats.health < health, `${source} still damages the player`);
  }
  assert.equal(rolls, 2, 'direct damage never rolls melee defense');

  game.update(BALANCE.player.contactInvulnerabilityMs);
  roll = .25;
  const health = stats.health;
  assert.equal(game.damagePlayer(10, 'contact'), undefined);
  assert.equal(game.wardStatus, 'protecting');
  assert.equal(stats.health, health, 'Barkskin still blocks a contact hit that Briar Guard misses');
  assert.equal(rolls, 3);
});

test('Briar Guard counters only the parried contact attacker through the normal damage resolver', () => {
  const { load } = loadWithPhaserMocks();
  const { CollisionSystem } = load('src/game/systems/CollisionSystem.ts');
  const game = new GameManager('sword', undefined, undefined, undefined, () => .3);
  const stats = game.playerStats;
  stats.abilityRanks['briar-guard'] = 10;
  const player = { position: { x: 0, y: 0 }, radius: 18 };
  const enemies = [27, -27].map((x, id) => ({
    ...makeEnemy(id, x, 0), contactDamage: 11, lastContactDamageAt: -Infinity
  }));
  const resolver = new CombatResolver(() => {}, (amount, source) => game.recordDamage(source, amount));
  new CollisionSystem().update(0, player, game, enemies, [], [], resolver.damage);
  const counterDamage = stats.projectileDamage * BALANCE.combat.damageMultiplier;
  assert.equal(stats.health, 100);
  assert.deepEqual(enemies.map(enemy => enemy.hp), [500 - counterDamage, 500]);
  assert.deepEqual(game.getDamageBreakdown(), [{ id: 'briar-guard', label: 'Briar Guard', damage: counterDamage }]);
});

test('boss contact and projectile damage use the spawn level and stack with Encore damage', () => {
  const { load, scene } = loadWithPhaserMocks();
  const { CollisionSystem } = load('src/game/systems/CollisionSystem.ts');
  const { Acorn } = load('src/game/entities/Acorn.ts');
  const schedule = new BossSchedule('king');
  const game = new GameManager(undefined, undefined, undefined, schedule);
  game.playerStats.health = game.playerStats.maxHealth = 200;
  const player = { position: { x: 0, y: 0 }, radius: 18 };
  const collisions = new CollisionSystem();
  const baseDamage = 4;

  function assertHitDamage(game, multiplier, isBoss, projectile) {
    const enemies = projectile ? [] : [
      { ...makeEnemy(0, 0, 0), isBoss, contactDamage: baseDamage, lastContactDamageAt: -Infinity }
    ];
    const acorns = projectile ? [
      new Acorn(scene, 0, 0, { x: 1, y: 0 }, { damage: baseDamage, fromBoss: isBoss })
    ] : [];
    game.update(BALANCE.player.contactInvulnerabilityMs);
    const healthBefore = game.playerStats.health;
    collisions.update(game.elapsedMs, player, game, enemies, [], [], () => {}, acorns);
    assert.equal(healthBefore - game.playerStats.health, baseDamage * multiplier * 2,
      `${isBoss ? 'boss' : 'regular enemy'} ${projectile ? 'projectile' : 'contact'} damage`);
  }

  game.level = 5;
  game.update(BOSS_WAIT_MS);
  assert.equal(game.startDueBoss()?.id, 'king');
  game.level = 25;
  for (const isBoss of [false, true]) {
    assertHitDamage(game, isBoss ? 1.1875 : 1, isBoss, false);
    assertHitDamage(game, isBoss ? 1.1875 : 1, isBoss, true);
  }

  assert.equal(schedule.defeat('king', game.elapsedMs), true);
  game.victorious = true;
  game.pause();
  game.resume();
  assertHitDamage(game, 1, false, false);
  assertHitDamage(game, 1.1875, true, true);

  game.pause('victory');
  game.resume();
  assertHitDamage(game, 2, false, false);
  game.update(BOSS_WAIT_MS);
  assert.equal(game.startDueBoss()?.id, 'siltbeak');
  for (const isBoss of [false, true]) {
    assertHitDamage(game, isBoss ? 4.5 : 2, isBoss, false);
    assertHitDamage(game, isBoss ? 4.5 : 2, isBoss, true);
  }

  assertHitDamage(new GameManager(), 1, false, false);
});

test('results record vulnerability-adjusted health loss and exclude overkill', () => {
  const game = new GameManager();
  const resolver = new CombatResolver(() => undefined, (amount, source) => game.recordDamage(source, amount));
  const boss = {
    id: 1, position: { x: 0, y: 0 }, radius: 16, isDead: false, health: 220,
    takeDamage(amount) { this.health -= amount * 0.5; return this.health <= 0; }
  };
  resolver.damage(boss, 200, 'weapon');
  resolver.damage(boss, 200, 'companion');
  assert.deepEqual(game.getDamageBreakdown().map(({ id, damage }) => [id, damage]), [['weapon', 200], ['companion', 20]]);
});

test('rerolls, skipUpgradeForBonus, damage breakdown, and HudSnapshot work accurately', () => {
  const gm = new GameManager('crossbow', undefined, 'ron');
  assert.equal(gm.rerollsRemaining, 1);
  assert.equal(gm.consumeReroll(), true);
  assert.equal(gm.rerollsRemaining, 0);
  assert.equal(gm.consumeReroll(), false);

  gm.damagePlayer(40, 'direct');
  assert.equal(gm.playerStats.health, 20);
  gm.openChestUpgrade('chest');
  const skip = gm.skipUpgradeForBonus();
  assert.deepEqual(skip, { healed: 15, bonusGold: 1 });
  assert.equal(gm.playerStats.health, 35);
  assert.equal(gm.bonusGold, 1);
  assert.equal(gm.state, 'Playing');

  // Cannot overheal beyond maxHealth
  gm.playerStats.health = gm.playerStats.maxHealth - 4;
  const skipCap = gm.skipUpgradeForBonus();
  assert.equal(skipCap.healed, 4);
  assert.equal(gm.playerStats.health, gm.playerStats.maxHealth);
  assert.equal(gm.bonusGold, 2);

  gm.recordDamage('weapon', 120);
  gm.recordDamage('acorn-shower', 340);
  gm.recordDamage('companion', 200);
  gm.recordDamage('crownfire', 240);
  const breakdown = gm.getDamageBreakdown();
  assert.deepEqual(breakdown.map(b => b.id), ['acorn-shower', 'crownfire', 'companion', 'weapon']);
  assert.equal(breakdown[3].label, 'Heartwood Crossbow');
  assert.equal(breakdown[2].label, 'Tobias');

  const snap = gm.getHudSnapshot();
  assert.equal(snap.rerollsRemaining, 0);
  assert.equal(snap.bonusGold, 2);
  assert.equal(snap.wardStatus, 'locked');
  assert.equal(snap.nextBossRemainingMs, BOSS_WAIT_MS);
  assert.equal(snap.nextBossName, 'Squirrel Chief');
});

test('character passives differentiate Nick, Hailey, Sheldon, and Ron cleanly', () => {
  for (const id of ['wizard', 'hailey', 'sheldon', 'ron']) {
    const def = getPlayerCharacter(id);
    assert.ok(def.passiveTrait.length > 0);
    assert.ok(def.blurb.length > 0);
    assert.equal(PLAYER_CHARACTERS[id].id, id);
  }

  // Sheldon: +25 maxHP, +1 starting reroll
  const sheldon = new GameManager('spell', undefined, 'sheldon');
  assert.equal(sheldon.playerStats.maxHealth, BALANCE.player.maxHealth + 25);
  assert.equal(sheldon.playerStats.health, BALANCE.player.maxHealth + 25);
  assert.equal(sheldon.rerollsRemaining, 2);

  // Hailey: +10% move speed & +35% XP magnet range
  const hailey = new GameManager('spell', undefined, 'hailey');
  assert.ok(Math.abs(hailey.playerStats.speed - BALANCE.player.speed * 1.1) < 1e-6);
  assert.equal(hailey.playerStats.xpMagnetRangeMultiplier, 1.35);
  const sim = new AbilitySimulation(hailey.playerStats);
  let nearAttracted = false;
  let farAttracted = false;
  const nearOrb = { position: { x: 195, y: 0 }, isCollected: false, attract() { nearAttracted = true; } };
  const farOrb = { position: { x: 225, y: 0 }, isCollected: false, attract() { farAttracted = true; } };
  sim.update(16, { x: 0, y: 0 }, [], [nearOrb, farOrb], () => undefined);
  assert.equal(nearAttracted, true, '195px is inside 150 * 1.35 = 202.5px');
  assert.equal(farAttracted, false, '225px is outside 202.5px');

  // Nick: +15% spellPowerMultiplier & +15% abilityPowerMultiplier wired in AbilitySystem
  const nick = new GameManager('spell', undefined, 'wizard');
  assert.equal(nick.playerStats.spellPowerMultiplier, 1.15);
  assert.equal(nick.playerStats.abilityPowerMultiplier, 1.15);
  nick.playerStats.abilityRanks['acorn-shower'] = 1;
  const { load, scene } = loadWithPhaserMocks();
  const { AbilitySystem } = load('src/game/systems/AbilitySystem.ts');
  const abSys = new AbilitySystem(scene, nick.playerStats);
  const foe = makeEnemy(1, 50, 0, 500, 16);
  const dealt = [];
  abSys.update(ABILITIES.acorn.cooldownMs + ABILITIES.acorn.warningMs + 50, { x: 0, y: 0 }, [foe], [], (t, amt, src) => {
    dealt.push({ amt, src });
  });
  abSys.update(ABILITIES.acorn.warningMs + 50, { x: 0, y: 0 }, [foe], [], (t, amt, src) => {
    dealt.push({ amt, src });
  });
  assert.ok(dealt.some(d => d.src === 'acorn-shower' && Math.abs(d.amt - ABILITIES.acorn.damage[1] * 1.15) < 0.05));
});

test('UpgradeSystem applies gentle build-affinity weighting without starving unlocks', () => {
  const gm = new GameManager('spell', undefined, 'wizard');
  gm.level = 15;
  gm.playerStats.level = 15;
  gm.playerStats.abilityRanks['acorn-shower'] = 4; // started ability rank 4
  let acornRank5Count = 0;
  let unlockOfferedCount = 0;
  const runs = 300;
  let seed = 1;
  const sys = new UpgradeSystem(() => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  });

  for (let i = 0; i < runs; i += 1) {
    const choices = sys.getChoices(gm.playerStats);
    assert.equal(choices.length, 3);
    if (choices.some(c => c.rank === 1)) unlockOfferedCount += 1;
    if (choices.some(c => c.id === 'acorn-shower' && c.rank === 5)) acornRank5Count += 1;
  }

  assert.equal(unlockOfferedCount, runs, 'at least one rank-1 unlock should always appear when unlocks remain');
  // Since acorn-shower is the only started ability (>1 rank), slot 2 guarantees it, plus it still gets offered fairly.
  assert.ok(acornRank5Count >= runs * 0.9);
});

test('Frankie Rank 5 Gale Stoop and Rank 10 Skypack Frenzy awakenings work and update copy', () => {
  assert.ok(describeCompanionRank('frankie', 5).includes('Gale Stoop'));
  assert.ok(describeCompanionRank('frankie', 10).includes('Skypack Frenzy'));

  // Rank 5: 50% splash in 70px gust
  const gm5 = new GameManager('spell', undefined, 'sheldon');
  gm5.level = 5;
  gm5.syncCompanionToLevel();
  assert.equal(gm5.playerStats.companionRank, 5);

  const flock5 = new FrankieFlock(gm5.playerStats);
  const hits5 = [];
  const main5 = makeEnemy(1, 140, 0, 500, 12);
  const near5 = makeEnemy(2, 190, 0, 500, 12); // 50px away from main5 (within 70 + 12)
  const far5 = makeEnemy(3, 250, 0, 500, 12);  // 110px away from main5 (outside 70 + 12)
  flock5.update(0, { x: 0, y: 0 }, [main5, near5, far5], (t, amt, src) => hits5.push({ id: t.id, amt, src }));
  for (let i = 0; i < 60; i += 1) {
    flock5.update(50, { x: 0, y: 0 }, [main5, near5, far5], (t, amt, src) => hits5.push({ id: t.id, amt, src }));
    if (hits5.length) break;
  }
  assert.ok(hits5.some(h => h.id === 1 && h.amt === flock5.damage && h.src === 'companion'));
  assert.ok(hits5.some(h => h.id === 2 && h.amt === Math.round(flock5.damage * 0.5) && h.src === 'companion'));
  assert.equal(hits5.some(h => h.id === 3), false);
  assert.ok(flock5.gustBursts.length >= 1);

  // Rank 10: feather cap raised to 60.
  const gm10 = new GameManager('spell', undefined, 'sheldon');
  gm10.level = 10;
  gm10.syncCompanionToLevel();
  const flock10 = new FrankieFlock(gm10.playerStats);
  assert.equal(flock10.featherCap, 60);
  gm10.playerStats.frankieFeatherBonus = 58;
  const fEnemy = makeEnemy(1, 120, 0, 1000, 12);
  flock10.update(0, { x: 0, y: 0 }, [fEnemy], () => undefined);
  flock10.birds[0].featherDueMs = 10;
  flock10.feathers.push({ position: { x: 0, y: 0 }, bornAt: 0, expiresAt: 10000, isCollected: false });
  flock10.update(20, { x: 0, y: 0 }, [fEnemy], () => undefined);
  assert.equal(gm10.playerStats.frankieFeatherBonus, 60);
  assert.equal(flock10.damage, BALANCE.companion.frankieDamage + 60);
});

test('Tobias Rank 5 Tidal Wake and Rank 10 Leviathan Surge awakenings work and update copy', () => {
  assert.ok(describeCompanionRank('tobias', 5).includes('Tidal Wake'));
  assert.ok(describeCompanionRank('tobias', 10).includes('Leviathan Surge'));

  // Rank 5: 60% splash AoE within 75px
  const gm5 = new GameManager('spell', undefined, 'ron');
  gm5.level = 5;
  gm5.syncCompanionToLevel();
  const swim5 = new TobiasSwim(gm5.playerStats);
  const t1 = makeEnemy(1, 150, 0, 500, 12);
  const t2 = makeEnemy(2, 200, 0, 500, 12); // 50px from t1 (within 75 + 12)
  const hits5 = [];
  swim5.update(0, { x: 0, y: 0 }, [t1, t2], (t, amt, src) => hits5.push({ id: t.id, amt, src }));
  for (let i = 0; i < 40; i += 1) {
    swim5.update(40, { x: 0, y: 0 }, [t1, t2], (t, amt, src) => hits5.push({ id: t.id, amt, src }));
    if (hits5.length) break;
  }
  assert.ok(hits5.some(h => h.id === 1 && h.amt === swim5.damage && h.src === 'companion'));
  assert.ok(hits5.some(h => h.id === 2 && h.amt === Math.round(swim5.damage * 0.6) && h.src === 'companion'));
  assert.equal(swim5.state, 'returning');
  assert.ok(swim5.splashRings.length >= 1);

  // Rank 10: Leviathan Surge chains up to 2 extra nearby targets before returning
  const gm10 = new GameManager('spell', undefined, 'ron');
  gm10.level = 10;
  gm10.syncCompanionToLevel();
  const swim10 = new TobiasSwim(gm10.playerStats);
  const c1 = makeEnemy(1, 120, 0, 1000, 12);
  const c2 = makeEnemy(2, 220, 0, 1000, 12); // 100px away (> 75px splash, < 190px chain)
  const c3 = makeEnemy(3, 320, 0, 1000, 12); // 100px from c2
  const directHits10 = [];
  const deal10 = (t, amt, src) => {
    directHits10.push({ id: t.id, amt, src });
    t.takeDamage(amt);
  };
  swim10.update(0, { x: 0, y: 0 }, [c1, c2, c3], deal10);
  for (let i = 0; i < 80; i += 1) {
    swim10.update(40, { x: 0, y: 0 }, [c1, c2, c3], deal10);
    if (swim10.state === 'returning') break;
  }
  assert.equal(c1.hits, 1);
  assert.equal(c2.hits, 1);
  assert.equal(c3.hits, 1);
  assert.equal(directHits10.length, 3);
  assert.ok(directHits10.every(h => h.src === 'companion'));
  assert.equal(swim10.state, 'returning');
});

test('BossPowerSystem and AbilitySimulation attribute exact source ids', () => {
  const { load, scene } = loadWithPhaserMocks();
  const { BossPowerSystem } = load('src/game/systems/BossPowerSystem.ts');

  const gm = new GameManager('spell', undefined, 'wizard');
  gm.playerStats.bossAbilityRanks.crownfire = 2; // 240 dmg
  gm.playerStats.bossAbilityRanks.stormcall = 3; // 240 dmg (colliding numerical value!)
  const bps = new BossPowerSystem(scene);
  const recorded = [];
  const resolver = new CombatResolver(() => undefined, (amount, source) => {
    recorded.push(source);
    gm.recordDamage(source, amount);
  });

  // One enemy inside crownfire range (<= 240 + 15) and another further in stormcall range (~320px)
  const near = makeEnemy(1, 100, 0, 2000, 15);
  const far = makeEnemy(2, 320, 0, 2000, 15);
  bps.update(100, gm, { x: 0, y: 0 }, [near, far], resolver.damage);
  assert.ok(recorded.includes('crownfire'));
  assert.ok(recorded.includes('stormcall'));
  const breakdown = gm.getDamageBreakdown();
  assert.equal(breakdown.find(b => b.id === 'crownfire')?.damage, 480);
  assert.equal(breakdown.find(b => b.id === 'stormcall')?.damage, 960);

  // AbilitySimulation direct attribute check across multiple abilities
  const sim = new AbilitySimulation(gm.playerStats);
  gm.playerStats.abilityRanks['firefly-orbit'] = 1;
  gm.playerStats.abilityRanks['bramble-snare'] = 5;
  const abilitySources = new Set();
  const foe = makeEnemy(9, ABILITIES.firefly.radius, 0, 1000, 20);
  for (let i = 0; i < 60; i += 1) {
    sim.update(50, { x: 0, y: 0 }, [foe], [], (target, amount, src) => {
      if (src) abilitySources.add(src);
      resolver.damage(target, amount, src);
    });
    if (abilitySources.has('firefly-orbit')) break;
  }
  assert.ok(abilitySources.has('firefly-orbit'));
  assert.equal(gm.getDamageBreakdown().find(source => source.id === 'firefly-orbit')?.damage, 16);
});

test('Woodland Shrines spawn every ~2.5 min and RunEventSystem delivers choice-free cozy reward', () => {
  const schedule = new RunEvents();
  const before = schedule.update(BALANCE.events.shrineFirstMs - 1, 1.5);
  assert.equal(before.length, 2);
  assert.equal(schedule.consumeShrineDue(), false);
  schedule.update(1, 1.5);
  assert.equal(schedule.consumeShrineDue(), true);
  assert.equal(schedule.consumeShrineDue(), false);

  const gm = new GameManager('spell', undefined, 'ron');
  gm.playerStats.health = 50;
  const { load, scene, emittedEvents } = loadWithPhaserMocks();
  const { RunEventSystem } = load('src/game/systems/RunEventSystem.ts');
  const sys = new RunEventSystem(scene, new SceneryNavigation(false, false));

  const shrine = sys.spawnShrine({ x: 500, y: 500 });
  assert.equal(sys.activeShrines.length, 1);

  // Walk onto the spawned shrine
  sys.update(16, true, 1, 2.5, shrine.position, {}, [], {}, reward => gm.grantShrineReward(reward));
  assert.equal(sys.activeShrines.length, 0);
  assert.equal(gm.playerStats.health, 75);
  assert.equal(gm.bonusGold, WOODLAND_SHRINE_REWARD.bonusGold);
  assert.equal(gm.playerStats.shrineAttackSpeedBonus, WOODLAND_SHRINE_REWARD.attackSpeedBonus);
  assert.equal(gm.xp, WOODLAND_SHRINE_REWARD.xpBurst);
  assert.ok(emittedEvents.some(e => e.event === 'audio:play' && e.args[0] === 'shrine'));

  // Shrine frenzy expires after 6000ms
  gm.update(6000);
  assert.equal(gm.playerStats.shrineAttackSpeedBonus, 0);
  assert.equal(gm.playerStats.shrineMoveSpeedBonus, 0);
});

test('a campfire immediately opens the earned upgrade and keeps surplus XP', () => {
  const game = new GameManager();
  game.addXp(game.xpToNextLevel - 1);
  game.grantShrineReward();
  assert.equal(game.level, 2);
  assert.equal(game.state, 'LevelUpPaused');
  assert.equal(game.upgradeSource, 'level');
  assert.equal(game.xp, WOODLAND_SHRINE_REWARD.xpBurst - 1);
});

test('wilds shrines, enemy rings and stampede lanes remain near the player beyond the old map', () => {
  const player = { x: -2400, y: 6300 };
  const nav = new SceneryNavigation(false, false, true, position => position.x >= player.x);
  const { load, scene } = loadWithPhaserMocks();
  const { RunEventSystem } = load('src/game/systems/RunEventSystem.ts');
  const events = new RunEventSystem(scene, nav);
  const enemies = [];
  const outsideOldMap = point => point.x < 0 && point.y > 3200;

  const shrine = events.spawnShrine(player);
  assert.ok(outsideOldMap(shrine.position) && nav.isDry(shrine.position, 24));
  assert.ok(Math.hypot(shrine.position.x - player.x, shrine.position.y - player.y) <= 310.001);
  events.trigger({ kind: 'ring', count: 4 }, 11, 0, player, {}, enemies, {});
  assert.equal(enemies.length, 4);
  assert.ok(enemies.every(enemy => outsideOldMap(enemy.position)));
  events.launchStampede(player, 1, 4, 11);
  events.update(BALANCE.events.stampedeWarnMs + 1, false, 11, 0, player, {}, enemies, {});
  assert.equal(enemies.length, 8);
  assert.ok(enemies.slice(4).every(enemy => enemy.stampeding && outsideOldMap(enemy.position)));
  events.destroy();
});

test('a living timed boss leaves ordinary chest carriers and chest upgrades available', () => {
  const { load, scene } = loadWithPhaserMocks();
  const { ChestSystem } = load('src/game/systems/ChestSystem.ts');
  const chests = new ChestSystem(scene, new SceneryNavigation(false, false, true));
  const gm = new GameManager();
  gm.update(60_000);
  gm.bossSchedule.startDue(gm.elapsedMs);
  assert.equal(gm.bossSchedule.activeBoss, 'chief');
  gm.level = 10;

  const player = { x: -2400, y: 6300 };
  const dispatched = [];
  chests.spawnCarrier = kind => { dispatched.push(kind); return true; };
  const chest = chests.drops.addChest(player, 'elite', 'honeycomb-jar');

  assert.equal(chests.update(16, player, gm), chest);
  assert.deepEqual(dispatched, ['featured-hedgehog']);
  assert.equal(chests.drops.chests.length, 0);
  assert.equal(gm.upgradeSource, 'chest');
  assert.equal(gm.bossSchedule.activeBoss, 'chief');
});

test('timed Encore bosses keep a full countdown after each defeat and increase in strength', () => {
  const schedule = new BossSchedule();
  let elapsedMs = 0;
  for (const id of ['chief', 'oven', 'stag', 'buzzard', 'king']) {
    elapsedMs += BOSS_WAIT_MS;
    assert.equal(schedule.startDue(elapsedMs)?.id, id);
    elapsedMs += 35_000;
    assert.equal(schedule.defeat(id, elapsedMs), true);
  }
  assert.equal(schedule.storyFinished, true);
  assert.equal(schedule.upcoming(elapsedMs + BOSS_WAIT_MS), undefined);
  elapsedMs += 4_000; // Active time during the victory celebration, before Keep wandering.
  schedule.startEncore(elapsedMs);
  assert.equal(schedule.upcoming(elapsedMs).id, 'siltbeak');
  assert.equal(schedule.upcoming(elapsedMs).healthMultiplier, 1);
  schedule.startEncore(elapsedMs + 1_000);
  assert.equal(schedule.startDue(elapsedMs + BOSS_WAIT_MS - 1), undefined);
  elapsedMs += BOSS_WAIT_MS;
  assert.equal(schedule.startDue(elapsedMs)?.id, 'siltbeak');
  assert.equal(schedule.defeat('siltbeak', elapsedMs), true);

  assert.equal(schedule.startDue(elapsedMs + BOSS_WAIT_MS - 1), undefined);
  elapsedMs += BOSS_WAIT_MS;
  const first = schedule.startDue(elapsedMs);
  assert.equal(first.id, 'oven');
  assert.match(first.name, /Encore 1/);
  assert.equal(first.healthMultiplier, 1);

  elapsedMs += 90_000;
  assert.equal(schedule.startDue(elapsedMs), undefined);
  assert.equal(schedule.defeat('oven', elapsedMs), true);
  assert.equal(schedule.upcoming(elapsedMs).remainingMs, BOSS_WAIT_MS);
  assert.equal(schedule.startDue(elapsedMs + BOSS_WAIT_MS - 1), undefined);
  const second = schedule.startDue(elapsedMs + BOSS_WAIT_MS);
  assert.equal(second.id, 'stag');
  assert.match(second.name, /Encore 2/);
  assert.ok(second.healthMultiplier > first.healthMultiplier);
});
