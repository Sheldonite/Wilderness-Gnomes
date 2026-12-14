import type Phaser from 'phaser';
import { WEAPONS, type ProjectileWeaponDefinition } from '../config/weapons';
import { SWORD_TREASURE_EFFECTS, TREASURE_EFFECTS } from '../config/treasures';
import type { DealDamage } from '../core/CombatResolver';
import { swordHalfArc, swordHits, swordReach } from '../core/SwordSwing';
import { weaponUpgrades } from '../core/WeaponUpgrades';
import type { PlayerStats, Vector2Like } from '../core/types';
import type { EnemyController } from '../entities/EnemyController';
import { Projectile } from '../entities/Projectile';
import { distanceSq, normalize } from '../utils/math';

export class WeaponSystem {
  private cooldownRemainingMs = 350;
  private shotThisFrame = false;
  private riposteReady = false;
  private readonly playerAnchor: Vector2Like = { x: 0, y: 0 };
  aimAngle = 0;

  constructor(private readonly scene: Phaser.Scene, private readonly random: () => number = Math.random) {}

  consumeShot(): boolean {
    const fired = this.shotThisFrame;
    this.shotThisFrame = false;
    return fired;
  }

  readyVolley(): void {
    this.cooldownRemainingMs = 0;
  }

  onDash(stats: PlayerStats): void {
    if (stats.weaponId === 'sword' && stats.upgradeCounts.riposte) this.riposteReady = true;
  }

  update(
    deltaMs: number,
    playerPosition: Vector2Like,
    stats: PlayerStats,
    enemies: EnemyController[],
    projectiles: Projectile[],
    manualAim?: Vector2Like,
    echoOrigin?: Vector2Like,
    dealDamage?: DealDamage
  ): boolean {
    this.shotThisFrame = false;
    this.cooldownRemainingMs -= deltaMs;
    this.playerAnchor.x = playerPosition.x;
    this.playerAnchor.y = playerPosition.y;

    const arm = WEAPONS[stats.weaponId];
    const reach = arm.behavior === 'sword' ? swordReach(stats) : undefined;
    const aimTarget = manualAim ?? this.findClosestEnemy(playerPosition, enemies, reach)?.position;
    if (aimTarget) {
      this.aimAngle = Math.atan2(aimTarget.y - playerPosition.y, aimTarget.x - playerPosition.x);
    }
    if (this.cooldownRemainingMs > 0 || !aimTarget) {
      return false;
    }

    this.cooldownRemainingMs = stats.weaponCooldownMs / (1 + stats.shoutAttackSpeedBonus + (stats.shrineAttackSpeedBonus ?? 0));
    this.shotThisFrame = true;
    if (arm.behavior === 'sword') {
      const sweep = { reach: reach ?? arm.reach, halfArc: swordHalfArc(stats) };
      const riposte = this.riposteReady;
      this.riposteReady = false;
      this.swingSword(playerPosition, this.aimAngle, sweep, enemies, stats, dealDamage, false, riposte);
      this.scene.events.emit('audio:play', 'shot-sword');
      if (!echoOrigin) return false;
      const echoTarget = manualAim ?? this.findClosestEnemy(echoOrigin, enemies, sweep.reach)?.position;
      if (!echoTarget) return false;
      const echoAngle = Math.atan2(echoTarget.y - echoOrigin.y, echoTarget.x - echoOrigin.x);
      this.swingSword(echoOrigin, echoAngle, sweep, enemies, stats, dealDamage, true, false);
      return true;
    }
    this.fireProjectiles(arm, playerPosition, aimTarget, stats, projectiles);
    this.scene.events.emit('audio:play', `shot-${stats.weaponId}`);
    if (!echoOrigin) return false;
    this.fireProjectiles(arm, echoOrigin, aimTarget, stats, projectiles, true);
    return true;
  }

  private findClosestEnemy(
    playerPosition: Vector2Like,
    enemies: EnemyController[],
    reach?: number
  ): EnemyController | undefined {
    let closest: EnemyController | undefined;
    let closestDistance = Number.POSITIVE_INFINITY;

    for (const enemy of enemies) {
      if (enemy.isDead) continue;
      const d = distanceSq(playerPosition, enemy.position);
      if (d < closestDistance && (reach === undefined || d <= (reach + enemy.radius) ** 2)) {
        closestDistance = d;
        closest = enemy;
      }
    }

    return closest;
  }

  private fireProjectiles(
    arm: ProjectileWeaponDefinition,
    playerPosition: Vector2Like,
    targetPosition: Vector2Like,
    stats: PlayerStats,
    projectiles: Projectile[],
    echo = false
  ): void {
    const baseAngle = Math.atan2(targetPosition.y - playerPosition.y, targetPosition.x - playerPosition.x);
    const count = stats.projectileCount;
    const spread = arm.spreadRadians;
    const startOffset = count > 1 ? -((count - 1) * spread) / 2 : 0;
    const upgrades = weaponUpgrades(stats);
    const damage = this.attackDamage(stats, echo);
    const muzzle = arm.muzzleOffset ?? 0;

    for (let i = 0; i < count; i += 1) {
      const angle = baseAngle + startOffset + i * spread;
      const direction = normalize(Math.cos(angle), Math.sin(angle));
      projectiles.push(
        new Projectile(
          this.scene,
          playerPosition.x + direction.x * muzzle,
          playerPosition.y + direction.y * muzzle,
          {
            x: direction.x * arm.projectileSpeed,
            y: direction.y * arm.projectileSpeed
          },
          arm.projectileLifetimeMs,
          damage,
          upgrades.extraTargets,
          {
            ...upgrades,
            radius: arm.projectileRadius,
            texture: arm.texture,
            displaySize: arm.displaySize,
            trailColor: echo ? 0xd0aaff : arm.trailColor,
            behavior: arm.behavior,
            boomerangRange: arm.boomerangRange,
            playerAnchor: arm.behavior === 'boomerang' ? (echo ? playerPosition : this.playerAnchor) : undefined,
            splashRadius: arm.splashRadius,
            splashDamageRatio: arm.splashDamageRatio,
            sweepOrigin: muzzle ? { ...playerPosition } : undefined,
            source: echo ? 'traveling-marionette' : 'weapon'
          }
        )
      );
    }
  }

  private attackDamage(stats: PlayerStats, echo: boolean): number {
    return stats.projectileDamage * (1 + (stats.harvestBonus ?? 0)) * (stats.spellPowerMultiplier ?? 1)
      * (echo ? TREASURE_EFFECTS.marionette.damageScale : 1);
  }

  private swingSword(
    origin: Vector2Like,
    angle: number,
    { reach, halfArc }: { reach: number; halfArc: number },
    enemies: EnemyController[],
    stats: PlayerStats,
    dealDamage: DealDamage | undefined,
    echo: boolean,
    riposte: boolean
  ): void {
    const damage = this.attackDamage(stats, echo) * (riposte ? SWORD_TREASURE_EFFECTS.riposteDamageMultiplier : 1);
    const { hitHeal } = WEAPONS.sword;
    for (const enemy of enemies) {
      if (enemy.isDead || !swordHits(origin, angle, reach, halfArc, enemy)) continue;
      const healthBefore = enemy.health;
      dealDamage?.(enemy, damage, echo ? 'traveling-marionette' : 'weapon');
      if (enemy.health < healthBefore && stats.health > 0 && stats.health < stats.maxHealth && this.random() < hitHeal.chance) {
        stats.health = Math.min(stats.maxHealth, stats.health + hitHeal.amount);
      }
    }

    const start = angle - halfArc;
    const end = angle + halfArc;
    const color = echo ? 0xd0aaff : riposte ? 0xffd879 : WEAPONS.sword.trailColor;
    const slash = this.scene.add.graphics().setPosition(origin.x, origin.y).setDepth(22);
    slash.fillStyle(color, 0.16).beginPath().moveTo(0, 0).arc(0, 0, reach, start, end).closePath().fillPath();
    slash.fillStyle(color, 0.7).beginPath().arc(0, 0, reach, start, end);
    slash.arc(-Math.cos(angle) * 15, -Math.sin(angle) * 15, reach, end, start, true).closePath().fillPath();
    slash.lineStyle(riposte ? 4 : 2, 0xfff5d7, 0.96).beginPath().arc(0, 0, reach, start, end).strokePath();
    this.scene.tweens.add({ targets: slash, alpha: 0, duration: 180, ease: 'Quad.easeOut', onComplete: () => slash.destroy() });
  }
}
