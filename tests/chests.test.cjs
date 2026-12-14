const test = require('node:test');
const assert = require('node:assert/strict');
const { ChestDrops, isInstantChest } = require('../artifacts/ability-tests/game/core/ChestDrops.js');
const { BALANCE } = require('../artifacts/ability-tests/game/config/balance.js');
const { getTreasure } = require('../artifacts/ability-tests/game/config/treasures.js');
const { GameManager, xpThreshold } = require('../artifacts/ability-tests/game/core/GameManager.js');
const { SceneryNavigation } = require('../artifacts/ability-tests/game/core/SceneryNavigation.js');
const { ownedUpgrades } = require('../artifacts/ability-tests/game/core/UpgradeProgress.js');
const { UpgradeSystem } = require('../artifacts/ability-tests/game/systems/UpgradeSystem.js');
const origin = { x: 1600, y: 1600 };
const ground = new SceneryNavigation(false);
function seeded(seed) {
  return () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
}

function finishChestChoice(game, source, treasure) {
  assert.equal(game.state, 'LevelUpPaused');
  assert.equal(game.upgradeSource, source);
  assert.equal(game.upgradeTreasure, treasure);
  game.resumeAfterUpgrade();
  assert.equal(game.state, 'Playing');
  game.update(source === 'boss' ? BALANCE.leveling.milestoneGapMs : BALANCE.leveling.menuGapMs);
}

test('chests roll once per level (with level 3 guaranteed), including skipped levels, with a 40 percent threshold', () => {
  const rolls = [0, .399, .4, .8, .99];
  let count = 0;
  const drops = new ChestDrops(ground, () => rolls[count++]);
  drops.advanceToLevel(1); drops.advanceToLevel(5);
  assert.equal(drops.pending, 3); assert.equal(count, 4);
  for (let i = 0; i < 100; i++) drops.advanceToLevel(5);
  drops.advanceToLevel(3);
  assert.equal(drops.pending, 3); assert.equal(count, 4);
});

test('random drops average 2.6 chests per five levels (4 rolls at 40% + guaranteed level 3) across many runs', () => {
  const random = seeded(7321);
  let total = 0;
  for (let run = 0; run < 10000; run++) {
    const drops = new ChestDrops(ground, random);
    drops.advanceToLevel(5); total += drops.pending;
  }
  assert.ok(total / 10000 > 2.55 && total / 10000 < 2.65, `Average: ${total / 10000}`);
});

test('the featured level-3 carrier survives a failed spawn and dispatches before outstanding ordinary carriers', () => {
  const drops = new ChestDrops(ground, () => 0);
  drops.advanceToLevel(4);
  assert.equal(drops.pending, 4);

  const attempted = [];
  assert.equal(drops.dispatchCarrier(kind => { attempted.push(kind); return false; }), false);
  assert.equal(drops.pending, 4);
  for (let i = 0; i < 4; i++) {
    assert.equal(drops.dispatchCarrier(kind => { attempted.push(kind); return true; }), true);
  }
  drops.advanceToLevel(4);
  assert.equal(drops.dispatchCarrier(() => assert.fail('no carrier is owed')), false);
  assert.deepEqual(attempted, ['featured-hedgehog', 'featured-hedgehog', 'elite', 'elite', 'elite']);
});

test('normal chests independently roll every treasure rarity, including the very first chest', () => {
  const rolls = [.1199, 0, .12, 0, .1599, 0, .16, .99, .1699, 0, .17, .99];
  const drops = new ChestDrops(ground, () => rolls.shift());
  const game = new GameManager();
  const cases = [
    [undefined, 'rare'],
    ['elite', 'epic'],
    [undefined, 'epic'],
    ['elite', 'legendary'],
    [undefined, 'legendary'],
    ['featured-hedgehog', undefined],
    ['elite', undefined]
  ];
  for (const [carrier, rarity] of cases) {
    const chest = drops.addChest(origin, carrier);
    assert.equal(drops.collectNearby(chest.position, game), chest);
    assert.equal(chest.treasure ? getTreasure(chest.treasure).rarity : undefined, rarity);
    assert.equal(isInstantChest(chest), !rarity);
    if (rarity) finishChestChoice(game, 'chest', chest.treasure);
    else {
      assert.equal(game.state, 'Playing');
      assert.equal(game.pendingUpgrades, 0);
    }
  }
  assert.deepEqual(rolls, []);
});

test('boss relic chests and explicit treasure rewards skip the random treasure roll', () => {
  const drops = new ChestDrops(ground, () => assert.fail('these chests should not draw a treasure roll'));
  const game = new GameManager();
  const cases = [
    [drops.addBoss(origin), undefined],
    [drops.addBoss(origin, 'autumn-hourglass'), 'autumn-hourglass'],
    [drops.addChest(origin, undefined, 'borrowed-herd-banner'), 'borrowed-herd-banner'],
    [drops.addBoss(origin, 'autumn-hourglass'), undefined, { 'autumn-hourglass': 1 }],
    [drops.addChest(origin, undefined, 'borrowed-herd-banner'), undefined, { 'borrowed-herd-banner': 1 }]
  ];
  for (const [chest, treasure, owned] of cases) {
    assert.equal(drops.collectNearby(origin, game, owned), chest);
    assert.equal(chest.treasure, treasure);
    if (chest.kind === 'boss' || treasure) finishChestChoice(game, chest.kind, treasure);
    else {
      assert.equal(isInstantChest(chest), true);
      assert.equal(game.state, 'Playing');
      assert.equal(game.pendingUpgrades, 0);
    }
  }
});

test('treasure selection excludes owned items and avoids the previous offer when possible', () => {
  const drops = new ChestDrops(ground, () => 0);
  const game = new GameManager();
  drops.addChest(origin, 'elite');
  const first = drops.collectNearby(origin, game).treasure;
  assert.equal(getTreasure(first).rarity, 'rare');
  finishChestChoice(game, 'chest', first);
  drops.addChest(origin, 'elite');
  const second = drops.collectNearby(origin, game).treasure;
  assert.notEqual(second, first);
  assert.equal(getTreasure(second).rarity, 'rare');
  finishChestChoice(game, 'chest', second);
  drops.addChest(origin, 'elite');
  assert.equal(drops.collectNearby(origin, game, { [first]: 1 }).treasure, second);
  finishChestChoice(game, 'chest', second);
  drops.addChest(origin, 'elite');
  assert.equal(drops.collectNearby(origin, game, { [first]: 1, [second]: 1 }).treasure, undefined);
  assert.equal(game.state, 'Playing');
  assert.equal(game.pendingUpgrades, 0);
});

test('a treasure is one of the three normal chest choices, survives reroll, and is learned once', () => {
  const upgrades = new UpgradeSystem(seeded(238)), { playerStats } = new GameManager();
  const treasureId = 'pocket-scarecrow';
  assert.ok(upgrades.getChoices(playerStats).every(choice => !getTreasure(choice.id)));

  const first = upgrades.getChoices(playerStats, treasureId);
  const rerolled = upgrades.getChoices(playerStats, treasureId);
  for (const choices of [first, rerolled]) {
    assert.equal(choices.length, 3);
    assert.equal(new Set(choices.map(choice => choice.id)).size, 3);
    assert.deepEqual(choices.filter(choice => getTreasure(choice.id)).map(choice => choice.id), [treasureId]);
  }
  assert.equal(playerStats.upgradeCounts[treasureId] ?? 0, 0);

  upgrades.applyUpgrade(rerolled.find(choice => choice.id === treasureId), playerStats);
  upgrades.applyUpgrade(first.find(choice => choice.id === treasureId), playerStats);
  assert.equal(playerStats.upgradeCounts[treasureId], 1);
  assert.equal(upgrades.getChoices(playerStats, treasureId).length, 3);
  assert.ok(upgrades.getChoices(playerStats, treasureId).every(choice => !getTreasure(choice.id)));
});

test('ordinary chests offer unowned sword treasures to Briarblade wielders', () => {
  const sword = new GameManager('sword');
  const spell = new GameManager('spell');
  const drops = new ChestDrops(ground, () => .99);
  const upgrades = new UpgradeSystem(() => .5);
  const acquired = new Set();

  for (let i = 0; i < 3; i++) {
    drops.addChest(origin, 'elite');
    const { treasure } = drops.collectNearby(origin, sword);
    assert.ok(treasure && !acquired.has(treasure));
    assert.equal(getTreasure(treasure).weaponId, 'sword');
    assert.equal(upgrades.getChoices(sword.playerStats).some(choice => choice.id === treasure), false);
    assert.equal(upgrades.getChoices(spell.playerStats, treasure).some(choice => choice.id === treasure), false);

    const choices = upgrades.getChoices(sword.playerStats, treasure);
    const rerolled = upgrades.getChoices(sword.playerStats, treasure);
    assert.equal(choices.length, 3);
    const original = choices.find(choice => choice.id === treasure);
    const offer = rerolled.find(choice => choice.id === treasure);
    assert.ok(original && offer);
    upgrades.applyUpgrade(offer, spell.playerStats);
    assert.equal(spell.playerStats.upgradeCounts[treasure], undefined);
    upgrades.applyUpgrade(offer, sword.playerStats);
    upgrades.applyUpgrade(original, sword.playerStats);
    assert.equal(sword.playerStats.upgradeCounts[treasure], 1);
    assert.ok(ownedUpgrades(sword.playerStats).includes(treasure));
    acquired.add(treasure);
    finishChestChoice(sword, 'chest', treasure);
  }

  assert.deepEqual(acquired, new Set(['briar-reach', 'wide-cut', 'riposte']));
  drops.addChest(origin, 'elite');
  assert.equal(drops.collectNearby(origin, sword).treasure, undefined);
  drops.addChest(origin, 'elite');
  assert.equal(drops.collectNearby(origin, spell).treasure, undefined);
});

test('a boss treasure fills one relic choice and is still offered when the relics are maxed', () => {
  const upgrades = new UpgradeSystem(seeded(239)), { playerStats } = new GameManager();
  const treasureId = 'autumn-hourglass';
  const relics = upgrades.getBossChoices(playerStats).map(choice => choice.id);
  const mixed = upgrades.getBossChoices(playerStats, treasureId);
  assert.equal(mixed.length, 3);
  assert.equal(new Set(mixed.map(choice => choice.id)).size, 3);
  assert.equal(mixed.filter(choice => relics.includes(choice.id)).length, 2);
  assert.deepEqual(mixed.filter(choice => getTreasure(choice.id)).map(choice => choice.id), [treasureId]);

  for (const relic of relics) playerStats.bossAbilityRanks[relic] = 3;
  const remaining = upgrades.getBossChoices(playerStats, treasureId);
  assert.equal(remaining.length, 3);
  const treasure = remaining.find(choice => choice.id === treasureId);
  assert.ok(treasure);
  upgrades.applyUpgrade(treasure, playerStats);
  assert.equal(playerStats.upgradeCounts[treasureId], 1);
  assert.ok(upgrades.getBossChoices(playerStats, treasureId).every(choice => !getTreasure(choice.id)));
});

test('placement stays nearby on reachable ground, inside arena edges, without overlapping chests', () => {
  const nav = new SceneryNavigation();
  for (const player of [origin, { x: 30, y: 30 }, { x: 2200, y: 2000 }]) {
    const drops = new ChestDrops(nav, seeded(145)); drops.pending = 2;
    for (let i = 0; i < 10 && drops.pending; i++) drops.spawnNear(player);
    assert.equal(drops.chests.length, 2);
    for (const chest of drops.chests) {
      const distance = Math.hypot(chest.position.x - player.x, chest.position.y - player.y);
      assert.ok(distance >= 120 && distance <= 260);
      assert.equal(nav.blocked(chest.position, 24), false);
      assert.equal(nav.clear(player, chest.position, 18), true);
    }
    const [a, b] = drops.chests;
    assert.ok(Math.hypot(a.position.x - b.position.x, a.position.y - b.position.y) >= 70);
  }
});

test('failed placement preserves the reward and can retry when ground is available', () => {
  let blocked = true;
  const drops = new ChestDrops({ blocked: () => blocked, clear: () => !blocked }, seeded(23));
  drops.pending = 1;
  assert.equal(drops.spawnNear(origin), undefined); assert.equal(drops.pending, 1);
  blocked = false;
  assert.ok(drops.spawnNear(origin)); assert.equal(drops.pending, 0);
});

test('open-woods chest placement skips water and keeps signed coordinates', () => {
  const player = { x: -900, y: 4300 };
  const nav = new SceneryNavigation(false, false, true, position => position.x <= player.x);
  const values = [0, 0, .5, 0, .07, .99];
  const drops = new ChestDrops({ blocked: (position, radius) => !nav.isDry(position, radius),
    clear: (from, to, radius) => nav.clear(from, to, radius) }, () => values.shift());
  drops.pending = 1;
  const chest = drops.spawnNear(player);
  assert.ok(chest.position.x < player.x && chest.position.y > 3200);
  assert.equal(drops.collectNearby(chest.position, new GameManager()), chest);
  assert.equal(getTreasure(chest.treasure).rarity, 'rare');
});

test('a chest with treasure gives one real choice, freezes the run, and leaves level and XP unchanged', () => {
  const drops = new ChestDrops(ground, seeded(56)), game = new GameManager(), upgrades = new UpgradeSystem(seeded(12));
  game.addXp(8); drops.pending = 1;
  const chest = drops.spawnNear(origin);
  assert.equal(drops.collectNearby(origin, game), undefined);
  assert.equal(drops.collectNearby(chest.position, game), chest);
  assert.equal(drops.collectNearby(chest.position, game), undefined);
  assert.equal(game.state, 'LevelUpPaused'); assert.equal(game.upgradeSource, 'chest');
  assert.ok(chest.treasure);
  assert.equal(game.upgradeTreasure, chest.treasure);
  const health = game.playerStats.health;
  game.update(1000); game.damagePlayer(10); game.addXp(8);
  assert.equal(game.elapsedMs, 0); assert.equal(game.playerStats.health, health);
  const choices = upgrades.getChoices(game.playerStats, game.upgradeTreasure);
  assert.equal(new Set(choices.map(choice => choice.id)).size, 3);
  assert.ok(choices.some(choice => choice.id === chest.treasure));
  upgrades.applyUpgrade(choices[0], game.playerStats);
  game.resumeAfterUpgrade();
  assert.equal(game.playerStats.upgradeCounts[choices[0].id], 1);
  assert.equal(game.state, 'Playing'); assert.equal(game.level, 1); assert.equal(game.playerStats.level, 1);
  assert.equal(game.xp, 8); assert.equal(game.xpToNextLevel, xpThreshold(1));
  assert.equal(drops.chests.length, 0);
});

test('ordinary and boss chests have more pickup reach vertically than horizontally', () => {
  for (const kind of ['chest', 'boss']) {
    for (const [x, y, shouldCollect] of [
      [0, -66, true], [0, 66, true], [46, 0, true], [30, -48, true],
      [0, -67, false], [47, 0, false], [36, -50, false]
    ]) {
      const drops = new ChestDrops(ground, () => .99), game = new GameManager();
      const chest = kind === 'boss' ? drops.addBoss(origin) : drops.addChest(origin);
      const player = { x: origin.x + x, y: origin.y + y };
      assert.equal(drops.collectNearby(player, game), shouldCollect ? chest : undefined, `${kind} at (${x}, ${y})`);
      assert.equal(game.state, shouldCollect && kind === 'boss' ? 'LevelUpPaused' : 'Playing');
      assert.equal(drops.chests.length, shouldCollect ? 0 : 1);
      assert.equal(game.pendingUpgrades, 0);
    }
  }
});

test('paused, dead and leveling players cannot consume chests; walls prevent collection', () => {
  const drops = new ChestDrops(ground, seeded(56)), game = new GameManager();
  drops.pending = 1; const chest = drops.spawnNear(origin);
  for (const state of ['Paused', 'GameOver', 'LevelUpPaused']) {
    game.state = state;
    assert.equal(drops.collectNearby(chest.position, game), undefined);
    assert.equal(drops.chests.length, 1);
  }
  game.state = 'Playing';
  const nav = new SceneryNavigation(false);
  const player = { x: chest.position.x, y: chest.position.y - 60 };
  nav.addCircle(player.x, player.y + 30, 8);
  const walled = new ChestDrops(nav);
  walled.chests.push(chest);
  assert.equal(walled.collectNearby(player, game), undefined);
  assert.equal(game.state, 'Playing');
});

test('a treasure collected after a batch waits six active seconds and retains its original roll', () => {
  const game = new GameManager(), rolls = [.05, .5];
  const drops = new ChestDrops(ground, () => rolls.shift());
  const chest = drops.addChest(origin);
  game.addXp(xpThreshold(1) + xpThreshold(2) + 10);
  assert.equal(game.level, 3);
  assert.equal(game.pickCount, 2);
  assert.equal(game.pickNumber, 1);
  assert.equal(drops.collectNearby(chest.position, game), undefined);
  game.resumeAfterUpgrade();
  assert.equal(game.level, 3); assert.equal(game.state, 'LevelUpPaused');
  assert.equal(game.pickNumber, 2);
  assert.equal(game.upgradeSource, 'level');
  assert.equal(drops.collectNearby(chest.position, game), undefined);
  assert.deepEqual(rolls, [.05, .5]);
  game.resumeAfterUpgrade();
  assert.equal(drops.collectNearby(chest.position, game), chest);
  assert.ok(chest.treasure);
  assert.deepEqual(rolls, []);
  assert.equal(drops.collectNearby(chest.position, game), undefined);
  assert.equal(game.pendingUpgrades, 1);
  assert.equal(game.state, 'Playing');
  game.pause(); game.update(6000); game.resume();
  game.update(5999);
  assert.equal(game.state, 'Playing');
  game.update(1);
  assert.equal(game.state, 'LevelUpPaused');
  assert.equal(game.pendingUpgrades, 0);
  assert.equal(game.upgradeSource, 'chest');
  assert.equal(game.upgradeTreasure, chest.treasure);
  game.resumeAfterUpgrade();
  assert.equal(game.level, 3); assert.equal(game.xp, 10); assert.equal(game.state, 'Playing');
});

test('a plain chest still grants its instant upgrade during a menu gap without using a pending pick', () => {
  const game = new GameManager(), drops = new ChestDrops(ground, () => .99);
  const upgrades = new UpgradeSystem(() => .5);
  game.addXp(xpThreshold(1));
  game.resumeAfterUpgrade();
  game.addXp(xpThreshold(2) + 8);
  const chest = drops.addChest(origin, 'elite');
  assert.equal(drops.collectNearby(origin, game), chest);
  assert.equal(isInstantChest(chest), true);
  assert.equal(drops.collectNearby(origin, game), undefined);
  assert.equal(game.state, 'Playing');
  const pick = upgrades.getInstantChestUpgrade(game.playerStats);
  upgrades.applyUpgrade(pick, game.playerStats);
  assert.equal(game.playerStats.upgradeCounts[pick.id], 1);
  assert.equal(game.pendingUpgrades, 1);
  assert.equal(game.level, 3);
  assert.equal(game.xp, 8);
  game.update(6000);
  assert.equal(game.state, 'LevelUpPaused');
  assert.equal(game.upgradeSource, 'level');
  assert.equal(game.pickCount, 1);
  assert.equal(game.pendingUpgrades, 0);
});

test('a boss reward from the ordinary deck still offers a choice and protects ten seconds of play', () => {
  const game = new GameManager(), drops = new ChestDrops(ground, () => .99);
  const chest = drops.addChest(origin, undefined, undefined, true);
  assert.equal(drops.collectNearby(origin, game), chest);
  assert.equal(chest.treasure, undefined);
  assert.equal(isInstantChest(chest), false);
  assert.equal(game.state, 'LevelUpPaused');
  assert.equal(game.upgradeSource, 'chest');
  assert.equal(game.bossUpgradeAvailable, false);
  game.resumeAfterUpgrade();
  game.addXp(xpThreshold(1));
  game.update(9999);
  assert.equal(game.state, 'Playing');
  assert.equal(game.pendingUpgrades, 1);
  game.update(1);
  assert.equal(game.state, 'LevelUpPaused');
  assert.equal(game.upgradeSource, 'level');
});

test('chest upgrades respect ability level gates and new runs have no old drops or rewards', () => {
  const game = new GameManager(), upgrades = new UpgradeSystem();
  game.playerStats.abilityRanks['firefly-orbit'] = 5;
  game.openChestUpgrade();
  assert.ok(!upgrades.getAvailable(game.playerStats).some(choice => choice.id === 'firefly-orbit'));
  const fresh = new GameManager(), drops = new ChestDrops(ground, () => .8);
  assert.equal(fresh.state, 'Playing'); assert.equal(fresh.upgradeSource, 'level');
  assert.equal(drops.pending, 0); assert.deepEqual(drops.chests, []);
  drops.advanceToLevel(5); assert.equal(drops.pending, 1);
});
