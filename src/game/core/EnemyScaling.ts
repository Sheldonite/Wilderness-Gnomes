import { BALANCE } from '../config/balance';

function levelsGained(level: number): number {
  return Math.max(0, level - 1);
}

export function scaledEnemyHealth(base: number, level: number, minutes: number): number {
  const { healthPerLevel, healthGrowthPerLevel, healthPerMinute } = BALANCE.enemy;
  const levels = levelsGained(level);
  const healthFromLevel = (base + levels * healthPerLevel) * (1 + levels * healthGrowthPerLevel);
  return Math.round(healthFromLevel + Math.max(0, minutes) * healthPerMinute);
}

/** Reaches half of the configured damage bonus at the given level gain, then keeps rising toward it. */
function damageMultiplier(level: number, { maxDamageBonus, damageHalfBonusLevels }: {
  maxDamageBonus: number;
  damageHalfBonusLevels: number;
}): number {
  const levels = levelsGained(level);
  return 1 + maxDamageBonus * levels / (levels + damageHalfBonusLevels);
}

export function enemyDamageMultiplier(level: number): number {
  return damageMultiplier(level, BALANCE.enemy);
}

export function scaledBossHealth(base: number, level: number, encounterMultiplier = 1): number {
  const growth = 1 + levelsGained(level) * BALANCE.boss.healthGrowthPerLevel;
  return Math.round(base * growth ** 2 * encounterMultiplier);
}

export function bossDamageMultiplier(level: number): number {
  return damageMultiplier(level, BALANCE.boss);
}
