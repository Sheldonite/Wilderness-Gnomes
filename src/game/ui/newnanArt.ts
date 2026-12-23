import type { TownVendorId } from '../config/marketItems';
import type { BadgeId, GarmentId, MealId, OrnamentId } from '../config/newnan';

// Layered, cut-paper illustrations. Paths stay local to each SVG so the same
// sign can appear on the street, in the directory and over a shop at once.
const ink = '#412b29', cream = '#fff1bf', gold = '#ecae3f', brass = '#b8672e';
const spruce = '#205448', sage = '#83b064', coral = '#d95132';

function shape(d: string, fill: string, stroke = ink, width = 3.4): string {
  return `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;
}
const cut = (d: string, fill: string) => shape(d, fill, 'none');
const line = (d: string, color = ink, width = 2.5) => shape(d, 'none', color, width);
const oval = (x: number, y: number, rx: number, ry: number, fill: string, stroke = ink, width = 3) =>
  `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;
const dot = (x: number, y: number, r: number, fill: string) => oval(x, y, r, r, fill, 'none');
const group = (transform: string, art: string) => `<g transform="${transform}">${art}</g>`;
const glint = (x: number, y: number, size: number, fill = cream) =>
  group(`translate(${x} ${y}) scale(${size})`, cut('M0-1Q.1-.14.82 0Q.1.14 0 1Q-.1.14-.82 0Q-.1-.14 0-1', fill));
const pine = (x: number, base: number, height: number, color: string) =>
  group(`translate(${x} ${base}) scale(${height / 40})`,
    cut('M-2 0v-5h-12l9-12h-6l8-11h-4l7-12 7 12H3l8 11H5l9 12H2v5', color));
const steam = line('M29 34C17 23 37 22 29 12M47 30C35 18 55 15 47 6', '#a55b33', 5)
  + line('M28 32C18 22 37 22 28 12M46 28C36 17 55 15 46 6', cream, 3);

// A raised gold binding and contrasting thread around each scout patch.
function patch(felt: string, motif: string, binding = gold): string {
  return oval(48, 48, 44, 44, binding, ink, 4)
    + line('M10 40A39 39 0 0 1 67 14', cream, 3)
    + line('M86 56A39 39 0 0 1 29 82', brass, 3)
    + oval(48, 48, 35, 35, felt)
    + `<circle cx="48" cy="48" r="31.5" stroke="${cream}" stroke-dasharray="2.2 5.13" stroke-width="1.8" fill="none"/>`
    + motif;
}

const boot = shape('M5 8H32V29C37 37 54 32 54 51L50 59H3Q0 43 6 35Z', '#a45530')
  + cut('M8 18H15L11 35Q11 47 23 51H5Z', '#663326')
  + shape('M4 47Q18 51 55 47V56Q54 62 25 60L21 57L17 61H2Z', '#584139')
  + line('M7 53Q25 57 50 53', '#da924c')
  + shape('M3 4Q14-1 34 3V14Q17 12 3 16Z', '#7d452b')
  + line('M7 7Q15 5 29 7', '#dd9350')
  + line('M18 14Q16 27 22 32M30 49Q31 36 41 36')
  + line('M22 18L33 24M33 18L22 24M22 30L34 29M27 37L38 32', '#ffce42', 4)
  + line('M39 40Q46 39 48 43', '#f7ad60', 4)
  + dot(11, 37, 3.4, gold);

const glove = shape('M10 56L5 33V15Q9 7 14 13V7Q20 0 24 7Q28-3 34 4V9Q39 3 43 10V34L50 26Q57 23 57 32L46 51L42 57Z', '#aa542e')
  + cut('M11 44Q27 54 41 46Q40 36 47 35L53 32L43 51L37 58H13Z', '#78342a')
  + line('M14 13L15 22M24 7V22M34 9V22M43 33L39 41')
  + line('M10 16V21M19 10V19M29 6V18M39 12V20', '#e39754')
  + shape('M6 25L43 23V34L7 36Z', '#75412b')
  + [11, 20, 29, 38].map(x => oval(x, 31 - x / 15, 4.3, 4.3, '#f3b94b', ink, 1.9) + dot(x - 1, 30 - x / 15, 1.5, cream)).join('')
  + shape('M7 53H45L44 68H8Z', '#69382b')
  + line('M11 58H40', '#cb7b38')
  + shape('M23 53H37V66H23Z', 'none', gold, 3.6);

// Dress each half of a pair before laying the front piece over its mate.
const boots = (trim = '') => group('translate(7 8) rotate(-7 28 34)', boot + trim)
  + group('translate(33 24) rotate(6 28 34)', boot + trim);
const gloves = (trim = '') => group('translate(3 10) rotate(-17 30 33)', glove + trim)
  + group('translate(94 21) scale(-1 1) rotate(-12 30 33)', glove + trim);

// A brass eye and ferrule tie Vince's set together. Each turning has its
// own grain, tool marks and highlights following the profile of the wood.
function ornament(turning: string): string {
  return oval(48, 12, 8, 8, 'none', ink, 6)
    + oval(48, 12, 8, 8, 'none', gold, 2.6)
    + turning
    + shape('M38 25Q38 17 42 17H54Q58 17 58 25Q48 28 38 25Z', gold, ink, 2.6)
    + line('M43 20V23M48 20V23M42 11L45 7', cream, 2.4);
}

const art: Record<string, string> = {
  hall: shape('M7 16H89V82H7Z', gold)
    + cut('M7 82l10-10h62l10 10Z', brass)
    + line('M12 76V21H84', cream, 3)
    + shape('M17 26H79V72H17Z', '#8ec5c3')
    + dot(56, 42, 12, '#ffdd75')
    + cut('M19 57Q32 40 49 54Q65 45 77 41V70H19', sage)
    + cut('M19 68Q37 51 54 58L77 66V70H19', '#497349')
    + cut('M53 56Q70 58 52 64Q42 67 64 70H39Q30 66 50 62T53 56', cream)
    + pine(32, 70, 37, spruce) + pine(70, 68, 23, spruce)
    + [[12, 21], [84, 21], [12, 77], [84, 77]].map(([x, y]) => oval(x, y, 6, 6, '#ffda71')).join('')
    + shape('M31 18q0-9 10-6l7-7 7 7q10-3 10 6l-17 7Z', gold)
    + glint(48, 16, 6),
  club: shape('M48 4Q65 14 86 15V46Q84 75 48 92Q12 75 10 46V15Q31 14 48 4Z', gold, ink, 4)
    + line('M14 42V19Q32 17 48 9', cream)
    + shape('M48 14Q62 21 77 22V46Q75 68 48 82Q21 68 19 46V22Q34 21 48 14Z', spruce)
    + dot(60, 34, 9, '#ffdb72')
    + pine(32, 60, 29, sage) + pine(63, 61, 24, sage) + pine(48, 65, 43, cream)
    + glint(48, 71, 7, gold)
    + line('M25 28v12m46 6v5M27 56l5 7m37-7-5 7', cream, 1.8),
  tailor: group('rotate(12 40 50)',
    shape('M17 22H55V77H17Z', '#cc4e38')
    + cut('M24 25H36V75H24Z', '#f99161')
    + line('M19 31l32 6m-32 3 32 6m-32 3 32 6m-32 3 32 6', '#932f32', 3)
    + shape('M13 15Q9 15 9 20T13 25H59Q63 25 63 20T59 15ZM13 72Q9 72 9 77T13 82H59Q63 82 63 77T59 72Z', gold)
    + line('M16 19H42M16 76H42', cream))
    + shape('M48 71L35 12Q47 17 60 48L87 11Q92 31 67 54L73 70L64 74L58 60Z', '#c5ddde')
    + line('M39 21L55 48M84 21L63 47', '#fff9dd')
    + oval(46, 73, 13, 14, gold) + oval(75, 73, 13, 14, gold)
    + oval(46, 73, 6, 7, '#83362d', ink, 2) + oval(75, 73, 6, 7, '#665048', ink, 2)
    + oval(59, 53, 5, 5, gold),
  kitchen: steam
    + line('M21 48Q1 40 6 55Q9 62 24 61M75 48Q95 40 90 55Q87 62 72 61', ink, 6)
    + shape('M15 42Q10 68 24 79Q48 89 72 79Q86 68 81 42Z', '#c15c36')
    + cut('M17 52Q24 80 65 73L73 57L77 55Q79 77 63 79Q14 91 17 52', '#8d3f2c')
    + line('M23 55Q23 64 30 69', '#ffa967', 5)
    + oval(48, 44, 36, 11, '#ffc572')
    + oval(48, 45, 29, 6, '#863321', ink, 2)
    + shape('M52 49L76 9Q82 3 87 13L60 49Z', '#c88949')
    + line('M58 44L79 13', '#ffdb88'),
  vince: group('rotate(-38 48 47)',
    shape('M36 7H60V17Q62 21 54 25Q54 35 65 41Q77 52 63 62Q55 68 57 72Q66 75 66 84H30Q30 75 39 72Q41 68 33 62Q19 52 31 41Q42 35 42 25Q34 21 36 17Z', '#c47a36')
    + cut('M40 9H48V16Q41 17 48 23Q47 38 39 44Q34 48 39 57L45 61Q48 67 45 76H37Q43 70 38 65Q25 51 36 42Q46 34 44 22Q37 18 40 9', '#ffd281')
    + line('M37 16H59M41 25H55M31 43Q48 49 65 43M34 61Q48 66 62 61M37 74H59', '#73381f', 3)
    + line('M31 51Q43 55 58 52M44 40Q50 42 61 40', '#ffe4a1', 2))
    + group('translate(-9 5) rotate(33 67 65)',
      shape('M60 49H74Q69 60 74 73Q76 83 67 85Q58 83 60 73Q65 60 60 49Z', '#a64329')
      + shape('M62 50L61 20L73 26L72 50Z', '#acd1d6')
      + shape('M60 45H74V53H60Z', gold))
    + glint(16, 22, 8, gold),
  forge: shape('M8 46H88V57Q67 60 65 68Q64 75 77 79V86H20V79Q36 74 34 64Q15 63 8 46Z', '#647184')
    + cut('M32 80Q54 79 59 70L62 61H41Q43 74 32 80', '#3e485c')
    + line('M14 50H83M26 82H52', '#d3e0dc', 3)
    + group('translate(-1 5) rotate(-37 52 27)',
      shape('M46 27H57L59 68Q53 76 44 68Z', '#b86636')
      + shape('M27 18L41 12H71L77 19V36H24Z', '#94a8b4')
      + shape('M64 12H77V36H64Z', '#d7e3db')
      + line('M31 20L44 16H58', '#eff5de'))
    + glint(13, 24, 9, gold) + glint(25, 12, 6, coral),
  outfitter: oval(48, 70, 43, 15, '#5e4882')
    + shape('M17 66Q27 45 36 18Q42 5 68 13L84 22Q66 21 58 33L76 67Q52 79 17 66Z', '#8260a8')
    + cut('M36 34Q40 9 62 15Q43 16 37 49L25 55', '#b38cd0')
    + shape('M23 53Q45 63 68 52L76 67Q50 79 17 66Z', '#d16548')
    + shape('M47 66L53 57L61 63L55 73Z', gold)
    + shape('M59 57Q87 45 87 27L77 31L72 39V34Q61 37 59 57Z', sage)
    + line('M58 60L80 35', spruce)
    + glint(45, 36, 11) + glint(35, 48, 5),
  apothecary: shape('M31 11Q48 5 65 11L59 30H37Z', '#c58346')
    + shape('M35 24H61V37C92 56 80 87 48 87S4 56 35 37Z', '#a4d6bf')
    + cut('M26 50Q39 46 50 53T72 51Q83 81 48 82Q15 80 26 50', '#438360')
    + line('M28 63Q27 52 37 44', '#f7f9e1', 5)
    + shape('M30 20H66V30H30Z', '#d9e2a6')
    + line('M34 35L61 32M34 31L61 36', '#975526', 3)
    + shape('M60 51Q64 23 89 25Q87 46 60 51Z', sage)
    + line('M59 49L82 31', spruce)
    + [0, 72, 144, 216, 288].map(angle => group(`rotate(${angle} 57 57)`, oval(57, 47, 6, 8, cream, '#633820', 2))).join('')
    + oval(57, 57, 6, 6, gold),
  curios: shape('M8 56L28 34L34 48L48 7L65 30L62 48L78 33L88 55L78 73L46 88L17 75Z', '#8961af')
    + cut('M11 56L27 39L31 55L22 64ZM38 36L48 11L52 33L46 72ZM64 55L78 38L77 54L54 77Z', '#dda9ea')
    + cut('M20 68L31 56L46 79L52 34L62 31L58 63L84 55L76 71L46 85', '#553a84')
    + line('M33 49L46 81L62 48M38 36L52 33L63 30M13 55L31 56M64 55L85 55', ink)
    + glint(20, 23, 11, gold) + glint(76, 15, 7, gold) + glint(48, 35, 10),

  // Wilderness Survival Club
  spark: patch('#2a4a53',
    line('M33 60L63 68M63 60L33 68', ink, 9)
    + line('M33 60L63 68M63 60L33 68', '#e09b57', 5)
    + shape('M48 62Q24 59 35 35L40 43Q47 38 46 22Q60 32 57 44L63 38Q70 58 48 62Z', '#ff7231', ink, 2.6)
    + cut('M48 61Q37 57 44 46L47 51L52 39Q61 56 48 61', '#ffe171')
    + glint(35, 28, 4) + glint(59, 28, 5)),
  tracks: patch('#843d39', group('rotate(13 48 48)',
    [[28, 45], [40, 34], [56, 34], [68, 45]].map(([x, y]) =>
      group(`rotate(${(x - 48) * 1.5} ${x} ${y})`, oval(x, y, 5.8, 8.5, cream, ink, 2.4) + dot(x, y + 4, 3, gold))).join('')
    + shape('M48 66Q27 74 31 58Q37 44 48 44Q59 44 65 58Q69 74 48 66Z', cream, ink, 2.5)
    + cut('M34 60Q36 54 43 54Q49 58 55 54Q61 54 62 60Q64 67 48 62Q32 67 34 60', gold)
    + glint(48, 56, 7)), '#f1c773'),
  compass: patch('#21485a',
    line('M48 21V75M21 48H75M29 29L67 67M29 67L67 29', gold, 2)
    + oval(48, 48, 19, 19, '#437b80', '#fbdc87', 2.5)
    + group('rotate(29 48 48)',
      shape('M48 20L58 48L48 76L38 48Z', cream, ink, 2.5)
      + cut('M48 23L56 48H40Z', coral)
      + cut('M48 23L40 48H48Z', '#ff9565')
      + cut('M48 73L56 48H48Z', '#98c9c8'))
    + oval(48, 48, 5, 5, gold, ink, 2)),
  tent: patch('#263957',
    cut('M62 24A10 10 0 1 0 71 39Q57 38 62 24', cream)
    + glint(42, 28, 5) + glint(31, 37, 3)
    + pine(28, 60, 24, sage) + pine(69, 60, 20, sage)
    + shape('M24 61L44 34L62 40L73 60L61 65H30Z', gold, ink, 2.5)
    + cut('M44 36L61 42L71 59L61 63Z', '#cd5b35')
    + cut('M31 61L44 44L53 63Z', '#422832')
    + line('M44 35L61 64M24 61L61 65', cream, 2.5)
    + line('M34 68Q47 71 58 70', sage, 2.5), sage),
  canoe: patch('#356478',
    dot(56, 38, 12, '#ffcc69')
    + pine(32, 47, 20, spruce) + pine(39, 47, 16, spruce)
    + line('M26 48H70M31 65H61M43 70H55', '#9dd4c7', 2.4)
    + shape('M22 44Q49 56 74 44L65 58Q58 64 33 59Z', '#ef6b40', ink, 2.5)
    + line('M26 48Q48 57 70 48', '#ffd36e', 3)
    + shape('M58 28L63 31L48 55L47 61L40 70L32 66L40 55L44 53Z', '#ffd289', ink, 2.5)
    + line('M41 63L44 58', brass), '#f3b751'),
  owl: patch('#4e3860',
    glint(48, 24, 4) + glint(26, 53, 4) + glint(70, 53, 4)
    + shape('M29 28L40 34Q48 32 56 34L67 28L64 41Q72 70 48 70T32 41Z', '#c6713c', ink, 2.6)
    + oval(48, 58, 11, 11, '#ffda99', 'none')
    + line('M42 59l2 2 2-2m4 0 2 2 2-2m-8 5 2 2 2-2', brass, 1.8)
    + [39, 57].map(x => oval(x, 45, 10, 10, cream, '#603632', 2)
      + dot(x, 45, 6, ink) + dot(x - 2, 43, 2, cream)).join('')
    + shape('M43 50H53L48 57Z', gold, ink, 1.8)
    + line('M41 70H55', gold, 2.5), '#df9760'),
  summit: patch('#5a989b',
    dot(37, 37, 11, '#ffd364')
    + shape('M22 57L36 36L41 44L52 22L74 58L60 63H34Z', '#334562', '#252d41', 2.5)
    + cut('M52 25L45 56L69 56Z', '#74859b')
    + cut('M29 49L36 38L40 45L36 44L34 47L33 45ZM43 42L52 24L64 44L54 38L52 44L48 39Z', '#fff8dc')
    + cut('M23 56Q40 61 50 55Q58 51 73 57L64 67L47 72L32 67Z', spruce)
    + line('M55 53Q63 53 48 59T49 64Q58 65 41 70', cream, 3)),
  lantern: patch('#2d4546',
    glint(25, 38, 5, gold) + glint(71, 38, 5, gold)
    + glint(68, 57, 4) + glint(28, 57, 4)
    + oval(48, 30, 9, 9, 'none', gold, 3)
    + shape('M33 38H63L59 63H37Z', '#ee8c37', ink, 2.5)
    + cut('M38 41H58L56 60H40Z', '#ffda68')
    + glint(48, 50, 11, '#fffbe5')
    + shape('M30 39Q35 29 48 29T66 39ZM36 62H60L63 68H33Z', gold, ink, 2.5)
    + line('M39 34Q44 31 51 32M39 65H51', cream, 2), '#f6c74b'),

  // Clothing
  vest: shape('M32 10Q48 4 64 10L76 16Q71 37 82 44L79 83L55 88L48 81L41 88L17 83L14 44Q25 37 20 16Z', '#c95138')
    + cut('M25 18Q30 42 17 45L21 80L36 84L32 79Q23 37 38 29Z', '#a2362c')
    + cut('M70 16Q65 38 79 45L76 81L66 83Q75 54 60 28Z', '#962c25')
    + line('M29 27L72 71M26 45L61 80M22 61L40 80M67 27L24 71M70 45L35 80M74 61L56 80', '#872c26', 2.2)
    + shape('M31 58H19L21 73L28 76L37 72V58Z', '#ef764d', ink, 2.5)
    + shape('M58 35H73V48L65 53L58 48Z', '#e34b31', ink, 2.5)
    + line('M21 62H35M61 39H70', '#ffbb69')
    + shape('M32 10Q48 4 64 10Q62 28 48 40Q34 28 32 10Z', '#682d2c')
    + shape('M32 10L48 39L37 34L24 14ZM64 10L48 39L59 34L72 14Z', '#e87e4a')
    + line('M48 39V80M19 80L40 84M77 80L56 84', ink, 4)
    + [43, 57, 71].map(y => oval(48, y, 4.3, 4.3, gold, ink, 2.3) + dot(47, y - 1, 1.6, cream)).join(''),
  boots: boots(),
  gloves: gloves(),
  scarf: line('M12 67L8 75M20 70L17 79M29 73L26 82M38 77L35 85M67 75L70 87M76 72L80 83M85 68L89 79', '#35285d', 4.3)
    + shape('M55 29Q56 52 66 80L90 70Q75 43 79 25Z', '#4a4485')
    + line('M65 74L85 66', '#aba9e7', 3)
    + glint(71, 57, 9)
    + shape('M35 22Q30 47 8 69L39 81Q62 55 64 25Z', '#6256a6')
    + cut('M26 49Q47 58 61 32Q58 49 48 59Q41 53 20 57Z', '#413172')
    + line('M15 66L40 75M18 62L43 71', '#c9c6eb')
    + shape('M12 22C14 5 68 5 81 17Q91 28 80 43Q44 62 13 38Z', '#58549f')
    + oval(47, 21, 32, 9, '#352960', ink, 3)
    + line('M16 31Q52 52 80 30', '#857fd3', 4)
    + glint(28, 36, 8) + glint(52, 41, 6) + glint(71, 36, 9)
    + glint(34, 59, 8),

  // Lunch counter
  biscuit: oval(48, 68, 43, 15, '#468879')
    + oval(48, 65, 43, 14, '#a3cfb0')
    + oval(48, 65, 36, 10, '#e8e6b6', '#477365', 2.5)
    + shape('M15 46L78 43Q87 50 78 55Q85 66 61 69Q30 75 16 63Q10 58 16 54Q10 52 15 46Z', '#dc8138')
    + line('M19 58Q43 68 77 59', '#ffd67c', 4)
    + shape('M16 38Q49 25 80 39L78 55Q53 63 34 57Q30 67 23 53L16 54Z', '#88401c')
    + shape('M15 31H80L78 38Q86 47 70 46Q67 53 55 50Q46 56 36 51Q29 53 20 47Q9 48 15 39Z', '#ffbc57')
    + line('M20 42L28 44M37 46L47 47M62 44L74 41', '#fff2b0', 3)
    + shape('M15 24Q17 15 31 18Q41 9 56 15Q68 12 76 22Q86 24 80 35Q72 39 67 38Q61 45 47 41Q29 45 18 36Q7 35 15 24Z', '#e49539')
    + cut('M23 25Q42 13 65 22Q79 26 64 31L58 34L57 53Q54 61 49 56L47 36Q40 32 32 35L30 43Q24 46 24 39Q28 34 21 31Z', '#b55b0f')
    + line('M25 26Q40 19 58 24M28 32L27 40M51 39L52 51', '#ffbd1e', 4)
    + shape('M35 21L50 16L63 22L62 29L47 33L34 27Z', '#ffdc57', '#9c4a21', 2)
    + cut('M35 21L50 16L63 22L47 27Z', '#fff3a1')
    + line('M18 28L20 25M44 28L39 26M54 45V49', cream),
  cobbler: shape('M10 42H86L78 72Q48 87 18 72Z', '#ad4135')
    + cut('M13 50L83 45L79 63Q64 77 22 62Z', '#dc6550')
    + line('M22 56L25 68M36 60L37 73M51 60L51 74M66 58L64 72M78 55L75 66', '#f8a779', 4)
    + oval(48, 43, 42, 16, cream)
    + oval(48, 42, 37, 12, '#8d3925', '#b9733b', 2)
    + shape('M12 39Q11 30 20 29Q22 16 34 22Q39 14 48 22Q62 14 67 25Q80 23 79 32Q90 36 76 44Q68 41 64 48Q57 55 49 47Q40 53 35 47Q28 43 23 47Q16 46 12 39Z', '#f7b356', '#772c20', 2.7)
    + shape('M18 36Q39 50 46 29Q47 43 39 45Q21 50 18 36ZM55 38Q67 42 74 28Q83 45 55 47Z', '#fb8630', '#a23f22', 2)
    + cut('M19 29Q25 18 36 27Q25 26 25 35ZM48 37Q55 23 65 30Q57 29 52 40Z', '#ffe78c')
    + shape('M29 29Q26 12 44 9Q60 6 63 24Q68 29 62 32Q56 31 54 38Q50 44 47 37Q46 30 41 32Q25 36 29 29Z', '#ffe9bb', '#773d26', 2.7)
    + line('M34 24Q35 14 46 14M33 29H41', '#fffbe0', 3),
  stew: group('translate(-1 1) scale(1.2 .95)', steam)
    + shape('M7 46Q11 70 32 79L33 85Q48 91 63 85L64 79Q85 70 89 46Z', '#87412f')
    + cut('M17 56Q47 73 79 55Q71 78 41 78Q24 73 17 56Z', '#b15b33')
    + line('M16 59Q46 78 80 59M33 80Q48 85 63 80', '#f1aa55', 3)
    + oval(48, 45, 41, 16, '#ffd387')
    + oval(48, 46, 35, 11, '#b8371a', '#6e321f', 2)
    + shape('M23 43L27 35L41 37L44 45L35 50ZM48 50L54 39L67 43L62 53Z', '#d18153', '#752f1b', 2)
    + line('M28 41L37 44M54 48L60 45', '#ffc281', 2.8)
    + [ [43, 39], [46, 48], [24, 48], [34, 53], [69, 42], [68, 48] ].map(([x, y]) => dot(x, y, 3.1, '#ffcf42')).join('')
    + cut('M44 44Q25 35 39 28Q49 31 44 44Q43 34 61 32Q56 47 44 44', sage)
    + line('M44 45L40 34M45 43L54 37', spruce, 2),
  tea: shape('M21 28Q15 30 23 37L20 45L24 80Q26 88 50 88T76 80L80 45L77 37Q85 30 79 28Z', '#b1dad2')
    + cut('M25 47H75L71 79Q50 87 29 79Z', '#a04722')
    + cut('M25 45H75L73 62Q48 73 27 65Z', '#e07821')
    + oval(50, 46, 25, 6, '#ffac31', '#ac5224', 2)
    + oval(50, 28, 30, 8, '#d0ede4')
    + line('M24 38Q50 46 76 38', '#47807a')
    + shape('M48 49L66 8H87V15H71L55 51Z', '#f67855', ink, 2.7)
    + line('M78 10V14M65 16L69 19M59 27L64 30M54 38L59 41', cream, 3)
    + shape('M30 50L40 43L48 53L37 60ZM51 55L66 51L70 64L55 68Z', '#fcf2c3', '#8c5f39', 2)
    + line('M32 50L41 53L47 51M53 56L58 60L68 56', '#9fcbb6', 2)
    + line('M29 58L31 74M68 73L67 77', '#ffdb86', 4)
    + shape('M32 35Q4 37 7 12Q24 7 32 35Q21 7 45 5Q55 21 32 35Z', sage)
    + line('M39 13L32 37L15 18M28 31L27 21M38 22L44 19', spruce, 3),

  // Vince's Market Day woodturnings
  acorn: ornament(
    shape('M21 41Q17 73 42 82L48 89L54 82Q79 73 75 41Z', '#b5612c')
    + cut('M24 49H66Q69 70 49 80Q28 78 24 49', '#de8c38')
    + cut('M29 49H42Q36 62 43 75Q29 66 29 49', '#ffca70')
    + line('M25 53Q51 60 70 51M55 60Q69 58 72 54M41 72Q53 75 63 69M41 64Q57 70 65 62', '#9b471e', 2)
    + line('M31 55Q32 61 35 65M43 59L50 60', '#ffedaa', 3)
    + shape('M16 42Q22 21 48 21T80 42L76 48Q49 55 20 48Z', '#754029')
    + cut('M20 42Q30 21 56 26Q67 28 72 39Q36 36 20 42', '#ab5c2e')
    + line('M23 40L34 31L44 40L54 31L65 40L70 36M31 40L42 30L53 39L62 31', '#df9242', 2.6)
    + line('M19 44Q48 39 77 44', '#e9ad62', 2.8)),
  bobbin: ornament(
    shape('M33 28Q15 30 19 40Q20 45 32 46V69Q16 71 19 78Q21 86 48 87T77 78Q80 71 64 69V46Q76 45 77 40Q81 30 63 28Q62 20 48 20T33 28Z', '#87382c')
    + cut('M34 41H61V71L56 78H33Z', '#c65337')
    + cut('M37 45H45V72H37Z', '#ec8254')
    + oval(48, 73, 28, 8, '#d06240', '#532523', 2.6)
    + line('M27 74Q42 79 60 76M37 26L43 24', '#ffb577', 3)
    + shape('M31 42H65V70Q49 78 31 70Z', '#b1402d', '#522521', 2.5)
    + cut('M35 46H42V71L35 70Z', '#f18252')
    + line('M33 55Q46 54 62 45M33 66Q54 62 63 54M39 72Q58 69 63 63', '#712723', 2)
    + shape('M31 61Q52 57 64 49V57Q56 63 31 69Z', '#ffc465', '#7a3925', 2)
    + oval(48, 34, 28, 8, '#ce5d42', '#4f2621', 2.8)
    + line('M26 35Q30 31 38 31M37 38Q52 41 64 37', '#f8af7f', 2.8)),
  bell: ornament(
    shape('M33 31Q31 20 48 20T63 31Q69 36 70 50T82 68L81 73H15L14 68Q25 64 26 50T33 31Z', '#603021')
    + cut('M19 69Q27 63 29 48Q30 32 40 28L51 26Q62 31 63 50Q64 61 74 68Z', '#a5552c')
    + cut('M29 65Q33 58 34 48Q35 34 44 32H49Q42 44 45 64Z', '#e48d47')
    + line('M29 46Q41 41 57 45T67 45M27 54Q40 49 53 53T68 53M48 49Q58 52 65 49', '#71311e', 2)
    + line('M36 46Q37 40 40 37M36 50L35 55', '#ffd084', 3)
    + line('M34 30Q48 34 62 30M26 60Q48 65 70 60', '#f3b04e', 3)
    + oval(48, 73, 34, 11, '#b56738')
    + oval(48, 75, 28, 6, '#431d1a', '#efa95e', 2)
    + oval(48, 81, 9, 9, gold)
    + line('M43 81Q43 78 47 77', cream, 3)),
  top: ornament(
    shape('M36 29Q37 21 48 21T60 29Q52 36 56 42Q80 43 82 57Q80 63 72 66Q60 71 51 88Q48 93 45 88Q36 71 24 66Q16 63 14 57Q16 43 40 42Q44 36 36 29Z', '#b66531')
    + cut('M42 28H55L49 34L52 42L42 43Q45 35 42 28M20 62H65Q57 68 48 86Q37 70 20 62', '#efad56')
    + oval(48, 54, 33, 11, '#f3c679', '#893b22', 2.5)
    + oval(48, 53, 27, 8, '#eba657', '#9c5624', 2.2)
    + oval(48, 51, 21, 7, '#ffdc89', '#2d7063', 4)
    + oval(48, 46, 12, 5, '#ec9e50', '#833b24', 2.5)
    + line('M36 72Q48 76 60 72M40 77Q48 80 56 77', '#75341e', 2.3)
    + line('M21 58Q23 53 31 52M45 34L44 41M38 28H58', '#fff0bf', 3)),
  finial: ornament(
    shape('M44 18Q31 24 36 31L39 34C10 51 39 58 35 61Q28 69 42 72L44 81H52L54 72Q68 69 61 61C57 58 86 51 57 34L60 31Q65 24 52 18Z', '#b96732')
    + cut('M43 23Q34 29 46 34Q19 52 44 58Q32 67 48 72L53 71Q57 64 52 57Q66 47 49 34L52 22Z', '#f3bd79')
    + cut('M43 35Q38 46 45 54Q31 54 35 43ZM40 26L45 24L44 31L40 32Z', '#ffe8a6')
    + line('M36 32Q48 36 60 32M32 41Q48 45 64 41M31 50Q46 55 65 50M34 55Q48 60 62 55', '#914628', 2)
    + line('M35 44Q33 47 35 49M43 65L46 68', cream, 3)
    + shape('M34 57Q48 61 62 57V62Q48 66 34 62Z', gold, '#7a3925', 2.5)
    + shape('M41 72H55Q53 85 48 92Q43 85 41 72Z', gold)
    + line('M46 76L48 83', cream, 2.5)
    + glint(77, 31, 8, gold) + glint(23, 68, 6, gold))
} satisfies Record<TownVendorId | BadgeId | GarmentId | MealId | OrnamentId, string>;

/** Vince's refinements build directly on these same unframed illustrations. */
export function turnedWood(id: OrnamentId): string { return art[id]; }
export function trimmedGarment(id: GarmentId, trim: string): string {
  if (id === 'boots') return boots(trim);
  if (id === 'gloves') return gloves(trim);
  return art[id] + trim;
}
export { shape, cut, line, oval, dot, group, glint };

/** All artwork is decorative. The enclosing label supplies the accessible name. */
export function newnanArt(id: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" class="newnan-art" aria-hidden="true" viewBox="0 0 96 96" width="96" height="96" stroke-linecap="round" stroke-linejoin="round">${Object.hasOwn(art, id) ? art[id] : ''}</svg>`;
}
