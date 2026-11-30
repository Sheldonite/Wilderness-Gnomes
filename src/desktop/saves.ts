import { backupCorruptMarketProfile, MARKET_STORAGE_KEY, parseMarketProfile } from '../game/core/MarketProfile';
import type {} from './desktop.d';

/**
 * Desktop save persistence. localStorage already lives in the app's user-data folder, which
 * the installer leaves alone during updates, but a plain JSON copy beside it guards against a
 * cleared web store and makes progress easy to back up or move between machines.
 * This module runs before any game module reads localStorage, so restored values are visible
 * to the very first read.
 */
const SAVE_PREFIX = 'wilderness-gnomes';
const desktop = typeof window !== 'undefined' ? window.desktop : undefined;
let preservePrevious = false;

function validWallet(value: string | null | undefined): value is string {
  return typeof value === 'string' && parseMarketProfile(value) !== null;
}

function snapshot(): Record<string, string> {
  const entries: Record<string, string> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key?.startsWith(SAVE_PREFIX)) {
      const value = localStorage.getItem(key);
      if (value !== null) entries[key] = value;
    }
  }
  return entries;
}

export function restoreDesktopSaves(): void {
  if (!desktop) return;
  try {
    const entries = { ...desktop.loadSaves() };
    const wallet = entries[MARKET_STORAGE_KEY];
    // An absent key in a readable snapshot is a deletion. The previous wallet is only
    // a fallback for an existing value the game cannot read.
    if (typeof wallet === 'string' && !validWallet(wallet)) {
      const previous = desktop.loadPreviousSaves?.()[MARKET_STORAGE_KEY];
      if (validWallet(previous)) {
        entries[MARKET_STORAGE_KEY] = previous;
        preservePrevious = true;
      }
    }
    for (const [key, value] of Object.entries(entries)) {
      if (!key.startsWith(SAVE_PREFIX) || typeof value !== 'string') continue;
      const current = localStorage.getItem(key);
      if (current === null) localStorage.setItem(key, value);
      else if (key === MARKET_STORAGE_KEY && !validWallet(current) && validWallet(value)) {
        backupCorruptMarketProfile(localStorage, current);
        localStorage.setItem(key, value);
      }
    }
  } catch { /* fall back to whatever localStorage holds */ }
}

export function mirrorDesktopSaves(): void {
  if (!desktop) return;
  let last: string | undefined;
  let inFlight = false;
  let request = 0;
  let acknowledged = 0;
  const markSaved = (id: number, serialized: string) => {
    if (id < acknowledged) return;
    acknowledged = id;
    last = serialized;
    preservePrevious = false;
  };
  const changedSnapshot = (force = false) => {
    const entries = snapshot();
    const serialized = JSON.stringify(entries);
    const wallet = entries[MARKET_STORAGE_KEY];
    if ((!force && serialized === last) || (wallet !== undefined && !validWallet(wallet))) return;
    return { entries, serialized };
  };
  const flush = async () => {
    if (inFlight) return;
    inFlight = true;
    try {
      const next = changedSnapshot();
      if (!next) return;
      const id = ++request;
      if (await desktop.storeSaves(next.entries, preservePrevious)) markSaved(id, next.serialized);
    } catch { /* storage unavailable */ }
    finally { inFlight = false; }
  };
  const flushOnExit = () => {
    if (!desktop.storeSavesSync) {
      void flush();
      return;
    }
    try {
      const next = changedSnapshot(inFlight);
      if (!next) return;
      const id = ++request;
      if (desktop.storeSavesSync(next.entries, preservePrevious)) markSaved(id, next.serialized);
    } catch { /* storage unavailable */ }
  };
  setInterval(flush, 3000);
  window.addEventListener('pagehide', flushOnExit);
  window.addEventListener('beforeunload', flushOnExit);
  void flush();
}

restoreDesktopSaves();
