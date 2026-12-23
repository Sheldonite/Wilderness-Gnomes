import Phaser from 'phaser';
import { CosmeticGlow } from '../../market/CosmeticGlow';
import { OvenBossSystem } from '../../systems/OvenBossSystem';
import { OVEN } from '../../config/ovenBoss';
import { SquirrelChiefSystem } from '../../systems/SquirrelChiefSystem';
import { SQUIRREL_CHIEF, SQUIRREL_CHIEF_LOOK } from '../../config/squirrelChief';
import { StagBossSystem } from '../../systems/StagBossSystem';
import { STAG, STAG_LOOK } from '../../config/stagBoss';
import { KingBossSystem } from '../../systems/KingBossSystem';
import { SiltbeakBossSystem } from '../../systems/SiltbeakBossSystem';
import { BuzzardBossSystem } from '../../systems/BuzzardBossSystem';
import { BUZZARD, BUZZARD_LOOK } from '../../config/buzzardBoss';
import { LOOK, reducedMotion } from '../../config/presentation';
import { KING } from '../../config/kingBoss';
import { SILTBEAK } from '../../config/siltbeakBoss';
import { RunEventSystem } from '../../systems/RunEventSystem';
import { ringCount, type RunEvent } from '../../core/RunEvents';
import { distanceSq } from '../../utils/math';
import { swordReach } from '../../core/SwordSwing';
import { BALANCE } from '../../config/balance';
import { getPlayerCharacter, type PlayerCharacterDefinition } from '../../config/playerCharacters';
import { getWeapon } from '../../config/weapons';
import type { WeaponId } from '../../core/types';
import { GameManager, xpThreshold } from '../../core/GameManager';
import { WOODLAND_START } from '../../core/WoodlandTerrain';
import { EnemyController, type EnemyVariant } from '../../entities/EnemyController';
import { PlayerController, type PlayerMoveInput } from '../../entities/PlayerController';
import { Projectile } from '../../entities/Projectile';
import { XPOrb } from '../../entities/XPOrb';
import { Acorn } from '../../entities/Acorn';
import { CameraController } from '../camera/CameraController';
import { CompanionSystem } from '../../systems/CompanionSystem';
import { ChestSystem } from '../../systems/ChestSystem';
import { isInstantChest } from '../../core/ChestDrops';
import { RareRockSystem } from '../../systems/RareRockSystem';
import { TreasureSystem } from '../../systems/TreasureSystem';
import { TREASURES, TREASURE_EFFECTS, type TreasureId } from '../../config/treasures';
import { BossPowerSystem } from '../../systems/BossPowerSystem';
import { BossSchedule, type BossId } from '../../core/BossSchedule';
import { BOSS_ABILITY_IDS, isBossAbility } from '../../config/bossAbilities';
import { TOBIAS_SPRITE_KEY } from '../../config/tobiasSprite';
import { COMPANION_NAMES, describeCompanionRank, MAX_COMPANION_RANK } from '../../config/companions';
import {
  MarketProgress, marketProgress, emptyMarketProfile, goldForRun, clubXpForRun,
  type MarketProfile, type RunSettlementResult
} from '../../core/MarketProgress';
import { MEALS, wornGarment } from '../../config/newnan';
import { WornClothing, fittingPortrait } from '../../wardrobe/WornClothing';
import type { Vector2Like } from '../../core/types';
import { CollisionSystem } from '../../systems/CollisionSystem';
import { EnemySpawner } from '../../systems/EnemySpawner';
import { ScenerySystem } from '../../systems/ScenerySystem';
import { UpgradeSystem } from '../../systems/UpgradeSystem';
import { WeaponSystem } from '../../systems/WeaponSystem';
import { DebugSpriteSheetMenu } from '../../ui/DebugSpriteSheetMenu';
import { UIManager } from '../../ui/UIManager';
import { PresentationSystem } from '../../systems/PresentationSystem';
import { DamageNumberSystem } from '../../systems/DamageNumberSystem';
import { CompassSystem, type CompassTarget } from '../../systems/CompassSystem';
import { AbilitySystem } from '../../systems/AbilitySystem';
import { audioSystem } from '../../systems/AudioSystem';
import { CombatResolver, type CombatTarget, type DealDamage } from '../../core/CombatResolver';
import { isAbility } from '../../core/UpgradeProgress';
import { ABILITY_IDS, ASCENSION_RANK, AWAKENING_RANK, tierName } from '../../config/abilities';
import { MYSTERY_SPRITE_KEY } from '../../config/companionSprite';
import { MIDNIGHT_SPRITE_KEY } from '../../config/midnightSprite';
import { FRANKIE_PORTRAIT_KEY } from '../../config/frankieSprite';
import type { AbilityId, AbilityRank, PlayerDefense, UpgradeDefinition } from '../../core/types';

const BOSS_MUSIC_PREFETCH_MS = 15_000;

export class GameScene extends Phaser.Scene {
  private cosmetic!: CosmeticGlow;
  private gameManager!: GameManager;
  private player!: PlayerController;
  private cameraController!: CameraController;
  private enemySpawner!: EnemySpawner;
  private scenerySystem!: ScenerySystem;
  private companionSystem!: CompanionSystem;
  private chestSystem!: ChestSystem;
  private rareRocks!: RareRockSystem;
  private treasures!: TreasureSystem;
  private awakeningSlowRemainingMs = 0;
  private readonly pendingAwakenings: string[] = [];
  private readonly awardedLegendaries = new Set<TreasureId>();
  private rewindProtectionUntil = 0;
  private bossPowers!: BossPowerSystem;
  private weaponSystem!: WeaponSystem;
  private upgradeSystem!: UpgradeSystem;
  private collisionSystem!: CollisionSystem;
  private uiManager!: UIManager;
  private debugSpriteSheetMenu?: DebugSpriteSheetMenu;
  private presentation!: PresentationSystem;
  private damageNumbers!: DamageNumberSystem;
  private compass!: CompassSystem;
  private aimReticle!: Phaser.GameObjects.Graphics;
  private aimNotice?: Phaser.GameObjects.Text;
  private aimNoticeMs = 0;
  private floatingNotices: { text: Phaser.GameObjects.Text; ageMs: number; lifeMs: number; startY: number }[] = [];
  private abilities!: AbilitySystem;
  private combat!: CombatResolver;
  private squirrelChief!: SquirrelChiefSystem;
  private oven!: OvenBossSystem;
  private stag!: StagBossSystem;
  private buzzard!: BuzzardBossSystem;
  private king!: KingBossSystem;
  private siltbeak!: SiltbeakBossSystem;
  private runEvents!: RunEventSystem;
  /** Counts down after the final boss falls, then offers the victory screen. */
  private victoryInMs = 0;
  private visualsPaused = false;
  private reviewChoices?: UpgradeDefinition[];
  private keys!: Record<'w' | 'a' | 's' | 'd' | 'up' | 'down' | 'left' | 'right' | 'shift', Phaser.Input.Keyboard.Key>;
  private manualAimEnabled = false;
  private manualAimAngle = 0;
  private manualAimWorldPoint?: Vector2Like;
  private gamepadDashHeld = false;
  private browserGamepadBlocked = false;
  private finishingReviewRun = false;
  private enemies: EnemyController[] = [];
  private projectiles: Projectile[] = [];
  private xpOrbs: XPOrb[] = [];
  private acorns: Acorn[] = [];
  private levelUpDisplayed = false;
  private pausedDisplayed = false;
  private gameOverDisplayed = false;
  private previewProfile?: MarketProfile;
  private finishedRunSettlement?: RunSettlementResult | null;
  private readonly pendingBossParries: { target: CombatTarget; damage: number }[] = [];
  private readonly handleEscape = () => this.handleEscapePressed();
  private readonly handleDash = (position: Vector2Like, direction: Vector2Like) => {
    this.treasures.dash(this.gameManager.elapsedMs, position, direction);
    this.weaponSystem.onDash(this.gameManager.playerStats);
  };
  private readonly handleSpaceDash = (event: KeyboardEvent) => {
    if (event.code !== 'Space' || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    if (this.gameManager.state !== 'Playing' || this.debugSpriteSheetMenu?.isOpen) return;
    if (event.target instanceof HTMLElement &&
      event.target.closest('button, [role="button"], a[href], input, select, textarea, [contenteditable]')) return;

    // Cancel page scrolling here so Space retains its native behavior on focused controls.
    event.preventDefault();
    if (!event.repeat) this.triggerDash();
  };
  private readonly handlePointerDown = (pointer: Phaser.Input.Pointer) => {
    if (pointer.rightButtonDown() && this.gameManager.state === 'Playing' && !this.debugSpriteSheetMenu?.isOpen) {
      this.toggleManualAim();
    }
  };
  private readonly finishReviewRun = () => {
    this.finishingReviewRun = true;
    try {
      this.gameManager.damagePlayer(this.gameManager.playerStats.health);
    } finally {
      this.finishingReviewRun = false;
    }
  };
  private selectedCharacter!: PlayerCharacterDefinition;
  private selectedWeaponId: WeaponId = 'spell';
  private reviewControls?: HTMLElement;
  private reviewWalking = false;
  private reviewPathMs = 0;
  private reviewKeepCrowdPickups = false;
  private reviewNoEnemies = false;
  private practiceRun = false;
  private simulateBossSchedule = true;

  constructor() {
    super('GameScene');
  }

  create(data: { characterId?: string; weaponId?: string; skipReview?: boolean; previewProfile?: MarketProfile }): void {
    this.awakeningSlowRemainingMs = 0;
    this.pendingAwakenings.length = 0;
    this.awardedLegendaries.clear();
    this.rewindProtectionUntil = 0;
    this.levelUpDisplayed = false;
    this.pausedDisplayed = false;
    this.gameOverDisplayed = false;
    this.finishedRunSettlement = undefined;
    this.pendingBossParries.length = 0;
    this.visualsPaused = false;
    this.victoryInMs = 0;
    this.reviewChoices = undefined;
    this.reviewWalking = false;
    this.reviewPathMs = 0;
    this.reviewKeepCrowdPickups = false;
    this.reviewNoEnemies = false;
    this.manualAimEnabled = false;
    this.manualAimAngle = 0;
    this.manualAimWorldPoint = undefined;
    this.aimNoticeMs = 0;
    this.floatingNotices = [];
    this.gamepadDashHeld = false;
    this.finishingReviewRun = false;
    this.anims.resumeAll();
    audioSystem.attachScene(this);
    audioSystem.setMusicMode('woods');
    if (this.sound) this.sound.mute = audioSystem.isMuted();
    document.getElementById('game-root')?.classList.add('in-run');
    this.selectedCharacter = getPlayerCharacter(data.characterId);
    const reviewParams = import.meta.env.DEV && !data.skipReview ? new URLSearchParams(location.search) : undefined;
    const reviewWeapon = reviewParams?.get('weapon');
    const review = reviewParams?.get('review') ?? null;
    // Practice retries keep an isolated wallet and cannot consume the player's packed meal.
    this.previewProfile = import.meta.env.DEV ? data.previewProfile : undefined;
    if (review !== null) this.previewProfile ??= emptyMarketProfile();
    this.practiceRun = !!this.previewProfile;
    this.simulateBossSchedule = review === null || review === 'boss-rewards';
    const firstBoss = review === 'boss-rewards' ? 'oven'
      : review === 'oven' || review === 'stag' || review === 'buzzard' || review === 'king' || review === 'siltbeak' ? review : undefined;
    const activeProfile = this.previewProfile ?? marketProgress.beginRun();
    this.selectedWeaponId = getWeapon(reviewWeapon ?? data.weaponId ?? activeProfile.equippedWeapon).id;
    this.cosmetic = new CosmeticGlow(this);
    this.gameManager = new GameManager(this.selectedWeaponId, activeProfile, this.selectedCharacter.id, new BossSchedule(firstBoss));
    this.scenerySystem = new ScenerySystem(this, this.practiceRun ? undefined : this.gameManager.runId);
    this.treasures = new TreasureSystem(this, this.scenerySystem.navigation, this.gameManager.playerStats);
    const rawDamagePlayer = this.gameManager.damagePlayer.bind(this.gameManager);
    this.gameManager.damagePlayer = (amount, source) => {
      if (!this.finishingReviewRun && (this.player?.isDashing || this.gameManager.elapsedMs < this.rewindProtectionUntil)) return;
      const healthBefore = this.gameManager.playerStats.health;
      const defense = rawDamagePlayer(amount, source);
      if (defense) {
        if (this.player) {
          const position = this.player.position;
          const parried = defense.kind === 'parry';
          this.spawnFloatingNotice(parried ? 'Parry!' : 'Dodge!', position, parried ? '#ffe59c' : '#c2f0cb');
          this.events.emit('presentation:briar-guard', position, defense.kind);
          if (parried) this.events.emit('audio:play', 'parry');
        }
        return defense;
      }
      if (this.finishingReviewRun || !this.player || this.gameManager.playerStats.health >= healthBefore) return;
      if (this.gameManager.state === 'GameOver') {
        const landing = this.treasures.rewind(this.gameManager.elapsedMs, this.player.position, this.player.radius, this.enemies);
        if (!landing) return;
        const stats = this.gameManager.playerStats;
        stats.health = stats.maxHealth * TREASURE_EFFECTS.hourglass.healthFraction;
        this.rewindProtectionUntil = this.gameManager.elapsedMs + TREASURE_EFFECTS.hourglass.recoveryMs;
        this.gameManager.state = 'Playing';
        this.player.sprite.setPosition(landing.x, landing.y);
        this.spawnFloatingNotice('Autumn Hourglass · Rewound', landing, '#ffd49b');
        audioSystem.play('shrine');
      } else {
        this.treasures.tookDamage(this.gameManager.elapsedMs, this.player.position);
      }
    };
    this.enemySpawner = new EnemySpawner(this, this.scenerySystem.navigation);
    this.companionSystem = new CompanionSystem(this, this.gameManager.playerStats, this.scenerySystem.navigation);
    this.weaponSystem = new WeaponSystem(this);
    this.events.on('presentation:dash', this.handleDash);
    this.upgradeSystem = new UpgradeSystem();
    this.collisionSystem = new CollisionSystem();
    this.cameraController = new CameraController(this.cameras.main);
    const companionPortrait = {
      mystery: () => this.textures.getBase64(MYSTERY_SPRITE_KEY, 0),
      midnight: () => this.textures.getBase64(MIDNIGHT_SPRITE_KEY, 'walk-down-0'),
      frankie: () => this.textures.getBase64(FRANKIE_PORTRAIT_KEY),
      tobias: () => this.textures.getBase64(TOBIAS_SPRITE_KEY, 0)
    }[this.selectedCharacter.companionId]();
    const outfit = wornGarment(activeProfile.newnan);
    this.uiManager = new UIManager(
      this.gameManager,
      () => this.togglePause(),
      this.selectedCharacter,
      outfit ? fittingPortrait(this, this.selectedCharacter, outfit.id, outfit.level)
        : this.textures.getBase64(this.selectedCharacter.textureKey, 0),
      companionPortrait,
      {
        audioSettings: audioSystem,
        initialProfile: activeProfile,
        initialMuted: audioSystem.isMuted(),
        initialManualAim: this.isManualAim,
        onToggleMute: () => {
          const muted = audioSystem.toggleMute();
          if (this.sound) this.sound.mute = muted;
          if (!muted) audioSystem.play('ui-click');
          return muted;
        },
        onToggleAimMode: () => this.toggleManualAim(),
        onDash: () => this.triggerDash()
      }
    );
    this.debugSpriteSheetMenu = import.meta.env.DEV ? new DebugSpriteSheetMenu(this) : undefined;
    this.presentation = new PresentationSystem(this);
    this.damageNumbers = new DamageNumberSystem(this);
    this.compass = new CompassSystem(this);
    this.aimReticle = this.createAimReticle();
    this.aimNotice = this.add
      .text(this.scale.width * 0.5, 92, '', {
        fontFamily: 'Georgia, "Times New Roman", serif',
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#fff3d1',
        stroke: '#231409',
        strokeThickness: 4
      })
      .setScrollFactor(0)
      .setDepth(35)
      .setOrigin(0.5, 0.5)
      .setVisible(false);
    this.abilities = new AbilitySystem(this, this.gameManager.playerStats);
    this.combat = new CombatResolver(
      enemy => this.killEnemy(enemy),
      (amount, source) => this.gameManager.recordDamage(source, amount)
    );

    this.scenerySystem.create();
    this.chestSystem = new ChestSystem(this, this.scenerySystem.navigation);
    this.rareRocks = new RareRockSystem(this, this.scenerySystem.navigation, this.practiceRun ? new MarketProgress(null) : marketProgress, this.practiceRun);
    this.bossPowers = new BossPowerSystem(this);
    const summon = (variant: EnemyVariant, count: number, tint?: number) => this.summonAdds(variant, count, tint);
    this.runEvents = new RunEventSystem(this, this.scenerySystem.navigation);
    this.chestSystem.spawnCarrier = kind => this.runEvents.spawnElite(this.gameManager.level, this.gameManager.getDifficultyMinutes(),
      this.player.position, this.cameras.main, this.enemies, this.enemySpawner, kind);
    this.squirrelChief = new SquirrelChiefSystem(
      this,
      this.gameManager,
      this.scenerySystem.navigation,
      (damage, push) => this.knockPlayer(damage, push, 96, this.squirrelChief.boss),
      (origin, directions, speed) => {
        for (const d of directions) {
          this.acorns.push(
            new Acorn(
              this,
              origin.x,
              origin.y - SQUIRREL_CHIEF_LOOK.barrageLaunchHeight,
              { x: d.x * speed, y: d.y * speed },
              { damage: SQUIRREL_CHIEF.contactDamage, tint: SQUIRREL_CHIEF.tint, fromBoss: true, acornTrail: true }
            )
          );
        }
      }
    );
    this.oven = new OvenBossSystem(this, this.gameManager, this.scenerySystem.navigation, summon,
      damage => this.hitBossAttack(damage, this.oven.boss));
    this.stag = new StagBossSystem(this, this.gameManager, this.scenerySystem.navigation,
      (damage, push, knockback, melee) => this.knockPlayer(damage, push, knockback ?? STAG.chargeKnockback,
        melee ? this.stag.boss : undefined),
      (lanes, count) => this.runEvents.launchStampede(this.player.position, lanes, count, this.gameManager.level),
      (origin, directions) => {
        for (const d of directions) this.acorns.push(new Acorn(this, origin.x, origin.y - 40,
          { x: d.x * STAG.volleySpeed, y: d.y * STAG.volleySpeed },
          { damage: STAG.volleyDamage, tint: STAG_LOOK.velvet, fromBoss: true }));
      });
    this.buzzard = new BuzzardBossSystem(this, this.gameManager, this.scenerySystem.navigation,
      (damage, push, knockback, melee) => this.knockPlayer(damage, push, knockback, melee ? this.buzzard.boss : undefined),
      (origin, directions) => {
        for (const d of directions) this.acorns.push(new Acorn(this, origin.x, origin.y - 50,
          { x: d.x * BUZZARD.featherSpeed, y: d.y * BUZZARD.featherSpeed }, {
            damage: BUZZARD.featherDamage,
            tint: BUZZARD_LOOK.feather,
            look: { texture: LOOK.texture.feather, size: 26 },
            fromBoss: true
          }));
      });
    this.king = new KingBossSystem(this, this.gameManager, this.scenerySystem.navigation,
      (damage, push, knockback, melee) => this.knockPlayer(damage, push, knockback ?? KING.rollKnockback,
        melee ? this.king.boss : undefined),
      (origin, directions) => {
        for (const d of directions) this.acorns.push(new Acorn(this, origin.x, origin.y - 10,
          { x: d.x * KING.shardSpeed, y: d.y * KING.shardSpeed },
          { damage: KING.shardDamage, tint: 0xe8c070, fromBoss: true }));
      }, summon);
    this.siltbeak = new SiltbeakBossSystem(this, this.gameManager, this.scenerySystem.navigation,
      (damage, melee) => this.hitBossAttack(damage, melee ? this.siltbeak.boss : undefined));

    const hudRoot = document.getElementById('ui-root')!;
    const encounterHud = document.createElement('div');
    encounterHud.className = 'encounter-hud';
    encounterHud.append(...hudRoot.querySelectorAll('.boss-hud, .event-banner'));
    hudRoot.querySelector('.game-ui')!.append(encounterHud);

    this.player = new PlayerController(
      this,
      this.gameManager.playerStats,
      this.selectedCharacter,
      WOODLAND_START.x,
      WOODLAND_START.y,
      this.scenerySystem.navigation
    );
    if (outfit) new WornClothing(this, this.player.sprite, this.selectedCharacter).wear(activeProfile.newnan);

    this.keys = {
      w: this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.W),
      a: this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.A),
      s: this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.S),
      d: this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.D),
      up: this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.UP),
      down: this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.DOWN),
      left: this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.LEFT),
      right: this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.RIGHT),
      shift: this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT)
    };

    this.input.mouse?.disableContextMenu();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.destroyRunObjects();
      encounterHud.remove();
    });
    this.input.keyboard?.on('keydown-ESC', this.handleEscape);
    window.addEventListener('keydown', this.handleSpaceDash);
    this.input.on('pointerdown', this.handlePointerDown);
    if (import.meta.env.DEV && new URLSearchParams(location.search).get('review') === 'gameover') this.input.keyboard?.on('keydown-F10', this.finishReviewRun);
    if (review !== null) {
      this.setupReview(review);
      this.gameManager.syncCompanionToLevel();
    }
    this.cameras.main.centerOn(this.player.position.x, this.player.position.y);
    (this.cameras.main as unknown as { preRender?: () => void }).preRender?.();
    if (!this.reviewNoEnemies) {
      this.enemySpawner.spawnOpeningPack(
        this.player.position,
        this.cameras.main,
        this.gameManager.getDifficultyMinutes(),
        this.enemies,
        BALANCE.spawner.openingPackCount,
        this.gameManager.level
      );
    }
    this.presentation.update(0);
    this.abilities.sync(this.player.position, this.gameManager.wardStatus, this.gameManager.wardLeaves);
    this.scenerySystem.update(100, [this.player.position]);
    const meal = MEALS.find(item => item.id === activeProfile.newnan.meal);
    if (meal) this.spawnFloatingNotice(`${meal.name} · ${meal.effect}`, this.player.position);
  }

  private setupReview(review: string): void {
    if (review === 'rocks') {
      this.reviewNoEnemies = true;
      this.rareRocks.spawnForReview(this.player.position);
      this.reviewControls = document.createElement('div'); this.reviewControls.className = 'ability-review-controls';
      this.reviewControls.innerHTML = '<span>ROCK PREVIEW · NOT SAVED</span><button>Find rock</button><button>Collect rock</button>';
      const buttons = this.reviewControls.querySelectorAll('button');
      buttons[0].onclick = () => this.rareRocks.spawnForReview(this.player.position);
      buttons[1].onclick = () => { const rock = this.rareRocks.positions[0]; if (rock) this.player.sprite.setPosition(rock.x, rock.y); };
      document.body.append(this.reviewControls); return;
    }
    if (review === 'boss-rewards') {
      this.gameManager.level = this.gameManager.playerStats.level = 9;
      this.gameManager.xpToNextLevel = xpThreshold(9);
      this.gameManager.playerStats.health = this.gameManager.playerStats.maxHealth = 10000;
      this.gameManager.playerStats.projectileDamage = 0;
      this.gameManager.playerStats.hasMysteryCompanion = false;
      for (let i = 0; i < 6; i++) this.enemies.push(new EnemyController(this, 1800 + i * 25, 1600, 0, this.scenerySystem.navigation));
      this.reviewControls = document.createElement('div'); this.reviewControls.className = 'ability-review-controls';
      this.reviewControls.innerHTML = '<span data-boss-review></span><button>Spawn next boss</button><button>Defeat boss</button><button>Collect relic</button><button>Move east 1,000 px</button><button>Grant a level</button>';
      const buttons = this.reviewControls.querySelectorAll('button');
      buttons[0].onclick = () => this.spawnDueBoss(true);
      buttons[1].onclick = () => {
        const boss = this.enemies.find(enemy => enemy.isBoss && !enemy.isDead);
        if (this.gameManager.state === 'Playing' && boss) this.combat.damage(boss, boss.health / boss.vulnerability);
      };
      buttons[2].onclick = () => {
        const chest = this.chestSystem.drops.chests.find(chest => chest.kind === 'boss');
        if (this.gameManager.state === 'Playing' && chest) this.player.sprite.setPosition(chest.position.x, chest.position.y);
      };
      buttons[3].onclick = () => {
        if (this.gameManager.state !== 'Playing') return;
        const { x, y } = this.player.position;
        this.player.sprite.setPosition(x + 1000, y);
        this.cameras.main.centerOn(x + 1000, y);
      };
      buttons[4].onclick = () => this.gameManager.addXp(this.gameManager.xpToNextLevel - this.gameManager.xp);
      document.body.append(this.reviewControls); return;
    }
    if (review === 'boss-powers') {
      this.reviewNoEnemies = true;
      this.gameManager.playerStats.health = 5000; this.gameManager.playerStats.maxHealth = 10000;
      this.gameManager.playerStats.projectileDamage = 0;
      for (const id of BOSS_ABILITY_IDS) this.gameManager.playerStats.bossAbilityRanks[id] = 1;
      for (let i = 0; i < 10; i++) {
        const angle = i * Math.PI / 5;
        const enemy = new EnemyController(this, 1600 + Math.cos(angle) * 130, 1600 + Math.sin(angle) * 130, 0, this.scenerySystem.navigation);
        enemy.health = 100000; this.enemies.push(enemy);
      }
      return;
    }
    if (review === 'chests') {
      this.reviewNoEnemies = true;
      // Keep the real placement, pickup and reward flow; guarantee one preview chest.
      this.chestSystem.spawnCarrier = undefined;
      this.chestSystem.drops.advanceToLevel(1);
      this.chestSystem.drops.pending = 1;
      this.reviewControls = document.createElement('div'); this.reviewControls.className = 'ability-review-controls';
      this.reviewControls.innerHTML = '<span>CHEST REVIEW</span><button>Collect chest</button><button>Level up</button>';
      const buttons = this.reviewControls.querySelectorAll('button');
      buttons[0].onclick = () => {
        if (this.gameManager.state !== 'Playing') return;
        const chest = this.chestSystem.positions[0];
        if (chest) this.player.sprite.setPosition(chest.x, chest.y);
      };
      buttons[1].onclick = () => this.gameManager.addXp(this.gameManager.xpToNextLevel - this.gameManager.xp);
      document.body.append(this.reviewControls);
      return;
    }
    if (review === 'progression') {
      for (const id of ['spore-trail', 'acorn-shower', 'acorn-shower', 'projectile-damage', 'projectile-damage', 'move-speed']) {
        const choice = this.upgradeSystem.getAvailable(this.gameManager.playerStats).find(u => u.id === id)!;
        this.upgradeSystem.applyUpgrade(choice, this.gameManager.playerStats);
      }
      this.gameManager.level = 7;
      this.reviewChoices = this.upgradeSystem.getAvailable(this.gameManager.playerStats).filter(u => ['spore-trail', 'acorn-shower', 'projectile-damage'].includes(u.id));
      this.gameManager.state = 'LevelUpPaused';
      return;
    }
    if (review === 'scenery-crowd') {
      this.player.sprite.setPosition(2200, 1800);
      this.gameManager.playerStats.health = this.gameManager.playerStats.maxHealth = 100000;
      this.gameManager.playerStats.projectileDamage = 0;
      this.gameManager.xpToNextLevel = 100000;
      this.reviewNoEnemies = true; this.reviewWalking = true;
      for (let i = 0; i < 180; i++) {
        const angle = i * 2.39996, radius = 80 + i % 12 * 24;
        const enemy = new EnemyController(this, 2200 + Math.cos(angle) * radius, 1800 + Math.sin(angle) * radius, 0, this.scenerySystem.navigation);
        enemy.health = 100000; this.enemies.push(enemy);
      }
      return;
    }
    if (review === 'oven') {
      this.reviewNoEnemies = true;
      this.gameManager.level = 10;
      this.gameManager.playerStats.health = this.gameManager.playerStats.maxHealth = 10000;
      this.gameManager.playerStats.projectileDamage = 35;
      this.gameManager.playerStats.hasMysteryCompanion = true;
      this.gameManager.playerStats.hasMidnightCompanion = true;
      this.reviewControls = document.createElement('div'); this.reviewControls.className = 'ability-review-controls';
      this.reviewControls.innerHTML = '<span>OVEN REVIEW</span><button>Spawn Oven</button><button>Walk trail</button><button>Defeat boss</button><button>End run</button>';
      const buttons = this.reviewControls.querySelectorAll('button');
      buttons[0].onclick = () => { if (!this.oven.boss) this.spawnDueBoss(true); };
      buttons[1].onclick = () => { this.reviewWalking = !this.reviewWalking; buttons[1].textContent = this.reviewWalking ? 'Stop walking' : 'Walk trail'; };
      buttons[2].onclick = () => { if (this.gameManager.state === 'Playing' && this.oven.boss) this.combat.damage(this.oven.boss, this.oven.boss.health); };
      buttons[3].onclick = () => this.finishReviewRun();
      if (new URLSearchParams(location.search).get('look') === '1') {
        this.gameManager.level = 10;
        this.gameManager.playerStats.projectileDamage = 0;
        this.gameManager.playerStats.hasMysteryCompanion = false;
        this.gameManager.playerStats.hasMidnightCompanion = false;
        this.spawnDueBoss(true);
        this.oven.boss!.sprite.setPosition(1780, 1660);
      }
      document.body.append(this.reviewControls); return;
    }
    if (review === 'stag') {
      this.reviewNoEnemies = true;
      this.gameManager.level = this.gameManager.playerStats.level = 15;
      this.gameManager.playerStats.health = this.gameManager.playerStats.maxHealth = 10000;
      this.gameManager.playerStats.projectileDamage = 60;
      this.reviewControls = document.createElement('div'); this.reviewControls.className = 'ability-review-controls';
      this.reviewControls.innerHTML = '<span>STAG REVIEW</span><button>Spawn Wonky</button><button>Walk trail</button><button>Defeat boss</button><button>End run</button>';
      const buttons = this.reviewControls.querySelectorAll('button');
      buttons[0].onclick = () => { if (!this.stag.boss) this.spawnDueBoss(true); };
      buttons[1].onclick = () => { this.reviewWalking = !this.reviewWalking; buttons[1].textContent = this.reviewWalking ? 'Stop walking' : 'Walk trail'; };
      buttons[2].onclick = () => { if (this.gameManager.state === 'Playing' && this.stag.boss) this.combat.damage(this.stag.boss, this.stag.boss.health); };
      buttons[3].onclick = () => this.finishReviewRun();
      if (new URLSearchParams(location.search).get('look') === '1') {
        this.gameManager.level = 15; this.gameManager.playerStats.level = 15;
        this.gameManager.playerStats.projectileDamage = 0;
        this.spawnDueBoss(true);
        this.stag.boss!.sprite.setPosition(1420, 1660);
      }
      document.body.append(this.reviewControls); return;
    }
    if (review === 'buzzard') {
      this.reviewNoEnemies = true;
      this.gameManager.level = this.gameManager.playerStats.level = 25;
      this.gameManager.playerStats.health = this.gameManager.playerStats.maxHealth = 10000;
      this.gameManager.playerStats.projectileDamage = 90;
      this.reviewControls = document.createElement('div'); this.reviewControls.className = 'ability-review-controls';
      this.reviewControls.innerHTML = '<span>BUZZARD REVIEW</span><button>Spawn King Frankie</button><button>Walk trail</button><button>Defeat boss</button><button>End run</button><button>Send buzzards</button>';
      const buttons = this.reviewControls.querySelectorAll('button');
      buttons[0].onclick = () => { if (!this.buzzard.boss) this.spawnDueBoss(true); };
      buttons[1].onclick = () => { this.reviewWalking = !this.reviewWalking; buttons[1].textContent = this.reviewWalking ? 'Stop walking' : 'Walk trail'; };
      buttons[2].onclick = () => {
        if (this.gameManager.state !== 'Playing' || !this.buzzard.boss) return;
        this.combat.damage(this.buzzard.boss, this.buzzard.boss.health / this.buzzard.boss.vulnerability);
        this.reviewNoEnemies = false;   // the woods reopen, and the buzzards come
        this.gameManager.playerStats.projectileDamage = BALANCE.weapon.projectileDamage;   // ordinary shots, so they live long enough to see
      };
      buttons[3].onclick = () => this.finishReviewRun();
      buttons[4].onclick = () => {
        for (let i = 0; i < 5; i++) {
          const bird = this.enemySpawner.spawnEnemy(this.player.position, this.cameras.main,
            this.gameManager.getDifficultyMinutes(), 'buzzard', this.gameManager.level);
          if (bird) this.enemies.push(bird);
        }
      };
      document.body.append(this.reviewControls); return;
    }
    if (review === 'king') {
      this.reviewNoEnemies = true;
      this.gameManager.level = this.gameManager.playerStats.level = 30;
      this.gameManager.playerStats.health = this.gameManager.playerStats.maxHealth = 10000;
      this.gameManager.playerStats.projectileDamage = 90;
      this.reviewControls = document.createElement('div'); this.reviewControls.className = 'ability-review-controls';
      this.reviewControls.innerHTML = '<span>KING REVIEW</span><button>Spawn King Rumbles</button><button>Walk trail</button><button>Defeat boss</button><button>End run</button>';
      const buttons = this.reviewControls.querySelectorAll('button');
      buttons[0].onclick = () => { if (!this.king.boss) this.spawnDueBoss(true); };
      buttons[1].onclick = () => { this.reviewWalking = !this.reviewWalking; buttons[1].textContent = this.reviewWalking ? 'Stop walking' : 'Walk trail'; };
      buttons[2].onclick = () => { if (this.gameManager.state === 'Playing' && this.king.boss) this.combat.damage(this.king.boss, this.king.boss.health); };
      buttons[3].onclick = () => this.finishReviewRun();
      document.body.append(this.reviewControls); return;
    }
    if (review === 'siltbeak') {
      this.reviewNoEnemies = true;
      this.gameManager.level = this.gameManager.playerStats.level = 30;
      this.gameManager.playerStats.health = this.gameManager.playerStats.maxHealth = 10000;
      this.gameManager.playerStats.projectileDamage = 0;
      this.reviewControls = document.createElement('div'); this.reviewControls.className = 'ability-review-controls';
      this.reviewControls.innerHTML = '<span>SILTBEAK REVIEW</span><button type="button">Spawn Siltbeak</button><button type="button">Enrage boss</button><button type="button">Defeat boss</button><button type="button">End run</button>';
      const buttons = this.reviewControls.querySelectorAll('button');
      buttons[0].onclick = () => { if (!this.siltbeak.boss) this.spawnDueBoss(true); };
      buttons[1].onclick = () => {
        const boss = this.siltbeak.boss;
        if (this.gameManager.state === 'Playing' && boss && !boss.isDead) {
          boss.health = Math.min(boss.health, Math.floor(boss.maxHealth * SILTBEAK.enrageFraction));
        }
      };
      buttons[2].onclick = () => {
        const boss = this.siltbeak.boss;
        if (this.gameManager.state === 'Playing' && boss) this.combat.damage(boss, boss.health);
      };
      buttons[3].onclick = () => this.finishReviewRun();
      document.body.append(this.reviewControls); return;
    }
    if (review === 'events') {
      // Set pieces on demand; the regular spawner stays on so the crowd feels real.
      this.gameManager.level = 12; this.gameManager.playerStats.level = 12;
      this.gameManager.playerStats.health = this.gameManager.playerStats.maxHealth = 10000;
      this.gameManager.xpToNextLevel = 100000;
      this.reviewControls = document.createElement('div'); this.reviewControls.className = 'ability-review-controls';
      this.reviewControls.innerHTML = '<span>EVENTS REVIEW</span><button>Elite</button><button>Ring</button><button>Stampede</button><button>Two stampedes</button>';
      const buttons = this.reviewControls.querySelectorAll('button');
      const fire = (event: RunEvent) => this.runEvents.trigger(event, this.gameManager.level, this.gameManager.getDifficultyMinutes(),
        this.player.position, this.cameras.main, this.enemies, this.enemySpawner);
      buttons[0].onclick = () => fire({ kind: 'elite' });
      buttons[1].onclick = () => fire({ kind: 'ring', count: ringCount(this.gameManager.getDifficultyMinutes()) });
      buttons[2].onclick = () => fire({ kind: 'stampede', lanes: 1 });
      buttons[3].onclick = () => fire({ kind: 'stampede', lanes: 2 });
      document.body.append(this.reviewControls); return;
    }
    if (review === 'midnight' || review === 'companions' || review === 'midnight-upgrade' || review === 'cats-rest') {
      this.reviewNoEnemies = review === 'cats-rest';
      this.gameManager.playerStats.hasMidnightCompanion = review !== 'midnight-upgrade';
      this.gameManager.playerStats.hasMysteryCompanion = review === 'companions' || review === 'cats-rest';
      this.gameManager.playerStats.health = this.gameManager.playerStats.maxHealth = 100000;
      this.gameManager.xpToNextLevel = 100000;
      for (let i = 0; i < (this.reviewNoEnemies ? 0 : 10); i++) {
        const angle = i * 2.39996;
        const enemy = new EnemyController(this, 1600 + Math.cos(angle) * 130, 1600 + Math.sin(angle) * 130, 0, this.scenerySystem.navigation);
        enemy.health = 500; this.enemies.push(enemy);
      }
      this.reviewControls = document.createElement('div'); this.reviewControls.className = 'ability-review-controls';
      this.reviewControls.innerHTML = '<span>COMPANION REVIEW</span><button type="button">Walk trail</button><button type="button">End run</button>';
      const buttons = this.reviewControls.querySelectorAll('button');
      buttons[0].onclick = () => { this.reviewWalking = !this.reviewWalking; buttons[0].textContent = this.reviewWalking ? 'Stop walking' : 'Walk trail'; };
      buttons[1].onclick = () => this.gameManager.damagePlayer(this.gameManager.playerStats.health);
      document.body.append(this.reviewControls);
      return;
    }
    if (review === 'abilities' || review === 'ability-crowd' || review === 'ability-baseline' || review === 'ability-cards') {
      const params = new URLSearchParams(location.search);
      const id = params.get('ability') as AbilityId | null;
      const requestedRank = Number(params.get('rank') ?? 3);
      const rank = Math.min(10, Math.max(1, Number.isFinite(requestedRank) ? Math.floor(requestedRank) : 3)) as AbilityRank;
      const chosen = id && ABILITY_IDS.includes(id) ? [id] : ABILITY_IDS;
      if (review !== 'ability-baseline') {
        for (const ability of chosen) this.gameManager.playerStats.abilityRanks[ability] = rank;
      }
      const crowded = review === 'ability-crowd' || review === 'ability-baseline';
      this.reviewKeepCrowdPickups = review === 'ability-crowd';
      this.gameManager.playerStats.health = this.gameManager.playerStats.maxHealth = 100000;
      this.gameManager.xpToNextLevel = 100000;
      for (let i = 0; i < (crowded ? 180 : 12); i++) {
        const angle = i * 2.39996, radius = crowded ? 240 + (i % 10) * 24 : 100 + (i % 4) * 70;
        const enemy = new EnemyController(this, 1600 + Math.cos(angle) * radius, 1600 + Math.sin(angle) * radius, 0, this.scenerySystem.navigation);
        enemy.health = crowded ? 100000 : 100;
        this.enemies.push(enemy);
      }
      for (let i = 0; i < 220; i++) this.xpOrbs.push(new XPOrb(this, 1600 + Math.cos(i * 2.4) * (220 + i % 20 * 12), 1600 + Math.sin(i * 2.4) * (220 + i % 20 * 12), 8));
      this.reviewControls = document.createElement('div'); this.reviewControls.className = 'ability-review-controls';
      this.reviewControls.innerHTML = '<span>ABILITY REVIEW</span><button type="button">Walk trail</button><button type="button">Level up</button><button type="button">End run</button>';
      const buttons = this.reviewControls.querySelectorAll('button');
      buttons[0].onclick = () => { this.reviewWalking = !this.reviewWalking; buttons[0].textContent = this.reviewWalking ? 'Stop walking' : 'Walk trail'; };
      buttons[1].onclick = () => { this.gameManager.addXp(Math.max(0, this.gameManager.xpToNextLevel - this.gameManager.xp)); };
      buttons[2].onclick = () => { this.gameManager.damagePlayer(this.gameManager.playerStats.health); };
      document.body.append(this.reviewControls);
      if (review === 'ability-cards') {
        const displayRank = rank;
        this.gameManager.level = rank > 5 ? 10 : 2;
        this.gameManager.playerStats.level = this.gameManager.level;
        for (const ability of chosen) this.gameManager.playerStats.abilityRanks[ability] = (displayRank - 1) as AbilityRank;
        this.reviewChoices = this.upgradeSystem.getAvailable(this.gameManager.playerStats).filter(u =>
          (id && ABILITY_IDS.includes(id)) ? u.id === id : ['ricochet-charm', 'firefly-orbit', 'bramble-snare'].includes(u.id));
        // Always render three real offers, including a requested ability if supplied.
        for (const offer of this.upgradeSystem.getAvailable(this.gameManager.playerStats)) {
          if (this.reviewChoices.length >= 3) break;
          if (!this.reviewChoices.some(u => u.id === offer.id)) this.reviewChoices.push(offer);
        }
        this.gameManager.state = 'LevelUpPaused';
      }
      return;
    }
    if (review === 'crowd') {
      this.gameManager.playerStats.health = 100000;
      this.gameManager.playerStats.maxHealth = 100000;
      this.gameManager.xpToNextLevel = 100000;
      for (let i = 0; i < 180; i++) {
        const angle = i * 2.39996;
        const radius = 240 + (i % 10) * 24;
        this.enemies.push(new EnemyController(this, 1600 + Math.cos(angle) * radius, 1600 + Math.sin(angle) * radius, 0, this.scenerySystem.navigation));
      }
      for (let i = 0; i < 220; i++) this.xpOrbs.push(new XPOrb(this, 1600 + Math.cos(i * 2.4) * (220 + i % 20 * 12), 1600 + Math.sin(i * 2.4) * (220 + i % 20 * 12), 8));
    } else if (review === 'upgrades') {
      this.gameManager.level = 2;
      this.gameManager.xpToNextLevel = xpThreshold(this.gameManager.level);
      this.gameManager.state = 'LevelUpPaused';
      this.reviewChoices = this.upgradeSystem.getReviewChoices(this.gameManager.playerStats);
    } else if (review === 'gameover') {
      this.gameManager.elapsedMs = 187000; this.gameManager.kills = 42; this.gameManager.level = 6;
      this.gameManager.xpToNextLevel = xpThreshold(6);
      this.gameManager.playerStats.health = 0; this.gameManager.state = 'GameOver';
    } else if (review === 'armadillo') {
      this.gameManager.level = 20; this.gameManager.xpToNextLevel = 100000;
      this.gameManager.playerStats.health = this.gameManager.playerStats.maxHealth = 100000;
      for (let i = 0; i < 6; i++) {
        const angle = i * 1.05;
        this.enemies.push(new EnemyController(this, 1600 + Math.cos(angle) * 240, 1600 + Math.sin(angle) * 240, 0, this.scenerySystem.navigation, undefined, 'armadillo'));
      }
    } else if (review === 'deer') {
      this.gameManager.level = 10; this.gameManager.xpToNextLevel = 100000;
      this.gameManager.playerStats.health = this.gameManager.playerStats.maxHealth = 100000;
      for (let i = 0; i < 8; i++) {
        const angle = i * 0.785;
        this.enemies.push(new EnemyController(this, 1600 + Math.cos(angle) * 260, 1600 + Math.sin(angle) * 260, 0, this.scenerySystem.navigation, undefined, i % 4 === 3 ? 'buck' : i % 3 === 2 ? 'fawn' : 'doe'));
      }
    } else if (review === 'ranged') {
      this.gameManager.level = 5; this.gameManager.xpToNextLevel = 100000;
      this.gameManager.playerStats.health = this.gameManager.playerStats.maxHealth = 100000;
      for (let i = 0; i < 6; i++) {
        const angle = i * 1.05;
        this.enemies.push(new EnemyController(this, 1600 + Math.cos(angle) * 300, 1600 + Math.sin(angle) * 300, 0, this.scenerySystem.navigation, undefined, i % 2 ? 'grey' : 'brown'));
      }
    } else if (review === 'companion') {
      this.gameManager.level = 2;
      this.gameManager.xpToNextLevel = xpThreshold(this.gameManager.level);
      this.gameManager.playerStats.hasMysteryCompanion = true;
      this.enemies.push(new EnemyController(this, 1870, 1600, 0, this.scenerySystem.navigation));
    } else if (review === 'ron') {
      // Ron with all three performance skills running, so the ribbons, shout and spin are visible.
      const rank = Math.min(10, Math.max(1, Number(new URLSearchParams(location.search).get('rank') ?? 5)));
      for (const id of ['ribbon-sweep', 'inspiring-shout', 'dizzying-flurry'] as AbilityId[]) {
        this.gameManager.playerStats.abilityRanks[id] = rank as AbilityRank;
      }
      this.gameManager.level = 12;
      // Level 12 would otherwise summon the boss arena, which clears the reviewed crowd.
      this.gameManager.playerStats.health = this.gameManager.playerStats.maxHealth = 100000;
      this.gameManager.xpToNextLevel = 100000;
      for (let i = 0; i < 10; i++) {
        const angle = i * 0.628;
        const enemy = new EnemyController(this, 1600 + Math.cos(angle) * 190, 1600 + Math.sin(angle) * 190, 0, this.scenerySystem.navigation);
        enemy.health = 4000; this.enemies.push(enemy);
      }
      this.reviewControls = document.createElement('div'); this.reviewControls.className = 'ability-review-controls';
      this.reviewControls.innerHTML = '<span data-ron-review>RON REVIEW</span><button type="button">Walk trail</button><button type="button">More foes</button>';
      const buttons = this.reviewControls.querySelectorAll('button');
      buttons[0].onclick = () => { this.reviewWalking = !this.reviewWalking; buttons[0].textContent = this.reviewWalking ? 'Stop walking' : 'Walk trail'; };
      buttons[1].onclick = () => {
        for (let i = 0; i < 6; i++) {
          const angle = Math.random() * Math.PI * 2;
          const enemy = new EnemyController(this, this.player.position.x + Math.cos(angle) * 200, this.player.position.y + Math.sin(angle) * 200, 0, this.scenerySystem.navigation);
          enemy.health = 4000; this.enemies.push(enemy);
        }
      };
      document.body.append(this.reviewControls);
    } else if (review === 'frankie') {
      this.gameManager.playerStats.hasFrankieCompanion = true;
      this.gameManager.playerStats.frankieCount = 5;
      this.gameManager.playerStats.health = this.gameManager.playerStats.maxHealth = 100000;
      this.gameManager.xpToNextLevel = 100000;
      for (let i = 0; i < 10; i++) {
        const angle = i * 0.628;
        this.enemies.push(new EnemyController(this, 1600 + Math.cos(angle) * 200, 1600 + Math.sin(angle) * 200, 0, this.scenerySystem.navigation));
      }
    } else if (review === 'river') {
      this.player.sprite.setPosition(2350, 1280);
    } else if (review === 'pond') {
      this.player.sprite.setPosition(720, 2460);
    } else if (review === 'edge') {
      this.player.sprite.setPosition(40, 40);
    }
  }

  update(_timeMs: number, deltaMs: number): void {
    if (import.meta.env.DEV) {
      const readout = document.getElementById('performance-readout');
      if (readout) { readout.dataset.enemies = String(this.enemies.length); readout.dataset.pickups = String(this.xpOrbs.length); }
      const bossReadout = this.reviewControls?.querySelector('[data-boss-review]');
      if (bossReadout) {
        const { x, y } = this.player.position;
        const foes = this.enemies.filter(e => !e.isDead && !e.isBoss).length;
        const relics = this.chestSystem.drops.chests.filter(c => c.kind === 'boss').length;
        bossReadout.textContent = `Level ${this.gameManager.level} · Foes ${foes} · ${this.bossEncounterActive ? 'Boss active' : 'Woods open'} · Position ${Math.round(x)}, ${Math.round(y)} · Relics ${relics}`;
      }
    }
    const snapshot = this.gameManager.getHudSnapshot();
    if (!this.simulateBossSchedule) {
      snapshot.nextBossRemainingMs = undefined;
      snapshot.nextBossName = undefined;
    }
    const goldBalance = this.previewProfile?.gold ?? marketProgress.goldBalance;
    const runGold = this.finishedRunSettlement?.goldEarned ?? goldForRun(snapshot.level, this.gameManager.bonusGold, goldBalance);
    this.uiManager.update({ ...snapshot, dashCooldownRatio: this.dashCooldownRatio, goldBalance, runGold });
    this.updateTreasureHud();
    this.uiManager.setPauseButtonState(this.gameManager.state === 'Paused');

    this.setPresentationPaused(this.gameManager.state !== 'Playing' || Boolean(this.debugSpriteSheetMenu?.isOpen));
    if (this.debugSpriteSheetMenu?.isOpen) {
      return;
    }

    if (this.gameManager.state === 'GameOver') {
      this.aimReticle.setVisible(false);
      this.updateGameOver(deltaMs);
      return;
    }

    if (this.gameManager.state === 'Paused') {
      this.presentation.fadeHurtVignette(deltaMs);
      this.aimReticle.setVisible(false);
      this.showPausedOnce();
      return;
    }

    if (this.gameManager.state === 'LevelUpPaused') {
      this.presentation.fadeHurtVignette(deltaMs);
      this.aimReticle.setVisible(false);
      this.showLevelUpOnce();
      return;
    }

    this.levelUpDisplayed = false;
    this.pausedDisplayed = false;
    if (this.pendingAwakenings.length) this.celebrateAwakenings();
    if (this.awakeningSlowRemainingMs > 0) {
      const slowMs = Math.min(deltaMs, this.awakeningSlowRemainingMs);
      this.awakeningSlowRemainingMs -= slowMs;
      deltaMs -= slowMs * (1 - BALANCE.leveling.awakeningTimeScale);
    }
    this.gameManager.update(deltaMs);
    if (this.gameManager.state !== 'Playing') {
      this.setPresentationPaused(true);
      this.aimReticle.setVisible(false);
      this.showLevelUpOnce();
      return;
    }
    if (this.gameManager.consumeWakingReward()) {
      this.spawnFloatingNotice('Woods Awakened! +1 Reroll · +8 Gold', this.player.position);
      audioSystem.play('shrine');
      this.events.emit('presentation:level', this.player.position);
    }
    this.updateAimNotice(deltaMs);
    this.updateFloatingNotices(deltaMs);
    if (import.meta.env.DEV && this.reviewWalking) {
      this.reviewPathMs += deltaMs;
      const direction = Math.floor(this.reviewPathMs / 850) % 4;
      for (const [i, key] of [this.keys.d, this.keys.s, this.keys.a, this.keys.w].entries()) key.isDown = i === direction;
    } else if (import.meta.env.DEV && this.reviewPathMs) {
      for (const key of Object.values(this.keys)) key.isDown = false;
      this.reviewPathMs = 0;
    }
    this.player.update(deltaMs, this.readPlayerMoveInput());
    this.cosmetic.update(deltaMs, this.player.position, this.previewProfile?.equippedCosmetics ?? marketProgress.equippedCosmetics);
    if (this.simulateBossSchedule) this.spawnDueBoss();
    const activeBoss = this.gameManager.bossSchedule.activeBoss;
    const mainBossActive = activeBoss !== undefined && activeBoss !== 'chief';
    this.cameraController.update(this.player.position);
    this.rareRocks.update(deltaMs, this.player.position, !mainBossActive);
    const openedCache = this.treasures.update(this.gameManager.elapsedMs, this.gameManager.level, this.player.position,
      this.player.radius, this.enemies, this.combat.damage, amount => this.healFromTreasure(amount));
    if (openedCache && this.gameManager.openCache()) {
      this.setPresentationPaused(true);
      this.showLevelUpOnce();
      return;
    }
    const chest = this.chestSystem.update(deltaMs, this.player.position, this.gameManager);
    if (chest) {
      if (chest.carrier && this.treasures.revealCache(chest.position, this.player.position, this.player.radius)) {
        this.spawnFloatingNotice('Mothkeeper’s Pin · Follow the moth', chest.position, '#efcbff');
      }
      if (isInstantChest(chest)) {
        const choice = this.upgradeSystem.getInstantChestUpgrade(this.gameManager.playerStats);
        this.applyUpgrade(choice, true);
        this.uiManager.showChestUpgrade(choice);
      } else if (this.gameManager.state !== 'Playing') {
        this.setPresentationPaused(true);
        this.showLevelUpOnce();
        return;
      }
    }
    const healthBefore = this.gameManager.playerStats.health;
    this.squirrelChief.update(deltaMs, this.player.position, this.player.radius);
    this.oven.update(deltaMs, this.player.position, this.player.radius);
    this.stag.update(deltaMs, this.player.position, this.player.radius);
    this.buzzard.update(deltaMs, this.player.position, this.player.radius);
    this.king.update(deltaMs, this.player.position, this.player.radius);
    this.siltbeak.update(deltaMs, this.player.position, this.player.radius);
    // A lethal counter can end an encounter, so resolve it after the boss finishes its attack step.
    for (const { target, damage } of this.pendingBossParries) this.combat.damage(target, damage, 'briar-guard');
    this.pendingBossParries.length = 0;
    this.syncBattleMusic();
    if (this.gameManager.playerStats.health < healthBefore) this.notifyPlayerHit();
    if (this.gameManager.state !== 'Playing') return;
    if (this.victoryInMs > 0) {
      this.victoryInMs -= deltaMs;
      if (this.victoryInMs <= 0) {
        if (this.gameManager.pendingBossReward) this.victoryInMs = 1;
        else { this.showVictory(); return; }
      }
    }

    const difficulty = this.gameManager.getDifficultyMinutes();
    if (!this.reviewNoEnemies) {
      this.enemySpawner.update(deltaMs, this.player.position, this.cameras.main, this.enemies, difficulty, this.gameManager.level);
    }
    // Keep normal waves going, and give the main boss attacks room between timed set pieces.
    const allowTimedEvents = !this.reviewNoEnemies && !mainBossActive;
    this.runEvents.update(deltaMs, allowTimedEvents, this.gameManager.level, difficulty, this.player.position, this.cameras.main, this.enemies, this.enemySpawner);
    for (const reward of this.runEvents.consumeShrineRewards()) {
      const hpBefore = this.gameManager.playerStats.health;
      this.gameManager.grantShrineReward(reward);
      const healed = Math.max(0, Math.round(this.gameManager.playerStats.health - hpBefore));
      const parts: string[] = [];
      if (healed > 0) parts.push(`+${healed} HP`);
      parts.push('Frenzy!');
      if (reward.bonusGold > 0) parts.push(`+${reward.bonusGold} Gold`);
      this.spawnFloatingNotice(parts.join(' · '), this.player.position);
    }
    if (this.gameManager.state !== 'Playing') return;
    this.updateManualAim();
    const comboDamageMultiplier = this.gameManager.getComboDamageMultiplier();
    const dealPlayerDamage: DealDamage = (target, amount, source) =>
      this.combat.damage(target, amount * comboDamageMultiplier, source);
    const echoed = this.weaponSystem.update(
      deltaMs,
      this.player.position,
      this.gameManager.playerStats,
      this.enemies,
      this.projectiles,
      this.isManualAim ? this.getManualAimWorldPoint() : undefined,
      this.treasures.run.echoReady ? this.companionSystem.positions[0] : undefined,
      dealPlayerDamage
    );
    if (echoed) this.treasures.run.crystals = 0;
    this.player.setAim(this.manualAimEnabled ? this.manualAimAngle : this.weaponSystem.aimAngle);
    if (this.weaponSystem.consumeShot()) this.player.kickArm(this.weaponSystem.aimAngle);
    this.player.presentArm(deltaMs);

    this.abilities.update(deltaMs, this.player.position, this.enemies, this.xpOrbs, dealPlayerDamage);
    this.bossPowers.update(deltaMs, this.gameManager, this.player.position, this.enemies, dealPlayerDamage);
    for (const enemy of this.enemies) {
      const chase = this.treasures.targetFor(enemy, this.player.position);
      enemy.update(deltaMs, chase, difficulty);
      const throwVelocity = enemy.tryThrow(chase);
      if (throwVelocity) {
        this.acorns.push(new Acorn(this, enemy.position.x, enemy.position.y - 10, throwVelocity, { damage: enemy.acornDamage }));
      }
    }
    for (const acorn of this.acorns) {
      acorn.update(deltaMs);
      if (this.abilities.simulation.insideThornwall(acorn.position)) acorn.isDead = true;   // Thornwall stops thrown acorns
    }
    this.gameManager.playerStats.harvestBonus = this.abilities.simulation.harvestBonus;

    this.companionSystem.update(
      deltaMs,
      this.player.position,
      this.player.currentMovementDirection,
      this.enemies,
      this.combat.damage
    );

    for (const projectile of this.projectiles) {
      projectile.update(deltaMs);
    }

    const magnetMultiplier = this.gameManager.playerStats.xpMagnetRangeMultiplier ?? 1;
    for (const orb of this.xpOrbs) {
      orb.update(deltaMs, this.player.position, magnetMultiplier);
    }

    const healthBeforeCollision = this.gameManager.playerStats.health;
    this.collisionSystem.update(
      this.gameManager.elapsedMs,
      this.player,
      this.gameManager,
      this.enemies,
      this.projectiles,
      this.xpOrbs,
      this.combat.damage,
      this.acorns
    );
    if (this.gameManager.playerStats.health < healthBeforeCollision) this.notifyPlayerHit();
    if (this.gameManager.playerStats.health <= 0) return;
    const collectedCrystals = this.xpOrbs.filter(orb => orb.isCollected).length;
    this.abilities.simulation.noteCollected(collectedCrystals);
    this.treasures.run.noteCrystals(collectedCrystals);
    if (this.abilities.simulation.pendingHeal > 0) {
      const stats = this.gameManager.playerStats;
      stats.health = Math.min(stats.maxHealth, stats.health + this.abilities.simulation.pendingHeal);
      this.abilities.simulation.pendingHeal = 0;
    }
    if (this.gameManager.consumeBarkBurst()) this.livingBarkBurst();
    this.abilities.sync(this.player.position, this.gameManager.wardStatus, this.gameManager.wardLeaves);
    this.presentation.update(deltaMs);
    this.damageNumbers.update(deltaMs);
    this.compass.update(deltaMs, this.cameras.main, this.collectCompassTargets());
    const subjects = [this.player.position, ...this.enemies.map(e => e.position), ...this.xpOrbs.map(o => o.position)];
    subjects.push(...this.companionSystem.positions);
    subjects.push(...this.chestSystem.positions);
    subjects.push(...this.rareRocks.positions);
    if (this.treasures.cachePosition) subjects.push(this.treasures.cachePosition);
    this.scenerySystem.update(deltaMs, subjects);

    this.cleanupCombatObjects();
    if (import.meta.env.DEV && this.reviewKeepCrowdPickups) {
      while (this.xpOrbs.length < BALANCE.xp.maxOrbs) {
        const i = this.xpOrbs.length;
        this.xpOrbs.push(new XPOrb(this, 1600 + Math.cos(i * 2.4) * (220 + i % 20 * 12), 1600 + Math.sin(i * 2.4) * (220 + i % 20 * 12), 8));
      }
    }
  }

  private healFromTreasure(amount: number): void {
    const stats = this.gameManager.playerStats;
    const before = stats.health;
    stats.health = Math.min(stats.maxHealth, before + amount);
    if (stats.health > before) this.spawnFloatingNotice(`+${Math.ceil(stats.health - before)} HP`, this.player.position);
  }

  private updateTreasureHud(): void {
    const boss = this.gameManager.bossSchedule.activeBoss;
    if (boss === 'stag' && this.canOfferLegendary('borrowed-herd-banner')) {
      this.uiManager.setTreasureStatus(this.stag.legendaryChallengeComplete ? 'Herd dodged · Defeat Wonky'
        : 'Treasure challenge · Dodge a full herd charge');
      return;
    }
    if (boss === 'buzzard' && this.canOfferLegendary('autumn-hourglass')) {
      this.uiManager.setTreasureStatus(this.buzzard.legendaryChallengeComplete ? 'Dives dodged · Defeat King Frankie'
        : `Treasure challenge · Dodge dives ${this.buzzard.legendaryChallengeProgress}/2`);
      return;
    }
    const active = TREASURES.filter(treasure => this.treasures.run.has(treasure.id));
    if (active.length === 1) {
      const [treasure] = active;
      this.uiManager.setTreasureStatus(treasure.name, this.treasures.status(treasure.id, this.gameManager.elapsedMs));
    } else {
      this.uiManager.setTreasureStatus(active.length ? `${active.length} Treasures` : '',
        this.treasures.cachePosition ? 'Follow the moth' : '');
    }
  }

  private canOfferLegendary(id: TreasureId): boolean {
    return !this.awardedLegendaries.has(id) && !this.gameManager.playerStats.upgradeCounts[id];
  }

  /** Living Bark: the last leaf falling throws every nearby foe back and roots them. */
  private livingBarkBurst(): void {
    const bark = this.gameManager.bark;
    if (!bark) return;
    const { burstRange, knockback, rootMs, burstDamage } = bark;
    const origin = this.player.position;
    for (const enemy of this.enemies) {
      if (enemy.isDead) continue;
      const dx = enemy.position.x - origin.x, dy = enemy.position.y - origin.y;
      const d = Math.hypot(dx, dy);
      if (d > burstRange) continue;
      const push = d > 0 ? { x: dx / d, y: dy / d } : { x: 1, y: 0 };
      enemy.displace(push.x * knockback, push.y * knockback);
      enemy.root(rootMs);
      this.combat.damage(enemy, burstDamage, 'barkskin-ward');
    }
    this.events.emit('presentation:level', origin);
  }

  private killEnemy(enemy: CombatTarget): void {
    this.events.emit('presentation:defeat', enemy.position);
    this.abilities.simulation.noteKill(enemy.position);
    this.gameManager.recordKill();
    const schedule = this.gameManager.bossSchedule;
    const activeBoss = schedule.activeBoss;
    const bossId = activeBoss && enemy === this.bossSystem(activeBoss).boss ? activeBoss : undefined;
    if (bossId) {
      this.bossSystem(bossId).defeated();
      if (schedule.defeat(bossId, this.gameManager.elapsedMs)) {
        this.gameManager.bosses++;
        const candidate = bossId === 'stag' && this.stag.legendaryChallengeComplete ? 'borrowed-herd-banner'
          : bossId === 'buzzard' && this.buzzard.legendaryChallengeComplete ? 'autumn-hourglass' : undefined;
        const treasure = candidate && this.canOfferLegendary(candidate) ? candidate : undefined;
        if (treasure) this.awardedLegendaries.add(treasure);
        if (bossId === 'chief') {
          this.chestSystem.dropChest(enemy.position, undefined, undefined, true);
          this.gameManager.bonusGold += 3;
        } else if (this.upgradeSystem.getBossChoices(this.gameManager.playerStats).length > 0) {
          this.chestSystem.dropBoss(enemy.position, treasure);
        } else {
          this.chestSystem.dropChest(enemy.position, undefined, treasure, true);
        }
        if (bossId === 'king' && schedule.storyFinished && !this.gameManager.victorious) {
          this.gameManager.victorious = true;
          this.victoryInMs = 4000;   // let the celebration and relic chest land first
        }
      }
      this.syncBattleMusic();
      audioSystem.play('boss-defeat');
    }
    const creature = enemy instanceof EnemyController ? enemy : undefined;
    if (creature?.elite) this.chestSystem.dropChest(enemy.position, creature.featuredChestCarrier ? 'featured-hedgehog' : 'elite');
    if (bossId || creature?.elite || this.xpOrbs.length < BALANCE.xp.maxOrbs) {
      const xp = bossId === 'siltbeak' ? SILTBEAK.xp : bossId === 'king' ? KING.xp : bossId === 'buzzard' ? BUZZARD.xp
        : bossId === 'stag' ? STAG.xp : bossId === 'oven' ? OVEN.xp : bossId === 'chief' ? SQUIRREL_CHIEF.xp
        : creature?.xpValue ?? BALANCE.enemy.xpValue;
      this.xpOrbs.push(new XPOrb(this, enemy.position.x, enemy.position.y, xp));
    }
  }

  private bossSystem(id: BossId) {
    switch (id) {
      case 'chief': return this.squirrelChief;
      case 'oven': return this.oven;
      case 'stag': return this.stag;
      case 'buzzard': return this.buzzard;
      case 'king': return this.king;
      case 'siltbeak': return this.siltbeak;
    }
  }

  private spawnDueBoss(skipCountdown = false): void {
    const next = this.gameManager.startDueBoss(skipCountdown);
    if (!next) return;
    // A review can skip the gap before the previous boss's projectiles expire.
    for (const acorn of this.acorns) {
      if (acorn.damageSource === 'boss-direct') acorn.isDead = true;
    }
    this.bossSystem(next.id).spawnEncounter(this.player.position, this.enemies, next.healthMultiplier);
    if (next.id === 'stag' && this.canOfferLegendary('borrowed-herd-banner')) {
      this.runEvents.announce('Legendary challenge: dodge a full herd charge, then defeat Wonky');
    } else if (next.id === 'buzzard' && this.canOfferLegendary('autumn-hourglass')) {
      this.runEvents.announce('Legendary challenge: dodge two dives, then defeat King Frankie');
    }
    this.syncBattleMusic();
  }

  private get bossEncounterActive(): boolean {
    return this.enemies.some(enemy => enemy.isBoss && !enemy.isDead);
  }

  private syncBattleMusic(): void {
    const bossId = this.gameManager.bossSchedule.activeBoss;
    const boss = bossId ? this.bossSystem(bossId).boss : undefined;
    if (boss && !boss.isDead) {
      audioSystem.setMusicMode('boss', bossId);
      return;
    }
    if (this.bossEncounterActive) {
      audioSystem.setMusicMode('boss');
      return;
    }
    audioSystem.setMusicMode('woods');
    if (this.simulateBossSchedule) {
      const next = this.gameManager.bossSchedule.upcoming(this.gameManager.elapsedMs);
      if (next && next.remainingMs <= BOSS_MUSIC_PREFETCH_MS) audioSystem.prefetchMusic('boss', next.id);
    }
  }

  private hitBossAttack(damage: number, meleeAttacker?: CombatTarget): PlayerDefense | undefined {
    const defense = this.gameManager.damagePlayer(damage, meleeAttacker ? 'boss-melee' : 'boss-direct');
    if (defense?.kind === 'parry' && meleeAttacker) {
      const reach = swordReach(this.gameManager.playerStats) + meleeAttacker.radius;
      if (distanceSq(this.player.position, meleeAttacker.position) <= reach ** 2) {
        this.pendingBossParries.push({ target: meleeAttacker, damage: defense.counterDamage });
      }
    }
    return defense;
  }

  /** Apply a boss hit and knockback in world space. */
  private knockPlayer(damage: number, push: Vector2Like, distance: number, meleeAttacker?: CombatTarget): void {
    if (this.player.isDashing || this.gameManager.elapsedMs < this.rewindProtectionUntil) return;
    const rewindReady = this.treasures.run.rewindReady;
    if (this.hitBossAttack(damage, meleeAttacker)) return;
    if (rewindReady && !this.treasures.run.rewindReady) return;
    const { x, y } = this.player.position;
    this.player.sprite.setPosition(x + push.x * distance, y + push.y * distance);
  }

  /** Spread boss reinforcements around the player. */
  private summonAdds(variant: EnemyVariant, count: number, tint?: number): void {
    const center = this.player.position;
    const radius = 460;
    const offset = Math.random() * Math.PI * 2, minutes = this.gameManager.getDifficultyMinutes();
    for (let i = 0; i < count; i++) {
      const a = offset + i * Math.PI * 2 / count;
      const x = center.x + Math.cos(a) * radius, y = center.y + Math.sin(a) * radius;
      const add = new EnemyController(this, x, y, minutes, this.scenerySystem.navigation, undefined, variant, this.gameManager.level);
      if (tint !== undefined) add.setBaseTint(tint);
      this.enemies.push(add);
    }
  }

  private showVictory(): void {
    this.gameManager.pause('victory');
    this.pausedDisplayed = true;   // this overlay stands in for the pause menu
    this.uiManager.showVictory(
      () => this.resumeFromPause(),
      () => {
        audioSystem.play('ui-click');
        this.uiManager.hideOverlay();
        this.gameManager.finishRun();
      }
    );
  }

  private applyUpgrade(choice: UpgradeDefinition, instant = false): void {
    const game = this.gameManager;
    if (isBossAbility(choice.id)) this.upgradeSystem.applyBossUpgrade(choice, game);
    else this.upgradeSystem.applyUpgrade(choice, game.playerStats);
    const { id, rank } = choice;
    const milestone = isAbility(id) && (rank === AWAKENING_RANK || rank === ASCENSION_RANK);
    if (milestone) game.protectAwakening(id);
    this.abilities.sync(this.player.position, game.wardStatus, game.wardLeaves);
    if (milestone) {
      this.abilities.awaken(id);
      if (id === 'ricochet-charm') this.weaponSystem.readyVolley();
      this.pendingAwakenings.push(tierName(id, rank) ?? choice.title);
      if (instant) this.celebrateAwakenings();
    } else if (!instant) {
      audioSystem.play('upgrade-pick');
      if (game.pickNumber === game.pickCount && !this.pendingAwakenings.length) {
        this.events.emit('presentation:level', this.player.position);
      }
    }
  }

  // A pick early in a batch should shine when the player gets control back.
  private celebrateAwakenings(): void {
    audioSystem.play('awakening');
    this.presentation.celebrateAwakening(this.player.position);
    this.spawnFloatingNotice(this.pendingAwakenings.join(' · '), this.player.position);
    this.pendingAwakenings.length = 0;
    if (!reducedMotion()) this.awakeningSlowRemainingMs = BALANCE.leveling.awakeningSlowMs;
  }

  private showLevelUpOnce(): void {
    if (this.levelUpDisplayed) {
      return;
    }

    this.levelUpDisplayed = true;
    if (this.gameManager.choosingCache) {
      this.uiManager.showTreasureCache(gold => {
        if (gold) {
          this.gameManager.bonusGold += TREASURE_EFFECTS.moth.gold;
          this.spawnFloatingNotice(`+${TREASURE_EFFECTS.moth.gold} Gold`, this.player.position);
        } else {
          this.healFromTreasure(TREASURE_EFFECTS.moth.heal);
        }
        audioSystem.play('shrine');
        this.levelUpDisplayed = false;
        this.gameManager.resumeAfterUpgrade();
      });
      return;
    }
    const chestTreasure = this.gameManager.upgradeTreasure;
    const stats = this.gameManager.playerStats;
    const bossReward = this.gameManager.upgradeSource === 'boss';
    const bossChoices = bossReward ? this.upgradeSystem.getBossChoices(stats, chestTreasure) : [];
    const useBossChoices = bossReward && bossChoices.length > 0;
    const source = useBossChoices ? 'boss' : (bossReward ? 'chest' : this.gameManager.upgradeSource);
    const choices = useBossChoices
      ? bossChoices
      : (this.reviewChoices ?? this.upgradeSystem.getChoices(stats, chestTreasure, source));
    this.reviewChoices = undefined;
    if (choices.length === 0) {
      this.levelUpDisplayed = false;
      this.gameManager.resumeAfterUpgrade();
      return;
    }
    if (!this.practiceRun && chestTreasure && choices.some(choice => choice.id === chestTreasure)) {
      marketProgress.discoverTreasure(chestTreasure);
    }
    const grewTo = source === 'level' ? this.gameManager.consumeCompanionGrowth() : undefined;
    const growth = grewTo === AWAKENING_RANK ? 'awakened at' : grewTo === MAX_COMPANION_RANK ? 'ascended at' : 'grew to';
    const note = grewTo
      ? `${COMPANION_NAMES[stats.companionId]} ${growth} rank ${grewTo}/${MAX_COMPANION_RANK} — ${describeCompanionRank(stats.companionId, grewTo, stats)}.`
      : undefined;
    this.uiManager.showLevelUp(
      choices,
      (choice) => {
        this.applyUpgrade(choice);
        this.levelUpDisplayed = false;
        this.gameManager.resumeAfterUpgrade();
      },
      source,
      note,
      {
        pickNumber: this.gameManager.pickNumber,
        pickCount: this.gameManager.pickCount,
        rerollsRemaining: useBossChoices ? 0 : this.gameManager.rerollsRemaining,
        onReroll: useBossChoices
          ? undefined
          : () => {
              if (!this.gameManager.consumeReroll()) return undefined;
              audioSystem.play('ui-click');
              return this.upgradeSystem.getChoices(stats, chestTreasure, source);
            },
        onSkip: () => {
          audioSystem.play('ui-click');
          this.gameManager.skipUpgradeForBonus();
          this.abilities.sync(this.player.position, this.gameManager.wardStatus, this.gameManager.wardLeaves);
          this.levelUpDisplayed = false;
        }
      }
    );
  }

  private showPausedOnce(): void {
    if (this.pausedDisplayed) {
      return;
    }

    this.pausedDisplayed = true;
    this.uiManager.showPaused(() => this.resumeFromPause(), () => {
      if (this.gameManager.state !== 'Paused') return;
      audioSystem.play('ui-click');
      this.settleRun();
      this.scene.start('StartScene', { skipReview: true });
    });
  }

  private togglePause(): void {
    if (this.debugSpriteSheetMenu?.isOpen) {
      return;
    }

    if (this.gameManager.state === 'GameOver' || this.gameManager.state === 'LevelUpPaused' || this.gameManager.victoryChoicePending) {
      return;
    }

    if (this.gameManager.state === 'Paused') {
      this.resumeFromPause();
      return;
    }

    this.gameManager.pause();
    audioSystem.play('ui-click');
  }

  private resumeFromPause(): void {
    audioSystem.play('ui-click');
    this.gameManager.resume();
    this.pausedDisplayed = false;
    this.uiManager.hideOverlay();
  }

  private handleEscapePressed(): void {
    if (this.debugSpriteSheetMenu?.isOpen) {
      this.debugSpriteSheetMenu.close();
      return;
    }

    this.togglePause();
  }

  private settleRun(): RunSettlementResult | null {
    const game = this.gameManager;
    return this.practiceRun ? null : marketProgress.settleRun(game.runId, game.level, game.bonusGold, game);
  }

  private updateGameOver(deltaMs: number): void {
    if (this.gameOverDisplayed) {
      this.presentation.fadeHurtVignette(deltaMs);
      return;
    }

    if (this.finishedRunSettlement === undefined) {
      audioSystem.setMusicMode('woods');
      this.finishedRunSettlement = this.settleRun();
    }
    if (this.gameManager.playerStats.health <= 0) {
      const fallen = this.player.updateDeath(deltaMs);
      this.presentation.update(deltaMs);
      if (!fallen) return;
    }
    this.gameOverDisplayed = true;
    const settlement = this.finishedRunSettlement;
    this.uiManager.showGameOver(
      () => {
        audioSystem.play('ui-click');
        const preview = this.previewProfile;
        this.scene.restart({
          characterId: this.selectedCharacter.id, weaponId: this.selectedWeaponId, skipReview: true,
          previewProfile: preview && { ...preview, newnan: { ...preview.newnan, meal: null } }
        });
      },
      () => {
        audioSystem.play('ui-click');
        this.scene.start('StartScene', { skipReview: true });
      },
      settlement ? {
        earned: settlement.goldEarned,
        clubXpEarned: settlement.status === 'awarded'
          ? clubXpForRun(this.gameManager.level, this.gameManager.kills, this.gameManager.bosses) : 0,
        profile: marketProgress.profile,
        balance: settlement.balance,
        saved: settlement.saved,
        onVisit: () => {
          audioSystem.play('ui-click');
          this.scene.start('BootScene', {
            target: 'MarketScene',
            sceneData: { characterId: this.selectedCharacter.id, weaponId: this.selectedWeaponId }
          });
        }
      } : undefined,
      this.gameManager.getDamageBreakdown()
    );
  }

  private setPresentationPaused(paused: boolean): void {
    if (paused === this.visualsPaused) return;
    this.visualsPaused = paused;
    if (paused) this.anims.pauseAll(); else this.anims.resumeAll();
  }

  private cleanupCombatObjects(): void {
    const player = this.player.position;
    const camera = this.cameras.main;
    // Keep several screens of combat around the player so a long walk frees up spawn and XP slots.
    const keepDistanceSq = Math.max(2800, Math.hypot(camera.width, camera.height) / (2 * camera.zoom) + 1200) ** 2;
    this.enemies = this.enemies.filter(enemy => {
      if (!enemy.isDead && (enemy.isBoss || distanceSq(player, enemy.position) <= keepDistanceSq * (enemy.elite ? 4 : 1))) return true;
      enemy.destroy();
      this.combat.release(enemy.id);
      return false;
    });
    for (const projectile of this.projectiles) {
      if (projectile.isDead) {
        projectile.destroy();
      }
    }
    this.projectiles = this.projectiles.filter((projectile) => !projectile.isDead);
    for (const acorn of this.acorns) if (acorn.isDead) acorn.destroy();
    this.acorns = this.acorns.filter(acorn => !acorn.isDead);

    this.xpOrbs = this.xpOrbs.filter(orb => {
      if (!orb.isCollected && distanceSq(player, orb.position) <= keepDistanceSq) return true;
      orb.destroy();
      return false;
    });
  }

  get dashCooldownRatio(): number {
    return this.player?.dashCooldownRatio ?? 0;
  }

  get isDashing(): boolean {
    return this.player?.isDashing ?? false;
  }

  get isManualAim(): boolean {
    return this.manualAimEnabled;
  }

  getManualAimWorldPoint(): Vector2Like | undefined {
    return this.manualAimEnabled && this.manualAimWorldPoint
      ? { ...this.manualAimWorldPoint }
      : undefined;
  }

  getManualAimAngle(): number | undefined {
    return this.manualAimEnabled ? this.manualAimAngle : undefined;
  }

  triggerDash(): boolean {
    if (this.gameManager.state !== 'Playing' || this.debugSpriteSheetMenu?.isOpen) return false;
    const move = this.readDirectionVector();
    return this.player.tryDash(move.x !== 0 || move.y !== 0 ? move : undefined);
  }

  toggleManualAim(): boolean {
    this.manualAimEnabled = !this.manualAimEnabled;
    this.updateManualAim();
    this.uiManager?.setAimMode(this.manualAimEnabled);
    audioSystem.play('ui-click');
    this.aimNoticeMs = 1300;
    this.aimNotice
      ?.setText(this.manualAimEnabled ? 'Manual Aim: ON' : 'Auto Aim')
      .setPosition(this.scale.width * 0.5, 92)
      .setAlpha(1)
      .setVisible(true);
    return this.manualAimEnabled;
  }

  private readDirectionVector(pad = this.readGamepadInput()): Vector2Like {
    const touch = this.uiManager?.getTouchMoveVector() ?? { x: 0, y: 0 };
    const kx = Number(this.keys.d.isDown || this.keys.right.isDown)
      - Number(this.keys.a.isDown || this.keys.left.isDown);
    const ky = Number(this.keys.s.isDown || this.keys.down.isDown)
      - Number(this.keys.w.isDown || this.keys.up.isDown);
    const kMag = Math.hypot(kx, ky);
    const keyX = kMag > 0 ? kx / kMag : 0;
    const keyY = kMag > 0 ? ky / kMag : 0;
    const x = keyX + pad.x + touch.x;
    const y = keyY + pad.y + touch.y;
    const total = Math.hypot(x, y);
    return total > 1 ? { x: x / total, y: y / total } : { x, y };
  }

  private readPlayerMoveInput(): PlayerMoveInput {
    const pad = this.readGamepadInput();
    const padDashJustPressed = pad.dashDown && !this.gamepadDashHeld;
    this.gamepadDashHeld = pad.dashDown;
    const keyDashJustPressed = Phaser.Input.Keyboard.JustDown(this.keys.shift);
    const dir = this.readDirectionVector(pad);
    return {
      x: dir.x,
      y: dir.y,
      dash: keyDashJustPressed || padDashJustPressed
    };
  }

  private readGamepadInput(): { x: number; y: number; dashDown: boolean } {
    let rawX = 0;
    let rawY = 0;
    let dashDown = false;

    const phaserPads = this.input.gamepad?.gamepads ?? [];
    for (const pad of phaserPads) {
      if (!pad || !pad.connected) continue;
      rawX += pad.leftStick.x + Number(pad.right) - Number(pad.left);
      rawY += pad.leftStick.y + Number(pad.down) - Number(pad.up);
      if (pad.A || pad.B || pad.isButtonDown(0) || pad.isButtonDown(1)) dashDown = true;
    }

    if (
      rawX === 0 &&
      rawY === 0 &&
      !dashDown &&
      !this.browserGamepadBlocked &&
      typeof navigator !== 'undefined' &&
      typeof navigator.getGamepads === 'function'
    ) {
      try {
        for (const pad of navigator.getGamepads()) {
          if (!pad || !pad.connected) continue;
          const ax = pad.axes[0] ?? 0;
          const ay = pad.axes[1] ?? 0;
          const dpadX = Number(Boolean(pad.buttons[15]?.pressed)) - Number(Boolean(pad.buttons[14]?.pressed));
          const dpadY = Number(Boolean(pad.buttons[13]?.pressed)) - Number(Boolean(pad.buttons[12]?.pressed));
          rawX += ax + dpadX;
          rawY += ay + dpadY;
          if (pad.buttons[0]?.pressed || pad.buttons[1]?.pressed) dashDown = true;
        }
      } catch (error) {
        if (!(error instanceof DOMException) || error.name !== 'SecurityError') throw error;
        this.browserGamepadBlocked = true;
      }
    }

    const mag = Math.hypot(rawX, rawY);
    if (mag < 0.2) return { x: 0, y: 0, dashDown };
    const scaled = Math.min(1, (mag - 0.2) / 0.8);
    return { x: (rawX / mag) * scaled, y: (rawY / mag) * scaled, dashDown };
  }

  private updateManualAim(): void {
    if (!this.manualAimEnabled) {
      this.aimReticle.setVisible(false);
      this.manualAimWorldPoint = undefined;
      return;
    }

    const pointer = this.input.activePointer;
    const camera = this.cameras.main;
    const sx = pointer ? pointer.x : camera.width * 0.5;
    const sy = pointer ? pointer.y : camera.height * 0.5;
    const world = camera.getWorldPoint(sx, sy);
    this.manualAimWorldPoint = { x: world.x, y: world.y };
    const dx = world.x - this.player.position.x;
    const dy = world.y - this.player.position.y;
    if (dx !== 0 || dy !== 0) {
      this.manualAimAngle = Math.atan2(dy, dx);
    }
    this.aimReticle
      .setPosition(world.x, world.y)
      .setRotation(reducedMotion() ? 0 : this.gameManager.elapsedMs * 0.0008)
      .setVisible(this.gameManager.state === 'Playing');
  }

  private updateAimNotice(deltaMs: number): void {
    if (!this.aimNotice || this.aimNoticeMs <= 0) return;
    this.aimNoticeMs = Math.max(0, this.aimNoticeMs - deltaMs);
    if (this.aimNoticeMs <= 0) {
      this.aimNotice.setVisible(false);
      return;
    }
    this.aimNotice
      .setPosition(this.scale.width * 0.5, 92)
      .setAlpha(this.aimNoticeMs < 350 ? this.aimNoticeMs / 350 : 1)
      .setVisible(true);
  }

  private notifyPlayerHit(): void {
    this.events.emit('presentation:hit', this.player.sprite);
    this.events.emit('presentation:player-hit');
    this.player.triggerHitBlink(BALANCE.player.contactInvulnerabilityMs);
  }

  private spawnFloatingNotice(label: string, position: Vector2Like, color = '#ffe59c'): void {
    const startY = position.y - 36;
    const text = this.add
      .text(position.x, startY, label, {
        fontFamily: 'Georgia, "Times New Roman", serif',
        fontSize: '14px',
        fontStyle: 'bold',
        color,
        stroke: '#231409',
        strokeThickness: 4
      })
      .setDepth(34)
      .setOrigin(0.5, 0.5);
    this.floatingNotices.push({ text, ageMs: 0, lifeMs: 1400, startY });
  }

  private updateFloatingNotices(deltaMs: number): void {
    if (this.floatingNotices.length === 0) return;
    const calm = reducedMotion();
    this.floatingNotices = this.floatingNotices.filter((entry) => {
      entry.ageMs += deltaMs;
      if (entry.ageMs >= entry.lifeMs) {
        entry.text.destroy();
        return false;
      }
      const progress = entry.ageMs / entry.lifeMs;
      if (!calm) {
        entry.text.setY(entry.startY - progress * 28);
      }
      entry.text.setAlpha(progress > 0.65 ? Math.max(0, 1 - (progress - 0.65) / 0.35) : 1);
      return true;
    });
  }

  private collectCompassTargets(): CompassTarget[] {
    const targets: CompassTarget[] = [];
    for (const chest of this.chestSystem.drops.chests) {
      targets.push({
        x: chest.position.x,
        y: chest.position.y,
        kind: chest.kind === 'boss' ? 'relic' : 'chest'
      });
    }
    for (const shrine of this.runEvents.activeShrines) {
      targets.push({ x: shrine.position.x, y: shrine.position.y, kind: 'shrine' });
    }
    for (const rock of this.rareRocks.positions) {
      targets.push({ x: rock.x, y: rock.y, kind: 'rock' });
    }
    if (this.treasures.cachePosition) targets.push({ ...this.treasures.cachePosition, kind: 'chest' });
    for (const enemy of this.enemies) {
      if (enemy.isDead || (!enemy.elite && !enemy.isBoss)) continue;
      targets.push({ ...enemy.position, kind: enemy.isBoss ? 'boss' : 'elite' });
    }
    return targets;
  }

  private createAimReticle(): Phaser.GameObjects.Graphics {
    const g = this.add.graphics().setDepth(33).setVisible(false);
    g.lineStyle(3.5, 0x231409, 0.85).strokeCircle(0, 0, 12);
    g.lineStyle(1.75, 0xf6e6b8, 0.95).strokeCircle(0, 0, 12);
    for (const [x1, y1, x2, y2] of [
      [-17, 0, -9, 0],
      [9, 0, 17, 0],
      [0, -17, 0, -9],
      [0, 9, 0, 17]
    ]) {
      g.lineStyle(3.5, 0x231409, 0.85).lineBetween(x1, y1, x2, y2);
      g.lineStyle(1.75, 0xf6e6b8, 0.95).lineBetween(x1, y1, x2, y2);
    }
    g.fillStyle(0xf6e6b8, 0.95).fillCircle(0, 0, 2.2);
    return g;
  }

  private destroyRunObjects(): void {
    this.reviewControls?.remove(); this.reviewControls = undefined;
    this.anims.resumeAll();
    this.input.keyboard?.off('keydown-ESC', this.handleEscape);
    window.removeEventListener('keydown', this.handleSpaceDash);
    this.input.keyboard?.off('keydown-F10', this.finishReviewRun);
    this.input.off('pointerdown', this.handlePointerDown);
    this.events.off('presentation:dash', this.handleDash);
    for (const notice of this.floatingNotices) {
      notice.text.destroy();
    }
    this.floatingNotices = [];
    this.debugSpriteSheetMenu?.destroy();
    this.uiManager?.destroy();
    this.companionSystem?.destroy();
    this.chestSystem?.destroy();
    this.rareRocks?.destroy();
    this.treasures?.destroy();
    this.bossPowers?.destroy();
    this.abilities?.destroy();
    this.squirrelChief?.destroy();
    this.oven?.destroy();
    this.stag?.destroy();
    this.buzzard?.destroy();
    this.king?.destroy();
    this.siltbeak?.destroy();
    this.runEvents?.destroy();
    this.player?.destroy();
    this.aimReticle?.destroy();
    this.aimNotice?.destroy();
    for (const enemy of this.enemies) {
      enemy.destroy();
    }
    for (const projectile of this.projectiles) {
      projectile.destroy();
    }
    for (const orb of this.xpOrbs) {
      orb.destroy();
    }
    for (const acorn of this.acorns) {
      acorn.destroy();
    }
    this.enemies = [];
    this.projectiles = [];
    this.xpOrbs = [];
    this.acorns = [];
    this.damageNumbers?.destroy();
    this.compass?.destroy();
    this.presentation?.destroy();
  }
}
