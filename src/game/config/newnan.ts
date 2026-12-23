import type { NewnanProgress } from '../core/MarketProfile';

/** The printed effects and the stats used in combat share the same amounts. */
const labels = {
  health: (n: number) => `+${n} max HP`,
  speed: (n: number) => `+${n}% move speed`,
  damage: (n: number) => `+${n}% weapon damage`,
  power: (n: number) => `+${n}% ability damage`,
  magnet: (n: number) => `+${n}% XP pickup range`,
  armor: (n: number) => `−${n}% damage taken`,
  cooldown: (n: number) => `−${n}% weapon cooldown`,
  recovery: (n: number) => `+${n} HP every 5 seconds`,
  rerolls: (n: number) => `+${n} starting reroll${n === 1 ? '' : 's'}`
};

type Stat = keyof typeof labels;
function bonus(stat: Stat, amount: number) {
  return { stat, amount, effect: labels[stat](amount) };
}

// Ida's first three fittings match the former tier bonuses at levels 0, 10 and 20.
function garment<Id extends string>(id: Id, name: string, description: string, stat: Stat,
  amounts: readonly [number, number, number, number]) {
  return { id, name, description, price: 3, amounts, ...bonus(stat, amounts[0]) };
}

export const GARMENTS = [
  garment('vest', 'Quilted Mill Vest', 'Ida saves a scrap of red mill cloth for the heart pocket.', 'health', [8, 16, 28, 48]),
  garment('boots', 'Depot Boots', 'Yellow laces and soft soles, made for catching the last train.', 'speed', [4, 8, 13, 25]),
  garment('gloves', 'Clockmaker’s Gloves', 'A row of brass studs helps you grip the winding handle.', 'damage', [5, 10, 16, 32]),
  garment('scarf', 'Starlight Scarf', 'Silver thread traces the night sky above the square.', 'power', [6, 12, 20, 40])
] as const;

export type GarmentId = typeof GARMENTS[number]['id'];
export const GARMENT_MAX_LEVEL = 100;
export const GARMENT_INTERVAL = 10;
const LEGACY_GARMENT_TIERS = 3;

/** Each band of twenty levels adds one gold to the per-level price at both stalls. */
function upgradeCost(from: number, to: number, max: number): number | null {
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to <= from || to > max) return null;
  let gold = 0;
  for (let level = from + 1; level <= to; level++) gold += Math.ceil(level / 20);
  return gold;
}

export function garmentCost(from: number, to: number) {
  return upgradeCost(from, to, GARMENT_MAX_LEVEL);
}

/** Spread 80% of the gain over single levels and the remaining 20% over milestones. */
function scaledGain(amount: number, level: number, cap: number, interval: number) {
  const milestones = Math.floor(level / interval);
  return amount * (8 * level + 2 * milestones * interval) / (10 * cap);
}

export function garmentAtLevel(id: GarmentId, requested = 0) {
  const item = GARMENTS.find(item => item.id === id)!;
  const level = Number.isFinite(requested) ? Math.max(0, Math.min(GARMENT_MAX_LEVEL, Math.floor(requested))) : 0;
  const band = Math.min(Math.floor(level / GARMENT_INTERVAL), LEGACY_GARMENT_TIERS - 1);
  const start = band * GARMENT_INTERVAL;
  const end = band === LEGACY_GARMENT_TIERS - 1 ? GARMENT_MAX_LEVEL : start + GARMENT_INTERVAL;
  const growth = item.amounts[band + 1] - item.amounts[band];
  const amount = item.amounts[band] + scaledGain(growth, level - start, end - start, GARMENT_INTERVAL);
  return { ...item, level, ...bonus(item.stat, Number(amount.toFixed(2))) };
}

type Wardrobe = Pick<NewnanProgress, 'garments' | 'garmentLevels'>;

export function isGarmentReceipt(rank: unknown): rank is number {
  return typeof rank === 'number' && Number.isInteger(rank) && rank >= 1 && rank <= LEGACY_GARMENT_TIERS;
}

/** An old tier receipt guarantees its original strength even if the level field is missing. */
export function garmentLevel(progress: Wardrobe, id: GarmentId): number {
  const rank = progress.garments[id];
  if (!isGarmentReceipt(rank)) return 0;
  const floor = (rank - 1) * GARMENT_INTERVAL;
  const level = progress.garmentLevels?.[id] ?? 0;
  return Number.isInteger(level) && level >= floor && level <= GARMENT_MAX_LEVEL ? level : floor;
}

export function wornGarment(progress?: NewnanProgress) {
  const id = progress?.equippedGarment;
  if (!id || !isGarmentReceipt(progress.garments[id]) || !GARMENTS.some(item => item.id === id)) return undefined;
  return garmentAtLevel(id, garmentLevel(progress, id));
}

export const MEALS = [
  { id: 'biscuit', name: 'Honey Biscuit', description: 'Split while hot, with a spoonful of wildflower honey.',
    price: 1, ...bonus('health', 24) },
  { id: 'cobbler', name: 'Peach Cobbler', description: 'Bea saved you the corner piece with twice the crust.',
    price: 2, ...bonus('damage', 18) },
  { id: 'stew', name: 'Brunswick Stew', description: 'A slow simmer of corn, tomatoes and smoky pulled pork.',
    price: 2, ...bonus('recovery', 4) },
  { id: 'tea', name: 'Iced Mint Tea', description: 'Mint from the window box, crushed against the ice.',
    price: 1, ...bonus('speed', 14) }
] as const;

export const ORNAMENTS = [
  { id: 'acorn', name: 'Oak Acorn', description: 'Vince leaves a rough cap above the polished grain.',
    price: 4, ...bonus('health', 5) },
  { id: 'bobbin', name: 'Cherry Bobbin', description: 'A ribbon of heartwood winds around the spindle.',
    price: 6, ...bonus('magnet', 15) },
  { id: 'bell', name: 'Walnut Bell', description: 'Hold it to your ear. There’s a trace of the lost noon chime.',
    price: 9, ...bonus('armor', 3) },
  { id: 'top', name: 'Maple Top', description: 'One last pass on the lathe and it spins without a wobble.',
    price: 12, ...bonus('cooldown', 4) },
  { id: 'finial', name: 'Dogwood Finial', description: 'Vince tips this tiny courthouse spire with gold leaf.',
    price: 16, ...bonus('rerolls', 1) }
] as const;

export type OrnamentId = typeof ORNAMENTS[number]['id'];
export const ORNAMENT_MAX_LEVEL = 100;
export const ORNAMENT_INTERVAL = 10;

export function ornamentCost(from: number, to: number): number | null {
  return upgradeCost(from, to, ORNAMENT_MAX_LEVEL);
}

// Gains beyond the initial purchase. The finial improves weapon damage between whole rerolls.
const ornamentGains: Record<OrnamentId, number> = { acorn: 25, bobbin: 40, bell: 5, top: 5, finial: 10 };

export function ornamentAtLevel(id: OrnamentId, requested = 0) {
  const item = ORNAMENTS.find(item => item.id === id)!;
  const level = Number.isFinite(requested) ? Math.max(0, Math.min(ORNAMENT_MAX_LEVEL, Math.floor(requested))) : 0;
  const gain = scaledGain(ornamentGains[id], level, ORNAMENT_MAX_LEVEL, ORNAMENT_INTERVAL);
  const weaponDamage = id === 'finial' ? gain : 0;
  const amount = id === 'finial' ? item.amount + Math.floor(level / 50) : Number((item.amount + gain).toFixed(2));
  const effect = labels[item.stat](amount) + (weaponDamage ? ` · ${labels.damage(weaponDamage)}` : '');
  return { ...item, level, amount, weaponDamage, effect };
}

/** Club XP is cumulative. Claiming a badge never spends XP or expires. */
export const BADGES = [
  { id: 'spark', name: 'First Spark', description: 'Kit shows you how to catch an ember in a twist of dry grass.',
    xp: 3, gold: 2, ...bonus('health', 4) },
  { id: 'tracks', name: 'Trail Reader', description: 'Pick out fresh paw prints on the Brown Thrasher Trail.',
    xp: 12, gold: 3, ...bonus('speed', 3) },
  { id: 'compass', name: 'True North', description: 'Take a bearing on the courthouse clock.',
    xp: 25, gold: 4, ...bonus('magnet', 10) },
  { id: 'tent', name: 'Camp Keeper', description: 'Keep a tent dry through a Georgia thunderstorm.',
    xp: 50, gold: 5, ...bonus('recovery', 1) },
  { id: 'canoe', name: 'River Pilot', description: 'Read the current at Chattahoochee Bend.',
    xp: 90, gold: 6, ...bonus('armor', 3) },
  { id: 'owl', name: 'Night Watch', description: 'Hear a twig snap over the katydids.',
    xp: 145, gold: 8, ...bonus('power', 6) },
  { id: 'summit', name: 'Ridge Scout', description: 'Follow the echo of the missing chime past Flat Rock.',
    xp: 225, gold: 10, ...bonus('damage', 6) },
  { id: 'lantern', name: 'Lantern Bearer', description: 'Lead the last wanderer home before the lamps go out.',
    xp: 350, gold: 15, ...bonus('rerolls', 1) }
] as const;

export type MealId = typeof MEALS[number]['id'];
export type BadgeId = typeof BADGES[number]['id'];
