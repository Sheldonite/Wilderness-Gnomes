import {
  ORNAMENTS, ORNAMENT_INTERVAL, ORNAMENT_MAX_LEVEL, ornamentAtLevel, ornamentCost, type OrnamentId
} from '../config/newnan';
import type { MarketProfile } from '../core/MarketProgress';
import { icon } from './icons';
import { ornamentArt } from './ornamentArt';

export interface LatheSelection {
  id: OrnamentId;
  preview?: number;
}

const finishes = [
  'Turned wood', 'Brass binding', 'Enamel inlay', 'Gilt edges', 'Carved scrolls',
  'Jewel setting', 'Pearlwork', 'Gold filigree', 'Silverleaf', 'Maker’s crest', 'Pristine'
];

export function finishName(level: number) {
  return finishes[Math.floor(level / ORNAMENT_INTERVAL)];
}

// Vince tells the rest of each piece's story as he buffs out the last mark.
const finalWords: Record<OrnamentId, string> = {
  acorn: '“There’s a bit of the old Cole Town oak in the clock key, too. Hold this one up to the light. See the matching rings?”',
  bobbin: '“Ida wound her last gold thread around it. Now it winds itself, all the way home from the woods.”',
  bell: '“Hear that? It’s a breath ahead of the tower. Just enough time to bring a little hand up to your ear.”',
  top: '“I gave it a spin when the clock struck noon. It was still turning when the lamplighter came by.”',
  finial: '“I took this up to the tower to see if I’d got the shape right. For a moment, Newnan had two sunrises.”'
};

export function featuredOrnament({ ornaments, ornamentLevels }: MarketProfile['newnan']): OrnamentId {
  return ornaments.reduce((best, id) => (ornamentLevels[id] ?? 0) > (ornamentLevels[best] ?? 0) ? id : best,
    ornaments[0] ?? ORNAMENTS[0].id);
}

function rack(profile: MarketProfile, selected: OrnamentId) {
  const { ornaments, ornamentLevels } = profile.newnan;
  return `<div class="lathe-rack" role="group" aria-label="Choose an ornament">
    ${ORNAMENTS.map(item => {
      const level = ornamentLevels[item.id] ?? 0;
      const label = ornaments.includes(item.id) ? `Lv. ${level}` : `${icon('gold')} ${item.price} gold`;
      const [wood, shape] = item.name.split(' ');
      return `<button data-turning="${item.id}" aria-pressed="${selected === item.id}">
        ${ornamentArt(item.id, level)}
        <b><span>${wood} </span>${shape}</b>
        <small>${label}</small>
      </button>`;
    }).join('')}
  </div>`;
}

export function finishSamples(level: number, preview: number | undefined, max: number, interval: number, name: (n: number) => string) {
  return `<div class="lathe-samples" role="group" aria-label="Preview finishes">
    ${Array.from({ length: max / interval + 1 }, (_, index) => {
      const target = interval * index;
      const label = `Preview level ${target} · ${name(target)}`;
      return `<button data-preview="${target}" aria-pressed="${preview === target}" title="${label}" aria-label="${label}"
          class="${level >= target ? 'finished' : ''}">${target}</button>`;
    }).join('')}
  </div>`;
}

function actions(profile: MarketProfile, id: OrnamentId, level: number, preview?: number) {
  const { gold, newnan } = profile;
  const owned = newnan.ornaments.includes(id);
  const item = ornamentAtLevel(id, level);
  if (preview !== undefined) {
    return `<div class="lathe-actions"><button class="square-action" data-preview="back">
      ${owned ? `Back to my ornament · Lv. ${level}` : 'Back to Vince’s shop'}
    </button></div>`;
  }
  if (level === ORNAMENT_MAX_LEVEL) {
    return `<div class="lathe-complete">✦ &nbsp; ${finalWords[id]} &nbsp; ✦</div>`;
  }
  const next = (Math.floor(level / ORNAMENT_INTERVAL) + 1) * ORNAMENT_INTERVAL;
  function offer(target: number, label: string) {
    const price = owned ? ornamentCost(level, target)! : item.price;
    return `<button class="square-action" data-trade="${owned ? 'refine' : 'turn'}" data-id="${id}"
      data-rank="${level}" data-target="${target}" data-buy-mode="${target > level + 1 ? 'finish' : 'one'}" ${gold < price ? 'disabled' : ''}>
      <span>${label} · ${icon('gold')} ${price} gold</span>
      <small>${gold < price ? `Need ${price - gold} more gold`
        : owned ? ornamentAtLevel(id, target).effect : `${ORNAMENT_MAX_LEVEL} upgrades after purchase`}</small>
    </button>`;
  }
  return `<div class="lathe-actions">
    ${owned ? offer(level + 1, 'Upgrade +1') : offer(0, `Buy ${item.name}`)}
    ${owned && next > level + 1 ? offer(next, `To level ${next}`) : ''}
  </div>`;
}

export function renderLathe(profile: MarketProfile, selection?: LatheSelection) {
  const { id, preview } = selection ?? { id: featuredOrnament(profile.newnan) };
  const { ornamentLevels, ornaments } = profile.newnan;
  const level = ornamentLevels[id] ?? 0;
  const owned = ornaments.includes(id);
  const shown = preview ?? level;
  const item = ornamentAtLevel(id, shown);
  const status = preview !== undefined ? `Preview · Lv. ${shown}`
    : owned ? `Level ${level} / ${ORNAMENT_MAX_LEVEL}` : 'For sale';
  const next = (Math.floor(level / ORNAMENT_INTERVAL) + 1) * ORNAMENT_INTERVAL;
  const note = preview !== undefined ? 'Preview only'
    : next <= ORNAMENT_MAX_LEVEL ? `${finishName(next)} at Lv. ${next}` : 'All finishes earned';
  return `<div class="lathe">
    ${rack(profile, id)}
    <article class="lathe-bench ${preview !== undefined ? 'previewing' : ''}" data-shop-item="${id}" tabindex="-1">
      <figure class="lathe-case">
        <div class="lathe-piece">${ornamentArt(id, shown)}</div>
        <figcaption>${finishName(shown)}</figcaption>
      </figure>
      <div class="lathe-sheet">
        <div aria-live="polite" aria-atomic="true">
          <div class="lathe-name"><h3>${item.name}</h3><strong>${status}</strong></div>
          <p>${item.description}</p>
          <div class="lathe-effect"><span>${preview !== undefined ? 'At this level' : 'Permanent'}</span>
            <b>${item.effect}</b></div>
        </div>
        <div class="lathe-guide"><b>Preview finishes</b><span>${note}</span></div>
        ${finishSamples(owned ? level : -1, preview, ORNAMENT_MAX_LEVEL, ORNAMENT_INTERVAL, finishName)}
        ${actions(profile, id, level, preview)}
      </div>
    </article>
  </div>`;
}
