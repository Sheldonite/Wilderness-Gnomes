const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const hall = require('../artifacts/ability-tests/game/core/Achievements.js');
const { MarketProgress, emptyMarketProfile, parseMarketProfile } = require('../artifacts/ability-tests/game/core/MarketProgress.js');

test('High Noon requires all five story steps and survives consuming a meal and changing clothes', () => {
  const market = new MarketProgress(null);
  assert.ok(hall.achievements(market.profile).every(work => !work.earned));
  market.settleRun('first', 15, 15);
  market.buyOrnament('acorn');
  market.packMeal('stew');
  market.beginRun();
  market.buyGarment('vest', 0);
  market.equipGarment(null);
  assert.equal(hall.isStoryComplete(market.profile), false);
  assert.deepEqual(hall.storySteps(market.profile).filter(step => !step.done), [{ id: 'badge', done: false }]);
  assert.equal(hall.achievements(market.profile).find(work => work.id === 'chime').current, 4);
  market.claimBadge('spark');
  const restored = parseMarketProfile(JSON.stringify(market.profile));
  assert.equal(restored.newnan.meal, null);
  assert.equal(restored.newnan.equippedGarment, null);
  assert.equal(hall.isStoryComplete(restored), true);
  assert.ok(hall.achievements(restored).find(work => work.id === 'chime').earned);
});

test('Nell counts lifetime finds, distinct discoveries and completed runs', () => {
  const market = new MarketProgress(null);
  const earned = () => hall.achievements(market.profile).filter(work => work.earned).map(work => work.id);
  for (const id of ['one', 'two', 'one']) market.collectRock(id);
  for (const id of ['pocket-scarecrow', 'briar-reach', 'pocket-scarecrow']) market.discoverTreasure(id);
  market.settleRun('a', 9, 0, { kills: 99, bosses: 0, elapsedMs: 59000, victorious: false });
  market.settleRun('a', 11, 0, { kills: 101, bosses: 2, elapsedMs: 150000, victorious: false });
  assert.deepEqual(earned(), ['home']);
  market.collectRock('three');
  market.purchase('wayfinder-stone');
  market.discoverTreasure('honeycomb-jar');
  market.settleRun('b', 10, 0, { kills: 1, bosses: 1, elapsedMs: 400000, victorious: true });
  assert.deepEqual(earned(), ['home', 'geode', 'chest', 'ridge', 'fireflies', 'chief', 'crown']);
});

test('each gallery button selects its own work, with progress for locked paintings and notes for earned ones', () => {
  const ui = {};
  const code = ts.transpileModule(fs.readFileSync('src/game/ui/achievementHall.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  });
  vm.runInNewContext(code.outputText, { exports: ui, require: id => id.endsWith('.css') ? {} : hall });
  const profile = emptyMarketProfile();
  profile.settledRuns.push('first');
  const works = hall.achievements(profile);
  assert.equal(new Set(works.map(work => work.id)).size, works.length);
  for (const work of works) {
    const markup = ui.renderAchievementHall(profile, work.id);
    assert.equal(markup.match(/data-painting=/g).length, works.length);
    assert.equal(markup.match(/aria-pressed="true"/g).length, 1);
    const detail = markup.split('<figcaption>')[1];
    assert.ok(detail.includes(work.name));
    assert.ok(detail.includes(work.hint));
    assert.equal(detail.includes(work.note), work.earned);
    assert.equal(detail.includes('Locked'), !work.earned);
  }
});
