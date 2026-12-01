import { TREASURE_EFFECTS, type TreasureId } from '../config/treasures';
import type { Vector2Like } from './types';

export class TreasureRun {
  equipped: TreasureId | null = null;
  crystals = 0;
  mothReleased = false;
  hourglassSpent = false;
  private scarecrowReadyAt = 0;
  private honeycombReadyAt = 0;
  private herdReadyAt = 0;
  private readonly footsteps: { at: number; position: Vector2Like }[] = [];

  equip(id: TreasureId): void {
    if (this.equipped === id) return;
    this.equipped = id;
    this.crystals = 0;
    this.footsteps.length = 0;
  }

  dash(now: number): 'scarecrow' | 'herd' | undefined {
    if (this.equipped === 'pocket-scarecrow' && now >= this.scarecrowReadyAt) {
      this.scarecrowReadyAt = now + TREASURE_EFFECTS.scarecrow.cooldownMs;
      return 'scarecrow';
    }
    if (this.equipped === 'borrowed-herd-banner' && now >= this.herdReadyAt) {
      this.herdReadyAt = now + TREASURE_EFFECTS.herd.cooldownMs;
      return 'herd';
    }
    return undefined;
  }

  dropHoneycomb(now: number): boolean {
    if (this.equipped !== 'honeycomb-jar' || now < this.honeycombReadyAt) return false;
    this.honeycombReadyAt = now + TREASURE_EFFECTS.honeycomb.cooldownMs;
    return true;
  }

  noteCrystals(count: number): void {
    if (this.equipped !== 'traveling-marionette') return;
    this.crystals = Math.min(TREASURE_EFFECTS.marionette.crystals, this.crystals + count);
  }

  get echoReady(): boolean {
    return this.equipped === 'traveling-marionette' && this.crystals >= TREASURE_EFFECTS.marionette.crystals;
  }

  get rewindReady(): boolean {
    return this.equipped === 'autumn-hourglass' && !this.hourglassSpent;
  }

  noteSafePosition(now: number, position: Vector2Like): void {
    if (!this.rewindReady) return;
    const oldestUsefulTime = now - TREASURE_EFFECTS.hourglass.rewindMs;
    while (this.footsteps.length > 1 && this.footsteps[1].at <= oldestUsefulTime) this.footsteps.shift();
    const last = this.footsteps.at(-1);
    if (last && now - last.at < 80) return;
    this.footsteps.push({ at: now, position: { ...position } });
  }

  rewind(now: number, isSafe: (position: Vector2Like) => boolean): Vector2Like | undefined {
    if (!this.rewindReady) return undefined;
    this.hourglassSpent = true;
    const targetTime = now - TREASURE_EFFECTS.hourglass.rewindMs;
    const safe = this.footsteps.filter(footstep => isSafe(footstep.position));
    let recalled = safe[0];
    for (const footstep of safe) {
      if (footstep.at > targetTime) break;
      recalled = footstep;
    }
    return recalled?.position;
  }

  status(now: number): string {
    switch (this.equipped) {
      case 'pocket-scarecrow': return cooldown(this.scarecrowReadyAt - now, 'Dash ready');
      case 'honeycomb-jar': return cooldown(this.honeycombReadyAt - now, 'Honeycomb ready');
      case 'traveling-marionette': return this.echoReady ? 'Echo ready' : `${this.crystals}/${TREASURE_EFFECTS.marionette.crystals} crystals`;
      case 'mothkeepers-pin': return this.mothReleased ? 'Detour spent' : 'Open an elite chest';
      case 'borrowed-herd-banner': return cooldown(this.herdReadyAt - now, 'Herd ready on dash');
      case 'autumn-hourglass': return this.rewindReady ? 'Rewind ready' : 'Rewind spent';
      case null: return '';
    }
  }
}

function cooldown(remainingMs: number, readyLabel: string): string {
  return remainingMs > 0 ? `Ready in ${Math.ceil(remainingMs / 1_000)}s` : readyLabel;
}
