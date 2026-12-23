import { achievements, type Achievement } from '../core/Achievements';
import type { MarketProfile } from '../core/MarketProfile';
import './achievementHall.css';

// Nell's miniatures share a 160 × 100 canvas and the same warm afternoon light.
const paint = (fill: string, d: string) => `<path fill="${fill}" d="${d}"/>`;
const line = (stroke: string, width: number, d: string) =>
  `<path stroke="${stroke}" stroke-width="${width}" fill="none" d="${d}"/>`;
const dot = (fill: string, x: number, y: number, r: number) =>
  `<circle fill="${fill}" cx="${x}" cy="${y}" r="${r}"/>`;
const glints = (color: string, ...points: [number, number, number][]) => points.map(([x, y, r]) =>
  `<path fill="${color}" transform="translate(${x} ${y}) scale(${r})" d="M0-1Q0 0 .8 0Q0 0 0 1Q0 0-.8 0Q0 0 0-1"/>`
).join('');
const pine = (color: string, x: number, y: number, scale: number) =>
  `<path fill="${color}" transform="translate(${x} ${y}) scale(${scale})" d="M-2 0v-10l-16 3 10-14-7 2 9-14-6 2 9-14-5 2L0-63 8-43l-5-2 10 14-7-2 10 16-8-4 11 15-17-4V0Z"/>`;

const scenes: Record<Achievement['id'], { alt: string; sky: string; horizon: string; image: string }> = {
  home: {
    alt: 'By a bend in the river, a brass winding key glints in the grass beside a red-capped gnome.',
    sky: '#6d9e9a', horizon: '#ffe399',
    image: dot('#fff3b7', 99, 36, 19)
      + paint('#fffbe297', 'M0 21h20q8-10 13-1 15-1 16 4H0M77 37q9-5 13-2 8-6 14 0l32 2')
      + paint('#7c9660', 'M0 46Q31 26 78 54T160 37V100H0')
      + pine('#5d834f', 42, 59, .54) + pine('#66824c', 118, 59, .82)
      + paint('#d7af55', 'M0 55Q75 65 160 45V100H0')
      + paint('#679e9b', 'M103 51Q157 46 119 59T159 59L160 67Q78 75 112 59Q143 51 103 54')
      + line('#ffe9b2', 1, 'M113 55l9-1M110 64l6-2')
      + paint('#ffdea1', 'M100 54Q136 56 89 67T110 100H35Q13 84 67 72T100 54')
      + paint('#456441', 'M0 40Q23 72 65 73L0 97M160 49Q132 60 96 70L160 91')
      + pine('#224d3d', 8, 82, 1.53) + pine('#36634b', 33, 70, .95) + pine('#274a3b', 146, 79, 1.24)
      + paint('#1e4135', 'M0 73Q33 78 46 100H0M160 66Q122 79 111 100H160')
      + paint('#9a5b43', 'M66 77l22-1-17 24H49')
      + paint('#3b282a', 'M67 71h14l2 8h-6l-2-4-2 4h-7')
      + paint('#264252', 'M71 51h10l5 21q-13 6-24-1')
      + paint('#f9dfaa', 'M62 46q-3 10 5 14l3-6q9 6 16-5')
      + paint('#bd3c31', 'M56 51Q63 45 67 20Q88 31 91 50Q74 45 56 51')
      + paint('#ff9051', 'M67 20Q86 32 91 50L81 47Q79 34 67 20')
      + line('#7b412a', 2, 'M86 79l6-30 3-4') + dot('#ffde7a', 95, 43, 3)
      + line('#b86d25', 3, 'M128 90l13-7m-4 3l2 3m2-5l2 3')
      + line('#ffe187', 1.6, 'M127 89l14-7m-4 3l2 3m2-5l2 3')
      + dot('#ffc852', 124, 91, 5) + dot('#1e4135', 124, 91, 2.5)
      + glints('#fff389', [18, 83, 4], [28, 87, 3], [126, 87, 5], [141, 79, 4])
  },
  camp: {
    alt: 'A fire glows outside a golden tent beneath the stars.',
    sky: '#192244', horizon: '#5893a2',
    image: dot('#fff4b7', 113, 21, 11) + dot('#28395a', 118, 17, 11)
      + glints('#ffffce', [23, 14, 4], [44, 6, 2], [40, 26, 2], [73, 15, 5], [88, 29, 2], [134, 16, 3], [95, 8, 2])
      + paint('#284565', 'M0 55L38 36L71 55L89 42L125 53L160 26V100H0')
      + pine('#183a44', 32, 72, .82) + pine('#183a44', 122, 72, .62)
      + pine('#102b35', 149, 81, 1.18) + pine('#102b35', 6, 74, 1.25)
      + paint('#192b32', 'M0 66Q84 77 160 63V100H0')
      + paint('#b96337', 'M14 77L44 37L82 41L102 73L71 81')
      + paint('#ffca66', 'M14 77L44 37L71 81') + paint('#71383d', 'M30 78L44 45L58 80')
      + line('#f9d48c', 1, 'M7 82L44 36L81 40L111 72M44 36L70 81')
      + paint('#db693d48', 'M36 93Q102 68 154 85Q89 102 36 93')
      + line('#883a29', 5, 'M99 84l22-4m-20 0 19 5')
      + paint('#fd723e', 'M104 82Q92 73 103 61L105 68Q112 58 109 48Q131 84 104 82')
      + paint('#ffe78d', 'M105 81Q103 78 111 63Q119 82 105 81')
      + glints('#ffd681', [101, 50, 3], [113, 40, 4], [121, 55, 2], [100, 62, 3])
  },
  stitch: {
    alt: 'A brass needle trails golden thread across folds of berry-red cloth.',
    sky: '#472c4a', horizon: '#a9464f',
    image: paint('#772b49', 'M0 0Q58 65 160 17V100H0')
      + paint('#d25964', 'M0 56Q67 37 160 68V100H0')
      + paint('#ab344d', 'M0 83Q68 50 160 79V100H0')
      + line('#f99686', 2, 'M0 63Q51 42 160 72')
      + paint('#44213f', 'M32 77L101 61L122 80L55 93')
      + `<g transform="rotate(15 60 50)">
          <rect x="39" y="21" width="42" height="59" rx="5" fill="#813d30"/>
          <rect x="40" y="28" width="40" height="43" rx="5" fill="#d69132"/>
          <ellipse cx="60" cy="75" rx="26" ry="9" fill="#8d482b"/>
          <ellipse cx="60" cy="72" rx="26" ry="8" fill="#d88146"/>
          <ellipse cx="60" cy="24" rx="26" ry="10" fill="#9a502e"/>
          <ellipse cx="60" cy="20" rx="26" ry="9" fill="#f2ad64"/>
          <ellipse cx="60" cy="20" rx="9" ry="4" fill="#753d2c"/>
          ${line('#ffe487', 2, 'M40 35q18 7 40 0M40 40l40 7M40 57l40-17M40 47l40 8M40 61l40-10M40 65q23 10 40 0')}
        </g>`
      + paint('#f3e8cd', 'M60 92L115 19Q127 9 122 22Z')
      + line('#84646b', 2.5, 'M118 21l-4 6')
      + line('#ffdb6d', 2, 'M61 59C132 89 155 47 117 23Q101 2 105-5')
      + glints('#fff8c9', [100, 45, 8], [28, 44, 4], [132, 20, 5])
  },
  meal: {
    alt: 'Steam rises from a flowered blue teacup beside a peach and a biscuit.',
    sky: '#96b7a2', horizon: '#ffe198',
    image: dot('#ffefbb', 41, 34, 21)
      + paint('#649168', 'M0 28q13-8 23 6 14-6 21 11 19-4 23 10H0M98 53Q126 15 139 33Q160 21 160 15V53')
      + line('#784e3b', 7, 'M0 51H160M17 0V52M132 0V52')
      + paint('#f6d7b8', 'M0 55H160V100H0')
      + line('#c5414466', 8, 'M0 66H160M0 87H160M19 55L8 100M43 55L36 100M68 55L66 100M92 55L95 100M117 55L125 100M141 55L152 100')
      + `<ellipse cx="92" cy="71" rx="51" ry="11" fill="#fdf0c8"/>`
      + line('#386477', 5, 'M114 45Q142 34 132 53Q129 60 114 61')
      + paint('#365670', 'M60 35Q61 77 93 74Q117 74 121 35')
      + paint('#479697', 'M72 36Q78 73 102 72Q119 66 121 35')
      + `<ellipse cx="90" cy="35" rx="30" ry="6" fill="#934435" stroke="#ffeabd" stroke-width="3"/>`
      + line('#fff9db', 2, 'M80 26Q85 21 77 15T80 0M95 28Q102 22 94 17T94 6')
      + glints('#ffdb71', [96, 57, 10], [111, 50, 5], [79, 54, 4])
      + dot('#e76139', 43, 59, 17) + dot('#f99747', 51, 59, 14)
      + paint('#356a44', 'M44 44Q40 27 23 30Q25 40 44 44')
      + `<ellipse cx="57" cy="79" rx="25" ry="11" fill="#a25031"/>
         <ellipse cx="57" cy="73" rx="25" ry="11" fill="#f6ba58" stroke="#ffdf99" stroke-width="3"/>`
      + line('#c67736', 2, 'M41 72l11-4M54 76l15-7M65 77l6-3')
      + dot('#994536', 92, 89, 2) + dot('#994536', 85, 85, 1)
  },
  lathe: {
    alt: 'A turned wooden acorn hangs among curled shavings at Vince’s stall.',
    sky: '#2a3631', horizon: '#8d5133',
    image: paint('#462531', 'M0 0H160L153 19H0M0 74L160 68V100H0')
      + line('#b89c5b', 2, 'M46 0V40M116 0V38M80 0V32')
      + dot('#824b2f', 46, 43, 10) + dot('#be6c36', 116, 40, 8)
      + line('#d6954d', 2, 'M35 46q15 4 20-3M111 43h10')
      + line('#ffcc6f', 4, 'M80 29C64 18 90 8 85 23L80 29')
      + paint('#b66130', 'M51 46Q48 74 80 90Q112 72 109 46')
      + paint('#f8ac50', 'M64 46Q59 78 80 90Q100 69 94 46')
      + line('#904420', 1.6, 'M56 52Q57 71 78 85M76 58Q75 79 80 85M69 59Q68 75 77 82M102 51Q99 74 85 82')
      + paint('#713d28', 'M48 51Q40 27 80 25Q119 23 112 51Q80 67 48 51')
      + paint('#b67637', 'M49 44Q48 29 80 25Q107 24 111 43Q87 28 49 44')
      + line('#fdb657', 2.5, 'M49 48Q77 60 111 48M50 42Q74 53 109 42')
      + line('#edb567', 3, 'M0 84C59 42 52 93 32 79S14 99 61 92M160 59C116 50 108 98 131 84S102 69 101 100')
      + glints('#fff2a3', [34, 26, 6], [128, 53, 5], [101, 31, 5], [70, 64, 4])
  },
  chime: {
    alt: 'The clock above Newnan’s red brick courthouse strikes twelve and a flock of birds rises.',
    sky: '#3a91b1', horizon: '#ffe8a3',
    image: dot('#fff6b0', 78, 48, 39)
      + paint('#fff4ce', 'M0 51q4-13 20-10 8-17 22 2l13 8M91 38q19-12 34-5 5-14 13-4 21-3 22 7')
      + paint('#68894b', 'M0 60Q14 38 30 56Q54 55 62 79L108 69Q122 45 133 53Q148 38 160 57V100H0')
      + paint('#b95a35', 'M19 80H141V100H19M55 51H105V82H55')
      + paint('#546668', 'M12 83L34 65H126L148 83')
      + paint('#398c85', 'M51 51Q51 24 80 18Q109 24 109 51')
      + paint('#bcd0a5', 'M58 44Q61 22 80 18Q65 29 66 44')
      + line('#263f4a', 1.5, 'M63 50Q64 28 80 18Q95 26 97 50M79 18V3')
      + paint('#ffcb4c', 'M79 3H92L89 5L92 7H79')
      + paint('#304856', 'M72 19Q71 8 80 8Q89 8 88 19')
      + paint('#dd8b51', 'M75 18V12H85V18M59 50H100V78H59')
      + line('#ffe3ad', 3, 'M53 51H107M35 83L80 65L125 83H35M45 85V100M59 85V100M71 85V100M89 85V100M101 85V100M115 85V100')
      + paint('#723833', 'M75 100V93a5 5 0 0 1 10 0V100M25 100V91H33V100M127 100V91H135V100')
      + dot('#ffe3ad', 80, 76, 3)
      + dot('#733a29', 80, 49, 15) + dot('#fdd667', 80, 49, 13) + dot('#fff4ce', 80, 49, 11)
      + line('#533521', 1.8, 'M80 49V40M80 57V58M71 49H72M88 49H89') + dot('#583e2c', 80, 49, 2)
      + line('#fff278', 2, 'M51 32Q41 45 49 60M46 26Q33 40 41 62M109 32Q119 45 111 60M114 26Q127 40 119 62')
      + line('#164353', 2, 'M16 13q6 0 8 5 4-7 12-6M6 26q6-1 9 4 3-5 8-5M119 16q9 2 12 9 5-9 13-10M141 8q4 0 6 4 3-6 8-6')
  },
  geode: {
    alt: 'Three purple crystals catch a shaft of light below the roots of the forest.',
    sky: '#171b39', horizon: '#6151a0',
    image: paint('#8d9cec4d', 'M92 0H126L82 100H8M131 0H137L106 100H80')
      + paint('#242343', 'M0 0H160V48L143 29L135 3L126 12L119 5L87 4L83 18L56 13L36 40L18 36L0 65')
      + paint('#342452', 'M0 36L19 29L36 10L62 6L44 22L26 27L20 47L0 60M160 31L141 25L118 66L160 73')
      + paint('#9674e9', 'M59 73L64 33L86 12L98 38L91 78L72 83')
      + paint('#ceb4ff', 'M64 33L86 12L78 41L59 73')
      + paint('#6439b2', 'M86 12L98 38L78 41L73 80L91 78L98 38')
      + paint('#c097f2', 'M51 81L35 60L35 37L56 46L68 74M88 76L102 51L124 43L122 64L105 82')
      + paint('#7646ac', 'M35 37L44 58L58 79L68 74L56 46L44 58M124 43L110 65L91 75L106 82L122 64')
      + line('#ffe4ff', 2, 'M62 41L64 33L86 12M35 51V37L44 42M102 51L124 43')
      + paint('#271d41', 'M0 60L30 71L44 67L60 80L88 72L110 77L130 66L160 55V100H0')
      + paint('#664987', 'M0 63L30 71L44 67L60 80L31 75L36 81M88 72L110 77L130 66L121 80')
      + glints('#fffac8', [64, 32, 8], [35, 37, 5], [113, 24, 3], [125, 44, 7], [85, 52, 4])
  },
  chest: {
    alt: 'A golden moth unfolds its wings over an open treasure chest.',
    sky: '#234352', horizon: '#45958b',
    image: pine('#163339', 9, 88, 1.5) + pine('#163339', 149, 81, 1.2)
      + paint('#193738', 'M0 68Q92 88 160 61V100H0')
      + paint('#6b3424', 'M36 64L30 47Q31 33 46 33H102Q118 33 119 46L114 65L110 86H40')
      + paint('#ae542c', 'M34 64L113 64L109 86L40 86')
      + line('#eaa23b', 4, 'M35 64L33 44Q34 36 43 36H103Q114 36 116 47L114 64H35M49 66V85M100 66V85')
      + paint('#ffca48', 'M67 65H83V75H67')
      + dot('#63332e', 75, 69, 3)
      + paint('#ffcf6299', 'M38 61L5 11L57 46L75 2L88 42L142 6L112 61')
      + paint('#fff1a0', 'M38 61Q77 44 112 61')
      + paint('#ffeb8b', 'M83 29Q50 1 53 18Q55 33 71 33Q55 45 70 45L83 33Q97 51 105 44Q110 37 94 33Q115 31 113 11Q100 9 83 29')
      + dot('#dc823f', 64, 23, 4) + dot('#dc823f', 102, 23, 4)
      + line('#ae4f27', 2, 'M83 39L83 25L78 20M83 25L88 20')
      + glints('#fff2ac', [22, 33, 4], [40, 15, 6], [123, 40, 6], [134, 57, 3], [60, 50, 5])
  },
  ridge: {
    alt: 'A red pennant flies above blue ridges fading into the sunrise.',
    sky: '#ae597a', horizon: '#ffe395',
    image: dot('#fff4b4', 44, 42, 21)
      + paint('#ffdd9288', 'M0 28H46L24 31H0M98 22H160V27H121M25 41H76L58 44H32')
      + paint('#b4787b', 'M0 57L23 50L34 52L56 46L77 53L127 30L160 51V100H0')
      + paint('#71507e', 'M0 49L51 69L80 55L108 64L160 48V100H0')
      + paint('#404260', 'M0 64L42 78L66 65L96 66L160 38V100H0')
      + paint('#23354b', 'M0 100L40 83L84 70L100 50L132 56L160 73V100')
      + paint('#f58862', 'M33 89L84 70L100 50L121 54L101 56L96 68L89 67L87 73')
      + pine('#2d3d57', 20, 100, .49) + pine('#1a2d48', 2, 100, .8) + pine('#1a2d48', 151, 90, .85)
      + line('#663047', 2, 'M106 55V9')
      + paint('#bf2943', 'M106 11Q87 22 64 11L80 24L70 30Q92 35 106 26')
      + paint('#f25442', 'M106 11Q87 22 64 11L79 21Q92 24 106 18')
      + dot('#ffefa6', 106, 9, 2)
      + line('#573954', 1.4, 'M28 14Q32 13 34 17Q36 13 41 13M43 22Q48 21 49 25Q51 21 56 22')
  },
  fireflies: {
    alt: 'Golden fireflies drift between a pair of ancient oaks at dusk.',
    sky: '#132141', horizon: '#3ca295',
    image: dot('#baddbe', 80, 40, 19)
      + paint('#215458', 'M0 65Q72 45 160 63V100H0')
      + paint('#82c0a2', 'M77 54Q113 57 82 65T97 100H39Q37 79 76 72T77 54')
      + paint('#132f37', 'M0 0H35Q25 22 37 33L59 13L39 43Q40 73 63 74L0 95M160 0H117L134 34Q121 35 99 21L132 43Q130 68 91 78L160 99')
      + paint('#162638', 'M0 11Q8 32 16 38L0 40M160 17Q138 26 142 42L160 33M0 68Q51 73 55 100H0M160 58Q128 83 100 100H160')
      + paint('#1a4643', 'M0 0V21Q22 35 38 22Q67 26 76 0M91 0Q95 16 117 14Q133 29 160 23V0')
      + [[15, 43], [43, 27], [64, 50], [28, 71], [58, 80], [103, 52], [92, 67], [116, 87], [143, 37], [135, 65], [19, 91], [92, 15]]
        .map(([x, y]) => dot('#ffe86919', x, y, 10) + dot('#ffd33455', x, y, 5) + dot('#ffef70', x, y, 2)).join('')
      + glints('#fff8a4', [26, 52, 7], [52, 63, 5], [80, 85, 5], [128, 47, 8], [109, 33, 6], [97, 78, 4])
  },
  chief: {
    alt: 'The Squirrel Chief raises an acorn in front of the autumn sun.',
    sky: '#bc4334', horizon: '#ffd36b',
    image: dot('#ffe892', 83, 52, 44)
      + paint('#92392f', 'M0 71Q29 52 68 83Q135 67 160 41V100H0')
      + paint('#5c2c2d', 'M0 88Q78 73 160 76V100H0')
      + paint('#78322e', 'M69 75C3 90 12 16 50 18C78 19 68 53 52 40C60 49 54 54 43 50C50 74 69 50 69 75')
      + paint('#c3572d', 'M27 54Q27 24 49 21Q68 21 65 35Q54 23 39 38L43 39')
      + paint('#8f3927', 'M66 69Q58 54 77 43L70 41L75 27L72 13L84 22L92 14L94 24Q103 27 107 39Q104 47 91 47L96 72Q111 73 109 79H59Q53 69 66 69')
      + paint('#ffd388', 'M89 35Q92 42 106 39Q104 45 90 46L95 70L82 68Q89 58 84 49')
      + paint('#ca5626', 'M61 73Q55 59 67 56Q82 52 84 70Q78 61 73 67L81 75')
      + dot('#372331', 94, 32, 3) + dot('#ffeabc', 95, 31, 1) + dot('#372331', 105, 38, 3)
      + line('#753025', 6, 'M80 53L110 49')
      + paint('#c58532', 'M102 44Q109 35 116 40Q122 50 111 56')
      + line('#4e2c26', 4, 'M101 43Q106 37 117 38M109 39L106 33')
      + paint('#69302b', 'M0 0H35Q24 13 14 9Q11 21 0 25M160 0H113Q121 12 135 10Q130 20 160 30')
  },
  crown: {
    alt: 'King Rumbles sleeps in a bed of wildflowers, his gold crown tipped to one side.',
    sky: '#51344b', horizon: '#e4794e',
    image: dot('#ffca72', 99, 40, 28)
      + pine('#48293c', 16, 78, 1.3) + pine('#57283d', 130, 73, .73) + pine('#452535', 153, 71, 1.26)
      + paint('#3c4141', 'M0 60Q104 79 160 55V100H0')
      + paint('#64394c', 'M9 78L30 61Q34 15 79 25Q105 30 105 62L146 78L98 85L86 76')
      + paint('#ad6254', 'M35 63Q36 23 71 25Q103 30 104 62')
      + line('#f5995a', 3, 'M57 28Q44 46 50 63M68 26Q56 46 64 62M78 28Q71 43 77 62M87 32Q84 53 92 62')
      + paint('#d97d5c', 'M86 73Q85 47 100 45L92 31Q113 28 110 51Q120 52 123 62L146 76Q116 85 86 73')
      + dot('#412039', 145, 76, 4)
      + line('#592c3b', 2, 'M101 62Q106 68 111 62')
      + paint('#ffbe34', 'M103 49L112 18L118 32L132 19L127 38L143 31L126 54')
      + paint('#fff59b', 'M103 49L112 18L112 47L126 54')
      + dot('#dc4445', 119, 42, 4)
      + glints('#fff5a8', [112, 18, 6], [132, 19, 5], [143, 31, 6], [41, 17, 4])
      + glints('#f6a58a', [9, 76, 6], [28, 92, 5], [50, 73, 7], [69, 80, 4], [118, 89, 6], [152, 82, 4])
  }
};

function picture(work: Achievement, large = false): string {
  const scene = scenes[work.id];
  const sky = `sky-${large ? 'detail' : work.id}`;
  const lock = work.earned ? '' : `<svg class="hall-lock" aria-hidden="true" viewBox="0 0 18 18">
    <path d="M5 9V6a4 4 0 1 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2"/>
    <rect x="3" y="8" width="12" height="9" rx="2" fill="currentColor"/>
    <circle cx="9" cy="12" r="1.5" fill="#373535"/>
  </svg>`;
  return `<span class="hall-frame ${work.earned ? 'is-earned' : 'is-locked'}">
    <svg class="hall-canvas" viewBox="0 0 160 100" stroke-linecap="round" stroke-linejoin="round"
      ${large ? `role="img" aria-label="${scene.alt}"` : 'aria-hidden="true"'}>
      <defs><linearGradient id="${sky}" x2="0" y2="70%">
        <stop stop-color="${scene.sky}"/><stop offset="1" stop-color="${scene.horizon}"/>
      </linearGradient></defs>
      <path fill="url(#${sky})" d="M0 0H160V100H0Z"/>
      ${scene.image}
    </svg>${lock}
  </span>`;
}

export function renderAchievementHall(profile: MarketProfile, selected?: string): string {
  const works = achievements(profile);
  const earned = works.filter(work => work.earned);
  const chosen = works.find(work => work.id === selected) ?? earned.at(-1) ?? works[0];
  return `<section class="achievement-hall" aria-label="Nell’s gallery">
    <div class="hall-count">
      <strong>${earned.length} / ${works.length} earned</strong>
      <span>Choose a painting to inspect</span>
    </div>
    <div class="hall-display">
      <div class="hall-collection">
        ${works.map(work => `<button type="button" class="hall-work" data-painting="${work.id}"
          aria-controls="hall-detail" aria-pressed="${work === chosen}"
          aria-label="${work.name}, ${work.earned ? 'earned' : 'locked, ' + work.hint}">
          ${picture(work)}<span class="hall-plate">${work.name}</span>
        </button>`).join('')}
      </div>
      <figure id="hall-detail" class="hall-detail" aria-live="polite" aria-atomic="true">
        ${picture(chosen, true)}
        <figcaption>
          <strong>${chosen.earned ? 'Earned' : `Locked · ${chosen.current} / ${chosen.goal}`}</strong>
          <h3>${chosen.name}</h3>
          <p>${chosen.hint}</p>
          ${chosen.earned ? `<blockquote>“${chosen.note}”</blockquote>` : ''}
        </figcaption>
      </figure>
    </div>
  </section>`;
}
