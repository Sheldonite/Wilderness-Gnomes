import { GARMENT_INTERVAL, GARMENT_MAX_LEVEL, type GarmentId } from '../config/newnan';
import { cut, dot, glint, group, line, oval, shape, trimmedGarment } from './newnanArt';

const finishes = [
  'Hand-sewn', 'Gold piping', 'Teal ribbon', 'Ivory stitching', 'Embroidery',
  'Gem setting', 'Pearlwork', 'Gilt braid', 'Silver wings', 'Star crest', 'Pristine'
] as const;

function stageFor(level: number) {
  const rank = Number.isFinite(level) ? Math.max(0, Math.min(GARMENT_MAX_LEVEL, level)) : 0;
  return Math.floor(rank / GARMENT_INTERVAL);
}

export function garmentFinish(level: number): string {
  return finishes[stageFor(level)];
}

const ink = '#4b2327', gold = '#ffca57', ivory = '#fff2c4', teal = '#137c78', mint = '#49f5da';
const pair = (left: string, axis = 48) => left + group(`translate(${2 * axis} 0) scale(-1 1)`, left);

function piping(path: string, size = 3) {
  return line(path, ink, size + 2) + line(path, gold, size)
    + group('translate(0 -.65)', line(path, ivory, size / 3));
}

function stitches(path: string) {
  return `<path d="${path}" stroke="${ivory}" stroke-width="1.55" stroke-dasharray="2.5 3.2" fill="none"/>`;
}

function pearls(...points: [number, number][]) {
  return points.map(([x, y]) => oval(x, y, 2.35, 2.35, '#9ebdc1', ink, 1.2)
    + dot(x - .4, y - .6, 1.8, '#fffdee')).join('');
}

function gem(x: number, y: number, scale = 1) {
  return group(`translate(${x} ${y}) scale(${scale})`,
    shape('M0-10L9-4L7 4L0 10L-7 4L-9-4Z', gold, ink, 2)
    + shape('M0-7L6-3L5 3L0 7L-5 3L-6-3Z', '#116475', ink, 1.25)
    + cut('M0-6L-5-3L-3 2L1 4L4 1L3-3ZM1 6L5 1L5 3Z', mint)
    + cut('M3-3L6-3L5 1L4 1Z', '#38a6ce')
    + line('M-3-2L0-4', 'white', 2.5));
}

function star(x: number, y: number, scale = 1) {
  return group(`translate(${x} ${y}) scale(${scale})`,
    shape('M0-12L3-6L8-8L6-3L12 0L6 3L8 8L3 6L0 12L-3 6L-8 8L-6 3L-12 0L-6-3L-8-8L-3-6Z', gold, ink, 1.9)
    + oval(0, 0, 6.5, 6.5, '#10575b', ink, 1.1)
    + dot(-1, -1, 5, teal) + glint(0, 0, 7.6, '#fffde8'));
}

// Each silver wing has three feathers and a dark stitched spine. Local origin at the tip of the pin.
const wing = shape('M0 0Q-4-12-22-15Q-21-10-16-7L-20-7Q-18-3-12-1L-15 0Q-9 5 0 3Z', '#fffdf0', ink, 2)
  + cut('M-18-12Q-10-10-3-1L-8-3L-13-6L-8-2L-4 1L-11 0L-7 3L-1 2Q-5-8-18-12Z', '#77ccc6')
  + line('M-2 1Q-10-6-16-10M-8-3L-14-4M-4 1L-10 1', '#427e89', 1.6);

// A new row of detail is sewn on at each milestone. The two smaller garments
// use single-piece coordinates, before the display pair is rotated and layered.
type Trims = readonly [string, string, string, string, string, string, string, string, string, string];
const trims: Record<GarmentId, Trims> = {
  vest: [
    piping('M19 80L40 84M77 80L56 84M25 15L38 34L48 39L58 34L71 15'),
    pair(shape('M31 12L44 35L38 32L26 15Z', teal, ink, 1.4) + line('M29 16L37 29', mint, 1.5)),
    pair(stitches('M21 19Q27 36 17 45L18 55')) + stitches('M22 66L23 72L28 73L34 70V65M61 43V47L65 50L70 47V42'),
    shape('M28 70Q16 62 23 59Q26 58 28 62Q34 56 35 62Q36 65 28 70Z', '#ce2e39', gold, 2.1)
      + line('M58 68Q59 54 69 58Q76 60 71 65Q67 69 65 64M57 74Q68 69 74 72', gold, 2.4),
    gem(48, 42, 1.07),
    pearls([27, 15], [32, 22], [69, 15], [64, 22], [48, 57], [48, 71], [64, 40], [70, 40]),
    pair(piping('M18 78Q22 82 27 78T36 80L40 84M19 82Q24 78 28 82T37 81L40 80', 2.2))
      + piping('M44 52V68M52 52V68', 1.7),
    pair(group('translate(40 41) scale(.93)', wing)),
    star(48, 21, 1.04),
    glint(42, 38, 8, 'white') + glint(20, 78, 6) + glint(58, 53, 5) + glint(68, 15, 6)
  ],
  boots: [
    piping('M5 49Q25 54 53 49M5 14Q20 11 33 12', 2.7),
    shape('M4 6Q17 2 33 5V11Q18 9 4 13Z', teal, ink, 1.6) + line('M6 7Q16 5 30 6', mint, 1.5),
    stitches('M8 18L8 28Q8 34 5 43M32 46Q34 36 43 38L50 41M8 56L17 57'),
    line('M12 29Q11 16 16 19Q19 21 15 24M19 44Q20 35 27 39Q30 42 25 44M34 44L40 40L46 44', gold, 2.3),
    gem(12, 36, .84),
    pearls([21, 17], [21, 25], [22, 31], [33, 17], [34, 24], [34, 30], [48, 43]),
    piping('M6 51Q12 48 18 53T30 54T41 53T52 51M6 53Q12 57 18 53T30 54T41 53T52 51', 1.9),
    group('translate(7 34) rotate(37) scale(.82)', wing),
    star(18, 9, .84),
    glint(15, 5, 5, 'white') + glint(41, 51, 7) + glint(10, 34, 5, 'white')
  ],
  gloves: [
    piping('M8 54L44 54M10 66L43 66M7 36L42 34', 2.5),
    shape('M9 56H43L42 64H10Z', teal, ink, 1.3) + line('M10 57H41', mint, 1.7),
    stitches('M9 16V23M19 10V21M29 6V19M39 12V20M45 40L52 29'),
    line('M14 48Q11 43 15 40T22 43Q22 46 19 45M37 47Q42 41 36 39T29 43Q29 46 32 44M21 50H31', gold, 2.3),
    gem(26, 60, .86),
    pearls([11, 30], [20, 29.5], [29, 29], [38, 28.5]),
    piping('M10 57Q18 58 16 63L11 62L15 58M42 57Q34 58 36 63L41 62L37 58', 1.8)
      + piping('M7 23L41 21', 2.1),
    pair(group('translate(21 49) rotate(-4) scale(.67)', wing), 26),
    star(26, 44, .87),
    glint(8, 27, 5) + glint(35, 43, 6, 'white') + glint(23, 56, 5)
  ],
  scarf: [
    piping('M12 69L38 79M68 78L88 70M14 36Q44 59 80 41'),
    shape('M17 28Q45 43 79 28L79 36Q44 52 16 35Z', teal, ink, 1.6)
      + line('M17 31Q44 46 78 31', mint, 1.5)
      + line('M16 65L39 73M67 71L84 65', teal, 5),
    stitches('M17 20C24 7 73 9 78 19M21 59L42 67M65 65L82 60')
      + line('M11 71L9 75M19 74L17 79M28 77L26 81M37 80L35 84M68 79L70 84M76 76L78 81M84 73L86 78', ivory, 2),
    line('M22 57Q26 53 30 55T38 56Q43 50 48 56Q50 60 46 60', gold, 2.65)
      + oval(71, 57, 6, 6, '#6553a8', gold, 2.4) + glint(71, 57, 5, ivory),
    gem(48, 42, 1.14),
    pearls([18, 28], [25, 31], [32, 33], [39, 35], [57, 35], [64, 33], [71, 31], [78, 28]),
    piping('M14 65L18 70L24 67L28 73L34 71L39 76M14 68L19 65L23 71L29 68L33 74L40 72M66 71L72 72L75 68L80 69L84 64M66 74L70 69L76 71L79 66L85 67', 2),
    pair(group('translate(39 43) scale(1 .82)', wing)),
    star(32, 57, .92),
    glint(43, 36, 7, 'white') + glint(21, 67, 6) + glint(79, 29, 6) + glint(74, 71, 5)
  ]
};

// A lace rosette behind the finished piece. Give each copy in the shop,
// mirror and inventory its own paint servers to avoid SVG fragment collisions.
const lace = Array.from({ length: 16 }, (_, i) => group(`rotate(${22.5 * i} 48 48)`,
  cut('M48 1L53 18L48 25L43 18Z', '#ffe391')
  + line('M48 2Q38 5 40 18M48 2Q58 5 56 18', ivory, 1.1))).join('');
let copies = 0;

function pristine(piece: string): string {
  const ref = `ida-${++copies}`;
  return `<defs>
    <radialGradient id="${ref}-light">
      <stop stop-color="#fffbca"/>
      <stop offset=".58" stop-color="#fff6ae"/>
      <stop offset=".8" stop-color="#ffbe41" stop-opacity=".87"/>
      <stop offset="1" stop-color="#f09216" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="${ref}-silk">
      <stop stop-color="#fffba2" stop-opacity="0"/>
      <stop offset=".35" stop-color="#fffede" stop-opacity=".66"/>
      <stop offset=".45" stop-color="white"/>
      <stop offset=".66" stop-color="#fff9de" stop-opacity=".22"/>
      <stop offset="1" stop-color="#fff7b3" stop-opacity="0"/>
    </linearGradient>
    <g id="${ref}-clothes">${piece}</g>
    <mask id="${ref}-mask" mask-type="alpha" maskUnits="userSpaceOnUse" x="0" y="0" width="96" height="96">
      <use href="#${ref}-clothes"/>
    </mask>
  </defs>
  <circle cx="48" cy="48" r="48" fill="url(#${ref}-light)"/>
  <g class="garment-rays" opacity=".72">${lace}</g>
  <use href="#${ref}-clothes"/>
  <g class="garment-sparks">${glint(12, 13, 9) + glint(88, 56, 8) + glint(46, 85, 7)}</g>
  <g class="garment-sparks">${glint(78, 10, 9) + glint(8, 68, 8) + glint(85, 78, 6)}</g>
  <g mask="url(#${ref}-mask)">
    <g class="garment-shine">
      <g transform="rotate(26 48 48)">
        <rect x="23" y="-24" width="28" height="144" fill="url(#${ref}-silk)"/>
        <rect x="42" y="-24" width="2.2" height="144" fill="white" opacity=".48"/>
      </g>
    </g>
  </g>`;
}

export function garmentArt(id: GarmentId, level: number): string {
  const stage = stageFor(level);
  const piece = trimmedGarment(id, trims[id].slice(0, stage).join(''));
  const art = stage === finishes.length - 1 ? pristine(piece) : piece;
  return `<svg xmlns="http://www.w3.org/2000/svg" class="newnan-art garment-art" data-stage="${stage}" aria-hidden="true" viewBox="0 0 96 96" width="96" height="96" stroke-linecap="round" stroke-linejoin="round">${art}</svg>`;
}
