import { backupCorruptMarketProfile, MARKET_STORAGE_KEY, parseMarketProfile } from '../game/core/MarketProfile';
import type {} from './desktop.d';

// This module initializes browser storage before the game reads its profile or preferences.
const SAVE_PREFIX = 'wilderness-gnomes-';
const SAVE_RESET_KEY = `${SAVE_PREFIX}save-reset-version`;
const SAVE_RESET_VERSION = '1';
const resetCheckpoint = { [SAVE_RESET_KEY]: `${SAVE_RESET_VERSION}:pending` };
const desktop = typeof window !== 'undefined' ? window.desktop : undefined;
let preservePrevious = false;
let desktopNeedsReset = false;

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

function initializeGameSaves(): void {
  try {
    if (localStorage.getItem(SAVE_RESET_KEY) !== SAVE_RESET_VERSION) {
      for (let index = localStorage.length - 1; index >= 0; index--) {
        const key = localStorage.key(index);
        if (key?.startsWith(SAVE_PREFIX)) localStorage.removeItem(key);
      }
      localStorage.setItem(SAVE_RESET_KEY, SAVE_RESET_VERSION);
    }

    if (!desktop) return;
    const entries = { ...desktop.loadSaves() };
    desktopNeedsReset = entries[SAVE_RESET_KEY] !== SAVE_RESET_VERSION;
    if (desktopNeedsReset) return;

    const wallet = entries[MARKET_STORAGE_KEY];
    // An absent key in a readable snapshot is a deletion. The previous wallet is only
    // a fallback for an existing value the game cannot read.
    if (typeof wallet === 'string' && !validWallet(wallet)) {
      const previous = desktop.loadPreviousSaves?.();
      const previousWallet = previous?.[MARKET_STORAGE_KEY];
      if (previous?.[SAVE_RESET_KEY] === SAVE_RESET_VERSION && validWallet(previousWallet)) {
        entries[MARKET_STORAGE_KEY] = previousWallet;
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
    desktopNeedsReset = false;
  };
  const changedSnapshot = (force = false) => {
    const entries = snapshot();
    const serialized = JSON.stringify(entries);
    const wallet = entries[MARKET_STORAGE_KEY];
    if (entries[SAVE_RESET_KEY] !== SAVE_RESET_VERSION || (!force && serialized === last)
      || (wallet !== undefined && !validWallet(wallet))) return;
    return { entries, serialized };
  };

  const flushSync = () => {
    try {
      const store = desktop.storeSavesSync;
      if (!store) return;
      const next = changedSnapshot(inFlight);
      if (!next) return;
      // Two distinct snapshots rotate both desktop files out of the old generation.
      // This uses the same save bridge in earlier installed versions of the app.
      if (desktopNeedsReset && !store(resetCheckpoint)) return;
      const id = ++request;
      if (store(next.entries, preservePrevious)) markSaved(id, next.serialized);
    } catch { /* storage unavailable */ }
  };
  const flush = async () => {
    if (inFlight) return;
    if (desktopNeedsReset && desktop.storeSavesSync) {
      flushSync();
      return;
    }
    inFlight = true;
    try {
      const next = changedSnapshot();
      if (!next) return;
      if (desktopNeedsReset && !await desktop.storeSaves(resetCheckpoint)) return;
      const id = ++request;
      if (await desktop.storeSaves(next.entries, preservePrevious)) markSaved(id, next.serialized);
    } catch { /* storage unavailable */ }
    finally { inFlight = false; }
  };
  setInterval(flush, 3000);
  const flushOnExit = desktop.storeSavesSync ? flushSync : () => { void flush(); };
  window.addEventListener('pagehide', flushOnExit);
  window.addEventListener('beforeunload', flushOnExit);
  void flush();
}

initializeGameSaves();
