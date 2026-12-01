import type { WeaponId } from '../core/types';

export type TreasureId = 'pocket-scarecrow' | 'honeycomb-jar' | 'traveling-marionette'
  | 'mothkeepers-pin' | 'borrowed-herd-banner' | 'autumn-hourglass'
  | 'briar-reach' | 'wide-cut' | 'riposte';
export type TreasureRarity = 'rare' | 'epic' | 'legendary';

export interface TreasureDefinition {
  id: TreasureId;
  name: string;
  rarity: TreasureRarity;
  description: string;
  hint: string;
  weaponId?: WeaponId;
}

export const TREASURE_EFFECTS = {
  scarecrow: { cooldownMs: 12_000, durationMs: 2_000, range: 220 },
  honeycomb: { cooldownMs: 20_000, durationMs: 12_000, heal: 8 },
  marionette: { crystals: 12, damageScale: .5 },
  moth: { heal: 25, gold: 5 },
  herd: { cooldownMs: 30_000, durationMs: 820, speed: 650, halfWidth: 75, damage: 80, damagePerLevel: 4 },
  hourglass: { rewindMs: 3_000, healthFraction: .25, recoveryMs: 500 }
} as const;

export const SWORD_TREASURE_EFFECTS = {
  briarReach: 32,
  wideCutDegrees: 55,
  riposteDamageMultiplier: 1.75
} as const;

export const TREASURES: readonly TreasureDefinition[] = [
  { id: 'pocket-scarecrow', name: 'Pocket Scarecrow', rarity: 'rare',
    description: 'Dash to leave a straw gnome that distracts nearby foes for 2 seconds. Recharges in 12 seconds.',
    hint: 'An occasional find in ordinary treasure chests.' },
  { id: 'honeycomb-jar', name: 'Honeycomb Jar', rarity: 'rare',
    description: 'Taking damage leaves a honeycomb that heals 8 HP. Pick it up within 12 seconds. Recharges in 20 seconds.',
    hint: 'An occasional find in ordinary treasure chests.' },
  { id: 'traveling-marionette', name: 'Traveling Marionette', rarity: 'epic',
    description: 'Collect 12 XP crystals to have your companion echo your next weapon volley at half damage.',
    hint: 'An uncommon find in ordinary treasure chests.' },
  { id: 'mothkeepers-pin', name: 'Mothkeeper’s Pin', rarity: 'epic',
    description: 'The next elite chest releases a moth that leads you to 25 HP or 5 gold. One cache per run.',
    hint: 'An uncommon find in ordinary treasure chests.' },
  { id: 'borrowed-herd-banner', name: 'Borrowed Herd Banner', rarity: 'legendary',
    description: 'Dash to lead a ghostly deer stampede down your path. Recharges in 30 seconds.',
    hint: 'A very rare find in ordinary chests. You can also earn it by dodging a full herd charge and defeating Wonky.' },
  { id: 'autumn-hourglass', name: 'Autumn Hourglass', rarity: 'legendary',
    description: 'Survive a lethal hit by rewinding 3 seconds of movement and returning with 25% health. Once per run.',
    hint: 'A very rare find in ordinary chests. You can also earn it by dodging two dives and defeating King Frankie.' }
];

export const SWORD_TREASURES: readonly TreasureDefinition[] = [
  { id: 'briar-reach', name: 'Briar Reach', rarity: 'rare', weaponId: 'sword',
    description: `Sword swings reach ${SWORD_TREASURE_EFFECTS.briarReach} pixels farther.`,
    hint: 'Found in ordinary treasure chests while wielding the Briarblade Sword.' },
  { id: 'wide-cut', name: 'Wide Cut', rarity: 'rare', weaponId: 'sword',
    description: `Sword swings sweep through a ${SWORD_TREASURE_EFFECTS.wideCutDegrees}° wider arc.`,
    hint: 'Found in ordinary treasure chests while wielding the Briarblade Sword.' },
  { id: 'riposte', name: 'Riposte', rarity: 'rare', weaponId: 'sword',
    description: `After a dash, your next sword swing deals ${Math.round((SWORD_TREASURE_EFFECTS.riposteDamageMultiplier - 1) * 100)}% extra damage.`,
    hint: 'Found in ordinary treasure chests while wielding the Briarblade Sword.' }
];

export const ALL_TREASURES: readonly TreasureDefinition[] = [...TREASURES, ...SWORD_TREASURES];

export function getTreasure(id: string): TreasureDefinition | undefined {
  return ALL_TREASURES.find(treasure => treasure.id === id);
}
