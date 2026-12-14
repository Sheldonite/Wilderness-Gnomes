const test = require('node:test');
const assert = require('node:assert/strict');
const { GameManager } = require('../artifacts/ability-tests/game/core/GameManager.js');
const { UpgradeSystem } = require('../artifacts/ability-tests/game/systems/UpgradeSystem.js');
const { ABILITY_IDS, MAX_ABILITY_RANK, ASCENSION_PLAYER_LEVEL } = require('../artifacts/ability-tests/game/config/abilities.js');

test('instant chests give owned abilities equal odds regardless of rank and only apply on request', () => {
  const stats = new GameManager().playerStats;
  stats.level = ASCENSION_PLAYER_LEVEL;
  Object.assign(stats.abilityRanks, { 'ricochet-charm': 1, 'firefly-orbit': 4, 'spore-trail': 9 });
  const before = structuredClone(stats);
  const counts = {};
  let roll = 0;
  const upgrades = new UpgradeSystem(() => roll);
  let awakening;
  for (let i = 0; i < 30; i++) {
    roll = (i + .5) / 30;
    const choice = upgrades.getInstantChestUpgrade(stats);
    counts[choice.id] = (counts[choice.id] ?? 0) + 1;
    assert.equal(choice.rank, stats.abilityRanks[choice.id] + 1);
    if (choice.id === 'firefly-orbit') awakening = choice;
  }
  assert.deepEqual(counts, { 'ricochet-charm': 10, 'firefly-orbit': 10, 'spore-trail': 10 });
  assert.deepEqual(stats, before);
  assert.equal(awakening.category, 'AWAKENING');
  upgrades.applyUpgrade(awakening, stats);
  assert.equal(stats.abilityRanks['firefly-orbit'], 5);
  assert.equal(stats.upgradeCounts['firefly-orbit'], 1);
});

test('instant chests skip capped, level-locked, wrong-weapon and wrong-character ranks', () => {
  const stats = new GameManager('sword').playerStats;
  stats.level = ASCENSION_PLAYER_LEVEL - 1;
  Object.assign(stats.abilityRanks, {
    'ricochet-charm': 1, 'firefly-orbit': MAX_ABILITY_RANK, 'spore-trail': 5,
    'briar-guard': 1, 'ribbon-sweep': 1
  });
  for (const roll of [0, .5, .999]) {
    const choice = new UpgradeSystem(() => roll).getInstantChestUpgrade(stats);
    assert.equal(choice.id, 'briar-guard');
    assert.equal(choice.rank, 2);
  }
});

test('instant chests unlock a random compatible ability when no owned rank is eligible', () => {
  const stats = new GameManager().playerStats;
  stats.bossAbilityRanks.crownfire = 1;
  stats.upgradeCounts['autumn-hourglass'] = 1;
  const choices = [0, .999].map(roll => new UpgradeSystem(() => roll).getInstantChestUpgrade(stats));
  assert.notEqual(choices[0].id, choices[1].id);
  for (const choice of choices) {
    assert.ok(ABILITY_IDS.includes(choice.id));
    assert.equal(choice.rank, 1);
  }
  Object.assign(stats.abilityRanks, { 'ricochet-charm': 5, 'barkskin-ward': 5 });
  const upgrades = new UpgradeSystem(() => 0);
  const choice = upgrades.getInstantChestUpgrade(stats);
  assert.equal(choice.rank, 1);
  upgrades.applyUpgrade(choice, stats);
  assert.equal(stats.abilityRanks[choice.id], 1);
  assert.equal(upgrades.getInstantChestUpgrade(stats).id, choice.id);
});

test('instant chests fall back to a random legal stat when no ability remains', () => {
  const stats = new GameManager('sword').playerStats;
  for (const id of ABILITY_IDS) stats.abilityRanks[id] = MAX_ABILITY_RANK;
  stats.weaponCooldownMs = 160;
  const ids = [0, .5, .999].map(roll => new UpgradeSystem(() => roll).getInstantChestUpgrade(stats).id);
  assert.deepEqual(ids.sort(), ['max-health', 'move-speed', 'projectile-damage']);
});
