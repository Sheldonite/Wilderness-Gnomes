import { BALANCE } from '../config/balance';
import { getTreasure, SWORD_TREASURES, TREASURES, type TreasureId } from '../config/treasures';
import type { GameManager } from './GameManager';
import type { SceneryNavigation } from './SceneryNavigation';
import type { Vector2Like, WeaponId } from './types';
import { distanceSq } from '../utils/math';

export type ChestCarrier = 'elite' | 'featured-hedgehog';

export interface ChestDrop {
  id: number;
  position: Vector2Like;
  kind: 'chest' | 'boss';
  /** Chief and exhausted relic pools still award a choice from the ordinary deck. */
  bossReward?: boolean;
  carrier?: ChestCarrier;
  treasure?: TreasureId;
}

export function isInstantChest(chest: ChestDrop): boolean {
  return chest.kind === 'chest' && !chest.bossReward && !chest.treasure;
}

// Cumulative odds per ordinary chest: 12% Rare, 4% Epic, and 1% Legendary.
const TREASURE_DROPS = [
  { rarity: 'rare', upperBound: .12 },
  { rarity: 'epic', upperBound: .16 },
  { rarity: 'legendary', upperBound: .17 }
].map(({ rarity, upperBound }) => ({
  upperBound,
  pool: TREASURES.filter(treasure => treasure.rarity === rarity)
}));

/** Chest rolls start at level 1, with a guaranteed featured carrier at level 3. */
export class ChestDrops {
  private static readonly guaranteedLevel = 3;
  readonly chests: ChestDrop[] = [];
  pending = 0;
  private lastLevel = 0;
  private nextId = 0;
  private featuredPending = false;
  private lastTreasure?: TreasureId;

  constructor(private readonly navigation: Pick<SceneryNavigation, 'blocked' | 'clear'>,
    private readonly random: () => number = Math.random) {}

  advanceToLevel(level: number, bonusChance = 0): void {
    const chance = Math.max(0, Math.min(1, BALANCE.chest.chancePerLevel + bonusChance));
    while (this.lastLevel < level) {
      this.lastLevel++;
      if (this.lastLevel === ChestDrops.guaranteedLevel) {
        this.featuredPending = true;
        this.pending++;
      } else if (this.random() < chance) {
        this.pending++;
      }
    }
  }

  /** Give the level-3 carrier priority over random rolls that are still waiting. */
  dispatchCarrier(spawn: (kind: ChestCarrier) => boolean): boolean {
    if (!this.pending || !spawn(this.featuredPending ? 'featured-hedgehog' : 'elite')) return false;
    this.consumePending();
    return true;
  }

  private consumePending(): void {
    this.pending--;
    this.featuredPending = false;
  }

  spawnNear(player: Vector2Like): ChestDrop | undefined {
    if (!this.pending) return;
    const b = BALANCE.chest;
    for (let i = 0; i < b.placementAttempts; i++) {
      const angle = this.random() * Math.PI * 2;
      const radius = b.minSpawnDistance + this.random() * (b.maxSpawnDistance - b.minSpawnDistance);
      const position = { x: player.x + Math.cos(angle) * radius, y: player.y + Math.sin(angle) * radius };
      if (this.navigation.blocked(position, 24) || !this.navigation.clear(player, position, BALANCE.player.radius) ||
        this.chests.some(chest => distanceSq(chest.position, position) < b.spacing ** 2)) continue;
      const chest: ChestDrop = { id: ++this.nextId, position, kind: 'chest' };
      this.chests.push(chest);
      this.consumePending();
      return chest;
    }
  }

  collectNearby(player: Vector2Like, game: GameManager,
    owned: Partial<Record<TreasureId, number>> = game.playerStats.upgradeCounts): ChestDrop | undefined {
    if (game.state !== 'Playing') return;
    const { collectRangeX, collectRangeY } = BALANCE.chest;
    const index = this.chests.findIndex(({ position }) => {
      const dx = (player.x - position.x) / collectRangeX;
      const dy = (player.y - position.y) / collectRangeY;
      return dx * dx + dy * dy <= 1 && this.navigation.clear(player, position, BALANCE.player.radius);
    });
    if (index < 0) return;
    const [chest] = this.chests.splice(index, 1);
    const weaponId = game.playerStats.weaponId;
    if (chest.treasure) {
      const requiredWeapon = getTreasure(chest.treasure)?.weaponId;
      if (owned[chest.treasure] || (requiredWeapon && requiredWeapon !== weaponId)) delete chest.treasure;
    } else if (chest.kind === 'chest') {
      const treasure = this.rollTreasure(owned, weaponId);
      if (treasure) chest.treasure = treasure;
    }
    if (!isInstantChest(chest)) game.openChestUpgrade(chest.kind, chest.treasure, chest.bossReward);
    return chest;
  }

  private rollTreasure(owned: Partial<Record<TreasureId, number>>, weaponId: WeaponId): TreasureId | undefined {
    const roll = this.random();
    const drop = TREASURE_DROPS.find(entry => roll < entry.upperBound);
    const available = drop?.pool.filter(treasure => !owned[treasure.id]) ?? [];
    if (!available.length && weaponId === 'sword') {
      available.push(...SWORD_TREASURES.filter(treasure => !owned[treasure.id]));
    }
    if (!available.length) return undefined;
    const fresh = available.filter(treasure => treasure.id !== this.lastTreasure);
    const candidates = fresh.length ? fresh : available;
    this.lastTreasure = candidates[Math.floor(this.random() * candidates.length)]?.id;
    return this.lastTreasure;
  }

  /** A standard upgrade chest left where a foe fell. */
  addChest(position: Vector2Like, carrier?: ChestCarrier, treasure?: TreasureId, bossReward = false): ChestDrop {
    const chest: ChestDrop = { id: ++this.nextId, position: { ...position }, kind: 'chest' };
    if (carrier) chest.carrier = carrier;
    if (bossReward) chest.bossReward = true;
    if (treasure) chest.treasure = treasure;
    this.chests.push(chest); return chest;
  }

  addBoss(position: Vector2Like, treasure?: TreasureId): ChestDrop {
    const chest: ChestDrop = { id: ++this.nextId, position: { ...position }, kind: 'boss' };
    if (treasure) chest.treasure = treasure;
    this.chests.push(chest); return chest;
  }
}
