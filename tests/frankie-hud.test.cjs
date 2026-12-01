const test = require('node:test'), assert = require('node:assert/strict');
const { GameManager } = require('../artifacts/ability-tests/game/core/GameManager.js');
const { UIManager } = require('../artifacts/ability-tests/game/ui/UIManager.js');

/** The HUD panel is now generic: it names whichever companion is bound to the wanderer. */
function mount(game) {
  const name = {}, rank = {}, detail = {}, pips = { innerHTML: '' }, badge = { title: '' };
  const elements = { '.companion-name': name, '.companion-rank': rank, '.companion-detail': detail, '.companion-pips': pips, '.companion-badge': badge };
  const ui = Object.create(UIManager.prototype);
  ui.gameManager = game;
  ui.root = { querySelector: selector => elements[selector] };
  ui.buildFingerprint = '';
  const snapshot = game.getHudSnapshot();
  ui.lastSnapshot = JSON.stringify(snapshot);
  return { ui, snapshot, name, rank, detail, pips, badge };
}

test('the companion badge shows the current rank out of ten and the next growth level', () => {
  const game = new GameManager('spell', undefined, 'sheldon');
  const { ui, snapshot, name, rank, detail, pips, badge } = mount(game);
  ui.update(snapshot);
  assert.equal(name.textContent, 'Frankie');
  assert.equal((pips.innerHTML.match(/<i/g) || []).length, 10);
  assert.equal((pips.innerHTML.match(/class="on"/g) || []).length, 1);
  assert.equal(rank.textContent, 'Rank 1/10');
  assert.match(detail.textContent, /Grows at level 2/);
  assert.match(detail.textContent, /1 of 5 buzzard · 28 damage per stoop/);

  game.level = 6; game.syncCompanionToLevel();
  ui.update(snapshot);
  assert.equal(rank.textContent, 'Rank 6/10');
  assert.match(detail.textContent, /Grows at level 7 · 4 of 5 buzzards · 28 damage per stoop/);
  assert.equal((pips.innerHTML.match(/class="on"/g) || []).length, 6);
  assert.match(badge.title, /Frankie · Rank 6\/10/);

  game.level = 10; game.syncCompanionToLevel();
  ui.update(snapshot);
  assert.equal(rank.textContent, 'Rank 10/10');
  assert.equal((pips.innerHTML.match(/class="on"/g) || []).length, 10);
  assert.match(detail.textContent, /Fully grown/);
  assert.doesNotMatch(detail.textContent, /Grows at level/);
});

test('Frankie feather damage still shows, and other wanderers show their own companion', () => {
  const game = new GameManager('spell', undefined, 'sheldon');
  const { ui, snapshot, detail } = mount(game);
  for (const bonus of [2, 8, 40]) {
    game.playerStats.frankieFeatherBonus = bonus;
    ui.update(snapshot);
    assert.match(detail.textContent, new RegExp(`\\+${bonus * 2} feather damage$`));
  }
  game.level = 10; game.syncCompanionToLevel();
  game.playerStats.frankieFeatherBonus = 60;
  ui.update(snapshot);
  assert.match(detail.textContent, /\+120 feather damage$/);

  const ron = new GameManager('spell', undefined, 'ron');
  const second = mount(ron);
  second.ui.update(second.snapshot);
  assert.equal(second.name.textContent, 'Tobias');
  assert.match(second.detail.textContent, /78 damage per dart/);
});
