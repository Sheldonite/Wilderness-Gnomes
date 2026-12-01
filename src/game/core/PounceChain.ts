import { ABILITIES, awakeningTier } from '../config/abilities';
import type { CombatTarget } from './CombatResolver';
import type { AbilityRank, Vector2Like } from './types';
import { distanceSq } from '../utils/math';

/** How many distinct targets Mystery can hit in a chain, including her first pounce. */
export function pounceTargetLimit(rank: number): number {
  if (awakeningTier(rank) >= 0) return ABILITIES.pounce.maxTargets;
  return rank >= 1 ? 2 : 1;
}

/** Damage multiplier for a chained pounce. */
export function chainDamageScale(rank: AbilityRank): number {
  return ABILITIES.pounce.damageScale[rank];
}

/** Feral Frenzy / Bloodlust: pounce cooldown multiplier for the player's current health. */
export function pounceCooldownScale(rank: AbilityRank, health: number, maxHealth: number): number {
  const t = awakeningTier(rank);
  if (t < 0) return 1;
  const f = ABILITIES.pounce.frenzy[t];
  return health > maxHealth * f.healthFraction ? f.cooldownScale : 1;
}

export function nextPounceTarget<T extends CombatTarget>(rank: AbilityRank, hitIds: ReadonlySet<number>,
  origin: Vector2Like, player: Vector2Like, playerRange: number, enemies: T[]): T | undefined {
  if (hitIds.size >= pounceTargetLimit(rank)) return undefined;
  let nearest = ABILITIES.pounce.range ** 2;
  let target: T | undefined;
  for (const enemy of enemies) {
    if (enemy.isDead || hitIds.has(enemy.id) || distanceSq(enemy.position, player) > playerRange ** 2) continue;
    const distance = distanceSq(origin, enemy.position);
    if (distance <= nearest) { target = enemy; nearest = distance; }
  }
  return target;
}

export function secondPounceTarget<T extends CombatTarget>(rank: AbilityRank, firstId: number,
  origin: Vector2Like, player: Vector2Like, playerRange: number, enemies: T[]): T | undefined {
  return nextPounceTarget(rank, new Set([firstId]), origin, player, playerRange, enemies);
}
