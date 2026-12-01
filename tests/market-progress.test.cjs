const test = require('node:test');
const assert = require('node:assert/strict');
const {
  MarketProgress, MARKET_STORAGE_KEY, MARKET_CORRUPT_BACKUP_KEY, goldForLevel, emptyMarketProfile,
  parseMarketProfile, marketBonuses
} = require('../artifacts/ability-tests/game/core/MarketProgress.js');
const { GameManager } = require('../artifacts/ability-tests/game/core/GameManager.js');
const {
  MARKET_ITEMS, MARKET_VENDORS, COSMETIC_SLOTS, marketItemPrice, marketItemBenefit,
  marketItemCurrency, marketItemMilestone, marketItemPurchaseCost, marketItemTrackBonus, getCosmeticSlot
} = require('../artifacts/ability-tests/game/config/marketItems.js');

function memoryStorage(profile) {
  const data = new Map(profile ? [[MARKET_STORAGE_KEY, JSON.stringify(profile)]] : []);
  return {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    data
  };
}

function fundedProfile(gold = 100) { return { ...emptyMarketProfile(), gold }; }

test('run gold uses early milestones and one gold for every level above 20', () => {
  for (const [level, expected] of [
    [1, 0], [2, 0],
    [3, 1], [4, 1],
    [5, 2], [7, 2],
    [8, 3], [9, 3],
    [10, 5], [14, 5],
    [15, 7], [19, 7],
    [20, 10], [21, 11], [30, 20]
  ]) {
    assert.equal(goldForLevel(level), expected, `level ${level}`);
  }
  assert.equal(goldForLevel(20.9), 10);
  for (const invalid of [NaN, Infinity, -Infinity, -20]) assert.equal(goldForLevel(invalid), 0);
});

test('settlement persists one receipt per run, including zero-gold runs', () => {
  const storage = memoryStorage();
  const market = new MarketProgress(storage);
  assert.deepEqual(market.settleRun('first-run', 20), {
    status: 'awarded', goldEarned: 10, balance: 10, saved: true, storageStatus: 'ready'
  });
  assert.equal(market.settleRun('first-run', 99).status, 'already-settled');
  assert.equal(market.profile.gold, 10);
  assert.equal(market.settleRun('short-run', 2).goldEarned, 0);
  assert.equal(market.settleRun('early-run', 3).goldEarned, 1);
  assert.equal(market.profile.gold, 11);
  const reloaded = new MarketProgress(storage);
  assert.equal(reloaded.settleRun('short-run', 30).status, 'already-settled');
  assert.equal(reloaded.settleRun('first-run', 20).status, 'already-settled');
  assert.equal(reloaded.settleRun('next-run', 21).goldEarned, 11);
  assert.equal(reloaded.profile.gold, 22);
});

test('settlement adds optional bonusGold cleanly and guards duplicate or invalid bonuses', () => {
  const storage = memoryStorage();
  const market = new MarketProgress(storage);
  assert.deepEqual(market.settleRun('bonus-run', 5, 4), {
    status: 'awarded', goldEarned: 6, balance: 6, saved: true, storageStatus: 'ready'
  });
  assert.equal(market.settleRun('bonus-run', 5, 99).status, 'already-settled');
  assert.equal(market.profile.gold, 6);
  assert.deepEqual(market.settleRun('chest-only-run', 1, 3), {
    status: 'awarded', goldEarned: 3, balance: 9, saved: true, storageStatus: 'ready'
  });
  assert.equal(market.settleRun('bad-bonus-negative', 3, -5).goldEarned, 1);
  assert.equal(market.settleRun('bad-bonus-nan', 3, NaN).goldEarned, 1);
  assert.equal(market.settleRun('bad-bonus-inf', 3, Infinity).goldEarned, 1);
  assert.equal(market.settleRun('float-bonus', 3, 2.9).goldEarned, 3);
});

test('invalid run IDs and levels cannot create receipts or mint gold', () => {
  const market = new MarketProgress(memoryStorage());
  for (const [id, level] of [['', 20], [' ', 20], ['x'.repeat(161), 20], ['valid', NaN], ['valid', Infinity], ['valid', 0]]) {
    assert.equal(market.settleRun(id, level).status, 'invalid-run');
  }
  assert.deepEqual(market.profile, emptyMarketProfile());
});

test('a purchase charges the next rank price and persists the item and balance together', () => {
  const storage = memoryStorage(fundedProfile(2));
  const market = new MarketProgress(storage);
  assert.equal(market.purchase('embersteel-edge').cost, 1);
  assert.equal(market.purchase('embersteel-edge').cost, 1);
  const profile = new MarketProgress(storage).profile;
  assert.equal(profile.gold, 0);
  assert.equal(profile.ranks['embersteel-edge'], 2);
  const rejected = market.purchase('embersteel-edge');
  assert.equal(rejected.status, 'insufficient-gold');
  assert.equal(rejected.cost, 1);
  assert.deepEqual(market.profile, profile);
});

test('unknown items and capped ranks cannot spend gold, including the premium projectile', () => {
  const profile = fundedProfile();
  profile.ranks['trail-boots'] = 99;
  const market = new MarketProgress(memoryStorage(profile));
  assert.equal(market.purchase('boss-crownfire').status, 'unknown-item');
  assert.equal(market.purchase('__proto__').status, 'unknown-item');
  assert.equal(market.purchase('splitshot-charm').status, 'purchased');
  assert.equal(market.profile.gold, 80);
  assert.equal(market.purchase('splitshot-charm').status, 'max-rank');
  assert.equal(market.profile.gold, 80);
  const lastLevel = market.purchase('trail-boots', { fromRank: 99, toRank: 100 });
  assert.equal(lastLevel.status, 'purchased');
  assert.equal(lastLevel.rank, 100);
  assert.equal(lastLevel.cost, 5);
  const balance = market.profile.gold;
  assert.equal(market.purchase('trail-boots').status, 'max-rank');
  assert.equal(market.profile.gold, balance);
});

test('two market instances refresh storage before buying or settling', () => {
  const storage = memoryStorage(fundedProfile(5));
  const first = new MarketProgress(storage);
  const stale = new MarketProgress(storage);
  assert.equal(first.purchase('peach-heart', { fromRank: 0, toRank: 5 }).status, 'purchased');
  assert.equal(stale.purchase('trail-boots').status, 'insufficient-gold');
  assert.equal(stale.profile.ranks['peach-heart'], 5);
  assert.equal(first.settleRun('shared-run', 20).goldEarned, 10);
  assert.equal(stale.settleRun('shared-run', 20).status, 'already-settled');
  assert.equal(stale.profile.gold, 10);
});

test('milestone bundles charge the same as individual levels in one saved transaction', () => {
  const profile = fundedProfile(10);
  profile.ranks['embersteel-edge'] = 6;
  const storage = memoryStorage(profile);
  const market = new MarketProgress(storage);
  const individual = new MarketProgress(memoryStorage(profile));
  const item = 'embersteel-edge';
  let writes = 0;
  const setItem = storage.setItem;
  storage.setItem = (key, value) => { writes++; setItem(key, value); };

  for (let rank = 6; rank < 10; rank++) assert.equal(individual.purchase(item).status, 'purchased');
  assert.equal(marketItemPurchaseCost(item, 6, 10), 5);
  const purchase = market.purchase(item, { fromRank: 6, toRank: 10 });

  assert.equal(purchase.status, 'purchased');
  assert.equal(purchase.rank, 10);
  assert.equal(purchase.cost, 5);
  assert.equal(purchase.saved, true);
  assert.equal(writes, 1);
  assert.deepEqual(new MarketProgress(storage).profile, individual.profile);
});

test('milestone bundles reject unaffordable, invalid, and stale quotes without partial purchases', () => {
  const profile = fundedProfile(4);
  profile.ranks['embersteel-edge'] = 5;
  const storage = memoryStorage(profile);
  const firstMarket = new MarketProgress(storage);
  const market = new MarketProgress(storage);
  const item = 'embersteel-edge';
  const saved = storage.getItem(MARKET_STORAGE_KEY);

  const unaffordable = market.purchase(item, { fromRank: 5, toRank: 10 });
  assert.equal(unaffordable.status, 'insufficient-gold');
  assert.equal(unaffordable.cost, 6);
  assert.equal(market.purchase(item, { fromRank: 5, toRank: 15 }).status, 'invalid-target');
  assert.equal(market.purchase(item, { fromRank: 5, toRank: 7 }).status, 'invalid-target');
  assert.equal(market.purchase('clover-charm', { fromRank: 0, toRank: 2 }).status, 'invalid-target');
  assert.equal(market.purchase('clover-charm', { fromRank: 0, toRank: null }).status, 'invalid-target');
  assert.equal(storage.getItem(MARKET_STORAGE_KEY), saved);

  assert.equal(firstMarket.purchase(item).status, 'purchased');
  const savedAfterSingleLevel = storage.getItem(MARKET_STORAGE_KEY);
  assert.equal(market.purchase(item, { fromRank: 5, toRank: 10 }).status, 'rank-changed');
  assert.equal(storage.getItem(MARKET_STORAGE_KEY), savedAfterSingleLevel);
  assert.deepEqual(market.profile, firstMarket.profile);
});

test('profile copies cannot mutate the wallet, purchase ranks, or settlement receipts', () => {
  const market = new MarketProgress(memoryStorage(fundedProfile(5)));
  const copy = market.profile;
  copy.gold = 500;
  copy.ranks['splitshot-charm'] = 1;
  copy.settledRuns.push('invented-run');
  assert.equal(market.profile.gold, 5);
  assert.deepEqual(market.profile.ranks, { 'unlock-hailey': 1, 'unlock-sheldon': 1, 'unlock-ron': 1 });
  assert.deepEqual(market.profile.settledRuns, []);
});

test('malformed, unsupported, unsafe, and over-cap saves fail validation explicitly', () => {
  const invalid = [
    '{broken', 'null', '[]',
    JSON.stringify({ ...emptyMarketProfile(), version: 2 }),
    JSON.stringify({ ...emptyMarketProfile(), gold: -1 }),
    JSON.stringify({ ...emptyMarketProfile(), gold: 1.5 }),
    JSON.stringify({ ...emptyMarketProfile(), gold: Number.MAX_SAFE_INTEGER + 1 }),
    JSON.stringify({ ...emptyMarketProfile(), ranks: { 'splitshot-charm': 2 } }),
    JSON.stringify({ ...emptyMarketProfile(), ranks: { 'peach-heart': -1 } }),
    JSON.stringify({ ...emptyMarketProfile(), ranks: { 'peach-heart': 101 } }),
    JSON.stringify({ ...emptyMarketProfile(), shopVersion: 2, ranks: { 'peach-heart': 4 } }),
    JSON.stringify({ ...emptyMarketProfile(), shopVersion: 4 }),
    JSON.stringify({ ...emptyMarketProfile(), ranks: { 'boss-crownfire': 1 } }),
    JSON.stringify({ ...emptyMarketProfile(), settledRuns: ['a', 'a'] })
  ];
  for (const serialized of invalid) {
    assert.equal(parseMarketProfile(serialized), null);
    const storage = memoryStorage();
    storage.setItem(MARKET_STORAGE_KEY, serialized);
    const market = new MarketProgress(storage);
    assert.equal(market.storageStatus, 'corrupt');
    assert.equal(market.profile.gold, 0);
    assert.equal(market.purchase('peach-heart').status, 'insufficient-gold');
    assert.equal(storage.getItem(MARKET_STORAGE_KEY), serialized, 'read/rejected purchase preserves the old save');
  }
});

test('unavailable storage retains usable session gold and explicit unsaved results', () => {
  for (const storage of [null, { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } }]) {
    const market = new MarketProgress(storage);
    assert.equal(market.storageStatus, 'unavailable');
    const award = market.settleRun('offline', 20);
    assert.equal(award.saved, false);
    assert.equal(award.storageStatus, 'unavailable');
    assert.equal(market.purchase('peach-heart').status, 'purchased');
    assert.equal(market.profile.gold, 9);
    assert.equal(market.profile.ranks['peach-heart'], 1);
    assert.equal(market.settleRun('offline', 20).status, 'already-settled');
    assert.equal(market.profile.gold, 9);
  }
});

test('settling even a zero-gold run preserves a corrupt or future-version save before replacement', () => {
  for (const raw of ['{broken but recoverable', JSON.stringify({ ...fundedProfile(81), version: 2 })]) {
    const storage = memoryStorage();
    storage.setItem(MARKET_STORAGE_KEY, raw);
    const writes = [];
    const originalSet = storage.setItem;
    storage.setItem = (key, value) => { writes.push(key); originalSet(key, value); };
    const market = new MarketProgress(storage);
    const result = market.settleRun('new-short-run', 1);
    assert.equal(result.goldEarned, 0);
    assert.equal(result.saved, true);
    assert.equal(storage.getItem(MARKET_CORRUPT_BACKUP_KEY), raw);
    assert.deepEqual(writes, [MARKET_CORRUPT_BACKUP_KEY, MARKET_STORAGE_KEY]);
    assert.equal(new MarketProgress(storage).settleRun('new-short-run', 20).status, 'already-settled');
  }
});

test('a failed corrupt-save backup leaves the original untouched and can safely recover session progress', () => {
  const storage = memoryStorage();
  const raw = JSON.stringify({ ...fundedProfile(81), version: 2 });
  storage.setItem(MARKET_STORAGE_KEY, raw);
  const originalSet = storage.setItem;
  let blockBackup = true;
  storage.setItem = (key, value) => {
    if (blockBackup && key.startsWith(MARKET_CORRUPT_BACKUP_KEY)) throw new Error('backup quota');
    originalSet(key, value);
  };
  const market = new MarketProgress(storage);
  const award = market.settleRun('recovery-run', 20);
  assert.equal(award.saved, false);
  assert.equal(award.storageStatus, 'unavailable');
  assert.equal(market.purchase('peach-heart').status, 'purchased');
  assert.equal(market.profile.gold, 9);
  assert.equal(storage.getItem(MARKET_STORAGE_KEY), raw, 'failed backup must never replace the original');
  assert.equal(storage.getItem(MARKET_CORRUPT_BACKUP_KEY), null);
  blockBackup = false;
  assert.equal(market.settleRun('recovery-run', 20).saved, true);
  assert.equal(storage.getItem(MARKET_CORRUPT_BACKUP_KEY), raw);
  assert.deepEqual(new MarketProgress(storage).profile, market.profile);
  assert.equal(market.profile.gold, 9, 'retry does not award the run twice');
});

test('successive different corrupt saves preserve earlier backups', () => {
  const storage = memoryStorage();
  storage.setItem(MARKET_STORAGE_KEY, '{first broken save');
  new MarketProgress(storage).settleRun('one', 10);
  storage.setItem(MARKET_STORAGE_KEY, '{second broken save');
  new MarketProgress(storage).settleRun('two', 20);
  const backups = [...storage.data.entries()].filter(([key]) => key.startsWith(MARKET_CORRUPT_BACKUP_KEY));
  assert.equal(backups.length, 2);
  assert.equal(storage.getItem(MARKET_CORRUPT_BACKUP_KEY), '{first broken save');
  assert.deepEqual(new Set(backups.map(([, raw]) => raw)), new Set(['{first broken save', '{second broken save']));
});

test('temporary save failure can recover without losing session purchases or duplicating reward', () => {
  const storage = memoryStorage();
  let blocked = true;
  const originalSet = storage.setItem;
  storage.setItem = (key, value) => { if (blocked) throw new Error('quota'); originalSet(key, value); };
  const market = new MarketProgress(storage);
  assert.equal(market.settleRun('recovery', 20).saved, false);
  assert.equal(market.purchase('peach-heart').saved, false);
  blocked = false;
  const retry = market.settleRun('recovery', 20);
  assert.equal(retry.status, 'already-settled');
  assert.equal(retry.saved, true);
  assert.equal(retry.balance, 9);
  assert.deepEqual(new MarketProgress(storage).profile, market.profile);
});

test('market has four distinct trades with priced and described inventory', () => {
  assert.equal(MARKET_VENDORS.length, 4);
  assert.equal(new Set(MARKET_VENDORS.map(vendor => vendor.id)).size, 4);
  assert.equal(MARKET_ITEMS.length, 25);
  assert.equal(new Set(MARKET_ITEMS.map(item => item.id)).size, MARKET_ITEMS.length);
  for (const vendor of MARKET_VENDORS) assert.ok(MARKET_ITEMS.some(item => item.vendorId === vendor.id));
  for (const item of MARKET_ITEMS) {
    assert.ok(item.name && item.description && item.effect && item.icon);
    if (!item.track) {
      assert.equal(item.prices.length, item.maxRank);
      assert.ok(item.maxRank >= 1 && item.maxRank <= 3);
    }
    const currency = marketItemCurrency(item);
    assert.ok(currency === 'gold' || currency === 'rocks');
    const minPrice = item.track || currency === 'rocks' ? 1 : 5;
    for (let rank = 0; rank < item.maxRank; rank++) {
      const price = marketItemPrice(item.id, rank);
      assert.ok(Number.isSafeInteger(price) && price >= minPrice, `${item.id} rank ${rank}`);
      if (!item.track) assert.equal(price, item.prices[rank]);
      // Wanderers are always owned, so their listing has no "after this purchase" state to differ.
      if (item.kind !== 'character') assert.notEqual(marketItemBenefit(item.id, rank), marketItemBenefit(item.id, rank + 1));
    }
    assert.equal(marketItemPrice(item.id, item.maxRank), null);
  }
});

test('ten gold stat tracks across Ellis, June, and Wren have twenty milestones and the same prices', () => {
  const tracks = MARKET_ITEMS.filter(item => item.track);
  assert.deepEqual(tracks.filter(item => item.vendorId === 'forge').map(item => item.id), [
    'embersteel-edge', 'clockwork-trigger'
  ]);
  assert.deepEqual(tracks.filter(item => item.vendorId === 'apothecary').map(item => item.id), [
    'peach-heart', 'springwater-flask', 'trail-boots', 'quilted-cloak'
  ]);
  assert.deepEqual(tracks.filter(item => item.vendorId === 'curios').map(item => item.id), [
    'mooncat-bell', 'midnight-collar', 'frankie-whistle', 'tobias-lure'
  ]);
  assert.equal(tracks.length, 10);

  for (const item of tracks) {
    assert.equal(item.maxRank, 100, item.id);
    assert.equal(marketItemCurrency(item), 'gold', item.id);
    const smallGain = marketItemTrackBonus(item.id, 1);
    assert.ok(smallGain > 0, item.id);
    let totalCost = 0;
    for (let level = 1; level <= 100; level++) {
      const base = level <= 40 ? 1 : Math.ceil(level / 20) - 1;
      const premium = level > 5 && level % 5 === 0 ? 1 : 0;
      const price = marketItemPrice(item.id, level - 1);
      assert.equal(price, base + premium, `${item.id} level ${level}`);
      assert.equal(marketItemMilestone(item.id, level - 1), Math.ceil(level / 5) * 5);
      const gain = marketItemTrackBonus(item.id, level) - marketItemTrackBonus(item.id, level - 1);
      assert.ok(Math.abs(gain - smallGain * (level % 5 === 0 ? 4 : 1)) < 1e-9, `${item.id} level ${level} bonus`);
      totalCost += price;
    }
    assert.equal(totalCost, 239, item.id);
    assert.equal(marketItemMilestone(item.id, 100), null);
  }
  assert.equal(marketItemMilestone('clover-charm', 0), null);
});

test('Embersteel Edge previews each gain and applies the larger fifth level to the next run', () => {
  const market = new MarketProgress(memoryStorage(fundedProfile(5)));
  const item = 'embersteel-edge';
  const baseRun = new GameManager('spell', market.profile);
  const baseDamage = baseRun.playerStats.projectileDamage;
  for (let level = 1; level <= 4; level++) assert.equal(market.purchase(item).rank, level);
  const levelFour = new GameManager('spell', market.profile);
  assert.equal(levelFour.playerStats.projectileDamage, baseDamage * 1.01);

  const result = market.purchase(item, { fromRank: 4, toRank: 5 });
  assert.equal(result.rank, 5);
  assert.equal(result.balance, 0);
  const levelFive = new GameManager('spell', market.profile);
  assert.equal(levelFive.playerStats.projectileDamage, baseDamage * 1.02);
  assert.equal(levelFour.playerStats.projectileDamage, baseDamage * 1.01);

  for (const [level, bonus] of [[1, 0.25], [4, 1], [5, 2], [25, 10], [50, 20], [75, 30], [100, 40]]) {
    const displayed = marketItemBenefit(item, level).match(/([\d.]+)%/);
    assert.equal(Number(displayed?.[1]), bonus, `level ${level}`);
    assert.equal(marketBonuses({ ranks: { [item]: level } }).damageMultiplier, 1 + bonus / 100);
  }
});

test('new runs apply every purchased bonus without granting boss abilities or companions', () => {
  const profile = emptyMarketProfile();
  for (const item of MARKET_ITEMS) profile.ranks[item.id] = item.maxRank;
  for (const weapon of ['spell', 'crossbow']) {
    const base = new GameManager(weapon);
    const upgraded = new GameManager(weapon, profile);
    const stats = upgraded.playerStats;
    assert.equal(stats.maxHealth, base.playerStats.maxHealth + 60);
    assert.equal(stats.health, stats.maxHealth);
    assert.equal(stats.speed, base.playerStats.speed * 1.2);
    assert.equal(stats.projectileDamage, base.playerStats.projectileDamage * 1.4);
    assert.equal(stats.weaponCooldownMs, base.playerStats.weaponCooldownMs * 0.8);
    assert.equal(stats.projectileCount, base.playerStats.projectileCount + 1);
    assert.equal(stats.mysteryDamage, base.playerStats.mysteryDamage * 1.6);
    // Nick always travels with Mystery; no purchase can add anyone else's companion.
    assert.equal(stats.hasMysteryCompanion, true);
    assert.equal(stats.hasMidnightCompanion, false);
    assert.equal(stats.hasFrankieCompanion, false);
    assert.equal(stats.hasTobiasCompanion, false);
    assert.deepEqual(stats.bossAbilityRanks, { crownfire: 0, stormcall: 0, 'phoenix-heart': 0 });
    assert.ok(Object.values(stats.abilityRanks).every(rank => rank === 0));
    assert.notEqual(base.runId, upgraded.runId);
  }
});

test('market purchases affect the next run only and pure bonuses defensively cap input', () => {
  const market = new MarketProgress(memoryStorage(fundedProfile(25)));
  const old = new GameManager('spell', market.profile);
  market.purchase('peach-heart');
  market.purchase('splitshot-charm');
  const next = new GameManager('spell', market.profile);
  assert.equal(old.playerStats.maxHealth, 100);
  assert.equal(next.playerStats.maxHealth, 100.375);
  assert.equal(next.playerStats.projectileCount, old.playerStats.projectileCount + 1);
  const bonuses = marketBonuses({ ranks: { 'splitshot-charm': 999, 'quilted-cloak': 999, 'peach-heart': -1 } });
  assert.equal(bonuses.extraProjectiles, 1);
  assert.equal(bonuses.damageTakenMultiplier, 0.8);
  assert.equal(bonuses.extraHealth, 0);
});

test('equipping Briarblade reduces all incoming damage by 10 percent and stacks with Quilted Cloak', () => {
  const profile = { ...emptyMarketProfile(), ranks: { 'unlock-sword': 1, 'quilted-cloak': 100 } };
  for (const source of ['contact', 'direct', 'boss-contact', 'boss-direct']) {
    const sword = new GameManager('sword');
    const spell = new GameManager('spell');
    const armoredSword = new GameManager('sword', profile);
    sword.damagePlayer(20, source);
    spell.damagePlayer(20, source);
    armoredSword.damagePlayer(20, source);
    assert.equal(sword.playerStats.health, 64, source);
    assert.equal(spell.playerStats.health, 60, source);
    assert.ok(Math.abs(armoredSword.playerStats.health - 71.2) < 1e-9, source);
  }
});

test('purchased cloak reduces actual damage and tonic heals only while playing, capped at maximum', () => {
  const profile = { ...emptyMarketProfile(), ranks: { 'quilted-cloak': 75, 'springwater-flask': 50 } };
  const game = new GameManager('spell', profile);
  game.damagePlayer(20);
  assert.equal(game.playerStats.health, 66);
  game.update(5000);
  assert.equal(game.playerStats.health, 68);
  game.pause();
  game.update(5000);
  assert.equal(game.playerStats.health, 68);
  game.resume();
  game.playerStats.health = 99;
  game.update(5000);
  assert.equal(game.playerStats.health, 100);
  game.damagePlayer(1000);
  assert.equal(game.state, 'GameOver');
  game.update(5000);
  assert.equal(game.playerStats.health, 0);
});


test('every wanderer is free from the start, while the crossbow is still bought once', () => {
  const storage = memoryStorage(fundedProfile(75)), market = new MarketProgress(storage);
  for (const id of ['wizard', 'hailey', 'sheldon', 'ron']) assert.equal(market.characterUnlocked(id), true, id);
  assert.equal(market.characterUnlocked('stranger'), false);
  assert.equal(market.weaponUnlocked('spell'), true);
  assert.equal(market.weaponUnlocked('crossbow'), false);
  // Nobody can be sold twice, so the roster costs nothing and the wallet is untouched.
  for (const id of ['unlock-hailey', 'unlock-sheldon', 'unlock-ron']) assert.equal(market.purchase(id).status, 'max-rank', id);
  assert.equal(market.profile.gold, 75);
  assert.equal(market.purchase('unlock-crossbow').status, 'purchased');
  const reloaded = new MarketProgress(storage);
  assert.equal(reloaded.weaponUnlocked('crossbow'), true);
  assert.equal(reloaded.characterUnlocked('ron'), true);
  assert.equal(reloaded.profile.gold, 60);
});

test('old saves retain their free roster, weapons, rocks, purchases and receipts', () => {
  const old = { version:1, gold:8, rocks:3, collectedRocks:['rock'], ranks:{'trail-boots':2}, settledRuns:['run'] };
  const market = new MarketProgress(memoryStorage(old));
  assert.equal(market.characterUnlocked('hailey'), true);
  assert.equal(market.weaponUnlocked('crossbow'), true);
  assert.equal(market.profile.ranks['trail-boots'], 50);
  assert.equal(market.profile.rocks, 3);
  assert.equal(market.profile.gold, 8);
  market.purchase('honey-glow');
  assert.equal(market.profile.shopVersion, 3);
  assert.deepEqual(market.profile.settledRuns, ['run']);
});

test('version 2 saves convert stat ranks once and retain equipment, balances, and special stock', () => {
  const legacy = {
    version: 1, shopVersion: 2, gold: 42, rocks: 3, collectedRocks: ['old-rock'],
    settledRuns: ['old-run'], equippedWeapon: 'crossbow',
    equippedCosmetics: { aura: 'honey-glow', trail: null, buddy: null },
    ranks: {
      'unlock-crossbow': 1, 'honey-glow': 1, 'splitshot-charm': 1, 'wayfinder-stone': 2,
      'embersteel-edge': 1, 'peach-heart': 2, 'tobias-lure': 3
    }
  };
  const storage = memoryStorage(legacy);
  const market = new MarketProgress(storage);
  assert.equal(market.profile.shopVersion, 3);
  assert.deepEqual(market.profile.ranks, {
    'unlock-crossbow': 1, 'unlock-hailey': 1, 'unlock-sheldon': 1, 'unlock-ron': 1,
    'honey-glow': 1, 'splitshot-charm': 1, 'wayfinder-stone': 2,
    'embersteel-edge': 25, 'peach-heart': 50, 'tobias-lure': 75
  });
  const bonuses = marketBonuses(market.profile);
  assert.equal(bonuses.damageMultiplier, 1.1);
  assert.equal(bonuses.extraHealth, 30);
  assert.equal(bonuses.tobiasDamageMultiplier, 1.45);
  assert.equal(market.profile.gold, legacy.gold);
  assert.equal(market.profile.rocks, legacy.rocks);
  assert.deepEqual(market.profile.collectedRocks, legacy.collectedRocks);
  assert.deepEqual(market.profile.settledRuns, legacy.settledRuns);
  assert.deepEqual(market.profile.equippedCosmetics, legacy.equippedCosmetics);
  assert.equal(market.equippedWeapon, legacy.equippedWeapon);

  assert.equal(market.purchase('clockwork-trigger').rank, 1);
  const reloaded = new MarketProgress(storage);
  assert.equal(reloaded.profile.ranks['embersteel-edge'], 25);
  assert.equal(reloaded.profile.ranks['clockwork-trigger'], 1);
  assert.deepEqual(reloaded.profile, market.profile);
});

test('the optional treasure journal preserves old wallets and recovers known entries', () => {
  const legacy = {
    version: 1, shopVersion: 2, gold: 42, rocks: 3, ranks: { 'trail-boots': 2 }, settledRuns: []
  };
  const { discoveredTreasures, ...prior } = fundedProfile(16);
  for (const [profile, expectedRank] of [[legacy, 50], [{ ...prior, ranks: { 'trail-boots': 51 } }, 51]]) {
    const market = new MarketProgress(memoryStorage(profile));
    assert.equal(market.storageStatus, 'ready');
    assert.equal(market.profile.gold, profile.gold);
    assert.equal(market.profile.ranks['trail-boots'], expectedRank);
    assert.deepEqual(market.profile.discoveredTreasures, []);
  }

  const repaired = parseMarketProfile(JSON.stringify({
    ...legacy, discoveredTreasures: ['pocket-scarecrow', 'unknown', 'pocket-scarecrow', 2, 'autumn-hourglass']
  }));
  assert.equal(repaired.gold, 42);
  assert.equal(repaired.rocks, 3);
  assert.deepEqual(repaired.discoveredTreasures, ['pocket-scarecrow', 'autumn-hourglass']);
});

test('first sightings persist once and leave the wallet and preview independent', () => {
  const storage = memoryStorage({ ...fundedProfile(20), rocks: 3 });
  let writes = 0;
  const trackedStorage = { ...storage, setItem: (key, value) => { writes++; storage.setItem(key, value); } };
  const first = new MarketProgress(trackedStorage);
  const stale = new MarketProgress(trackedStorage);
  first.discoverTreasure('pocket-scarecrow');
  stale.discoverTreasure('pocket-scarecrow');
  assert.equal(writes, 1);
  stale.discoverTreasure('mothkeepers-pin');
  assert.equal(writes, 2);

  const preview = new MarketProgress(null);
  preview.discoverTreasure('autumn-hourglass');
  assert.deepEqual(preview.profile.discoveredTreasures, ['autumn-hourglass']);

  const reloaded = new MarketProgress(storage);
  const snapshot = reloaded.profile;
  assert.equal(snapshot.gold, 20);
  assert.equal(snapshot.rocks, 3);
  assert.deepEqual(snapshot.discoveredTreasures, ['pocket-scarecrow', 'mothkeepers-pin']);
  snapshot.discoveredTreasures.push('autumn-hourglass');
  assert.deepEqual(reloaded.profile.discoveredTreasures, ['pocket-scarecrow', 'mothkeepers-pin']);
});

test('cosmetics require ownership, equip per slot (aura + trail + buddy), persist, migrate legacy saves, and never change combat stats', () => {
  const storage = memoryStorage(fundedProfile(40)), market = new MarketProgress(storage);
  const base = marketBonuses(market.profile);
  assert.deepEqual(COSMETIC_SLOTS, ['aura', 'trail', 'buddy']);
  assert.equal(getCosmeticSlot('honey-glow'), 'aura');
  assert.equal(getCosmeticSlot('glitter-trail'), 'trail');
  assert.equal(getCosmeticSlot('ups-buddy'), 'buddy');
  assert.equal(market.equipCosmetic('honey-glow'), false);
  assert.equal(market.equipCosmetic('trail-boots'), false);
  assert.equal(market.equipCosmeticSlot('aura', 'glitter-trail'), false);

  market.purchase('honey-glow');
  market.purchase('violet-glow');
  market.purchase('glitter-trail');
  market.purchase('ups-buddy');
  market.purchase('jawa-buddy');

  assert.equal(market.equipCosmetic('honey-glow'), true);
  assert.equal(market.equipCosmetic('glitter-trail'), true);
  assert.equal(market.equipCosmetic('ups-buddy'), true);
  let loaded = new MarketProgress(storage);
  assert.deepEqual(loaded.equippedCosmetics, { aura: 'honey-glow', trail: 'glitter-trail', buddy: 'ups-buddy' });
  assert.equal(loaded.equippedCosmetic, 'honey-glow');

  // Switching aura or buddy keeps the other slots equipped.
  assert.equal(market.equipCosmetic('violet-glow'), true);
  assert.equal(market.equipCosmeticSlot('buddy', 'jawa-buddy'), true);
  loaded = new MarketProgress(storage);
  assert.deepEqual(loaded.equippedCosmetics, { aura: 'violet-glow', trail: 'glitter-trail', buddy: 'jawa-buddy' });
  assert.deepEqual(marketBonuses(market.profile), base);

  // Wrong-slot equip call fails without mutating.
  assert.equal(market.equipCosmeticSlot('trail', 'jawa-buddy'), false);
  assert.deepEqual(market.equippedCosmetics, { aura: 'violet-glow', trail: 'glitter-trail', buddy: 'jawa-buddy' });

  // Clearing one slot preserves the remaining slots; equipCosmetic(null) clears all slots.
  assert.equal(market.equipCosmeticSlot('trail', null), true);
  assert.deepEqual(new MarketProgress(storage).equippedCosmetics, { aura: 'violet-glow', trail: null, buddy: 'jawa-buddy' });
  assert.equal(market.equipCosmetic(null), true);
  assert.deepEqual(new MarketProgress(storage).equippedCosmetics, { aura: null, trail: null, buddy: null });
  assert.equal(new MarketProgress(storage).equippedCosmetic, null);
  assert.equal(market.profile.gold, 15);

  // Unowned legacy or slotted equipped cosmetics are rejected by parseMarketProfile.
  assert.equal(parseMarketProfile(JSON.stringify({ ...emptyMarketProfile(), equippedCosmetic: 'violet-glow' })), null);
  assert.equal(parseMarketProfile(JSON.stringify({
    ...emptyMarketProfile(),
    ranks: { 'glitter-trail': 1 },
    equippedCosmetics: { aura: 'glitter-trail', trail: null, buddy: null }
  })), null);

  // Legacy saves carrying single equippedCosmetic migrate seamlessly into equippedCosmetics.
  const migratedAura = parseMarketProfile(JSON.stringify({
    version: 1, gold: 12, ranks: { 'violet-glow': 1 }, equippedCosmetic: 'violet-glow', settledRuns: []
  }));
  assert.deepEqual(migratedAura.equippedCosmetics, { aura: 'violet-glow', trail: null, buddy: null });
  const migratedTrail = parseMarketProfile(JSON.stringify({
    version: 1, gold: 12, ranks: { 'glitter-trail': 1 }, equippedCosmetic: 'glitter-trail', settledRuns: []
  }));
  assert.deepEqual(migratedTrail.equippedCosmetics, { aura: null, trail: 'glitter-trail', buddy: null });
});

test('booth categories match their actual goods and moving goods preserves old bonuses', () => {
  assert.deepEqual(MARKET_VENDORS.map(v => v.name), ['Weapons', 'Cosmetics', 'Upgrades', 'Curios & Charms']);
  assert.ok(MARKET_ITEMS.filter(i => i.vendorId === 'outfitter').every(i => i.kind === 'cosmetic'));
  const curiosActive = MARKET_ITEMS.filter(i => i.vendorId === 'curios' && i.kind !== 'character');
  assert.deepEqual(curiosActive.map(i => i.id), [
    'clover-charm', 'wayfinder-stone', 'mooncat-bell', 'midnight-collar', 'frankie-whistle', 'tobias-lure'
  ]);
  assert.ok(MARKET_ITEMS.filter(i => i.vendorId === 'apothecary').every(i => !i.kind));
  assert.equal(marketBonuses({ ranks: { 'trail-boots': 50 } }).speedMultiplier, 1.1);
});


test('weapon equipment requires ownership, survives reload, and can switch back for free', () => {
  const storage=memoryStorage(fundedProfile(20)), market=new MarketProgress(storage);
  assert.equal(market.equippedWeapon, 'spell');
  assert.equal(market.equipWeapon('crossbow'), false);
  assert.equal(market.equipWeapon('unknown'), false);
  market.purchase('unlock-crossbow');
  assert.equal(market.equipWeapon('crossbow'), true);
  assert.equal(new MarketProgress(storage).equippedWeapon, 'crossbow');
  assert.equal(market.profile.gold, 5);
  assert.equal(market.equipWeapon('spell'), true);
  assert.equal(new MarketProgress(storage).equippedWeapon, 'spell');
  assert.equal(market.profile.gold, 5);
  const prior=market.profile; delete prior.equippedWeapon;
  assert.equal(parseMarketProfile(JSON.stringify(prior)).equippedWeapon, 'spell');
  assert.equal(parseMarketProfile(JSON.stringify({...emptyMarketProfile(),equippedWeapon:'crossbow'})), null);
});


test('glitter trail can be bought, equipped and reloaded without changing combat bonuses', () => {
  const storage=memoryStorage(fundedProfile(10)), market=new MarketProgress(storage);
  const bonuses=marketBonuses(market.profile);
  assert.equal(market.equipCosmetic('glitter-trail'),false);
  assert.equal(market.purchase('glitter-trail').status,'purchased');
  assert.equal(market.equipCosmetic('glitter-trail'),true);
  assert.equal(new MarketProgress(storage).equippedCosmetic,'glitter-trail');
  assert.deepEqual(marketBonuses(market.profile),bonuses);
  assert.equal(market.profile.gold,5);
});


test('UPS Buddy is a saved cosmetic and grants no combat bonuses or fighting companions', () => {
  const storage=memoryStorage(fundedProfile(10)), market=new MarketProgress(storage);
  const base=marketBonuses(market.profile);
  assert.equal(market.equipCosmetic('ups-buddy'),false);
  assert.equal(market.purchase('ups-buddy').status,'purchased');
  assert.equal(market.equipCosmetic('ups-buddy'),true);
  const loaded=new MarketProgress(storage);
  assert.equal(loaded.equippedCosmetic,'ups-buddy');
  assert.equal(loaded.profile.gold,5);
  assert.deepEqual(marketBonuses(loaded.profile),base);
  const game=new GameManager('spell',loaded.profile);
  assert.equal(game.playerStats.hasMysteryCompanion,true);
  assert.equal(game.playerStats.hasMidnightCompanion,false);
  assert.equal(game.playerStats.hasFrankieCompanion,false);
});


test('the Staffing Company shows the whole roster as already hired and charges nothing', () => {
  const storage=memoryStorage(fundedProfile(55)), market=new MarketProgress(storage);
  for (const id of ['hailey','sheldon','ron']) {
    const listing=MARKET_ITEMS.find(item=>item.id===`unlock-${id}`);
    assert.equal(listing.vendorId,'curios');
    assert.equal(listing.kind,'character');
    assert.equal(market.characterUnlocked(id),true,id);
    assert.equal(market.purchase(listing.id).status,'max-rank',id);
  }
  assert.equal(market.profile.gold,55,'the roster costs nothing');
  const reloaded=new MarketProgress(storage);
  assert.equal(reloaded.characterUnlocked('sheldon'),true);
  assert.equal(reloaded.profile.gold,55);
  // A save that never paid for anyone still gets the full roster.
  const old={version:1,gold:20,ranks:{},settledRuns:[]};
  const migrated=new MarketProgress(memoryStorage(old));
  for (const id of ['wizard','hailey','sheldon','ron']) assert.equal(migrated.characterUnlocked(id),true,id);
  assert.equal(migrated.profile.gold,20);
});


test('Jawa Buddy is a permanent cosmetic purchase that does not change combat', () => {
  const storage=memoryStorage(fundedProfile(10)), market=new MarketProgress(storage);
  const before=marketBonuses(market.profile);
  assert.equal(market.equipCosmetic('jawa-buddy'),false);
  assert.equal(market.purchase('jawa-buddy').status,'purchased');
  assert.equal(market.equipCosmetic('jawa-buddy'),true);
  const loaded=new MarketProgress(storage);
  assert.equal(loaded.equippedCosmetic,'jawa-buddy');
  assert.equal(loaded.profile.gold,5);
  assert.deepEqual(marketBonuses(loaded.profile),before);
  assert.equal(loaded.purchase('jawa-buddy').status,'max-rank');
  loaded.equipCosmetic(null);
  assert.equal(new MarketProgress(storage).equippedCosmetic,null);
});

test('rare rock charms spend Rare Rocks, keep pickup receipts, and leave gold untouched', () => {
  const storage = memoryStorage(fundedProfile(15));
  const market = new MarketProgress(storage);

  const emptyTry = market.purchase('clover-charm');
  assert.equal(emptyTry.status, 'insufficient-rocks');
  assert.equal(emptyTry.currency, 'rocks');
  assert.equal(emptyTry.cost, 1);
  assert.equal(emptyTry.balance, 0);
  assert.equal(emptyTry.rocksBalance, 0);

  for (let i = 1; i <= 8; i++) market.collectRock(`rock-${i}`);
  assert.equal(market.profile.rocks, 8);

  const clover1 = market.purchase('clover-charm');
  assert.equal(clover1.status, 'purchased');
  assert.equal(clover1.currency, 'rocks');
  assert.equal(clover1.cost, 1);
  assert.equal(clover1.balance, 7);
  assert.equal(clover1.rocksBalance, 7);
  assert.equal(clover1.rank, 1);

  assert.equal(market.purchase('clover-charm').balance, 5);
  assert.equal(market.purchase('clover-charm').status, 'max-rank');

  const wayfinder1 = market.purchase('wayfinder-stone');
  assert.equal(wayfinder1.status, 'purchased');
  assert.equal(wayfinder1.cost, 2);
  assert.equal(wayfinder1.balance, 3);

  const wayfinder2 = market.purchase('wayfinder-stone');
  assert.equal(wayfinder2.status, 'purchased');
  assert.equal(wayfinder2.cost, 3);
  assert.equal(wayfinder2.balance, 0);
  assert.equal(market.profile.gold, 15);

  const reloaded = new MarketProgress(storage);
  assert.equal(reloaded.profile.rocks, 0);
  assert.equal(reloaded.profile.gold, 15);
  assert.equal(reloaded.profile.ranks['clover-charm'], 2);
  assert.equal(reloaded.profile.ranks['wayfinder-stone'], 2);
  assert.equal(reloaded.profile.collectedRocks.length, 8);
  assert.equal(reloaded.collectRock('rock-1').awarded, false);
});

test('Wren charms and rock curios compute bounded marketBonuses', () => {
  const base = marketBonuses(emptyMarketProfile());
  assert.equal(base.extraRerolls, 0);
  assert.equal(base.magnetMultiplier, 1);
  assert.equal(base.extraChestChance, 0);
  assert.equal(base.midnightDamageMultiplier, 1);
  assert.equal(base.frankieDamageMultiplier, 1);
  assert.equal(base.tobiasDamageMultiplier, 1);
  assert.equal(base.mysteryDamageMultiplier, 1);

  const maxCurios = marketBonuses({
    ranks: {
      'clover-charm': 2,
      'wayfinder-stone': 2,
      'midnight-collar': 100,
      'frankie-whistle': 50,
      'tobias-lure': 100,
      'mooncat-bell': 100
    }
  });
  assert.equal(maxCurios.extraRerolls, 2);
  assert.ok(Math.abs(maxCurios.magnetMultiplier - 1.4) < 1e-9);
  assert.ok(Math.abs(maxCurios.extraChestChance - 0.1) < 1e-9);
  assert.ok(Math.abs(maxCurios.midnightDamageMultiplier - 1.6) < 1e-9);
  assert.ok(Math.abs(maxCurios.frankieDamageMultiplier - 1.3) < 1e-9);
  assert.ok(Math.abs(maxCurios.tobiasDamageMultiplier - 1.6) < 1e-9);
  assert.ok(Math.abs(maxCurios.mysteryDamageMultiplier - 1.6) < 1e-9);

  // Over-rank or negative values are clamped safely.
  const clamped = marketBonuses({
    ranks: { 'clover-charm': 99, 'wayfinder-stone': -4, 'midnight-collar': 199 }
  });
  assert.equal(clamped.extraRerolls, 2);
  assert.equal(clamped.magnetMultiplier, 1);
  assert.equal(clamped.extraChestChance, 0);
  assert.ok(Math.abs(clamped.midnightDamageMultiplier - 1.6) < 1e-9);
});

test('Forge unlocks the boomerang, lantern and sword while legacy saves keep spell and crossbow', () => {
  const storage = memoryStorage(fundedProfile(80));
  const market = new MarketProgress(storage);
  const legacy = new MarketProgress(memoryStorage({ version: 1, gold: 10, ranks: {}, settledRuns: [] }));
  assert.equal(market.weaponUnlocked('spell'), true);
  assert.equal(legacy.weaponUnlocked('crossbow'), true);

  for (const [weapon, cost, balance] of [['boomerang', 20, 60], ['lantern', 25, 35], ['sword', 30, 5]]) {
    const itemId = `unlock-${weapon}`;
    assert.equal(legacy.weaponUnlocked(weapon), false);
    assert.equal(market.weaponUnlocked(weapon), false);
    assert.equal(market.equipWeapon(weapon), false);
    assert.equal(parseMarketProfile(JSON.stringify({ ...emptyMarketProfile(), equippedWeapon: weapon })), null);

    const purchase = market.purchase(itemId);
    assert.equal(purchase.status, 'purchased');
    assert.equal(purchase.cost, cost);
    assert.equal(purchase.balance, balance);
    assert.equal(market.weaponUnlocked(weapon), true);
    assert.equal(market.equipWeapon(weapon), true);
    assert.equal(market.purchase(itemId).status, 'max-rank');

    const reloaded = new MarketProgress(storage);
    assert.equal(reloaded.equippedWeapon, weapon);
    assert.equal(reloaded.weaponUnlocked(weapon), true);
    assert.equal(reloaded.profile.gold, balance);
  }
});
