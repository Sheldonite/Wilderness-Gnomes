import type Phaser from 'phaser';
import { DOE_SPRITE_KEY, DOE_WALK_ANIMATION_BY_DIRECTION } from '../config/enemySprite';
import { LOOK, reducedMotion } from '../config/presentation';
import { TREASURE_EFFECTS, type TreasureId } from '../config/treasures';
import type { DealDamage } from '../core/CombatResolver';
import type { SceneryNavigation } from '../core/SceneryNavigation';
import { TreasureRun } from '../core/TreasureRun';
import type { Vector2Like } from '../core/types';
import type { EnemyController } from '../entities/EnemyController';
import { distanceSq } from '../utils/math';

const PICKUP_RANGE = 34;

interface GhostHerd {
  start: Vector2Like;
  direction: Vector2Like;
  startedAt: number;
  traveled: number;
  sprites: Phaser.GameObjects.Sprite[];
  hitIds: Set<number>;
}

export class TreasureSystem {
  readonly run = new TreasureRun();
  private readonly art: Phaser.GameObjects.Graphics;
  private scarecrow?: { position: Vector2Like; until: number };
  private honeycomb?: { position: Vector2Like; until: number; steppedAway: boolean };
  private cache?: { position: Vector2Like; origin: Vector2Like };
  private herd?: GhostHerd;
  private leaves?: { position: Vector2Like; startedAt: number };

  constructor(private readonly scene: Phaser.Scene, private readonly navigation: SceneryNavigation) {
    this.art = scene.add.graphics().setDepth(LOOK.depth.pickup + 1);
  }

  equip(id: TreasureId): void {
    if (this.run.equipped === id) return;
    this.scarecrow = undefined;
    this.honeycomb = undefined;
    this.cache = undefined;
    this.clearHerd();
    this.run.equip(id);
  }

  dash(now: number, position: Vector2Like, direction: Vector2Like): void {
    const action = this.run.dash(now);
    if (action === 'scarecrow') {
      this.scarecrow = { position: { ...position }, until: now + TREASURE_EFFECTS.scarecrow.durationMs };
    } else if (action === 'herd') {
      this.clearHerd();
      const angle = Math.round(Math.atan2(direction.y, direction.x) / (Math.PI / 4)) * (Math.PI / 4);
      const walk = DOE_WALK_ANIMATION_BY_DIRECTION[`${Math.round(Math.cos(angle))},${Math.round(Math.sin(angle))}`];
      const sprites = [-1, 0, 1].map(() => this.scene.add.sprite(position.x, position.y, DOE_SPRITE_KEY)
        .setOrigin(.5, .72).setTint(0xb2efe2).setAlpha(.64).setDepth(LOOK.depth.pickup + 2).play(walk));
      this.herd = { start: { ...position }, direction: { ...direction }, startedAt: now, traveled: 0, hitIds: new Set(), sprites };
      this.scene.events.emit('audio:play', 'shrine');
    }
  }

  targetFor(enemy: EnemyController, player: Vector2Like): Vector2Like {
    if (!this.scarecrow || enemy.isBoss || enemy.elite) return player;
    return distanceSq(enemy.position, this.scarecrow.position) <= TREASURE_EFFECTS.scarecrow.range ** 2
      ? this.scarecrow.position : player;
  }

  tookDamage(now: number, position: Vector2Like): void {
    if (!this.run.dropHoneycomb(now)) return;
    this.honeycomb = { position: { ...position }, until: now + TREASURE_EFFECTS.honeycomb.durationMs, steppedAway: false };
  }

  revealCache(chest: Vector2Like, player: Vector2Like, radius: number): boolean {
    if (this.run.equipped !== 'mothkeepers-pin' || this.run.mothReleased) return false;
    const position = this.findDryGround(chest, [300, 230, 170, 105], radius,
      candidate => distanceSq(player, candidate) > 90 ** 2 && this.navigation.clear(player, candidate, radius));
    if (!position) return false;
    this.cache = { position, origin: { ...chest } };
    this.run.mothReleased = true;
    return true;
  }

  get cachePosition(): Vector2Like | undefined { return this.cache?.position; }

  status(now: number): string {
    return this.cache ? 'Follow the moth' : this.run.status(now);
  }

  rewind(now: number, position: Vector2Like, radius: number, enemies: readonly EnemyController[]): Vector2Like | undefined {
    if (!this.run.rewindReady) return undefined;
    const safe = (candidate: Vector2Like) => this.safeFooting(candidate, radius, enemies);
    const landing = this.run.rewind(now, safe)
      ?? this.findDryGround(position, [48, 85, 130, 200], radius, safe)
      ?? this.navigation.nearestDry(position, radius);
    this.leaves = { position: { ...position }, startedAt: now };
    return landing;
  }

  update(now: number, level: number, player: Vector2Like, radius: number, enemies: EnemyController[], damage: DealDamage,
    heal: (amount: number) => void): boolean {
    if (this.run.rewindReady && this.safeFooting(player, radius, enemies)) this.run.noteSafePosition(now, player);
    if (this.scarecrow && now >= this.scarecrow.until) this.scarecrow = undefined;
    if (this.honeycomb && now >= this.honeycomb.until) this.honeycomb = undefined;
    if (this.honeycomb) {
      const distSq = distanceSq(player, this.honeycomb.position);
      if (distSq > PICKUP_RANGE ** 2) this.honeycomb.steppedAway = true;
      else if (this.honeycomb.steppedAway && this.navigation.clear(player, this.honeycomb.position, radius)) {
        this.honeycomb = undefined;
        heal(TREASURE_EFFECTS.honeycomb.heal);
      }
    }
    const atCache = Boolean(this.cache && distanceSq(player, this.cache.position) <= PICKUP_RANGE ** 2
      && this.navigation.clear(player, this.cache.position, radius));
    if (atCache) this.cache = undefined;
    this.advanceHerd(now, level, enemies, damage);
    this.paint(now);
    return atCache;
  }

  private safeFooting(position: Vector2Like, radius: number, enemies: readonly EnemyController[]): boolean {
    return this.navigation.isDry(position, radius) && !this.navigation.blocked(position, radius)
      && !enemies.some(enemy => !enemy.isDead && distanceSq(position, enemy.position) <= (radius + enemy.radius) ** 2);
  }

  private findDryGround(origin: Vector2Like, offsets: readonly number[], radius: number,
    canReach: (candidate: Vector2Like) => boolean): Vector2Like | undefined {
    for (const offset of offsets) for (let i = 0; i < 16; i++) {
      const azimuth = i * Math.PI / 8;
      const candidate = { x: origin.x + offset * Math.cos(azimuth), y: origin.y + offset * Math.sin(azimuth) };
      if (this.navigation.isDry(candidate, radius + 6) && !this.navigation.blocked(candidate, radius + 6) && canReach(candidate)) {
        return candidate;
      }
    }
    return undefined;
  }

  private advanceHerd(now: number, level: number, enemies: EnemyController[], damage: DealDamage): void {
    const herd = this.herd;
    if (!herd) return;
    const { durationMs, speed, halfWidth, damage: baseDamage, damagePerLevel } = TREASURE_EFFECTS.herd;
    const time = now - herd.startedAt;
    const distance = Math.min(durationMs, time) * speed / 1_000;
    for (const enemy of enemies) {
      if (enemy.isDead || herd.hitIds.has(enemy.id)) continue;
      const dx = enemy.position.x - herd.start.x, dy = enemy.position.y - herd.start.y;
      const along = dx * herd.direction.x + dy * herd.direction.y;
      const across = dx * herd.direction.y - dy * herd.direction.x;
      if (along < herd.traveled - enemy.radius || along > distance + enemy.radius || Math.abs(across) > halfWidth + enemy.radius) continue;
      herd.hitIds.add(enemy.id);
      damage(enemy, baseDamage + damagePerLevel * level, 'borrowed-herd-banner');
      if (!enemy.isBoss && !enemy.isDead) enemy.displace(herd.direction.x * 48, herd.direction.y * 48);
    }
    herd.traveled = distance;
    for (const [i, sprite] of herd.sprites.entries()) {
      const across = (i - 1) * 54;
      const along = distance - (i === 1 ? 0 : 29);
      sprite.setPosition(herd.start.x + herd.direction.x * along - herd.direction.y * across,
        herd.start.y + herd.direction.y * along + herd.direction.x * across);
      sprite.setAlpha(.64 * Math.min(1, Math.max(0, (durationMs - time) / 190)));
    }
    if (time >= durationMs) this.clearHerd();
  }

  private paint(now: number): void {
    const graphics = this.art.clear();
    if (this.scarecrow) {
      const { x, y } = this.scarecrow.position;
      graphics.fillStyle(0x242827, .35).fillEllipse(x, y + 2, 35, 11);
      graphics.lineStyle(4, 0x79502e).lineBetween(x, y, x, y - 30);
      graphics.lineStyle(5, 0xc99b56).lineBetween(x - 16, y - 19, x + 16, y - 19);
      graphics.fillStyle(0x779880).fillTriangle(x - 10, y - 8, x, y - 24, x + 10, y - 8);
      graphics.fillStyle(0xf0c881).fillCircle(x, y - 28, 6);
      graphics.fillStyle(0xc89852).fillTriangle(x - 10, y - 29, x + 1, y - 43, x + 10, y - 29);
    }
    if (this.honeycomb) {
      const { x, y } = this.honeycomb.position;
      graphics.lineStyle(2, 0xffd485, .85).strokeEllipse(x, y, 31, 16);
      graphics.fillStyle(0xf4bd53).fillRoundedRect(x - 6, y - 12, 12, 14, 3);
      graphics.lineStyle(2, 0xad6530, .7).lineBetween(x - 4, y - 7, x + 4, y - 7);
    }
    if (this.cache) {
      const { position, origin } = this.cache;
      const wing = reducedMotion() ? .65 : .5 + Math.sin(now / 71) * .4;
      const drift = reducedMotion() ? .6 : .55 + Math.sin(now / 600) * .25;
      const x = origin.x + (position.x - origin.x) * drift;
      const y = origin.y + (position.y - origin.y) * drift - 14;
      graphics.fillStyle(0xffe3a0, .2).fillCircle(x, y, 17);
      graphics.fillStyle(0xffefb0).fillEllipse(x - 4, y, 9 * wing, 7).fillEllipse(x + 4, y, 9 * wing, 7);
      graphics.lineStyle(2, 0xdbb7ff, .85).strokeEllipse(position.x, position.y, 54, 24);
      graphics.fillStyle(0x573a52).fillRoundedRect(position.x - 16, position.y - 20, 32, 21, 5);
      graphics.fillStyle(0xebc481).fillRoundedRect(position.x - 13, position.y - 18, 26, 8, 4);
      graphics.fillStyle(0xffe0a5).fillCircle(position.x, position.y - 8, 3);
    }
    if (this.leaves) {
      const age = now - this.leaves.startedAt;
      if (age >= 850) this.leaves = undefined;
      else {
        const { x, y } = this.leaves.position;
        const spread = reducedMotion() ? 28 : 10 + age * .07;
        for (let i = 0; i < 8; i++) {
          const angle = i * Math.PI / 4;
          graphics.fillStyle(i % 2 === 0 ? 0xffb75a : 0xdc6e4d, 1 - age / 850)
            .fillEllipse(x + Math.cos(angle) * spread, y + Math.sin(angle) * spread - 6, 8, 5);
        }
      }
    }
  }

  private clearHerd(): void {
    this.herd?.sprites.forEach(sprite => sprite.destroy());
    this.herd = undefined;
  }

  destroy(): void {
    this.clearHerd();
    this.art.destroy();
  }
}
