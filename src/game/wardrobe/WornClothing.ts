import Phaser from 'phaser';
import { GARMENT_INTERVAL, wornGarment, type GarmentId } from '../config/newnan';
import type { PlayerCharacterDefinition, PlayerCharacterId } from '../config/playerCharacters';
import type { NewnanProgress } from '../core/MarketProfile';
import type { GarmentFit } from './fit';
import { haileyFit } from './haileyFit';
import { ronFit } from './ronFit';
import { sheldonFit } from './sheldonFit';
import { wizardFit } from './wizardFit';
import { paintClothing } from './stitches';

const standing = 'hailey-standing';

function fitFor(id: PlayerCharacterId, index: number, idle = false): GarmentFit {
  switch (id) {
    case 'hailey': return haileyFit(index, idle);
    case 'sheldon': return sheldonFit(index);
    case 'ron': return ronFit(index);
    case 'wizard': return wizardFit(index);
  }
}

function surface(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function drawPose(ctx: CanvasRenderingContext2D, layer: CanvasRenderingContext2D, character: PlayerCharacterId,
  frame: Phaser.Textures.Frame, id: GarmentId, level: number, x: number, y: number) {
  const { cutX, cutY, cutWidth: width, cutHeight: height } = frame;
  ctx.drawImage(frame.source.image as CanvasImageSource, cutX, cutY, width, height, x, y, width, height);
  layer.clearRect(0, 0, width, height);
  const index = Number(frame.name);
  paintClothing(layer, fitFor(character, index, frame.texture.key === standing), id, level, index);
  ctx.drawImage(layer.canvas, x, y);
}

// The lightweight title portraits are frame zero, so starting the game does
// not require loading all four animation sheets just to preview an outfit.
export function dressPortrait(image: HTMLImageElement, character: PlayerCharacterId, id: GarmentId, level: number) {
  const dress = () => {
    if (!image.naturalWidth) return;
    const canvas = surface(image.naturalWidth, image.naturalHeight);
    const ctx = canvas.getContext('2d')!;
    paintClothing(ctx, fitFor(character, 0), id, level, 0);
    ctx.globalCompositeOperation = 'destination-over';
    ctx.drawImage(image, 0, 0);
    image.src = canvas.toDataURL();
  };
  if (image.complete) dress();
  else image.addEventListener('load', dress, { once: true });
}

/** A fitting on the actual character, using the same frames as the adventure. */
export function fittingPortrait(scene: Phaser.Scene, character: PlayerCharacterDefinition,
  id: GarmentId, level: number, view: 'front' | 'side' | 'back' = 'front'): string {
  const animation = view === 'front' ? character.idleAnimation : character.animationForDirection(
    view === 'back' ? { x: 0, y: -1 } : { x: 1, y: 0 });
  const frame = scene.anims.get(animation.key).frames[0].frame;
  const canvas = surface(frame.cutWidth, frame.cutHeight);
  const ctx = canvas.getContext('2d')!;
  if (animation.flipX) { ctx.translate(canvas.width, 0); ctx.scale(-1, 1); }
  const layer = surface(canvas.width, canvas.height).getContext('2d')!;
  drawPose(ctx, layer, character.id, frame, id, level, 0, 0);
  return canvas.toDataURL();
}

/**
 * One derived sheet for the active outfit. The animator still selects poses on
 * the untouched source sheets. Substituting the matching dressed frame keeps
 * flipping, lean, dash, hit blink, depth sorting and the fall pose in sync.
 */
export class WornClothing {
  private equipped?: string;
  private sheet?: Phaser.Textures.Texture;
  private readonly frames = new Map<Phaser.Textures.Frame, Phaser.Textures.Frame>();

  constructor(private scene: Phaser.Scene, private sprite: Phaser.GameObjects.Sprite, private character: PlayerCharacterDefinition) {
    scene.events.on(Phaser.Scenes.Events.POST_UPDATE, this.sync, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      scene.events.off(Phaser.Scenes.Events.POST_UPDATE, this.sync, this);
      this.release();
    });
  }

  private sync() {
    if (!this.sheet || !this.sprite.visible) return;
    const frame = this.frames.get(this.sprite.frame);
    if (frame) this.sprite.setFrame(frame, false, false);
  }

  private release() {
    if (!this.sheet) return;
    this.scene.textures.remove(this.sheet);
    this.frames.clear();
    this.sheet = undefined;
  }

  wear(progress: NewnanProgress) {
    const item = wornGarment(progress);
    const key = item && `ida-${this.character.id}-${item.id}-${Math.floor(item.level / GARMENT_INTERVAL)}`;
    if (this.equipped === key) return;
    const original = this.sprite.anims.currentFrame?.frame;
    if (original) this.sprite.setFrame(original, false, false);
    this.release();
    this.equipped = key;
    if (!key || !item) return;

    const keys = [this.character.textureKey];
    if (this.character.id === 'hailey') keys.push(standing);
    const poses = keys.flatMap(source => {
      const texture = this.scene.textures.get(source);
      return texture.getFrameNames().map(name => texture.get(name));
    });
    const { cutWidth: width, cutHeight: height } = poses[0];
    const columns = Math.ceil(Math.sqrt(poses.length * height / width));
    const canvas = surface(columns * width, Math.ceil(poses.length / columns) * height);
    const ctx = canvas.getContext('2d')!;
    const layer = surface(width, height).getContext('2d')!;
    const positions = poses.map((pose, i) => {
      const x = i % columns * width, y = Math.floor(i / columns) * height;
      drawPose(ctx, layer, this.character.id, pose, item.id, item.level, x, y);
      return { x, y };
    });
    const sheet = this.scene.textures.addCanvas(key, canvas)!;
    sheet.setFilter(this.character.id === 'hailey' ? Phaser.Textures.FilterMode.NEAREST : Phaser.Textures.FilterMode.LINEAR);
    this.sheet = sheet;
    poses.forEach((pose, i) => {
      const { x, y } = positions[i];
      this.frames.set(pose, sheet.add(i, 0, x, y, width, height)!);
    });
    this.sync();
  }
}
