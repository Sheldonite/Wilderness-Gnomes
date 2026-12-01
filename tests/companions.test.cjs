const { test } = require('node:test');
const assert = require('node:assert/strict');
const { GameManager } = require('../artifacts/ability-tests/game/core/GameManager.js');
const { UpgradeSystem } = require('../artifacts/ability-tests/game/systems/UpgradeSystem.js');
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
      game.resumeAfterUpgrade();
    }
  }
});

test('Mystery grows stronger and quicker with rank, without any upgrade being picked', () => {
  const game = new GameManager('spell', undefined, 'wizard'), stats = game.playerStats;
  const baseDamage = stats.mysteryDamage, baseCooldown = stats.mysteryCooldownMs;
  game.level = 10; game.syncCompanionToLevel();
  assert.equal(stats.companionRank, MAX_COMPANION_RANK);
  assert.ok(stats.mysteryDamage > baseDamage * 2, `${stats.mysteryDamage} vs ${baseDamage}`);
  assert.ok(stats.mysteryCooldownMs < baseCooldown);
  assert.equal(Object.keys(stats.upgradeCounts).length, 0);
});

test('Frankie flies alone at rank 1 and reaches the full flock by rank 8', () => {
  assert.equal(frankieBirdsForRank(1), 1);
  assert.equal(frankieBirdsForRank(2), 2);
  assert.equal(frankieBirdsForRank(8), BALANCE.companion.frankieMaxBirds);
  assert.equal(frankieBirdsForRank(10), BALANCE.companion.frankieMaxBirds);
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
