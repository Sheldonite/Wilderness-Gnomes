const test = require('node:test');
const assert = require('node:assert/strict');
const { SiltbeakEncounter, backwashHits, backwashStrips } = require('../artifacts/ability-tests/game/core/SiltbeakEncounter.js');
const { BALANCE } = require('../artifacts/ability-tests/game/config/balance.js');
const { SILTBEAK } = require('../artifacts/ability-tests/game/config/siltbeakBoss.js');

const boss = { x: -2300, y: 4200 };
const plain = { x: boss.x + 110, y: boss.y };
const mud = { x: plain.x, y: plain.y + 100 };
const far = { x: boss.x + 900, y: boss.y };
const radius = BALANCE.player.radius;

function encounter({ patches = [], health = 1, clearRoute = () => true } = {}) {
  const fight = new SiltbeakEncounter(patches);
  const hits = [];
  const step = (ms, player = plain) => fight.update(ms, boss, player, radius, health, damage => hits.push(damage), clearRoute);
  step(SILTBEAK.introductionMs);
  return { fight, hits, step };
}

function reachBackwash(step) {
  step(SILTBEAK.stalkingMs);
  for (let i = 0; i < 2; i++) {
    step(SILTBEAK.jabWindupMs);
    step(SILTBEAK.jabRecoveryMs);
    step(SILTBEAK.stalkingMs);
  }
}

test('a jab locks its center, pauses with the clock, and snags where the bill lands', () => {
  const { fight, hits, step } = encounter({ patches: [{ center: mud, radius: SILTBEAK.mudPatchRadius }] });
  const player = { ...mud };
  step(SILTBEAK.stalkingMs, player);
  assert.equal(fight.phase, 'jabWindup');
  // The caller can reuse and mutate its player position object without moving the tell.
  Object.assign(player, plain);
  step(SILTBEAK.jabWindupMs - 1, player);
  const progress = fight.phaseProgress;
  step(0, player);
  assert.equal(fight.phase, 'jabWindup');
  assert.equal(fight.phaseProgress, progress);
  assert.deepEqual(fight.jabCenter, mud);

  step(1, player);
  assert.deepEqual(fight.impact, { center: mud, snagged: true });
  assert.equal(fight.phase, 'snagged');
  assert.equal(fight.vulnerability, 1.3);
  assert.deepEqual(hits, []);
  step(SILTBEAK.snagMs - 1);
  assert.equal(fight.impact, undefined);
  assert.equal(fight.vulnerability, 1.3);
  step(1);
  assert.equal(fight.phase, 'stalking');
  assert.equal(fight.vulnerability, 1);
});

test('a dry jab damages once and leaves only the ordinary recovery', () => {
  const { fight, hits, step } = encounter();
  step(SILTBEAK.stalkingMs);
  step(SILTBEAK.jabWindupMs, { x: plain.x + SILTBEAK.jabRadius + radius, y: plain.y });
  assert.deepEqual(fight.impact, { center: plain, snagged: false });
  assert.equal(fight.phase, 'recovering');
  assert.equal(fight.vulnerability, 1);
  step(SILTBEAK.jabRecoveryMs - 1);
  assert.equal(fight.phase, 'recovering');
  step(1);
  assert.equal(fight.phase, 'stalking');
  assert.deepEqual(hits, [SILTBEAK.jabDamage]);
});

test('at 40 percent a pair aims twice and the second jab keeps its complete warning', () => {
  const { fight, hits, step } = encounter({ health: SILTBEAK.enrageFraction });
  assert.equal(fight.enragedThisFrame, true);
  step(SILTBEAK.stalkingMs);
  assert.equal(fight.enragedThisFrame, false);
  step(SILTBEAK.jabWindupMs);
  assert.equal(fight.phase, 'jabGap');
  step(2000, far);
  assert.equal(fight.phase, 'jabGap');
  assert.equal(fight.jabCenter, undefined);
  step(10, mud);
  assert.equal(fight.phase, 'jabWindup');
  assert.deepEqual(fight.jabCenter, mud);
  step(SILTBEAK.jabWindupMs - 1, mud);
  assert.deepEqual(hits, [SILTBEAK.jabDamage]);
  step(1, mud);
  assert.deepEqual(hits, [SILTBEAK.jabDamage, SILTBEAK.jabDamage]);
  assert.equal(fight.phase, 'recovering');
});

test('snagging the first jab of an enraged pair cancels its follow-up', () => {
  const { fight, hits, step } = encounter({
    health: SILTBEAK.enrageFraction, patches: [{ center: mud, radius: SILTBEAK.mudPatchRadius }]
  });
  step(SILTBEAK.stalkingMs, mud);
  step(SILTBEAK.jabWindupMs);
  assert.equal(fight.phase, 'snagged');
  step(SILTBEAK.snagMs);
  assert.equal(fight.phase, 'stalking');
  assert.equal(fight.jabCenter, undefined);
  assert.deepEqual(hits, []);
});

test('Backwash commits to previewed strips with room to dodge and hits once while active', () => {
  const routes = [];
  const { fight, hits, step } = encounter({ clearRoute: (from, to, clearance) => {
    routes.push({ from, to, clearance });
    // A blocked route perpendicular to the first heading should trigger another candidate.
    return from.x !== to.x && from.y !== to.y;
  } });
  reachBackwash(step);
  assert.equal(fight.phase, 'backwashWindup');
  const cast = fight.backwash;
  assert.ok(routes.length > 1);
  const route = routes.at(-1);
  assert.equal(route.clearance, radius);
  assert.ok(Math.hypot(route.to.x - route.from.x, route.to.y - route.from.y)
    <= BALANCE.player.speed * (SILTBEAK.backwashWindupMs - SILTBEAK.backwashReactionMs) / 1000);
  assert.equal(backwashHits(cast, route.to, radius), false);
  assert.equal(backwashHits(cast, plain, radius), true);
  assert.equal(backwashHits(cast, cast.center, radius), false);
  assert.equal(cast.gapWidth, 120);
  assert.deepEqual(backwashStrips(cast).map(strip => strip.length), [4, 4]);

  step(SILTBEAK.backwashWindupMs - 1);
  assert.deepEqual(hits, [SILTBEAK.jabDamage, SILTBEAK.jabDamage]);
  step(1, route.to);
  assert.equal(fight.phase, 'backwashActive');
  assert.equal(fight.backwash, cast);
  step(15);
  step(15);
  assert.deepEqual(hits, [SILTBEAK.jabDamage, SILTBEAK.jabDamage, SILTBEAK.backwashDamage]);
  step(SILTBEAK.backwashActiveMs);
  assert.equal(fight.phase, 'stalking');
  assert.equal(fight.backwash, undefined);
});

test('Backwash falls back to a normal jab when no route to safety is clear', () => {
  const { fight, hits, step } = encounter({ clearRoute: () => false });
  reachBackwash(step);
  assert.equal(fight.phase, 'jabWindup');
  assert.equal(fight.backwash, undefined);
  assert.deepEqual(fight.jabCenter, plain);
  fight.defeat();
  step(SILTBEAK.jabWindupMs);
  assert.equal(fight.jabCenter, undefined);
  assert.equal(fight.impact, undefined);
  assert.deepEqual(hits, [SILTBEAK.jabDamage, SILTBEAK.jabDamage]);
});

test('a cleared or defeated Backwash cannot hit a player entering the strips later', () => {
  for (const defeat of [false, true]) {
    const { fight, hits, step } = encounter();
    reachBackwash(step);
    step(SILTBEAK.backwashWindupMs, fight.backwash.center);
    assert.equal(fight.phase, 'backwashActive');
    if (defeat) fight.defeat();
    step(SILTBEAK.backwashActiveMs);
    assert.equal(fight.backwash, undefined);
    assert.deepEqual(hits, [SILTBEAK.jabDamage, SILTBEAK.jabDamage]);
  }
});
