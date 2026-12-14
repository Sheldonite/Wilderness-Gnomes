const { test } = require('node:test');
const assert = require('node:assert/strict');
const { GameManager, xpThreshold } = require('../artifacts/ability-tests/game/core/GameManager.js');
const { UpgradeSystem } = require('../artifacts/ability-tests/game/systems/UpgradeSystem.js');
const { FrankieFlock } = require('../artifacts/ability-tests/game/core/FrankieFlock.js');
const { TobiasSwim } = require('../artifacts/ability-tests/game/core/TobiasSwim.js');
const { COMPANION_BY_CHARACTER, COMPANION_LEVELS_PER_RANK, MAX_COMPANION_RANK, companionPower,
  companionRankForLevel, frankieBirdsForRank, levelForCompanionRank } = require('../artifacts/ability-tests/game/config/companions.js');
const { BALANCE } = require('../artifacts/ability-tests/game/config/balance.js');

let nextId = 0;
function foe(x, y, health = 1000) {
  return { id: ++nextId, position: { x, y }, radius: 15, health, isDead: false,
    takeDamage(amount) { this.health -= amount; this.isDead = this.health <= 0; return this.isDead; } };
}
const damage = (enemy, amount) => enemy.takeDamage(amount);
const CHARACTERS = ['wizard', 'hailey', 'sheldon', 'ron'];

test('every wanderer is bound to one companion from the first step of the run', () => {
  assert.deepEqual(COMPANION_BY_CHARACTER, { wizard: 'mystery', hailey: 'midnight', sheldon: 'frankie', ron: 'tobias' });
  for (const character of CHARACTERS) {
    const stats = new GameManager('spell', undefined, character).playerStats;
    assert.equal(stats.characterId, character);
    assert.equal(stats.companionId, COMPANION_BY_CHARACTER[character]);
    assert.equal(stats.companionRank, 1, `${character} starts at rank 1`);
  }
  // An unknown id must still produce a playable run rather than a companionless one.
  assert.equal(new GameManager('spell', undefined, 'nobody').playerStats.companionId, 'mystery');
});

test('companions are never offered as upgrade cards on any wanderer', () => {
  const upgrades = new UpgradeSystem();
  for (const character of CHARACTERS) {
    const stats = new GameManager('spell', undefined, character).playerStats;
    for (let level = 1; level <= 30; level++) {
      stats.level = level;
      for (const choice of upgrades.getAvailable(stats)) {
        assert.ok(!choice.id.startsWith('gain-companion'), `${character} was offered ${choice.id}`);
        assert.notEqual(choice.id, 'frankie-flock');
      }
    }
  }
});

test('companion rank matches the player level up to rank ten', () => {
  assert.equal(COMPANION_LEVELS_PER_RANK, 1);
  assert.equal(MAX_COMPANION_RANK, 10);
  for (let level = 1; level <= MAX_COMPANION_RANK; level++) {
    assert.equal(companionRankForLevel(level), level);
    assert.equal(levelForCompanionRank(level), level);
  }
  assert.equal(companionRankForLevel(11), MAX_COMPANION_RANK);
  assert.equal(companionRankForLevel(99), MAX_COMPANION_RANK);
  assert.ok(companionPower(10) > companionPower(1));
});

test('levelling grows all four companions through rank ten and announces each rank increase once', () => {
  for (const character of CHARACTERS) {
    const game = new GameManager('spell', undefined, character);
    const stats = game.playerStats;
    assert.equal(game.consumeCompanionGrowth(), 0, `${stats.companionId} at the start of the run`);
    for (let level = 2; level <= 13; level++) {
      const context = `${stats.companionId} at level ${level}`;
      game.addXp(game.xpToNextLevel - game.xp);
      assert.equal(game.level, level, context);
      assert.equal(stats.companionRank, Math.min(level, 10), context);
      assert.equal(game.consumeCompanionGrowth(), level <= 10 ? level : 0, context);
      assert.equal(game.consumeCompanionGrowth(), 0, context);
      if (level > 2) {
        assert.equal(game.state, 'Playing', context);
        assert.equal(game.pendingUpgrades, 1, context);
        game.update(BALANCE.leveling.menuGapMs);
      }
      assert.equal(game.state, 'LevelUpPaused', context);
      game.resumeAfterUpgrade();
      assert.equal(game.state, 'Playing', context);
    }
  }
});

test('a burst of crystal XP grows companions before the draft and announces the final rank just once', () => {
  for (const character of CHARACTERS) {
    const game = new GameManager('spell', undefined, character);
    game.addXp(xpThreshold(1) + xpThreshold(2), true);
    assert.equal(game.state, 'Playing');
    assert.equal(game.level, 3);
    assert.equal(game.playerStats.companionRank, 3);
    assert.equal(game.consumeCompanionGrowth(), 3);
    assert.equal(game.consumeCompanionGrowth(), 0);
    game.update(BALANCE.leveling.crystalBatchMs);
    assert.equal(game.state, 'LevelUpPaused');
    assert.equal(game.pickCount, 2);
    game.resumeAfterUpgrade();
    game.resumeAfterUpgrade();
    assert.equal(game.state, 'Playing');
    assert.equal(game.consumeCompanionGrowth(), 0);
  }
});

test('Mystery grows stronger with rank, without any upgrade being picked', () => {
  const game = new GameManager('spell', undefined, 'wizard'), stats = game.playerStats;
  const baseDamage = stats.mysteryDamage;
  game.level = 10; game.syncCompanionToLevel();
  assert.equal(stats.companionRank, MAX_COMPANION_RANK);
  assert.ok(stats.mysteryDamage > baseDamage * 2, `${stats.mysteryDamage} vs ${baseDamage}`);
  assert.equal(Object.keys(stats.upgradeCounts).length, 0);
});

test('Frankie flies alone at rank 1 and reaches the full flock by rank 8', () => {
  assert.equal(frankieBirdsForRank(1), 1);
  assert.equal(frankieBirdsForRank(2), 2);
  assert.equal(frankieBirdsForRank(8), BALANCE.companion.frankieMaxBirds);
  assert.equal(frankieBirdsForRank(10), BALANCE.companion.frankieMaxBirds);
});

function companionWithHaste(character, rank) {
  const game = new GameManager('spell', undefined, character);
  game.level = rank;
  game.syncCompanionToLevel();
  const stats = game.playerStats;
  stats.shoutAttackSpeedBonus = .55;
  stats.shrineAttackSpeedBonus = .25;
  stats.weaponCooldownMs = 160;
  return stats;
}

test('each of Frankie’s buzzards uses the fixed cooldown between stoops, even with haste', () => {
  const player = { x: 0, y: 0 };
  const cooldown = BALANCE.companion.frankieCooldownMs;
  for (const rank of [1, 10]) {
    const stats = companionWithHaste('sheldon', rank);
    const flock = new FrankieFlock(stats);
    const enemies = Array.from({ length: stats.frankieCount }, (_, i) => {
      const angle = i / stats.frankieCount * 2 * Math.PI;
      return foe(160 * Math.cos(angle), 160 * Math.sin(angle), 10000);
    });
    const landedAt = new Map();
    const repeated = new Set();
    for (let elapsed = 10; elapsed <= 6000 && repeated.size < stats.frankieCount; elapsed += 10) {
      const before = flock.birds.map(bird => bird.state);
      flock.update(10, player, enemies, damage);
      flock.birds.forEach((bird, index) => {
        if (repeated.has(bird)) return;
        if (before[index] === 'diving' && bird.state === 'returning') {
          assert.equal(bird.cooldownMs, cooldown);
          landedAt.set(bird, elapsed);
        }
        if (before[index] === 'orbiting' && bird.state === 'diving' && landedAt.has(bird)) {
          assert.equal(elapsed - landedAt.get(bird), cooldown, `bird ${index + 1} at rank ${rank}`);
          repeated.add(bird);
        }
      });
    }
    assert.equal(repeated.size, stats.frankieCount, `every bird struck and started another stoop at rank ${rank}`);
  }
});

test('Frankie starts the same cooldown when a stoop loses its target', () => {
  const player = { x: 0, y: 0 };
  const flock = new FrankieFlock(companionWithHaste('sheldon', 1));
  const prey = foe(160, 0);
  flock.update(16, player, [prey], damage);
  const [bird] = flock.birds;
  assert.equal(bird.state, 'diving');
  flock.update(16, player, [], damage);
  assert.equal(bird.state, 'returning');
  flock.update(BALANCE.companion.frankieCooldownMs - 1, player, [prey], damage);
  assert.equal(bird.state, 'orbiting');
  flock.update(1, player, [prey], damage);
  assert.equal(bird.state, 'diving');
});

test('Tobias cruises beside Ron, torpedoes a nearby foe, then drifts back', () => {
  const stats = new GameManager('spell', undefined, 'ron').playerStats;
  const tuna = new TobiasSwim(stats);
  const player = { x: 0, y: 0 };
  tuna.update(16, player, [], damage);
  assert.equal(tuna.state, 'cruising');
  // He holds station near the bard rather than wandering off.
  for (let i = 0; i < 200; i++) tuna.update(16, player, [], damage);
  assert.ok(Math.hypot(tuna.position.x, tuna.position.y) < BALANCE.companion.tobiasSwimRadius * 2);

  const prey = foe(200, 0);
  let guard = 0;
  while (tuna.state !== 'darting' && guard++ < 400) tuna.update(16, player, [prey], damage);
  assert.equal(tuna.state, 'darting');
  guard = 0;
  while (prey.health === 1000 && guard++ < 400) tuna.update(16, player, [prey], damage);
  assert.ok(prey.health < 1000, 'the dart connected');
  assert.equal(tuna.state, 'returning');
  guard = 0;
  while (tuna.state !== 'cruising' && guard++ < 400) tuna.update(16, player, [prey], damage);
  assert.equal(tuna.state, 'cruising');
});

test('Tobias hits harder at higher companion rank and leaves a trail of stirred air', () => {
  const game = new GameManager('spell', undefined, 'ron'), stats = game.playerStats;
  const base = new TobiasSwim(stats).damage;
  game.level = 10; game.syncCompanionToLevel();
  const grown = new TobiasSwim(stats).damage;
  assert.ok(grown > base * 2, `${grown} vs ${base}`);

  const tuna = new TobiasSwim(stats);
  const player = { x: 0, y: 0 };
  for (let i = 0; i < 60; i++) tuna.update(16, player, [], damage);
  assert.ok(tuna.wakes.length > 0, 'air wakes are produced');
  // Wakes expire rather than piling up forever.
  for (let i = 0; i < 600; i++) tuna.update(16, player, [], damage);
  assert.ok(tuna.wakes.length < 20, `wake count stayed bounded (${tuna.wakes.length})`);
});

test('Tobias keeps a fixed cooldown after a hit or an aborted attack, even with haste', () => {
  const player = { x: 0, y: 0 };
  const cooldown = BALANCE.companion.tobiasCooldownMs;
  for (const [rank, connects] of [[1, true], [10, true], [10, false]]) {
    const tuna = new TobiasSwim(companionWithHaste('ron', rank));
    const prey = foe(160, 0);
    tuna.update(16, player, [prey], damage);
    assert.equal(tuna.state, 'darting');
    for (let i = 0; tuna.darting && i < 40; i++) {
      tuna.update(16, player, connects ? [prey] : [], damage);
    }
    assert.equal(tuna.state, 'returning');
    assert.equal(prey.health < 1000, connects);
    tuna.update(cooldown - 1, player, [prey], damage);
    assert.equal(tuna.state, 'cruising');
    tuna.update(1, player, [prey], damage);
    assert.equal(tuna.state, 'darting');
  }
});
