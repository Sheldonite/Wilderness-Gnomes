import { BALANCE } from '../config/balance';
import { TREASURES, type TreasureId } from '../config/treasures';
import type { GameManager } from './GameManager';
import type { SceneryNavigation } from './SceneryNavigation';
import type { Vector2Like } from './types';
import { distanceSq } from '../utils/math';

export type ChestCarrier = 'elite' | 'featured-hedgehog';

export interface ChestDrop {
  id: number;
  position: Vector2Like;
  kind: 'chest' | 'boss';
  carrier?: ChestCarrier;
  treasure?: TreasureId;
}

const RARE_TREASURES = TREASURES.filter(treasure => treasure.rarity === 'rare');
const EPIC_TREASURES = TREASURES.filter(treasure => treasure.rarity === 'epic');
const EARLY_EPIC_CHANCE = .25;
const REPEAT_TREASURE_CHANCE = .30;
const REPEAT_EPIC_SHARE = .25;

/** Chest rolls start at level 1, with a guaranteed featured carrier at level 3. */
export class ChestDrops {
  private static readonly guaranteedLevel = 3;
  readonly chests: ChestDrop[] = [];
  pending = 0;
  private lastLevel = 0;
  private nextId = 0;
  private featuredPending = false;
  private featuredOpened = false;
  private elitesOpenedAfterFeatured = 0;
  private foundEpic = false;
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

  collectNearby(player: Vector2Like, game: GameManager, equipped?: TreasureId | null): ChestDrop | undefined {
    if (game.state !== 'Playing') return;
    const index = this.chests.findIndex(chest => distanceSq(chest.position, player) <= BALANCE.chest.collectRange ** 2 &&
      this.navigation.clear(player, chest.position, BALANCE.player.radius));
    if (index < 0 || !game.openChestUpgrade(this.chests[index].kind)) return;
    const [chest] = this.chests.splice(index, 1);
    if (chest.carrier && !chest.treasure) {
      const treasure = this.rollTreasure(chest.carrier, equipped);
      if (treasure) chest.treasure = treasure;
    }
    return chest;
  }

  private rollTreasure(carrier: ChestCarrier, equipped?: TreasureId | null): TreasureId | undefined {
    let pool = RARE_TREASURES;
    if (carrier === 'featured-hedgehog') {
      this.featuredOpened = true;
    } else {
      if (!this.featuredOpened) return;
      this.elitesOpenedAfterFeatured++;
      if (!this.foundEpic) {
        if (this.elitesOpenedAfterFeatured < 2 && this.random() >= EARLY_EPIC_CHANCE) return;
        pool = EPIC_TREASURES;
        this.foundEpic = true;
      } else {
        const roll = this.random();
        if (roll >= REPEAT_TREASURE_CHANCE) return;
        if (roll < REPEAT_TREASURE_CHANCE * REPEAT_EPIC_SHARE) pool = EPIC_TREASURES;
      }
    }
    const replacements = pool.filter(treasure => treasure.id !== equipped);
    const fresh = replacements.filter(treasure => treasure.id !== this.lastTreasure);
    const candidates = fresh.length ? fresh : replacements.length ? replacements : pool;
    this.lastTreasure = candidates[Math.floor(this.random() * candidates.length)]?.id;
    return this.lastTreasure;
  }

  /** A standard upgrade chest left where a foe fell. */
  addChest(position: Vector2Like, carrier?: ChestCarrier, treasure?: TreasureId): ChestDrop {
    const chest: ChestDrop = { id: ++this.nextId, position: { ...position }, kind: 'chest' };
    if (carrier) chest.carrier = carrier;
    if (treasure) chest.treasure = treasure;
    this.chests.push(chest); return chest;
  }

  addBoss(position: Vector2Like, treasure?: TreasureId): ChestDrop {
    const chest: ChestDrop = { id: ++this.nextId, position: { ...position }, kind: 'boss' };
    if (treasure) chest.treasure = treasure;
    this.chests.push(chest); return chest;
  }
}
