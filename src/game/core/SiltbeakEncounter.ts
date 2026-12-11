import { BALANCE } from '../config/balance';
import { SILTBEAK } from '../config/siltbeakBoss';
import type { Vector2Like } from './types';
import { distanceSq } from '../utils/math';

export type SiltbeakPhase = 'arrival' | 'stalking' | 'jabWindup' | 'jabGap' | 'snagged' | 'recovering' | 'backwashWindup' | 'backwashActive';
export interface SiltbeakMudPatch { center: Vector2Like; radius: number }

/** Two finite strips with a clear lane in between, all locked in world space. */
export interface SiltbeakBackwash { center: Vector2Like; direction: Vector2Like; halfLength: number; stripWidth: number; gapWidth: number }

type ClearRoute = (from: Vector2Like, to: Vector2Like, radius: number) => boolean;
export type SiltbeakHit = (damage: number, melee?: 'melee') => void;

const ATTACKS = ['jab', 'jab', 'backwash'] as const;
const BACKWASH_ANGLES = [0, Math.PI / 4, -Math.PI / 4, Math.PI / 2] as const;
const PHASE_MS: Record<SiltbeakPhase, number> = {
  arrival: SILTBEAK.introductionMs,
  stalking: SILTBEAK.stalkingMs,
  jabWindup: SILTBEAK.jabWindupMs,
  jabGap: SILTBEAK.jabGapMs,
  snagged: SILTBEAK.snagMs,
  recovering: SILTBEAK.jabRecoveryMs,
  backwashWindup: SILTBEAK.backwashWindupMs,
  backwashActive: SILTBEAK.backwashActiveMs
};

/** Advances on the gameplay clock. The system handles movement, drawing and damage scaling. */
export class SiltbeakEncounter {
  defeated = false;
  phase: SiltbeakPhase = 'arrival';
  enraged = false;
  enragedThisFrame = false;
  jabCenter?: Vector2Like;
  /** The jab that landed in this update, for effects. */
  impact?: { center: Vector2Like; snagged: boolean };
  backwash?: SiltbeakBackwash;

  private timer = PHASE_MS.arrival;
  private attackIndex = 0;
  private pairedJabPending = false;
  private hitByBackwash = false;

  constructor(private readonly mudPatches: readonly SiltbeakMudPatch[]) {}

  get vulnerability(): number { return this.phase === 'snagged' ? SILTBEAK.snagVulnerability : 1; }
  get phaseProgress(): number { return 1 - this.timer / PHASE_MS[this.phase]; }

  update(deltaMs: number, boss: Vector2Like, player: Vector2Like, playerRadius: number, healthFraction: number,
    hit: SiltbeakHit, clearRoute: ClearRoute): void {
    this.impact = undefined;
    this.enragedThisFrame = false;
    if (this.defeated || deltaMs <= 0) return;

    if (!this.enraged && healthFraction <= SILTBEAK.enrageFraction) {
      this.enraged = true;
      this.enragedThisFrame = true;
    }

    this.timer = Math.max(0, this.timer - deltaMs);
    if (this.timer > 0) {
      if (this.phase === 'backwashActive') this.checkBackwashHit(player, playerRadius, hit);
      return;
    }

    switch (this.phase) {
      case 'arrival':
      case 'recovering':
      case 'snagged':
      case 'backwashActive':
        this.startStalking();
        break;
      case 'stalking':
        if (this.inReach(boss, player)) this.beginAttack(boss, player, playerRadius, clearRoute);
        break;
      case 'jabGap':
        if (this.inReach(boss, player)) this.beginJab(player);
        break;
      case 'jabWindup':
        this.landJab(player, playerRadius, hit);
        break;
      case 'backwashWindup':
        this.enterPhase('backwashActive');
        this.checkBackwashHit(player, playerRadius, hit);
        break;
    }
  }

  defeat(): void {
    this.defeated = true;
    this.enragedThisFrame = false;
    this.jabCenter = undefined;
    this.impact = undefined;
    this.backwash = undefined;
  }

  private inReach(boss: Vector2Like, player: Vector2Like): boolean {
    return distanceSq(boss, player) <= SILTBEAK.jabRange ** 2;
  }

  private enterPhase(phase: SiltbeakPhase): void {
    this.phase = phase;
    this.timer = PHASE_MS[phase];
  }

  private startStalking(): void {
    this.enterPhase('stalking');
    this.jabCenter = undefined;
    this.backwash = undefined;
  }

  private beginAttack(boss: Vector2Like, player: Vector2Like, playerRadius: number, clearRoute: ClearRoute): void {
    const attack = ATTACKS[this.attackIndex];
    this.attackIndex = (this.attackIndex + 1) % ATTACKS.length;
    if (attack === 'backwash') {
      this.backwash = selectBackwash(boss, player, playerRadius, clearRoute);
      if (this.backwash) {
        this.enterPhase('backwashWindup');
        this.hitByBackwash = false;
        return;
      }
    }
    this.pairedJabPending = this.enraged && attack === 'jab';
    this.beginJab(player);
  }

  private beginJab(player: Vector2Like): void {
    this.enterPhase('jabWindup');
    this.jabCenter = { ...player };
  }

  private landJab(player: Vector2Like, playerRadius: number, hit: SiltbeakHit): void {
    const center = this.jabCenter!;
    const snagged = this.mudPatches.some(patch => distanceSq(patch.center, center) <= patch.radius ** 2);
    this.impact = { center, snagged };
    if (distanceSq(center, player) <= (SILTBEAK.jabRadius + playerRadius) ** 2) hit(SILTBEAK.jabDamage, 'melee');

    if (snagged) {
      this.enterPhase('snagged');
    } else if (this.pairedJabPending) {
      this.enterPhase('jabGap');
      this.jabCenter = undefined;
    } else {
      this.enterPhase('recovering');
    }
    this.pairedJabPending = false;
  }

  private checkBackwashHit(player: Vector2Like, radius: number, hit: SiltbeakHit): void {
    if (this.hitByBackwash || !this.backwash || !backwashHits(this.backwash, player, radius)) return;
    this.hitByBackwash = true;
    hit(SILTBEAK.backwashDamage);
  }
}

/** Try both sides of several headings. Reject any cast without a reachable safe endpoint. */
function selectBackwash(boss: Vector2Like, player: Vector2Like, radius: number, clearRoute: ClearRoute): SiltbeakBackwash | undefined {
  const aim = Math.atan2(player.y - boss.y, player.x - boss.x);
  const bandCenter = (SILTBEAK.backwashGapWidth + SILTBEAK.backwashStripWidth) / 2;
  const sideStep = SILTBEAK.backwashStripWidth / 2 + radius + SILTBEAK.backwashClearance;
  const endStep = SILTBEAK.backwashHalfLength + radius + SILTBEAK.backwashClearance;
  const escapeDistance = BALANCE.player.speed * (SILTBEAK.backwashWindupMs - SILTBEAK.backwashReactionMs) / 1000;
  for (const offset of BACKWASH_ANGLES) {
    const angle = aim + offset;
    const direction = { x: Math.cos(angle), y: Math.sin(angle) };
    const normal = { x: -direction.y, y: direction.x };
    const along = ((player.x - boss.x) * direction.x + (player.y - boss.y) * direction.y) / 2;
    // Keep the cast between the boss and player, with a strip over the locked target.
    const centerline = offsetPoint(player, direction, -along);
    const exits = [
      offsetPoint(player, normal, -sideStep),
      offsetPoint(player, normal, sideStep),
      offsetPoint(centerline, direction, -endStep),
      offsetPoint(centerline, direction, endStep)
    ];
    for (const side of [-1, 1]) {
      const cast = {
        center: offsetPoint(centerline, normal, side * bandCenter), direction,
        halfLength: SILTBEAK.backwashHalfLength, stripWidth: SILTBEAK.backwashStripWidth, gapWidth: SILTBEAK.backwashGapWidth
      };
      if (exits.some(exit => distanceSq(player, exit) <= escapeDistance ** 2
        && !backwashHits(cast, exit, radius) && clearRoute(player, exit, radius))) return cast;
    }
  }
}

function offsetPoint(point: Vector2Like, direction: Vector2Like, distance: number): Vector2Like {
  return { x: point.x + direction.x * distance, y: point.y + direction.y * distance };
}

/** Same strip geometry as the renderer, with circular player clearance at edges and corners. */
export function backwashHits(cast: SiltbeakBackwash, point: Vector2Like, radius: number): boolean {
  const { center, direction, halfLength, stripWidth, gapWidth } = cast;
  const dx = point.x - center.x, dy = point.y - center.y;
  const along = Math.abs(dx * direction.x + dy * direction.y);
  const across = Math.abs(-dx * direction.y + dy * direction.x);
  const endDistance = Math.max(0, along - halfLength);
  const sideDistance = Math.max(0, gapWidth / 2 - across, across - gapWidth / 2 - stripWidth);
  return endDistance ** 2 + sideDistance ** 2 <= radius ** 2;
}

export function backwashStrips(cast: SiltbeakBackwash): Vector2Like[][] {
  const { center, direction, halfLength, stripWidth, gapWidth } = cast;
  const normal = { x: -direction.y, y: direction.x };
  return [-1, 1].map(side => {
    const inner = offsetPoint(center, normal, side * gapWidth / 2);
    const outer = offsetPoint(inner, normal, side * stripWidth);
    return [offsetPoint(inner, direction, -halfLength), offsetPoint(inner, direction, halfLength),
      offsetPoint(outer, direction, halfLength), offsetPoint(outer, direction, -halfLength)];
  });
}
