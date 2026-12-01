import type { WeaponId } from '../core/types';
import { displayDamage } from './combatDisplay';

export type ExtraTargetMode = 'bounce' | 'pierce';
export type WeaponBehavior = 'direct' | 'boomerang' | 'lantern';

export const PROJECTILE_DAMAGE_UPGRADE = 8;
const LANTERN_SPLASH_DAMAGE_RATIO = 0.75;
const weaponDamageUpgrade = displayDamage(PROJECTILE_DAMAGE_UPGRADE);

export interface WeaponDefinition {
  id: WeaponId;
  name: string;
  description: string;
  shortTrait: string;
  key: string;
  icon: string;
  extraTargetMode: ExtraTargetMode;
  extraTargetRetention: number;
  baseExtraTargets: number;
  behavior?: WeaponBehavior;
  boomerangRange?: number;
  splashRadius?: number;
  splashDamageRatio?: number;
  cooldownMs: number;
  projectileSpeed: number;
  projectileDamage: number;
  projectileLifetimeMs: number;
  projectileRadius: number;
  projectileCount: number;
  spreadRadians: number;
  texture: string;
  displaySize: number;
  trailColor: number;
  armTexture?: string;
  overlayTexture?: string;
  overlayOrigin?: { x: number; y: number };
  overlayWidth?: number;
  orbitRadius?: number;
  muzzleOffset?: number;
}

export const WEAPON_IDS: WeaponId[] = ['spell', 'crossbow', 'boomerang', 'lantern'];

export const WEAPONS: Record<WeaponId, WeaponDefinition> = {
  spell: {
    id: 'spell',
    name: 'Spell Charm',
    description: 'A spark of woodland magic.',
    shortTrait: 'spell bolts',
    key: '3',
    icon: 'spell',
    extraTargetMode: 'bounce',
    extraTargetRetention: 0.7,
    baseExtraTargets: 0,
    cooldownMs: 850,
    projectileSpeed: 560,
    projectileDamage: 18,
    projectileLifetimeMs: 1250,
    projectileRadius: 7,
    projectileCount: 1,
    spreadRadians: 0.22,
    texture: 'spell-bolt',
    displaySize: 30,
    trailColor: 0x83e4f5
  },
  crossbow: {
    id: 'crossbow',
    name: 'Heartwood Crossbow',
    description: 'Stout quarrels punch through the pack.',
    shortTrait: 'piercing quarrels',
    key: '4',
    icon: 'crossbow',
    extraTargetMode: 'pierce',
    extraTargetRetention: 0.8,
    baseExtraTargets: 1,
    cooldownMs: 1150,
    projectileSpeed: 760,
    projectileDamage: 28,
    projectileLifetimeMs: 1550,
    projectileRadius: 8,
    projectileCount: 1,
    spreadRadians: 0.14,
    texture: 'crossbow-bolt',
    displaySize: 38,
    trailColor: 0xd5a35c,
    armTexture: 'heartwood-crossbow',
    overlayTexture: 'heartwood-crossbow-top',
    overlayOrigin: { x: 0.39, y: 0.5 },
    overlayWidth: 46,
    orbitRadius: 36,
    muzzleOffset: 64
  },
  boomerang: {
    id: 'boomerang',
    name: 'Timber Boomerang',
    description: 'Carved alder that arcs out and slices back home.',
    shortTrait: 'returning arc',
    key: '5',
    icon: 'boomerang',
    extraTargetMode: 'pierce',
    extraTargetRetention: 0.9,
    baseExtraTargets: 4,
    behavior: 'boomerang',
    boomerangRange: 270,
    cooldownMs: 1050,
    projectileSpeed: 540,
    projectileDamage: 22,
    projectileLifetimeMs: 1850,
    projectileRadius: 13,
    projectileCount: 1,
    spreadRadians: 0.28,
    texture: 'boomerang-blade',
    displaySize: 34,
    trailColor: 0xd9a05b
  },
  lantern: {
    id: 'lantern',
    name: "Will-o'-Wisp Lantern",
    description: 'Looses amber wisps that burst into warm ember clouds.',
    shortTrait: 'ember splash',
    key: '6',
    icon: 'lantern',
    extraTargetMode: 'bounce',
    extraTargetRetention: 0.75,
    baseExtraTargets: 0,
    behavior: 'lantern',
    splashRadius: 84,
    splashDamageRatio: LANTERN_SPLASH_DAMAGE_RATIO,
    cooldownMs: 1200,
    projectileSpeed: 420,
    projectileDamage: 24,
    projectileLifetimeMs: 1050,
    projectileRadius: 10,
    projectileCount: 1,
    spreadRadians: 0.24,
    texture: 'lantern-orb',
    displaySize: 32,
    trailColor: 0xffb347
  }
};

export function getWeapon(id?: string): WeaponDefinition {
  if (id && Object.prototype.hasOwnProperty.call(WEAPONS, id)) {
    return WEAPONS[id as WeaponId];
  }
  return WEAPONS.spell;
}

export const CROSSBOW_STAT_UPGRADES: Partial<Record<string, { title: string; description: string; icon: string }>> = {
  'projectile-damage': {
    title: 'Honed Quarrels', description: `+${weaponDamageUpgrade} quarrel damage`, icon: 'bolt'
  },
  'fire-rate': { title: 'Swift String', description: 'Loose 15% faster', icon: 'clock' },
  'projectile-count': { title: 'Twin Quarrels', description: '+1 quarrel per volley (up to 4 picks)', icon: 'split' }
};

export const WEAPON_STAT_UPGRADES: Partial<Record<WeaponId, Partial<Record<string, { title: string; description: string; icon: string }>>>> = {
  crossbow: CROSSBOW_STAT_UPGRADES,
  boomerang: {
    'projectile-damage': {
      title: 'Seasoned Edge', description: `+${weaponDamageUpgrade} boomerang damage`, icon: 'boomerang'
    },
    'fire-rate': { title: 'Quick Wrist', description: 'Throw 15% faster', icon: 'clock' },
    'projectile-count': { title: 'Twin Arcs', description: '+1 boomerang per cast (up to 4 picks)', icon: 'split' }
  },
  lantern: {
    'projectile-damage': {
      title: 'Brighter Wicks',
      description: `+${weaponDamageUpgrade} wisp damage, +${weaponDamageUpgrade * LANTERN_SPLASH_DAMAGE_RATIO} splash damage`,
      icon: 'lantern'
    },
    'fire-rate': { title: 'Fanned Flame', description: 'Cast 15% faster', icon: 'clock' },
    'projectile-count': { title: 'Lantern Swarm', description: '+1 wisp per cast (up to 4 picks)', icon: 'split' }
  }
};
