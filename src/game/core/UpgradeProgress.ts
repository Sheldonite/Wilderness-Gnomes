import { ABILITIES, ABILITY_IDS, ABILITY_NAMES, BRIAR_GUARD, MAX_ABILITY_RANK, awakeningTier, briarGuardSummary, isAscended, isAwakened, tierName } from '../config/abilities';
import { BALANCE } from '../config/balance';
import { BOSS_ABILITY_IDS, BOSS_ABILITY_NAMES, MAX_BOSS_RANK, bossPower, isBossAbility } from '../config/bossAbilities';
import { ALL_TREASURES, getTreasure } from '../config/treasures';
import { displayDamage } from '../config/combatDisplay';
import { PROJECTILE_DAMAGE_UPGRADE, WEAPON_STAT_UPGRADES } from '../config/weapons';
import type { AbilityId, PlayerStats, UpgradeDefinition, UpgradeId } from './types';

const STAT_NAMES: Partial<Record<UpgradeId, string>> = {
  'projectile-damage': 'Sharper Spell', 'fire-rate': 'Quicker Hex', 'move-speed': 'Restless Boots',
  'max-health': 'Hardier Heart', 'projectile-count': 'Split Charm'
};
export const isAbility = (id: UpgradeId): id is AbilityId => ABILITY_IDS.includes(id as AbilityId);
export const isRanked = (id: UpgradeId): boolean => isAbility(id) || isBossAbility(id);
export const upgradeMaxRank = (id: UpgradeId): number => isBossAbility(id) ? MAX_BOSS_RANK : MAX_ABILITY_RANK;
export function upgradeRank(id: UpgradeId, stats: PlayerStats): number {
  if (isBossAbility(id)) return stats.bossAbilityRanks[id];
  if (isAbility(id)) return stats.abilityRanks[id];
  return stats.upgradeCounts[id] ?? 0;
}
export function upgradeName(id: UpgradeId, stats: PlayerStats): string {
  if (isBossAbility(id)) return BOSS_ABILITY_NAMES[id];
  if (isAbility(id)) return ABILITY_NAMES[id];
  return getTreasure(id)?.name ?? WEAPON_STAT_UPGRADES[stats.weaponId]?.[id]?.title ?? STAT_NAMES[id]!;
}
export function upgradeBenefit(id: UpgradeId, stats: PlayerStats): string {
  const rank = upgradeRank(id, stats);
  const treasure = getTreasure(id);
  if (treasure) return rank ? treasure.description : 'Not collected yet';
  if (isBossAbility(id)) {
    if (!rank) return 'Not claimed from a boss yet';
    const power = bossPower(id, rank);
    if (id === 'crownfire') return `${displayDamage(power.damage)} damage · ${power.radius}px radius · every 4s`;
    if (id === 'stormcall') return `${displayDamage(power.damage)} damage · ${power.targets} targets · every 3.5s`;
    return `${power.heal} healing + ${displayDamage(power.damage)} damage · every 10s`;
  }
  if (isAbility(id) && !rank) return 'Not learned yet';
  if (id === 'briar-guard') return briarGuardSummary(rank);
  if (isAbility(id) && isAwakened(rank)) return `${isAscended(rank) ? 'Ascended' : 'Awakened'}: ${tierName(id, rank)} (rank ${rank})`;
  switch (id) {
    case 'ricochet-charm': return `${rank} extra bounces`;
    case 'firefly-orbit': return `${ABILITIES.firefly.count[rank]} orbiting fireflies`;
    case 'bramble-snare': return `${Math.round(ABILITIES.bramble.slow[rank] * 100)}% slow · ${ABILITIES.bramble.lifeMs[rank] / 1000}s duration`;
    case 'spore-trail': return `${displayDamage(ABILITIES.spore.damagePerSecond[rank])} damage / second`;
    case 'acorn-shower': return `${displayDamage(ABILITIES.acorn.damage[rank])} damage · ${ABILITIES.acorn.radius[rank]} radius`;
    case 'barkskin-ward': return `${ABILITIES.ward.rechargeMs[rank] / 1000}s shield recharge`;
    case 'woodland-magnet': return `${ABILITIES.magnet.cooldownMs[rank] / 1000}s interval · ${ABILITIES.magnet.range[rank]} range`;
    case 'projectile-damage': return `${Number(displayDamage(stats.projectileDamage).toFixed(2))} damage per ${stats.weaponId === 'sword' ? 'swing' : 'shot'}`;
    case 'fire-rate': return `${(stats.weaponCooldownMs / 1000).toFixed(2)}s between ${stats.weaponId === 'sword' ? 'swings' : 'shots'}`;
    case 'projectile-count': return `${stats.projectileCount} shots per volley`;
    case 'max-health': return `${stats.maxHealth} max health · Regen ${stats.heartRegen} HP/5s`;
    case 'move-speed': return `${Number(stats.speed.toFixed(2))} movement speed`;
    case 'ribbon-sweep': return `${displayDamage(ABILITIES.ribbon.damage[rank])} damage · ${ABILITIES.ribbon.knockback[rank]} knockback`;
    case 'inspiring-shout': return `+${Math.round(ABILITIES.shout.attackSpeed[rank] * 100)}% attack speed · +${Math.round(ABILITIES.shout.moveSpeed[rank] * 100)}% movement`;
    case 'dizzying-flurry': return `${displayDamage(ABILITIES.flurry.damage[rank])} damage a hit · ${ABILITIES.flurry.radius[rank]} radius`;
    default: return '';
  }
}
export function upgradePreview(choice: UpgradeDefinition, stats: PlayerStats) {
  const current = upgradeRank(choice.id, stats);
  const treasure = getTreasure(choice.id);
  if (treasure) {
    return { current, next: 1, capped: false, maxRank: 1, before: upgradeBenefit(choice.id, stats), after: treasure.description };
  }
  const nextStats = { ...stats, abilityRanks: { ...stats.abilityRanks }, bossAbilityRanks: { ...stats.bossAbilityRanks }, upgradeCounts: { ...stats.upgradeCounts } };
  choice.apply(nextStats);
  nextStats.upgradeCounts[choice.id] = current + 1;
  return { current, next: current + 1, capped: isRanked(choice.id), maxRank: upgradeMaxRank(choice.id),
    before: upgradeBenefit(choice.id, stats), after: upgradeBenefit(choice.id, nextStats) };
}

/** Only show values this pick changes, so repeat upgrades stay easy to compare. */
export function upgradeChanges(choice: UpgradeDefinition, stats: PlayerStats): string {
  if (getTreasure(choice.id)) return '';
  const next = { ...stats, abilityRanks: { ...stats.abilityRanks }, bossAbilityRanks: { ...stats.bossAbilityRanks }, upgradeCounts: { ...stats.upgradeCounts } };
  choice.apply(next);
  const metrics = (s: PlayerStats): Record<string, number> => {
    const id = choice.id, r = upgradeRank(id, s), c = ABILITIES;
    if (isBossAbility(id)) {
      const p = bossPower(id, r);
      return { Damage: displayDamage(p.damage), Range: p.radius, ...(Number.isFinite(p.targets) ? { Targets: p.targets } : {}), ...(p.heal ? { Healing: p.heal } : {}) };
    }
    const t = Math.max(0, awakeningTier(r));
    switch (id) {
      case 'projectile-damage': return { Damage: displayDamage(s.projectileDamage) };
      case 'fire-rate': return { 'Cooldown (s)': s.weaponCooldownMs / 1000 };
      case 'move-speed': return { Speed: s.speed };
      case 'max-health': return { 'Max health': s.maxHealth, Health: s.health, 'Regen (HP/5s)': s.heartRegen };
      case 'projectile-count': return { Shots: s.projectileCount };
      case 'ricochet-charm': return { Bounces: r };
      case 'firefly-orbit': return { Fireflies: c.firefly.count[r], Damage: displayDamage(isAwakened(r) ? c.firefly.swarm[t].damage : c.firefly.damage) };
      case 'bramble-snare': return { 'Slow (%)': Math.round(c.bramble.slow[r] * 100), 'Duration (s)': c.bramble.lifeMs[r] / 1000, 'Damage/s': isAwakened(r) ? displayDamage(c.bramble.thornwall[t].damagePerSecond) : 0 };
      case 'spore-trail': return { 'Damage/s': displayDamage(c.spore.damagePerSecond[r]), 'Duration (s)': (isAwakened(r) ? c.spore.bloom[t].lifeMs : c.spore.lifeMs) / 1000 };
      case 'acorn-shower': return { Damage: displayDamage(c.acorn.damage[r]), Radius: c.acorn.radius[r], 'Cooldown (s)': (isAwakened(r) ? c.acorn.oak[t].cooldownMs : c.acorn.cooldownMs) / 1000 };
      case 'barkskin-ward': return { Shields: isAwakened(r) ? c.ward.bark[t].leaves : 1, 'Recharge (s)': c.ward.rechargeMs[r] / 1000 };
      case 'briar-guard': return { 'Dodge (%)': BRIAR_GUARD.dodgeChance[r] * 100, 'Parry (%)': BRIAR_GUARD.parryChance[r] * 100, 'Counter damage (%)': BRIAR_GUARD.counterScale[r] * 100 };
      case 'woodland-magnet': return { Range: c.magnet.range[r], 'Cooldown (s)': c.magnet.cooldownMs[r] / 1000, 'Bonus damage (%)': isAwakened(r) ? Math.round(c.magnet.harvest[t].maxBonus * 100) : 0 };
      case 'ribbon-sweep': return { Damage: displayDamage(c.ribbon.damage[r]), Knockback: c.ribbon.knockback[r], Arc: isAwakened(r) ? c.ribbon.cyclone[t].arcDegrees : c.ribbon.arcDegrees };
      case 'inspiring-shout': return { 'Attack speed (%)': Math.round(c.shout.attackSpeed[r] * 100), 'Move speed (%)': Math.round(c.shout.moveSpeed[r] * 100), 'Healing/s': isAwakened(r) ? c.shout.anthem[t].healPerSecond : 0 };
      case 'dizzying-flurry': return { Damage: displayDamage(c.flurry.damage[r]), Radius: c.flurry.radius[r], 'Spin (s)': (isAwakened(r) ? c.flurry.vortex[t].durationMs : c.flurry.durationMs) / 1000 };
      default: return {};
    }
  };
  const before = metrics(stats), after = metrics(next);
  const format = (value: number) => Number(value.toFixed(2));
  return Object.entries(after).filter(([label, value]) => value !== before[label])
    .map(([label, value]) => `${label}: ${format(before[label])} → ${format(value)}`).join(' · ');
}

/** A compact effect summary for choosing cards; full descriptions remain available. */
export function upgradeSummary(choice: UpgradeDefinition, stats: PlayerStats): string {
  const treasure = getTreasure(choice.id);
  if (treasure) return treasure.description;
  const id = choice.id, rank = choice.rank ?? upgradeRank(id, stats) + 1;
  const c = ABILITIES, pct = (value: number) => Math.round(value * 100);
  if (id === 'briar-guard') return `${briarGuardSummary(rank)}.`;
  if (isBossAbility(id)) {
    const p = bossPower(id, rank);
    if (id === 'crownfire') return `Fire ring: ${displayDamage(p.damage)} damage every 4s.`;
    if (id === 'stormcall') return `Lightning hits ${p.targets} foes for ${displayDamage(p.damage)} damage.`;
    return `Heal ${p.heal} health + deal ${displayDamage(p.damage)} area damage every 10s.`;
  }
  if (isAbility(id) && isAwakened(rank)) {
    const tier = awakeningTier(rank);
    switch (id) {
      case 'ricochet-charm': return `Full-damage bounces + ${c.ricochet.chain[tier].splitCount} seeking bolts.`;
      case 'firefly-orbit': return `${c.firefly.count[rank]} hunting fireflies. ${displayDamage(c.firefly.swarm[tier].damage)} damage each.`;
      case 'bramble-snare': return `Thorns root, block shots, and deal ${displayDamage(c.bramble.thornwall[tier].damagePerSecond)} damage/s. ${c.bramble.lifeMs[rank] / 1000}s duration.`;
      case 'spore-trail': return `Spreading mushrooms: ${displayDamage(c.spore.damagePerSecond[rank])} damage/s for ${c.spore.bloom[tier].lifeMs / 1000}s.`;
      case 'acorn-shower': return `Rolling acorns: ${displayDamage(c.acorn.damage[rank])} damage, then ${c.acorn.oak[tier].shardCount} shards.`;
      case 'barkskin-ward': return `${c.ward.bark[tier].leaves} shields. Regrow every ${c.ward.rechargeMs[rank] / 1000}s. Burst when depleted.`;
      case 'woodland-magnet': return `Pull XP from ${c.magnet.range[rank]} range. Gain up to +${pct(c.magnet.harvest[tier].maxBonus)}% damage${isAscended(rank) ? ' + healing' : ''}.`;
      case 'ribbon-sweep': return `Ribbons whirl all the way around for ${displayDamage(c.ribbon.damage[rank])} damage, then echo again.`;
      case 'inspiring-shout': return `+${pct(c.shout.attackSpeed[rank])}% attack speed and ${c.shout.anthem[tier].healPerSecond} healing a second.`;
      case 'dizzying-flurry': return `${c.flurry.vortex[tier].durationMs / 1000}s spin that drags foes in and slows them ${pct(c.flurry.vortex[tier].slow)}%.`;
    }
  }
  const weaponStatCopy = WEAPON_STAT_UPGRADES[stats.weaponId]?.[id];
  switch (id) {
    case 'projectile-damage': return weaponStatCopy ? `${weaponStatCopy.description}.` : `+${displayDamage(PROJECTILE_DAMAGE_UPGRADE)} damage per shot.`;
    case 'fire-rate': return `${weaponStatCopy?.description ?? 'Shot cooldown'}: ${(stats.weaponCooldownMs / 1000).toFixed(2)}s → ${(Math.max(160, Math.floor(stats.weaponCooldownMs * .85)) / 1000).toFixed(2)}s.`;
    case 'move-speed': return '+24 movement speed.';
    case 'max-health': return '+20 max health. Heal 20. +1 HP/5s.';
    case 'projectile-count': return weaponStatCopy ? `${weaponStatCopy.description}.` : '+1 shot per volley.';
    case 'ribbon-sweep': return `Wide ribbon arc: ${displayDamage(c.ribbon.damage[rank])} damage, knocks foes back ${c.ribbon.knockback[rank]}.`;
    case 'inspiring-shout': return `Rally for ${c.shout.durationMs / 1000}s: +${pct(c.shout.attackSpeed[rank])}% attack speed, +${pct(c.shout.moveSpeed[rank])}% movement.`;
    case 'dizzying-flurry': return `Staff spin: ${displayDamage(c.flurry.damage[rank])} damage a hit within ${c.flurry.radius[rank]} pixels.`;
    case 'ricochet-charm': return `Shots bounce to ${rank} extra ${rank === 1 ? 'foe' : 'foes'}.`;
    case 'firefly-orbit': return `${c.firefly.count[rank]} orbiting fireflies. ${displayDamage(c.firefly.damage)} damage each.`;
    case 'bramble-snare': return `Roots slow foes ${pct(c.bramble.slow[rank])}% for ${c.bramble.lifeMs[rank] / 1000}s.`;
    case 'spore-trail': return `Leave mushrooms that deal ${displayDamage(c.spore.damagePerSecond[rank])} damage/s.`;
    case 'acorn-shower': return `Falling acorns: ${displayDamage(c.acorn.damage[rank])} area damage every 4s.`;
    case 'barkskin-ward': return `Block a hit every ${c.ward.rechargeMs[rank] / 1000}s.`;
    case 'woodland-magnet': return `Pull XP from ${c.magnet.range[rank]} range every ${c.magnet.cooldownMs[rank] / 1000}s.`;
    default: return '';
  }
}
export function ownedUpgrades(stats: PlayerStats): UpgradeId[] {
  const treasureIds = ALL_TREASURES.map(treasure => treasure.id);
  return [...ABILITY_IDS, ...treasureIds, ...BOSS_ABILITY_IDS, ...Object.keys(STAT_NAMES) as UpgradeId[]]
    .filter(id => upgradeRank(id, stats) > 0);
}
