import type { FitBox, GarmentFit } from './fit';

// Coordinates in the 145 × 257 animation cell. The side row faces left in
// the source sheet. Phaser mirrors both the sprite and the clothes together.
function forward(x: number, y: number, boots: FitBox[], gloves: FitBox[]): GarmentFit {
  return { vest: [x, y, 67, 63], scarf: [x, y - 23, 48, 17], boots, gloves };
}

// Her backpack sits over most of the vest. Keep the shoulder seams, side
// panels and lower band visible around the pack and its attached water bottle.
const pack = 'M43 117 Q68 112 99 117 L105 132 L116 132 L116 183 L99 183 L97 185 L44 185 L40 178 L35 177 L35 156 L42 150 Z';

const walk: GarmentFit[] = [
  forward(67, 159,
    [[87, 215, 31, 29], [53, 235, 35, 37]],
    [[23, 171, 15, 19, 16, 1], [110, 177, 22, 26, -9, -1]]),
  forward(68, 158,
    [[86, 216, 31, 30], [53, 235, 35, 37]],
    [[26, 174, 17, 18, 10, 1], [112, 177, 22, 26, -7, -1]]),
  forward(67, 160,
    [[47, 220, 30, 30], [82, 237, 35, 35]],
    [[111, 177, 19, 21, -13, -1], [21, 179, 22, 26, 15, 1]]),
  forward(64, 159,
    [[48, 215, 30, 30], [78, 237, 34, 36]],
    [[108, 176, 19, 21, -15, -1], [18, 176, 22, 25, 17, 1]]),
  {
    face: -1, vest: [65, 152, 51, 63], scarf: [62, 126, 44, 16, -4],
    boots: [[91, 221, 46, 37, -45, -1], [42, 227, 46, 38, 10, -1]],
    gloves: [[40, 173, 13, 18, 11, 1], [88, 176, 22, 22, -14, -1]],
    occlusion: 'M68 132 Q73 124 81 128 L96 128 L96 192 L76 192 L77 165 Q58 147 68 132 Z'
  },
  {
    face: -1, vest: [68, 152, 51, 63], scarf: [65, 126, 44, 16, -4],
    boots: [[59, 228, 46, 36, 5, -1], [92, 223, 45, 36, -42, -1]],
    gloves: [[45, 167, 22, 24, 64, 1]],
    occlusion: 'M62 142 Q70 120 82 129 Q91 133 84 154 L72 165 L50 178 Q28 179 32 160 L57 151 Z M86 121 L100 121 L100 189 L93 184 L87 160 Z'
  },
  {
    face: -1, vest: [68, 156, 53, 65], scarf: [65, 128, 44, 16, -4],
    boots: [[99, 225, 46, 37, -45, -1], [33, 224, 46, 39, 16, -1]],
    gloves: [[50, 172, 22, 24, 56, 1]],
    occlusion: 'M63 143 Q72 121 84 132 Q92 136 84 157 L74 166 L56 182 Q33 186 38 166 L59 156 Z M90 120 L100 120 L100 190 L93 186 L88 157 Z'
  },
  {
    face: -1, vest: [67, 153, 54, 64], scarf: [65, 126, 44, 16, -4],
    boots: [[80, 227, 45, 37, -20, -1], [50, 231, 46, 38, 3, -1]],
    gloves: [[36, 171, 15, 20, 12, 1], [96, 172, 22, 22, -18, -1]],
    occlusion: 'M66 134 Q73 120 87 128 L101 135 L103 189 L87 187 L81 160 Q59 151 66 134 Z'
  },
  {
    back: true, vest: [70, 157, 78, 72], scarf: [70, 122, 60, 17],
    boots: [[57, 220, 31, 28], [85, 234, 34, 43, -5]],
    gloves: [[122, 164, 12, 18, -5, 1], [19, 179, 22, 26, 15, 1]],
    occlusion: pack
  },
  {
    back: true, vest: [70, 157, 78, 72], scarf: [70, 122, 60, 17],
    boots: [[56, 221, 33, 45, 8], [85, 235, 33, 35]],
    gloves: [[25, 161, 18, 19, 18, 1]],
    occlusion: pack
  },
  {
    back: true, vest: [70, 157, 78, 72], scarf: [70, 122, 60, 17],
    boots: [[56, 220, 31, 28], [87, 234, 34, 43]],
    gloves: [[122, 161, 12, 18, -8, 1], [19, 177, 22, 25, 16, 1]],
    occlusion: pack
  },
  {
    back: true, vest: [70, 157, 78, 72], scarf: [70, 122, 60, 17],
    boots: [[88, 224, 30, 29], [55, 235, 33, 40]],
    gloves: [[25, 162, 16, 20, 13, 1], [124, 176, 16, 24, -10, 1]],
    occlusion: pack
  }
];

// BootScene stretches the separate standing portrait vertically about y=255.
// Its shoes stay planted while the shirt, neck and hands follow the breath.
const idle = Array.from({ length: 8 }, (_, frame) => {
  const height = 243 + Math.round(Math.sin(frame * Math.PI / 4));
  const fit = forward(67, 154,
    [[49, 236, 34, 37], [85, 236, 34, 37]],
    [[23, 178, 19, 23, 16, 1], [110, 178, 20, 23, -10, -1]]);
  for (const box of [fit.vest, fit.scarf, ...fit.gloves]) {
    box[1] = 255 - (255 - box[1]) * height / 243;
    box[3] *= height / 243;
  }
  return fit;
});

export function haileyFit(frame: number, standing: boolean): GarmentFit {
  const poses = standing ? idle : walk;
  return poses[frame] ?? poses[0];
}
