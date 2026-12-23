import Phaser from 'phaser';
import { marketItemPreview } from '../../market/MarketItemPreview';
import { WEAPONS, WEAPON_IDS } from '../../config/weapons';
import { CosmeticGlow } from '../../market/CosmeticGlow';
import {
  COSMETIC_SLOTS,
  COSMETIC_SLOT_LABELS,
  MARKET_ITEMS,
  MARKET_LEGACY_RANK_LEVELS,
  MARKET_MILESTONE_INTERVAL,
  getCosmeticSlot,
  marketItemBenefit,
  marketItemCurrency,
  marketItemMilestone,
  marketItemPrice,
  marketItemPurchaseCost,
  type CosmeticId,
  type CosmeticSlot,
  type MarketCurrency,
  type MarketItem,
  type MarketItemId
} from '../../config/marketItems';
import { getPlayerCharacter, type PlayerCharacterDefinition } from '../../config/playerCharacters';
import { ALL_TREASURES, type TreasureId } from '../../config/treasures';
import { MarketProgress, marketProgress, WEAPON_UNLOCKS, type AnyWeaponId } from '../../core/MarketProgress';
import { audioSystem } from '../../systems/AudioSystem';
import type { Vector2Like } from '../../core/types';
import { MarketWorld } from '../../market/MarketWorld';
import { marketItemIcon } from '../../ui/marketIcons';
import { icon, UPGRADE_ICONS } from '../../ui/icons';

import { DIRECTORY, HEIGHT, PLACES, STOPS, WIDTH, placeAt, type PlaceId } from '../../config/square';
import { isStoryComplete } from '../../core/Achievements';
import { newnanArt } from '../../ui/newnanArt';
import { featuredOrnament, type LatheSelection } from '../../ui/lathe';
import type { Fitting } from '../../ui/tailor';
import { WornClothing, fittingPortrait } from '../../wardrobe/WornClothing';
import { directoryNote, marginNotes, newnanShop, shopHeading, trade } from '../../ui/newnanShops';

function weaponForMarketItem(id: MarketItemId): AnyWeaponId | undefined {
  return WEAPON_IDS.find(weaponId => WEAPON_UNLOCKS[weaponId] === id);
}

function renderUpgradeTrack(item: MarketItem, rank: number, wallet: number, currency: MarketCurrency, receipt: string): string {
  const milestone = marketItemMilestone(item.id, rank);
  const nextRank = rank + 1;
  const nextIsMilestone = nextRank === milestone;
  const steps = milestone === null ? MARKET_MILESTONE_INTERVAL : MARKET_MILESTONE_INTERVAL - (milestone - rank);
  const pips = Array.from({ length: MARKET_MILESTONE_INTERVAL }, (_, step) =>
    `<i class="${step < steps ? 'earned' : ''}"></i>`).join('');
  const marks = Array.from({ length: item.maxRank / MARKET_LEGACY_RANK_LEVELS }, (_, step) => {
    const level = (step + 1) * MARKET_LEGACY_RANK_LEVELS;
    return `<li class="${rank >= level ? 'earned' : ''}"><span aria-hidden="true">${level}</span><span class="visually-hidden">Level ${level} ${rank >= level ? 'reached' : 'pending'}</span></li>`;
  }).join('');
  const benefits = `<div class="market-track-benefits">
    <div><small>Current bonus</small><strong>${marketItemBenefit(item.id, rank)}</strong></div>
    ${milestone === null ? '' : `<div><small>${nextIsMilestone ? 'Milestone' : 'Next level'} · Lv ${nextRank}</small><strong>${marketItemBenefit(item.id, nextRank)}</strong></div>`}
  </div>`;
  const milestones = `<div class="market-track-pips" role="img" aria-label="${steps} of ${MARKET_MILESTONE_INTERVAL} levels completed${milestone === null ? ' in the final milestone' : ` toward level ${milestone}`}">${pips}</div>
    <ol class="market-track-marks" aria-label="Levels 25, 50, 75 and 100">${marks}</ol>`;

  if (milestone === null) {
    return `${milestones}${benefits}<p class="market-track-mastered">${icon('star')} Fully upgraded</p>${receipt}`;
  }

  const button = (mode: 'single' | 'milestone', label: string, target: number, cost: number, highlighted: boolean) => {
    const unit = currency === 'rocks' ? (cost === 1 ? 'rock' : 'rocks') : 'gold';
    return `<button type="button" data-buy="${item.id}" data-buy-mode="${mode}" data-from-rank="${rank}" data-to-rank="${target}" ${wallet < cost ? 'disabled' : ''}>
      <span>${highlighted ? icon('star') : ''}${label}<span class="visually-hidden"> of ${item.name}</span></span><b>${icon(currency === 'rocks' ? 'rock' : 'gold')} ${cost} ${unit}</b>
    </button>`;
  };
  const nextPrice = marketItemPrice(item.id, rank);
  const milestonePrice = marketItemPurchaseCost(item.id, rank, milestone);
  const shortfall = nextPrice === null ? 0 : nextPrice - wallet;
  return `${milestones}${benefits}
    ${nextIsMilestone ? '' : `<div class="market-track-milestone"><small>Next milestone · Lv ${milestone}</small><strong>${marketItemBenefit(item.id, milestone)}</strong></div>`}
    <div class="market-track-actions">
      ${receipt}
      ${nextPrice === null ? '' : button('single', nextIsMilestone ? `Buy Level ${nextRank}` : 'Buy 1 Level', nextRank, nextPrice, nextIsMilestone)}
      ${!nextIsMilestone && milestonePrice !== null ? button('milestone', `Buy to Level ${milestone}`, milestone, milestonePrice, true) : ''}
    </div>
    ${shortfall > 0 ? `<small class="market-shortfall">${shortfall} more ${currency === 'gold' ? 'gold' : shortfall === 1 ? 'rare rock' : 'rare rocks'} needed</small>` : ''}`;
}

function renderTreasureJournal(discoveredIds: readonly TreasureId[], open: boolean): string {
  const discovered = new Set(discoveredIds);
  return `<details class="market-treasure-journal" ${open ? 'open' : ''}>
    <summary>
      ${icon('chest')}
      <span><strong>Treasure Journal</strong><small>${discovered.size} of ${ALL_TREASURES.length} discovered</small></span>
    </summary>
    <ul class="market-treasure-entries" aria-label="Treasure discoveries">
      ${ALL_TREASURES.map(treasure => {
        const found = discovered.has(treasure.id);
        return `<li class="market-treasure-entry ${found ? 'is-discovered' : ''}" data-rarity="${treasure.rarity}">
          <div class="market-treasure-medallion">${icon(UPGRADE_ICONS[treasure.id])}</div>
          <div>
            <small class="market-treasure-rarity">${treasure.rarity}</small>
            <h3>${found ? treasure.name : 'Undiscovered'}</h3>
            <p>${found ? treasure.description : treasure.hint}</p>
          </div>
        </li>`;
      }).join('')}
    </ul>
  </details>`;
}

/** A separate peaceful scene: no combat systems, spawners, XP or run clock. */
export class MarketScene extends Phaser.Scene {
  private world!: MarketWorld;
  private cosmetic!: CosmeticGlow;
  private player!: Phaser.GameObjects.Sprite;
  private root!: HTMLElement;
  private progress!: MarketProgress;
  private character!: PlayerCharacterDefinition;
  private weaponId: AnyWeaponId = 'spell';
  private keys!: Record<'w'|'a'|'s'|'d'|'up'|'down'|'left'|'right', Phaser.Input.Keyboard.Key>;
  private path: Vector2Like[] = [];
  private visiting?: PlaceId;
  private shop?: PlaceId;
  private nearestVendor?: PlaceId;
  private preview = false;
  private zoomed = false;
  private highlighted?: PlaceId;
  private selectedPainting?: string;
  private lathe?: LatheSelection;
  private fitting?: Fitting;
  private clothing!: WornClothing;
  private chimePending = false;
  private readonly hover = (pointer: Phaser.Input.Pointer) => {
    const p = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    this.highlight(this.shop ? undefined : placeAt(p.x, p.y));
  };
  private leaving = false;
  private facing: Vector2Like = { x: 0, y: 1 };
  private status = '';
  private destination!: Phaser.GameObjects.Graphics;
  private readonly onResize = () => this.resize();
  private readonly onKey = (event: KeyboardEvent) => {
    if (this.shop) {
      if (event.key === 'Escape') { event.preventDefault(); audioSystem.play('ui-click'); this.closeShop(); }
      if (event.key === 'Tab') {
        const controls = [...this.root.querySelectorAll<HTMLElement>('.market-shop button:not(:disabled), .market-shop summary')];
        const first = controls[0], last = controls[controls.length - 1];
        const focused = document.activeElement;
        if (focused?.matches('[data-shop-item]')) {
          const direction = event.shiftKey ? Node.DOCUMENT_POSITION_PRECEDING : Node.DOCUMENT_POSITION_FOLLOWING;
          const nearby = controls.filter(control => focused.compareDocumentPosition(control) & direction);
          event.preventDefault();
          (event.shiftKey ? nearby.at(-1) ?? last : nearby[0] ?? first)?.focus();
        } else if (event.shiftKey && focused === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && focused === last) { event.preventDefault(); first?.focus(); }
      }
      return;
    }
    if (event.key.toLowerCase() === 'e' && this.nearestVendor) { event.preventDefault(); audioSystem.play('ui-click'); this.openShop(this.nearestVendor); }
    if (event.key === 'Escape') { audioSystem.play('ui-click'); this.returnToTitle(); }
  };

  constructor() { super('MarketScene'); }

  create(data: { characterId?: string; weaponId?: AnyWeaponId; review?: boolean; vendorId?: PlaceId } = {}): void {
    this.path = []; this.visiting = undefined; this.shop = undefined; this.nearestVendor = undefined;
    this.facing = { x: 0, y: 1 };
    this.status = ''; this.zoomed = false; this.leaving = false;
    this.highlighted = undefined; this.selectedPainting = undefined; this.chimePending = false;
    audioSystem.attachScene(this);
    audioSystem.setMusicMode('market');
    this.preview = import.meta.env.DEV && Boolean(data.review);
    this.progress = this.preview ? new MarketProgress(null) : marketProgress;
    if (this.preview) {
      this.progress.settleRun('market-preview-purse', 90);
      for (let i = 0; i < 6; i++) this.progress.collectRock(`market-preview-rock-${i}`);
    }
    this.progress.refresh();
    this.character = getPlayerCharacter(data.characterId);
    this.weaponId = this.preview ? data.weaponId ?? 'spell' : this.progress.equippedWeapon;
    this.anims.resumeAll();
    document.getElementById('game-root')?.classList.remove('in-run');
    this.cameras.main.setBackgroundColor('#223b31');
    this.add.image(WIDTH / 2, HEIGHT / 2, 'newnan-market-square').setDisplaySize(WIDTH, HEIGHT).setDepth(-100);
    this.world = new MarketWorld(this); this.world.create();
    this.player = this.add.sprite(807, 772, this.character.textureKey).setScale(this.character.scale * 1.25).setOrigin(.5, this.character.footOriginY ?? 1);
    this.player.play(this.character.idleAnimation.key);
    this.clothing = new WornClothing(this, this.player, this.character);
    this.cosmetic = new CosmeticGlow(this);
    this.destination = this.add.graphics().setDepth(10);
    this.player.setDepth(this.player.y);
    this.keys = { w: this.input.keyboard!.addKey('W'), a: this.input.keyboard!.addKey('A'), s: this.input.keyboard!.addKey('S'), d: this.input.keyboard!.addKey('D'),
      up: this.input.keyboard!.addKey('UP'), down: this.input.keyboard!.addKey('DOWN'), left: this.input.keyboard!.addKey('LEFT'), right: this.input.keyboard!.addKey('RIGHT') };
    this.root = document.getElementById('ui-root')!;
    this.root.classList.remove('run-frozen', 'low-health');
    this.root.innerHTML = `<div class="market-ui">
      <div class="margin-notes"></div>
      <header class="market-header">
        <button class="market-back" aria-label="Return to title">${icon('arrow')}</button>
        <div class="town-name"><span class="market-eyebrow">Newnan, Georgia</span><h1>Market Day</h1></div>
        <button class="town-story" data-vendor="clock">
          ${newnanArt('bell')}<span><small>Town story · <span data-note="clock"></span></small>The Missing Chime</span>
        </button>
        <div class="market-balances">
          <div class="market-purse" aria-label="Gold balance">${icon('gold')}<strong data-gold></strong><span>Gold</span></div>
          <div class="market-purse market-purse-rocks" aria-label="Rare rocks balance">${icon('rock')}<strong data-rocks></strong><span>Rocks</span></div>
        </div>
        <button class="market-adventure">To the woods ${icon('arrow')}</button>
      </header>
      <div class="market-map-tools"><button class="market-zoom" aria-label="Look closer at the square">+</button></div>
      <div class="market-interact" hidden><button type="button"></button></div>
      <footer class="market-footer">
        <div class="market-directions">
          <span class="square-help">Walk with WASD or arrows · E to visit · Click a building to walk there</span>
          <span class="touch-help">Tap a building to walk there</span>
          <span class="square-place" hidden></span>
          <span>Choose a shop below to enter</span>
        </div>
        <nav class="market-directory" aria-label="Market shops">${DIRECTORY.map(v =>
          `<button data-vendor="${v.id}" title="${v.name} · ${v.keeper} · ${v.tagline}">
            ${newnanArt(v.id)}<span><strong>${v.label}</strong><small data-note="${v.id}"></small></span>
          </button>`
        ).join('')}</nav>
      </footer>
      <div class="market-toast" role="status" aria-live="polite" hidden></div>
      ${this.preview ? '<div class="market-preview">Preview purse · changes stay in this preview</div>' : ''}
    </div>`;
    this.refreshHeaderBalances();
    this.root.querySelector('.margin-notes')!.addEventListener('click', event => {
      const target = (event.target as Element).closest<HTMLButtonElement>('[data-shortcut]');
      if (!target) return;
      audioSystem.play('ui-click');
      this.enter(target.dataset.shortcut as PlaceId);
    });
    this.root.querySelector('.market-back')!.addEventListener('click', () => { audioSystem.play('ui-click'); this.returnToTitle(); });
    this.root.querySelector('.market-adventure')!.addEventListener('click', () => { audioSystem.play('ui-click'); this.startAdventure(); });
    this.root.querySelector('.market-zoom')!.addEventListener('click', () => { audioSystem.play('ui-click'); this.zoomed = !this.zoomed; this.resize(); });
    this.root.querySelector('.market-interact button')!.addEventListener('click', () => { if (this.nearestVendor) { audioSystem.play('ui-click'); this.openShop(this.nearestVendor); } });
    this.root.querySelectorAll<HTMLButtonElement>('[data-vendor]').forEach(button => {
      button.addEventListener('click', () => {
        audioSystem.play('ui-click');
        this.enter(button.dataset.vendor as PlaceId);
      });
    });
    this.input.on('pointerdown', this.onMapClick, this);
    this.input.on('pointermove', this.hover);
    window.addEventListener('keydown', this.onKey);
    this.scale.on('resize', this.onResize);
    this.resize();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup());
    if (this.preview || data.vendorId) {
      const requested = data.vendorId ?? new URLSearchParams(location.search).get('shop');
      const vendor = this.world.vendors.find(v => v.id === requested);
      if (vendor) this.enter(vendor.id);
    }
    if (!this.preview && this.progress.storageStatus !== 'ready') this.notify('Your browser cannot save this purse yet. Purchases will stay for this session.');
  }

  private highlight(id?: PlaceId): void {
    if (this.highlighted === id) return;
    this.highlighted = id;
    this.input.setDefaultCursor(id ? 'pointer' : 'default');
    const place = this.root.querySelector<HTMLElement>('.square-place')!;
    place.hidden = !id;
    if (id) place.textContent = `${PLACES[id].name} · ${PLACES[id].keeper}`;
    this.root.querySelectorAll<HTMLButtonElement>('[data-vendor]').forEach(button =>
      button.classList.toggle('highlighted', button.dataset.vendor === id));
  }

  private onMapClick(pointer: Phaser.Input.Pointer): void {
    if (this.shop || this.leaving) return;
    const p = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const vendor = placeAt(p.x, p.y);
    if (p.x < 0 || p.x > WIDTH || p.y < 0 || p.y > HEIGHT || (!vendor && p.y < 510)) return;
    this.visiting = vendor;
    const goal = vendor ? { x: STOPS[vendor].interactionX, y: STOPS[vendor].interactionY } : p;
    this.path = this.world.findPath(this.player, goal);
    this.drawDestination();
  }

  /** The directory doubles as accessible fast travel, even when a shop is off camera. */
  private enter(id: PlaceId, painting?: string): void {
    const { interactionX, interactionY } = STOPS[id];
    this.player.setPosition(interactionX, interactionY).setDepth(interactionY);
    this.openShop(id, painting);
  }

  private drawDestination(): void {
    this.destination.clear();
    const point = this.path[this.path.length - 1];
    if (point) this.destination.lineStyle(2, 0xffe3a0, .9).strokeEllipse(point.x, point.y, 30, 14);
  }

  update(_time: number, delta: number): void {
    if (!this.world || this.leaving) return;
    const dt = Math.min(delta, 50); this.world.update(dt);
    if (this.shop) { this.cosmetic.update(dt, this.player, this.progress.equippedCosmetics); return; }
    let dx = Number(this.keys.d.isDown || this.keys.right.isDown) - Number(this.keys.a.isDown || this.keys.left.isDown);
    let dy = Number(this.keys.s.isDown || this.keys.down.isDown) - Number(this.keys.w.isDown || this.keys.up.isDown);
    if (dx || dy) { this.path = []; this.visiting = undefined; this.destination.clear(); }
    let travel = (this.visiting ? 400 : 265) * dt / 1000;
    if (!dx && !dy && this.path.length) {
      const target = this.path[0], distance = Phaser.Math.Distance.Between(this.player.x,this.player.y,target.x,target.y);
      if (distance < 5) this.path.shift();
      else { dx = target.x - this.player.x; dy = target.y - this.player.y; travel = Math.min(travel, distance); }
    }
    const length = Math.hypot(dx, dy), before = {x:this.player.x,y:this.player.y};
    const safe = length ? this.world.move(before, {x:before.x + dx/length*travel,y:before.y + dy/length*travel},18) : before;
    this.player.setPosition(safe.x,safe.y).setDepth(safe.y);
    this.cosmetic.update(dt, this.player, this.progress.equippedCosmetics);
    const moving = Math.hypot(safe.x-before.x,safe.y-before.y) > .01;
    if (moving) this.facing = { x: (safe.x-before.x)/travel, y: (safe.y-before.y)/travel };
    const animation = moving ? this.character.animationForDirection(this.facing) : this.character.idleForDirection?.(this.facing) ?? this.character.idleAnimation;
    this.player.play(animation.key,true).setFlipX(Boolean(animation.flipX));
    if (!this.path.length) this.destination.clear();
    const closest = this.world.vendors.map(v => ({v,d:Phaser.Math.Distance.Between(safe.x,safe.y,v.interactionX,v.interactionY)})).sort((a,b)=>a.d-b.d)[0];
    const nearest = closest.d < 86 ? closest.v.id : undefined;
    const prompt = this.root.querySelector<HTMLElement>('.market-interact')!;
    if (nearest && nearest !== this.nearestVendor) {
      prompt.querySelector('button')!.innerHTML = `<kbd>E</kbd> ${PLACES[nearest].name}`;
    }
    this.nearestVendor = nearest;
    prompt.hidden = !nearest || !!this.visiting;
    if (this.visiting && nearest === this.visiting && closest.d < 28) this.openShop(this.visiting);
  }

  private refreshHeaderBalances(): void {
    const profile = this.progress.profile;
    this.clothing.wear(profile.newnan);
    this.root.querySelector('[data-gold]')!.textContent = String(profile.gold);
    this.root.querySelector('[data-rocks]')!.textContent = String(profile.rocks);
    this.root.querySelectorAll<HTMLElement>('[data-note]').forEach(note => {
      note.textContent = directoryNote(note.dataset.note as PlaceId, profile);
    });
    this.world.restored = isStoryComplete(profile);
    this.root.querySelector('.margin-notes')!.innerHTML = marginNotes(profile);
    this.root.querySelector('.town-story')!.classList.toggle('restored', this.world.restored);
  }

  private openShop(id: PlaceId, painting?: string): void {
    this.highlight(undefined);
    this.path = []; this.visiting = undefined; this.destination.clear(); this.shop = id;
    this.selectedPainting = painting;
    this.status = '';
    this.root.querySelector('.market-shop-overlay')?.remove();
    this.root.querySelector<HTMLElement>('.market-toast')!.hidden = true;
    const idle = this.character.idleForDirection?.(this.facing) ?? this.character.idleAnimation;
    this.player.play(idle.key,true).setFlipX(Boolean(idle.flipX));
    this.root.querySelector<HTMLElement>('.market-interact')!.hidden = true;
    this.progress.refresh();
    this.lathe = id === 'vince' ? { id: featuredOrnament(this.progress.profile.newnan) } : undefined;
    this.fitting = id === 'tailor' ? { id: this.progress.profile.newnan.equippedGarment ?? 'vest', view: 'front' } : undefined;
    this.refreshHeaderBalances();
    this.root.querySelector('.market-ui')?.setAttribute('inert', '');
    this.renderShop();
  }

  private renderShop(focusItem?: string, focusBuyMode?: string, purchasedLevel?: number): void {
    const previousShop = this.root.querySelector<HTMLElement>('.market-shop');
    const previousScroll = previousShop?.scrollTop ?? 0;
    const journalOpen = previousShop?.querySelector<HTMLDetailsElement>('.market-treasure-journal')?.open ?? false;
    this.root.querySelector('.market-shop-overlay')?.remove();
    if (!this.shop) return;
    const vendor = PLACES[this.shop];
    const profile = this.progress.profile;
    const stock = MARKET_ITEMS.filter(item => item.vendorId === this.shop && item.kind !== 'character');
    const showTrackReceipt = Boolean(this.status && stock.some(item => item.id === focusItem && item.track));
    const treasureJournal = this.shop === 'curios' ? renderTreasureJournal(profile.discoveredTreasures, journalOpen) : '';
    const outfitterSlots = this.shop === 'outfitter'
      ? `<div class="outfitter-slots" aria-label="Equipped cosmetic slots">${COSMETIC_SLOTS.map(slot => {
        const equippedId = profile.equippedCosmetics[slot];
        const equippedName = equippedId ? (MARKET_ITEMS.find(item => item.id === equippedId)?.name ?? equippedId) : 'Empty';
        return `<span class="${equippedId ? 'slot-active' : ''}"><strong>${COSMETIC_SLOT_LABELS[slot]}</strong><small>${equippedName}</small></span>`;
      }).join('')}</div>`
      : '';
    const panel = document.createElement('div'); panel.className='market-shop-overlay';
    const custom = newnanShop(this.shop, profile, this.selectedPainting, this.lathe, this.fitting);
    const craft = this.fitting ?? this.lathe;
    const inventory = custom ?? `<div class="shop-summary"><span>${icon('leaf')} Yours for every future adventure</span><div class="shop-currencies"><b>${icon('gold')} ${profile.gold} gold</b><b class="shop-rock-balance">${icon('rock')} ${profile.rocks} rocks</b></div></div>${treasureJournal}${outfitterSlots}<div class="market-items">${this.shop==='forge'?`<article class="market-item fully-owned" data-shop-item="spell" tabindex="-1"><div class="market-item-art">${marketItemIcon('charm')}<span>${this.weaponId==='spell'?'✓ EQUIPPED':'✓ OWNED'}</span></div><h3>${WEAPONS.spell.name}</h3><p class="market-item-story">${WEAPONS.spell.description}</p><p class="market-item-rule">Your starting weapon. Always available.</p><button data-weapon="spell" ${this.weaponId==='spell'?'disabled':''}>${this.weaponId==='spell'?'Equipped':'Equip'}</button></article>`:''}${stock.map(item=>{
      const preview=marketItemPreview(this,item,this.character.id);
      const artwork=preview?`<img class="market-item-preview" src="${preview}" alt="${item.name} preview">`:marketItemIcon(item.icon);
      const rank=profile.ranks[item.id]??0,price=marketItemPrice(item.id,rank),full=price===null;
      const currency=marketItemCurrency(item);
      const wallet=currency==='rocks'?profile.rocks:profile.gold;
      if (item.track) {
        const received = showTrackReceipt && focusItem === item.id;
        const reachedMilestone = received && purchasedLevel !== undefined && purchasedLevel % MARKET_MILESTONE_INTERVAL === 0;
        const receipt = received ? `<p class="market-track-receipt">${reachedMilestone ? icon('star') : ''}${this.status}</p>` : '';
        return `<article class="market-item market-track ${full ? 'fully-owned' : ''} ${reachedMilestone ? 'milestone-earned' : ''}" data-shop-item="${item.id}" tabindex="-1" style="--item-color:#${item.accent.toString(16)}">
          <div class="market-item-art">${artwork}<span>Level ${rank} / ${item.maxRank}</span></div>
          <h3>${item.name}</h3><p class="market-item-story">${item.description}</p>
          ${renderUpgradeTrack(item, rank, wallet, currency, receipt)}
        </article>`;
      }
      const affordable=!full&&wallet>=price;
      const cosmetic=item.kind==='cosmetic';
      const slot=cosmetic?(item.cosmeticSlot??getCosmeticSlot(item.id)):null;
      const weaponTarget=item.kind==='weapon'?weaponForMarketItem(item.id):undefined;
      const equipped=slot?profile.equippedCosmetics[slot]===item.id:Boolean(weaponTarget&&this.weaponId===weaponTarget);
      const currencyIcon=icon(currency==='rocks'?'rock':'gold');
      const unitLabel=currency==='rocks'?(price===1?'rock':'rocks'):'gold';
      const shortfallUnit=currency==='rocks'?(price!==null&&price-wallet===1?'rare rock':'rare rocks'):'gold';
      const badgeText=equipped
        ?(slot?`${COSMETIC_SLOT_LABELS[slot].toUpperCase()} · ✓ EQUIPPED`:'✓ EQUIPPED')
        :full
        ?(slot?`${COSMETIC_SLOT_LABELS[slot].toUpperCase()} · ✓ OWNED`:'✓ OWNED')
        :rank
        ?`RANK ${rank} / ${item.maxRank}`
        :slot
        ?`${COSMETIC_SLOT_LABELS[slot].toUpperCase()} · COSMETIC`
        :item.kind
        ?'PERMANENT UNLOCK'
        :currency==='rocks'
        ?'RARE ROCK CURIO'
        :'PERMANENT UPGRADE';
      const action=item.kind==='weapon'&&full&&weaponTarget
        ? `<button data-weapon="${weaponTarget}" ${equipped?'disabled':''}>${equipped?'Equipped':'Equip'}</button>`
        : cosmetic&&full&&slot
        ? `<button data-equip="${item.id}" data-slot="${slot}" data-equipped="${equipped?'1':'0'}">${equipped?'Unequip':'Equip'}</button>`
        : `<button data-buy="${item.id}" ${!affordable?'disabled':''}>${full?(item.kind?'Unlocked':'Fully upgraded'):`${currencyIcon} ${price} ${unitLabel} <span>${item.kind==='weapon'?'Unlock':rank?'Improve':'Buy'}</span>`}</button>`;
      return `<article class="market-item ${full?'fully-owned':''} ${currency==='rocks'?'rock-curio':''}" data-shop-item="${item.id}" tabindex="-1"><div class="market-item-art" style="--item-color:#${item.accent.toString(16)}">${artwork}<span>${badgeText}</span></div><h3>${item.name}</h3><p class="market-item-story">${item.description}</p><div class="market-item-benefits"><span><small>YOU HAVE</small>${rank?marketItemBenefit(item.id,rank):'Not owned yet'}</span>${!full?`<span><small>AFTER THIS PURCHASE</small><b>${marketItemBenefit(item.id,rank+1)}</b></span>`:''}</div><p class="market-item-rule">${item.effect}</p>${action}${!full&&!affordable?`<small class="market-shortfall">${price-wallet} more ${shortfallUnit} needed</small>`:!item.kind?`<small class="market-shortfall">${rank} / ${item.maxRank} ranks owned</small>`:''}</article>`;
    }).join('')}</div><p class="shop-note">Gold starts at level 3 (Lv 10: 5, Lv 15: 7, Lv 20: 10, +1 per level after). Rare rocks drop in the woods.</p>`;
    panel.innerHTML = `<section class="market-shop shop-${this.shop}" role="dialog" aria-modal="true" aria-labelledby="shop-title" aria-describedby="shop-greeting">
      <button class="shop-close" aria-label="Close shop">${icon('cross')}</button>
      ${shopHeading(vendor.id, profile)}
      ${inventory}
      ${craft ? '' : `<div class="shop-feedback ${showTrackReceipt ? 'visually-hidden' : ''}" role="status"></div>`}
      ${this.chimePending ? '<button class="square-action chime-notice" data-destination="clock">The clock is ringing! Read the ending</button>' : ''}
    </section>`;
    this.root.append(panel);
    if (this.fitting) {
      const pose = panel.querySelector<HTMLImageElement>('[data-fitting]')!;
      pose.src = fittingPortrait(this, this.character, this.fitting.id, Number(pose.dataset.fitting), this.fitting.view);
    }
    panel.addEventListener('click', event => {
      const button = (event.target as Element).closest<HTMLButtonElement>('button');
      if (!button) return;
      const { destination, painting, turning, preview, garment, view } = button.dataset;
      if (destination) {
        audioSystem.play('ui-click');
        this.chimePending = false;
        if (destination === 'woods') this.startAdventure();
        else this.enter(destination as PlaceId, destination === 'hall' && this.world.restored ? 'chime' : undefined);
      } else if (painting) {
        audioSystem.play('ui-click');
        this.selectedPainting = painting;
        this.renderShop(painting);
      } else if (craft && (turning || preview || garment || view)) {
        audioSystem.play('ui-click');
        this.status = '';
        if (turning && this.lathe) this.lathe.id = turning as LatheSelection['id'];
        else if (garment && this.fitting) this.fitting.id = garment as Fitting['id'];
        else if (view && this.fitting) this.fitting.view = view as Fitting['view'];
        else craft.preview = preview === 'back' || craft.preview === Number(preview) ? undefined : Number(preview);
        this.renderShop();
        const control = turning ? `[data-turning="${turning}"]`
          : garment ? `[data-garment="${garment}"]` : view ? `[data-view="${view}"]`
          : preview === 'back' ? '.lathe-actions button:enabled' : `[data-preview="${preview}"]`;
        const focus = this.root.querySelector<HTMLElement>(control) ?? this.root.querySelector<HTMLElement>('.lathe-bench');
        focus?.focus({ preventScroll: true });
      } else if (button.dataset.trade) {
        const { success, text, milestone, pristine } = trade(this.progress, button);
        this.status = text;
        const restored = this.world.restored;
        this.refreshHeaderBalances();
        if (!restored && this.world.restored) {
          this.chimePending = true;
          audioSystem.play('courthouse-chime');
        } else audioSystem.play(pristine ? 'awakening' : milestone ? 'level' : success ? 'upgrade-pick' : 'ui-click');
        this.renderShop(button.dataset.id, button.dataset.buyMode);
        if (milestone) this.root.querySelector('.lathe-case, .tailor')?.classList.add('new-finish');
      }
    });
    panel.querySelector('.shop-close')!.addEventListener('click',()=>{audioSystem.play('ui-click');this.closeShop();});
    panel.addEventListener('click',event=>{if(event.target===panel){audioSystem.play('ui-click');this.closeShop();}});
    panel.querySelectorAll<HTMLButtonElement>('[data-weapon]').forEach(button=>button.addEventListener('click',()=>{
      const id=button.dataset.weapon as AnyWeaponId;
      if(this.progress.equipWeapon(id)) {
        audioSystem.play('upgrade-pick');
        this.weaponId=id;
        this.status=`${WEAPONS[id].name} equipped for your next adventure.`;
        if(this.progress.storageStatus!=='ready') this.status+=' Saved for this preview or session.';
      } else {
        audioSystem.play('ui-click');
      }
      this.renderShop(button.closest<HTMLElement>('[data-shop-item]')?.dataset.shopItem);
    }));
    panel.querySelectorAll<HTMLButtonElement>('[data-equip]').forEach(button=>button.addEventListener('click',()=>{
      const itemId=button.dataset.equip as CosmeticId;
      const slot=button.dataset.slot as CosmeticSlot;
      const wasEquipped=button.dataset.equipped==='1';
      const itemName=MARKET_ITEMS.find(item=>item.id===itemId)?.name??itemId;
      if(this.progress.equipCosmeticSlot(slot,wasEquipped?null:itemId)) {
        audioSystem.play('upgrade-pick');
        this.status=wasEquipped?`${itemName} unequipped.`:`${itemName} equipped in your ${COSMETIC_SLOT_LABELS[slot].toLowerCase()} slot.`;
      } else {
        audioSystem.play('ui-click');
      }
      if(this.progress.storageStatus!=='ready') this.status+=' Saved for this preview or session.';
      this.renderShop(itemId);
    }));
    panel.querySelectorAll<HTMLButtonElement>('[data-buy]').forEach(button=>button.addEventListener('click',()=>{
      const boughtId=button.dataset.buy!;
      const item=MARKET_ITEMS.find(item=>item.id===boughtId)!;
      const { buyMode, fromRank, toRank } = button.dataset;
      const quote = item.track ? { fromRank: Number(fromRank), toRank: Number(toRank) } : undefined;
      const result=this.progress.purchase(boughtId, quote);
      if (result.status==='purchased') {
        audioSystem.play('upgrade-pick');
        const weaponTarget = item.kind==='weapon' ? weaponForMarketItem(item.id) : undefined;
        if (weaponTarget && this.progress.equipWeapon(weaponTarget)) {
          this.weaponId = weaponTarget;
        }
        if (item.track) {
          const reached = result.rank === item.maxRank ? 'mastered at level' : result.rank % MARKET_MILESTONE_INTERVAL === 0 ? 'reached milestone level' : 'reached level';
          this.status = `${item.name} ${reached} ${result.rank}. ${marketItemBenefit(item.id, result.rank)}.`;
        } else {
          this.status=`${item.name} is yours. ${ weaponTarget ? `${WEAPONS[weaponTarget].name} equipped for your next adventure.` : `${marketItemBenefit(item.id,result.rank)}.` }${item.kind==='cosmetic'?' Equip it here to wear it.':''}`;
        }
        if (!result.saved) this.status += ' Saved for this preview or session.';
      } else {
        audioSystem.play('ui-click');
        if (result.status==='insufficient-rocks') {
          this.status='You need a few more rare rocks from the woods first.';
        } else if (result.status==='insufficient-gold') {
          this.status='Your purse has changed. Earn a little more gold first.';
        } else if (result.status === 'rank-changed' || result.status === 'invalid-target') {
          this.status = 'Your upgrade options have changed. Review the new prices and levels.';
        } else {
          this.status='This item is already fully upgraded.';
        }
      }
      this.refreshHeaderBalances();
      this.renderShop(boughtId, buyMode, result.status === 'purchased' ? result.rank : undefined);
    }));
    panel.querySelector<HTMLElement>('.market-shop')!.scrollTop = previousScroll;
    const card = focusItem ? panel.querySelector<HTMLElement>(`[data-shop-item="${focusItem}"]`) : null;
    const previousAction = focusBuyMode ? card?.querySelector<HTMLButtonElement>(`[data-buy-mode="${focusBuyMode}"]:not(:disabled)`) : null;
    const focus = previousAction ?? card?.querySelector<HTMLButtonElement>('button:not(:disabled)') ?? card;
    if (craft && card) {
      const action = previousAction ?? card.querySelector<HTMLButtonElement>('.lathe-actions button:enabled');
      (action ?? card).focus({ preventScroll: true });
    } else if (this.shop === 'hall' && focusItem) {
      panel.querySelector<HTMLButtonElement>(`[data-painting="${focusItem}"]`)?.focus({ preventScroll: true });
      panel.querySelector('.hall-detail')?.scrollIntoView({ block: 'nearest' });
    } else if (focus) {
      focus.focus({ preventScroll: true });
      focus.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    } else {
      panel.querySelector<HTMLButtonElement>('.shop-close')?.focus({ preventScroll: true });
    }
    const status = this.status;
    if (status) {
      const feedback = panel.querySelector<HTMLElement>('.shop-feedback, .lathe-receipt')!;
      requestAnimationFrame(() => { feedback.textContent = status; });
      this.time.delayedCall(4000, () => { feedback.textContent = ''; });
    }
  }

  private closeShop(): void {
    if (this.chimePending) {
      this.chimePending = false;
      this.enter('clock');
      return;
    }
    const previous = this.shop;
    this.nearestVendor = undefined;
    this.shop=undefined;this.status='';this.root.querySelector('.market-shop-overlay')?.remove();
    this.root.querySelector('.market-ui')?.removeAttribute('inert');
    this.root.querySelector<HTMLButtonElement>(`[data-vendor="${previous}"]`)?.focus({preventScroll:true});
  }

  private notify(message:string):void {
    const toast=this.root.querySelector<HTMLElement>('.market-toast')!;toast.textContent=message;toast.hidden=false;
    this.time.delayedCall(3500,()=>{if(toast.textContent===message)toast.hidden=true;});
  }

  private resize(): void {
    const width=this.scale.width,height=this.scale.height;
    const top=this.root.querySelector<HTMLElement>('.market-header')!.offsetHeight;
    const bottom=this.root.querySelector<HTMLElement>('.market-footer')!.offsetHeight;
    const viewHeight=Math.max(1,height-top-bottom),fit=Math.min(width/WIDTH,viewHeight/HEIGHT);
    this.root.querySelector<HTMLElement>('.market-ui')!.style.setProperty('--footer', bottom + 'px');
    const zoom = this.zoomed ? Math.max(fit * 1.65, Math.min(1, viewHeight / 540)) : fit;
    const viewportWidth = Math.min(width, WIDTH*zoom);
    const viewportHeight = Math.min(viewHeight, HEIGHT*zoom);
    const viewportY = top+(viewHeight-viewportHeight)/2;
    const viewportX = (width-viewportWidth)/2;
    const ui = this.root.querySelector<HTMLElement>('.market-ui')!;
    ui.classList.toggle('wide-map', viewportX >= 148 && viewportHeight >= 380);
    ui.classList.toggle('tall-map', (viewHeight - viewportHeight) >= 274 && width >= 325);
    const styles = ui.style;
    styles.setProperty('--top-bar', top + 'px');
    styles.setProperty('--map-x', viewportX + 'px');
    styles.setProperty('--map-y', viewportY + 'px');
    styles.setProperty('--map-b', viewportY + viewportHeight + 'px');
    styles.setProperty('--map-r', viewportX + viewportWidth + 'px');
    this.cameras.main.setViewport((width-viewportWidth)/2,viewportY,viewportWidth,viewportHeight).setBounds(0,0,WIDTH,HEIGHT).setZoom(zoom);
    const mapTools=this.root.querySelector<HTMLElement>('.market-map-tools')!;
    mapTools.style.top=`${viewportY+16}px`; mapTools.style.right=`${(width-viewportWidth)/2+16}px`;

    if(this.zoomed)this.cameras.main.startFollow(this.player,true,.12,.12);
    else {this.cameras.main.stopFollow();this.cameras.main.centerOn(WIDTH/2,HEIGHT/2);}
    const button=this.root?.querySelector<HTMLButtonElement>('.market-zoom');
    if(button){button.textContent=this.zoomed?'−':'+';button.setAttribute('aria-label',this.zoomed?'See the whole square':'Look closer at the square');}
  }

  private returnToTitle():void {if(this.leaving)return;this.leaving=true;this.scene.start('StartScene',{skipReview:true,characterId:this.character.id,weaponId:this.weaponId});}
  private startAdventure(): void {
    if (this.leaving) return;
    this.leaving = true;
    this.scene.start('BootScene', {
      target: 'GameScene',
      sceneData: { characterId: this.character.id, weaponId: this.weaponId, skipReview: true,
        previewProfile: this.preview ? this.progress.beginRun() : undefined }
    });
  }
  private cleanup():void {
    window.removeEventListener('keydown',this.onKey);this.scale.off('resize',this.onResize);
    this.input.off('pointermove', this.hover);
    this.input.setDefaultCursor('default');
    this.input.off('pointerdown',this.onMapClick,this);this.world?.destroy();this.root.innerHTML='';
  }
}
