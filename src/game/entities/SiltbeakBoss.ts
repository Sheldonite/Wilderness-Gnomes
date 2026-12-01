import type Phaser from 'phaser';
import { SILTBEAK } from '../config/siltbeakBoss';
import {
  SILTBEAK_FOOT, SILTBEAK_JAB_CONTACT_FRAME, SILTBEAK_JAB_LEAD_MS, SILTBEAK_JAB_POSE_MS,
  SILTBEAK_SCALE, SILTBEAK_TEXTURE, siltbeakPose, siltbeakWalk
} from '../config/siltbeakSprite';
import { bossPursuitStep } from '../core/BossPursuit';
import { createNavigationRoute, type SceneryNavigation } from '../core/SceneryNavigation';
import type { SiltbeakEncounter } from '../core/SiltbeakEncounter';
import type { Vector2Like } from '../core/types';
import { EnemyController } from './EnemyController';

/** The encounter locks attacks and assigns damage. The heron follows its phase and keeps its feet planted during attacks. */
export class SiltbeakBoss extends EnemyController {
  private facingRight = true;
  private animation = siltbeakPose('idle', true);
  private jabPoseMs = 0;
  private readonly pursuitRoute = createNavigationRoute();

  constructor(scene: Phaser.Scene, point: Vector2Like, navigation: SceneryNavigation,
    private readonly encounter: SiltbeakEncounter, health: number) {
    super(scene, point.x, point.y, 0, navigation, {
      texture: SILTBEAK_TEXTURE,
      radius: SILTBEAK.radius,
      scale: SILTBEAK_SCALE,
      animation: siltbeakPose('idle', true),
      shadow: { foot: 0, width: 120, height: 42, alpha: .76, contactAlpha: .3 },
      boss: { contactDamage: SILTBEAK.contactDamage }
    });
    this.health = this.maxHealth = health;
    this.sprite.setOrigin(.5, SILTBEAK_FOOT).setDepth(18);
  }

  override update(deltaMs: number, player: Vector2Like): void {
    if (this.isDead) return;
    const { phase, phaseProgress, impact, jabCenter, backwash } = this.encounter;
    if (impact) {
      this.face(impact.center);
      this.jabPoseMs = SILTBEAK_JAB_POSE_MS - SILTBEAK_JAB_LEAD_MS;
      this.play(siltbeakPose('jab', this.facingRight), SILTBEAK_JAB_CONTACT_FRAME);
      return;
    }
    this.jabPoseMs = Math.max(0, this.jabPoseMs - deltaMs);
    if (this.jabPoseMs > 0) return;

    if (phase === 'jabWindup' || phase === 'snagged') {
      if (jabCenter) this.face(jabCenter);
      const jabInProgress = (1 - phaseProgress) * SILTBEAK.jabWindupMs <= SILTBEAK_JAB_LEAD_MS;
      const pose = phase === 'snagged' ? 'snag' : jabInProgress ? 'jab' : 'windup';
      this.play(siltbeakPose(pose, this.facingRight));
      return;
    }
    if (phase === 'backwashWindup' || phase === 'backwashActive') {
      if (backwash) this.face(backwash.center);
      this.play(siltbeakPose('spread', this.facingRight));
      return;
    }
    if (phase === 'arrival' || phase === 'stalking' || phase === 'jabGap') {
      const before = this.position;
      const step = bossPursuitStep(before, player, SILTBEAK.standOff, SILTBEAK.speed, this.effectiveSlow, deltaMs);
      const next = this.navigation!.toward(before, player, Math.hypot(step.x, step.y), this.radius, this.pursuitRoute);
      const dx = next.x - before.x, dy = next.y - before.y;
      if (Math.hypot(dx, dy) > .05) {
        this.sprite.setPosition(next.x, next.y);
        if (Math.abs(dx) > .05) this.facingRight = dx > 0;
        // The sheet starts with down, then proceeds counterclockwise.
        const row = Math.round(Math.atan2(dx, dy) / (Math.PI / 4));
        this.play(siltbeakWalk((row + 8) % 8));
        return;
      }
      this.face(player);
    }
    this.play(siltbeakPose('idle', this.facingRight));
  }

  get defeatAnimation(): string {
    return siltbeakPose('defeat', this.facingRight);
  }

  get billContact(): Vector2Like {
    const { x, y } = this.position;
    // The grounded jab frame reaches 84 source pixels ahead of the common foot anchor.
    return { x: x + 84 * SILTBEAK_SCALE * (this.facingRight ? 1 : -1), y: y + 4 * SILTBEAK_SCALE };
  }

  private face(point: Vector2Like): void {
    const dx = point.x - this.position.x;
    if (Math.abs(dx) > .05) this.facingRight = dx > 0;
  }

  private play(key: string, startFrame = 0): void {
    if (key === this.animation) return;
    this.animation = key;
    this.sprite.play({ key, startFrame });
  }
}
