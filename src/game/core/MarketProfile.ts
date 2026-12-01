import type { WeaponId } from './types';
import {
  COSMETIC_SLOTS,
  MARKET_LEGACY_RANK_LEVELS,
  getCosmeticSlot,
  getMarketItem,
  type CosmeticId,
  type CosmeticSlot,
  type EquippedCosmetics,
  type MarketItemId
} from '../config/marketItems';
import { getTreasure, type TreasureId } from '../config/treasures';

export type AnyWeaponId = WeaponId | 'boomerang' | 'lantern';

export const MARKET_STORAGE_KEY = 'wilderness-gnomes-market-v1';
export const MARKET_CORRUPT_BACKUP_KEY = `${MARKET_STORAGE_KEY}-corrupt-backup`;
const SHOP_VERSION = 3;
const LEGACY_TRACK_MAX_RANK = 3;

export interface MarketProfile {
  version: 1;
  shopVersion: typeof SHOP_VERSION;
  equippedWeapon: AnyWeaponId;
  equippedCosmetics: EquippedCosmetics;
  gold: number;
  rocks: number;
  collectedRocks: string[];
  discoveredTreasures: TreasureId[];
  ranks: Partial<Record<MarketItemId, number>>;
  /** Persisted receipts prevent a game-over screen or page reload from paying twice. */
  settledRuns: string[];
}

export interface MarketStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/**
 * Every wanderer starts hired. The unlock items survive as owned ranks so old saves that paid
 * for them still validate cleanly.
 */
export const CHARACTER_UNLOCKS: Record<string, MarketItemId | null> = {
  wizard: null, hailey: 'unlock-hailey', sheldon: 'unlock-sheldon', ron: 'unlock-ron'
};

export const WEAPON_UNLOCKS: Record<AnyWeaponId, MarketItemId | null> = {
  spell: null,
  crossbow: 'unlock-crossbow',
  boomerang: 'unlock-boomerang',
  lantern: 'unlock-lantern'
};

export function emptyEquippedCosmetics(): EquippedCosmetics {
  return { aura: null, trail: null, buddy: null };
}

export function grantedCharacterRanks(): Partial<Record<MarketItemId, number>> {
  const ranks: Partial<Record<MarketItemId, number>> = {};
  for (const item of Object.values(CHARACTER_UNLOCKS)) if (item) ranks[item] = 1;
  return ranks;
}

export function emptyMarketProfile(): MarketProfile {
  return {
    version: 1,
    shopVersion: SHOP_VERSION,
    equippedWeapon: 'spell',
    equippedCosmetics: emptyEquippedCosmetics(),
    gold: 0,
    rocks: 0,
    collectedRocks: [],
    discoveredTreasures: [],
    ranks: grantedCharacterRanks(),
    settledRuns: []
  };
}

export function createRunId(): string {
  try {
    if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  } catch { /* Older browsers may not expose crypto. */ }
  return `run-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function validRunId(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= 160;
}

/** Invalid versions and malformed balances are never interpreted as spendable currency. */
export function parseMarketProfile(serialized: string): MarketProfile | null {
  try {
    const value: unknown = JSON.parse(serialized);
    if (!isRecord(value) || value.version !== 1 || !Number.isSafeInteger(value.gold)
      || (value.gold as number) < 0 || !isRecord(value.ranks) || !Array.isArray(value.settledRuns)) return null;
    const shopVersion = value.shopVersion;
    if (shopVersion !== undefined && shopVersion !== 2 && shopVersion !== SHOP_VERSION) return null;

    const ranks: MarketProfile['ranks'] = {};
    for (const [id, rank] of Object.entries(value.ranks)) {
      const item = getMarketItem(id);
      if (!item || typeof rank !== 'number' || !Number.isInteger(rank) || rank < 0) return null;
      const migrateRank = shopVersion !== SHOP_VERSION && item.track;
      const maxRank = migrateRank ? LEGACY_TRACK_MAX_RANK : item.maxRank;
      if (rank > maxRank) return null;
      ranks[item.id] = migrateRank ? rank * MARKET_LEGACY_RANK_LEVELS : rank;
    }
    // Existing players keep the characters and arms that were freely available before shops.
    if (shopVersion === undefined) ranks['unlock-crossbow'] = 1;
    // Everyone is on the roster now, whether or not this save ever paid for them.
    Object.assign(ranks, grantedCharacterRanks());
    const equippedWeapon = value.equippedWeapon ?? 'spell';
    if (typeof equippedWeapon !== 'string' || !Object.prototype.hasOwnProperty.call(WEAPON_UNLOCKS, equippedWeapon)) return null;
    const weaponUnlock = WEAPON_UNLOCKS[equippedWeapon as AnyWeaponId];
    if (weaponUnlock !== null && !ranks[weaponUnlock]) return null;

    const equippedCosmetics = emptyEquippedCosmetics();
    if (value.equippedCosmetics !== undefined) {
      if (!isRecord(value.equippedCosmetics)) return null;
      for (const key of Object.keys(value.equippedCosmetics)) {
        if (!COSMETIC_SLOTS.includes(key as CosmeticSlot)) return null;
      }
      for (const slot of COSMETIC_SLOTS) {
        const chosen = value.equippedCosmetics[slot] ?? null;
        if (chosen === null) continue;
        if (typeof chosen !== 'string' || getCosmeticSlot(chosen) !== slot || !ranks[chosen as MarketItemId]) return null;
        equippedCosmetics[slot] = chosen as CosmeticId;
      }
      if (value.equippedCosmetic !== undefined && value.equippedCosmetic !== null) {
        if (typeof value.equippedCosmetic !== 'string' || getMarketItem(value.equippedCosmetic)?.kind !== 'cosmetic' ||
          !ranks[value.equippedCosmetic as MarketItemId]) return null;
      }
    } else if (value.equippedCosmetic !== undefined && value.equippedCosmetic !== null) {
      if (typeof value.equippedCosmetic !== 'string') return null;
      const slot = getCosmeticSlot(value.equippedCosmetic);
      if (!slot || !ranks[value.equippedCosmetic as MarketItemId]) return null;
      equippedCosmetics[slot] = value.equippedCosmetic as CosmeticId;
    }

    if (!value.settledRuns.every(validRunId) || new Set(value.settledRuns).size !== value.settledRuns.length) return null;
    const rocks = value.rocks === undefined ? 0 : value.rocks;
    const collectedRocks = value.collectedRocks === undefined ? [] : value.collectedRocks;
    if (!Number.isSafeInteger(rocks) || (rocks as number) < 0 || !Array.isArray(collectedRocks) ||
      !collectedRocks.every(validRunId) || new Set(collectedRocks).size !== collectedRocks.length) return null;

    // The optional journal can be recovered independently of wallet and equipment data.
    const discoveredTreasures = new Set<TreasureId>();
    if (Array.isArray(value.discoveredTreasures)) {
      for (const id of value.discoveredTreasures) {
        const treasure = typeof id === 'string' ? getTreasure(id) : undefined;
        if (treasure) discoveredTreasures.add(treasure.id);
      }
    }

    return {
      version: 1,
      shopVersion: SHOP_VERSION,
      equippedWeapon: equippedWeapon as AnyWeaponId,
      equippedCosmetics,
      gold: value.gold as number,
      rocks: rocks as number,
      collectedRocks: [...collectedRocks],
      discoveredTreasures: [...discoveredTreasures],
      ranks,
      settledRuns: [...value.settledRuns]
    };
  } catch {
    return null;
  }
}

/** Preserve each different malformed wallet before replacing it with a recoverable profile. */
export function backupCorruptMarketProfile(storage: MarketStorage, payload: string): void {
  const existingBackup = storage.getItem(MARKET_CORRUPT_BACKUP_KEY);
  if (existingBackup === payload) return;
  const key = existingBackup === null ? MARKET_CORRUPT_BACKUP_KEY : `${MARKET_CORRUPT_BACKUP_KEY}-${createRunId()}`;
  storage.setItem(key, payload);
}
