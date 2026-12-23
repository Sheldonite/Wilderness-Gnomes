const test = require('node:test');
const assert = require('node:assert/strict');
const {
  ORNAMENTS, ORNAMENT_MAX_LEVEL, ORNAMENT_INTERVAL, ornamentCost, ornamentAtLevel
} = require('../artifacts/ability-tests/game/config/newnan.js');
const {
  MarketProgress, MARKET_STORAGE_KEY, emptyMarketProfile, parseMarketProfile, activeTownItems
} = require('../artifacts/ability-tests/game/core/MarketProgress.js');
const { GameManager } = require('../artifacts/ability-tests/game/core/GameManager.js');
const { ornamentArt } = require('../artifacts/ability-tests/game/ui/ornamentArt.js');
const { renderLathe, finishName } = require('../artifacts/ability-tests/game/ui/lathe.js');

function wallet(gold) {
  const data = new Map([[MARKET_STORAGE_KEY, JSON.stringify({ ...emptyMarketProfile(), gold })]]);
  return { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
}

test('each finish changes the carving only on the tenth level, with unique paint IDs at 100', () => {
  const all = new Set();
  for (const { id } of ORNAMENTS) {
    for (let level = 0; level <= 100; level += 10) {
      const art = ornamentArt(id, level);
      all.add(art);
      assert.ok(finishName(level));
      if (level < 100) {
        assert.equal(art, ornamentArt(id, level + 9));
        assert.doesNotMatch(art, /ornament-shine/);
      } else {
        assert.match(art, /ornament-shine/);
        assert.match(art, /ornament-rays/);
        assert.match(art, /ornament-sparks/);
      }
    }
  }
  assert.equal(all.size, 55);
  const two = ornamentArt('finial', 100) + ornamentArt('finial', 100);
  const ids = Array.from(two.matchAll(/ id="([^"]+)"/g), m => m[1]);
  assert.ok(ids.length > 0);
  assert.equal(new Set(ids).size, ids.length);
});

test('the bench quotes single steps and the next finish, with no purchasing in previews or at the cap', () => {
  const profile = emptyMarketProfile();
  profile.gold = 100;
  assert.match(renderLathe(profile), /data-trade="turn" data-id="acorn"/);
  for (const { id } of ORNAMENTS) {
    const preview = renderLathe(profile, { id, preview: 100 });
    assert.match(preview, /Preview · Lv. 100/);
    assert.doesNotMatch(preview, /data-trade=/);
    assert.ok(preview.includes(ornamentAtLevel(id, 100).effect));
  }
  assert.deepEqual(profile.newnan, emptyMarketProfile().newnan);
  profile.newnan.ornaments = ['acorn','top'];
  profile.newnan.ornamentLevels.top = 68;
  const bench = renderLathe(profile);
  assert.match(bench, /data-rank="68" data-target="69"/);
  assert.match(bench, /data-rank="68" data-target="70"/);
  profile.newnan.ornamentLevels.top = 69;
  assert.equal((renderLathe(profile).match(/data-target="70"/g) || []).length, 1);
  profile.newnan.ornamentLevels.top = 100;
  assert.doesNotMatch(renderLathe(profile), /data-trade=/);
  assert.match(renderLathe(profile), /All finishes earned/);
});

test('woodturning prices step every 20 levels and every tenth level has a larger gain', () => {
  assert.equal(ORNAMENT_MAX_LEVEL, 100);
  assert.equal(ORNAMENT_INTERVAL, 10);
  assert.equal(ornamentCost(0, 100), 300);
  assert.equal(ornamentCost(19, 21), 3);
  for (let level = 1; level <= 100; level++) {
    assert.equal(ornamentCost(level - 1, level), Math.ceil(level / 20));
  }
  for (const [from, to] of [[-1, 1], [3, 3], [3, 2], [1, 2.5], [NaN, 5], [100, 101]]) {
    assert.equal(ornamentCost(from, to), null);
  }
  const hp = level => ornamentAtLevel('acorn', level).amount;
  for (let i = 10; i <= 100; i += 10) assert.ok(hp(i) - hp(i - 1) > hp(i - 1) - hp(i - 2));
  assert.deepEqual([0, 49, 50, 99, 100].map(level => ornamentAtLevel('finial', level).amount), [1, 1, 2, 2, 3]);
  for (const item of ORNAMENTS) {
    const previews = Array.from({ length: 101 }, (_, level) => ornamentAtLevel(item.id, level).effect);
    assert.equal(previews[0], item.effect);
    assert.equal(new Set(previews).size, 101, item.id);
    assert.equal(ornamentAtLevel(item.id, -10).effect, previews[0]);
    assert.equal(ornamentAtLevel(item.id, 150).effect, previews[100]);
  }
});

test('legacy ornaments keep their base effects and invalid or unowned levels are ignored', () => {
  const old = emptyMarketProfile();
  old.newnan.ornaments = ['acorn', 'bell', 'top', 'finial'];
  delete old.newnan.ornamentLevels;
  const legacy = parseMarketProfile(JSON.stringify(old));
  assert.deepEqual(legacy.newnan.ornamentLevels, {});
  assert.equal(new GameManager('spell', legacy).playerStats.maxHealth, 105);
  old.newnan.ornamentLevels = { acorn: 20, bell: -1, top: 101, finial: 2.5, bobbin: 100, fake: 3 };
  const restored = parseMarketProfile(JSON.stringify(old));
  assert.deepEqual(restored.newnan.ornamentLevels, { acorn: 20 });
  assert.deepEqual(restored.newnan.ornaments, old.newnan.ornaments);
});

test('only the next level or milestone can be bought, without partial or stale spending', () => {
  const storage = wallet(ORNAMENTS.find(item => item.id === 'acorn').price + 11);
  const market = new MarketProgress(storage);
  assert.equal(market.upgradeOrnament('acorn', 0, 1).status, 'unavailable');
  assert.equal(market.buyOrnament('acorn').status, 'success');
  const stale = new MarketProgress(storage);
  for (const target of [0, 1.5, 2, 20, 101]) {
    assert.equal(market.upgradeOrnament('acorn', 0, target).status, 'unavailable');
  }
  assert.equal(market.upgradeOrnament('acorn', 0, 1).status, 'success');
  assert.equal(stale.upgradeOrnament('acorn', 0, 10).status, 'unavailable');
  const early = market.beginRun();
  assert.equal(market.upgradeOrnament('acorn', 1, 10).status, 'success');
  assert.equal(market.goldBalance, 1);
  const saved = market.profile;
  assert.equal(market.upgradeOrnament('acorn', 10, 20).status, 'insufficient-gold');
  assert.deepEqual(new MarketProgress(storage).profile, saved);
  assert.equal(activeTownItems(early.newnan)[0].level, 1);
  saved.newnan.ornamentLevels.acorn = 100;
  assert.equal(market.profile.newnan.ornamentLevels.acorn, 10);
});

test('maxed ornaments apply the same permanent effects shown in the run journal', () => {
  const storage = wallet(2000);
  const market = new MarketProgress(storage);
  for (const { id } of ORNAMENTS) {
    assert.equal(market.buyOrnament(id).status, 'success');
    for (let level = 0; level < 100; level += 10) {
      assert.equal(market.upgradeOrnament(id, level, level + 10).status, 'success');
    }
    assert.equal(market.upgradeOrnament(id, 100, 101).status, 'unavailable');
  }
  const snapshot = new MarketProgress(storage).beginRun();
  const active = activeTownItems(snapshot.newnan);
  for (const { id } of ORNAMENTS) {
    assert.equal(active.find(item => item.id === id).effect, ornamentAtLevel(id, 100).effect);
  }
  const game = new GameManager('spell', snapshot);
  const base = new GameManager();
  const stats = game.playerStats;
  assert.equal(stats.maxHealth, base.playerStats.maxHealth + 30);
  assert.equal(stats.xpMagnetRangeMultiplier, base.playerStats.xpMagnetRangeMultiplier * 1.55);
  assert.equal(stats.weaponCooldownMs, base.playerStats.weaponCooldownMs * 0.91);
  assert.equal(stats.projectileDamage, base.playerStats.projectileDamage * 1.1);
  assert.equal(game.rerollsRemaining, base.rerollsRemaining + 3);
  game.damagePlayer(25);
  assert.equal(stats.health, stats.maxHealth - 46);
});
