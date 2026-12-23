import Phaser from 'phaser';
import { preloadSheldon, createSheldonAnimations, SHELDON_REFERENCE_TEXTURE } from '../../config/sheldonSprite';
import ronSpriteSheetUrl from '../../../assets/sprites/ron/ron-atlas.png';
import tobiasSheetUrl from '../../../assets/sprites/tobias-tuna-sheet.png';
import marketSquareUrl from '../../../assets/storybook/court-square.png';
import woodturnerUrl from '../../../assets/storybook/vince-lathe.png';
import { RON_FRAME_WIDTH, RON_FRAME_HEIGHT, RON_REFERENCE_TEXTURE, RON_SPRITE_KEY, createRonAnimations } from '../../config/ronSprite';
import { TOBIAS_FRAME_SIZE, TOBIAS_SPRITE_KEY, createTobiasAnimations } from '../../config/tobiasSprite';
import { OVEN_TEXTURE, ovenSourceUrl, createOvenFrames } from '../../config/ovenSprite';
import { STAG_FRAME_SIZE, STAG_TEXTURE, createStagAnimations, stagSheetUrl } from '../../config/stagSprite';
import { SILTBEAK_FRAME_SIZE, SILTBEAK_TEXTURE, createSiltbeakAnimations, siltbeakSheetUrl } from '../../config/siltbeakSprite';
import { ART, LOOK } from '../../config/presentation';
import { createStorybookTextures } from '../storybookTextures';
import { MIDNIGHT_SOURCE_URL, MIDNIGHT_SOURCE_KEY, createMidnightAnimations } from '../../config/midnightSprite';
import { FRANKIE_SPRITE_KEY, FRANKIE_SPRITE_URL, FRANKIE_PORTRAIT_KEY, FRANKIE_PORTRAIT_URL, FRANKIE_FEATHER_URL, FRANKIE_FRAME_SIZE, KING_FRANKIE_SPRITE_KEY, KING_FRANKIE_SPRITE_URL, createFrankieAnimations } from '../../config/frankieSprite';
import playerSpriteSheetUrl from '../../../assets/sprites/code-wizard-main-spritesheet.png';
import haileySpriteSheetUrl from '../../../assets/sprites/Hailey-Walk.png';
import haileyIdleUrl from '../../../assets/sprites/Hailey-Idle-Matched.png';
import squirrelEnemySpriteSheetUrl from '../../../assets/sprites/squirrel-enemy-spritesheet.png';
import doeSpriteSheetUrl from '../../../assets/sprites/deer-doe-spritesheet.png';
import fawnSpriteSheetUrl from '../../../assets/sprites/deer-fawn-spritesheet.png';
import buckSpriteSheetUrl from '../../../assets/sprites/deer-buck-spritesheet.png';
import armadilloWalkUrl from '../../../assets/sprites/armadillo-walk.png';
import armadilloRollUrl from '../../../assets/sprites/armadillo-roll.png';
import familiarCatSpriteSheetUrl from '../../../assets/sprites/familiar-cat-spritesheet.png';
import familiarCatPounceSpriteSheetUrl from '../../../assets/sprites/familiar-cat-pounce-spritesheet.png';
import {
  MYSTERY_ANIMATION_PREFIX,
  alignMysteryFrames,
  MYSTERY_FRAMES_PER_ROW,
  MYSTERY_FRAME_SIZE,
  MYSTERY_MOVEMENT_ANIMATION_ROWS,
  MYSTERY_POUNCE_ANIMATION_ROWS,
  MYSTERY_POUNCE_SPRITE_KEY,
  MYSTERY_SPRITE_KEY
} from '../../config/companionSprite';
import {
  HAILEY_ANIMATION_PREFIX,
  HAILEY_FRAME_HEIGHT,
  HAILEY_FRAME_WIDTH,
  HAILEY_SPRITE_KEY
} from '../../config/playerCharacters';
import {
  ENEMY_ANIMATION_PREFIX,
  ENEMY_ANIMATION_ROWS,
  ENEMY_FRAMES_PER_ROW,
  ENEMY_FRAME_SIZE,
  ENEMY_SPRITE_KEY,
  GREY_ENEMY_ANIMATION_PREFIX,
  GREY_ENEMY_SPRITE_KEY,
  DOE_ANIMATION_PREFIX,
  DOE_SPRITE_KEY,
  FAWN_ANIMATION_PREFIX,
  FAWN_SPRITE_KEY,
  BUCK_ANIMATION_PREFIX,
  BUCK_SPRITE_KEY,
  ARMADILLO_SPRITE_KEY,
  ARMADILLO_ROLL_KEY,
  ARMADILLO_ANIMATION_PREFIX,
  ARMADILLO_ROLL_ANIMATION
} from '../../config/enemySprite';
import {
  applyPlayerSpriteAdjustments,
  PLAYER_ANIMATION_PREFIX,
  PLAYER_ANIMATION_ROWS,
  PLAYER_FRAMES_PER_ROW,
  PLAYER_FRAME_SIZE,
  PLAYER_SPRITE_KEY
} from '../../config/playerSprite';

interface LoadingRequest {
  target: 'GameScene' | 'MarketScene' | 'StartScene';
  sceneData: { characterId?: string; weaponId?: string } & Record<string, unknown>;
}

const MARKET_TEXTURE = 'newnan-market-square';

export class BootScene extends Phaser.Scene {
  private request!: LoadingRequest;
  private charactersReady = false;
  private woodlandReady = false;
  private failed = false;
  private progress?: HTMLElement;

  constructor() {
    super('BootScene');
  }

  init(request: LoadingRequest): void {
    this.request = request;
    this.failed = false;
    this.progress = undefined;
  }

  preload(): void {
    const { target } = this.request;
    if (!this.charactersReady) this.preloadCharacters();
    if (target !== 'MarketScene' && !this.woodlandReady) this.preloadWoodland();
    if (target === 'MarketScene') {
      if (!this.textures.exists(MARKET_TEXTURE)) this.load.image(MARKET_TEXTURE, marketSquareUrl);
      if (!this.textures.exists('vince-lathe')) this.load.image('vince-lathe', woodturnerUrl);
    }
    if (import.meta.env.DEV && target === 'StartScene') {
      this.load.image(RON_REFERENCE_TEXTURE, '/src/assets/sprites/ron/reference.png');
      this.load.image(SHELDON_REFERENCE_TEXTURE, '/src/assets/sprites/sheldon/approved.png');
    }
    if (!this.load.list.size) return;
    const root = document.getElementById('ui-root')!;
    root.innerHTML = `<div class="loading-screen"><span class="loading-leaf">❧</span><h1>Wilderness Gnomes</h1><p role="status">${target === 'MarketScene' ? 'Getting Market Day ready…' : 'Waking the woodland…'}</p><div class="loading-track" role="progressbar" aria-label="Loading artwork" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span></span></div></div>`;
    this.progress = root.querySelector<HTMLElement>('.loading-track')!;
    this.load.on('progress', this.updateProgress, this);
    this.load.on('loaderror', this.markFailed, this);
  }

  create(): void {
    this.load.off('progress', this.updateProgress, this);
    this.load.off('loaderror', this.markFailed, this);
    if (this.failed) {
      this.showRetry();
      return;
    }
    if (!this.charactersReady) {
      this.createCharacterAnimations();
      this.charactersReady = true;
    }
    const { target, sceneData } = this.request;
    if (target !== 'MarketScene' && !this.woodlandReady) {
      this.createWoodlandAnimations();
      this.woodlandReady = true;
    }
    this.scene.start(target, sceneData);
  }

  private updateProgress(value: number): void {
    this.progress?.setAttribute('aria-valuenow', String(Math.round(value * 100)));
    this.progress?.querySelector('span')?.style.setProperty('transform', `scaleX(${value})`);
  }

  private markFailed(): void {
    this.failed = true;
  }

  private showRetry(): void {
    const root = document.getElementById('ui-root')!;
    root.innerHTML = '<div class="loading-screen"><span class="loading-leaf">❧</span><h1>Wilderness Gnomes</h1><p role="alert">Some artwork could not load.</p><div class="loading-actions"><button class="primary-button" type="button">Retry</button><button class="text-button" type="button">Return to title</button></div></div>';
    const retry = root.querySelector<HTMLButtonElement>('.primary-button')!;
    retry.addEventListener('click', () => this.scene.restart(this.request), { once: true });
    root.querySelector('.text-button')!.addEventListener('click', () => {
      const { characterId, weaponId } = this.request.sceneData;
      this.scene.start('StartScene', { characterId, weaponId, skipReview: true });
    }, { once: true });
    retry.focus();
  }

  private preloadCharacters(): void {
    preloadSheldon(this);
    this.load.spritesheet(PLAYER_SPRITE_KEY, playerSpriteSheetUrl, {
      frameWidth: PLAYER_FRAME_SIZE,
      frameHeight: PLAYER_FRAME_SIZE
    });
    this.load.spritesheet(HAILEY_SPRITE_KEY, haileySpriteSheetUrl, {
      frameWidth: HAILEY_FRAME_WIDTH,
      frameHeight: HAILEY_FRAME_HEIGHT
    });
    this.load.image('hailey-idle-source', haileyIdleUrl);
    this.load.spritesheet(RON_SPRITE_KEY, ronSpriteSheetUrl, { frameWidth: RON_FRAME_WIDTH, frameHeight: RON_FRAME_HEIGHT });
  }

  private preloadWoodland(): void {
    this.load.image('heartwood-crossbow', ART.crossbow);
    this.load.image('heartwood-crossbow-top', ART.crossbowTop);
    this.load.image(MIDNIGHT_SOURCE_KEY, MIDNIGHT_SOURCE_URL);
    this.load.image(FRANKIE_PORTRAIT_KEY, FRANKIE_PORTRAIT_URL);
    this.load.image(LOOK.texture.feather, FRANKIE_FEATHER_URL);
    this.load.spritesheet(KING_FRANKIE_SPRITE_KEY, KING_FRANKIE_SPRITE_URL, { frameWidth: FRANKIE_FRAME_SIZE, frameHeight: FRANKIE_FRAME_SIZE });
    this.load.spritesheet(FRANKIE_SPRITE_KEY, FRANKIE_SPRITE_URL, {
      frameWidth: FRANKIE_FRAME_SIZE,
      frameHeight: FRANKIE_FRAME_SIZE
    });
    this.load.image(OVEN_TEXTURE, ovenSourceUrl);
    this.load.spritesheet(STAG_TEXTURE, stagSheetUrl, { frameWidth: STAG_FRAME_SIZE, frameHeight: STAG_FRAME_SIZE });
    this.load.spritesheet(SILTBEAK_TEXTURE, siltbeakSheetUrl, { frameWidth: SILTBEAK_FRAME_SIZE, frameHeight: SILTBEAK_FRAME_SIZE });
    this.load.image('storybook-ground-source', ART.ground);
    this.load.image('storybook-props-source', ART.props);
    this.load.image('storybook-water-source', ART.water);
    this.load.image('storybook-bridge-source', ART.bridge);
    this.load.spritesheet(ENEMY_SPRITE_KEY, squirrelEnemySpriteSheetUrl, {
      frameWidth: ENEMY_FRAME_SIZE,
      frameHeight: ENEMY_FRAME_SIZE
    });
    this.load.spritesheet(DOE_SPRITE_KEY, doeSpriteSheetUrl, { frameWidth: ENEMY_FRAME_SIZE, frameHeight: ENEMY_FRAME_SIZE });
    this.load.spritesheet(FAWN_SPRITE_KEY, fawnSpriteSheetUrl, { frameWidth: ENEMY_FRAME_SIZE, frameHeight: ENEMY_FRAME_SIZE });
    this.load.spritesheet(BUCK_SPRITE_KEY, buckSpriteSheetUrl, { frameWidth: ENEMY_FRAME_SIZE, frameHeight: ENEMY_FRAME_SIZE });
    this.load.spritesheet(ARMADILLO_SPRITE_KEY, armadilloWalkUrl, { frameWidth: ENEMY_FRAME_SIZE, frameHeight: ENEMY_FRAME_SIZE });
    this.load.spritesheet(ARMADILLO_ROLL_KEY, armadilloRollUrl, { frameWidth: ENEMY_FRAME_SIZE, frameHeight: ENEMY_FRAME_SIZE });
    this.load.spritesheet(MYSTERY_SPRITE_KEY, familiarCatSpriteSheetUrl, {
      frameWidth: MYSTERY_FRAME_SIZE,
      frameHeight: MYSTERY_FRAME_SIZE
    });
    this.load.spritesheet(MYSTERY_POUNCE_SPRITE_KEY, familiarCatPounceSpriteSheetUrl, {
      frameWidth: MYSTERY_FRAME_SIZE,
      frameHeight: MYSTERY_FRAME_SIZE
    });
    this.load.spritesheet(TOBIAS_SPRITE_KEY, tobiasSheetUrl, { frameWidth: TOBIAS_FRAME_SIZE, frameHeight: TOBIAS_FRAME_SIZE });
  }

  private createCharacterAnimations(): void {
    createSheldonAnimations(this);
    createRonAnimations(this);
    this.textures.get(RON_SPRITE_KEY).setFilter(Phaser.Textures.FilterMode.LINEAR);
    this.textures.get(HAILEY_SPRITE_KEY).setFilter(Phaser.Textures.FilterMode.NEAREST);
    // Linear filtering keeps the wizard's downscaled sprite smooth.
    this.textures.get(PLAYER_SPRITE_KEY).setFilter(Phaser.Textures.FilterMode.LINEAR);
    applyPlayerSpriteAdjustments(this);
    this.createPlayerAnimations();
    this.createHaileyAnimations();
  }

  private createWoodlandAnimations(): void {
    createTobiasAnimations(this);
    createStorybookTextures(this);
    this.createGreySquirrelTexture();
    [ENEMY_SPRITE_KEY, GREY_ENEMY_SPRITE_KEY, DOE_SPRITE_KEY, FAWN_SPRITE_KEY, BUCK_SPRITE_KEY, ARMADILLO_SPRITE_KEY, ARMADILLO_ROLL_KEY, MYSTERY_SPRITE_KEY, MYSTERY_POUNCE_SPRITE_KEY].forEach(key => this.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST));
    this.textures.get(TOBIAS_SPRITE_KEY).setFilter(Phaser.Textures.FilterMode.LINEAR);
    this.textures.get('heartwood-crossbow').setFilter(Phaser.Textures.FilterMode.LINEAR);
    this.textures.get('heartwood-crossbow-top').setFilter(Phaser.Textures.FilterMode.LINEAR);
    // The buzzards are pixel art now: keep their pixels crisp.
    for (const key of [FRANKIE_SPRITE_KEY, KING_FRANKIE_SPRITE_KEY, FRANKIE_PORTRAIT_KEY]) this.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
    this.textures.get(LOOK.texture.feather).setFilter(Phaser.Textures.FilterMode.LINEAR);
    for (const key of ['boomerang-blade', 'lantern-orb', 'briarblade-sword']) {
      if (this.textures.exists(key)) this.textures.get(key).setFilter(Phaser.Textures.FilterMode.LINEAR);
    }
    alignMysteryFrames(this);
    this.createEnemyAnimations();
    this.createMysteryAnimations();
    createMidnightAnimations(this);
    createFrankieAnimations(this);
    createOvenFrames(this);
    this.textures.get(STAG_TEXTURE).setFilter(Phaser.Textures.FilterMode.LINEAR);
    createStagAnimations(this);
    this.textures.get(SILTBEAK_TEXTURE).setFilter(Phaser.Textures.FilterMode.LINEAR);
    createSiltbeakAnimations(this);
  }

  private createPlayerAnimations(): void {
    for (const [name, row, frameRate] of PLAYER_ANIMATION_ROWS) {
      const key = `${PLAYER_ANIMATION_PREFIX}-${name}`;
      if (this.anims.exists(key)) {
        continue;
      }

      const start = row * PLAYER_FRAMES_PER_ROW;
      this.anims.create({
        key,
        frames: this.anims.generateFrameNumbers(PLAYER_SPRITE_KEY, {
          start,
          end: start + PLAYER_FRAMES_PER_ROW - 1
        }),
        frameRate,
        repeat: -1
      });
    }
  }

  /** Grey squirrels reuse the brown sheet with the fur desaturated and cooled; eyes and nose keep their dark ink. */
  private createGreySquirrelTexture(): void {
    const source = this.textures.get(ENEMY_SPRITE_KEY).getSourceImage() as HTMLImageElement;
    const canvas = this.textures.createCanvas(GREY_ENEMY_SPRITE_KEY, source.width, source.height)!;
    const ctx = canvas.context;
    ctx.drawImage(source, 0, 0);
    const pixels = ctx.getImageData(0, 0, source.width, source.height);
    const d = pixels.data;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 10) continue;
      const r = d[i], g = d[i + 1], b = d[i + 2];
      const lum = 0.3 * r + 0.59 * g + 0.11 * b;
      const warm = r > g + 20 && g > b;                    // brown or orange fur
      if (!warm || lum < 40) continue;
      const v = Math.min(255, lum * 1.08 + 12);
      d[i] = Math.round(v * 0.94); d[i + 1] = Math.round(v * 0.96); d[i + 2] = Math.round(Math.min(255, v * 1.04));
    }
    ctx.putImageData(pixels, 0, 0);
    canvas.refresh();
    for (let frame = 0; frame < (source.width / ENEMY_FRAME_SIZE) * (source.height / ENEMY_FRAME_SIZE); frame++) {
      const x = (frame % ENEMY_FRAMES_PER_ROW) * ENEMY_FRAME_SIZE, y = Math.floor(frame / ENEMY_FRAMES_PER_ROW) * ENEMY_FRAME_SIZE;
      canvas.add(frame, 0, x, y, ENEMY_FRAME_SIZE, ENEMY_FRAME_SIZE);
    }
  }

  private createEnemyAnimations(): void {
    const sheets = [
      [ENEMY_ANIMATION_PREFIX, ENEMY_SPRITE_KEY],
      [GREY_ENEMY_ANIMATION_PREFIX, GREY_ENEMY_SPRITE_KEY],
      [DOE_ANIMATION_PREFIX, DOE_SPRITE_KEY],
      [FAWN_ANIMATION_PREFIX, FAWN_SPRITE_KEY],
      [BUCK_ANIMATION_PREFIX, BUCK_SPRITE_KEY],
      [ARMADILLO_ANIMATION_PREFIX, ARMADILLO_SPRITE_KEY]
    ] as const;
    for (const [prefix, textureKey] of sheets) {
      for (const [name, row, frameRate] of ENEMY_ANIMATION_ROWS) {
        const key = `${prefix}-${name}`;
        if (this.anims.exists(key)) {
          continue;
        }

        const start = row * ENEMY_FRAMES_PER_ROW;
        this.anims.create({
          key,
          frames: this.anims.generateFrameNumbers(textureKey, {
            start,
            end: start + ENEMY_FRAMES_PER_ROW - 1
          }),
          frameRate,
          repeat: -1
        });
      }
    }
    if (!this.anims.exists(ARMADILLO_ROLL_ANIMATION)) {
      this.anims.create({
        key: ARMADILLO_ROLL_ANIMATION,
        frames: this.anims.generateFrameNumbers(ARMADILLO_ROLL_KEY, { start: 0, end: 3 }),
        frameRate: 14,
        repeat: -1
      });
    }
  }

  private createHaileyAnimations(): void {
    this.createHaileyStandingAnimation();
    const animations = [
      ['walk-down', 0, 3, 8],
      ['idle-right', 4, 4, 4],
      ['walk-right', 4, 7, 8],
      ['idle-up', 8, 8, 4],
      ['walk-up', 8, 11, 8]
    ] as const;

    for (const [name, start, end, frameRate] of animations) {
      const key = `${HAILEY_ANIMATION_PREFIX}-${name}`;
      if (this.anims.exists(key)) {
        continue;
      }

      this.anims.create({
        key,
        frames: this.anims.generateFrameNumbers(HAILEY_SPRITE_KEY, { start, end }),
        frameRate,
        repeat: -1
      });
    }
  }

  private createHaileyStandingAnimation(): void {
    const key = `${HAILEY_ANIMATION_PREFIX}-idle-down`;
    if (this.anims.exists(key)) return;

    // Fit the generated pose into the walk frames' canvas, keeping her feet
    // at the same baseline. A tiny breathing loop leaves both feet planted.
    const source = this.textures.get('hailey-idle-source').getSourceImage() as HTMLImageElement;
    const canvas = document.createElement('canvas');
    canvas.width = source.width;
    canvas.height = source.height;
    const context = canvas.getContext('2d')!;
    context.drawImage(source, 0, 0);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    let left = canvas.width, top = canvas.height, right = 0, bottom = 0;
    for (let y = 0; y < canvas.height; y++) {
      for (let x = 0; x < canvas.width; x++) {
        if (pixels[(y * canvas.width + x) * 4 + 3] < 32) continue;
        left = Math.min(left, x); right = Math.max(right, x);
        top = Math.min(top, y); bottom = Math.max(bottom, y);
      }
    }
    const width = right - left + 1, height = bottom - top + 1;
    const textureKey = 'hailey-standing';
    const texture = this.textures.createCanvas(textureKey, HAILEY_FRAME_WIDTH * 8, HAILEY_FRAME_HEIGHT)!;
    for (let frame = 0; frame < 8; frame++) {
      const drawHeight = 243 + Math.round(Math.sin(frame / 8 * Math.PI * 2));
      const drawWidth = 243 * width / height;
      texture.context.drawImage(source, left, top, width, height,
        frame * HAILEY_FRAME_WIDTH + 66.5 - drawWidth / 2,
        255 - drawHeight, drawWidth, drawHeight);
      texture.add(frame, 0, frame * HAILEY_FRAME_WIDTH, 0, HAILEY_FRAME_WIDTH, HAILEY_FRAME_HEIGHT);
    }
    texture.refresh();
    texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
    this.anims.create({ key, frames: this.anims.generateFrameNumbers(textureKey, { start: 0, end: 7 }), frameRate: 5, repeat: -1 });
  }

  private createMysteryAnimations(): void {
    for (const [name, row, frameRate] of MYSTERY_MOVEMENT_ANIMATION_ROWS) {
      const key = `${MYSTERY_ANIMATION_PREFIX}-${name}`;
      if (this.anims.exists(key)) {
        continue;
      }

      const start = row * MYSTERY_FRAMES_PER_ROW;
      this.anims.create({
        key,
        frames: this.anims.generateFrameNumbers(MYSTERY_SPRITE_KEY, {
          start,
          end: start + MYSTERY_FRAMES_PER_ROW - 1
        }),
        frameRate,
        repeat: -1
      });
    }

    for (const [name, row, frameRate] of MYSTERY_POUNCE_ANIMATION_ROWS) {
      const key = `${MYSTERY_ANIMATION_PREFIX}-${name}`;
      if (this.anims.exists(key)) {
        continue;
      }

      const start = row * MYSTERY_FRAMES_PER_ROW;
      this.anims.create({
        key,
        frames: this.anims.generateFrameNumbers(MYSTERY_POUNCE_SPRITE_KEY, {
          start,
          end: start + MYSTERY_FRAMES_PER_ROW - 1
        }),
        frameRate,
        repeat: -1
      });
    }
  }

}
