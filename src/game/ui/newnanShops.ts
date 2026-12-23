import {
  BADGES, GARMENTS, GARMENT_INTERVAL, GARMENT_MAX_LEVEL, MEALS,
  ORNAMENTS, ORNAMENT_INTERVAL, ORNAMENT_MAX_LEVEL, ornamentAtLevel, wornGarment
} from '../config/newnan';
import { garmentArt, garmentFinish } from './garmentArt';
import { renderTailor, type Fitting } from './tailor';
import { PLACES, type PlaceId } from '../config/square';
import { achievements, isStoryComplete, storySteps } from '../core/Achievements';
import { claimableBadges, type MarketProfile, type MarketProgress, type NewnanResult } from '../core/MarketProgress';
import { renderAchievementHall } from './achievementHall';
import { icon } from './icons';
import { featuredOrnament, finishName, renderLathe, type LatheSelection } from './lathe';
import { newnanArt } from './newnanArt';
import { ornamentArt } from './ornamentArt';
import vince from '../../assets/storybook/vince-lathe.png';

const story = {
  run:      { shop: 'hall', title: 'Bring a story home', task: 'Finish a run in the woods.', line: 'Nell hangs your first painting. There’s a winding key in the grass at your feet.' },
  badge:    { shop: 'club', title: 'Find the key', task: 'Claim your first club badge.', line: 'Kit recognizes the bend in the river. The scouts bring back the key, minus its wooden grip.' },
  garment:  { shop: 'tailor', title: 'Stitch a sling', task: 'Buy a garment from Ida.', line: 'Ida saves the offcuts to stitch a sling. Even the smallest gnome can carry the heavy key now.' },
  meal:     { shop: 'kitchen', title: 'Feed the crew', task: 'Pack a meal at Bea’s kitchen.', line: 'Bea packs a second basket for the long climb up the clock tower.' },
  ornament: { shop: 'vince', title: 'Turn the handle', task: 'Buy any ornament from Vince.', line: 'Vince turns a grip from a scrap of Cole Town oak. The last curl of wood falls into your palm.' }
} as const;

function notebook(profile: MarketProfile): string {
  if (isStoryComplete(profile)) return 'You slip the handle onto the key. One turn, two, then a third with everyone pulling. Twelve deep notes roll over the rooftops. From the trees comes a tiny answer, a dozen voices counting back.';
  if (profile.newnan.badges.length) return 'The scouts lay the broken key on Vince’s bench. “I can turn a grip,” he says. “Who’s coming up those stairs with me?” A dozen hands go up. Bea starts counting biscuits.';
  if (profile.settledRuns.length) return 'Look closely at Nell’s painting. That flash of brass in the grass is the winding key! Take your trail marks to Kit. The scouts at the club can read the bends of that river like a map.';
  return 'The old winding key vanished on a woodland expedition. Nell thinks she can paint the spot where it fell, if you’ll bring her a story. The whole square has offered to help.';
}

function renderStory(profile: MarketProfile) {
  const steps = storySteps(profile);
  const complete = isStoryComplete(profile);
  return `<div class="clock-tale">
    <p>${notebook(profile)}</p>
    ${complete ? `<button class="square-action" data-destination="hall">See “High Noon” in Achievement Hall ${icon('arrow')}</button>`
      : '<small>Help in any order. Earn gold from level 3 in the woods.</small>'}
    <ol>${steps.map(step => {
      const entry = story[step.id];
      const destination = step.id === 'run' && !step.done ? 'woods' : entry.shop;
      return `<li><button data-destination="${destination}" class="${step.done ? 'done' : ''}">
        ${newnanArt(entry.shop)}
        <span><b>${entry.title}</b>${step.done ? entry.line : entry.task}</span>
        <strong>${step.done ? '✓' : icon('arrow')}</strong>
      </button></li>`;
    }).join('')}</ol>
  </div>`;
}

export function directoryNote(id: PlaceId, profile: MarketProfile): string {
  if (id === 'forge') return 'Arms & upgrades';
  if (id === 'outfitter') return 'Glows & buddies';
  if (id === 'curios') return 'Rocks & charms';
  if (id === 'vince') return 'Woodturning';
  if (id === 'hall') {
    const paintings = achievements(profile);
    return `${paintings.filter(p => p.earned).length} / ${paintings.length} paintings`;
  }
  if (id === 'club') {
    const count = claimableBadges(profile.newnan).length;
    return count ? `${count} to claim` : 'Battle pass';
  }
  if (id === 'kitchen' && profile.newnan.meal) return 'Meal packed';
  if (id === 'clock') {
    const steps = storySteps(profile);
    return `${steps.filter(s => s.done).length} / ${steps.length}`;
  }
  return PLACES[id].tagline;
}

// The space around the map can show a page from Nell's notebook and the active loadout.
export function marginNotes(profile: MarketProfile) {
  const { newnan } = profile;
  const next = storySteps(profile).find(step => !step.done);
  const garment = wornGarment(newnan);
  const meal = MEALS.find(m => m.id === newnan.meal);
  const entry = next && story[next.id];
  const favorite = featuredOrnament(newnan);
  const storyText = !next ? 'Twelve clear notes. Every little hat accounted for. I’ve saved the best spot on the wall for this one.'
    : next.id === 'run' ? 'The courthouse clock has fallen silent. How will the little ones know when to come home?'
    : next.id === 'badge' ? 'I painted the river from your story. Look there in the grass. Is that the winding key?'
    : 'We have the key. Now to get it up those tower stairs. We’ll need every pair of hands on the square.';
  return `<aside class="margin-story">
    <div>${newnanArt(next ? 'bell' : 'hall')}<h2>Nell’s notebook</h2>
    <p>“${storyText}”</p>
    <button data-shortcut="${next?.id === 'run' || !entry ? 'clock' : entry.shop}">${next?.id === 'run' ? 'Read the story' : entry?.task ?? 'Read the ending'} ${icon('arrow')}</button></div>
  </aside>
  <aside class="margin-pack"><div>
    <h2>Trail pack</h2>
    <button data-shortcut="tailor">${garmentArt(garment?.id ?? 'vest', garment?.level ?? 0)}<span><b>${garment?.name ?? 'Wardrobe'}</b>
      ${garment ? `Lv. ${garment.level} · ${garment.effect}` : 'No gear equipped'}</span></button>
    <button data-shortcut="kitchen">${newnanArt(meal?.id ?? 'biscuit')}<span><b>${meal?.name ?? 'Lunchbox'}</b>
      ${meal ? meal.effect + ' next run' : 'No meal packed'}</span></button>
    <button data-shortcut="vince">${ornamentArt(favorite, newnan.ornamentLevels[favorite] ?? 0)}<span><b>Ornaments</b>
      ${newnan.ornaments.length} / ${ORNAMENTS.length} owned</span></button>
  </div></aside>`;
}

function wallet(profile: MarketProfile, rule: string, inlineReceipt = false) {
  return `<div class="shop-summary">
    ${inlineReceipt ? '<span class="lathe-receipt" role="status"></span>' : ''}
    <span>${rule}</span><b>${icon('gold')} ${profile.gold} gold</b></div>`;
}

function offer(action: string, id: string, label: string, price: number, gold: number, rank = 0) {
  return `<button class="square-action" data-trade="${action}" data-id="${id}" data-rank="${rank}" ${gold < price ? 'disabled' : ''}>
    ${label} · ${icon('gold')} ${price} gold</button>`;
}

function renderKitchen(profile: MarketProfile) {
  const { meal } = profile.newnan;
  return wallet(profile, meal ? 'Lunch packed. Come back after your next run.' : 'Pack one meal. Its effect lasts for your next run only.') +
    `<div class="kitchen-menu">${MEALS.map(item => `<article class="square-ware ${meal === item.id ? 'worn' : ''}" data-shop-item="${item.id}" tabindex="-1">
      <div class="ware-heading">${newnanArt(item.id)}<div><h3>${item.name}</h3><p>${item.description}</p></div></div>
      <b>${item.effect}</b>
      ${meal ? `<strong>${meal === item.id ? '✓ Packed for next run' : item.price + ' gold · Lunchbox full'}</strong>`
        : offer('pack', item.id, 'Pack', item.price, profile.gold)}
      </article>`).join('')}</div>`;
}

function renderClub(profile: MarketProfile) {
  const { clubXp, badges } = profile.newnan;
  const next = BADGES.find(badge => badge.xp > clubXp);
  const previous = BADGES.filter(badge => badge.xp <= clubXp).at(-1)?.xp ?? 0;
  const percent = next ? 100 * (clubXp - previous) / (next.xp - previous) : 100;
  return `<div class="club-pass">
    <div class="pass-title"><strong>Free battle pass</strong><span>${badges.length} / ${BADGES.length} badges claimed</span></div>
    <div class="pass-xp"><b>${clubXp} club XP</b><span>${next ? `${next.xp - clubXp} XP to ${next.name}` : 'All badges unlocked'}</span></div>
    <div class="pass-meter"><i style="width:${percent}%"></i></div>
    <p>+1 XP per level gained · +1 per 10 foes in a run · +5 per boss</p>
    <p>Each patch grants gold and a permanent boost. Your progress never expires.</p>
    <ol>${BADGES.map(badge => {
      const claimed = badges.includes(badge.id);
      const locked = badge.xp > clubXp;
      return `<li data-shop-item="${badge.id}" tabindex="-1" class="${claimed ? 'claimed' : locked ? 'locked' : 'ready'}">
        ${newnanArt(badge.id)}
        <div><small>${badge.xp} XP</small><h3>${badge.name}</h3><p>${badge.description}</p></div>
        <strong>${badge.effect} · ${badge.gold} gold</strong>
        ${locked || claimed ? `<b>${claimed ? '✓ Claimed' : (badge.xp - clubXp) + ' XP left'}</b>`
          : `<button class="square-action" data-trade="claim" data-id="${badge.id}">Claim badge</button>`}
      </li>`;
    }).join('')}</ol>
  </div>`;
}

/** Returning undefined keeps the original catalog and its bulk purchase controls intact. */
export function newnanShop(id: PlaceId, profile: MarketProfile, selected?: string, lathe?: LatheSelection, fitting?: Fitting) {
  switch (id) {
    case 'clock': return renderStory(profile);
    case 'hall': return renderAchievementHall(profile, selected);
    case 'club': return renderClub(profile);
    case 'tailor': return wallet(profile, 'Wear one piece at a time. Buying or upgrading puts it on.', true)
      + renderTailor(profile, fitting ?? { id: profile.newnan.equippedGarment ?? 'vest', view: 'front' });
    case 'kitchen': return renderKitchen(profile);
    case 'vince': return wallet(profile, `All five bonuses stack for every character. New finish every ${ORNAMENT_INTERVAL} levels.`, true)
      + renderLathe(profile, lathe);
  }
}

export function shopHeading(id: PlaceId, profile: MarketProfile) {
  const shop = PLACES[id];
  const finished = isStoryComplete(profile);
  const keeper = id === 'clock' ? 'Nell’s notebook' : shop.keeper;
  const emblem = id === 'vince' ? `<img src="${vince}" alt="Vince turning oak on his lathe">`
    : id === 'clock' ? newnanArt('bell') : newnanArt(id);
  const greetings: Partial<Record<PlaceId, string>> = {
    clock: 'The whole square heard it. I think the woods did, too.',
    tailor: 'I stitched that sling twice over. It’ll outlast the key.',
    vince: 'I saved the first curl of oak for Nell. She’s tucked it behind the frame of First Turn.',
    kitchen: 'Twelve strokes. Twelve biscuits. The scouts ate them all before the last note faded.',
    club: 'Every scout came back to camp before the twelfth chime. Even the one who stopped for blackberries.',
    hall: 'That last note shook the gold leaf right off my brush. Come see where it landed.'
  };
  const greeting = finished ? greetings[id] ?? shop.greeting : shop.greeting;
  return `<header class="square-heading">
    ${emblem}<div><p class="market-eyebrow">${shop.address} · ${keeper}</p>
    <h2 id="shop-title">${shop.name}</h2>
    <p id="shop-greeting" class="shop-greeting">“${greeting}”</p></div>
  </header>`;
}

export function trade(progress: MarketProgress, button: HTMLButtonElement) {
  const { id, trade, rank } = button.dataset;
  let result: NewnanResult | undefined;
  let text = '';
  let milestone = false;
  let pristine = false;
  const garment = GARMENTS.find(g => g.id === id);
  const meal = MEALS.find(m => m.id === id);
  const ornament = ORNAMENTS.find(o => o.id === id);
  const badge = BADGES.find(b => b.id === id);
  if (garment) {
    result = trade === 'improve' ? progress.upgradeGarment(garment.id, Number(rank), Number(button.dataset.target))
      : trade === 'sew' ? progress.buyGarment(garment.id, Number(rank))
      : progress.equipGarment(trade === 'wear' ? garment.id : null);
    const worn = wornGarment(progress.profile.newnan);
    if (worn && result.status === 'success') {
      milestone = trade === 'improve' && worn.level % GARMENT_INTERVAL === 0;
      pristine = milestone && worn.level === GARMENT_MAX_LEVEL;
      const detail = milestone ? `${garmentFinish(worn.level)} unlocked!` : worn.effect;
      text = `Wearing ${worn.name} · Lv. ${worn.level} · ${detail}`;
    } else text = `${garment.name} returned to your wardrobe.`;
  } else if (meal) {
    result = progress.packMeal(meal.id);
    text = `${meal.name} packed · ${meal.effect} for your next run.`;
  } else if (ornament && trade === 'refine') {
    result = progress.upgradeOrnament(ornament.id, Number(rank), Number(button.dataset.target));
    if (result.status === 'success') {
      const level = progress.profile.newnan.ornamentLevels[ornament.id]!;
      milestone = level % ORNAMENT_INTERVAL === 0;
      pristine = level === ORNAMENT_MAX_LEVEL;
      const detail = milestone ? `${finishName(level)} finish unlocked!` : ornamentAtLevel(ornament.id, level).effect;
      text = `${ornament.name} · Level ${level} · ${detail}`;
    }
  } else if (ornament && trade === 'turn') {
    result = progress.buyOrnament(ornament.id);
    text = `${ornament.name} · ${ornament.effect} permanently.`;
  } else if (badge) {
    result = progress.claimBadge(badge.id);
    text = `${badge.name} · ${badge.gold} gold and ${badge.effect} permanently.`;
  }
  const success = result?.status === 'success';
  if (!success) text = result?.status === 'insufficient-gold' ? 'You need more gold.' : 'Your pack changed. Check the latest selection.';
  else if (!result?.saved) text += ' This session only.';
  return { text, success, milestone, pristine };
}
