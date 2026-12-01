import type Phaser from 'phaser';
import { BALANCE } from '../config/balance';
import { LOOK, reducedMotion } from '../config/presentation';
import { SILTBEAK } from '../config/siltbeakBoss';
import { SILTBEAK_DEFEAT_POSE_MS, SILTBEAK_FOOT, SILTBEAK_SCALE, SILTBEAK_TEXTURE } from '../config/siltbeakSprite';
import { scaledBossHealth } from '../core/BossSchedule';
import type { GameManager } from '../core/GameManager';
import type { SceneryNavigation } from '../core/SceneryNavigation';
import { backwashStrips, SiltbeakEncounter, type SiltbeakMudPatch } from '../core/SiltbeakEncounter';
import type { Vector2Like } from '../core/types';
import type { EnemyController } from '../entities/EnemyController';
import { SiltbeakBoss } from '../entities/SiltbeakBoss';

const IMPACT_MS = 410;
const CELEBRATION_MS = 2800;
const DEFEAT_FADE_MS = 550;
const MUD_PATCH_OFFSETS = [[-58, -70], [32, 91], [151, -33]] as const;
const ARENA_HEADINGS = [0, Math.PI, Math.PI / 4, -Math.PI / 4, Math.PI / 2, -Math.PI / 2, 3 * Math.PI / 4, -3 * Math.PI / 4];

interface Clearing {
  origin: Vector2Like;
  heading: number;
  spawn: Vector2Like;
  patches: SiltbeakMudPatch[];
}

const offset = (origin: Vector2Like, heading: number, forward: number, sideways = 0): Vector2Like => ({
  x: origin.x + forward * Math.cos(heading) - sideways * Math.sin(heading),
  y: origin.y + forward * Math.sin(heading) + sideways * Math.cos(heading)
});

export class SiltbeakBossSystem {
  boss?: SiltbeakBoss;
  private encounter?: SiltbeakEncounter;
  private readonly clearingArt: Phaser.GameObjects.Graphics;
  private readonly attackArt: Phaser.GameObjects.Graphics;
  private readonly attackEdges: Phaser.GameObjects.Graphics;
  private readonly hud: HTMLElement;
  private readonly track: HTMLElement;
  private readonly fill: HTMLElement;
  private readonly caption: HTMLElement;
  private lastPhase?: SiltbeakEncounter['phase'];
  private impact?: NonNullable<SiltbeakEncounter['impact']> & { bill: Vector2Like; remainingMs: number };
  private defeatSprite?: Phaser.GameObjects.Sprite;
  private celebrationMs = 0;

  constructor(private readonly scene: Phaser.Scene, private readonly game: GameManager, private readonly navigation: SceneryNavigation,
    private readonly hitPlayer: (damage: number) => void) {
    this.clearingArt = scene.add.graphics().setDepth(LOOK.depth.terrain + 1);
    this.attackArt = scene.add.graphics().setDepth(LOOK.depth.spell + 1);
    this.attackEdges = scene.add.graphics().setDepth(LOOK.depth.canopy + 1);
    this.hud = document.createElement('section');
    this.hud.className = 'boss-hud siltbeak-hud';
    this.hud.hidden = true;
    this.hud.setAttribute('aria-label', SILTBEAK.name);
    this.hud.innerHTML = `<div><strong>${SILTBEAK.name}</strong><span class="boss-caption" aria-live="polite"></span></div><div class="boss-track" role="progressbar" aria-label="Boss health" aria-valuemin="0"><i></i></div>`;
    document.getElementById('ui-root')!.append(this.hud);
    this.track = this.hud.querySelector('[role="progressbar"]')!;
    this.fill = this.hud.querySelector('i')!;
    this.caption = this.hud.querySelector('.boss-caption')!;
  }

  spawnEncounter(player: Vector2Like, enemies: EnemyController[], healthMultiplier = 1): void {
    if (this.boss && !this.boss.isDead && !this.encounter?.defeated) return;
    this.defeatSprite?.destroy();
    this.defeatSprite = undefined;
    this.celebrationMs = 0;
    this.impact = undefined;
    this.lastPhase = undefined;
    this.attackArt.clear();
    this.attackEdges.clear();

    const clearing = this.placeClearing(player);
    this.drawClearing(clearing);
    const health = Math.round(scaledBossHealth(SILTBEAK.health, SILTBEAK.healthPerMinute, this.game.getDifficultyMinutes()) * healthMultiplier);
    this.encounter = new SiltbeakEncounter(clearing.patches);
    this.boss = new SiltbeakBoss(this.scene, clearing.spawn, this.navigation, this.encounter, health);
    enemies.push(this.boss);
    this.track.setAttribute('aria-valuemax', String(health));
    this.setHealth(health, health);
    this.caption.textContent = 'Siltbeak steps out of the reeds.';
    this.hud.hidden = false;
    this.scene.events.emit('audio:play', 'boss-spawn');
  }

  update(deltaMs: number, player: Vector2Like, playerRadius: number): void {
    const { encounter, boss } = this;
    if (encounter?.defeated) {
      this.celebrationMs = Math.max(0, this.celebrationMs - deltaMs);
      if (this.defeatSprite) {
        const elapsed = CELEBRATION_MS - this.celebrationMs;
        const fade = Math.min(1, Math.max(0, (elapsed - SILTBEAK_DEFEAT_POSE_MS) / DEFEAT_FADE_MS));
        this.defeatSprite.setAlpha(1 - fade);
        if (fade === 1) {
          this.defeatSprite.destroy();
          this.defeatSprite = undefined;
        }
      }
      if (this.celebrationMs === 0) this.hud.hidden = true;
      return;
    }
    if (!encounter || !boss || boss.isDead) return;

    encounter.update(deltaMs, boss.position, player, playerRadius, boss.health / boss.maxHealth, this.hitPlayer, this.clearRoute);
    boss.vulnerability = encounter.vulnerability;
    this.setHealth(boss.health, boss.maxHealth);

    const { phase, impact, enragedThisFrame } = encounter;
    const audio = this.scene.events;
    if (phase !== this.lastPhase) {
      this.lastPhase = phase;
      if (phase === 'jabWindup') audio.emit('audio:play', { sound: 'boss-warn', pitch: 1.25 });
      if (phase === 'backwashWindup') audio.emit('audio:play', { sound: 'boss-warn', pitch: .78 });
      if (phase === 'backwashActive') audio.emit('audio:play', { sound: 'boss-impact', pitch: .72 });
    }
    if (enragedThisFrame) audio.emit('audio:play', { sound: 'boss-spawn', pitch: .75, volume: .62 });
    if (impact) {
      this.impact = { ...impact, bill: boss.billContact, remainingMs: IMPACT_MS };
      audio.emit('audio:play', { sound: 'boss-impact', pitch: impact.snagged ? .9 : 1.36 });
    } else if (this.impact) {
      this.impact.remainingMs -= deltaMs;
      if (this.impact.remainingMs <= 0) this.impact = undefined;
    }

    const caption = phase === 'arrival' ? 'Siltbeak steps out of the reeds.'
      : phase === 'jabWindup' ? 'Silt Jab! Step out of the ring.'
      : phase === 'snagged' ? 'His bill is stuck. Strike now!'
      : phase === 'backwashWindup' || phase === 'backwashActive' ? 'Backwash! Move into the clear lane.'
      : encounter.enraged ? 'Watch for a second jab.' : 'Bait a jab onto the mud marked by roots.';
    if (this.caption.textContent !== caption) this.caption.textContent = caption;
    this.drawAttacks(encounter, boss.position);
  }

  defeated(): void {
    if (!this.encounter || this.encounter.defeated) return;
    this.encounter.defeat();
    this.impact = undefined;
    this.attackArt.clear();
    this.attackEdges.clear();
    this.clearingArt.clear();
    this.celebrationMs = CELEBRATION_MS;
    this.setHealth(0, 1);
    this.caption.textContent = 'Siltbeak yields the crossing.';
    if (this.boss) {
      const { x, y } = this.boss.position;
      this.defeatSprite = this.scene.add.sprite(x, y, SILTBEAK_TEXTURE)
        .setOrigin(.5, SILTBEAK_FOOT).setScale(SILTBEAK_SCALE).setDepth(18).play(this.boss.defeatAnimation);
      this.boss.sprite.setVisible(false);
    }
  }

  destroy(): void {
    this.encounter?.defeat();
    this.defeatSprite?.destroy();
    this.clearingArt.destroy();
    this.attackArt.destroy();
    this.attackEdges.destroy();
    this.hud.remove();
  }

  private readonly clearRoute = (from: Vector2Like, to: Vector2Like, radius: number): boolean =>
    this.navigation.clear(from, to, radius);

  private setHealth(health: number, maximum: number): void {
    const value = String(Math.max(0, Math.ceil(health)));
    if (value === this.track.getAttribute('aria-valuenow')) return;
    this.fill.style.transform = `scaleX(${Math.max(0, health / maximum)})`;
    this.track.setAttribute('aria-valuenow', value);
  }

  private placeClearing(player: Vector2Like): Clearing {
    const { navigation } = this;
    const playerRadius = BALANCE.player.radius;
    const patchClearance = SILTBEAK.mudPatchRadius + playerRadius;
    const dryOrigin = navigation.nearestDry(player, patchClearance);
    const nearby = [player, dryOrigin, ...[96, 192].flatMap(distance =>
      ARENA_HEADINGS.map(heading => offset(player, heading, distance)))];
    const fallbackSpawn = navigation.nearest(offset(player, 0, SILTBEAK.spawnDistance), SILTBEAK.radius);
    let best: Clearing = { origin: player, heading: 0, spawn: fallbackSpawn, patches: [] };
    let bestScore = -1;
    for (const origin of nearby) {
      if (!navigation.clear(player, origin, playerRadius)) continue;
      for (const heading of ARENA_HEADINGS) {
        const spawn = offset(origin, heading, SILTBEAK.spawnDistance);
        if (navigation.blocked(spawn, SILTBEAK.radius)) continue;
        const patches = MUD_PATCH_OFFSETS.map(([forward, sideways]) => ({
          center: offset(origin, heading, forward, sideways), radius: SILTBEAK.mudPatchRadius
        })).filter(({ center }) => !navigation.blocked(center, patchClearance)
          && navigation.clear(origin, center, playerRadius));
        const dryCount = patches.filter(({ center }) => navigation.isDry(center, patchClearance)).length;
        if (dryCount === MUD_PATCH_OFFSETS.length) return { origin, heading, spawn, patches };
        const score = patches.length * 4 + dryCount;
        if (score > bestScore) {
          best = { origin, heading, spawn, patches };
          bestScore = score;
        }
      }
    }
    return best;
  }

  private drawClearing({ origin, heading, patches }: Clearing): void {
    const art = this.clearingArt.clear();
    const shore = offset(origin, heading, 210, 124);
    const bank = Array.from({ length: 32 }, (_, index) => {
      const angle = index * Math.PI / 16;
      const edge = 1 + .08 * Math.sin(angle * 3) + .06 * Math.cos(angle * 5);
      return offset(shore, heading, 166 * Math.cos(angle) * edge, 92 * Math.sin(angle) * edge);
    });
    art.fillStyle(0x64785e, .7).fillPoints(bank, true);
    art.lineStyle(5, 0x4c6153, .64).strokePoints(bank, true);
    art.fillStyle(0x4d7877, .7).fillPoints(bank.map(point => ({
      x: shore.x + (point.x - shore.x) * .9, y: shore.y + (point.y - shore.y) * .9
    })), true);
    for (let i = 0; i < 11; i++) {
      const glint = offset(shore, heading, (i % 4 - 1.5) * 45 + i * 2, (Math.floor(i / 4) - 1) * 37 - i * .5);
      art.fillStyle(i % 3 ? 0xaac0a0 : 0x4c6865, .55).fillEllipse(glint.x, glint.y, 21 + i * 2, 2 + i % 3);
    }
    for (const index of [1, 3, 7, 11, 13, 17, 22, 25, 29]) {
      const base = bank[index];
      for (let reed = -2; reed <= 2; reed++) {
        const x = base.x + reed * 4, y = base.y + Math.abs(reed) * 2;
        const tip = { x: x + reed * 3, y: y - 18 - (index % 4) * 4 + Math.abs(reed) * 5 };
        art.lineStyle(2, reed % 2 ? 0x735b36 : 0x9b9960, .9).lineBetween(x, y, tip.x, tip.y);
        if (reed % 2) art.fillStyle(0x66513c, .9).fillEllipse(tip.x, tip.y, 4, 10);
      }
    }
    for (const { center: { x, y }, radius } of patches) {
      art.fillStyle(0x4b352d, .74).fillCircle(x, y, radius + 2);
      art.fillStyle(0x7c5842, .72).fillCircle(x, y, radius - 4);
      art.lineStyle(2, 0xd1b48a, .82).strokeCircle(x, y, radius);
      for (let i = 0; i < 9; i++) {
        const angle = i * Math.PI * 2 / 9;
        const root = offset({ x, y }, angle, radius + 5);
        const knee = offset({ x, y }, angle + .06, radius - 9);
        const tip = offset({ x, y }, angle + .17, radius - 18 - i % 3 * 5);
        const fork = offset({ x, y }, angle - .16, radius - 15);
        art.lineStyle(5, 0x4a3327, .94).lineBetween(root.x + 1, root.y + 2, knee.x + 1, knee.y + 2);
        art.lineStyle(3, 0xd2b58a, .92).lineBetween(root.x, root.y, knee.x, knee.y).lineBetween(knee.x, knee.y, tip.x, tip.y);
        art.lineStyle(2, 0xa89066, .88).lineBetween(knee.x, knee.y, fork.x, fork.y);
      }
      art.fillStyle(0x5f473c, .66).fillEllipse(x - 9, y + 4, 44, 11).fillEllipse(x + 10, y - 13, 28, 7);
      art.fillStyle(0xccab79, .4).fillEllipse(x - 8, y + 2, 26, 2).fillEllipse(x + 12, y - 15, 14, 2);
    }
  }

  private drawAttacks(encounter: SiltbeakEncounter, boss: Vector2Like): void {
    const art = this.attackArt.clear();
    const edges = this.attackEdges.clear();
    const { phase, phaseProgress, jabCenter, backwash } = encounter;
    const calm = reducedMotion();
    if (jabCenter && phase === 'jabWindup') {
      const { x, y } = jabCenter, radius = SILTBEAK.jabRadius;
      const angle = Math.atan2(y - boss.y, x - boss.x);
      const lineStart = offset(boss, angle, SILTBEAK.radius * .65);
      const lineEnd = offset(jabCenter, angle, -radius);
      if (Math.hypot(x - boss.x, y - boss.y) > radius + SILTBEAK.radius * .65) {
        art.lineStyle(5, 0x4e3024, .7).lineBetween(lineStart.x, lineStart.y, lineEnd.x, lineEnd.y);
        art.lineStyle(2, 0xffd294, .92).lineBetween(lineStart.x, lineStart.y, lineEnd.x, lineEnd.y);
      }
      art.fillStyle(0xc65028, .4).fillCircle(x, y, radius);
      art.lineStyle(6, 0x572b1b, .92).strokeCircle(x, y, radius);
      edges.lineStyle(2.5, 0xffd69b, .94).strokeCircle(x, y, radius);
      if (!calm && phaseProgress > 0) {
        art.lineStyle(4, 0xff733f, .92).beginPath()
          .arc(x, y, radius - 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * phaseProgress).strokePath();
      }
      art.fillStyle(0xffe4b6, 1).fillCircle(x, y, 3);
    }
    if (backwash) {
      const active = phase === 'backwashActive';
      for (const corners of backwashStrips(backwash)) {
        art.fillStyle(active ? 0x408c9c : 0x235666, active ? .74 : .53).fillPoints(corners, true);
        art.lineStyle(7, 0x153d45, .83).strokePoints(corners, true);
        edges.lineStyle(2.5, active ? 0xc0f4ec : 0xa0dbe6, .94).strokePoints(corners, true);
        for (let i = 1; i <= 5; i++) {
          const flow = (i / 6 + (calm ? 0 : phaseProgress * (active ? .5 : .16))) % 1;
          const start = lerpPoint(corners[0], corners[1], flow);
          const end = lerpPoint(corners[3], corners[2], flow);
          const foamStart = lerpPoint(start, end, .18);
          const foamEnd = lerpPoint(start, end, .82);
          art.lineStyle(active ? 3 : 2, 0xd4f3e5, active ? .67 : .43)
            .lineBetween(foamStart.x, foamStart.y, foamEnd.x, foamEnd.y);
        }
      }
    }
    if (this.impact) {
      const { remainingMs, bill, center, snagged } = this.impact;
      const { x, y } = center;
      const fade = remainingMs / IMPACT_MS, outward = calm ? .45 : 1 - fade;
      // The two profile poses can land off the locked disk. Follow the bill with a quick trail of displaced silt.
      const trailAlpha = Math.max(0, 1 - (1 - fade) * 3);
      if (trailAlpha > 0 && Math.hypot(x - bill.x, y - bill.y) > SILTBEAK.jabRadius) {
        const tail = lerpPoint(bill, center, calm ? .12 : (1 - trailAlpha) * .84);
        art.lineStyle(8, 0x643b25, .62 * trailAlpha).lineBetween(tail.x, tail.y, x, y);
        art.lineStyle(3, 0xffcf87, .9 * trailAlpha).lineBetween(tail.x, tail.y, x, y);
      }
      art.fillStyle(snagged ? 0x846447 : 0xd6804b, .5 * fade).fillCircle(x, y, 15 + outward * 19);
      art.lineStyle(3, snagged ? 0xdac197 : 0xffd19a, .9 * fade).strokeCircle(x, y, 9 + outward * SILTBEAK.jabRadius);
      if (!calm) for (let i = 0; i < 8; i++) {
        const dot = offset({ x, y }, i * Math.PI / 4, 12 + outward * (28 + i % 3 * 8));
        art.fillStyle(snagged ? 0xb18c62 : 0xfbe0a4, fade).fillCircle(dot.x, dot.y, 3 * fade + 1);
      }
    }
    if (phase === 'snagged' && jabCenter) {
      art.lineStyle(3, 0xeae091, .75).strokeCircle(jabCenter.x, jabCenter.y, 15);
    }
  }
}

function lerpPoint(from: Vector2Like, to: Vector2Like, fraction: number): Vector2Like {
  return { x: from.x + (to.x - from.x) * fraction, y: from.y + (to.y - from.y) * fraction };
}
