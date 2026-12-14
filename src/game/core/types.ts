import type { TreasureId } from '../config/treasures';

export type GameRunState = 'Start' | 'Playing' | 'Paused' | 'LevelUpPaused' | 'GameOver';

export type UpgradeId =
  | AbilityId
  | BossAbilityId
  | TreasureId
  | 'projectile-damage'
  | 'fire-rate'
  | 'move-speed'
  | 'max-health'
  | 'projectile-count';

export type AbilityId = 'ricochet-charm' | 'firefly-orbit' | 'bramble-snare' | 'spore-trail'
  | 'acorn-shower' | 'barkskin-ward' | 'woodland-magnet'
  | 'ribbon-sweep' | 'inspiring-shout' | 'dizzying-flurry' | 'briar-guard';

export type PlayerDefense = { kind: 'dodge' } | { kind: 'parry'; counterDamage: number };

/** Every wanderer, and the one companion bound to each of them. */
export type PlayerCharacterId = 'wizard' | 'hailey' | 'sheldon' | 'ron';
export type CompanionId = 'mystery' | 'midnight' | 'frankie' | 'tobias';
export type AbilityRank = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
export type BossAbilityId = 'crownfire' | 'stormcall' | 'phoenix-heart';
export type UpgradeSource = 'level' | 'chest' | 'boss';
export type AbilityRanks = Record<AbilityId, AbilityRank>;
export type WeaponId = 'spell' | 'crossbow' | 'boomerang' | 'lantern' | 'sword';
export type DamageSourceId = 'weapon' | 'companion' | 'traveling-marionette' | 'borrowed-herd-banner' | AbilityId | BossAbilityId;

export interface DamageBreakdownEntry {
  id: DamageSourceId;
  label: string;
  damage: number;
}

export interface Vector2Like {
  x: number;
  y: number;
}

export interface PlayerStats {
  /** Health restored every five active seconds by Hardier Heart. */
  heartRegen: number;
  /** Current player level; ability ranks past the awakening are gated on it. */
  level: number;
  upgradeCounts: Partial<Record<UpgradeId, number>>;
  abilityRanks: AbilityRanks;
  bossAbilityRanks: Record<BossAbilityId, AbilityRank>;
  weaponId: WeaponId;
  maxHealth: number;
  health: number;
  speed: number;
  projectileDamage: number;
  weaponCooldownMs: number;
  projectileCount: number;
  /** Harvest Wind: temporary projectile damage bonus, refreshed by the ability simulation each frame. */
  harvestBonus: number;
  /** Which wanderer is being played; gates the abilities only they can learn. */
  characterId: PlayerCharacterId;
  /** The companion bound to that wanderer. Always present, never chosen. */
  companionId: CompanionId;
  /** Matches the player level through rank 10 and determines the companion's ability tier. */
  companionRank: number;
  hasMysteryCompanion: boolean;
  hasMidnightCompanion: boolean;
  hasFrankieCompanion: boolean;
  hasTobiasCompanion: boolean;
  frankieCount: number;
  frankieFeatherBonus: number;
  mysteryDamage: number;
  mysteryPounceRange: number;
  mysteryReturnSpeed: number;
  /** Inspiring Shout: multipliers the shout is currently granting, refreshed each frame. */
  shoutAttackSpeedBonus: number;
  shoutMoveSpeedBonus: number;
  /** Movement multiplier from being shaken (Wonky's bellow); 1 when unhindered. Refreshed each frame. */
  moveSlow?: number;
  /** Passive multiplier for primary weapon shots (used by Nick). */
  spellPowerMultiplier?: number;
  /** Passive multiplier for active ability damage (used by Nick). */
  abilityPowerMultiplier?: number;
  /** Multiplier for XP orb magnet pickup radius (used by Hailey). */
  xpMagnetRangeMultiplier?: number;
  /** Market charm multipliers for companions (Wayfinder/Mooncat/Midnight/Frankie/Tobias). */
  midnightDamageMultiplier?: number;
  frankieDamageMultiplier?: number;
  tobiasDamageMultiplier?: number;
  /** Remaining duration (ms) for active Inspiring Shout buff, for HUD display. */
  shoutRemainingMs?: number;
  /** Temporary attack-speed bonus from a Woodland Shrine blessing. */
  shrineAttackSpeedBonus?: number;
  /** Temporary move-speed bonus from a Woodland Shrine blessing. */
  shrineMoveSpeedBonus?: number;
}

export interface UpgradeDefinition {
  id: UpgradeId;
  title: string;
  description: string;
  category?: string;
  rank?: AbilityRank;
  isAvailable?: (stats: PlayerStats) => boolean;
  apply: (stats: PlayerStats) => void;
}

export interface HudSnapshot {
  pendingUpgrades?: number;
  health: number;
  maxHealth: number;
  xp: number;
  xpToNextLevel: number;
  level: number;
  elapsedSeconds: number;
  kills: number;
  rerollsRemaining?: number;
  bonusGold?: number;
  goldBalance?: number;
  runGold?: number;
  dashCooldownRatio?: number;
  wardStatus?: 'locked' | 'ready' | 'protecting' | 'recharging';
  wardLeaves?: number;
  wardMaxLeaves?: number;
  shoutRemainingMs?: number;
  harvestBonus?: number;
  nextBossRemainingMs?: number;
  nextBossName?: string;
  wakingProgress?: number;
  wakingRemainingMs?: number;
  wakingKills?: number;
  wakingGoal?: number;
  wakingCompleted?: boolean;
  comboCount?: number;
  comboMultiplier?: number;
  comboTimerRatio?: number;
}
