import type Phaser from 'phaser';
import { ABILITIES } from '../config/abilities';
import { LOOK } from '../config/presentation';
import type { AbilityEvent, AbilitySimulation, Acorn, AcornEvent, Roller } from '../core/AbilitySimulation';
import { clamp } from '../utils/math';

const TAU = Math.PI * 2;
const BARK = 0x533820;
const HONEY = 0xffdb86;
const LEAF = 0xa8bf63;
const LIGHT = LOOK.color.cream;
const MAX_BURSTS = Math.max(...ABILITIES.acorn.oak.map(tier => tier.shardCount)) + 3;

const LOOKS = {
  shower: { edge: HONEY, leaf: LEAF, size: 40, height: 148, duration: 720, debris: 12 },
  oak: { edge: 0xffcf75, leaf: 0xb6ca6b, size: 104, height: 184, duration: 870, debris: 18 },
  worldtree: { edge: 0xe5f49f, leaf: 0x9ad38d, size: 134, height: 220, duration: 1000, debris: 22 },
  shard: { edge: HONEY, leaf: LEAF, size: 27, height: 52, duration: 430, debris: 4 }
} as const;

type Graphics = Phaser.GameObjects.Graphics;
type AcornLook = typeof LOOKS[keyof typeof LOOKS];
type Burst = AcornEvent & { bornAt: number; look: AcornLook };

function arc(g: Graphics, x: number, y: number, radius: number, start: number, end: number): void {
  g.beginPath();
  g.arc(x, y, radius, start, end);
  g.strokePath();
}

/** Oak-leaf silhouette in local coordinates, pointing along the positive X axis. */
const LEAF_POINTS = [[-1, 0], [-.6, -.32], [-.64, -.58], [-.22, -.45], [.02, -.74], [.34, -.46], [.66, -.5], [1, 0],
  [.66, .5], [.34, .46], [.02, .74], [-.22, .45], [-.64, .58], [-.6, .32]];

function leaf(g: Graphics, x: number, y: number, size: number, angle: number, color: number, alpha: number): void {
  const dx = Math.cos(angle) * size, dy = Math.sin(angle) * size;
  g.fillStyle(color, alpha).beginPath();
  g.moveTo(x - dx, y - dy);
  for (let i = 1; i < LEAF_POINTS.length; i++) {
    const [u, v] = LEAF_POINTS[i];
    g.lineTo(x + u * dx - v * dy, y + u * dy + v * dx);
  }
  g.closePath();
  g.fillPath();
  g.lineStyle(1, BARK, alpha * .4).lineBetween(x - dx, y - dy, x + dx * .75, y + dy * .75);
}

export class AcornEffects {
  private readonly images: Phaser.GameObjects.Image[] = [];
  private readonly bursts: Burst[] = [];
  private imageIndex = 0;

  constructor(private readonly scene: Phaser.Scene) {}

  update(now: number, events: readonly AbilityEvent[]): void {
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const burst = this.bursts[i];
      if (now - burst.bornAt >= burst.look.duration) this.bursts.splice(i, 1);
    }
    for (const event of events) {
      if (event.kind === 'magnet') continue;
      if (this.bursts.length === MAX_BURSTS) this.bursts.shift();
      this.bursts.push({ ...event, bornAt: now, look: LOOKS[event.oak ?? (event.shard ? 'shard' : 'shower')] });
    }
  }

  draw(g: Graphics, f: Graphics, sim: AbilitySimulation, calm: boolean): void {
    this.imageIndex = 0;
    for (const burst of this.bursts) this.drawImpact(g, f, burst, sim.elapsedMs, calm);
    for (const roller of sim.rollers) this.drawRoll(g, f, roller, sim.elapsedMs, calm);
    for (const acorn of sim.acorns) this.drawFall(g, f, acorn, sim.elapsedMs, calm);
    for (let i = this.imageIndex; i < this.images.length; i++) this.images[i].setVisible(false);
  }

  private sprite(x: number, y: number, size: number, angle: number, alpha = 1): void {
    if (this.imageIndex === this.images.length) {
      this.images.push(this.scene.add.image(0, 0, LOOK.texture.acorn).setDepth(LOOK.depth.player + 1));
    }
    this.images[this.imageIndex++].setVisible(true).setPosition(x, y).setDisplaySize(size, size).setRotation(angle).setAlpha(alpha);
  }

  private drawFall(g: Graphics, f: Graphics, acorn: Acorn, now: number, calm: boolean): void {
    const { x, y, radius, shardOrigin } = acorn;
    const look = LOOKS[acorn.oak ?? (shardOrigin ? 'shard' : 'shower')];
    const t = clamp(1 - (acorn.landsAt - now) / ABILITIES.acorn.warningMs, 0, 1);

    if (!shardOrigin) g.fillStyle(look.edge, .09).fillCircle(x, y, radius);
    g.lineStyle(shardOrigin ? 1 : 2, BARK, shardOrigin ? .2 : .48).strokeCircle(x, y, radius + 1.5);
    g.lineStyle(shardOrigin ? 1 : 2, look.edge, shardOrigin ? .25 : .68).strokeCircle(x, y, radius);
    if (!shardOrigin) {
      // An advancing set of arcs keeps the footprint fixed while the acorn accelerates.
      for (let i = 0; i < 4; i++) {
        const angle = i * TAU / 4 + Math.PI / 4;
        const sweep = calm ? .31 : .11 + t * .46;
        g.lineStyle(acorn.oak ? 4 : 3, look.edge, calm ? .74 : .52 + t * .42);
        arc(g, x, y, radius, angle - sweep, angle + sweep);
        const distance = radius - (acorn.oak ? 14 : 9);
        leaf(g, x + Math.cos(angle) * distance, y + Math.sin(angle) * distance, acorn.oak ? 7 : 5,
          angle, look.leaf, .86);
      }
    }

    const markSize = look.size * (calm ? .44 : .24 + t * .26);
    g.fillStyle(BARK, calm ? .36 : .2 + t * .31).fillEllipse(x, y, markSize, markSize * .42);
    g.lineStyle(1.25, look.edge, .85).strokeEllipse(x, y, markSize, markSize * .42);

    const travel = t * (2 - t);
    const height = shardOrigin ? Math.sin(t * Math.PI) * look.height : (1 - t * t * t) * look.height;
    const airX = calm ? x : shardOrigin ? shardOrigin.x + (x - shardOrigin.x) * travel : x - 25 * (1 - t * t);
    const airY = calm ? y : shardOrigin ? shardOrigin.y + (y - shardOrigin.y) * travel - height : y - height;
    const spriteY = airY - look.size * .32;

    if (!calm && !shardOrigin) {
      const tail = look.size * (.55 + t * .64);
      const alpha = .16 + t * .31;
      const neck = spriteY - look.size * .32;
      const width = look.size * .14;
      f.fillStyle(look.edge, alpha * .55).fillTriangle(airX - width, neck, airX + width, neck, airX - 18, neck - tail);
      f.lineStyle(2, LIGHT, alpha).lineBetween(airX + 3, neck, airX - 8, neck - tail * .76);
      for (let i = 0; i < (acorn.oak ? 6 : 3); i++) {
        const offset = Math.sin(i * 3 + t * 6) * (look.size * .25 + 6);
        leaf(f, airX + offset, neck - i * tail * .13, acorn.oak ? 5 : 3, t * 4 + i, i % 2 ? look.leaf : look.edge, alpha * 2);
      }
    }

    const rotation = calm ? 0 : shardOrigin ? (x < shardOrigin.x ? -1 : 1) * (t * TAU + .4) : -.43 + t * .37;
    this.sprite(airX, spriteY, look.size, rotation, calm ? 1 : Math.min(1, .35 + t * 5));
  }

  private drawRoll(g: Graphics, f: Graphics, roller: Roller, now: number, calm: boolean): void {
    const { x, y, dx, dy, radius, oak } = roller;
    const look = LOOKS[oak];
    const age = now - roller.bornAt;
    g.fillStyle(look.edge, .07).fillCircle(x, y, radius);
    g.lineStyle(1.5, look.edge, .45).strokeCircle(x, y, radius);
    g.fillStyle(BARK, .33).fillEllipse(x, y, look.size * .66, look.size * .22);

    if (!calm) {
      // Sample the wake along the roll direction, growing it only after the landing.
      const speed = ABILITIES.acorn.oak[oak === 'worldtree' ? 1 : 0].rollSpeed;
      const wake = Math.min(age * speed / 1000, look.size * 1.35);
      const angle = Math.atan2(dy, dx);
      for (let i = 5; i >= 1; i--) {
        const step = i / 5;
        const side = Math.sin(i * 9 + age / 130) * radius * .36;
        const cx = x - dx * wake * step - dy * side, cy = y - dy * wake * step + dx * side;
        const alpha = (1 - step * .82) * Math.min(1, wake / 45);
        g.fillStyle(look.edge, alpha * .22).fillEllipse(cx, cy, radius * (.25 + step), radius * .27);
        leaf(f, cx, cy - 7 - step * 17, 7 - step * 3, angle + side * .08, i % 2 ? look.leaf : look.edge, alpha * .84);
      }
    }

    const spin = calm ? 0 : age / 135 * (dx < 0 ? -1 : 1);
    this.sprite(x, y - look.size * .31, look.size, spin);
  }

  private drawImpact(g: Graphics, f: Graphics, burst: Burst, now: number, calm: boolean): void {
    const { position: { x, y }, radius, look, shard, kind } = burst;
    const age = now - burst.bornAt;
    const t = age / look.duration;
    const fade = 1 - t;
    const spread = calm ? 1 : 1 - fade * fade * fade;
    const seed = x * .037 + y * .023;

    if (!shard) {
      const wave = radius * (kind === 'shatter' ? 1.25 : 1) * (.2 + .8 * spread);
      g.lineStyle(5, BARK, fade * .35).strokeCircle(x, y, wave);
      g.lineStyle(kind === 'shatter' ? 4 : 3, look.edge, fade * .88).strokeCircle(x, y, wave);
      g.lineStyle(1, LIGHT, fade * .5).strokeCircle(x, y, wave * .8);
      g.fillStyle(look.edge, fade * fade * .13).fillCircle(x, y, wave);

      const roots = burst.oak ? 8 : 5;
      for (let i = 0; i < roots; i++) {
        const angle = seed + i * TAU / roots;
        const reach = radius * (.4 + .18 * (i % 3)) * (calm ? .8 : .48 + spread * .52);
        const dx = Math.cos(angle), dy = Math.sin(angle);
        const cx = x + dx * reach * .52, cy = y + dy * reach * .52;
        g.lineStyle(2, BARK, fade * .7).lineBetween(x + dx * 5, y + dy * 5, cx, cy)
          .lineBetween(cx, cy, x + dx * reach - dy * 7, y + dy * reach + dx * 7);
        g.lineStyle(1.25, look.edge, fade * .74)
          .lineBetween(cx, cy, cx + dx * reach * .3 + dy * 8, cy + dy * reach * .3 - dx * 8);
      }
    }

    const dust = (shard ? 19 : radius * .44) * (.4 + spread * .6);
    const opacity = fade * fade * (calm ? .16 : .3);
    g.fillStyle(BARK, opacity).fillEllipse(x, y, dust * 2, dust * .76);
    g.fillStyle(look.edge, opacity).fillEllipse(x - dust * .18, y - dust * .1, dust * 1.65, dust * .56);

    if (!calm && !shard) {
      for (let i = -1; i <= 1; i++) {
        const puffX = x + i * dust * (.5 + spread * .72);
        const puffY = y - dust * (.13 + t * (.7 - Math.abs(i) * .25));
        const width = dust * (i === 0 ? .89 : .66);
        f.fillStyle(look.edge, opacity * .7).fillEllipse(puffX, puffY, width, width * .53);
      }
    }

    if (!shard && !burst.oak && age < 140) {
      const contact = age / 140;
      const hop = calm ? 0 : Math.sin(contact * Math.PI) * 5;
      this.sprite(x, y - look.size * .32 - hop, look.size, calm ? 0 : -.06 + contact * .3, 1 - contact * contact);
    }

    const count = calm ? (shard ? 0 : 5) : look.debris;
    const reach = shard ? 25 : radius * (kind === 'shatter' ? 1.65 : .98);
    for (let i = 0; i < count; i++) {
      const angle = seed + i * TAU / count;
      const dirX = Math.cos(angle), dirY = Math.sin(angle);
      const distance = reach * (.46 + (i * 7 % 11) * .064) * (.18 + spread * .82);
      const lift = calm ? 0 : 4 * t * fade * (shard ? 17 : 28 + (i % 4) * 10);
      const px = x + dirX * distance, py = y + dirY * distance - lift;
      const size = (shard ? 4 : 6 + i % 3 * 1.5) * (.5 + fade * .5);
      if (kind === 'shatter' && i % 2 === 0 && !calm) {
        f.fillStyle(BARK, fade * .94).fillTriangle(px + dirX * size, py + dirY * size,
          px - dirX * size * .6 - dirY * size * .6, py - dirY * size * .6 + dirX * size * .6,
          px - dirX * size * .6 + dirY * size * .5, py - dirY * size * .6 - dirX * size * .5);
        f.lineStyle(1.5, look.edge, fade * .83).lineBetween(px, py, px + dirX * size, py + dirY * size);
      } else if (i % 3 === 0 && !calm) {
        f.lineStyle(1.6, LIGHT, fade * fade * .84).lineBetween(px - dirX * size, py - dirY * size, px, py);
        f.fillStyle(look.edge, fade * .85).fillCircle(px, py, size * .24);
      } else {
        leaf(f, px, py, size, angle + (calm ? 0 : t * (i % 2 ? 3 : -4)), i % 2 ? look.leaf : look.edge, fade * .93);
      }
    }
  }

  destroy(): void {
    for (const image of this.images) image.destroy();
    this.images.length = 0;
    this.bursts.length = 0;
  }
}
