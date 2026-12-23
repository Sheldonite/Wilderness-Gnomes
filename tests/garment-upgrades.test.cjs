const test = require('node:test');
const assert = require('node:assert/strict');
const {
  GARMENTS, GARMENT_MAX_LEVEL, GARMENT_INTERVAL, garmentCost, garmentLevel, garmentAtLevel, wornGarment
} = require('../artifacts/ability-tests/game/config/newnan.js');
const {
  MarketProgress, MARKET_STORAGE_KEY, emptyMarketProfile, parseMarketProfile, activeTownItems
} = require('../artifacts/ability-tests/game/core/MarketProgress.js');
const { GameManager } = require('../artifacts/ability-tests/game/core/GameManager.js');

function wallet(gold, wardrobe = {}) {
  const profile = emptyMarketProfile();
  profile.gold = gold;
  Object.assign(profile.newnan, wardrobe);
  const data = new Map([[MARKET_STORAGE_KEY, JSON.stringify(profile)]]);
  return { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
}

test('Ida keeps every old tier bonus, including after a new upgrade and reload', () => {
  const prior = { vest: [8, 16, 28], boots: [4, 8, 13], gloves: [5, 10, 16], scarf: [6, 12, 20] };
  for (const { id } of GARMENTS) {
    for (const [index, amount] of prior[id].entries()) {
      const storage = wallet(4, { garments: { [id]: index + 1 }, equippedGarment: id, garmentLevels: undefined });
      const market = new MarketProgress(storage);
      const item = wornGarment(market.profile.newnan);
      assert.equal(item.id, id);
      assert.equal(item.level, index * 10);
      assert.equal(item.amount, amount);
      assert.equal(market.goldBalance, 4);
      assert.equal(market.upgradeGarment(id, item.level, item.level + 1).status, 'success');
      const upgraded = wornGarment(new MarketProgress(storage).profile.newnan);
      assert.equal(upgraded.level, item.level + 1);
      assert.ok(upgraded.amount > amount);
    }
  }
});

test('damaged wardrobe data cannot create clothing, remove a paid tier or unlock invalid levels', () => {
  const profile = emptyMarketProfile();
  Object.assign(profile.newnan, {
    garments: { vest: 3, gloves: 2, scarf: 1, boots: 4, fake: 1 }, equippedGarment: 'boots',
    garmentLevels: { vest: 1, gloves: 101, scarf: 1.5, boots: 100, fake: 100 }
  });
  assert.equal(wornGarment(profile.newnan), undefined);
  const { newnan } = parseMarketProfile(JSON.stringify(profile));
  assert.deepEqual(newnan.garments, { vest: 3, gloves: 2, scarf: 1 });
  assert.deepEqual(newnan.garmentLevels, { vest: 20, gloves: 10 });
  assert.equal(newnan.equippedGarment, null);
  assert.equal(wornGarment(newnan), undefined);
  assert.equal(garmentLevel(newnan, 'boots'), 0);
  assert.deepEqual(activeTownItems(newnan), []);
});

test('all 400 upgrades strengthen the piece and every tenth level adds a larger gain', () => {
  assert.equal(GARMENT_INTERVAL, 10);
  assert.equal(GARMENT_MAX_LEVEL, 100);
  assert.equal(garmentCost(0, 100), 300);
  for (let level = 1; level <= 100; level++) {
    assert.equal(garmentCost(level - 1, level), Math.ceil(level / 20));
  }
  for (const [from, to] of [[0, 0], [3, 1], [-1, 10], [10, 10.5], [100, 101], [NaN, 1]]) {
    assert.equal(garmentCost(from, to), null);
  }
  for (const { id, price, effect } of GARMENTS) {
    assert.equal(price, 3);
    assert.equal(garmentAtLevel(id, 0).effect, effect);
    assert.equal(garmentAtLevel(id, -1).level, 0);
    assert.equal(garmentAtLevel(id, 101).level, 100);
    const steps = Array.from({ length: 101 }, (_, level) => garmentAtLevel(id, level));
    assert.equal(new Set(steps.map(item => item.effect)).size, 101);
    for (let n = 1; n <= 100; n++) {
      const delta = steps[n].amount - steps[n - 1].amount;
      assert.ok(delta > 0);
      if (n % 10 === 0) assert.ok(delta > steps[n - 1].amount - steps[n - 2].amount);
    }
  }
});

test('only owned clothing can be upgraded and declined offers leave gold and outfit intact', () => {
  const storage = wallet(15);
  const market = new MarketProgress(storage);
  assert.equal(market.upgradeGarment('vest', 0, 1).status, 'unavailable');
  assert.equal(market.upgradeGarment('__proto__', 0, 1).status, 'unavailable');
  assert.equal(market.buyGarment('vest').status, 'success');
  const snapshot = market.beginRun();
  assert.equal(market.buyGarment('boots').status, 'success');
  const before = market.profile;
  for (const target of [0, 1.5, 2, 20, 100, 101]) {
    assert.equal(market.upgradeGarment('vest', 0, target).status, 'unavailable');
  }
  assert.equal(market.upgradeGarment('vest', 0, 10).status, 'insufficient-gold');
  assert.deepEqual(new MarketProgress(storage).profile, before);
  assert.equal(market.upgradeGarment('vest', 0, 1).status, 'success');
  assert.equal(market.goldBalance, 8);
  assert.equal(market.profile.newnan.equippedGarment, 'vest');
  const copy = market.profile;
  copy.newnan.garmentLevels.vest = 100;
  assert.equal(wornGarment(market.profile.newnan).level, 1);
  assert.equal(wornGarment(snapshot.newnan).level, 0);
});

test('all four garments reach 100 independently, but combat uses only the piece actually worn', () => {
  const storage = wallet(4 * 303);
  const market = new MarketProgress(storage);
  for (const { id } of GARMENTS) {
    assert.equal(market.buyGarment(id).status, 'success');
    for (let from = 0; from < 100; from += 10) {
      assert.equal(market.upgradeGarment(id, from, from + 10).status, 'success');
    }
    assert.equal(market.upgradeGarment(id, 100, 101).status, 'unavailable');
  }
  const restored = new MarketProgress(storage);
  assert.equal(restored.goldBalance, 0);
  const base = new GameManager().playerStats;
  for (const id of ['vest', 'boots', 'gloves', 'scarf', null]) {
    assert.equal(restored.equipGarment(id).status, 'success');
    const run = new MarketProgress(storage).beginRun();
    assert.deepEqual(activeTownItems(run.newnan), id ? [garmentAtLevel(id, 100)] : []);
    const stats = new GameManager('spell', run).playerStats;
    assert.equal(stats.maxHealth, base.maxHealth + (id === 'vest' ? 48 : 0));
    assert.equal(stats.speed, base.speed * (id === 'boots' ? 1.25 : 1));
    assert.equal(stats.projectileDamage, base.projectileDamage * (id === 'gloves' ? 1.32 : 1));
    assert.equal(stats.abilityPowerMultiplier, base.abilityPowerMultiplier * (id === 'scarf' ? 1.4 : 1));
  }
});
