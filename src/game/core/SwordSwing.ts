import { SWORD_TREASURE_EFFECTS } from '../config/treasures';
import { WEAPONS } from '../config/weapons';
import { clamp } from '../utils/math';
import type { PlayerStats, Vector2Like } from './types';

export function swordReach(stats: Pick<PlayerStats, 'upgradeCounts'>): number {
  return WEAPONS.sword.reach + (stats.upgradeCounts['briar-reach'] ? SWORD_TREASURE_EFFECTS.briarReach : 0);
}

export function swordHalfArc(stats: Pick<PlayerStats, 'upgradeCounts'>): number {
  const degrees = WEAPONS.sword.arcDegrees + (stats.upgradeCounts['wide-cut'] ? SWORD_TREASURE_EFFECTS.wideCutDegrees : 0);
  return degrees * Math.PI / 360;
}

export function swordHits(
  origin: Vector2Like,
  angle: number,
  reach: number,
  halfArc: number,
  target: { position: Vector2Like; radius: number }
): boolean {
  const dx = target.position.x - origin.x;
  const dy = target.position.y - origin.y;
  const distance = Math.hypot(dx, dy);
  if (distance > reach + target.radius) return false;
  if (distance <= target.radius) return true;

  const offset = Math.atan2(dy, dx) - angle;
  const turn = Math.atan2(Math.sin(offset), Math.cos(offset));
  if (Math.abs(turn) <= halfArc) return true;

  // An enemy whose center is outside the sweep can still overlap its straight edge.
  const edge = angle + Math.sign(turn) * halfArc;
  const edgeX = Math.cos(edge);
  const edgeY = Math.sin(edge);
  const along = clamp(dx * edgeX + dy * edgeY, 0, reach);
  return Math.hypot(dx - edgeX * along, dy - edgeY * along) <= target.radius;
}
