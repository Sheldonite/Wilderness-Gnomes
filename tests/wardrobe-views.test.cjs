const test = require('node:test');
const assert = require('node:assert/strict');
const { emptyMarketProfile } = require('../artifacts/ability-tests/game/core/MarketProgress.js');
const { GARMENTS, garmentAtLevel } = require('../artifacts/ability-tests/game/config/newnan.js');
const { renderTailor } = require('../artifacts/ability-tests/game/ui/tailor.js');
const { garmentArt, garmentFinish } = require('../artifacts/ability-tests/game/ui/garmentArt.js');
const { wizardFit } = require('../artifacts/ability-tests/game/wardrobe/wizardFit.js');
const { haileyFit } = require('../artifacts/ability-tests/game/wardrobe/haileyFit.js');
const { ronFit } = require('../artifacts/ability-tests/game/wardrobe/ronFit.js');
const { sheldonFit } = require('../artifacts/ability-tests/game/wardrobe/sheldonFit.js');

test('the fitting mirror previews all 44 finishes without changing clothing or offering a purchase', () => {
  const profile = emptyMarketProfile();
  profile.newnan.garments = { boots: 2 };
  profile.newnan.equippedGarment = 'boots';
  const prior = JSON.stringify(profile);
  const looks = new Set();
  for (const { id } of GARMENTS) {
    for (let level = 0; level <= 100; level += 10) {
      const markup = renderTailor(profile, { id, preview: level, view: 'side' });
      assert.ok(markup.includes(`data-fitting="${level}"`));
      assert.ok(markup.includes(garmentAtLevel(id, level).effect));
      assert.ok(markup.includes(garmentFinish(level)));
      assert.doesNotMatch(markup, /data-trade=/);
      const art = garmentArt(id, level);
      if (level === 100) {
        assert.match(art, /garment-shine/);
        assert.match(art, /garment-rays/);
      } else {
        assert.equal(art, garmentArt(id, level + 9));
        assert.doesNotMatch(art, /garment-shine/);
      }
      looks.add(art);
    }
  }
  assert.equal(looks.size, 44);
  assert.equal(JSON.stringify(profile), prior);
});

test('the tailor keeps equip controls available at the cap and quotes only distinct offers', () => {
  const profile = emptyMarketProfile();
  const sel = { id: 'gloves', view: 'front' };
  assert.match(renderTailor(profile, sel), /data-trade="sew"[^>]+disabled/);
  profile.gold = 50;
  profile.newnan.garments.gloves = 1;
  profile.newnan.garmentLevels.gloves = 90;
  const offers = renderTailor(profile, sel);
  assert.match(offers, /data-rank="90" data-target="91"/);
  assert.match(offers, /data-rank="90" data-target="100"/);
  profile.newnan.garmentLevels.gloves = 99;
  assert.equal(renderTailor(profile, sel).match(/data-target="100"/g).length, 1);
  profile.newnan.garmentLevels.gloves = 100;
  assert.doesNotMatch(renderTailor(profile, sel), /data-trade="improve"/);
  assert.match(renderTailor(profile, sel), /data-trade="wear"/);
  profile.newnan.equippedGarment = 'gloves';
  assert.match(renderTailor(profile, sel), /data-trade="remove"/);
});

test('all four outfits have valid placements on every idle and movement frame', () => {
  for (const [fit, count, width, height] of [
    [wizardFit, 64, 192, 192], [haileyFit, 12, 145, 257], [i => haileyFit(i, true), 8, 145, 257],
    [sheldonFit, 96, 192, 256], [ronFit, 96, 192, 256]
  ]) {
    const feet = new Set();
    for (let frame = 0; frame < count; frame++) {
      const pose = fit(frame);
      assert.ok(pose.gloves.length > 0);
      assert.equal(pose.boots.length, 2);
      feet.add(JSON.stringify(pose.boots));
      for (const box of [pose.vest, pose.scarf, ...pose.gloves, ...pose.boots]) {
        const [x, y, w, h] = box;
        assert.ok(box.every(Number.isFinite));
        assert.ok(x > 0 && x < width && y > 0 && y < height);
        assert.ok(w > 0 && h > 0);
      }
      assert.ok(pose.scarf[1] < pose.vest[1]);
      assert.ok(pose.boots.every(boot => boot[1] > pose.vest[1]));
    }
    if (count > 8) assert.ok(feet.size > 3, 'feet must follow the stride');
  }
});
