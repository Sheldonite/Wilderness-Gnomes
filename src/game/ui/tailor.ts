import {
  GARMENTS, GARMENT_INTERVAL, GARMENT_MAX_LEVEL, garmentAtLevel,
  garmentCost, garmentLevel, type GarmentId
} from '../config/newnan';
import type { MarketProfile } from '../core/MarketProgress';
import { icon } from './icons';
import { finishSamples } from './lathe';
import { garmentArt, garmentFinish } from './garmentArt';

export interface Fitting {
  id: GarmentId;
  view: 'front' | 'side' | 'back';
  preview?: number;
}

const stitching: Record<GarmentId, string> = {
  vest: '“I tucked a scrap of the clock sling into the lining, just over your heart.”',
  boots: '“Go on, race the noon train. I’ve put a little spring in both heels.”',
  gloves: '“Those tiny gold stars? One for each turn of the winding key.”',
  scarf: '“I sewed the stars in the order you’ll see them on your way home.”'
};

function rack(profile: MarketProfile, selected: GarmentId) {
  const town = profile.newnan;
  return `<div class="lathe-rack" role="group" aria-label="Choose a garment to try on">
    ${GARMENTS.map(item => {
      const level = garmentLevel(town, item.id);
      const worn = town.equippedGarment === item.id;
      const status = town.garments[item.id] ? `${worn ? 'Worn · ' : ''}Lv. ${level}` : `${icon('gold')} ${item.price} gold`;
      return `<button data-garment="${item.id}" aria-pressed="${selected === item.id}" aria-label="${item.name}">
        ${garmentArt(item.id, level)}
        <b><span>${item.name.slice(0, item.name.lastIndexOf(' ') + 1)}</span>${item.name.split(' ').at(-1)}</b>
        <small>${status}</small>
      </button>`;
    }).join('')}
  </div>`;
}

function tailorActions(profile: MarketProfile, selection: Fitting, level: number, next: number) {
  const { id, preview } = selection;
  const owned = !!profile.newnan.garments[id];
  if (preview !== undefined) {
    return `<div class="lathe-actions"><button class="square-action" data-preview="back">
      ${owned ? `Back to my garment · Lv. ${level}` : 'Back to Ida’s shop'}
    </button></div>`;
  }
  if (level === GARMENT_MAX_LEVEL) return `<div class="lathe-complete">✦ &nbsp; ${stitching[id]} &nbsp; ✦</div>`;
  function offer(target: number, label: string) {
    const item = garmentAtLevel(id, target);
    const price = owned ? garmentCost(level, target)! : item.price;
    const short = price - profile.gold;
    return `<button class="square-action" data-trade="${owned ? 'improve' : 'sew'}" data-id="${id}"
      data-rank="${level}" data-target="${target}" data-buy-mode="${target > level + 1 ? 'finish' : 'one'}" ${short > 0 ? 'disabled' : ''}>
      <span>${label} · ${icon('gold')} ${price} gold</span>
      <small>${short > 0 ? `Need ${short} more gold` : owned ? item.effect : `${GARMENT_MAX_LEVEL} upgrades after purchase`}</small>
    </button>`;
  }
  return `<div class="lathe-actions">
    ${owned ? offer(level + 1, 'Upgrade +1') : offer(0, 'Buy & wear')}
    ${owned && next > level + 1 ? offer(next, `To level ${next}`) : ''}
  </div>`;
}

export function renderTailor(profile: MarketProfile, selection: Fitting) {
  const { id, preview, view } = selection;
  const level = garmentLevel(profile.newnan, id);
  const owned = !!profile.newnan.garments[id];
  const worn = profile.newnan.equippedGarment === id;
  const item = garmentAtLevel(id, preview ?? level);
  const next = (Math.floor(level / GARMENT_INTERVAL) + 1) * GARMENT_INTERVAL;
  const status = preview !== undefined ? `Preview · Lv. ${preview}` : owned
    ? `${worn ? 'Wearing' : 'Owned'} · Lv. ${level} / ${GARMENT_MAX_LEVEL}` : 'For sale';
  const note = preview !== undefined ? 'Preview only'
    : next <= GARMENT_MAX_LEVEL ? `${garmentFinish(next)} at Lv. ${next}` : 'All finishes earned';
  return `<div class="lathe tailor">
    ${rack(profile, id)}
    <article class="lathe-bench ${preview !== undefined ? 'previewing' : ''}" data-shop-item="${id}" tabindex="-1">
      <figure class="fitting-mirror">
        <img data-fitting="${item.level}" alt="${item.name} on your character, ${view} view">
        <figcaption role="group" aria-label="Mirror view">
          ${(['front', 'side', 'back'] as const).map(direction =>
            `<button data-view="${direction}" aria-pressed="${direction === view}">${direction}</button>`).join('')}
        </figcaption>
      </figure>
      <div class="lathe-sheet">
        <div aria-live="polite" aria-atomic="true">
          <div class="thread-sample">
            ${garmentArt(id, item.level)}
            <div><strong>${status}</strong><h3>${item.name}</h3>
              <p>${item.description}</p></div>
          </div>
          <div class="lathe-effect">
            <span>${garmentFinish(item.level)}</span>
            <b>${item.effect}</b>
            ${owned && preview === undefined
              ? `<button class="square-action secondary" data-trade="${worn ? 'remove' : 'wear'}" data-id="${id}" data-buy-mode="wear">${worn ? 'Take off' : 'Wear'}</button>`
              : '<em>When worn</em>'}
          </div>
        </div>
        <div class="lathe-guide"><b>Preview finishes</b><span>${note}</span></div>
        ${finishSamples(owned ? level : -1, preview, GARMENT_MAX_LEVEL, GARMENT_INTERVAL, garmentFinish)}
        ${tailorActions(profile, selection, level, next)}
      </div>
    </article>
  </div>`;
}
