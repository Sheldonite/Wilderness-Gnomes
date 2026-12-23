import { ORNAMENT_INTERVAL, ORNAMENT_MAX_LEVEL, type OrnamentId } from '../config/newnan';
import { cut, dot, glint, group, line, oval, shape, turnedWood } from './newnanArt';

const ink = '#4d261a', gold = '#ffc34c', ivory = '#fff5bf', aqua = '#66ffdd';
const pair = (left: string) => left + group('translate(96 0) scale(-1 1)', left);
const at = (x: number, y: number, scale: number, art: string) =>
  group(`translate(${x} ${y}) scale(${scale})`, art);

function binding(d: string, width = 3, color = gold, light = ivory): string {
  return line(d, ink, width + 2)
    + line(d, color, width)
    + group(`translate(0 ${-width * .2})`, line(d, light, width * .3));
}

const carving = (d: string) => group('translate(0 1.5)', line(d, '#ffce76', 2.4)) + line(d, '#692914', 2.4);
const pearls = (...centers: [number, number][]) => centers.map(([x, y]) =>
  oval(x, y, 2.55, 2.55, '#a4cbc1', ink, 1.2) + dot(x - .4, y - .6, 1.95, '#fffee0')).join('');

/** Facets stay legible when the trail pack shows a piece at 32 pixels. */
function jewel(x: number, y: number, size: number, dark: string, light: string): string {
  return at(x, y, size,
    shape('M0-11L9-4V4L0 11L-9 4V-4Z', gold, ink, 1.8)
    + shape('M0-8L6.5-3V3L0 8L-6.5 3V-3Z', dark, ink, 1.2)
    + cut('M0-7L-6-2L-3 2L2 1L4-3ZM-5 3L0 7L5 3L1 4Z', light)
    + line('M-3-2L0-4', '#fff', 2.3));
}

const leaf = shape('M0 0Q1-14 18-16Q15 2 0 0Z', '#effff3', ink, 1.8)
  + cut('M2-1Q15-9 16-14Q14-2 2-1', '#71cabb')
  + line('M0 0L12-11', '#416969', 1.35);

// Vince stamps a four-pointed star between the two shoulders of every cap.
const crest = shape('M26 18Q38 15 48 20Q58 15 70 18Q66 29 48 27Q30 29 26 18Z', gold, ink, 2)
  + pair(cut('M29 19Q38 19 45 24Q33 24 29 19', '#168478'))
  + jewel(48, 22, .91, '#065652', aqua)
  + glint(48, 22, 5, '#fff');

// The order is the same in every row of Vince's finish book. Keep each
// decoration separate so a later pass never discards the earlier carving.
type Finishes = readonly [string, string, string, string, string, string, string, string, string, string];
const finishes: Record<OrnamentId, Finishes> = {
  acorn: [
    binding('M18 43Q48 37 78 43', 3.6),
    binding('M21 47Q48 52 75 47', 4, '#0b7862', aqua),
    shape('M33 76Q48 84 63 76Q52 85 48 90Q44 85 33 76Z', gold, ink, 1.8)
      + line('M40 80L48 85', ivory, 2),
    pair(carving('M46 70Q31 71 29 62Q28 56 34 57Q38 59 34 62')),
    shape('M48 73C23 57 42 47 48 56C54 47 73 57 48 73Z', gold, ink, 1.9)
      + cut('M48 70C31 58 44 51 48 60C52 51 65 58 48 70', '#9b222b')
      + cut('M41 59Q45 53 48 61L55 58L48 66Z', '#ff6551')
      + dot(44, 59, 1.8, '#fff1bc'),
    pearls([24, 47], [36, 49], [48, 50], [60, 49], [72, 47]),
    pair(binding('M24 40L35 30L45 39M33 39L41 31', 1.7)),
    pair(group('translate(24 35) rotate(-87)', leaf + group('rotate(-40) scale(.74)', leaf))),
    crest,
    glint(22, 40, 7) + glint(53, 59, 5, '#fff') + glint(65, 30, 5)
  ],
  bobbin: [
    binding('M20 37Q32 47 68 40L76 36M21 77Q48 87 75 77'),
    binding('M33 65Q48 61 63 53', 6, '#393982', '#a6caff'),
    binding('M33 60Q52 56 63 48M33 70Q50 66 63 58', 2),
    pair(carving('M45 34Q33 29 28 34Q25 37 34 36M45 77Q33 73 28 76')),
    jewel(48, 60, 1.01, '#254189', '#57dcff'),
    pearls([27, 40], [37, 42], [48, 42], [59, 42], [69, 40], [37, 81], [48, 82], [59, 81]),
    line('M73 55C92 65 74 73 63 74Q53 75 48 70', ink, 4)
      + line('M73 55C92 65 74 73 63 74Q53 75 48 70', gold, 2)
      + group('rotate(20 75 55)', shape('M72 43Q75 34 78 43L75 76Z', ivory, ink, 1.8)
        + line('M75 43V48', '#884725', 1.8)),
    pair(group('translate(24 35) rotate(-109) scale(.85)', leaf + group('rotate(-35) scale(.73)', leaf))),
    crest,
    glint(29, 38, 6) + glint(52, 57, 6, '#fff') + glint(65, 78, 5)
  ],
  bell: [
    binding('M25 59Q48 65 71 59', 4),
    binding('M28 45Q48 51 68 45', 6, '#174878', '#55d7ea'),
    binding('M16 73C16 61 80 61 80 73M34 29Q48 35 62 29', 2.8),
    pair(carving('M45 39Q38 33 33 38M41 56Q34 57 30 52')),
    shape('M48 32L53 42L63 48L53 53L48 64L43 53L33 48L43 42Z', gold, ink, 1.9)
      + jewel(48, 48, .91, '#16557b', aqua),
    pearls([26, 60], [36, 62], [48, 63], [60, 62], [70, 60]),
    pair(binding('M30 42C13 33 11 56 18 55Q23 55 21 49M29 44Q19 43 22 58', 1.9)),
    oval(48, 81, 7, 7, '#24726e', gold, 1.8)
      + oval(47, 80, 5, 5, '#6de5d2', 'none')
      + line('M44 80Q44 77 48 77', '#fffeea', 2.6)
      + dot(51, 84, 1.2, '#fffeea')
      + pair(group('translate(34 35) rotate(-102) scale(.83)', leaf)),
    crest,
    glint(27, 45, 6) + glint(52, 45, 5, '#fff') + glint(61, 66, 5)
  ],
  top: [
    binding('M16 57Q48 73 80 57', 3.5),
    binding('M23 52Q48 64 73 52', 4, '#0b7868', aqua),
    binding('M37 73Q48 77 59 73M36 29H60', 2.5)
      + shape('M41 80Q48 83 55 80L48 92Z', gold, ink, 1.8)
      + line('M45 83L48 87', ivory, 1.8),
    pair(carving('M37 46Q29 46 29 50T37 49M30 66L36 70L40 68')),
    jewel(48, 45, .94, '#8e2828', '#ff7351'),
    pearls([22, 54], [31, 56], [40, 58], [48, 59], [56, 58], [65, 56], [74, 54]),
    pair(binding('M40 38C29 25 18 37 25 41Q29 43 30 38M41 41L33 38', 1.9)),
    pair(group('translate(22 53) rotate(-80) scale(.95)', leaf + group('rotate(-32) scale(.75)', leaf))),
    crest,
    glint(27, 54, 7) + glint(51, 41, 5, '#fff') + glint(69, 60, 5)
  ],
  finial: [
    binding('M31 51Q48 58 65 51', 3.5),
    binding('M32 40Q48 47 64 40', 5, '#126658', aqua),
    binding('M36 31Q48 35 60 31M37 68Q48 72 59 68', 2.7)
      + line('M45 75L48 86L50 77', '#fffadb', 2.8),
    pair(carving('M33 46Q38 47 42 49M38 56Q42 53 47 57M40 64Q44 63 47 66')),
    jewel(48, 46, .94, '#a32c55', '#ffadab'),
    pearls([35, 41], [41, 43], [55, 43], [61, 41], [37, 60], [48, 62], [59, 60]),
    pair(binding('M35 62C11 61 14 36 28 45Q33 50 25 51M31 59Q20 57 20 51', 2)),
    pair(group('translate(35 39) rotate(-90)', leaf + group('rotate(-33) scale(.75)', leaf)))
      + [0, 90, 180, 270].map(angle => group(`rotate(${angle} 48 46)`,
        shape('M44 41Q36 32 48 33Q60 32 52 41L48 39Z', '#fff8e7', '#783822', 1.3))).join(''),
    crest,
    glint(32, 40, 6) + glint(52, 43, 5, '#fff') + glint(54, 68, 5)
  ]
};

// The same piece can be worn, previewed and shown in the case at once.
// SVG paint servers and masks must be unique across the whole document.
let masterCopies = 0;
const rays = Array.from({ length: 12 }, (_, i) => group(`rotate(${i * 30} 48 48)`,
  cut('M45 24L48 1L51 24L48 30Z', ivory) + cut('M51 28L59 9L55 30Z', gold))).join('');

function pristine(piece: string): string {
  const ref = `vince-${++masterCopies}`;
  return `<defs>
    <radialGradient id="${ref}-aura">
      <stop stop-color="#fffdd5"/>
      <stop offset=".48" stop-color="#ffef83"/>
      <stop offset=".68" stop-color="#ffbd3e" stop-opacity=".85"/>
      <stop offset="1" stop-color="#f58c29" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="${ref}-shine">
      <stop stop-color="#fff9be" stop-opacity="0"/>
      <stop offset=".42" stop-color="#fff9ce" stop-opacity=".47"/>
      <stop offset=".5" stop-color="#fff" stop-opacity=".94"/>
      <stop offset=".68" stop-color="#fff9ce" stop-opacity=".22"/>
      <stop offset="1" stop-color="#fff" stop-opacity="0"/>
    </linearGradient>
    <g id="${ref}-piece">${piece}</g>
    <mask id="${ref}-mask" mask-type="alpha" maskUnits="userSpaceOnUse" x="0" y="0" width="96" height="96">
      <use href="#${ref}-piece"/>
    </mask>
  </defs>
  <circle cx="48" cy="48" r="48" fill="url(#${ref}-aura)"/>
  <g class="ornament-rays" opacity=".65">${rays}</g>
  <circle cx="48" cy="48" r="37" fill="none" stroke="#ffeb86" stroke-width=".7"/>
  <g class="ornament-sparks">${glint(15, 22, 10) + glint(85, 61, 7) + glint(27, 84, 6)}</g>
  <g class="ornament-sparks">${glint(76, 14, 6) + glint(8, 60, 6) + glint(73, 79, 9)}</g>
  <use href="#${ref}-piece"/>
  <g mask="url(#${ref}-mask)">
    <g class="ornament-shine">
      <g transform="rotate(29 48 48)">
        <rect x="21" y="-25" width="25" height="148" fill="url(#${ref}-shine)"/>
        <rect x="44" y="-25" width="1.8" height="148" fill="#ffffeb" opacity=".5"/>
      </g>
    </g>
  </g>`;
}

/** Each full interval adds a visible layer to the hand-turned original. */
export function ornamentArt(id: OrnamentId, level: number): string {
  const rank = Number.isFinite(level) ? Math.min(ORNAMENT_MAX_LEVEL, Math.max(0, level)) : 0;
  const stage = Math.floor(rank / ORNAMENT_INTERVAL);
  const piece = turnedWood(id) + finishes[id].slice(0, stage).join('');
  const art = rank === ORNAMENT_MAX_LEVEL ? pristine(piece) : piece;
  return `<svg xmlns="http://www.w3.org/2000/svg" class="newnan-art ornament-art" data-stage="${stage}" aria-hidden="true" viewBox="0 0 96 96" width="96" height="96" stroke-linecap="round" stroke-linejoin="round">${art}</svg>`;
}
