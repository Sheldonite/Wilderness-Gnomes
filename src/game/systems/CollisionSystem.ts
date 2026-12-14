import { EnemySeparation } from '../core/EnemySeparation';
import { BALANCE } from '../config/balance';
import { GameManager } from '../core/GameManager';
import { EnemyController } from '../entities/EnemyController';
import { PlayerController } from '../entities/PlayerController';
import { Projectile } from '../entities/Projectile';
import { XPOrb } from '../entities/XPOrb';
import { Acorn } from '../entities/Acorn';
import { distanceSq } from '../utils/math';
import type { DealDamage } from '../core/CombatResolver';
import type { Vector2Like } from '../core/types';

function segmentEntry(start: Vector2Like, end: Vector2Like, center: Vector2Like, radius: number): number | undefined {
  const dx = end.x - start.x, dy = end.y - start.y;
  const ox = start.x - center.x, oy = start.y - center.y;
  const distance = ox * ox + oy * oy - radius * radius;
  if (distance <= 0) return 0;
  const lengthSq = dx * dx + dy * dy;
  const projection = ox * dx + oy * dy;
  const discriminant = projection * projection - lengthSq * distance;
  if (lengthSq === 0 || discriminant < 0) return undefined;
  const entry = (-projection - Math.sqrt(discriminant)) / lengthSq;
  return entry >= 0 && entry <= 1 ? entry : undefined;
}

export class CollisionSystem {
  private readonly separation = new EnemySeparation();
  update(
    timeMs: number,
    player: PlayerController,
    gameManager: GameManager,
    enemies: EnemyController[],
    projectiles: Projectile[],
    xpOrbs: XPOrb[],
    damage: DealDamage,
    acorns: Acorn[] = []
  ): void {
    this.handleEnemySeparation(enemies);
    this.handlePlayerEnemyContact(timeMs, player, gameManager, enemies, damage);
    if (gameManager.state !== 'Playing') return;
    this.handleAcornHits(player, gameManager, acorns);
    if (gameManager.state !== 'Playing') return;
    const comboMultiplier = typeof gameManager.getComboDamageMultiplier === 'function'
      ? gameManager.getComboDamageMultiplier()
      : 1;
    this.handleProjectileEnemyHits(enemies, projectiles, damage, comboMultiplier);
    this.handleXpCollection(player, gameManager, xpOrbs);
  }

  private handlePlayerEnemyContact(
    timeMs: number,
    player: PlayerController,
    gameManager: GameManager,
    enemies: EnemyController[],
    damage: DealDamage
  ): void {
    for (const enemy of enemies) {
      if (enemy.isDead) {
        continue;
      }

      const contact = distanceSq(player.position, enemy.position) <= (player.radius + enemy.radius) ** 2
        && timeMs - enemy.lastContactDamageAt >= BALANCE.enemy.contactDamageCooldownMs;
      if (enemy.stampedeLaneActive) enemy.resolveStampedeContact(contact);
      if (contact) {
        enemy.lastContactDamageAt = timeMs;
        const defense = gameManager.damagePlayer(enemy.contactDamage, enemy.isBoss ? 'boss-contact' : 'contact');
        if (defense?.kind === 'parry') damage(enemy, defense.counterDamage, 'briar-guard');
        if (gameManager.state !== 'Playing') return;
      }
    }
  }

  private handleAcornHits(player: PlayerController, gameManager: GameManager, acorns: Acorn[]): void {
    for (const acorn of acorns) {
      if (acorn.isDead) continue;
      const minDistance = player.radius + acorn.radius;
      if (distanceSq(player.position, acorn.position) > minDistance * minDistance) continue;
      acorn.isDead = true;
      gameManager.damagePlayer(acorn.damage, acorn.damageSource);
      if (gameManager.state !== 'Playing') return;
    }
  }

  private handleProjectileEnemyHits(
    enemies: EnemyController[],
    projectiles: Projectile[],
    damage: DealDamage,
    comboMultiplier = 1
  ): void {
    for (const projectile of projectiles) {
      if (projectile.isDead) {
        continue;
      }

      const start = projectile.previousPosition;
      const end = projectile.position;
      // Crossbow quarrels start their first sweep behind the rendered muzzle, then sweep each travel step.
      const targets = start ? enemies.flatMap(enemy => {
        if (enemy.isDead || projectile.hitEnemyIds.has(enemy.id)) return [];
        const time = segmentEntry(start, end, enemy.position, projectile.radius + enemy.radius);
        return time === undefined ? [] : [{ enemy, time, impact: {
          x: start.x + (end.x - start.x) * time,
          y: start.y + (end.y - start.y) * time
        } }];
      }).sort((a, b) => a.time - b.time) : enemies;

      for (const target of targets) {
        const enemy = 'enemy' in target ? target.enemy : target;
        const impact = 'impact' in target ? target.impact : undefined;
        if (enemy.isDead) {
          continue;
        }

        if (projectile.hitEnemyIds.has(enemy.id)) {
          continue;
        }

        const minDistance = projectile.radius + enemy.radius;
        if (!impact && distanceSq(projectile.position, enemy.position) > minDistance * minDistance) {
          continue;
        }

        damage(enemy, projectile.damage * comboMultiplier, projectile.source);
        const redirected = projectile.markHit(enemy.id, enemies, impact);
        projectile.spawnSplits(projectiles);
        if (projectile.isDead || redirected) break;
      }
    }
  }

  private handleXpCollection(
    player: PlayerController,
    gameManager: GameManager,
    xpOrbs: XPOrb[]
  ): void {
    if (gameManager.state !== 'Playing') return;
    const collectRangeSq = BALANCE.xp.collectRange * BALANCE.xp.collectRange;

    for (const orb of xpOrbs) {
      if (orb.isCollected || distanceSq(player.position, orb.position) > collectRangeSq) {
        continue;
      }

      orb.collect();
      if (gameManager.addXp(orb.value, true)) {
        break;
      }
    }
  }

  private handleEnemySeparation(enemies: EnemyController[]): void {
    const alive = enemies.filter(enemy => !enemy.isDead);
    const offsets = this.separation.solve(alive.map(enemy => enemy.position), BALANCE.enemy.separationRadius);
    alive.forEach((enemy, i) => {
      const x = offsets[i * 2], y = offsets[i * 2 + 1];
      if (x || y) enemy.displace(x, y);
    });
  }
}
