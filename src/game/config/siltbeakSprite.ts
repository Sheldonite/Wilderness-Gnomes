import type Phaser from 'phaser';
import { ENEMY_ANIMATION_ROWS } from './enemySprite';
import { SILTBEAK } from './siltbeakBoss';

export { default as siltbeakSheetUrl } from '../../assets/sprites/siltbeak.png';

export const SILTBEAK_TEXTURE = 'siltbeak-boss';
export const SILTBEAK_FRAME_SIZE = 192;
export const SILTBEAK_FOOT = 166 / SILTBEAK_FRAME_SIZE;
export const SILTBEAK_SCALE = 1.18;
export const SILTBEAK_JAB_CONTACT_FRAME = 3;
export const SILTBEAK_JAB_POSE_MS = 208;
export const SILTBEAK_DEFEAT_POSE_MS = 820;

const FRAMES_PER_ROW = 8;
export const SILTBEAK_JAB_LEAD_MS = SILTBEAK_JAB_POSE_MS * SILTBEAK_JAB_CONTACT_FRAME / FRAMES_PER_ROW;

const sidePoses = [
  { pose: 'idle', duration: 1250, repeat: -1 },
  { pose: 'windup', duration: SILTBEAK.jabWindupMs - SILTBEAK_JAB_LEAD_MS, repeat: 0 },
  { pose: 'jab', duration: SILTBEAK_JAB_POSE_MS, repeat: 0 },
  { pose: 'snag', duration: 940, repeat: -1 },
  { pose: 'spread', duration: SILTBEAK.backwashWindupMs, repeat: 0 },
  { pose: 'defeat', duration: SILTBEAK_DEFEAT_POSE_MS, repeat: 0 }
] as const;

export type SiltbeakPose = typeof sidePoses[number]['pose'];

export function siltbeakWalk(row: number): string {
  return `siltbeak-${ENEMY_ANIMATION_ROWS[row][0]}`;
}

export function siltbeakPose(pose: SiltbeakPose, facingRight: boolean): string {
  return `siltbeak-${pose}-${facingRight ? 'right' : 'left'}`;
}

export function createSiltbeakAnimations(scene: Phaser.Scene): void {
  const createRow = (key: string, row: number, duration: number, repeat: number): void => {
    if (scene.anims.exists(key)) return;
    const start = row * FRAMES_PER_ROW;
    scene.anims.create({
      key,
      frames: scene.anims.generateFrameNumbers(SILTBEAK_TEXTURE, { start, end: start + FRAMES_PER_ROW - 1 }),
      duration,
      repeat
    });
  };
  for (let row = 0; row < ENEMY_ANIMATION_ROWS.length; row++) createRow(siltbeakWalk(row), row, 920, -1);
  for (const facingRight of [true, false]) {
    const offset = facingRight ? 8 : 14;
    sidePoses.forEach(({ pose, duration, repeat }, index) =>
      createRow(siltbeakPose(pose, facingRight), offset + index, duration, repeat));
  }
}
