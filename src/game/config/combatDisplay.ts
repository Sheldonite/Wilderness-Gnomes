import { BALANCE } from './balance';

export function displayDamage(amount: number): number {
  return amount * BALANCE.combat.damageMultiplier;
}
