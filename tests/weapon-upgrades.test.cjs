const test = require('node:test'), assert = require('node:assert/strict');
const { GameManager } = require('../artifacts/ability-tests/game/core/GameManager.js');
const { UpgradeSystem } = require('../artifacts/ability-tests/game/systems/UpgradeSystem.js');
const { weaponUpgrades } = require('../artifacts/ability-tests/game/core/WeaponUpgrades.js');
const { ProjectileFlight } = require('../artifacts/ability-tests/game/core/ProjectileFlight.js');
const { ABILITY_IDS, describeAbility } = require('../artifacts/ability-tests/game/config/abilities.js');
const { WEAPON_IDS, WEAPON_STAT_UPGRADES } = require('../artifacts/ability-tests/game/config/weapons.js');
const { upgradeChanges, upgradeName, upgradePreview, upgradeSummary } = require('../artifacts/ability-tests/game/core/UpgradeProgress.js');
const foe = (id, x, y) => ({ id, position: { x, y }, radius: 10, isDead: false });
function flight(weapon, rank) {
  const stats = new GameManager(weapon).playerStats; stats.abilityRanks['ricochet-charm'] = rank;
  const u = weaponUpgrades(stats);
  return new ProjectileFlight(100, u.extraTargets, u.mode, u.retention, u.chainTier, u.pierces, u.pierceRetention);
}

test('ricochet turns both weapons toward an off-axis enemy and preserves crossbow piercing', () => {
  const first = foe(1, 0, 0), side = foe(2, 0, 100), last = foe(3, 0, 300);
  for (const weapon of ['spell', 'crossbow']) {
    const shot = flight(weapon, 1);
    assert.deepEqual(shot.hit(first.id, first.position, [first, side, last], { x: 1, y: 0 }), { x: 0, y: 1 });
    assert.equal(shot.damage, 70);
    const continuation = shot.hit(side.id, side.position, [first, side, last], { x: 0, y: 1 });
    if (weapon === 'crossbow') {
      assert.deepEqual(continuation, { x: 0, y: 1 }); assert.equal(shot.damage, 56);
      assert.equal(shot.hit(last.id, last.position, [first, side, last], continuation), undefined);
    } else assert.equal(continuation, undefined);
  }
});

test('unupgraded crossbow still pierces, and upgraded crossbow can pierce before a target becomes available', () => {
  const first = foe(1, 0, 0), next = foe(2, 100, 0), side = foe(3, 100, 100);
  const plain = flight('crossbow', 0);
  assert.deepEqual(plain.hit(first.id, first.position, [first, side], { x: 1, y: 0 }), { x: 1, y: 0 });
  assert.equal(plain.damage, 80);
  const upgraded = flight('crossbow', 1);
  upgraded.hit(first.id, first.position, [first], { x: 1, y: 0 });
  assert.deepEqual(upgraded.hit(next.id, next.position, [first, next, side], { x: 1, y: 0 }), { x: 0, y: 1 });
  assert.equal(upgraded.damage, 56);
});

test('awakened and ascended ricochet split at full damage on both weapons', () => {
  for (const weapon of ['spell', 'crossbow']) for (const rank of [5, 10]) {
    const shot = flight(weapon, rank);
    const enemies = Array.from({ length: rank + 3 }, (_, id) => foe(id + 1, id * 30, id % 2 * 20));
    const hits = rank + 1 + Number(weapon === 'crossbow');
    for (let i = 0; i < hits; i++) shot.hit(enemies[i].id, enemies[i].position, enemies, { x: 1, y: 0 });
    assert.equal(shot.damage, 100);
    assert.equal(shot.pendingSplit.directions.length, rank === 5 ? 4 : 6);
    assert.equal(shot.pendingSplit.bounces, rank === 5 ? 0 : 1);
    assert.equal(shot.pendingSplit.damage, rank === 5 ? 75 : 100);
  }
});

test('spell and crossbow offer and apply every compatible ability rank, stat, and boss upgrade', () => {
  const upgrades = new UpgradeSystem();
  for (const weapon of ['spell', 'crossbow']) {
    const stats = new GameManager(weapon).playerStats; stats.level = 10;
    for (const id of ['projectile-damage', 'fire-rate', 'projectile-count', 'move-speed', 'max-health']) {
      const choice = upgrades.getAvailable(stats).find(c => c.id === id); assert.ok(choice, `${weapon}: ${id}`);
      upgrades.applyUpgrade(choice, stats); assert.equal(stats.upgradeCounts[id], 1);
    }
    const owner = {
      'ribbon-sweep': 'ron', 'inspiring-shout': 'ron', 'dizzying-flurry': 'ron' };
    for (const id of ABILITY_IDS.filter(id => id !== 'briar-guard')) for (let rank = 1; rank <= 10; rank++) {
      stats.characterId = owner[id] ?? 'wizard';
      stats.hasMysteryCompanion = true; stats.hasMidnightCompanion = true;
      const choice = upgrades.getAvailable(stats).find(c => c.id === id); assert.equal(choice.rank, rank);
      const snapshot = JSON.stringify(stats); assert.ok(upgradePreview(choice, stats).after); upgradeChanges(choice, stats);
      assert.equal(JSON.stringify(stats), snapshot);
      upgrades.applyUpgrade(choice, stats); assert.equal(stats.abilityRanks[id], rank);
    }
    for (const choice of upgrades.getBossChoices(stats)) {
      choice.apply(stats); assert.equal(stats.bossAbilityRanks[choice.id], 1);
    }
  }
});

test('Briar Guard uses one new-ability slot on the sword’s first level-up and stays sword-only', () => {
  const upgrades = new UpgradeSystem(() => 0);
  const guardId = 'briar-guard';
  const game = new GameManager('sword');
  const stats = game.playerStats;
  game.addXp(game.xpToNextLevel);
  assert.equal(stats.level, 2);
  stats.abilityRanks['firefly-orbit'] = 1;
  const choices = upgrades.getChoices(stats);
  const learned = choices.find(choice => choice.id === guardId);
  assert.equal(choices.length, 3);
  assert.equal(choices.filter(choice => choice.id === guardId).length, 1);
  assert.ok(choices.some(choice => choice.rank > 1), 'the existing rank-up slot is preserved');
  assert.equal(learned.rank, 1);
  assert.equal(learned.title, 'Briar Guard');
  assert.match(upgradeSummary(learned, stats), /15% dodge · 10% parry · 50% sword damage/);
  assert.ok(upgrades.getChoices(stats).some(choice => choice.id === guardId), 'reroll preserves the first offer');
  assert.ok(upgrades.getChoices(stats, undefined, 'chest').every(choice => choice.id !== guardId), 'chests use the normal pool');

  for (const weapon of WEAPON_IDS.filter(weapon => weapon !== 'sword')) {
    const ranged = new GameManager(weapon).playerStats;
    ranged.level = 2;
    assert.ok(upgrades.getAvailable(ranged).every(choice => choice.id !== guardId));
    upgrades.applyUpgrade(learned, ranged);
    assert.equal(ranged.abilityRanks[guardId], 0);
    assert.equal(ranged.upgradeCounts[guardId], undefined);
  }

  upgrades.applyUpgrade(learned, stats);
  const second = upgrades.getAvailable(stats).find(choice => choice.id === guardId);
  assert.equal(second.rank, 2);
  assert.match(upgradeChanges(second, stats), /Dodge \(%\): 15 → 16 · Parry \(%\): 10 → 11/);
  stats.level = 10;
  stats.abilityRanks[guardId] = 9;
  const ascension = upgrades.getAvailable(stats).find(choice => choice.id === guardId);
  assert.match(upgradePreview(ascension, stats).after, /25% dodge · 20% parry · 100% sword damage/);
});

test('switching weapons never leaks another weapon upgrade title, summary, or description', () => {
  const upgrades = new UpgradeSystem();
  const expectedByWeapon = {
    spell: {
      titles: ['Sharper Spell', 'Quicker Hex', 'Split Charm'],
      damageSummary: '+16 damage per shot.',
      countSummary: '+1 shot per volley.',
      forbidden: /Honed Quarrels|Swift String|Twin Quarrels|Seasoned Edge|Quick Wrist|Twin Arcs|Brighter Wicks|Fanned Flame|Lantern Swarm|Crossbow|Boomerang|Wisp|quarrel|boomerang|wisp/i
    },
    crossbow: {
      titles: ['Honed Quarrels', 'Swift String', 'Twin Quarrels'],
      damageSummary: '+16 quarrel damage.',
      countSummary: '+1 quarrel per volley (up to 4 picks).',
      forbidden: /Sharper Spell|Quicker Hex|Split Charm|Seasoned Edge|Quick Wrist|Twin Arcs|Brighter Wicks|Fanned Flame|Lantern Swarm|Boomerang|Wisp/i
    },
    boomerang: {
      titles: ['Seasoned Edge', 'Quick Wrist', 'Twin Arcs'],
      damageSummary: '+16 boomerang damage.',
      countSummary: '+1 boomerang per cast (up to 4 picks).',
      forbidden: /Sharper Spell|Quicker Hex|Split Charm|Honed Quarrels|Swift String|Twin Quarrels|Brighter Wicks|Fanned Flame|Lantern Swarm|Crossbow|quarrel|Wisp/i
    },
    lantern: {
      titles: ['Brighter Wicks', 'Fanned Flame', 'Lantern Swarm'],
      damageSummary: '+16 wisp damage, +12 splash damage.',
      countSummary: '+1 wisp per cast (up to 4 picks).',
      forbidden: /Sharper Spell|Quicker Hex|Split Charm|Honed Quarrels|Swift String|Twin Quarrels|Seasoned Edge|Quick Wrist|Twin Arcs|Crossbow|quarrel|Boomerang/i
    },
    sword: {
      titles: ['Honed Blade', 'Quick Draw'],
      damageSummary: '+16 slash damage.',
      forbidden: /Spell|Hex|Quarrel|Bolt|Boomerang|Lantern|Wisp|Projectile|Shot|Volley/i
    }
  };

  for (const weapon of WEAPON_IDS) {
    const stats = new GameManager(weapon).playerStats;
    const available = upgrades.getAvailable(stats);
    const review = upgrades.getReviewChoices(stats);
    const spec = expectedByWeapon[weapon];

    const statIds = ['projectile-damage', 'fire-rate'];
    if (weapon !== 'sword') statIds.push('projectile-count');
    for (const id of statIds) {
      const choice = available.find(c => c.id === id);
      assert.ok(choice, `${weapon}: missing ${id}`);
      assert.equal(choice.title, upgradeName(id, stats));
      assert.ok(spec.titles.includes(choice.title), `${weapon} ${id} title was ${choice.title}`);
      const summary = upgradeSummary(choice, stats);
      assert.doesNotMatch(choice.title, spec.forbidden);
      assert.doesNotMatch(choice.description, spec.forbidden);
      assert.doesNotMatch(summary, spec.forbidden);
    }

    const dmgChoice = available.find(c => c.id === 'projectile-damage');
    const countChoice = available.find(c => c.id === 'projectile-count');
    assert.equal(upgradeSummary(dmgChoice, stats), spec.damageSummary);
    if (weapon === 'sword') {
      assert.equal(countChoice, undefined);
      assert.ok(available.every(choice => choice.id !== 'ricochet-charm'));
      assert.match(upgradePreview(dmgChoice, stats).after, /damage per swing/);
    } else {
      assert.equal(upgradeSummary(countChoice, stats), spec.countSummary);
      assert.doesNotMatch(describeAbility('ricochet-charm', 1, weapon), spec.forbidden);
    }

    const reviewDamage = review.find(c => c.id === 'projectile-damage');
    assert.equal(reviewDamage.title, upgradeName('projectile-damage', stats));
    assert.doesNotMatch(reviewDamage.title, spec.forbidden);

  }

  assert.equal(WEAPON_STAT_UPGRADES.crossbow['projectile-damage'].icon, 'bolt');
  assert.equal(WEAPON_STAT_UPGRADES.boomerang['projectile-damage'].icon, 'boomerang');
  assert.equal(WEAPON_STAT_UPGRADES.lantern['projectile-damage'].icon, 'lantern');
  assert.equal(WEAPON_STAT_UPGRADES.sword['projectile-damage'].icon, 'sword');
});
