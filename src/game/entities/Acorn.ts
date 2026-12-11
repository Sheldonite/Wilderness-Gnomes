import Phaser from 'phaser';
import { BALANCE } from '../config/balance';
import { LOOK, reducedMotion } from '../config/presentation';
import type { Vector2Like } from '../core/types';

interface AcornOptions {
  damage?: number;
  tint?: number;
  look?: { texture: string; size: number };
  fromBoss?: boolean;
  acornTrail?: boolean;
}

/** An acorn thrown by a grey squirrel (or a boss's shard or feather). Flies straight, spins, and hurts the player on contact. */
export class Acorn {
  readonly radius = BALANCE.rangedEnemy.acornRadius;
  readonly sprite: Phaser.GameObjects.Sprite;
  readonly damage: number;
  readonly damageSource: 'direct' | 'boss-direct';
  isDead = false;
  private readonly wake?: Phaser.GameObjects.Graphics;
  private calm = false;
  private ageMs = 0;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    private readonly velocity: Vector2Like,
    options: AcornOptions = {}
  ) {
    const { tint, look = { texture: LOOK.texture.acorn, size: 18 } } = options;
    this.damage = options.damage ?? BALANCE.rangedEnemy.acornDamage;
    this.damageSource = options.fromBoss ? 'boss-direct' : 'direct';
    this.sprite = scene.add.sprite(x, y, look.texture).setDisplaySize(look.size, look.size);
    if (tint !== undefined) this.sprite.setTint(tint);
    this.sprite.setDepth(LOOK.depth.spell);
    if (look.texture === LOOK.texture.acorn && (options.acornTrail ?? !options.fromBoss)) {
      this.wake = scene.add.graphics().setDepth(LOOK.depth.spell - 0.1).setPosition(x, y);
      this.wake.rotation = Math.atan2(velocity.y, velocity.x);
      this.calm = reducedMotion();
      this.drawWake(this.wake);
    }
  }

  update(deltaMs: number): void {
    if (this.isDead) return;
    const dt = deltaMs / 1000;
    this.sprite.setPosition(this.sprite.x + this.velocity.x * dt, this.sprite.y + this.velocity.y * dt);
    if (this.wake) {
      const calm = reducedMotion();
      if (calm !== this.calm) {
        this.calm = calm;
        this.drawWake(this.wake);
      }
      this.wake.setPosition(this.sprite.x, this.sprite.y);
    }
    if (!this.calm) this.sprite.rotation += dt * 9;
    this.ageMs += deltaMs;
    if (this.ageMs >= BALANCE.rangedEnemy.acornLifetimeMs) this.isDead = true;
  }

  private drawWake(g: Phaser.GameObjects.Graphics): void {
    g.clear();
    if (!this.calm) {
      g.fillStyle(0x672e20, .56).fillPoints([
        { x: -2, y: -6 }, { x: -12, y: -4 }, { x: -33, y: 0 }, { x: -12, y: 4 }, { x: -2, y: 6 }
      ], true);
      g.fillStyle(0xce7445, .86).fillTriangle(-2, -3, -27, 0, -2, 3);
      g.lineStyle(1.1, 0xffc18d, .84).lineBetween(-19, -1, -6, -3);
    }
    g.lineStyle(2.8, 0x672e20, .88).strokeCircle(0, 0, this.radius + .5);
    g.lineStyle(1.1, 0xffac72, .96).strokeCircle(0, 0, this.radius + .5);
  }

  destroy(): void {
    this.wake?.destroy();
    this.sprite.destroy();
  }

  get position(): Vector2Like {
    return { x: this.sprite.x, y: this.sprite.y };
  }
}
