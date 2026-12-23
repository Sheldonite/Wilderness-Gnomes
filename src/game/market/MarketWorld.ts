import Phaser from 'phaser';
import { reducedMotion } from '../config/presentation';
import { destinations, LATHE, type PlaceId } from '../config/square';
import { SquareNavigation, type MarketPoint } from '../core/SquareNavigation';

type PersonPalette = {
  coat: string; light: string; shade: string; skin: string; skinShade: string;
  hair: string; hat: 'cap' | 'bonnet' | 'pointed' | 'straw' | 'none';
  role?: PlaceId; beard?: boolean; basket?: boolean;
};
type Person = {
  sprite: Phaser.GameObjects.Sprite; shadow: Phaser.GameObjects.Ellipse;
  path: MarketPoint[]; waypoint: number; pause: number; clock: number;
  speed: number; role?: PlaceId; facing: number; phase: number;
};

const INK = '#34362c';
const CREAM = '#f2dfad';
const PERSON_FRAME_WIDTH = 96;
const PERSON_FRAME_HEIGHT = 128;

/** Shopkeepers stand at their own windows. Feet determine draw order on the promenade. */
export class MarketWorld extends SquareNavigation {
  readonly vendors = destinations;
  private readonly objects: Phaser.GameObjects.GameObject[] = [];
  private readonly people: Person[] = [];
  private atmosphere!: Phaser.GameObjects.Graphics;
  private elapsed = 0;
  restored = false;

  constructor(private readonly scene: Phaser.Scene) { super(); }

  create(): void {
    const { x, y, size } = LATHE;
    this.objects.push(
      this.scene.add.ellipse(x + 5, y - 5, size * 1.12, 42, 0x421b0a, .28).setDepth(1),
      this.scene.add.image(x, y, 'vince-lathe').setOrigin(.5, 1).setDisplaySize(size, size).setDepth(y)
    );
    for (const vendor of this.vendors) {
      if (vendor.id !== 'clock' && vendor.id !== 'vince') this.addVendor(vendor.id, vendor.x, vendor.y);
    }
    this.addVisitors();
    this.atmosphere = this.scene.add.graphics().setDepth(1300);
    this.objects.push(this.atmosphere);
  }

  update(deltaMs: number): void {
    const dt = Math.min(80, Math.max(0, deltaMs));
    this.elapsed += dt;
    const calm = reducedMotion();
    for (const person of this.people) {
      person.clock += dt;
      let walking = false;
      if (person.path.length && person.pause <= 0) {
        const target = person.path[person.waypoint];
        const dx = target.x - person.sprite.x;
        const dy = target.y - person.sprite.y;
        const distance = Math.hypot(dx, dy);
        const step = person.speed * dt / 1000;
        if (distance <= step + 1) {
          person.waypoint = (person.waypoint + 1) % person.path.length;
          person.pause = 1800 + (person.waypoint % 3) * 1350 + person.phase * 700;
          person.facing = 0;
        } else {
          const next = this.move(person.sprite, {
            x: person.sprite.x + dx / distance * step,
            y: person.sprite.y + dy / distance * step
          }, 13);
          person.sprite.setPosition(next.x, next.y);
          walking = Math.hypot(next.x - person.shadow.x, next.y - person.shadow.y) > .01;
          person.facing = Math.abs(dx) > Math.abs(dy) * 1.35 ? 2 : dy < 0 ? 1 : 0;
          person.sprite.setFlipX(person.facing === 2 && dx < 0);
        }
      } else {
        person.pause = Math.max(0, person.pause - dt);
      }
      if (walking) {
        const frame = Math.floor(person.clock / 145) % 4;
        person.sprite.setFrame(person.facing * 4 + frame);
      } else {
        // Each vendor has a different working cycle, separated by natural pauses.
        const cycleLength = person.role === 'forge' ? 2400 : person.role === 'apothecary' ? 4200 : person.role === 'outfitter' ? 3400 : 5200;
        const cycle = (person.clock + person.phase * 1700) % cycleLength;
        const frame = calm ? 0 : cycle < cycleLength * .52 ? 0 : Math.floor((cycle - cycleLength * .52) / (cycleLength * .12)) % 4;
        person.sprite.setFrame(12 + frame).setFlipX(false);
      }
      person.sprite.setDepth(person.role ? person.sprite.y - 9 : person.sprite.y);
      person.shadow.setPosition(person.sprite.x, person.sprite.y - 2);
    }
    this.drawAtmosphere(calm);
  }

  destroy(): void {
    for (const object of this.objects) object.destroy();
    this.objects.length = 0;
    this.people.length = 0;
  }

  private addVendor(id: Exclude<PlaceId, 'clock' | 'vince'>, x: number, y: number): void {
    const palettes: Record<typeof id, PersonPalette> = {
      forge: { coat: '#8f6039', light: '#c5955b', shade: '#604332', skin: '#bc8259', skinShade: '#855b44', hair: '#5b4031', hat: 'none', beard: true },
      apothecary: { coat: '#62846d', light: '#abc094', shade: '#3d5c4d', skin: '#e2af88', skinShade: '#ab765e', hair: '#793e37', hat: 'bonnet' },
      outfitter: { coat: '#637c9c', light: '#a7c0d0', shade: '#3c4a6b', skin: '#986747', skinShade: '#644636', hair: '#dcceb1', hat: 'cap' },
      curios: { coat: '#835d91', light: '#c59fb1', shade: '#553d6a', skin: '#ddba96', skinShade: '#a67f66', hair: '#ddd8c5', hat: 'pointed', beard: true },
      tailor: { coat: '#286563', light: '#6db3a2', shade: '#204d53', skin: '#b87853', skinShade: '#854c3b', hair: '#422f2e', hat: 'bonnet' },
      kitchen: { coat: '#bb4e39', light: '#fcce9a', shade: '#873b33', skin: '#f4bc88', skinShade: '#af6752', hair: '#b86035', hat: 'bonnet', basket: true },
      club: { coat: '#38654b', light: '#baaf5d', shade: '#2d4239', skin: '#995c39', skinShade: '#71422e', hair: '#33272a', hat: 'cap' },
      hall: { coat: '#364d73', light: '#e3ae5a', shade: '#182f49', skin: '#e2a278', skinShade: '#925d3b', hair: '#ede9ce', hat: 'straw' }
    };
    this.addPerson(`vendor-${id}`, x, y, { ...palettes[id], role: id }, [], 0, x / 200);
  }

  private addVisitors(): void {
    const definitions: Array<[string, PersonPalette, MarketPoint[], number, number]> = [
      ['flower-woman', { coat: '#c18c65', light: '#edc493', shade: '#8e5e48', skin: '#cb936d', skinShade: '#956447', hair: '#47372c', hat: 'straw', basket: true }, [{ x: 500, y: 730 }, { x: 650, y: 733 }, { x: 700, y: 688 }, { x: 890, y: 733 }, { x: 911, y: 670 }, { x: 890, y: 733 }, { x: 700, y: 733 }, { x: 650, y: 733 }], 31, .3],
      ['blue-traveler', { coat: '#56868e', light: '#96bdba', shade: '#375a68', skin: '#e5b58a', skinShade: '#b28062', hair: '#714b30', hat: 'cap' }, [{ x: 1133, y: 575 }, { x: 800, y: 570 }, { x: 506, y: 646 }, { x: 800, y: 570 }], 37, 1.4],
      ['small-scout', { coat: '#9b7b49', light: '#d6bd77', shade: '#655534', skin: '#946747', skinShade: '#604535', hair: '#312c28', hat: 'none' }, [{ x: 712, y: 897 }, { x: 700, y: 804 }, { x: 650, y: 730 }, { x: 500, y: 730 }, { x: 650, y: 730 }, { x: 702, y: 807 }, { x: 712, y: 897 }], 40, 2.8],
      ['plum-elder', { coat: '#9b6b80', light: '#d7a6ad', shade: '#70485f', skin: '#e2b692', skinShade: '#ab7e65', hair: '#d8d4bf', hat: 'bonnet', basket: true }, [{ x: 1370, y: 800 }, { x: 1260, y: 840 }, { x: 969, y: 883 }, { x: 1260, y: 840 }, { x: 1240, y: 706 }], 26, 3.8],
      ['green-gnome', { coat: '#6b8150', light: '#b4c587', shade: '#485938', skin: '#c19377', skinShade: '#8d6954', hair: '#d8c294', hat: 'pointed', beard: true }, [{ x: 330, y: 781 }, { x: 650, y: 871 }, { x: 660, y: 812 }, { x: 670, y: 733 }, { x: 660, y: 814 }, { x: 650, y: 871 }], 28, 4.5],
      ['red-shopper', { coat: '#b16b5a', light: '#e9aa88', shade: '#7e4a46', skin: '#8e654a', skinShade: '#614733', hair: '#342b28', hat: 'straw', basket: true }, [{ x: 722, y: 599 }, { x: 801, y: 665 }, { x: 778, y: 754 }, { x: 699, y: 684 }, { x: 722, y: 599 }], 29, 5.5]
    ];
    for (const [key, palette, path, speed, phase] of definitions) {
      this.addPerson(key, path[0].x, path[0].y, palette, path, speed, phase);
    }
  }

  private addPerson(key: string, x: number, y: number, palette: PersonPalette, path: MarketPoint[], speed: number, phase: number): void {
    const textureKey = `market-person-${key}`;
    if (!this.scene.textures.exists(textureKey)) this.makePersonTexture(textureKey, palette);
    const shadow = this.scene.add.ellipse(x, y - 2, 34, 11, 0x2b3930, .26).setDepth(2);
    const sprite = this.scene.add.sprite(x, y, textureKey, 12).setOrigin(.5, 1).setScale(key === 'small-scout' ? .525 : .675).setDepth(y);
    this.objects.push(shadow, sprite);
    this.people.push({ sprite, shadow, path, waypoint: path.length > 1 ? 1 : 0, pause: phase * 470, clock: phase * 1180, speed, role: palette.role, facing: 0, phase });
  }

  private drawAtmosphere(calm: boolean): void {
    const a = this.atmosphere.clear();
    const t = calm ? 0 : this.elapsed / 1000;
    if (this.restored) {
      // The hands point to noon when the chime returns.
      a.fillStyle(0xffdf77, .16 + Math.cos(t * 2) * .05).fillCircle(838, 157, 40);
      a.fillStyle(0xfff2ce, 1).fillCircle(838, 157, 15);
      a.lineStyle(3, 0x422619).lineBetween(838, 157, 838, 140);
      a.fillStyle(0x422619).fillCircle(838, 157, 3);
    }
    if (calm) return;
    // Curls falling from Vince's spindle.
    for (let i = 0; i < 5; i++) {
      const p = (t * 1.3 + i / 5) % 1;
      a.lineStyle(2, 0xffdb83, 1 - p).beginPath()
        .arc(LATHE.x - 4 - p * (8 + i * 7), LATHE.y - 84 + p * p * 37, 3, p * 8, p * 8 + 4.8).strokePath();
    }
    for (let i = 0; i < 24; i++) {
      const x = 80 + (i * 193 + t * (3 + i % 3)) % 1480;
      const y = 382 + (i * 73 % 451) + Math.sin(t * .6 + i) * 9;
      a.fillStyle(0xfff4a6, .42 + Math.sin(t + i) * .28).fillCircle(x, y, 1.8);
    }
  }

  private canvas(key: string, width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void): void {
    if (this.scene.textures.exists(key)) return;
    const texture = this.scene.textures.createCanvas(key, width, height)!;
    const ctx = texture.context;
    ctx.imageSmoothingEnabled = false;
    draw(ctx);
    this.finishPixels(ctx, width, height);
    texture.refresh().setFilter(Phaser.Textures.FilterMode.NEAREST);
  }

  /** Fine pigment variation and warm upper-left light tie the hand-made props to the square. */
  private finishPixels(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    const pixels = ctx.getImageData(0, 0, width, height), data = pixels.data;
    const source = new Uint8ClampedArray(data);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const index = (y * width + x) * 4;
      if (!source[index + 3]) continue;
      const seed = ((x * 73856093) ^ (y * 19349663)) >>> 0;
      const grain = ((seed % 101) / 100 - .5) * .11;
      const frameX = x % PERSON_FRAME_WIDTH;
      const sideLight = (48 - frameX) / 650;
      const exposedLeft = x > 0 && source[index - 1] === 0;
      const exposedRight = x < width - 1 && source[index + 7] === 0;
      const exposedTop = y > 0 && source[index - width * 4 + 3] === 0;
      const bevel = exposedLeft || exposedTop ? .09 : exposedRight ? -.1 : 0;
      const light = 1 + grain + sideLight + bevel;
      data[index] = Math.min(255, source[index] * light + 2);
      data[index + 1] = Math.min(255, source[index + 1] * light + 1);
      data[index + 2] = Math.min(255, source[index + 2] * (light - .025));
    }
    ctx.putImageData(pixels, 0, 0);
  }

  private drawBottle(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, h: number): void {
    ctx.fillStyle = '#474b3b'; ctx.fillRect(x + 2, y, 4, 4); ctx.fillRect(x, y + 4, 8, h - 4);
    ctx.fillStyle = color; ctx.fillRect(x + 1, y + 5, 6, h - 6);
    ctx.fillStyle = '#e5e7bc'; ctx.fillRect(x + 2, y + 5, 1, h - 7); ctx.fillRect(x + 3, y + 2, 2, 3);
    ctx.fillStyle = '#b49764'; ctx.fillRect(x + 2, y, 4, 2);
    ctx.fillStyle = '#ebd5a3'; ctx.fillRect(x + 3, y + h - 5, 3, 2);
  }
  private drawGem(ctx: CanvasRenderingContext2D, x: number, y: number, color: string): void {
    ctx.fillStyle = '#65506a'; ctx.fillRect(x, y + 2, 7, 4); ctx.fillRect(x + 2, y, 3, 8);
    ctx.fillStyle = color; ctx.fillRect(x + 1, y + 2, 5, 3); ctx.fillRect(x + 2, y + 1, 3, 5);
    ctx.fillStyle = '#fff0d5'; ctx.fillRect(x + 2, y + 1, 2, 2);
  }

  /** Hand-pixelled four-frame strides in front/back/profile plus four work poses.
   * Legs, hands and carried objects are drawn per pose, rather than moving a static cutout.
   */
  private makePersonTexture(key: string, palette: PersonPalette): void {
    this.canvas(key, PERSON_FRAME_WIDTH * 4, PERSON_FRAME_HEIGHT * 4, ctx => {
      for (let row = 0; row < 4; row++) {
        for (let frame = 0; frame < 4; frame++) {
          ctx.save(); ctx.translate(frame * PERSON_FRAME_WIDTH, row * PERSON_FRAME_HEIGHT); ctx.scale(2, 2);
          this.drawPerson(ctx, palette, row, frame);
          ctx.restore();
        }
      }
    });
    const texture = this.scene.textures.get(key);
    for (let row = 0; row < 4; row++) for (let frame = 0; frame < 4; frame++) texture.add(row * 4 + frame, 0, frame * PERSON_FRAME_WIDTH, row * PERSON_FRAME_HEIGHT, PERSON_FRAME_WIDTH, PERSON_FRAME_HEIGHT);
  }

  private drawPerson(ctx: CanvasRenderingContext2D, p: PersonPalette, row: number, frame: number): void {
    const r = (x: number, y: number, w: number, h: number, color: string) => { ctx.fillStyle = color; ctx.fillRect(Math.round(x * 2) / 2, Math.round(y * 2) / 2, w, h); };
    const side = row === 2;
    const back = row === 1;
    const idle = row === 3;
    const stride = idle ? 0 : [0, 2, 0, -2][frame];
    const arm = idle ? frame === 1 ? -2 : frame === 2 ? -5 : frame === 3 ? -1 : 0 : stride;
    const rise = idle || frame % 2 === 0 ? 0 : -1;
    ctx.translate(0, rise);
    // Feet remain anchored inside the frame at 61 so world-space y is consistent.
    const lx = side ? 21 + stride : 17;
    const rx = side ? 23 - stride : 25;
    r(lx, 47, 6, 11 + Math.max(0, stride), '#343d36');
    r(rx, 47, 6, 11 + Math.max(0, -stride), '#414b3e');
    r(lx - 1, 56 + Math.max(0, stride), 8, 4, '#46382e');
    r(rx - 1, 56 + Math.max(0, -stride), 8, 4, '#514030');
    r(lx, 56 + Math.max(0, stride), 5, 1, '#a88a61');
    r(rx, 56 + Math.max(0, -stride), 5, 1, '#a88a61');
    r(lx + .5, 49, 1, 5, '#73745a'); r(rx + 1, 50, 1, 4, '#636c50');
    r(lx + 1, 57 + Math.max(0, stride), 3, .5, '#bda078');
    r(rx + 1, 57 + Math.max(0, -stride), 3, .5, '#c3a37a');
    // Outline, shaped shoulders, tunic folds, shirt cuff and waist belt.
    r(side ? 19 : 14, 29, side ? 13 : 21, 20, INK);
    r(side ? 18 : 16, 27, side ? 15 : 17, 23, INK);
    r(side ? 20 : 16, 29, side ? 11 : 17, 18, p.coat);
    r(side ? 19 : 15, 45, side ? 14 : 20, 5, p.shade);
    r(18, 30, side ? 3 : 5, 15, p.light);
    r(27, 34, side ? 3 : 5, 10, p.shade);
    // Small broken folds and stitched seams replace large uninterrupted rectangles.
    r(16, 31, 1.5, 4, p.light); r(17.5, 32, 1, 10, p.coat);
    r(19, 33, .5, 6, CREAM); r(19.5, 40, 1, 3, p.shade);
    r(21, 37, 1, 6, p.shade); r(25, 38, 1, 5, p.light);
    r(28.5, 32, 1.5, 2, p.coat); r(29, 37, .5, 6, p.light);
    r(17, 46, 1, 2.5, p.light); r(21, 46, .5, 2, p.coat);
    r(26, 47, 1, 2, p.coat); r(30, 45, 1, 3, p.coat);
    for (let i = 0; i < 7; i++) r(17 + i * 2, 48, .5, .5, p.light);
    r(16, 44, side ? 16 : 18, 3, '#675038'); r(24, 44, 3, 3, '#d7bc78');
    if (!back) { r(22, 29, 5, 4, CREAM); r(24, 33, 1, 10, '#d7c69b'); }
    if (p.role === 'forge' && !back) { r(19, 34, 12, 13, '#6c4e37'); r(20, 33, 1.5, 14, '#ac8250'); r(28, 38, 3, 2, '#3e3930'); r(22, 37, 3, .5, '#ba8d5c'); r(23, 42, 4, .5, '#966c46'); r(25, 45, 5, .5, '#523f31'); }
    if (p.role === 'outfitter' && !back) { r(18, 38, 15, 10, '#ddcdb1'); r(21, 43, 8, 4, '#bca784'); r(19, 39, 1, 7, '#f0dfbf'); r(30, 40, 2, 7, '#ada082'); r(22, 43, 6, .5, '#f0dfbf'); }
    // The far arm first; the near hand moves independently during walking / work.
    r(side ? 18 : 12, 32 - stride, 5, 11, p.shade);
    r(side ? 18 : 12, 41 - stride, 5, 4, p.skinShade);
    r(side ? 28 : 32, 32 + arm, 5, 11, INK);
    r(side ? 28 : 32, 32 + arm, 4, 8, p.coat);
    r(side ? 28.5 : 32.5, 33 + arm, 1, 5, p.light);
    r(side ? 29 : 33, 37 + arm, 2.5, .5, p.shade);
    r(side ? 28 : 32, 39 + arm, 4, 3, p.light);
    r(side ? 28 : 32, 42 + arm, 4, 4, p.skin);
    r(side ? 28 : 32, 45 + arm, 3, 1, p.skinShade);
    // Rounded pixel head with ears, hairline, shaded cheek and separate eyes.
    const hx = side ? 20 : 16;
    r(hx + 2, 13, side ? 11 : 13, 3, INK); r(hx, 16, side ? 15 : 17, 11, INK); r(hx + 3, 26, 11, 3, INK);
    r(hx + 2, 16, side ? 12 : 13, 10, back ? p.hair : p.skin);
    r(hx + 3, 14, side ? 10 : 11, 4, p.hair);
    r(hx + 1, 17, 3, 7, p.hair); r(hx + 13, 16, 3, 6, p.hair);
    if (!back) {
      r(hx + 3, 19, 9, 5, p.skin); r(hx + 5, 17, 6, 2, '#efd0a3');
      r(hx + 11, 22, side ? 6 : 3, 3, p.skinShade);
      if (side) { r(hx + 12, 20, 2, 2, '#39372d'); r(hx + 14, 22, 3, 2, p.skin); }
      else { r(hx + 4, 20, 2, 2, '#39372d'); r(hx + 10, 20, 2, 2, '#39372d'); r(hx + 7, 22, 2, 2, p.skinShade); }
      r(hx + 6, 26, 6, 2, p.skinShade);
      // Half-pixel portrait details: soft brow, nose bridge, cheek and a little smile.
      r(hx + 4, 18.5, 2.5, .5, p.skinShade); r(hx + 9.5, 18.5, 2.5, .5, p.skinShade);
      r(hx + 5, 21.5, 1, .5, '#e9c499'); r(hx + 10, 21.5, 1, .5, '#e9c499');
      r(hx + 6.5, 20, .5, 2.5, '#f1c9a0'); r(hx + 7.5, 23, 1, .5, '#b78368');
      r(hx + 3, 23, 1.5, 1, '#c78b72'); r(hx + 11, 23.5, 1.5, .5, '#bf886f');
      r(hx + 6, 25, 3.5, .5, '#765447'); r(hx + 7, 25.5, 2, .5, '#efbc98');
      if (p.beard) { r(hx + 2, 24, 12, 4, p.hair); r(hx + 4, 28, 9, 4, p.hair); r(hx + 7, 31, 4, 3, p.hair); r(hx + 4, 25, 2, 4, '#b8ab86'); r(hx + 7, 24, 4, 1, p.skinShade); }
    } else { r(hx + 4, 16, 2, 8, p.hair); r(hx + 10, 18, 2, 9, '#6c5c48'); }
    r(hx + 3.5, 15.5, .5, 4, '#a89068'); r(hx + 5, 15, 1, 2, '#b09c76');
    r(hx + 12, 16.5, .5, 3, '#8a795f'); r(hx + 1.5, 20, .5, 3, '#b09c76');
    if (p.hat === 'pointed') {
      r(14, 15, 21, 4, INK); r(17, 10, 16, 6, p.shade); r(20, 5, 12, 6, p.coat); r(24, 1, 7, 5, p.coat); r(28, 0, 5, 3, p.coat);
      r(20, 10, 3, 5, p.light); r(15, 15, 19, 2, p.light); r(27, 13, 3, 3, '#dec888');
      r(23, 7, .5, 5, p.light); r(25, 4, 1, 3, p.light); r(20, 13, 7, .5, p.coat); r(28, 13.5, 1, 1, '#fff0b7');
    } else if (p.hat === 'straw') {
      r(11, 15, 27, 4, '#7d6c46'); r(12, 14, 25, 3, '#dbc386'); r(17, 8, 16, 7, '#c5a46b'); r(19, 8, 12, 2, '#e8d09a'); r(17, 13, 16, 2, p.shade); r(31, 12, 3, 3, '#cd9a89');
      for (let i = 0; i < 7; i++) r(19 + i * 1.5, 10 + i % 2, .5, 2, '#eed8a1');
      for (let i = 0; i < 9; i++) r(13 + i * 2.5, 15, 1, .5, '#f0dba8');
    } else if (p.hat === 'bonnet') {
      r(14, 11, 19, 7, p.light); r(13, 16, 4, 10, p.light); r(30, 16, 4, 9, p.light); r(17, 10, 13, 2, CREAM); r(16, 27, 3, 5, p.light); r(31, 27, 3, 4, p.light);
      for (let i = 0; i < 7; i++) r(16 + i * 2.2, 13 + i % 2, 1, 3, CREAM);
      r(14, 19, 1, 4, CREAM); r(31, 18, 1, 5, p.coat);
    } else if (p.hat === 'cap') {
      r(15, 11, 19, 5, p.shade); r(18, 9, 13, 4, p.coat); r(16, 15, side ? 23 : 18, 2, p.light); r(18, 10, 6, 1, p.light);
      r(19, 10.5, 9, .5, p.light); r(26, 12, 4, .5, p.light); r(17, 15.5, 12, .5, CREAM);
    }
    if (p.basket) {
      r(32, 45 + arm, 12, 10, '#71573b'); r(33, 46 + arm, 10, 7, '#bd945a'); r(34, 47 + arm, 8, 1, '#e0bb76'); r(34, 51 + arm, 8, 1, '#83633e'); r(32, 42 + arm, 2, 5, '#ad8c55'); r(42, 42 + arm, 2, 5, '#ad8c55');
      r(35, 43 + arm, 3, 3, '#bb7352'); r(39, 43 + arm, 3, 3, '#c4b46d'); r(37, 39 + arm, 2, 5, '#769258');
    }
    if (idle && p.role === 'forge') {
      r(34, 32 + arm, 2, 13, '#ba9161'); r(30, 30 + arm, 11, 5, '#444c46'); r(31, 30 + arm, 9, 2, '#b4b9a3');
    } else if (idle && p.role === 'apothecary') {
      this.drawBottle(ctx, 33, 36 + arm, '#a6cc98', 10); r(13, 41, 5, 2, '#cbbf96');
    } else if (idle && p.role === 'outfitter') {
      r(13, 43, 22, 4, '#c7abc2'); r(17, 41, 12, 4, '#e0c4d6'); r(34, 37 + arm, 1, 9, '#e3d9b2');
    } else if (idle && p.role === 'curios') {
      this.drawGem(ctx, 32, 37 + arm, '#d8bae8'); r(13, 42, 5, 5, '#c9b08a');
    }
  }
}
