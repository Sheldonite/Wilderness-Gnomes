import type { FitBox, GarmentFit } from './fit';

// Nick’s sheet has a painted upper body and separately animated legs. The
// first four bobs repeat as the legs exchange places halfway through a stride.
interface WizardPose extends Omit<GarmentFit, 'boots' | 'occlusion'> {
  bob: [number, number, number, number];
  // A foreground silhouette in the first frame, following the beard or arm.
  edge: [number, number][];
  hand?: [number, number][];
  // Centre x and sole y, far boot first, for the eight rendered strides.
  soles: [number, number, number, number][];
}

const poses: WizardPose[] = [
  { // Idle
    bob: [0, 0, 0, 0],
    vest: [93, 118, 63, 57], scarf: [92, 106, 64, 16],
    gloves: [[37, 126, 23, 24, 84, 1], [135, 140, 22, 24, -4, -1]],
    edge: [[63, 84], [68, 105], [77, 118], [92, 130], [108, 116], [116, 102], [120, 84]],
    soles: [[80, 190, 112, 190]]
  },
  { // South
    bob: [0, 1, 2, 0],
    vest: [93, 103, 61, 56], scarf: [88, 94, 63, 16, -6],
    gloves: [[42, 119, 22, 23, 46, 1], [137, 121, 21, 23, -8, -1]],
    edge: [[59, 69], [63, 96], [70, 108], [83, 118], [97, 108], [112, 86], [115, 69]],
    soles: [
      [83, 175, 110, 190], [83, 190, 110, 179], [83, 190, 110, 173], [83, 190, 110, 165],
      [83, 190, 110, 175], [83, 179, 110, 190], [83, 173, 110, 190], [83, 165, 110, 190]
    ]
  },
  { // Southeast
    face: .65, bob: [0, 1, 4, 1],
    vest: [99, 105, 55, 55], scarf: [102, 95, 57, 16, 6],
    gloves: [[141, 121, 21, 24, -32, -1], [45, 122, 22, 24, 35, 1]],
    edge: [[85, 71], [93, 96], [104, 112], [118, 121], [134, 106], [140, 71]],
    soles: [
      [85, 178, 110, 190], [101, 190, 96, 182], [115, 190, 92, 179], [110, 190, 90, 171],
      [96, 190, 98, 178], [82, 182, 114, 190], [78, 179, 129, 190], [76, 171, 124, 190]
    ]
  },
  { // East
    face: 1, bob: [0, 3, 10, 5],
    vest: [98, 106, 50, 56], scarf: [101, 86, 45, 15, 8],
    gloves: [[64, 115, 19, 22, 12, 1], [137, 122, 22, 26, -68, -1]],
    edge: [[88, 76], [95, 95], [103, 113], [122, 125], [144, 128], [144, 66]],
    soles: [
      [79, 181, 109, 190], [110, 190, 89, 188], [127, 190, 82, 190], [120, 190, 81, 181],
      [101, 190, 92, 181], [81, 188, 115, 190], [74, 190, 135, 190], [73, 181, 128, 190]
    ]
  },
  { // Northwest, mirrored by the game for northeast
    face: -.6, back: true, bob: [0, 0, 3, 7],
    vest: [97, 104, 55, 54], scarf: [94, 83, 60, 14, -5],
    gloves: [[130, 127, 18, 21, -5, -1], [51, 126, 21, 24, 57, 1]],
    edge: [[57, 83], [82, 85], [84, 98], [74, 114], [62, 127], [54, 127]],
    soles: [
      [96, 190, 96, 185], [111, 190, 79, 187], [116, 190, 64, 179], [117, 190, 70, 189],
      [109, 185, 84, 190], [85, 187, 98, 190], [77, 179, 103, 190], [83, 189, 104, 190]
    ]
  },
  { // North
    back: true, bob: [0, 1, 1, 5],
    vest: [93, 110, 61, 56], scarf: [93, 93, 65, 16],
    gloves: [[54, 132, 21, 23, 3, 1], [148, 115, 22, 25, -73, -1]],
    edge: [[61, 73], [66, 91], [78, 102], [92, 108], [112, 98], [125, 85], [125, 73]],
    soles: [
      [81, 188, 110, 190], [81, 186, 110, 190], [81, 177, 110, 190], [81, 186, 110, 190],
      [81, 190, 110, 188], [81, 190, 110, 186], [81, 190, 110, 177], [81, 190, 110, 186]
    ]
  },
  { // West
    face: -1, bob: [0, 3, 9, 5],
    vest: [96, 108, 50, 56], scarf: [93, 88, 45, 15, -8],
    gloves: [[123, 127, 12, 20, -3, -1], [57, 124, 22, 26, 67, 1]],
    edge: [[50, 68], [105, 76], [104, 94], [94, 112], [85, 123], [67, 130], [50, 130]],
    soles: [
      [93, 190, 101, 182], [111, 189, 78, 190], [119, 190, 59, 190], [120, 182, 66, 190],
      [113, 182, 85, 190], [82, 190, 103, 189], [67, 190, 110, 190], [74, 190, 112, 182]
    ]
  },
  { // Southwest
    face: -.65, bob: [0, 1, 4, 1],
    vest: [94, 102, 53, 55], scarf: [89, 94, 59, 16, -6],
    gloves: [[47, 121, 21, 23, 52, 1], [118, 123, 23, 25, 25, -1]],
    edge: [[52, 68], [57, 93], [66, 105], [80, 117], [96, 104], [111, 78], [113, 68]],
    hand: [[119, 102], [116, 114], [106, 117], [105, 125], [111, 132], [133, 132], [136, 100]],
    soles: [
      [97, 190, 96, 178], [111, 182, 78, 190], [116, 179, 64, 190], [118, 170, 69, 190],
      [111, 178, 83, 190], [92, 190, 97, 182], [78, 190, 102, 179], [83, 190, 104, 170]
    ]
  }
];

export function wizardFit(frame: number): GarmentFit {
  const index = Number.isInteger(frame) && frame >= 0 && frame < 64 ? frame : 0;
  const row = poses[Math.floor(index / 8)];
  const column = index % 8;
  const dy = row.bob[column % 4];
  const lift = ([x, y, ...rest]: FitBox): FitBox => [x, y + dy, ...rest];
  const outline = (path: [number, number][]) => 'M' + path.map(([x, y]) => x + ' ' + (y + dy)).join('L') + 'Z';
  const face = row.face ?? 0;
  const toe = face < 0 ? -1 : face > 0 ? 1 : 0;
  const width = !toe ? 25 : Math.abs(face) === 1 ? 35 : 32;
  const [x1, y1, x2, y2] = row.soles[column] ?? row.soles[0];
  return {
    face, back: row.back,
    vest: lift(row.vest), scarf: lift(row.scarf), gloves: row.gloves.map(lift),
    boots: [[x1, y1 - 12, width, 24, 0, toe], [x2, y2 - 12, width, 24, 0, toe]],
    occlusion: outline(row.edge) + (row.hand ? outline(row.hand) : '')
  };
}
