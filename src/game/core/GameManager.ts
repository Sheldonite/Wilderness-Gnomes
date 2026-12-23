import { BALANCE } from '../config/balance';
import { ABILITIES, ABILITY_NAMES, BRIAR_GUARD, awakeningTier, emptyAbilityRanks } from '../config/abilities';
import { BOSS_ABILITY_NAMES } from '../config/bossAbilities';
import { getTreasure, type TreasureId } from '../config/treasures';
import { getWeapon } from '../config/weapons';
import { COMPANION_BY_CHARACTER, COMPANION_NAMES, companionRankForLevel, companionPower, frankieBirdsForRank } from '../config/companions';
import { CHARACTER_PASSIVES } from '../config/playerCharacters';
import type {
  AbilityId,
  BossAbilityId,
  DamageBreakdownEntry,
  DamageSourceId,
  GameRunState,
  HudSnapshot,
  PlayerCharacterId,
  PlayerDefense,
  PlayerStats,
  WeaponId,
  UpgradeSource
} from './types';
import { BossSchedule } from './BossSchedule';
import { bossDamageMultiplier } from './EnemyScaling';
import { createRunId, marketBonuses, type MarketProfile } from './MarketProgress';
import { WOODLAND_SHRINE_REWARD, type ShrineReward } from './RunEvents';

type PlayerDamageSource = 'contact' | 'direct' | 'boss-contact' | 'boss-direct' | 'boss-melee';
type RewardMenu =
  | { source: 'level'; count: number; readyAt: number }
  | { source: 'chest' | 'boss'; treasure?: TreasureId; bossReward: boolean; cache?: boolean };

/** XP needed to finish the given level: exponential early, then a fixed step per level. */
export function xpThreshold(level: number): number {
  const { baseThreshold, thresholdGrowth, linearFromLevel, linearStepXp } = BALANCE.leveling;
  const capped = Math.min(level, linearFromLevel);
  const exponential = baseThreshold * Math.pow(thresholdGrowth, capped - 1);
  return Math.ceil(exponential + Math.max(0, level - linearFromLevel) * linearStepXp);
}

export class GameManager {
  readonly runId = createRunId();
  readonly marketBonuses: ReturnType<typeof marketBonuses>;
  state: GameRunState = 'Playing';
  private readonly pendingMenus: RewardMenu[] = [];
  private currentMenu?: RewardMenu;
  private nextMenuAt = 0;
  private picksMade = 0;
  get upgradeSource(): UpgradeSource { return this.currentMenu?.source ?? 'level'; }
  get upgradeTreasure(): TreasureId | undefined {
    return this.currentMenu?.source !== 'level' ? this.currentMenu?.treasure : undefined;
  }
  get choosingCache(): boolean { return this.currentMenu?.source === 'chest' && !!this.currentMenu.cache; }
  get pickNumber(): number { return this.picksMade + 1; }
  get pickCount(): number { return this.currentMenu?.source === 'level' ? this.currentMenu.count : 1; }
  get pendingUpgrades(): number {
    return this.pendingMenus.reduce((n, menu) => n + (menu.source === 'level' ? menu.count : 1), 0);
  }
  get pendingBossReward(): boolean {
    return this.pendingMenus.some(menu => menu.source !== 'level' && menu.bossReward);
  }
  bossUpgradeAvailable = false;
  /** Set once the final boss falls; the run may continue as an encore. */
  victorious = false;
  private encoreState: 'inactive' | 'offered' | 'active' = 'inactive';
  private playerLevelAtBossSpawn?: number;
  elapsedMs = 0;
  kills = 0;
  bosses = 0;
  level = 1;
  xp = 0;
  xpToNextLevel: number = xpThreshold(1);
  readonly playerStats: PlayerStats;
  private readonly damageTakenMultiplier: number;
  private wardWasUnlocked = false;
  private wardReadyAt = 0;
  private wardProtectedUntil = 0;
  private contactInvulnerableUntil = 0;
  /** Living Bark: leaves currently on the ward, and when the next one regrows. */
  wardLeaves = 0;
  private nextLeafAt = 0;
  private barkBurstPending = false;
  private heartRegenMs = 0;
  private slowUntil = 0;
  private slowFactor = 1;
  rerollsRemaining: number;
  bonusGold = 0;
  readonly wakingWindowMs = 90000;
  readonly wakingGoal = 28;
  wakingKills = 0;
  wakingCompleted = false;
  wakingRewardPending = false;
  readonly comboWindowMs = 2200;
  comboCount = 0;
  comboTimerMs = 0;
  private shrineFrenzyRemainingMs = 0;
  private readonly damageBySource = new Map<DamageSourceId, number>();

  constructor(weaponId: WeaponId = 'spell', marketProfile?: MarketProfile, characterId: PlayerCharacterId = 'wizard',
    readonly bossSchedule = new BossSchedule(), private readonly random: () => number = Math.random) {
    const arm = getWeapon(weaponId);
    this.marketBonuses = marketBonuses(marketProfile);
    const bonuses = this.marketBonuses;
    this.damageTakenMultiplier = bonuses.damageTakenMultiplier * (arm.behavior === 'sword' ? 1 - arm.damageReduction : 1);
    const passive = CHARACTER_PASSIVES[characterId] ?? CHARACTER_PASSIVES.wizard;
    this.rerollsRemaining = 1 + bonuses.extraRerolls + passive.extraRerolls;
    const companionId = COMPANION_BY_CHARACTER[characterId] ?? COMPANION_BY_CHARACTER.wizard;
    this.playerStats = {
      level: 1,
      upgradeCounts: {},
      heartRegen: 0,
      abilityRanks: emptyAbilityRanks(),
      bossAbilityRanks: { crownfire: 0, stormcall: 0, 'phoenix-heart': 0 },
      weaponId: arm.id,
      maxHealth: BALANCE.player.maxHealth + bonuses.extraHealth + passive.extraHealth,
      health: BALANCE.player.maxHealth + bonuses.extraHealth + passive.extraHealth,
      speed: BALANCE.player.speed * bonuses.speedMultiplier * passive.speedMultiplier,
      projectileDamage: arm.projectileDamage * bonuses.damageMultiplier,
      weaponCooldownMs: arm.cooldownMs * bonuses.cooldownMultiplier,
      projectileCount: arm.projectileCount + (arm.behavior === 'sword' ? 0 : bonuses.extraProjectiles),
      harvestBonus: 0,
      characterId,
      companionId,
      companionRank: 0,
      // The bound companion is there from the first step; only its rank changes during a run.
      hasMysteryCompanion: companionId === 'mystery',
      hasMidnightCompanion: companionId === 'midnight',
      hasFrankieCompanion: companionId === 'frankie',
      hasTobiasCompanion: companionId === 'tobias',
      frankieCount: companionId === 'frankie' ? frankieBirdsForRank(0) : 0,
      frankieFeatherBonus: 0,
      mysteryDamage: BALANCE.companion.mysteryDamage * bonuses.mysteryDamageMultiplier,
      mysteryPounceRange: BALANCE.companion.mysteryPounceRange,
      mysteryReturnSpeed: BALANCE.companion.mysteryReturnSpeed,
      shoutAttackSpeedBonus: 0,
      shoutMoveSpeedBonus: 0,
      spellPowerMultiplier: passive.spellPowerMultiplier,
      abilityPowerMultiplier: passive.abilityPowerMultiplier * bonuses.abilityPowerMultiplier,
      xpMagnetRangeMultiplier: passive.xpMagnetRangeMultiplier * bonuses.magnetMultiplier,
      midnightDamageMultiplier: bonuses.midnightDamageMultiplier,
      frankieDamageMultiplier: bonuses.frankieDamageMultiplier,
      tobiasDamageMultiplier: bonuses.tobiasDamageMultiplier,
      shoutRemainingMs: 0,
      shrineAttackSpeedBonus: 0,
      shrineMoveSpeedBonus: 0
    };
    this.applyCompanionRank(false);
  }

  /**
   * Companions grow by themselves. Recomputing from the level (rather than incrementing) keeps
   * skipped levels, boss level jumps and review shortcuts all consistent.
   */
  private applyCompanionRank(announceGrowth = true): void {
    const stats = this.playerStats;
    const rank = companionRankForLevel(this.level);
    if (rank === stats.companionRank) return;
    const grew = rank > stats.companionRank;
    stats.companionRank = rank;
    const power = companionPower(rank);
    const bonuses = this.marketBonuses;
    stats.mysteryDamage = BALANCE.companion.mysteryDamage * power * bonuses.mysteryDamageMultiplier;
    stats.mysteryPounceRange = Math.round(BALANCE.companion.mysteryPounceRange * (1 + .02 * rank));
    if (stats.hasFrankieCompanion) stats.frankieCount = frankieBirdsForRank(rank);
    if (announceGrowth && grew) this.companionGrewTo = rank;
  }

  /** Set when the companion just gained a rank, drained by the scene to announce it once. */
  private companionGrewTo = 0;
  consumeCompanionGrowth(): number {
    const rank = this.companionGrewTo;
    this.companionGrewTo = 0;
    return rank;
  }

  update(deltaMs: number): void {
    if (this.state !== 'Playing') {
      return;
    }

    this.elapsedMs += deltaMs;
    this.playerStats.moveSlow = this.elapsedMs < this.slowUntil ? this.slowFactor : 1;
    if (this.playerStats.heartRegen > 0 && deltaMs > 0) {
      this.heartRegenMs += deltaMs;
      const ticks = Math.floor(this.heartRegenMs / 5000);
      this.heartRegenMs %= 5000;
      this.playerStats.health = Math.min(this.playerStats.maxHealth,
        this.playerStats.health + ticks * this.playerStats.heartRegen);
    }
    if (this.marketBonuses.regenerationPerSecond > 0 && deltaMs > 0) {
      this.playerStats.health = Math.min(this.playerStats.maxHealth,
        this.playerStats.health + this.marketBonuses.regenerationPerSecond * deltaMs / 1000);
    }
    if (this.playerStats.abilityRanks['barkskin-ward'] > 0) this.wardWasUnlocked = true;
    const bark = this.bark;
    if (bark) {
      if (!this.barkGrown) { this.barkGrown = true; this.wardLeaves = bark.leaves; }
      if (this.wardLeaves < bark.leaves && this.elapsedMs >= this.nextLeafAt) {
        this.wardLeaves++;
        this.nextLeafAt = this.elapsedMs + ABILITIES.ward.rechargeMs[this.playerStats.abilityRanks['barkskin-ward']];
      }
    }
    if (this.shrineFrenzyRemainingMs > 0 && deltaMs > 0) {
      this.shrineFrenzyRemainingMs = Math.max(0, this.shrineFrenzyRemainingMs - deltaMs);
      if (this.shrineFrenzyRemainingMs <= 0) {
        this.playerStats.shrineAttackSpeedBonus = 0;
        this.playerStats.shrineMoveSpeedBonus = 0;
      }
    }
    if (this.comboTimerMs > 0 && deltaMs > 0) {
      this.comboTimerMs = Math.max(0, this.comboTimerMs - deltaMs);
      if (this.comboTimerMs === 0) {
        this.comboCount = 0;
      }
    }
    this.openNextMenu();
  }

  private barkGrown = false;
  /** Living Bark / Heartwood settings for the current ward rank, or undefined below the awakening. */
  get bark() {
    const t = awakeningTier(this.playerStats.abilityRanks['barkskin-ward']);
    return t >= 0 ? ABILITIES.ward.bark[t] : undefined;
  }

  /** True once per Living Bark collapse; the scene turns it into a knockback. */
  consumeBarkBurst(): boolean {
    const pending = this.barkBurstPending;
    this.barkBurstPending = false;
    return pending;
  }

  addKill(): void {
    this.recordKill();
  }

  /** Records a kill for total kills, kill-streak combo, and the 90s "Woods are waking" goal. */
  recordKill(): void {
    this.kills += 1;
    this.comboCount += 1;
    this.comboTimerMs = this.comboWindowMs;
    if (!this.wakingCompleted && this.elapsedMs <= this.wakingWindowMs) {
      this.wakingKills = Math.min(this.wakingGoal, this.wakingKills + 1);
      if (this.wakingKills >= this.wakingGoal) {
        this.wakingCompleted = true;
        this.wakingRewardPending = true;
        this.rerollsRemaining += 1;
        this.bonusGold += 8;
      }
    }
  }

  /** Drains the one-shot notification flag when the "Woods are waking" goal is completed. */
  consumeWakingReward(): boolean {
    if (!this.wakingRewardPending) return false;
    this.wakingRewardPending = false;
    return true;
  }

  /** Damage multiplier from active kill-streak combo (1.0x up to 1.35x). */
  getComboDamageMultiplier(): number {
    return 1 + Math.min(0.35, Math.floor(this.comboCount / 5) * 0.05);
  }

  /** XP multiplier from active kill-streak combo (1.0x up to 1.35x). */
  getComboXpMultiplier(): number {
    return this.getComboDamageMultiplier();
  }

  addXp(amount: number, fromCrystal = false): boolean {
    if (this.state !== 'Playing') {
      return false;
    }

    const gained = amount > 0 ? Math.round(amount * this.getComboXpMultiplier()) : amount;
    return this.gainXp(gained, fromCrystal);
  }

  private gainXp(amount: number, fromCrystal = false): boolean {
    if (!Number.isFinite(amount)) return false;
    this.xp += amount;
    if (this.state !== 'Playing' || this.xp < this.xpToNextLevel) {
      return false;
    }

    // Levels, difficulty and companion growth take effect immediately. Only the choices wait.
    const before = this.level;
    while (this.xp >= this.xpToNextLevel) {
      this.xp -= this.xpToNextLevel;
      this.level += 1;
      this.xpToNextLevel = xpThreshold(this.level);
    }
    this.playerStats.level = this.level;
    this.applyCompanionRank();
    const batch = this.pendingMenus.find(menu => menu.source === 'level');
    if (batch) batch.count += this.level - before;
    else this.pendingMenus.push({
      source: 'level', count: this.level - before,
      readyAt: this.elapsedMs + (fromCrystal ? BALANCE.leveling.crystalBatchMs : 0)
    });
    return this.openNextMenu();
  }

  /** Review pages can set the level directly; keep the companion in step with it. */
  syncCompanionToLevel(): void {
    this.playerStats.level = this.level;
    this.applyCompanionRank(false);
  }

  /** Store the actual roll at pickup, even when the menu must wait. */
  openChestUpgrade(source: 'chest' | 'boss' = 'chest', treasure?: TreasureId, bossReward = source === 'boss'): boolean {
    if (this.state !== 'Playing') return false;
    this.pendingMenus.push({ source, treasure, bossReward });
    return this.openNextMenu();
  }

  openCache(): boolean {
    if (this.state !== 'Playing') return false;
    this.pendingMenus.push({ source: 'chest', bossReward: false, cache: true });
    return this.openNextMenu();
  }

  private openNextMenu(): boolean {
    if (this.state !== 'Playing' || this.elapsedMs < this.nextMenuAt) return false;
    const menu = this.pendingMenus[0];
    if (!menu || (menu.source === 'level' && this.elapsedMs < menu.readyAt)) return false;
    this.currentMenu = this.pendingMenus.shift();
    this.bossUpgradeAvailable = menu.source === 'boss';
    this.state = 'LevelUpPaused';
    return true;
  }

  /** Applies to both selected and instant awakenings. Paused time never spends the window. */
  protectAwakening(id: AbilityId): void {
    this.nextMenuAt = Math.max(this.nextMenuAt, this.elapsedMs + BALANCE.leveling.milestoneGapMs);
    if (id === 'barkskin-ward' && this.bark) {
      this.barkGrown = true;
      this.wardLeaves = this.bark.leaves;
    }
  }

  resumeAfterUpgrade(): void {
    if (this.state !== 'LevelUpPaused') return;
    if (this.pickNumber < this.pickCount) {
      this.picksMade++;
      return;
    }
    const boss = this.currentMenu && this.currentMenu.source !== 'level' && this.currentMenu.bossReward;
    const gap = boss ? BALANCE.leveling.milestoneGapMs : BALANCE.leveling.menuGapMs;
    this.nextMenuAt = Math.max(this.nextMenuAt, this.elapsedMs + gap);
    this.currentMenu = undefined;
    this.picksMade = 0;
    this.state = 'Playing';
    this.bossUpgradeAvailable = false;
  }

  /** Consumes one upgrade card reroll if any remain. */
  consumeReroll(): boolean {
    if (this.rerollsRemaining <= 0) return false;
    this.rerollsRemaining -= 1;
    return true;
  }

  /** Forgoes an upgrade pick in exchange for +15 health (capped at maxHealth) and +1 bonus gold. */
  skipUpgradeForBonus(): { healed: number; bonusGold: number } {
    if (this.state === 'GameOver') {
      return { healed: 0, bonusGold: this.bonusGold };
    }
    const before = this.playerStats.health;
    this.playerStats.health = Math.min(this.playerStats.maxHealth, this.playerStats.health + 15);
    this.bonusGold += 1;
    this.resumeAfterUpgrade();
    return { healed: this.playerStats.health - before, bonusGold: this.bonusGold };
  }

  /** Grants the choice-free Woodland Shrine blessing (+HP, frenzy, +bonus gold, XP burst). */
  grantShrineReward(reward: ShrineReward = WOODLAND_SHRINE_REWARD): void {
    if (this.state === 'GameOver') return;
    this.playerStats.health = Math.min(this.playerStats.maxHealth, this.playerStats.health + reward.heal);
    this.bonusGold += reward.bonusGold;
    this.shrineFrenzyRemainingMs = Math.max(this.shrineFrenzyRemainingMs, reward.frenzyMs);
    this.playerStats.shrineAttackSpeedBonus = reward.attackSpeedBonus;
    this.playerStats.shrineMoveSpeedBonus = reward.moveSpeedBonus;
    if (reward.xpBurst > 0) {
      this.gainXp(reward.xpBurst);
    }
  }

  /** Records damage attributed to a weapon, companion, active ability, or boss relic. */
  recordDamage(source: DamageSourceId, amount: number): void {
    if (!Number.isFinite(amount) || amount <= 0) return;
    this.damageBySource.set(source, (this.damageBySource.get(source) ?? 0) + amount);
  }

  /** Returns per-source run damage sorted descending for pause/game-over breakdowns. */
  getDamageBreakdown(): DamageBreakdownEntry[] {
    const labelFor = (source: DamageSourceId): string => {
      if (source === 'weapon') return getWeapon(this.playerStats.weaponId).name;
      if (source === 'companion') return COMPANION_NAMES[this.playerStats.companionId] ?? 'Companion';
      if (source in ABILITY_NAMES) return ABILITY_NAMES[source as AbilityId];
      if (source in BOSS_ABILITY_NAMES) return BOSS_ABILITY_NAMES[source as BossAbilityId];
      return getTreasure(source)?.name ?? source;
    };
    return Array.from(this.damageBySource.entries())
      .filter(([, dmg]) => dmg > 0)
      .map(([id, damage]) => ({ id, label: labelFor(id), damage }))
      .sort((a, b) => b.damage - a.damage);
  }

  pause(reason: 'menu' | 'victory' = 'menu'): void {
    if (this.state === 'Playing') {
      this.state = 'Paused';
      if (reason === 'victory') this.encoreState = 'offered';
    }
  }

  get victoryChoicePending(): boolean { return this.state === 'Paused' && this.encoreState === 'offered'; }

  resume(): void {
    if (this.state === 'Paused') {
      if (this.encoreState === 'offered') {
        this.bossSchedule.startEncore(this.elapsedMs);
        this.encoreState = 'active';
      }
      this.state = 'Playing';
    }
  }

  togglePause(): void {
    if (this.state === 'Playing') {
      this.pause();
      return;
    }

    if (this.state === 'Paused') {
      this.resume();
    }
  }

  startDueBoss(skipCountdown = false) {
    if (this.state !== 'Playing') return;
    const { bossSchedule, elapsedMs } = this;
    const remainingMs = skipCountdown ? bossSchedule.upcoming(elapsedMs)?.remainingMs ?? 0 : 0;
    const next = bossSchedule.startDue(elapsedMs + remainingMs);
    // Keep the spawn level for any projectiles still in flight after the encounter ends.
    if (next) this.playerLevelAtBossSpawn = this.level;
    return next;
  }

  damagePlayer(amount: number, source: PlayerDamageSource = 'direct'): PlayerDefense | undefined {
    if (this.state !== 'Playing') {
      return;
    }

    const isContact = source === 'contact' || source === 'boss-contact';
    if (amount <= 0 || (isContact && this.elapsedMs < this.contactInvulnerableUntil)) return;
    const stats = this.playerStats;
    if (isContact && stats.abilityRanks['barkskin-ward'] > 0 && this.elapsedMs < this.wardProtectedUntil) return;
    const guardRank = stats.weaponId === 'sword' ? stats.abilityRanks['briar-guard'] : 0;
    if (guardRank && (isContact || source === 'boss-melee')) {
      const roll = this.random();
      const dodgeChance = BRIAR_GUARD.dodgeChance[guardRank];
      const avoidChance = dodgeChance + BRIAR_GUARD.parryChance[guardRank];
      if (roll < avoidChance) {
        this.contactInvulnerableUntil = this.elapsedMs + BALANCE.player.contactInvulnerabilityMs;
        return roll < dodgeChance
          ? { kind: 'dodge' }
          : { kind: 'parry', counterDamage: stats.projectileDamage * BRIAR_GUARD.counterScale[guardRank] };
      }
    }
    const bark = this.bark;
    if (isContact && bark) {
      if (!this.barkGrown) { this.barkGrown = true; this.wardLeaves = bark.leaves; }
      if (this.wardLeaves > 0) {
        if (this.wardLeaves === bark.leaves) this.nextLeafAt = this.elapsedMs + ABILITIES.ward.rechargeMs[this.playerStats.abilityRanks['barkskin-ward']];
        this.wardLeaves--;
        this.wardProtectedUntil = this.elapsedMs + ABILITIES.ward.protectionMs;
        if (this.wardLeaves === 0) this.barkBurstPending = true;
        return;
      }
    } else if (isContact && this.playerStats.abilityRanks['barkskin-ward'] > 0) {
      if (!this.wardWasUnlocked) { this.wardWasUnlocked = true; this.wardReadyAt = this.elapsedMs; }
      if (this.elapsedMs >= this.wardReadyAt) {
        this.wardProtectedUntil = this.elapsedMs + ABILITIES.ward.protectionMs;
        this.wardReadyAt = this.elapsedMs + ABILITIES.ward.rechargeMs[this.playerStats.abilityRanks['barkskin-ward']];
        return;
      }
    }
    const fromBoss = source === 'boss-contact' || source === 'boss-direct' || source === 'boss-melee';
    let damage = amount * this.damageTakenMultiplier;
    if (fromBoss) damage *= bossDamageMultiplier(this.playerLevelAtBossSpawn ?? this.level);
    if (this.encoreState === 'active') {
      const { encore } = BALANCE;
      damage *= fromBoss ? encore.bossDamageMultiplier : encore.enemyDamageMultiplier;
    }
    const healthBefore = this.playerStats.health;
    this.playerStats.health = Math.max(0, healthBefore - damage * BALANCE.combat.damageMultiplier);
    if (this.playerStats.health < healthBefore) {
      this.contactInvulnerableUntil = this.elapsedMs + BALANCE.player.contactInvulnerabilityMs;
    }
    if (this.playerStats.health <= 0) {
      this.state = 'GameOver';
    }
  }

  /** Hinder the player's movement to `factor` of normal for a while (the strongest current slow wins). */
  slowPlayer(ms: number, factor: number): void {
    if (this.elapsedMs >= this.slowUntil || factor <= this.slowFactor) this.slowFactor = factor;
    this.slowUntil = Math.max(this.slowUntil, this.elapsedMs + ms);
    this.playerStats.moveSlow = this.slowFactor;
  }

  get playerSlowed(): boolean { return this.elapsedMs < this.slowUntil; }

  /** End the run on the player's terms (after a victory). */
  finishRun(): void {
    if (this.state === 'Playing' || this.state === 'Paused') this.state = 'GameOver';
  }

  getDifficultyMinutes(): number {
    return this.elapsedMs / 60000;
  }

  get wardStatus(): 'locked' | 'ready' | 'protecting' | 'recharging' {
    if (!this.playerStats.abilityRanks['barkskin-ward']) return 'locked';
    if (this.elapsedMs < this.wardProtectedUntil) return 'protecting';
    if (this.bark) return this.wardLeaves > 0 ? 'ready' : 'recharging';
    return this.elapsedMs >= this.wardReadyAt ? 'ready' : 'recharging';
  }

  getHudSnapshot(): HudSnapshot {
    const nextBoss = this.bossSchedule.upcoming(this.elapsedMs);
    const wardMaxLeaves = this.bark?.leaves ?? (this.playerStats.abilityRanks['barkskin-ward'] > 0 ? 1 : 0);
    const wardStatus = this.wardStatus;
    const wardLeaves = this.bark ? this.wardLeaves : (wardStatus === 'ready' ? 1 : 0);
    return {
      pendingUpgrades: this.pendingUpgrades,
      health: this.playerStats.health,
      maxHealth: this.playerStats.maxHealth,
      xp: this.xp,
      xpToNextLevel: this.xpToNextLevel,
      level: this.level,
      elapsedSeconds: Math.floor(this.elapsedMs / 1000),
      kills: this.kills,
      rerollsRemaining: this.rerollsRemaining,
      bonusGold: this.bonusGold,
      wardStatus,
      wardLeaves,
      wardMaxLeaves,
      shoutRemainingMs: this.playerStats.shoutRemainingMs ?? 0,
      harvestBonus: this.playerStats.harvestBonus,
      nextBossRemainingMs: nextBoss?.remainingMs,
      nextBossName: nextBoss?.name,
      wakingProgress: Math.min(1, this.wakingKills / this.wakingGoal),
      wakingRemainingMs: Math.max(0, this.wakingWindowMs - this.elapsedMs),
      wakingKills: this.wakingKills,
      wakingGoal: this.wakingGoal,
      wakingCompleted: this.wakingCompleted,
      comboCount: this.comboCount,
      comboMultiplier: this.getComboDamageMultiplier(),
      comboTimerRatio: this.comboCount > 0 ? Math.max(0, Math.min(1, this.comboTimerMs / this.comboWindowMs)) : 0
    };
  }
}
