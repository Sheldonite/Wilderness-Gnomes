const test = require('node:test');
const assert = require('node:assert/strict');
const { SquareNavigation } = require('../artifacts/ability-tests/game/core/SquareNavigation.js');
const { STOPS, LATHE, placeAt } = require('../artifacts/ability-tests/game/config/square.js');

const nav = new SquareNavigation();
const spawn = { x: 807, y: 772 };
const stops = Object.values(STOPS).map(stop => ({ x: stop.interactionX, y: stop.interactionY }));

test('all painted destinations have distinct storefronts and reachable interaction points', () => {
  assert.equal(stops.length, 10);
  for (const [id, stop] of Object.entries(STOPS)) {
    const [left, top, right, bottom] = stop.bounds;
    assert.equal(placeAt((left + right) / 2, (top + bottom) / 2), id);
  }
  for (const start of [spawn, ...stops]) for (const target of stops) {
    const route = nav.findPath(start, target);
    assert.deepEqual(route.at(-1), target);
    let p = start;
    for (const waypoint of route) {
      assert.deepEqual(nav.move(p, waypoint), waypoint);
      // Match MarketScene's early waypoint handoff so corners don't snag in play.
      for (let step = 0; step < 200; step++) {
        const dx = waypoint.x - p.x, dy = waypoint.y - p.y, distance = Math.hypot(dx, dy);
        if (distance < 5) break;
        const scale = Math.min(9 / distance, 1);
        p = nav.move(p, { x: p.x + dx * scale, y: p.y + dy * scale });
      }
      assert.ok(Math.hypot(waypoint.x - p.x, waypoint.y - p.y) < 5);
    }
  }
});

test('movement cannot tunnel through Vince’s lathe and can slide along its sides', () => {
  const start = { x: 840, y: 701 }, end = { x: 1240, y: 701 };
  const left = LATHE.x - LATHE.size / 2 + 8 - 18;
  assert.deepEqual(nav.move(start, end), { x: left, y: 701 });
  assert.deepEqual(nav.move({ x: left, y: 701 }, { x: left + 6, y: 691 }), { x: left, y: 691 });
  assert.equal(nav.findPath(start, end).length, 3);
  assert.deepEqual(nav.findPath(spawn, { x: 830, y: 655 }), [{ x: 830, y: 655 }]);
  assert.equal(nav.nearestSafe({ x: LATHE.x, y: LATHE.y - 10 }).y, LATHE.y + 18);
});

test('court steps, storefronts and hedges clamp clicks for both visitors and the player', () => {
  for (const radius of [13, 18]) {
    for (const click of [{ x: 0, y: 0 }, { x: 1660, y: 930 }, { x: 836, y: 100 }, { x: LATHE.x, y: 700 }]) {
      const safe = nav.nearestSafe(click, radius);
      assert.notDeepEqual(safe, click);
      assert.deepEqual(nav.nearestSafe(safe, radius), safe);
      assert.deepEqual(nav.findPath(spawn, click, radius).at(-1), safe);
    }
    const curb = nav.nearestSafe({ x: 338, y: 602 }, radius);
    const next = nav.move(curb, { x: curb.x, y: curb.y - 5 }, radius);
    assert.ok(next.x > curb.x && next.y < curb.y);
  }
});
