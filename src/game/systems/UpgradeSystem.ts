import { BALANCE } from '../config/balance';
import { ABILITY_IDS, ABILITY_NAMES, ASCENSION_RANK, AWAKENING_RANK, MAX_ABILITY_RANK, abilityAllowed, describeAbility, rankUnlocked, tierName } from '../config/abilities';
import { displayDamage } from '../config/combatDisplay';
import { PROJECTILE_DAMAGE_UPGRADE, WEAPON_STAT_UPGRADES } from '../config/weapons';
import { BOSS_ABILITY_IDS, BOSS_ABILITY_NAMES, MAX_BOSS_RANK, describeBossAbility, isBossAbility } from '../config/bossAbilities';
import { getTreasure, type TreasureId } from '../config/treasures';
import type { GameManager } from '../core/GameManager';
import type { AbilityId, AbilityRank, PlayerStats, UpgradeDefinition, UpgradeSource } from '../core/types';

export class UpgradeSystem {
  constructor(private readonly random: () => number = Math.random) {}
  private readonly upgrades: UpgradeDefinition[] = [
    {
      id: 'projectile-damage',
      title: 'Sharper Spell',
      description: `+${displayDamage(PROJECTILE_DAMAGE_UPGRADE)} projectile damage`,
      apply: (stats) => {
        stats.projectileDamage += PROJECTILE_DAMAGE_UPGRADE;
      }
    },
    {
      id: 'fire-rate',
      title: 'Quicker Hex',
      description: 'Fire 15% faster',
      isAvailable: (stats) => stats.weaponCooldownMs > 160,
      apply: (stats) => {
        stats.weaponCooldownMs = Math.max(160, Math.floor(stats.weaponCooldownMs * 0.85));
      }
    },
    {
      id: 'move-speed',
      title: 'Restless Boots',
      description: '+24 movement speed',
      apply: (stats) => {
        stats.speed += 24;
      }
    },
    {
      id: 'max-health',
      title: 'Hardier Heart',
      description: '+20 max health, heal 20, and +1 health every 5 seconds per pick',
      apply: (stats) => {
        stats.maxHealth += 20;
        stats.heartRegen += 1;
        stats.health = Math.min(stats.maxHealth, stats.health + 20);
      }
    },
    {
      id: 'projectile-count',
      title: 'Split Charm',
      description: `+1 projectile per volley (up to ${BALANCE.leveling.maxSplitPicks} picks)`,
      isAvailable: (stats) => stats.weaponId !== 'sword' &&
        (stats.upgradeCounts['projectile-count'] ?? 0) < BALANCE.leveling.maxSplitPicks,
      apply: (stats) => {
        stats.projectileCount += 1;
      }
    },
  ];

  /** Ordinary chests give every eligible owned ability an equal chance at its next rank. */
  getInstantChestUpgrade(stats: PlayerStats): UpgradeDefinition {
    const pool = this.getAvailable(stats);
    const owned = pool.filter(choice => choice.rank !== undefined && choice.rank > 1);
    const unlocks = pool.filter(choice => choice.rank === 1);
    // If every ability is capped or locked, the remaining pool contains only valid stats.
    const candidates = owned.length ? owned : unlocks.length ? unlocks : pool;
    return candidates[Math.floor(this.random() * candidates.length)];
  }

  getChoices(stats: PlayerStats, chestTreasure?: TreasureId, source: UpgradeSource = chestTreasure ? 'chest' : 'level'): UpgradeDefinition[] {
    const pool = this.getAvailable(stats);
    const treasure = this.treasureChoice(stats, chestTreasure);
    const choices: UpgradeDefinition[] = treasure ? [treasure] : [];
    const choose = (candidates: UpgradeDefinition[]) => {
      const picked = this.pickWeighted(candidates, stats);
      if (picked) choices.push(picked);
    };
    const unlocks = pool.filter(u => u.rank === 1);
    const firstGuard = source === 'level' && stats.level === 2 && unlocks.find(u => u.id === 'briar-guard');
    if (firstGuard) choices.push(firstGuard);
    else choose(unlocks);
    choose(pool.filter(u => u.rank !== undefined && u.rank > 1));
    while (choices.length < BALANCE.leveling.choices) {
      const remaining = pool.filter(u => !choices.some(choice => choice.id === u.id));
      if (!remaining.length) break;
      choose(remaining);
    }
    return this.shuffle(choices);
  }

  private pickWeighted(candidates: UpgradeDefinition[], stats: PlayerStats): UpgradeDefinition | undefined {
    if (!candidates.length) return undefined;
    if (candidates.length === 1) return candidates[0];
    const weights = candidates.map(u => {
      if (u.rank === undefined) return 1;
      if (u.rank > 1) {
        const currentRank = Math.max(1, stats.abilityRanks[u.id as AbilityId] ?? (u.rank - 1));
        return 1.8 + currentRank * 0.25;
      }
      return 1;
    });
    const total = weights.reduce((sum, w) => sum + w, 0);
    let roll = this.random() * total;
    for (let i = 0; i < candidates.length; i++) {
      roll -= weights[i];
      if (roll <= 0) return candidates[i];
    }
    return candidates[candidates.length - 1];
  }

  applyUpgrade(upgrade: UpgradeDefinition, stats: PlayerStats): void {
    if (isBossAbility(upgrade.id)) return;
    if (upgrade.rank !== undefined && stats.abilityRanks[upgrade.id as AbilityId] !== upgrade.rank - 1) return;
    if (upgrade.isAvailable && !upgrade.isAvailable(stats)) return;
    upgrade.apply(stats);
    stats.upgradeCounts[upgrade.id] = (stats.upgradeCounts[upgrade.id] ?? 0) + 1;
  }

  getAvailable(stats: PlayerStats): UpgradeDefinition[] {
    const canRank = (id: AbilityId, s: PlayerStats) => s.abilityRanks[id] < MAX_ABILITY_RANK &&
      rankUnlocked(s.abilityRanks[id] + 1, s.level) && abilityAllowed(id, s.characterId, s.weaponId);
    const abilities = ABILITY_IDS.filter(id => canRank(id, stats)).map(id => {
      const rank = (stats.abilityRanks[id] + 1) as AbilityRank;
      const tier = rank === AWAKENING_RANK || rank === ASCENSION_RANK ? tierName(id, rank) : undefined;
      return {
        id, rank, title: tier ? `${ABILITY_NAMES[id]}: ${tier}` : ABILITY_NAMES[id],
        description: describeAbility(id, rank, stats.weaponId),
        category: rank === 1 ? 'NEW ABILITY' : rank === AWAKENING_RANK ? 'AWAKENING' : rank === ASCENSION_RANK ? 'ASCENSION' : `RANK ${rank} OF ${MAX_ABILITY_RANK}`,
        isAvailable: (s: PlayerStats) => s.abilityRanks[id] === rank - 1 && canRank(id, s),
        apply: (s: PlayerStats) => { s.abilityRanks[id] = rank; }
      };
    });
    return [...this.upgrades.filter(u => !u.isAvailable || u.isAvailable(stats)).map(u => this.flavor(u, stats)), ...abilities];
  }

  getBossChoices(stats: PlayerStats, chestTreasure?: TreasureId): UpgradeDefinition[] {
    const relics = BOSS_ABILITY_IDS.filter(id => stats.bossAbilityRanks[id] < MAX_BOSS_RANK).map(id => {
      const rank = (stats.bossAbilityRanks[id] + 1) as AbilityRank;
      return { id, rank, title: BOSS_ABILITY_NAMES[id], category: 'BOSS RELIC',
        description: `${describeBossAbility(id, rank)} Only boss chests can upgrade this ability.`,
        isAvailable: (s: PlayerStats) => s.bossAbilityRanks[id] === rank - 1,
        apply: (s: PlayerStats) => { s.bossAbilityRanks[id] = rank; } };
    });
    const treasure = this.treasureChoice(stats, chestTreasure);
    if (!treasure) return relics;
    const slots = BALANCE.leveling.choices - 1;
    const choices = this.shuffle(relics).slice(0, slots);
    if (choices.length < slots) choices.push(...this.getChoices(stats, undefined, 'boss').slice(0, slots - choices.length));
    return this.shuffle([...choices, treasure]);
  }

  applyBossUpgrade(upgrade: UpgradeDefinition, game: GameManager): boolean {
    if (game.state !== 'LevelUpPaused' || game.upgradeSource !== 'boss' || !game.bossUpgradeAvailable || !isBossAbility(upgrade.id)) return false;
    const offer = this.getBossChoices(game.playerStats).find(choice => choice.id === upgrade.id && choice.rank === upgrade.rank);
    if (!offer) return false;
    offer.apply(game.playerStats);
    game.playerStats.upgradeCounts[offer.id] = (game.playerStats.upgradeCounts[offer.id] ?? 0) + 1;
    game.bossUpgradeAvailable = false;
    return true;
  }

  private treasureChoice(stats: PlayerStats, id?: TreasureId): UpgradeDefinition | undefined {
    const treasure = id && getTreasure(id);
    if (!treasure) return undefined;
    const isAvailable = (s: PlayerStats) => !s.upgradeCounts[treasure.id] &&
      (!treasure.weaponId || s.weaponId === treasure.weaponId);
    if (!isAvailable(stats)) return undefined;
    return {
      id: treasure.id,
      title: treasure.name,
      category: `${treasure.rarity.toUpperCase()} TREASURE`,
      description: treasure.description,
      isAvailable,
      // Treasure effects read the acquisition recorded by applyUpgrade.
      apply: () => {}
    };
  }

  private shuffle(choices: UpgradeDefinition[]): UpgradeDefinition[] {
    for (let i = choices.length - 1; i > 0; i--) {
      const j = Math.floor(this.random() * (i + 1));
      [choices[i], choices[j]] = [choices[j], choices[i]];
    }
    return choices;
  }

  private flavor(upgrade: UpgradeDefinition, stats: PlayerStats): UpgradeDefinition {
    const copy = WEAPON_STAT_UPGRADES[stats.weaponId]?.[upgrade.id];
    return copy ? { ...upgrade, title: copy.title, description: copy.description } : upgrade;
  }

  getReviewChoices(stats?: PlayerStats): UpgradeDefinition[] {
    const base = this.upgrades.filter(upgrade => ['projectile-damage', 'move-speed', 'max-health'].includes(upgrade.id));
    return stats ? base.map(u => this.flavor(u, stats)) : base;
  }
}
