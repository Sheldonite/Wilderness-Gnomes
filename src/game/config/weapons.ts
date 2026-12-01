import type { WeaponId } from '../core/types';
import { displayDamage } from './combatDisplay';

export type ExtraTargetMode = 'bounce' | 'pierce';
export type WeaponBehavior = 'direct' | 'boomerang' | 'lantern';

export const PROJECTILE_DAMAGE_UPGRADE = 8;
const LANTERN_SPLASH_DAMAGE_RATIO = 0.75;
const SWORD_DAMAGE_REDUCTION = 0.1;
const SWORD_HIT_HEAL = { chance: 1 / 3, amount: 1 } as const;
const swordHealTrait = `1-in-${1 / SWORD_HIT_HEAL.chance} chance to heal ${SWORD_HIT_HEAL.amount} HP`;
const weaponDamageUpgrade = displayDamage(PROJECTILE_DAMAGE_UPGRADE);

interface WeaponBase {
  id: WeaponId;
  name: string;
  description: string;
  shortTrait: string;
  key: string;
  icon: string;
  cooldownMs: number;
  projectileDamage: number;
  projectileCount: number;
  trailColor: number;
  overlayTexture?: string;
  overlayOrigin?: { x: number; y: number };
  overlayWidth?: number;
  orbitRadius?: number;
}

export interface ProjectileWeaponDefinition extends WeaponBase {
  id: Exclude<WeaponId, 'sword'>;
  extraTargetMode: ExtraTargetMode;
  extraTargetRetention: number;
  baseExtraTargets: number;
  behavior?: WeaponBehavior;
  boomerangRange?: number;
  splashRadius?: number;
  splashDamageRatio?: number;
  projectileSpeed: number;
  projectileLifetimeMs: number;
  projectileRadius: number;
  spreadRadians: number;
  texture: string;
  displaySize: number;
  armTexture?: string;
  muzzleOffset?: number;
}

export interface SwordWeaponDefinition extends WeaponBase {
  id: 'sword';
  behavior: 'sword';
  reach: number;
  arcDegrees: number;
  damageReduction: number;
  hitHeal: { chance: number; amount: number };
}

export type WeaponDefinition = ProjectileWeaponDefinition | SwordWeaponDefinition;

export const WEAPON_IDS: WeaponId[] = ['spell', 'crossbow', 'boomerang', 'lantern', 'sword'];

export const WEAPONS: Record<ProjectileWeaponDefinition['id'], ProjectileWeaponDefinition> & { sword: SwordWeaponDefinition } = {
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
  },
  sword: {
    id: 'sword',
    name: 'Briarblade Sword',
    description: `A leaf-shaped blade that sweeps through nearby foes. Take ${SWORD_DAMAGE_REDUCTION * 100}% less damage while wielding it. Each sword hit has a ${swordHealTrait}.`,
    shortTrait: `close-range cleave · ${SWORD_DAMAGE_REDUCTION * 100}% damage reduction · ${swordHealTrait} per hit`,
    key: '7',
    icon: 'sword',
    behavior: 'sword',
    reach: 94,
    arcDegrees: 105,
    damageReduction: SWORD_DAMAGE_REDUCTION,
    hitHeal: SWORD_HIT_HEAL,
    cooldownMs: 780,
    projectileDamage: 32,
    projectileCount: 1,
    trailColor: 0xcef395,
    overlayTexture: 'briarblade-sword',
    overlayOrigin: { x: 0.22, y: 0.5 },
    overlayWidth: 59,
    orbitRadius: 25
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
  },
  sword: {
    'projectile-damage': { title: 'Honed Blade', description: `+${weaponDamageUpgrade} slash damage`, icon: 'sword' },
    'fire-rate': { title: 'Quick Draw', description: 'Swing 15% faster', icon: 'clock' }
  }
};
