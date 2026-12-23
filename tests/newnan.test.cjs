const test = require('node:test');
const assert = require('node:assert/strict');
const {
  MarketProgress, MARKET_STORAGE_KEY, emptyMarketProfile, parseMarketProfile, claimableBadges
} = require('../artifacts/ability-tests/game/core/MarketProgress.js');
const { GameManager } = require('../artifacts/ability-tests/game/core/GameManager.js');
const { BADGES, GARMENTS, MEALS, ORNAMENTS, garmentCost } = require('../artifacts/ability-tests/game/config/newnan.js');

function wallet(profile = { ...emptyMarketProfile(), gold: 100 }) {
  const entries = new Map([[MARKET_STORAGE_KEY, JSON.stringify(profile)]]);
  return {
    getItem: key => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, value)
  };
}

test('pre-expansion profiles keep their previous purchases, wallet and run receipts', () => {
  const old = emptyMarketProfile();
  delete old.newnan;
  old.gold = 17;
  old.rocks = 3;
  old.ranks['peach-heart'] = 21;
  old.settledRuns.push('old-run');
  const market = new MarketProgress(wallet(old));
  assert.equal(market.settleRun('old-run', 30).status, 'already-settled');
  assert.deepEqual(market.profile, { ...old, newnan: emptyMarketProfile().newnan });
});

test('damaged Newnan fields do not grant unearned powers or forfeit valid purchases', () => {
  const profile = { ...emptyMarketProfile(), gold: 37 };
  Object.assign(profile.newnan, {
    clubXp: 3, badges: ['spark', 'spark', 'lantern', 'unknown'], kills: -4,
    garments: { vest: 1, boots: 999, fake: 1 }, equippedGarment: 'boots',
    meal: 'unknown', ornaments: ['acorn', 'acorn', 'unknown']
  });
  const restored = parseMarketProfile(JSON.stringify(profile));
  assert.equal(restored.gold, 37);
  assert.deepEqual(restored.newnan, {
    ...emptyMarketProfile().newnan, clubXp: 3, badges: ['spark'], garments: { vest: 1 }, ornaments: ['acorn']
  });
});

test('a run banks club XP, feats and records just once, including after reload', () => {
  const storage = wallet();
  const market = new MarketProgress(storage);
  const result = { kills: 49, bosses: 5, elapsedMs: 420000, victorious: true };
  market.settleRun('victory', 15, 2, result);
  const saved = market.profile;
  const next = new MarketProgress(storage);
  assert.equal(next.settleRun('victory', 30, 20, result).status, 'already-settled');
  assert.deepEqual(next.profile, saved);
  next.settleRun('short', 2, 0, { kills: 9, bosses: 0, elapsedMs: 8000, victorious: false });
  const n = new MarketProgress(storage).profile.newnan;
  assert.equal(n.clubXp, 14 + 4 + 5 * 5 + 1);
  assert.equal(n.bestLevel, 15);
  assert.equal(n.bestTimeMs, 420000);
  assert.equal(n.kills, 58);
  assert.equal(n.bosses, 5);
  assert.equal(n.victories, 1);
});

test('a club badge becomes claimable at its threshold and pays gold and power once', () => {
  const storage = wallet();
  const market = new MarketProgress(storage);
  const stale = new MarketProgress(storage);
  const badge = BADGES.find(item => item.id === 'spark');
  market.settleRun('near', badge.xp);
  assert.equal(market.claimBadge(badge.id).status, 'unavailable');
  market.settleRun('there', 2);
  const balance = market.goldBalance;
  assert.equal(market.claimBadge(badge.id).status, 'success');
  assert.equal(stale.claimBadge(badge.id).status, 'unavailable');
  assert.equal(stale.goldBalance, balance + badge.gold);
  assert.deepEqual(stale.profile.newnan.badges, [badge.id]);
  assert.equal(stale.profile.newnan.clubXp, badge.xp);
  assert.equal(new GameManager('spell', stale.beginRun()).playerStats.maxHealth, 104);
});

test('garment upgrades improve the equipped item, reject stale quotes and allow free switching', () => {
  const storage = wallet();
  const market = new MarketProgress(storage);
  const stale = new MarketProgress(storage);
  const vest = GARMENTS.find(item => item.id === 'vest');
  let balance = market.goldBalance - vest.price;
  assert.equal(market.buyGarment(vest.id, 0).status, 'success');
  assert.equal(stale.buyGarment(vest.id, 0).status, 'unavailable');
  assert.equal(stale.goldBalance, balance);
  let hp = new GameManager('spell', stale.beginRun()).playerStats.maxHealth;
  assert.equal(hp, 108);
  for (const [from, to] of [[0, 1], [1, 10], [10, 20]]) {
    assert.equal(market.upgradeGarment(vest.id, from, to).status, 'success');
    assert.equal(stale.upgradeGarment(vest.id, from, to).status, 'unavailable');
    balance -= garmentCost(from, to);
    assert.equal(stale.goldBalance, balance);
    const upgraded = new GameManager('spell', stale.beginRun()).playerStats.maxHealth;
    assert.ok(upgraded > hp);
    hp = upgraded;
  }
  assert.equal(market.buyGarment(vest.id, 1).status, 'unavailable');
  assert.equal(market.buyGarment('boots', 0).status, 'success');
  const wearingBoots = new GameManager('spell', market.beginRun());
  assert.equal(wearingBoots.playerStats.maxHealth, 100);
  assert.ok(wearingBoots.playerStats.speed > new GameManager().playerStats.speed);
  const beforeSwitch = market.goldBalance;
  assert.equal(market.equipGarment('vest').status, 'success');
  const restored = new MarketProgress(storage);
  assert.equal(restored.goldBalance, beforeSwitch);
  assert.equal(new GameManager('spell', restored.beginRun()).playerStats.maxHealth, hp);
});

test('a packed biscuit survives reload, stacks with a permanent ornament and lasts exactly one run', () => {
  const storage = wallet();
  const market = new MarketProgress(storage);
  const stale = new MarketProgress(storage);
  const biscuit = MEALS.find(item => item.id === 'biscuit');
  const acorn = ORNAMENTS.find(item => item.id === 'acorn');
  assert.equal(market.buyOrnament(acorn.id).status, 'success');
  assert.equal(stale.buyOrnament(acorn.id).status, 'unavailable');
  assert.equal(market.packMeal(biscuit.id).status, 'success');
  assert.equal(stale.packMeal('stew').status, 'unavailable');
  const loaded = new MarketProgress(storage);
  assert.equal(loaded.goldBalance, 100 - biscuit.price - acorn.price);
  assert.equal(loaded.profile.newnan.mealsPacked, 1);
  const first = new GameManager('spell', loaded.beginRun());
  assert.equal(first.playerStats.health, 100 + 5 + 24);
  assert.equal(new MarketProgress(storage).profile.newnan.meal, null);
  assert.equal(new GameManager('spell', stale.beginRun()).playerStats.health, 105);
  assert.equal(new GameManager('spell', loaded.beginRun(), 'sheldon').playerStats.health, 130);
  assert.equal(market.packMeal('tea').status, 'success');
});

test('all badge and woodturning rewards stack with gear, character traits and one supper', () => {
  const storage = wallet();
  const market = new MarketProgress(storage);
  market.settleRun('long-run', BADGES.at(-1).xp + 1);
  assert.deepEqual(claimableBadges(market.profile.newnan), BADGES);
  for (const badge of BADGES) assert.equal(market.claimBadge(badge.id).status, 'success');
  for (const ornament of ORNAMENTS) assert.equal(market.buyOrnament(ornament.id).status, 'success');
  market.buyGarment('scarf', 0);
  market.packMeal('stew');
  const loaded = new MarketProgress(storage);
  assert.deepEqual(claimableBadges(loaded.profile.newnan), []);
  const game = new GameManager('spell', loaded.beginRun());
  const base = new GameManager().playerStats;
  const stats = game.playerStats;
  assert.equal(stats.maxHealth, base.maxHealth + 9);
  assert.equal(stats.speed, base.speed * 1.03);
  assert.equal(stats.weaponCooldownMs, base.weaponCooldownMs * .96);
  assert.equal(stats.xpMagnetRangeMultiplier, base.xpMagnetRangeMultiplier * 1.25);
  assert.equal(stats.abilityPowerMultiplier, base.abilityPowerMultiplier * 1.12);
  assert.equal(stats.projectileDamage, base.projectileDamage * 1.06);
  assert.equal(game.rerollsRemaining, 3);
  game.damagePlayer(25);
  assert.equal(stats.health, stats.maxHealth - 47);
  game.update(5000);
  assert.equal(stats.health, stats.maxHealth - 42);
  assert.equal(new GameManager('spell', loaded.beginRun()).marketBonuses.regenerationPerSecond, .2);
});

test('one-run speed and damage boosts expire while the purchased gloves remain', () => {
  const market = new MarketProgress(wallet());
  const base = new GameManager('sword').playerStats;
  market.buyGarment('gloves', 0);
  market.packMeal('tea');
  const fast = new GameManager('sword', market.beginRun()).playerStats;
  market.packMeal('cobbler');
  const strong = new GameManager('sword', market.beginRun()).playerStats;
  const later = new GameManager('sword', market.beginRun()).playerStats;
  assert.ok(fast.speed > base.speed);
  assert.equal(strong.speed, base.speed);
  assert.equal(strong.projectileDamage, base.projectileDamage * 1.23);
  assert.equal(later.projectileDamage, base.projectileDamage * 1.05);
});

test('unfunded or unknown stock cannot change the wallet', () => {
  const market = new MarketProgress(wallet(emptyMarketProfile()));
  assert.equal(market.buyGarment('vest', 0).status, 'insufficient-gold');
  assert.equal(market.packMeal('tea').status, 'insufficient-gold');
  assert.equal(market.buyOrnament('acorn').status, 'insufficient-gold');
  assert.equal(market.equipGarment('vest').status, 'unavailable');
  assert.equal(market.buyGarment('__proto__', 0).status, 'unavailable');
  assert.equal(market.packMeal('unknown').status, 'unavailable');
  assert.equal(market.buyOrnament('unknown').status, 'unavailable');
  assert.equal(market.claimBadge('unknown').status, 'unavailable');
  assert.deepEqual(market.profile, emptyMarketProfile());
});

test('profile and run snapshots cannot mutate saved Newnan progress, even offline', () => {
  const market = new MarketProgress(null);
  market.settleRun('offline', 30);
  assert.equal(market.packMeal('tea').saved, false);
  const earned = market.profile.newnan.clubXp;
  for (const copy of [market.profile, market.beginRun()]) {
    copy.newnan.garments.boots = 2;
    copy.newnan.badges.push('spark');
    copy.newnan.ornaments.push('acorn');
    copy.newnan.clubXp = 0;
    copy.newnan.meal = 'stew';
  }
  const n = market.profile.newnan;
  assert.equal(n.clubXp, earned);
  assert.deepEqual(n.garments, {});
  assert.deepEqual(n.badges, []);
  assert.deepEqual(n.ornaments, []);
  assert.equal(n.meal, null);
});
