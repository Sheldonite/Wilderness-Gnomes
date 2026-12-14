const test = require('node:test');
const assert = require('node:assert/strict');
const { GameManager, xpThreshold } = require('../artifacts/ability-tests/game/core/GameManager.js');
const { ABILITIES } = require('../artifacts/ability-tests/game/config/abilities.js');

function expectMenuAfter(game, delayMs, source) {
  assert.equal(game.state, 'Playing');
  game.update(delayMs - 1);
  assert.equal(game.state, 'Playing', 'the last millisecond still belongs to gameplay');
  game.update(1);
  assert.equal(game.state, 'LevelUpPaused');
  assert.equal(game.upgradeSource, source);
}

test('ordinary menus leave six seconds of play and neither type of pause consumes the gap', () => {
  const game = new GameManager();
  assert.equal(game.addXp(game.xpToNextLevel), true);
  game.update(20000);
  assert.equal(game.elapsedMs, 0);
  game.resumeAfterUpgrade();
  assert.equal(game.addXp(game.xpToNextLevel), false);
  assert.equal(game.getHudSnapshot().pendingUpgrades, 1);
  game.update(2000);
  game.pause();
  game.update(20000);
  assert.equal(game.elapsedMs, 2000);
  game.resume();
  expectMenuAfter(game, 4000, 'level');
  assert.equal(game.getHudSnapshot().pendingUpgrades, 0);
});

test('a large XP gain advances the companion immediately and each choice or skip spends one pick', () => {
  const game = new GameManager();
  game.playerStats.health = 70;
  game.addXp(xpThreshold(1) + xpThreshold(2) + xpThreshold(3) + 7);
  assert.equal(game.level, 4);
  assert.equal(game.playerStats.level, 4);
  assert.equal(game.playerStats.companionRank, 4);
  assert.equal(game.xp, 7);
  assert.equal(game.xpToNextLevel, xpThreshold(4));
  assert.equal(game.pickCount, 3);
  assert.equal(game.pickNumber, 1);
  assert.deepEqual(game.skipUpgradeForBonus(), { healed: 15, bonusGold: 1 });
  assert.equal(game.state, 'LevelUpPaused');
  assert.equal(game.pickNumber, 2);
  game.resumeAfterUpgrade();
  assert.equal(game.state, 'LevelUpPaused');
  assert.equal(game.pickNumber, 3);
  assert.deepEqual(game.skipUpgradeForBonus(), { healed: 15, bonusGold: 2 });
  assert.equal(game.state, 'Playing');
  game.addXp(game.xpToNextLevel - game.xp);
  expectMenuAfter(game, 6000, 'level');
  assert.equal(game.pickNumber, 1);
  assert.equal(game.pickCount, 1);
});

test('crystals arriving within 350 ms share one draft without postponing the first crystal deadline', () => {
  const game = new GameManager();
  assert.equal(game.addXp(game.xpToNextLevel, true), false);
  assert.equal(game.level, 2);
  game.update(349);
  assert.equal(game.state, 'Playing');
  game.addXp(game.xpToNextLevel, true);
  assert.equal(game.playerStats.companionRank, 3);
  assert.equal(game.pendingUpgrades, 2);
  assert.equal(game.openCache(), false, 'a later pickup cannot jump the queue');
  game.update(1);
  assert.equal(game.state, 'LevelUpPaused');
  assert.equal(game.upgradeSource, 'level');
  assert.equal(game.pickCount, 2);
  assert.equal(game.pendingUpgrades, 1);
  game.resumeAfterUpgrade();
  game.resumeAfterUpgrade();
  expectMenuAfter(game, 6000, 'chest');
  assert.equal(game.choosingCache, true);
});

test('queued treasure, cache and boss choices retain their own rolls and flags in pickup order', () => {
  const game = new GameManager();
  game.addXp(game.xpToNextLevel);
  game.resumeAfterUpgrade();
  assert.equal(game.openChestUpgrade('chest', 'honeycomb-jar'), false);
  assert.equal(game.openCache(), false);
  assert.equal(game.openChestUpgrade('boss', 'autumn-hourglass'), false);
  game.addXp(game.xpToNextLevel, true);
  assert.equal(game.pendingUpgrades, 4);
  expectMenuAfter(game, 6000, 'chest');
  assert.equal(game.upgradeTreasure, 'honeycomb-jar');
  assert.equal(game.choosingCache, false);
  assert.equal(game.bossUpgradeAvailable, false);
  game.resumeAfterUpgrade();
  expectMenuAfter(game, 6000, 'chest');
  assert.equal(game.choosingCache, true);
  assert.equal(game.upgradeTreasure, undefined);
  game.resumeAfterUpgrade();
  expectMenuAfter(game, 6000, 'boss');
  assert.equal(game.choosingCache, false);
  assert.equal(game.upgradeTreasure, 'autumn-hourglass');
  assert.equal(game.bossUpgradeAvailable, true);
  game.resumeAfterUpgrade();
  assert.equal(game.bossUpgradeAvailable, false);
  expectMenuAfter(game, 10000, 'level');
  assert.equal(game.upgradeTreasure, undefined);
  assert.equal(game.pendingUpgrades, 0);
});

test('a boss fallback chest offers no relic but still protects ten seconds of play', () => {
  const game = new GameManager();
  assert.equal(game.openChestUpgrade('chest', 'borrowed-herd-banner', true), true);
  assert.equal(game.upgradeSource, 'chest');
  assert.equal(game.upgradeTreasure, 'borrowed-herd-banner');
  assert.equal(game.bossUpgradeAvailable, false);
  game.resumeAfterUpgrade();
  game.openCache();
  expectMenuAfter(game, 10000, 'chest');
  assert.equal(game.choosingCache, true);
});

test('an awakening early in a batch protects ten seconds after the final pick', () => {
  const game = new GameManager();
  game.addXp(xpThreshold(1) + xpThreshold(2));
  game.playerStats.abilityRanks['firefly-orbit'] = 5;
  game.protectAwakening('firefly-orbit');
  game.resumeAfterUpgrade();
  game.update(30000);
  assert.equal(game.pickNumber, 2);
  game.skipUpgradeForBonus();
  game.openChestUpgrade('chest', 'traveling-marionette');
  expectMenuAfter(game, 10000, 'chest');
});

test('an instant ascension extends an existing gap from the moment of pickup', () => {
  const game = new GameManager();
  game.addXp(game.xpToNextLevel);
  game.resumeAfterUpgrade();
  game.openChestUpgrade('boss');
  game.update(5000);
  game.playerStats.abilityRanks['acorn-shower'] = 10;
  game.protectAwakening('acorn-shower');
  expectMenuAfter(game, 10000, 'boss');
});

test('Living Bark and Heartwood immediately refill the ward, even during recharge', () => {
  const game = new GameManager();
  const ranks = game.playerStats.abilityRanks;
  ranks['barkskin-ward'] = 4;
  game.damagePlayer(10, 'contact');
  game.update(ABILITIES.ward.protectionMs + 1);
  assert.equal(game.wardStatus, 'recharging');
  for (const [rank, tier] of [[5, 0], [10, 1]]) {
    ranks['barkskin-ward'] = rank;
    game.protectAwakening('barkskin-ward');
    const leaves = ABILITIES.ward.bark[tier].leaves;
    assert.equal(game.wardStatus, 'ready');
    assert.equal(game.getHudSnapshot().wardLeaves, leaves);
    game.damagePlayer(10, 'contact');
    game.update(ABILITIES.ward.protectionMs + 1);
    assert.equal(game.wardLeaves, leaves - 1);
    assert.equal(game.playerStats.health, game.playerStats.maxHealth);
  }
});

test('a new run inherits neither queued rewards nor protection from a previous death', () => {
  const old = new GameManager();
  old.protectAwakening('spore-trail');
  old.openChestUpgrade('boss', 'autumn-hourglass');
  old.addXp(old.xpToNextLevel, true);
  assert.equal(old.pendingUpgrades, 2);
  old.damagePlayer(1000);
  assert.equal(old.state, 'GameOver');
  const fresh = new GameManager();
  assert.equal(fresh.pendingUpgrades, 0);
  assert.equal(fresh.upgradeTreasure, undefined);
  assert.equal(fresh.bossUpgradeAvailable, false);
  assert.equal(fresh.addXp(fresh.xpToNextLevel), true);
  assert.equal(fresh.pickNumber, 1);
  assert.equal(fresh.pickCount, 1);
});
