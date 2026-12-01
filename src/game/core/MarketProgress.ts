import {
  COSMETIC_SLOTS,
  getCosmeticSlot,
  getMarketItem,
  marketItemCurrency,
  marketItemPurchaseCost,
  marketItemTrackBonus,
  type CosmeticId,
  type CosmeticSlot,
  type EquippedCosmetics,
  type MarketCurrency,
  type MarketItemId
} from '../config/marketItems';
import { getTreasure, type TreasureId } from '../config/treasures';
import {
  backupCorruptMarketProfile,
  CHARACTER_UNLOCKS,
  emptyEquippedCosmetics,
  emptyMarketProfile,
  MARKET_STORAGE_KEY,
  parseMarketProfile,
  validRunId,
  WEAPON_UNLOCKS,
  type AnyWeaponId,
  type MarketProfile,
  type MarketStorage
} from './MarketProfile';

export type { CosmeticId, CosmeticSlot, EquippedCosmetics, MarketCurrency, MarketItemId };
export {
  CHARACTER_UNLOCKS,
  createRunId,
  emptyEquippedCosmetics,
  emptyMarketProfile,
  grantedCharacterRanks,
  MARKET_CORRUPT_BACKUP_KEY,
  MARKET_STORAGE_KEY,
  parseMarketProfile,
  WEAPON_UNLOCKS,
  type AnyWeaponId,
  type MarketProfile,
  type MarketStorage
} from './MarketProfile';

export type MarketStorageStatus = 'ready' | 'unavailable' | 'corrupt';

interface TransactionResult {
  balance: number;
  /** False means this session works, but the browser could not save the change. */
  saved: boolean;
  storageStatus: MarketStorageStatus;
}

export interface MarketPurchaseResult extends TransactionResult {
  status: 'purchased' | 'insufficient-gold' | 'insufficient-rocks' | 'max-rank' | 'unknown-item' | 'rank-changed' | 'invalid-target';
  itemId: string;
  rank: number;
  cost: number;
  currency?: MarketCurrency;
  rocksBalance?: number;
}

interface MarketPurchaseQuote {
  fromRank: number;
  toRank: number;
}

export interface RunSettlementResult extends TransactionResult {
  status: 'awarded' | 'already-settled' | 'invalid-run';
  goldEarned: number;
}

/** Smooth milestone gold curve starting from level 3, plus 1 per level from 20 onward. */
export function goldForLevel(level: number): number {
  if (!Number.isFinite(level) || level < 3) return 0;
  const reached = Math.min(Number.MAX_SAFE_INTEGER, Math.floor(level));
  if (reached < 5) return 1;
  if (reached < 8) return 2;
  if (reached < 10) return 3;
  if (reached < 15) return 5;
  if (reached < 20) return 7;
  return 10 + (reached - 20);
}

export function goldForRun(level: number, bonusGold: number, balance: number): number {
  const safeBonus = Number.isFinite(bonusGold) && bonusGold > 0
    ? Math.min(Number.MAX_SAFE_INTEGER, Math.floor(bonusGold)) : 0;
  const room = Number.MAX_SAFE_INTEGER - balance;
  const levelEarned = Math.min(goldForLevel(level), room);
  return levelEarned + Math.min(safeBonus, room - levelEarned);
}

function safeRank(profile: Pick<MarketProfile, 'ranks'> | undefined, id: MarketItemId): number {
  const ranks = profile?.ranks;
  const rank = ranks && Object.prototype.hasOwnProperty.call(ranks, id) ? ranks[id] : undefined;
  const cap = getMarketItem(id)!.maxRank;
  return typeof rank === 'number' && Number.isFinite(rank) ? Math.max(0, Math.min(cap, Math.floor(rank))) : 0;
}

/** A fresh value object is deliberately detached from the wallet and future purchases. */
export function marketBonuses(profile?: Pick<MarketProfile, 'ranks'>) {
  const bonus = (id: MarketItemId) => marketItemTrackBonus(id, safeRank(profile, id));
  return {
    damageMultiplier: 1 + bonus('embersteel-edge') / 100,
    cooldownMultiplier: 1 - bonus('clockwork-trigger') / 100,
    extraHealth: bonus('peach-heart'),
    regenerationPerSecond: bonus('springwater-flask') / 5,
    speedMultiplier: 1 + bonus('trail-boots') / 100,
    damageTakenMultiplier: 1 - bonus('quilted-cloak') / 100,
    extraProjectiles: safeRank(profile, 'splitshot-charm'),
    extraRerolls: safeRank(profile, 'clover-charm'),
    magnetMultiplier: 1 + safeRank(profile, 'wayfinder-stone') * 0.20,
    extraChestChance: safeRank(profile, 'wayfinder-stone') * 0.05,
    mysteryDamageMultiplier: 1 + bonus('mooncat-bell') / 100,
    midnightDamageMultiplier: 1 + bonus('midnight-collar') / 100,
    frankieDamageMultiplier: 1 + bonus('frankie-whistle') / 100,
    tobiasDamageMultiplier: 1 + bonus('tobias-lure') / 100
  };
}

function browserStorage(): MarketStorage | null {
  try { return globalThis.localStorage ?? null; } catch { return null; }
}

export class MarketProgress {
  private current = emptyMarketProfile();
  private readonly storage: MarketStorage | null;
  private dirty = false;
  private status: MarketStorageStatus = 'ready';
  private corruptPayload: string | null = null;

  constructor(storage: MarketStorage | null = browserStorage()) {
    this.storage = storage;
    this.refresh();
  }

  get equippedWeapon(): AnyWeaponId { return this.current.equippedWeapon; }
  get goldBalance(): number { return this.current.gold; }
  get equippedCosmetic(): CosmeticId | null {
    const { aura, trail, buddy } = this.current.equippedCosmetics;
    return aura ?? trail ?? buddy;
  }
  get equippedCosmetics(): EquippedCosmetics {
    return { ...this.current.equippedCosmetics };
  }
  get storageStatus(): MarketStorageStatus { return this.status; }
  get profile(): MarketProfile {
    return {
      ...this.current,
      equippedCosmetics: { ...this.current.equippedCosmetics },
      ranks: { ...this.current.ranks },
      settledRuns: [...this.current.settledRuns],
      collectedRocks: [...this.current.collectedRocks],
      discoveredTreasures: [...this.current.discoveredTreasures]
    };
  }

  /** Refresh before sequential transactions to observe changes saved by other tabs. */
  refresh(): MarketProfile {
    if (this.dirty) return this.profile;
    if (!this.storage) {
      this.status = 'unavailable';
      return this.profile;
    }
    try {
      const serialized = this.storage.getItem(MARKET_STORAGE_KEY);
      if (serialized === null) {
        this.current = emptyMarketProfile();
        this.status = 'ready';
        this.corruptPayload = null;
      } else {
        const parsed = parseMarketProfile(serialized);
        if (parsed) { this.current = parsed; this.status = 'ready'; this.corruptPayload = null; }
        else { this.status = 'corrupt'; this.corruptPayload = serialized; }
      }
    } catch { this.status = 'unavailable'; }
    return this.profile;
  }

  private persist(next: MarketProfile): boolean {
    this.current = next;
    this.dirty = true;
    if (!this.storage) { this.status = 'unavailable'; return false; }
    try {
      if (this.corruptPayload !== null) {
        // Keep unsupported versions and malformed saves recoverable before replacing them.
        // A second different corrupt save gets its own backup instead of erasing the first.
        backupCorruptMarketProfile(this.storage, this.corruptPayload);
        this.corruptPayload = null;
      }
      this.storage.setItem(MARKET_STORAGE_KEY, JSON.stringify(next));
      this.dirty = false;
      this.status = 'ready';
      return true;
    } catch { this.status = 'unavailable'; return false; }
  }

  private result(currency: MarketCurrency = 'gold'): TransactionResult {
    const balance = currency === 'rocks' ? this.current.rocks : this.current.gold;
    return { balance, saved: !this.dirty && this.status === 'ready', storageStatus: this.status };
  }

  /** Bank each find immediately; pickup receipts make retries safe. */
  collectRock(id: string): { balance: number; saved: boolean; awarded: boolean } {
    this.refresh();
    if (!validRunId(id)) return { balance: this.current.rocks, saved: false, awarded: false };
    if (this.current.collectedRocks.includes(id)) {
      if (this.dirty) this.persist(this.current);
      return { balance: this.current.rocks, saved: !this.dirty && this.status === 'ready', awarded: false };
    }
    const balance = Math.min(Number.MAX_SAFE_INTEGER, this.current.rocks + 1);
    const saved = this.persist({ ...this.current, rocks: balance, collectedRocks: [...this.current.collectedRocks, id] });
    return { balance, saved, awarded: true };
  }

  /** Record a first sighting in Wren's journal as soon as the treasure is presented. */
  discoverTreasure(id: TreasureId): void {
    if (!getTreasure(id)) return;
    this.refresh();
    if (this.current.discoveredTreasures.includes(id)) {
      if (this.dirty) this.persist(this.current);
      return;
    }
    this.persist({ ...this.current, discoveredTreasures: [...this.current.discoveredTreasures, id] });
  }

  settleRun(runId: string, level: number, bonusGold = 0): RunSettlementResult {
    this.refresh();
    if (!validRunId(runId) || !Number.isFinite(level) || level < 1) {
      return { status: 'invalid-run', goldEarned: 0, ...this.result() };
    }
    if (this.current.settledRuns.includes(runId)) {
      // A repeated screen may also be an opportunity to recover from a temporary save failure.
      if (this.dirty) this.persist(this.current);
      return { status: 'already-settled', goldEarned: 0, ...this.result() };
    }
    const goldEarned = goldForRun(level, bonusGold, this.current.gold);
    this.persist({ ...this.current, gold: this.current.gold + goldEarned, settledRuns: [...this.current.settledRuns, runId] });
    return { status: 'awarded', goldEarned, ...this.result() };
  }

  /** Every wanderer is available from the first run. */
  characterUnlocked(id: string): boolean {
    return Object.prototype.hasOwnProperty.call(CHARACTER_UNLOCKS, id) && CHARACTER_UNLOCKS[id] !== undefined;
  }

  weaponUnlocked(id: string): boolean {
    if (!Object.prototype.hasOwnProperty.call(WEAPON_UNLOCKS, id)) return false;
    const item = WEAPON_UNLOCKS[id as AnyWeaponId];
    return item === null || !!this.current.ranks[item];
  }

  equipWeapon(id: AnyWeaponId): boolean {
    this.refresh();
    if (!this.weaponUnlocked(id)) return false;
    this.persist({ ...this.current, equippedWeapon: id });
    return true;
  }

  equipCosmetic(id: CosmeticId | null): boolean {
    this.refresh();
    if (id === null) {
      this.persist({ ...this.current, equippedCosmetics: emptyEquippedCosmetics() });
      return true;
    }
    const slot = getCosmeticSlot(id);
    if (!slot || !this.current.ranks[id]) return false;
    this.persist({ ...this.current, equippedCosmetics: { ...this.current.equippedCosmetics, [slot]: id } });
    return true;
  }

  equipCosmeticSlot(slot: CosmeticSlot, id: CosmeticId | null): boolean {
    this.refresh();
    if (!COSMETIC_SLOTS.includes(slot)) return false;
    if (id !== null && (getCosmeticSlot(id) !== slot || !this.current.ranks[id])) return false;
    this.persist({ ...this.current, equippedCosmetics: { ...this.current.equippedCosmetics, [slot]: id } });
    return true;
  }

  purchase(itemId: string, quote?: MarketPurchaseQuote): MarketPurchaseResult {
    this.refresh();
    const item = getMarketItem(itemId);
    const rank = item && Object.prototype.hasOwnProperty.call(this.current.ranks, item.id)
      ? (this.current.ranks[item.id] ?? 0) : 0;
    const currency: MarketCurrency = item ? marketItemCurrency(item) : 'gold';
    const details = { itemId, rank, cost: 0, currency, rocksBalance: this.current.rocks, ...this.result(currency) };
    if (!item) return { status: 'unknown-item', ...details };
    if (quote && quote.fromRank !== rank) return { status: 'rank-changed', ...details };
    if (rank >= item.maxRank) return { status: 'max-rank', ...details };
    const targetRank = quote ? quote.toRank : rank + 1;
    const cost = marketItemPurchaseCost(item.id, rank, targetRank);
    if (cost === null) return { status: 'invalid-target', ...details };
    const available = currency === 'rocks' ? this.current.rocks : this.current.gold;
    if (available < cost) {
      return {
        status: currency === 'rocks' ? 'insufficient-rocks' : 'insufficient-gold',
        ...details,
        cost
      };
    }
    const next: MarketProfile = {
      ...this.current,
      gold: currency === 'gold' ? this.current.gold - cost : this.current.gold,
      rocks: currency === 'rocks' ? this.current.rocks - cost : this.current.rocks,
      ranks: { ...this.current.ranks, [item.id]: targetRank }
    };
    this.persist(next);
    return { status: 'purchased', ...details, cost, rank: targetRank, rocksBalance: this.current.rocks, ...this.result(currency) };
  }
}

/** Shared Newnan Market Day wallet, including session-only progress if storage is blocked. */
export const marketProgress = new MarketProgress();
