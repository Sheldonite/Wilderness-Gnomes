const test = require('node:test');
const assert = require('node:assert/strict');
const { StagEncounter } = require('../artifacts/ability-tests/game/core/StagEncounter.js');
const { BOSS_ENGAGE_DISTANCE, bossPursuitStep } = require('../artifacts/ability-tests/game/core/BossPursuit.js');
const { STAG } = require('../artifacts/ability-tests/game/config/stagBoss.js');
const boss = { x: 1600, y: 1600 }, player = { x: 1900, y: 1600 };
const quiet = () => {};

function ready(health = 1) {
  const fight = new StagEncounter();
  fight.update(STAG.introductionMs, boss, player, 18, health, quiet);
  fight.update(900, boss, player, 18, health, quiet);
  return fight;
}

/** Drive a charge frame by frame, moving the boss by the encounter's own steps. */
function runCharge(fight, from, target, radius, hit, frameMs = 16, health = 1) {
  const pos = { ...from };
  for (let i = 0; i < 400 && fight.phase === 'charging'; i++) {
    fight.update(frameMs, pos, target, radius, health, hit);
    pos.x += fight.chargeStep.x; pos.y += fight.chargeStep.y;
  }
  return pos;
}

test('Wonky closes a large gap before locking a new charge lane', () => {
  const fight = new StagEncounter();
  const origin = { x: -6000, y: 8000 };
  const runner = { x: origin.x + 1000, y: origin.y };
  fight.update(STAG.introductionMs, origin, runner, 18, 1, quiet);
  fight.update(1000, origin, runner, 18, 1, quiet);
  assert.equal(fight.phase, 'stalking');
  const step = bossPursuitStep(origin, runner, STAG.standOff, STAG.speed, .7, 1000);
  assert.ok(step.x > 235, 'catch-up can close the gap with a running player even while slowed');
  const close = { x: runner.x - BOSS_ENGAGE_DISTANCE, y: runner.y };
  fight.update(16, close, runner, 18, 1, quiet);
  assert.equal(fight.phase, 'windup');
});

test('the stag locks its lane at windup and only charges after the windup ends', () => {
  const fight = ready();
  assert.equal(fight.phase, 'windup');
  assert.ok(fight.lane); assert.deepEqual(fight.lane.from, boss);
  assert.ok(fight.lane.direction.x > .99, 'aimed at the player');
  const locked = { ...fight.lane.direction };
  fight.update(STAG.windupMs - 1, boss, { x: 1600, y: 1900 }, 18, 1, quiet);
  assert.equal(fight.phase, 'windup'); assert.deepEqual(fight.lane.direction, locked, 'the player moving does not re-aim it');
  fight.update(1, boss, player, 18, 1, quiet);
  assert.equal(fight.phase, 'charging');
});

test('a charge hits a player standing in the lane once, and misses one who stepped out', () => {
  for (const [where, expected] of [[player, STAG.chargeDamage], [{ x: 1900, y: 1600 + STAG.radius + 18 + 30 }, 0]]) {
    const fight = ready(); fight.update(STAG.windupMs, boss, player, 18, 1, quiet);
    const length = fight.lane.length;
    let taken = 0, pushes = [];
    const end = runCharge(fight, boss, where, 18, (d, push) => { taken += d; pushes.push(push); });
    assert.equal(fight.phase, 'recovering');
    assert.ok(Math.abs(end.x - boss.x - length) < 1, 'ran the full telegraphed lane');
    // the stomp at the far end is out of reach of both players here
    assert.equal(taken, expected);
    if (expected) assert.ok(pushes[0].x > .99, 'thrown along the lane');
  }
});

test('the stomp lands at the end of the telegraphed charge', () => {
  const fight = ready(); fight.update(STAG.windupMs, boss, player, 18, 1, quiet);
  const landing = { x: boss.x + fight.lane.length, y: boss.y };
  const bystander = { x: landing.x + STAG.stompRadius - 10, y: landing.y + 60 };
  let taken = 0;
  runCharge(fight, boss, bystander, 18, d => taken += d);
  assert.equal(taken, STAG.stompDamage);
  assert.ok(Math.abs(fight.impacts[0].x - landing.x) < 0.001);
});

test('below half health the stag winds up faster and charges twice before resting', () => {
  const fight = ready(.4);
  assert.ok(fight.enraged);
  fight.update(STAG.enragedWindupMs, boss, player, 18, .4, quiet);
  assert.equal(fight.phase, 'charging');
  const end = runCharge(fight, boss, { x: 0, y: 0 }, 18, quiet, 16, .4);
  assert.equal(fight.phase, 'recovering');
  fight.update(STAG.recoverMs, end, player, 18, .4, quiet);
  assert.equal(fight.phase, 'windup', 'a second charge follows immediately');
  fight.update(STAG.enragedWindupMs, end, player, 18, .4, quiet);
  const end2 = runCharge(fight, end, { x: 0, y: 0 }, 18, quiet, 16, .4);
  fight.update(STAG.recoverMs, end2, player, 18, .4, quiet);
  assert.equal(fight.phase, 'stalking', 'then it rests');
  const calm = ready(1); calm.update(STAG.windupMs, boss, player, 18, 1, quiet);
  const e = runCharge(calm, boss, { x: 0, y: 0 }, 18, quiet);
  calm.update(STAG.recoverMs, e, player, 18, 1, quiet);
  assert.equal(calm.phase, 'stalking', 'one charge per cycle while healthy');
});

test('defeat clears the lane and steps and stops the encounter', () => {
  const fight = ready(); fight.update(STAG.windupMs, boss, player, 18, 1, quiet);
  fight.update(16, boss, player, 18, 1, quiet);
  fight.defeat();
  assert.equal(fight.lane, undefined); assert.deepEqual(fight.chargeStep, { x: 0, y: 0 });
  let taken = 0;
  fight.update(5000, boss, player, 18, 1, d => taken += d);
  assert.equal(taken, 0); assert.equal(fight.phase, 'charging', 'frozen where it was');
});

test('only the final charge in a burst gives Wonky a window of extra damage', () => {
  const fight = ready(); fight.update(STAG.windupMs, boss, player, 18, 1, quiet);
  const far = { x: 0, y: 0 };
  const end = runCharge(fight, boss, far, 18, quiet);
  assert.ok(fight.vulnerable);
  fight.update(STAG.recoverMs - 1, end, far, 18, 1, quiet);
  assert.equal(fight.phase, 'recovering');
  fight.update(1, end, far, 18, 1, quiet);
  assert.equal(fight.phase, 'stalking'); assert.ok(!fight.vulnerable);
  const enraged = ready(.4); enraged.update(STAG.enragedWindupMs, boss, player, 18, .4, quiet);
  const midpoint = runCharge(enraged, boss, far, 18, quiet, 16, .4);
  assert.ok(!enraged.vulnerable);
  enraged.update(STAG.recoverMs, midpoint, far, 18, .4, quiet);
  enraged.update(STAG.enragedWindupMs, midpoint, far, 18, .4, quiet);
  runCharge(enraged, midpoint, far, 18, quiet, 16, .4);
  assert.ok(enraged.vulnerable);
});

/** A charge that ends far away, leaving the stag recovering at `end`. */
function recovering(health = 1) {
  const fight = ready(health);
  fight.update(health <= STAG.enrageFraction ? STAG.enragedWindupMs : STAG.windupMs, boss, player, 18, health, quiet);
  const end = runCharge(fight, boss, { x: 0, y: 0 }, 18, quiet, 16, health);
  return { fight, end };
}

test('hugging the stag through his rest earns a telegraphed antler sweep in front of him', () => {
  const { fight, end } = recovering();
  const close = { x: end.x + 100, y: end.y };
  fight.update(STAG.recoverMs, end, close, 18, 1, quiet);
  assert.equal(fight.phase, 'stalking');
  fight.update(STAG.sweepHoldMs - STAG.recoverMs, end, close, 18, 1, quiet);
  assert.equal(fight.phase, 'sweepWindup'); assert.ok(fight.sweep.direction.x > .99);
  const blows = [];
  fight.update(STAG.sweepWindupMs, end, close, 18, 1, (d, push, knockback) => blows.push({ d, push, knockback }));
  assert.equal(blows.length, 1); assert.equal(blows[0].d, STAG.sweepDamage); assert.equal(blows[0].knockback, STAG.sweepKnockback);
  assert.ok(blows[0].push.x > .99, 'thrown away from him'); assert.equal(fight.phase, 'stalking'); assert.ok(fight.swept);
  const dodge = recovering();
  const near = { x: dodge.end.x + 100, y: dodge.end.y };
  dodge.fight.update(STAG.recoverMs, dodge.end, near, 18, 1, quiet);
  dodge.fight.update(STAG.sweepHoldMs, dodge.end, near, 18, 1, quiet);
  let taken = 0;
  dodge.fight.update(STAG.sweepWindupMs, dodge.end, { x: dodge.end.x - 100, y: dodge.end.y }, 18, 1, d => taken += d);
  assert.equal(taken, 0, 'slipping behind him dodges the sweep');
  const distant = recovering();
  distant.fight.update(STAG.recoverMs + STAG.sweepHoldMs, distant.end, { x: distant.end.x + 400, y: distant.end.y }, 18, 1, quiet);
  assert.notEqual(distant.fight.phase, 'sweepWindup', 'keeping your distance never provokes it');
});

test('an enraged follow-up charge leads a moving player', () => {
  const { fight, end } = recovering(.4);
  let target;
  for (let t = 0; fight.phase === 'recovering' && t < 5000; t += 20) {
    target = { x: end.x - 350, y: 1600 + t * .3 };   // strafing down at 300 px/s
    fight.update(20, end, target, 18, .4, quiet);
  }
  assert.equal(fight.phase, 'windup');
  const direct = Math.atan2(target.y - end.y, target.x - end.x), aimed = Math.atan2(fight.lane.direction.y, fight.lane.direction.x);
  assert.ok(Math.abs(aimed - direct) > .1, 'the lane is aimed ahead of the player');
  assert.ok(fight.lane.direction.y > Math.sin(direct), 'leading in the direction they are running');
});

test('Wonky calls the herd once at each stampede threshold', () => {
  assert.equal(STAG.name, 'Wonky');
  const fight = ready();
  fight.update(16, boss, player, 18, .6, quiet); assert.equal(fight.pendingStampedes, 0);
  fight.update(16, boss, player, 18, .5, quiet); assert.equal(fight.pendingStampedes, 1);
  fight.pendingStampedes = 0;
  fight.update(16, boss, player, 18, .4, quiet); assert.equal(fight.pendingStampedes, 0);
  fight.update(16, boss, player, 18, .1, quiet); assert.equal(fight.pendingStampedes, 1);
});

test('Wonky requires both lanes of the same herd to resolve cleanly and offers a retry', () => {
  const fight = ready();
  const results = ['pending', 'pending', 'pending', 'pending'];
  fight.trackHerdLanes(results.map((_, index) => () => results[index]));

  results[0] = 'dodged';
  assert.equal(fight.dodgedFullHerd, false, 'one completed lane does not qualify');
  results[1] = 'hit';
  results[2] = 'dodged';
  assert.equal(fight.dodgedFullHerd, false, 'one clean lane from each herd cannot be combined');
  results[3] = 'dodged';
  assert.equal(fight.dodgedFullHerd, true, 'the second herd was fully dodged');
  fight.defeat();
  assert.equal(fight.dodgedFullHerd, true);
  assert.equal(new StagEncounter().dodgedFullHerd, false, 'new encounters reset the challenge');
});

test('Wonky is not qualified by an empty lane or one still running at defeat', () => {
  const fight = ready();
  let lastLane = 'pending';
  fight.trackHerdLanes([() => 'dodged', () => 'unavailable', () => 'dodged', () => lastLane]);
  fight.defeat();
  lastLane = 'dodged';
  assert.equal(fight.dodgedFullHerd, false);
});

/** Windup length at this health, for a fresh (not feinted) charge. */
const windupFor = health => health <= STAG.rutFraction ? STAG.rutWindupMs : health <= STAG.enrageFraction ? STAG.enragedWindupMs : STAG.windupMs;

/** Finish every charge in the current burst, leaving him stalking. Returns where he ended up. */
function finishBurst(fight, from, health, target = { x: 0, y: 0 }) {
  let pos = from;
  for (let i = 0; i < 10 && fight.phase !== 'stalking'; i++) {
    if (fight.phase === 'windup') fight.update(windupFor(health), pos, target, 18, health, quiet);
    if (fight.phase === 'windup') fight.update(STAG.feintExtraMs, pos, target, 18, health, quiet);   // a feint runs longer
    if (fight.phase === 'charging') pos = runCharge(fight, pos, target, 18, quiet, 16, health);
    if (fight.phase === 'recovering') fight.update(health <= STAG.rutFraction ? STAG.rutRecoverMs : STAG.recoverMs, pos, target, 18, health, quiet);
  }
  assert.equal(fight.phase, 'stalking');
  return pos;
}

test('his attacks run in order: charge, velvet volley, charge, bellow', () => {
  const fight = ready();
  assert.deepEqual([...STAG.attackOrder], ['charge', 'volley', 'charge', 'bellow']);
  const end = finishBurst(fight, boss, 1);
  assert.equal(fight.nextAttack, 'volley');
  const far = { x: end.x - 400, y: end.y };
  fight.update(STAG.cooldownMs, end, far, 18, 1, quiet);
  assert.equal(fight.phase, 'volleyWindup'); assert.ok(fight.volleyAim.x < -.99, 'aimed at the player');
  fight.update(STAG.volleyWindupMs, end, { x: end.x, y: end.y + 400 }, 18, 1, quiet);
  assert.equal(fight.volley.directions.length, STAG.volleyShards);
  assert.ok(fight.volley.directions[Math.floor(STAG.volleyShards / 2)].x < -.99, 'the fan stays where it was aimed');
  assert.equal(fight.phase, 'stalking');
  fight.update(STAG.volleyRestMs, end, far, 18, 1, quiet);
  assert.equal(fight.phase, 'windup', 'then a charge');
  const end2 = finishBurst(fight, end, 1);
  assert.equal(fight.nextAttack, 'bellow');
  fight.update(STAG.cooldownMs, end2, { x: end2.x - 250, y: end2.y }, 18, 1, quiet);
  assert.equal(fight.phase, 'bellowWindup');
});

test('the bellow shakes a nearby player and flows straight into a charge; distance escapes it', () => {
  for (const [gap, shaken] of [[250, true], [STAG.bellowRadius + 60, false]]) {
    const fight = ready();
    let end = finishBurst(fight, boss, 1);
    fight.update(STAG.cooldownMs, end, { x: end.x - 400, y: end.y }, 18, 1, quiet);
    fight.update(STAG.volleyWindupMs, end, { x: end.x - 400, y: end.y }, 18, 1, quiet);
    fight.update(STAG.volleyRestMs, end, { x: end.x - 400, y: end.y }, 18, 1, quiet);
    end = finishBurst(fight, end, 1);
    const where = { x: end.x - gap, y: end.y };
    fight.update(STAG.cooldownMs, end, where, 18, 1, quiet);
    fight.update(STAG.bellowWindupMs - 1, end, where, 18, 1, quiet);
    assert.ok(!fight.bellowed);
    fight.update(1, end, where, 18, 1, quiet);
    assert.ok(fight.bellowed); assert.equal(fight.bellowHit, shaken);
    assert.equal(fight.phase, 'windup'); assert.ok(fight.lane.direction.x < -.99, 'charging at the shaken player');
  }
});

test('enraged, every other fresh charge is a feint: the lane swings to the player after a pause', () => {
  const fight = ready(.4);
  let end = finishBurst(fight, boss, .4);           // an honest double charge
  const far = { x: end.x - 400, y: end.y };
  fight.update(STAG.enragedCooldownMs, end, far, 18, .4, quiet);
  fight.update(STAG.volleyWindupMs, end, far, 18, .4, quiet);
  fight.update(STAG.volleyRestMs, end, far, 18, .4, quiet);
  assert.equal(fight.phase, 'windup'); assert.ok(fight.lane.direction.x < -.99);
  const moved = { x: end.x, y: end.y + 400 };
  fight.update(STAG.feintExtraMs - 1, end, moved, 18, .4, quiet);
  assert.ok(!fight.lane.feinted, 'the first aim holds for a moment');
  fight.update(1, end, moved, 18, .4, quiet);
  assert.ok(fight.lane.feinted); assert.ok(fight.lane.direction.y > .99, 'then swings to where they went');
  fight.update(STAG.enragedWindupMs - 1, end, moved, 18, .4, quiet);
  assert.equal(fight.phase, 'windup', 'a full windup still follows the swing');
  fight.update(1, end, moved, 18, .4, quiet);
  assert.equal(fight.phase, 'charging');
});

test('in the rut he charges three times on quicker windups and flings a wider fan', () => {
  const fight = ready(.2);
  assert.ok(fight.rut);
  let windups = 1, pos = boss;
  for (let i = 0; i < 10 && fight.phase !== 'stalking'; i++) {
    if (fight.phase === 'windup') {
      fight.update(STAG.rutWindupMs - 1, pos, { x: 0, y: 0 }, 18, .2, quiet); assert.equal(fight.phase, 'windup');
      fight.update(1, pos, { x: 0, y: 0 }, 18, .2, quiet);
    }
    pos = runCharge(fight, pos, { x: 0, y: 0 }, 18, quiet, 16, .2);
    fight.update(STAG.rutRecoverMs, pos, { x: 0, y: 0 }, 18, .2, quiet);
    if (fight.phase === 'windup') windups++;
  }
  assert.equal(windups, STAG.rutCharges);
  fight.update(STAG.enragedCooldownMs, pos, { x: pos.x - 400, y: pos.y }, 18, .2, quiet);
  fight.update(STAG.volleyWindupMs, pos, { x: pos.x - 400, y: pos.y }, 18, .2, quiet);
  assert.equal(fight.volley.directions.length, STAG.rutVolleyShards);
});
