import { BALANCE } from '../config/balance';
import { isBossAbility } from '../config/bossAbilities';
import { displayDamage } from '../config/combatDisplay';
import { ownedUpgrades, upgradeRank, upgradeName, upgradeBenefit, upgradePreview, upgradeSummary, upgradeChanges, isAbility, isRanked, upgradeMaxRank } from '../core/UpgradeProgress';
import type { GameManager } from '../core/GameManager';
import { activeTownItems, claimableBadges, type MarketProfile } from '../core/MarketProgress';
import { newnanArt } from './newnanArt';
import { ornamentArt } from './ornamentArt';
import { garmentArt } from './garmentArt';
import { achievements } from '../core/Achievements';
import { BADGES } from '../config/newnan';
import type { HudSnapshot, UpgradeDefinition, UpgradeId, UpgradeSource } from '../core/types';
import type { PlayerCharacterDefinition } from '../config/playerCharacters';
import { getTreasure, TREASURE_EFFECTS, type TreasureRarity } from '../config/treasures';
import { formatTime } from '../utils/math';
import { icon, UPGRADE_ICONS } from './icons';
import { ABILITY_IDS, ABILITY_NAMES, ASCENSION_RANK, AWAKENING_RANK, describeAbility, MAX_ABILITY_RANK, tierName } from '../config/abilities';
import { CROSSBOW_STAT_UPGRADES, WEAPON_STAT_UPGRADES, WEAPONS } from '../config/weapons';
import { COMPANION_NAMES, MAX_COMPANION_RANK, describeCompanionRank, levelForCompanionRank } from '../config/companions';
import { createAudioSettings, type AudioSettingsController } from './AudioSettings';

export interface HudUiOptions {
  initialProfile?: MarketProfile;
  audioSettings?: AudioSettingsController;
  onToggleMute?: () => boolean;
  onToggleAimMode?: () => boolean;
  onDash?: () => void;
  initialMuted?: boolean;
  initialManualAim?: boolean;
}

interface MarketRunSummary {
  earned: number;
  balance: number;
  saved: boolean;
  clubXpEarned: number;
  profile: MarketProfile;
  onVisit: () => void;
}

export interface LevelUpActions {
  /** One-based position within a group of levels earned together. */
  pickNumber?: number;
  pickCount?: number;
  rerollsRemaining?: number;
  onReroll?: () => UpgradeDefinition[] | undefined;
  onSkip?: () => void;
}

interface UpgradeReceipt {
  html: string;
  kind: 'standard' | 'ascension' | 'chest';
}

export interface DamageBreakdownItem {
  id: string;
  label: string;
  damage: number;
}

const TOUCH_DEADZONE_PX = 4;
const goldFormat = new Intl.NumberFormat();
// Left-to-right order in upgrade-pixel-icons.png.
const UPGRADE_PIXEL_ICONS = [
  'star', 'chest', 'crownfire', 'stormcall', 'phoenix', 'ricochet', 'firefly', 'roots',
  'mushroom', 'acorn', 'shield', 'magnet', 'ribbon', 'shout', 'spin', 'spell', 'clock',
  'boot', 'heart', 'split', 'bolt', 'boomerang', 'lantern', 'shrine', 'leaf', 'reroll'
];

function upgradePixelIcon(name: string): string {
  const index = UPGRADE_PIXEL_ICONS.indexOf(name);
  if (index < 0) return `<span class="upgrade-vector-icon">${icon(name)}</span>`;
  return `<span class="upgrade-pixel-icon" aria-hidden="true" style="--icon-index:${index}"></span>`;
}

function treasureLabel(rarity: TreasureRarity): string {
  return `${rarity[0].toUpperCase()}${rarity.slice(1)} treasure`;
}

export class UIManager {
  private readonly root: HTMLElement;
  private readonly gameUi: HTMLElement;
  private readonly healthFill: HTMLElement;
  private readonly xpFill: HTMLElement;
  private readonly healthValue: HTMLElement;
  private readonly xpValue: HTMLElement;
  private readonly level: HTMLElement;
  private readonly time: HTMLElement;
  private readonly kills: HTMLElement;
  private readonly goldTotal: HTMLElement;
  private readonly goldRun: HTMLElement;
  private readonly pauseButton: HTMLButtonElement;
  private readonly muteButton: HTMLButtonElement;
  private readonly aimButton: HTMLButtonElement;
  private readonly statusStrip: HTMLElement;
  private readonly dashPill: HTMLButtonElement;
  private readonly wardPill: HTMLElement;
  private readonly shoutPill: HTMLElement;
  private readonly harvestPill: HTMLElement;
  private readonly bossMilestonePill: HTMLElement;
  private readonly wakingPill: HTMLElement;
  private readonly comboPill: HTMLElement;
  private readonly treasurePill: HTMLElement;
  private readonly touchControls: HTMLElement;
  private readonly joystickEl: HTMLElement;
  private readonly joystickBase: HTMLElement;
  private readonly joystickKnob: HTMLElement;
  private readonly touchDashButton: HTMLButtonElement;
  private readonly touchDashCooldown: HTMLElement;
  private overlay?: HTMLElement;
  private previousFocus?: HTMLElement;
  private lastBatchPick?: { time: number; x: number; y: number };
  private buildFingerprint = '';
  private lastStatusFingerprint = '';
  private treasureLabel = '';
  private treasureDetail = '';
  private receiptUntil = 0;
  private readonly receiptQueue: UpgradeReceipt[] = [];
  private lastSnapshot = '';
  private muted: boolean;
  private manualAim: boolean;
  private touchEnabled = false;
  private touchVector = { x: 0, y: 0 };
  private activePointerId: number | null = null;
  private activeTouchId: number | null = null;
  private suppressDashClick = false;

  private readonly onKey = (event: KeyboardEvent) => {
    if (event.key !== 'Tab' && this.isTextInput(event.target)) return;
    const noMods = !event.ctrlKey && !event.metaKey && !event.altKey;
    if (noMods && !event.repeat && (event.key === 'm' || event.key === 'M')) {
      event.preventDefault();
      this.toggleMute();
      return;
    }
    if (!this.overlay) {
      if (noMods && !event.repeat && (event.key === 'f' || event.key === 'F') && this.gameManager.state === 'Playing') {
        event.preventDefault();
        this.toggleAimMode();
      }
      return;
    }
    if (event.key !== 'Tab') return;
    const controls = this.overlay.querySelectorAll<HTMLElement>('button:not(:disabled),input[type="range"]:not(:disabled),[tabindex="0"]');
    const first = controls[0], last = controls[controls.length - 1];
    if (!first) return;
    const upgradePanel = this.overlay.querySelector('.upgrade-panel');
    if (event.shiftKey && (document.activeElement === first || (upgradePanel && document.activeElement === upgradePanel))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  private readonly onFirstTouch = () => {
    this.enableTouchControls();
  };

  private readonly onFirstTouchPointer = (event: PointerEvent) => {
    if (event.pointerType === 'touch') this.enableTouchControls();
  };

  private readonly onJoystickPointerDown = (event: PointerEvent) => {
    if (this.activeTouchId !== null || this.activePointerId !== null) return;
    if (event.button && event.button !== 0) return;
    if (event.pointerType === 'touch') this.enableTouchControls();
    this.activePointerId = event.pointerId;
    if (event.cancelable) event.preventDefault();
    this.updateJoystickFromPoint(event.clientX, event.clientY);
  };

  private readonly onPointerMove = (event: PointerEvent) => {
    if (this.activePointerId === null || event.pointerId !== this.activePointerId) return;
    if (event.cancelable) event.preventDefault();
    this.updateJoystickFromPoint(event.clientX, event.clientY);
  };

  private readonly onPointerEnd = (event: PointerEvent) => {
    if (this.activePointerId === null || event.pointerId !== this.activePointerId) return;
    this.resetJoystick();
  };

  private readonly onJoystickTouchStart = (event: TouchEvent) => {
    this.enableTouchControls();
    if (this.activePointerId !== null || this.activeTouchId !== null) return;
    const touch = event.changedTouches?.[0];
    if (!touch) return;
    this.activeTouchId = touch.identifier;
    if (event.cancelable) event.preventDefault();
    this.updateJoystickFromPoint(touch.clientX, touch.clientY);
  };

  private readonly onTouchMove = (event: TouchEvent) => {
    if (this.activeTouchId === null) return;
    const touch = this.findTouch(event.changedTouches, this.activeTouchId) ?? this.findTouch(event.touches, this.activeTouchId);
    if (!touch) return;
    if (event.cancelable) event.preventDefault();
    this.updateJoystickFromPoint(touch.clientX, touch.clientY);
  };

  private readonly onTouchEnd = (event: TouchEvent) => {
    if (this.activeTouchId === null) return;
    const touch = this.findTouch(event.changedTouches, this.activeTouchId);
    if (!touch) return;
    this.resetJoystick();
  };

  private readonly onWindowBlur = () => {
    this.resetJoystick();
  };

  constructor(
    private readonly gameManager: GameManager,
    onTogglePause: () => void,
    character: PlayerCharacterDefinition,
    portrait: string,
    private readonly companionPortrait: string,
    private readonly options?: HudUiOptions
  ) {
    this.muted = Boolean(options?.initialMuted);
    this.manualAim = Boolean(options?.initialManualAim);
    this.root = document.getElementById('ui-root')!;
    // Three quiet corners: the wanderer (with companion) top left, the clock top centre, quick controls
    // top right, unobtrusive status pills under the hero card, and a slim experience bar along the bottom.
    this.root.innerHTML = `
      <div class="game-ui">
        <section class="hero-card" aria-label="${character.name} health">
          <div class="hud-portrait"><img src="${portrait}" alt=""><span class="level-seal">1</span></div>
          <div class="hero-info">
            <div class="health-heading"><strong>${character.name}</strong><span class="health-value"></span></div>
            <div class="health-track" role="progressbar" aria-label="Health" aria-valuemin="0"><div class="health-fill"></div></div>
            <div class="companion-badge"><img src="${this.companionPortrait}" alt="">
              <span class="companion-caption"><span class="companion-name"></span> <span class="companion-rank"></span></span>
              <span class="companion-pips" aria-hidden="true"></span><span class="companion-detail visually-hidden"></span></div>
          </div>
        </section>
        <div class="status-strip" aria-label="Active effects and cooldowns" hidden>
          <button class="status-pill dash-pill" type="button" hidden></button>
          <div class="status-pill ward-pill" hidden></div>
          <div class="status-pill buff-pill shout-pill" hidden></div>
          <div class="status-pill buff-pill harvest-pill" hidden></div>
          <div class="status-pill boss-milestone-pill" role="timer" hidden></div>
          <div class="status-pill waking-pill" hidden></div>
          <div class="status-pill combo-pill" hidden></div>
          <div class="status-pill treasure-pill" hidden></div>
        </div>
        <div class="hud-top-right">
          <div class="hud-actions">
            <div class="hud-gold" role="group" aria-label="Gold">${icon('gold')}
              <span><small>Total</small><strong class="hud-gold-total">0</strong></span>
              <span><small>This run</small><strong class="hud-gold-run">0</strong></span>
            </div>
            <div class="hud-controls">
              <button class="hud-icon-button aim-button" type="button" aria-pressed="${this.manualAim}"></button>
              <button class="hud-icon-button mute-button" type="button" aria-pressed="${this.muted}"></button>
              <button class="pause-button" type="button" aria-label="Pause game" title="Pause (Esc)">${icon('pause')}<span class="visually-hidden">Pause</span></button>
            </div>
          </div>
          <div class="run-stats"><span class="time-stat" aria-label="Time in the woods">${icon('clock')}<b>0:00</b></span><span class="kill-stat" aria-label="Foes defeated">${icon('leaf')}<b>0</b></span></div>
        </div>
        <div class="xp-hud"><div class="xp-track" role="progressbar" aria-label="Experience" aria-valuemin="0"><div class="xp-fill"></div></div><span class="xp-value"></span></div>
        <div class="upgrade-receipt" role="status" hidden></div>
        <div class="touch-controls" hidden>
          <div class="touch-joystick" aria-label="Movement joystick">
            <div class="joystick-base"><div class="joystick-knob"></div></div>
          </div>
          <button class="touch-dash-button" type="button" aria-label="Dash">${icon('dash')}<span>Dash</span><i class="touch-dash-cooldown"></i></button>
        </div>
      </div>`;
    this.gameUi = this.query('.game-ui');
    this.healthFill = this.query('.health-fill'); this.xpFill = this.query('.xp-fill');
    this.healthValue = this.query('.health-value'); this.xpValue = this.query('.xp-value');
    this.level = this.query('.level-seal'); this.time = this.query('.time-stat b'); this.kills = this.query('.kill-stat b');
    this.goldTotal = this.query('.hud-gold-total'); this.goldRun = this.query('.hud-gold-run');
    this.pauseButton = this.query<HTMLButtonElement>('.pause-button');
    this.muteButton = this.query<HTMLButtonElement>('.mute-button');
    this.aimButton = this.query<HTMLButtonElement>('.aim-button');
    this.statusStrip = this.query('.status-strip');
    this.dashPill = this.query<HTMLButtonElement>('.dash-pill');
    this.wardPill = this.query('.ward-pill');
    this.shoutPill = this.query('.shout-pill');
    this.harvestPill = this.query('.harvest-pill');
    this.bossMilestonePill = this.query('.boss-milestone-pill');
    this.wakingPill = this.query('.waking-pill');
    this.comboPill = this.query('.combo-pill');
    this.treasurePill = this.query('.treasure-pill');
    this.touchControls = this.query('.touch-controls');
    this.joystickEl = this.query('.touch-joystick');
    this.joystickBase = this.query('.joystick-base');
    this.joystickKnob = this.query('.joystick-knob');
    this.touchDashButton = this.query<HTMLButtonElement>('.touch-dash-button');
    this.touchDashCooldown = this.query('.touch-dash-cooldown');

    this.syncMuteButton();
    this.syncAimButton();

    this.pauseButton.addEventListener('click', (event) => {
      if (event.detail > 0) this.pauseButton.blur();
      onTogglePause();
    });
    this.muteButton.addEventListener('click', (event) => {
      if (event.detail > 0) this.muteButton.blur();
      this.toggleMute();
    });
    this.aimButton.addEventListener('click', (event) => {
      if (event.detail > 0) this.aimButton.blur();
      this.toggleAimMode();
    });
    this.dashPill.addEventListener('click', (event) => {
      if (event.detail > 0) this.dashPill.blur();
      this.triggerDash();
    });
    this.touchDashButton.addEventListener('pointerdown', (event) => {
      if (event.button && event.button !== 0) return;
      if (event.pointerType === 'touch') this.enableTouchControls();
      if (event.cancelable) event.preventDefault();
      this.suppressDashClick = true;
      this.triggerDash();
    });
    this.touchDashButton.addEventListener('touchstart', (event) => {
      this.enableTouchControls();
      if (this.suppressDashClick) return;
      if (event.cancelable) event.preventDefault();
      this.suppressDashClick = true;
      this.triggerDash();
    }, { passive: false });
    this.touchDashButton.addEventListener('click', (event) => {
      if (event.detail > 0) this.touchDashButton.blur();
      if (this.suppressDashClick) { this.suppressDashClick = false; return; }
      this.triggerDash();
    });

    this.joystickBase.addEventListener('pointerdown', this.onJoystickPointerDown);
    this.joystickBase.addEventListener('touchstart', this.onJoystickTouchStart, { passive: false });

    const coarsePointer = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: coarse)').matches
      : false;
    if (coarsePointer) {
      this.enableTouchControls();
    } else {
      this.gameUi.addEventListener('touchstart', this.onFirstTouch, { passive: true });
      window.addEventListener('touchstart', this.onFirstTouch, { passive: true });
      window.addEventListener('pointerdown', this.onFirstTouchPointer, { passive: true });
    }

    window.addEventListener('keydown', this.onKey);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerEnd);
    window.addEventListener('pointercancel', this.onPointerEnd);
    window.addEventListener('touchmove', this.onTouchMove, { passive: false });
    window.addEventListener('touchend', this.onTouchEnd);
    window.addEventListener('touchcancel', this.onTouchEnd);
    window.addEventListener('blur', this.onWindowBlur);
  }

  update(snapshot: HudSnapshot): void {
    if (this.receiptUntil && this.gameManager.elapsedMs >= this.receiptUntil) {
      const next = this.receiptQueue.shift();
      if (next) this.displayReceipt(next);
      else {
        this.query('.upgrade-receipt').hidden = true;
        this.receiptUntil = 0;
      }
    }
    this.refreshBuild();
    this.updateStatusStrip(snapshot);
    const fingerprint = JSON.stringify(snapshot);
    if (fingerprint === this.lastSnapshot) return;
    this.lastSnapshot = fingerprint;
    this.healthFill.style.transform = `scaleX(${Math.max(0, Math.min(1, snapshot.health / snapshot.maxHealth))})`;
    this.xpFill.style.transform = `scaleX(${Math.max(0, Math.min(1, snapshot.xp / snapshot.xpToNextLevel))})`;
    const displayedHealth = Math.min(Math.ceil(snapshot.health), snapshot.maxHealth);
    this.healthValue.textContent = `${Number(displayedHealth.toFixed(3))} / ${Number(snapshot.maxHealth.toFixed(3))}`;
    const queued = snapshot.pendingUpgrades ?? 0;
    this.xpValue.textContent = `${snapshot.xp} / ${snapshot.xpToNextLevel} XP${queued > 0 ? ` · ${queued} queued` : ''}`;
    this.level.textContent = String(snapshot.level); this.level.setAttribute('aria-label', `Level ${snapshot.level}`);
    this.time.textContent = formatTime(snapshot.elapsedSeconds); this.kills.textContent = String(snapshot.kills);
    const totalGold = goldFormat.format(snapshot.goldBalance ?? 0);
    const runGold = goldFormat.format(snapshot.runGold ?? 0);
    if (this.goldTotal.textContent !== totalGold) this.goldTotal.textContent = totalGold;
    if (this.goldRun.textContent !== runGold) this.goldRun.textContent = runGold;
    for (const [selector, value, max] of [['.health-track', snapshot.health, snapshot.maxHealth], ['.xp-track', snapshot.xp, snapshot.xpToNextLevel]] as const) {
      const element = this.query(selector); element.setAttribute('aria-valuenow', String(value)); element.setAttribute('aria-valuemax', String(max));
    }
    this.root.classList.toggle('low-health', snapshot.health / snapshot.maxHealth < .25);
  }

  getTouchMoveVector(): { x: number; y: number } {
    if (this.overlay || this.gameManager.state !== 'Playing') return { x: 0, y: 0 };
    return { x: this.touchVector.x, y: this.touchVector.y };
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(muted: boolean): void {
    this.muted = Boolean(muted);
    this.syncMuteButton();
  }

  isManualAim(): boolean {
    return this.manualAim;
  }

  setAimMode(manual: boolean): void {
    this.manualAim = Boolean(manual);
    this.syncAimButton();
  }

  setPauseButtonState(paused: boolean): void {
    this.pauseButton.setAttribute('aria-label', paused ? 'Resume game' : 'Pause game');
    this.pauseButton.querySelector('span')!.textContent = paused ? 'Resume' : 'Pause';
    this.root.classList.toggle('run-frozen', this.gameManager.state !== 'Playing');
    if (this.gameManager.state !== 'Playing') this.resetJoystick();
  }

  showPaused(onResume: () => void, onMainMenu: () => void): void {
    const list = this.createOverlay('A moment of quiet', 'The woodland will wait for you.', 'ADVENTURE PAUSED', 'leaf', 'pause-panel');
    list.innerHTML = '<p class="pause-instruction">Take a breath. Your journey continues when you’re ready.</p>';
    const arm = (WEAPONS as Record<string, (typeof WEAPONS)['spell'] | undefined>)[this.gameManager.playerStats.weaponId] ?? WEAPONS.spell;
    list.insertAdjacentHTML('beforeend', `<p class="companion-journal">${icon(arm.icon)} ${arm.name} · ${arm.shortTrait}</p>`);
    const stats = this.gameManager.playerStats;
    const { companionId, companionRank } = stats;
    const companionCooldownSeconds = BALANCE.companion[`${companionId}CooldownMs`] / 1000;
    const companionEffects = describeCompanionRank(companionId, companionRank, stats);
    list.insertAdjacentHTML('beforeend', `<p class="companion-journal">${icon('paw')} ${COMPANION_NAMES[companionId]} · Rank ${companionRank}/${MAX_COMPANION_RANK} · ${companionEffects} · ${companionCooldownSeconds}s ${companionId === 'frankie' ? 'cooldown per bird' : 'cooldown'}</p>`);
    const town = this.options?.initialProfile?.newnan;
    const active = activeTownItems(town);
    if (active.length) list.insertAdjacentHTML('beforeend', `<details class="town-journal">
      <summary>Market Day · ${active.length} active ${active.length === 1 ? 'bonus' : 'bonuses'}</summary>
      <ul>${active.map(item => `<li>${'weaponDamage' in item ? ornamentArt(item.id, item.level)
        : 'level' in item ? garmentArt(item.id, item.level) : newnanArt(item.id)}
        <span>${item.name}${'level' in item ? ' · Lv.&nbsp;' + item.level : item.id === town?.meal ? ' · This run' : ''}</span><b>${item.effect}</b>
      </li>`).join('')}</ul></details>`);
    if (this.options?.audioSettings) list.append(createAudioSettings(this.options.audioSettings));
    const owned = ownedUpgrades(stats);
    if (owned.length) list.insertAdjacentHTML('beforeend', `<div class="ability-journal" role="region" tabindex="0" aria-label="Your upgrades">${owned.map(id => {
      const journalIcon = WEAPON_STAT_UPGRADES[stats.weaponId]?.[id]?.icon ?? UPGRADE_ICONS[id];
      const treasure = getTreasure(id);
      const rank = upgradeRank(id, stats);
      const progress = treasure ? treasureLabel(treasure.rarity) : isRanked(id)
        ? `Rank ${rank} of ${upgradeMaxRank(id)}${isBossAbility(id) ? ' · BOSS RELIC' : rank === MAX_ABILITY_RANK ? ' · ASCENDED' : rank >= 5 ? ' · AWAKENED' : ''}`
        : `Upgraded ${rank} times`;
      return `<div class="journal-ability${treasure ? ` treasure-upgrade rarity-${treasure.rarity}` : ''}"><span class="journal-icon">${icon(journalIcon)}</span><span><strong>${upgradeName(id, stats)}</strong><small>${progress}</small><span class="journal-description">${upgradeBenefit(id, stats)}</span></span></div>`;
    }).join('')}</div>`);
    this.addButton(list, 'Back to the woods', onResume, true);
    this.addButton(list, 'Main Menu', onMainMenu, false);
    list.insertAdjacentHTML('beforeend', '<p class="overlay-hint">Returning to the menu ends this run. Earned gold and rocks are kept.</p>');
    list.insertAdjacentHTML('beforeend', '<p class="overlay-hint">PRESS <kbd>ESC</kbd> TO RESUME</p>');
    this.focusFirst();
  }

  hideOverlay(): void { this.clearOverlay(); }

  setTreasureStatus(label: string, detail = ''): void {
    if (label === this.treasureLabel && detail === this.treasureDetail) return;
    this.treasureLabel = label;
    this.treasureDetail = detail;
    this.treasurePill.hidden = !label;
    this.treasurePill.innerHTML = label ? `${icon('chest')}<span>${this.escapeHtml(label)}${detail ? ` <small>${this.escapeHtml(detail)}</small>` : ''}</span>` : '';
    this.syncStatusStripVisibility();
  }

  showTreasureCache(onChoose: (gold: boolean) => void): void {
    const list = this.createOverlay('Hidden cache', 'Choose one reward.', 'WOODLAND CACHE', 'chest', 'treasure-cache-panel');
    const { heal, gold } = TREASURE_EFFECTS.moth;
    const overlay = this.overlay;
    const choose = (takeGold: boolean) => {
      if (this.overlay !== overlay) return;
      this.clearOverlay();
      onChoose(takeGold);
    };
    list.classList.add('treasure-cache-actions');
    this.addButton(list, `Restore ${heal} HP`, () => choose(false), true);
    this.addButton(list, `Take ${gold} Gold`, () => choose(true), false);
    this.focusFirst();
  }

  /** The chest reward has already been applied. Capture its values before another drop changes them. */
  showChestUpgrade(choice: UpgradeDefinition): void {
    this.refreshBuild();
    const stats = this.gameManager.playerStats;
    const { id } = choice;
    const name = upgradeName(id, stats);
    const rank = upgradeRank(id, stats);
    const tier = isAbility(id) && (rank === AWAKENING_RANK || rank === ASCENSION_RANK) ? tierName(id, rank) : undefined;
    const milestone = tier ? `<small>${rank === ASCENSION_RANK ? 'Ascended' : 'Awakened'} · ${this.escapeHtml(tier)}</small>` : '';
    const change = isRanked(id) ? (rank > 1 ? ` · Rank ${rank - 1} → ${rank}` : ' · Rank 1') : '';
    const benefit = isRanked(id) ? upgradeSummary(choice, stats) : upgradeBenefit(id, stats);
    this.enqueueReceipt({
      kind: 'chest',
      html: `<div class="chest-receipt">${upgradePixelIcon('chest')}<div>${milestone}<strong>${this.escapeHtml(name)}${change}</strong><span>${this.escapeHtml(benefit)}</span></div></div>`
    });
  }

  showLevelUp(
    choices: UpgradeDefinition[],
    onChoose: (choice: UpgradeDefinition) => void,
    source: UpgradeSource = 'level',
    companionNote?: string,
    actions?: LevelUpActions
  ): void {
    const boss = source === 'boss', chest = source === 'chest';
    const mixedBossRewards = boss && choices.some(choice => !isBossAbility(choice.id));
    const pickCount = source === 'level' ? actions?.pickCount ?? 1 : 1;
    const pickNumber = actions?.pickNumber ?? 1;
    const morePicks = pickNumber < pickCount;
    const title = pickCount > 1 ? `Level up ×${pickCount}` : 'Level up';
    const list = this.createOverlay(boss ? (mixedBossRewards ? 'Boss rewards' : 'Boss relics') : chest ? 'Treasure found' : title,
      pickCount > 1 ? `Pick ${pickNumber} of ${pickCount}` : `Choose one ${boss && !mixedBossRewards ? 'relic' : 'upgrade'}.`,
      boss ? 'BOSS DEFEATED' : chest ? 'FREE UPGRADE' : `LEVEL ${this.gameManager.level}`, boss ? 'crownfire' : chest ? 'chest' : 'star',
      'upgrade-panel', pickCount > 1 && pickNumber > 1);
    const panel = list.parentElement!;
    const overlay = this.overlay!;
    const stats = this.gameManager.playerStats;
    overlay.classList.add('upgrade-overlay');
    panel.setAttribute('tabindex', '-1');
    list.classList.add('upgrade-grid');
    if (companionNote) list.insertAdjacentHTML('beforebegin', `<p class="companion-growth">${icon('paw')} ${this.escapeHtml(companionNote)}</p>`);
    let selected = false;
    // The second click of a double-click can land on a new card, resetting the browser click count.
    const canChoose = (event: MouseEvent) => {
      if (!event.isTrusted || event.detail < 1 || selected || this.overlay !== overlay || panel.querySelector('.upgrade-grid') !== list) return false;
      const last = this.lastBatchPick;
      if (!last) return true;
      const sameSpot = Math.hypot(event.clientX - last.x, event.clientY - last.y) < 8;
      return event.detail === 1 && (!sameSpot || event.timeStamp - last.time >= 250);
    };
    const finishPick = (event: MouseEvent) => {
      selected = true;
      if (morePicks) this.lastBatchPick = { time: event.timeStamp, x: event.clientX, y: event.clientY };
      else this.clearOverlay();
    };

    const renderChoices = (currentChoices: UpgradeDefinition[], rerolled: boolean) => {
      list.innerHTML = '';
      currentChoices.forEach(choice => {
        const id = choice.id;
        const treasure = getTreasure(id);
        const progress = upgradePreview(choice, stats);
        const ability = isAbility(id);
        const relic = isBossAbility(id);
        const awakening = ability && progress.next === AWAKENING_RANK;
        const ascension = ability && progress.next === ASCENSION_RANK;
        const name = upgradeName(id, stats);
        const milestoneName = ability && (awakening || ascension) ? tierName(id, progress.next) : undefined;
        const button = document.createElement('button');
        button.type = 'button';
        button.className = `upgrade-card ${progress.current ? 'owned-upgrade' : 'new-upgrade'}`;
        if (treasure) button.classList.add('treasure-upgrade', `rarity-${treasure.rarity}`);
        if (relic) button.classList.add('boss-relic');
        if (awakening) button.classList.add('is-awakening');
        if (ascension) button.classList.add('is-ascension');
        if (rerolled) button.classList.add('is-rerolled');
        const artIcon = WEAPON_STAT_UPGRADES[stats.weaponId]?.[id]?.icon
          ?? (stats.weaponId === 'crossbow' ? CROSSBOW_STAT_UPGRADES[id]?.icon : undefined)
          ?? UPGRADE_ICONS[id];
        const summary = upgradeSummary(choice, stats);
        const changes = progress.current ? upgradeChanges(choice, stats) : '';
        const category = treasure ? treasureLabel(treasure.rarity).toUpperCase()
          : ascension ? 'ASCENSION' : awakening ? 'AWAKENING' : relic ? 'BOSS RELIC'
          : ability ? (progress.current ? 'ABILITY UPGRADE' : 'NEW ABILITY') : 'STAT UPGRADE';
        const action = ascension ? 'Ascend ability' : awakening ? 'Awaken ability' : relic ? 'Claim relic'
          : ability && !progress.current ? 'Learn ability' : 'Choose upgrade';
        const pips = progress.capped ? Array.from({ length: progress.maxRank }, (_, i) => {
          const rank = i + 1;
          return `<i class="${rank <= progress.current ? 'filled' : rank === progress.next ? 'next' : ''}"></i>`;
        }).join('') : '';
        const fromRank = progress.current ? `<span class="upgrade-rank-from">${progress.current} &rarr;</span>` : '';
        const rankDisplay = treasure ? '' : progress.capped
          ? `<span class="upgrade-rank"><small>Rank</small>${fromRank}<b class="upgrade-rank-value">${progress.next}/${progress.maxRank}</b></span><span class="rank-pips" aria-hidden="true">${pips}</span>`
          : `<span class="upgrade-rank"><small>Picks</small><b class="upgrade-pick-value">${progress.next}×</b></span>`;
        button.title = choice.description;
        button.innerHTML = `
          <span class="upgrade-category">${category}</span>
          <span class="upgrade-art">${upgradePixelIcon(artIcon)}${awakening ? '<span class="upgrade-awakening-flames" aria-hidden="true"><i></i><i></i><i></i></span>' : ''}</span>
          <span class="upgrade-identity"><strong>${milestoneName ?? name}</strong>${milestoneName ? `<span class="upgrade-base-name">${name}</span>` : ''}</span>
          ${rankDisplay ? `<span class="upgrade-progress">${rankDisplay}</span>` : ''}
          <span class="upgrade-description">${this.escapeHtml(summary)}</span>
          ${changes ? `<span class="upgrade-changes">${changes.split(' · ').map(change => `<span>${this.escapeHtml(change.replace(': ', ' ').replace(' → ', '→'))}</span>`).join('')}</span>` : ''}
          <span class="upgrade-select">${action}<span class="upgrade-caret" aria-hidden="true"></span></span>`;
        button.addEventListener('click', event => {
          if (!canChoose(event) || !Array.from(list.children).includes(button)) return;
          finishPick(event);
          onChoose(choice);
          this.refreshBuild();
          if (morePicks) return;
          if (treasure) {
            this.showReceipt(`${name} · ${treasureLabel(treasure.rarity)}`, this.escapeHtml(summary));
          } else {
            const rankLabel = progress.capped ? `Rank ${progress.next}/${progress.maxRank}` : `Upgrade ${progress.next}`;
            if (ascension) this.showReceipt(milestoneName ?? name, `${rankLabel} · ${this.escapeHtml(summary)}`, true);
            else this.showReceipt(`${milestoneName ?? name} · ${rankLabel}`, `${progress.before} &rarr; ${progress.after}`);
          }
        });
        list.append(button);
      });
    };

    renderChoices(choices, false);

    if (actions && (actions.onReroll || actions.onSkip)) {
      const actionBar = document.createElement('div');
      actionBar.className = 'levelup-actions';
      let rerollsLeft = Math.max(0, actions.rerollsRemaining ?? 0);

      if (actions.onReroll) {
        const rerollButton = document.createElement('button');
        rerollButton.type = 'button';
        rerollButton.className = 'levelup-action-button reroll-button';
        const syncReroll = () => {
          rerollButton.disabled = rerollsLeft <= 0;
          rerollButton.innerHTML = `${upgradePixelIcon('reroll')}<span>Reroll</span><b class="reroll-count">${rerollsLeft}</b>`;
          rerollButton.setAttribute('aria-label', `Reroll choices (${rerollsLeft} remaining)`);
        };
        rerollButton.addEventListener('click', event => {
          if (!canChoose(event) || rerollsLeft <= 0) return;
          const nextChoices = actions.onReroll?.();
          if (!nextChoices || nextChoices.length === 0) {
            syncReroll();
            return;
          }
          rerollsLeft = Math.max(0, rerollsLeft - 1);
          renderChoices(nextChoices, true);
          syncReroll();
          if (rerollsLeft <= 0) panel.focus({ preventScroll: true });
        });
        syncReroll();
        actionBar.append(rerollButton);
      }

      if (actions.onSkip) {
        const skipButton = document.createElement('button');
        skipButton.type = 'button';
        skipButton.className = 'levelup-action-button skip-button';
        skipButton.innerHTML = `${upgradePixelIcon('leaf')}<span>Skip</span><small>+15 HP · +1 Gold</small>`;
        skipButton.setAttribute('aria-label', 'Skip upgrade for +15 HP and +1 Gold');
        skipButton.addEventListener('click', event => {
          if (!canChoose(event)) return;
          finishPick(event);
          actions.onSkip?.();
          this.refreshBuild();
          if (!morePicks) this.showReceipt('Upgrade skipped', '+15 HP · +1 Gold');
        });
        actionBar.append(skipButton);
      }

      panel.append(actionBar);
    }

    const owned = ownedUpgrades(stats);
    if (owned.length) {
      const entries = owned.map(id => {
        const treasure = getTreasure(id);
        const name = upgradeName(id, stats);
        if (treasure) return `<span class="treasure-upgrade rarity-${treasure.rarity}">${name} <b>${treasureLabel(treasure.rarity)}</b></span>`;
        return `<span>${name} <b>${upgradeRank(id, stats)}${isRanked(id) ? `/${upgradeMaxRank(id)}` : '×'}</b></span>`;
      });
      panel.insertAdjacentHTML('beforeend', `<div class="upgrade-owned-list" aria-label="Already in your build"><strong>Your build</strong>${entries.join('')}</div>`);
    }
    panel.focus({ preventScroll: true });
  }

  showGameOver(
    onRestart: () => void,
    onTitle: () => void,
    market?: MarketRunSummary,
    breakdown?: DamageBreakdownItem[]
  ): void {
    const snapshot = this.gameManager.getHudSnapshot();
    const won = this.gameManager.victorious;
    const list = won
      ? this.createOverlay('The woods are yours', 'Every boss has bowed. A legend walks home.', 'VICTORY', 'star', 'gameover-panel')
      : this.createOverlay('Every wanderer finds a way', 'Your story in the woods isn’t over yet.', 'UNTIL THE NEXT ADVENTURE', 'leaf', 'gameover-panel');
    list.innerHTML = `<div class="result-stats"><span><b>${formatTime(snapshot.elapsedSeconds)}</b>TIME IN THE WOODS</span><span><b>${snapshot.kills}</b>FOES DEFEATED</span><span><b>${snapshot.level}</b>LEVEL REACHED</span></div>`;
    const entries = (breakdown ?? [])
      .filter((entry) => Number.isFinite(entry.damage) && entry.damage > 0)
      .sort((a, b) => b.damage - a.damage);
    if (entries.length) {
      const total = entries.reduce((sum, entry) => sum + entry.damage, 0);
      const peak = entries[0].damage;
      const rowsHtml = entries.map((entry) => {
        const share = total > 0 ? (entry.damage / total) * 100 : 0;
        const barWidth = peak > 0 ? Math.max(4, (entry.damage / peak) * 100) : 0;
        const pctLabel = share < 1 ? '<1%' : `${Math.round(share)}%`;
        const damageLabel = Math.round(entry.damage).toLocaleString();
        const tone = entry.id === 'weapon' ? 'tone-weapon'
          : entry.id === 'companion' ? 'tone-companion'
          : isBossAbility(entry.id as UpgradeId) ? 'tone-relic' : 'tone-ability';
        return `<li class="breakdown-row ${tone}"><span class="breakdown-icon">${icon(this.breakdownIcon(entry.id))}</span><div class="breakdown-body"><div class="breakdown-meta"><span class="breakdown-label">${this.escapeHtml(entry.label)}</span><span class="breakdown-values"><b>${damageLabel}</b> <small>${pctLabel}</small></span></div><div class="breakdown-track"><i style="width:${barWidth.toFixed(1)}%"></i></div></div></li>`;
      }).join('');
      list.insertAdjacentHTML('beforeend', `<section class="damage-breakdown" aria-label="How you fought"><div class="breakdown-header"><strong class="breakdown-title">HOW YOU FOUGHT</strong><span class="breakdown-total">${Math.round(total).toLocaleString()} total</span></div><ul class="breakdown-list">${rowsHtml}</ul></section>`);
    }
    if (market) {
      list.insertAdjacentHTML('beforeend', this.marketRewards(market));
      this.addButton(list, 'Visit Market Day', market.onVisit, true);
    }
    this.addButton(list, 'Wander again', onRestart, true); this.addButton(list, 'Choose a wanderer', onTitle, false); this.focusFirst();
  }

  private marketRewards(market: MarketRunSummary): string {
    const { newnan } = market.profile;
    const ready = claimableBadges(newnan);
    const next = BADGES.find(badge => badge.xp > newnan.clubXp);
    const clubNote = ready.length
      ? ready.length === 1 ? `Claim ${ready[0].name} at the club` : `${ready.length} badges ready to claim`
      : next ? `${next.xp - newnan.clubXp} XP to ${next.name}` : 'All club badges claimed';

    // Include paintings earned mid-run from pickups as well as those earned at settlement.
    const before = this.options?.initialProfile;
    const earned = new Set(before && achievements(before).filter(picture => picture.earned).map(picture => picture.id));
    const newArt = before ? achievements(market.profile).filter(picture => picture.earned && !earned.has(picture.id)) : [];
    return `<div class="run-gold-reward market-results">
      <div>${icon('gold')}<span><strong>+${market.earned} gold</strong><small>${market.balance} gold in your purse</small></span></div>
      <div>${icon('shield')}<span><strong>+${market.clubXpEarned} club XP</strong><small>${clubNote}</small></span></div>
      ${newArt.length ? `<p><b>New in Achievement Hall</b> · ${newArt.map(picture => picture.name).join(' · ')}</p>` : ''}
      ${market.saved ? '' : '<p>Progress saved for this session only.</p>'}
    </div>
    <p class="gold-milestones">Level 10 earns 5 gold · Level 20 earns 10 · +1 per level after</p>`;
  }

  /** The story is won. Keep wandering to face Siltbeak or take the win home. */
  showVictory(onContinue: () => void, onFinish: () => void): void {
    const list = this.createOverlay('Victory!', 'Oven, Wonky, King Frankie and King Rumbles have all fallen.', 'THE WOODS ARE SAFE', 'star', 'pause-panel');
    const { enemyDamageMultiplier, bossDamageMultiplier } = BALANCE.encore;
    list.innerHTML = `<p class="pause-instruction">Keep wandering to face Siltbeak at the crossing. Enemies deal ${enemyDamageMultiplier}× damage and bosses deal ${bossDamageMultiplier}× damage. Every level past 20 is worth more gold.</p>`;
    this.addButton(list, 'Keep wandering', onContinue, true);
    this.addButton(list, 'Head home victorious', onFinish, false);
    this.focusFirst();
  }

  destroy(): void {
    window.removeEventListener('keydown', this.onKey);
    this.gameUi.removeEventListener('touchstart', this.onFirstTouch);
    window.removeEventListener('touchstart', this.onFirstTouch);
    window.removeEventListener('pointerdown', this.onFirstTouchPointer);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerEnd);
    window.removeEventListener('pointercancel', this.onPointerEnd);
    window.removeEventListener('touchmove', this.onTouchMove);
    window.removeEventListener('touchend', this.onTouchEnd);
    window.removeEventListener('touchcancel', this.onTouchEnd);
    window.removeEventListener('blur', this.onWindowBlur);
    this.resetJoystick();
    this.overlay = undefined;
    this.root.innerHTML = '';
    this.root.classList.remove('run-frozen', 'low-health');
  }

  private toggleMute(): void {
    this.muted = this.options?.onToggleMute ? Boolean(this.options.onToggleMute()) : !this.muted;
    this.syncMuteButton();
  }

  private toggleAimMode(): void {
    this.manualAim = this.options?.onToggleAimMode ? Boolean(this.options.onToggleAimMode()) : !this.manualAim;
    this.syncAimButton();
  }

  private triggerDash(): void {
    this.options?.onDash?.();
  }

  private syncMuteButton(): void {
    this.muteButton.classList.toggle('is-muted', this.muted);
    this.muteButton.setAttribute('aria-pressed', String(this.muted));
    this.muteButton.setAttribute('aria-label', this.muted ? 'Unmute sound' : 'Mute sound');
    this.muteButton.title = this.muted ? 'Sound Off (M)' : 'Sound On (M)';
    this.muteButton.innerHTML = `${icon(this.muted ? 'sound-off' : 'sound-on')}<span class="visually-hidden">${this.muted ? 'Sound Off' : 'Sound On'}</span>`;
  }

  private syncAimButton(): void {
    const modeLabel = this.manualAim ? 'Cursor' : 'Auto';
    this.aimButton.classList.toggle('is-manual', this.manualAim);
    this.aimButton.setAttribute('aria-pressed', String(this.manualAim));
    this.aimButton.setAttribute('aria-label', `Aim Mode: ${modeLabel}`);
    this.aimButton.title = `Aim Mode: ${modeLabel} (F)`;
    this.aimButton.innerHTML = `${icon('aim')}<span class="hud-btn-label">${modeLabel}</span>`;
  }

  private enableTouchControls(): void {
    if (this.touchEnabled) return;
    this.touchEnabled = true;
    this.touchControls.hidden = false;
    this.gameUi.classList.add('touch-active');
    this.gameUi.removeEventListener('touchstart', this.onFirstTouch);
    window.removeEventListener('touchstart', this.onFirstTouch);
    window.removeEventListener('pointerdown', this.onFirstTouchPointer);
  }

  private updateJoystickFromPoint(clientX: number, clientY: number): void {
    const rect = this.joystickBase.getBoundingClientRect();
    const width = rect.width || 116;
    const height = rect.height || width;
    const centerX = rect.left + width / 2;
    const centerY = rect.top + height / 2;
    const maxRadius = Math.max(24, width * 0.42);
    const dx = clientX - centerX;
    const dy = clientY - centerY;
    const dist = Math.hypot(dx, dy);
    this.joystickEl.classList.add('is-active');
    if (dist <= TOUCH_DEADZONE_PX) {
      this.touchVector = { x: 0, y: 0 };
      this.joystickKnob.style.transform = '';
      return;
    }
    const clampedDist = Math.min(dist, maxRadius);
    const nx = dx / dist;
    const ny = dy / dist;
    const magnitude = clampedDist / maxRadius;
    this.touchVector = {
      x: Math.max(-1, Math.min(1, nx * magnitude)),
      y: Math.max(-1, Math.min(1, ny * magnitude))
    };
    this.joystickKnob.style.transform = `translate3d(${(nx * clampedDist).toFixed(1)}px, ${(ny * clampedDist).toFixed(1)}px, 0)`;
  }

  private resetJoystick(): void {
    this.activePointerId = null;
    this.activeTouchId = null;
    this.touchVector = { x: 0, y: 0 };
    if (this.joystickEl) this.joystickEl.classList.remove('is-active');
    if (this.joystickKnob) this.joystickKnob.style.transform = '';
  }

  private findTouch(list: TouchList | ArrayLike<Touch> | undefined, id: number): Touch | undefined {
    if (!list) return undefined;
    for (let i = 0; i < list.length; i++) {
      if (list[i].identifier === id) return list[i];
    }
    return undefined;
  }

  private updateStatusStrip(snapshot: HudSnapshot): void {
    if (!this.statusStrip) return;
    const ext = snapshot;
    const dashRatio = typeof ext.dashCooldownRatio === 'number' && Number.isFinite(ext.dashCooldownRatio)
      ? Math.max(0, Math.min(1, ext.dashCooldownRatio))
      : undefined;
    const dashVisible = dashRatio !== undefined || Boolean(this.options?.onDash);
    const wardStatus = ext.wardStatus ?? this.gameManager.wardStatus;
    const wardVisible = Boolean(wardStatus && wardStatus !== 'locked');
    const wardMaxLeaves = ext.wardMaxLeaves ?? this.gameManager.bark?.leaves ?? 0;
    const wardLeaves = ext.wardLeaves ?? this.gameManager.wardLeaves ?? 0;
    const shoutRemainingMs = typeof ext.shoutRemainingMs === 'number' && Number.isFinite(ext.shoutRemainingMs)
      ? Math.max(0, ext.shoutRemainingMs)
      : 0;
    const shoutAttackSpeedBonus = this.gameManager.playerStats.shoutAttackSpeedBonus ?? 0;
    const shoutVisible = shoutRemainingMs > 0 || (ext.shoutRemainingMs === undefined && shoutAttackSpeedBonus > 0);
    const harvestBonus = typeof ext.harvestBonus === 'number' && Number.isFinite(ext.harvestBonus)
      ? Math.max(0, ext.harvestBonus)
      : Math.max(0, this.gameManager.playerStats.harvestBonus ?? 0);
    const harvestVisible = harvestBonus > 0.001;
    const nextBossSeconds = ext.nextBossRemainingMs !== undefined && Number.isFinite(ext.nextBossRemainingMs)
      ? Math.ceil(Math.max(0, ext.nextBossRemainingMs) / 1000)
      : undefined;
    const nextBossName = nextBossSeconds === undefined ? undefined : ext.nextBossName;

    const wakingCompleted = Boolean(ext.wakingCompleted);
    const wakingRemainingMs = typeof ext.wakingRemainingMs === 'number' && Number.isFinite(ext.wakingRemainingMs)
      ? Math.max(0, ext.wakingRemainingMs)
      : 0;
    const wakingKills = typeof ext.wakingKills === 'number' && Number.isFinite(ext.wakingKills)
      ? Math.max(0, Math.floor(ext.wakingKills))
      : undefined;
    const wakingGoal = typeof ext.wakingGoal === 'number' && Number.isFinite(ext.wakingGoal) && ext.wakingGoal > 0
      ? Math.floor(ext.wakingGoal)
      : undefined;
    const wakingVisible = wakingCompleted || (wakingRemainingMs > 0 && wakingKills !== undefined && wakingGoal !== undefined);
    const wakingProgress = wakingCompleted
      ? 1
      : typeof ext.wakingProgress === 'number' && Number.isFinite(ext.wakingProgress)
        ? Math.max(0, Math.min(1, ext.wakingProgress))
        : (wakingKills !== undefined && wakingGoal !== undefined ? Math.max(0, Math.min(1, wakingKills / wakingGoal)) : 0);

    const comboCount = typeof ext.comboCount === 'number' && Number.isFinite(ext.comboCount)
      ? Math.max(0, Math.floor(ext.comboCount))
      : 0;
    const comboVisible = comboCount >= 2;
    const comboMultiplier = typeof ext.comboMultiplier === 'number' && Number.isFinite(ext.comboMultiplier)
      ? Math.max(1, ext.comboMultiplier)
      : 1;
    const comboTimerRatio = typeof ext.comboTimerRatio === 'number' && Number.isFinite(ext.comboTimerRatio)
      ? Math.max(0, Math.min(1, ext.comboTimerRatio))
      : 0;

    const statusKey = JSON.stringify([
      dashVisible, dashRatio !== undefined ? Math.round(dashRatio * 100) : null,
      wardVisible, wardStatus, wardLeaves, wardMaxLeaves,
      shoutVisible, Math.ceil(shoutRemainingMs / 100), Math.round(shoutAttackSpeedBonus * 100),
      harvestVisible, Math.round(harvestBonus * 100),
      nextBossSeconds ?? null, nextBossName ?? null,
      wakingVisible, wakingCompleted, wakingKills ?? null, wakingGoal ?? null,
      Math.ceil(wakingRemainingMs / 1000), Math.round(wakingProgress * 100),
      comboVisible, comboCount, Math.round(comboMultiplier * 100), Math.round(comboTimerRatio * 100)
    ]);
    if (statusKey === this.lastStatusFingerprint) return;
    this.lastStatusFingerprint = statusKey;

    const effectiveRatio = dashRatio ?? 0;
    const dashReady = effectiveRatio <= 0.001;
    if (this.dashPill) {
      this.dashPill.hidden = !dashVisible;
      if (dashVisible) {
        const pct = Math.round((1 - effectiveRatio) * 100);
        this.dashPill.classList.toggle('is-ready', dashReady);
        this.dashPill.classList.toggle('is-cooling', !dashReady);
        this.dashPill.innerHTML = `${icon('dash')}<span>Dash</span><small>${dashReady ? 'Ready' : `${pct}%`}</small><i class="pill-progress" style="transform:scaleX(${dashReady ? 1 : (1 - effectiveRatio).toFixed(3)})"></i>`;
        this.dashPill.setAttribute('aria-label', dashReady ? 'Dash ready' : `Dash recharging ${pct}%`);
        this.dashPill.title = dashReady ? 'Dash ready (Space / Shift)' : 'Dash recharging';
      }
    }
    if (this.touchDashButton) {
      this.touchDashButton.classList.toggle('is-ready', dashReady);
      this.touchDashButton.classList.toggle('is-cooling', !dashReady);
      this.touchDashButton.setAttribute('aria-disabled', dashReady ? 'false' : 'true');
      if (this.touchDashCooldown) {
        this.touchDashCooldown.style.height = dashReady ? '0%' : `${Math.round(effectiveRatio * 100)}%`;
      }
    }

    if (this.wardPill) {
      this.wardPill.hidden = !wardVisible;
      if (wardVisible) {
        this.wardPill.classList.toggle('ward-ready', wardStatus === 'ready');
        this.wardPill.classList.toggle('ward-protecting', wardStatus === 'protecting');
        this.wardPill.classList.toggle('ward-recharging', wardStatus === 'recharging');
        if (wardMaxLeaves > 0) {
          const activeLeaves = Math.max(0, Math.min(wardMaxLeaves, wardLeaves));
          const pips = Array.from({ length: wardMaxLeaves }, (_, i) => `<i${i < activeLeaves ? ' class="on"' : ''}></i>`).join('');
          const stateText = wardStatus === 'protecting' ? 'Shielding' : wardStatus === 'ready' ? `${activeLeaves}/${wardMaxLeaves}` : 'Regrowing';
          this.wardPill.innerHTML = `${icon('shield')}<span>Ward</span><span class="ward-pips" aria-hidden="true">${pips}</span><small>${stateText}</small>`;
          this.wardPill.setAttribute('aria-label', `Barkskin Ward: ${stateText}, ${activeLeaves} of ${wardMaxLeaves} leaves`);
        } else {
          const on = wardStatus !== 'recharging';
          const stateText = wardStatus === 'protecting' ? 'Shielding' : wardStatus === 'ready' ? 'Ready' : 'Recharging';
          this.wardPill.innerHTML = `${icon('shield')}<span>Ward</span><span class="ward-pips" aria-hidden="true"><i${on ? ' class="on"' : ''}></i></span><small>${stateText}</small>`;
          this.wardPill.setAttribute('aria-label', `Barkskin Ward: ${stateText}`);
        }
      }
    }

    if (this.shoutPill) {
      this.shoutPill.hidden = !shoutVisible;
      if (shoutVisible) {
        const detail = shoutRemainingMs > 0 ? `${(shoutRemainingMs / 1000).toFixed(1)}s` : `+${Math.round(shoutAttackSpeedBonus * 100)}%`;
        this.shoutPill.innerHTML = `${icon('shout')}<span>Shout</span><small>${detail}</small>`;
        this.shoutPill.setAttribute('aria-label', `Inspiring Shout active: ${detail}`);
      }
    }

    if (this.harvestPill) {
      this.harvestPill.hidden = !harvestVisible;
      if (harvestVisible) {
        const pct = Math.round(harvestBonus * 100);
        this.harvestPill.innerHTML = `${icon('leaf')}<span>Harvest</span><small>+${pct}%</small>`;
        const damage = this.gameManager.playerStats.weaponId === 'sword' ? 'sword' : 'projectile';
        this.harvestPill.setAttribute('aria-label', `Harvest Wind: +${pct}% ${damage} damage`);
      }
    }

    if (this.bossMilestonePill) {
      this.bossMilestonePill.hidden = nextBossSeconds === undefined;
      if (nextBossSeconds !== undefined) {
        const label = `Next Boss in ${formatTime(nextBossSeconds)}`;
        this.bossMilestonePill.innerHTML = `${icon('crownfire')}<span>${label}</span>${nextBossName ? `<small>${this.escapeHtml(nextBossName)}</small>` : ''}`;
        this.bossMilestonePill.setAttribute('aria-label', nextBossName ? `${label} (${nextBossName})` : label);
      }
    }

    if (this.wakingPill) {
      this.wakingPill.hidden = !wakingVisible;
      if (wakingVisible) {
        this.wakingPill.classList.toggle('is-complete', wakingCompleted);
        this.wakingPill.classList.toggle('is-active', !wakingCompleted);
        if (wakingCompleted) {
          const rewardText = 'Woods Awakened! +1 Reroll · +8g';
          this.wakingPill.innerHTML = `${icon('leaf')}<span>${rewardText}</span><i class="pill-progress" style="transform:scaleX(1)"></i>`;
          this.wakingPill.setAttribute('aria-label', rewardText);
        } else {
          const totalSec = Math.ceil(wakingRemainingMs / 1000);
          const timeText = totalSec >= 60
            ? `${Math.floor(totalSec / 60)}:${String(totalSec % 60).padStart(2, '0')}`
            : `${totalSec}s`;
          this.wakingPill.innerHTML = `${icon('leaf')}<span>Woods Waking</span><strong>${wakingKills} / ${wakingGoal}</strong><small>${timeText}</small><i class="pill-progress" style="transform:scaleX(${wakingProgress.toFixed(3)})"></i>`;
          this.wakingPill.setAttribute('aria-label', `Woods are waking: ${wakingKills} of ${wakingGoal} foes, ${timeText} remaining`);
        }
      }
    }

    if (this.comboPill) {
      this.comboPill.hidden = !comboVisible;
      if (comboVisible) {
        const bonusPct = Math.round((comboMultiplier - 1) * 100);
        const label = comboMultiplier > 1 && bonusPct > 0
          ? `${comboCount}x Streak · +${bonusPct}%`
          : `${comboCount}x Streak`;
        this.comboPill.classList.toggle('is-hot', comboMultiplier > 1 && bonusPct > 0);
        this.comboPill.innerHTML = `${icon('crownfire')}<span>${label}</span><i class="pill-progress" style="transform:scaleX(${comboTimerRatio.toFixed(3)})"></i>`;
        this.comboPill.setAttribute('aria-label', `Kill streak: ${label}`);
      }
    }

    this.syncStatusStripVisibility();
  }

  private syncStatusStripVisibility(): void {
    this.statusStrip.hidden = Array.from(this.statusStrip.children).every(pill => (pill as HTMLElement).hidden);
  }

  private showReceipt(heading: string, detail: string, ascension = false): void {
    const html = ascension
      ? `<div class="ascension-receipt-emblem">${upgradePixelIcon('star')}</div><div><small>ASCENSION COMPLETE</small><strong>${heading}</strong><span>${detail}</span></div>`
      : `<strong>${heading}</strong><span>${detail}</span>`;
    this.enqueueReceipt({ kind: ascension ? 'ascension' : 'standard', html });
  }

  private enqueueReceipt(next: UpgradeReceipt): void {
    // Ordinary picks have already been seen on a card. Instant chest upgrades need their own time on screen.
    if (this.receiptUntil && (this.query('.upgrade-receipt').classList.contains('is-chest') || this.receiptQueue.length)) {
      if (this.receiptQueue.at(-1)?.kind === 'standard') this.receiptQueue.pop();
      this.receiptQueue.push(next);
      return;
    }
    this.displayReceipt(next);
  }

  private displayReceipt({ kind, html }: UpgradeReceipt): void {
    const receipt = this.query('.upgrade-receipt');
    receipt.classList.toggle('is-ascension', kind === 'ascension');
    receipt.classList.toggle('is-chest', kind === 'chest');
    receipt.innerHTML = html;
    receipt.hidden = false;
    this.receiptUntil = this.gameManager.elapsedMs + (kind === 'chest' ? 2500 : 4000);
  }

  private breakdownIcon(id: string): string {
    if (id === 'weapon') {
      const weaponId = this.gameManager.playerStats.weaponId;
      const weapon = (WEAPONS as Record<string, (typeof WEAPONS)['spell'] | undefined>)[weaponId];
      if (weapon?.icon) return weapon.icon;
      if ((weaponId as string) === 'boomerang') return 'boomerang';
      if ((weaponId as string) === 'lantern') return 'lantern';
      return 'spell';
    }
    if (id === 'companion') {
      const cid = this.gameManager.playerStats.companionId;
      return cid === 'frankie' ? 'buzzard' : cid === 'tobias' ? 'fish' : 'paw';
    }
    return UPGRADE_ICONS[id as UpgradeId] ?? 'star';
  }

  private escapeHtml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  private isTextInput(target: EventTarget | null): boolean {
    if (!target || typeof HTMLElement === 'undefined' || !(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
  }

  private refreshBuild(): void {
    const stats = this.gameManager.playerStats;
    const key = JSON.stringify([stats.weaponId, stats.abilityRanks, stats.bossAbilityRanks, stats.upgradeCounts, stats.companionId, stats.companionRank, stats.frankieCount, stats.frankieFeatherBonus]);
    if (key === this.buildFingerprint) return;
    this.buildFingerprint = key;
    const name = COMPANION_NAMES[stats.companionId];
    this.query('.companion-name').textContent = name;
    const rank = `Rank ${stats.companionRank}/${MAX_COMPANION_RANK}`;
    const fullyGrown = stats.companionRank >= MAX_COMPANION_RANK;
    const growth = fullyGrown ? 'Fully grown' : `Grows at level ${levelForCompanionRank(stats.companionRank + 1)}`;
    this.query('.companion-rank').textContent = rank;
    const featherCap = fullyGrown ? BALANCE.companion.frankieAscendedFeatherCap : BALANCE.companion.frankieFeatherCap;
    const feather = stats.hasFrankieCompanion ? ` · +${displayDamage(Math.min(featherCap, stats.frankieFeatherBonus))} feather damage` : '';
    const detail = `${describeCompanionRank(stats.companionId, stats.companionRank, stats)}${feather}`;
    this.query('.companion-detail').textContent = `${growth} · ${detail}`;
    this.query('.companion-pips').innerHTML = Array.from({ length: MAX_COMPANION_RANK }, (_, i) => `<i${i < stats.companionRank ? ' class="on"' : ''}></i>`).join('');
    this.query('.companion-badge').title = `${name} · ${rank}\n${growth} · ${detail}`;
  }

  private createOverlay(title: string, body: string, eyebrow: string, emblem: string, className: string, continueBatch = false): HTMLElement {
    const upgrade = className === 'upgrade-panel';
    const heading = `<span class="panel-emblem">${upgrade ? upgradePixelIcon(emblem) : icon(emblem)}</span><p class="eyebrow">${eyebrow}</p><h2 id="overlay-title">${title}</h2><p id="overlay-body" class="panel-intro">${body}</p>`;
    const contents = `${upgrade ? `<header class="upgrade-header">${heading}</header>` : heading}<div class="panel-actions"></div>`;
    const existing = continueBatch && this.overlay?.querySelector<HTMLElement>('.upgrade-panel');
    if (existing) {
      existing.innerHTML = contents;
      existing.scrollTop = 0;
      return existing.querySelector('.panel-actions')!;
    }
    this.clearOverlay();
    this.resetJoystick();
    this.previousFocus = typeof HTMLElement !== 'undefined' && document.activeElement instanceof HTMLElement
      ? document.activeElement
      : undefined;
    this.overlay = document.createElement('div'); this.overlay.className = 'storybook-overlay';
    this.overlay.innerHTML = `<section class="storybook-panel ${className}" role="dialog" aria-modal="true" aria-labelledby="overlay-title" aria-describedby="overlay-body">${contents}</section>`;
    this.root.append(this.overlay); return this.overlay.querySelector('.panel-actions')!;
  }

  private addButton(parent: Element, label: string, action: () => void, primary: boolean): void {
    const button = document.createElement('button'); button.type = 'button'; button.className = primary ? 'primary-button' : 'text-button';
    button.innerHTML = `${label} ${primary ? icon('arrow') : ''}`; button.addEventListener('click', action); parent.append(button);
  }

  private focusFirst(): void { this.overlay?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({ preventScroll: true }); }
  private clearOverlay(): void {
    this.lastBatchPick = undefined;
    this.overlay?.remove();
    this.overlay = undefined;
    this.previousFocus?.focus({ preventScroll: true });
    this.previousFocus = undefined;
  }
  private query<T extends HTMLElement = HTMLElement>(selector: string): T { return this.root.querySelector<T>(selector)!; }
}
