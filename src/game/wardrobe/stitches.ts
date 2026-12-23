import { GARMENT_INTERVAL } from '../config/newnan';
import type { GarmentId } from '../config/newnan';
import type { FitBox, GarmentFit } from './fit';

type Brush = CanvasRenderingContext2D;
const ink = '#381e21', gold = '#ffca57', pearl = '#fff4cc', teal = '#137c78', aqua = '#49f5da';

// Garments are drawn in a 100-unit square transformed to each measured pose.
// The scarf tail extends below its collar, towards the wearer's trailing shoulder.
function fit(ctx: Brush, box: FitBox, paint: () => void) {
  const [x, y, w, h, rotation = 0] = box;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation * Math.PI / 180);
  ctx.scale(w / 100, h / 100);
  ctx.translate(-50, -50);
  paint();
  ctx.restore();
}

function stroke(ctx: Brush, d: string, color: string, width: number) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke(new Path2D(d));
}

function shape(ctx: Brush, d: string, fill: string | CanvasGradient, weight = 4) {
  const path = new Path2D(d);
  ctx.fillStyle = fill;
  ctx.fill(path);
  if (weight) stroke(ctx, d, ink, weight);
}

function cloth(ctx: Brush, base: string, light: string, shade: string) {
  const fill = ctx.createLinearGradient(0, 16, 100, 32);
  fill.addColorStop(0, shade);
  fill.addColorStop(.24, light);
  fill.addColorStop(.54, base);
  fill.addColorStop(1, shade);
  return fill;
}

function dot(ctx: Brush, x: number, y: number, radius: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

function star(ctx: Brush, x: number, y: number, size: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 10, size / 10);
  shape(ctx, 'M0 -13 Q2 -2 10 0 Q2 2 0 13 Q-2 2 -10 0 Q-2 -2 0 -13', '#fffbe4', 0);
  ctx.restore();
}

/** The same thread, stone and metal sequence as the garments on Ida's rack. */
function trims(ctx: Brush, stage: number, hem: string, ribbon: string, seam: string, x: number, y: number, size: number) {
  if (stage >= 1) stroke(ctx, hem, gold, 5);
  if (stage >= 2) {
    stroke(ctx, ribbon, ink, 12);
    stroke(ctx, ribbon, teal, 9);
    stroke(ctx, ribbon, aqua, 2);
  }
  if (stage >= 3) {
    ctx.setLineDash([3, 6]);
    stroke(ctx, seam, pearl, 2.8);
    ctx.setLineDash([]);
  }
  if (stage < 4) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    stroke(ctx, 'M2 5 Q22 5 20 -5 C18 -14 9 -9 13 -4', gold, 3.5);
    if (stage >= 6) {
      dot(ctx, 16, -4, 4, ink);
      dot(ctx, 16, -5, 3, pearl);
    }
    if (stage >= 7) {
      stroke(ctx, 'M6 7Q18 16 27 2M11 10Q20 8 22 1', gold, 3);
    }
    if (stage >= 8) {
      shape(ctx, 'M7 1Q11 -14 31 -16Q29 -11 24 -8L28 -8Q22 1 7 1Z', '#cbfff6', 2);
      stroke(ctx, 'M11 -2L24 -11', '#388884', 2);
    }
    ctx.restore();
  }
  if (stage >= 5) {
    shape(ctx, 'M0 -15L12 0L0 14L-12 0Z', gold, 2.8);
    shape(ctx, 'M0 -10L8 0L0 9L-8 0Z', teal, 0);
    shape(ctx, 'M0 -9L3 -1L-1 4L-7 0Z', aqua, 0);
  }
  if (stage >= 9) star(ctx, 0, 0, 8);
  if (stage >= 10) {
    ctx.shadowColor = '#ffdd60';
    ctx.shadowBlur = 4;
    star(ctx, 24, -13, 9);
    star(ctx, -19, 8, 6);
  }
  ctx.restore();
}

function vest(ctx: Brush, pose: GarmentFit, stage: number) {
  const center = 50 + 39 * (pose.face ?? 0);
  const body = 'M20 3L37 2Q50 24 63 2L80 3Q77 28 96 38L98 92Q75 99 50 97Q25 99 2 92L4 38Q23 28 20 3Z';
  shape(ctx, body, cloth(ctx, '#c94431', '#ef6844', '#791e26'));
  ctx.clip(new Path2D(body));
  for (let x = -100; x < 120; x += 24) {
    stroke(ctx, `M${x} 0l100 90M${x} 90l100 -90`, '#6c231f94', 2.6);
    stroke(ctx, `M${x} 2l100 90M${x} 92l100 -90`, '#ffb87660', 1.6);
  }
  stroke(ctx, 'M10 87Q50 95 90 87M15 33L24 7M85 33L76 7', '#782223', 5);
  if (!pose.back) {
    stroke(ctx, `M${center} 10V99`, '#571a20', 7);
    stroke(ctx, `M${center - 2} 14V96`, '#ff9250', 2);
    for (const y of [30, 47, 64, 81]) dot(ctx, center, y, 3, gold);
    for (const x of [center - 25, center + 25]) {
      shape(ctx, `M${x - 14} 60h28v16l-14 6l-14 -6Z`, '#ac3124', 2);
      stroke(ctx, `M${x - 14} 61h28`, '#ff9464', 4);
    }
  }
  trims(ctx, stage, 'M4 89Q50 99 96 89M19 6L44 26L56 26L81 6',
    'M5 84Q50 93 95 84', 'M21 9Q19 29 9 39L8 74M79 9Q81 29 91 39L92 74',
    pose.back ? 50 : 50 + 20 * (pose.face ?? 0), pose.back ? 52 : 73, pose.back ? 1.35 : .94);
}

function boot(ctx: Brush, box: FitBox, stage: number, back: boolean) {
  const side = !!box[5];
  if (box[5] === -1) { ctx.translate(100, 0); ctx.scale(-1, 1); }
  const leather = cloth(ctx, '#b5552a', '#dc8241', '#612b20');
  shape(ctx, side ? 'M9 4H62V32Q65 39 87 39Q100 47 97 87L4 89V64L10 51Z'
    : 'M12 4H88L90 49Q101 58 96 88H4Q-1 61 10 49Z', leather, 6);
  shape(ctx, 'M4 78Q50 85 96 78V95Q54 100 4 95Z', '#462c25', 5);
  const mid = side ? 34 : 50;
  const end = side ? 60 : 87;
  shape(ctx, `M6 4H${end + 4}V26Q${mid} 32 6 26Z`, '#813c27', 5);
  stroke(ctx, `M12 10H${end - 2}`, '#ffbf66', 4);
  if (!back) stroke(ctx, 'M34 34L63 47M34 47L62 34M38 56L63 56', '#ffe363', 6);
  stroke(ctx, 'M55 66Q71 61 83 67', '#ffad68', 5);
  trims(ctx, stage, `M6 76Q50 82 94 76M10 24H${end}`,
    `M12 14H${end - 1}`, 'M9 88Q48 93 91 88', mid + 2, 40, 1.22);
}

function glove(ctx: Brush, box: FitBox, stage: number) {
  if (box[5] === -1) { ctx.translate(100, 0); ctx.scale(-1, 1); }
  shape(ctx, 'M12 19H78L82 39Q98 36 98 53Q97 69 85 78Q80 98 55 96H25Q4 94 5 74L9 43Z',
    cloth(ctx, '#b1532c', '#e7974e', '#6f301f'), 6);
  shape(ctx, 'M8 4H82V28Q45 35 8 28Z', '#763726', 6);
  stroke(ctx, 'M14 10H76M14 23H76', '#eaaa57', 4);
  stroke(ctx, 'M23 91V74M44 94V76M63 92V72M80 47Q65 61 74 69', '#62271e', 4);
  stroke(ctx, 'M12 50H76', '#713122', 16);
  for (const x of [18, 36, 54, 72]) dot(ctx, x, 50, 6, gold);
  trims(ctx, stage, 'M11 28H80M13 63H70', 'M12 16H78', 'M14 80H67', 45, 49, 1.33);
}

function scarf(ctx: Brush, pose: GarmentFit, stage: number, frame: number) {
  const side = (pose.face ?? 0) < 0 ? -1 : 1;
  if (side < 0) { ctx.translate(100, 0); ctx.scale(-1, 1); }
  const silk = cloth(ctx, '#644dba', '#9c87dc', '#322362');
  ctx.save();
  ctx.translate(22, 71);
  ctx.scale(1, Math.min(1.9, pose.vest[3] / pose.scarf[3] * .52));
  ctx.transform(1, 0, -.07 + .035 * Math.sin(frame * Math.PI / 2), 1, 0, 0);
  for (const x of [-21, -12, -3, 6]) stroke(ctx, `M${x} 99l-1 12`, '#c6c4ff', 4);
  shape(ctx, 'M-13 -18H17Q18 37 8 99L-25 97Q-10 53 -13 -18Z', silk);
  stroke(ctx, 'M-20 82L8 84M-20 90L7 92', stage ? gold : '#d1c7ff', 5);
  star(ctx, -4, 55, 9);
  ctx.restore();
  shape(ctx, 'M5 4Q50 29 92 4Q103 33 96 74Q53 119 4 77Q-1 45 5 4Z', silk, 5);
  stroke(ctx, 'M8 51Q51 96 93 47', '#36245f', 7);
  stroke(ctx, 'M10 26Q50 60 90 26', '#c6c2f7', 6);
  star(ctx, 25, 39, 9);
  trims(ctx, stage, 'M7 73Q51 111 92 71', 'M10 52Q51 89 91 48',
    'M10 17Q50 44 90 17', 60, 58, 1.04);
}

/** Draw on a transparent layer so foreground cutouts never erase the character. */
export function paintClothing(ctx: Brush, pose: GarmentFit, id: GarmentId, level: number, frame: number) {
  const stage = Math.floor(level / GARMENT_INTERVAL);
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (stage === 10) {
    ctx.shadowBlur = 4;
    ctx.shadowColor = '#ffdf7199';
  }
  if (id === 'vest') {
    fit(ctx, pose.vest, () => vest(ctx, pose, stage));
  } else if (id === 'scarf') {
    fit(ctx, pose.scarf, () => scarf(ctx, pose, stage, frame));
  } else if (id === 'boots') {
    for (const box of pose.boots) fit(ctx, box, () => boot(ctx, box, stage, !!pose.back));
  } else {
    for (const box of pose.gloves) fit(ctx, box, () => glove(ctx, box, stage));
  }
  const mask = id === 'vest' ? pose.occlusion : id === 'boots' ? pose.bootOcclusion : undefined;
  if (mask) {
    ctx.globalCompositeOperation = 'destination-out';
    ctx.shadowBlur = 0;
    ctx.fill(new Path2D(mask));
  }
  ctx.restore();
}
