import { ABILITIES, awakeningTier } from '../config/abilities';
import { WEAPONS } from '../config/weapons';
import type { PlayerStats } from './types';

/** Ricochet adds bounces to ranged weapons, independently of their innate piercing. */
export function weaponUpgrades(stats: PlayerStats) {
  const arm = WEAPONS[stats.weaponId];
  if (arm.behavior === 'sword') {
    return { extraTargets: 0, mode: 'bounce' as const, retention: 1, pierces: 0, pierceRetention: 1, chainTier: awakeningTier(0) };
  }
  const rank = stats.abilityRanks['ricochet-charm'];
  return {
    extraTargets: rank > 0 ? rank : arm.baseExtraTargets,
    mode: rank > 0 ? 'bounce' as const : arm.extraTargetMode,
    retention: rank > 0 ? ABILITIES.ricochet.retention : arm.extraTargetRetention,
    pierces: rank > 0 && arm.extraTargetMode === 'pierce' ? arm.baseExtraTargets : 0,
    pierceRetention: arm.extraTargetRetention,
    chainTier: awakeningTier(rank)
  };
}
