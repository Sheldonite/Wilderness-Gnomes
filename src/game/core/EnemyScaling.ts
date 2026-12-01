import { BALANCE } from '../config/balance';

function levelsGained(level: number): number {
  return Math.max(0, level - 1);
}

export function scaledEnemyHealth(base: number, level: number, minutes: number): number {
  const { healthPerLevel, healthPerMinute } = BALANCE.enemy;
  return Math.round(base + levelsGained(level) * healthPerLevel + Math.max(0, minutes) * healthPerMinute);
}

export function enemyDamageMultiplier(level: number): number {
  const { damagePerLevel, maxDamageBonus } = BALANCE.enemy;
  return 1 + Math.min(maxDamageBonus, levelsGained(level) * damagePerLevel);
}

export function scaledBossHealth(base: number, level: number, encounterMultiplier = 1): number {
  return Math.round(base * (1 + levelsGained(level) * BALANCE.boss.healthPerLevel) * encounterMultiplier);
}

export function bossDamageMultiplier(level: number): number {
  const { damagePerLevel, maxDamageBonus } = BALANCE.boss;
  return 1 + Math.min(maxDamageBonus, levelsGained(level) * damagePerLevel);
}
