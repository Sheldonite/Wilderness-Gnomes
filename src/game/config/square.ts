import { MARKET_VENDORS, type MarketVendor, type TownVendorId } from './marketItems';

export type PlaceId = TownVendorId | 'clock';
export const WIDTH = 1672, HEIGHT = 941;
export const LATHE = { x: 1058, y: 790, size: 224 };

interface Stop {
  /** Staff position, the visitor's destination and the painted facade in court-square.png. */
  x: number;
  y: number;
  interactionX: number;
  interactionY: number;
  bounds: readonly [left: number, top: number, right: number, bottom: number];
}

export const STOPS: Record<PlaceId, Stop> = {
  kitchen:    { x: 126, y: 754, interactionX: 218, interactionY: 790, bounds: [0, 212, 175, 770] },
  tailor:     { x: 235, y: 691, interactionX: 290, interactionY: 748, bounds: [175, 250, 283, 704] },
  forge:      { x: 345, y: 643, interactionX: 398, interactionY: 690, bounds: [283, 215, 383, 659] },
  outfitter:  { x: 450, y: 608, interactionX: 505, interactionY: 634, bounds: [383, 244, 520, 614] },
  clock:      { x: 836, y: 513, interactionX: 836, interactionY: 574, bounds: [599, 8, 1065, 525] },
  vince:      { x: LATHE.x, y: LATHE.y, interactionX: 1058, interactionY: 846, bounds: [950, 569, 1166, 800] },
  hall:       { x: 1231, y: 608, interactionX: 1206, interactionY: 632, bounds: [1155, 252, 1293, 617] },
  club:       { x: 1343, y: 656, interactionX: 1282, interactionY: 692, bounds: [1293, 197, 1410, 668] },
  curios:     { x: 1450, y: 708, interactionX: 1392, interactionY: 755, bounds: [1410, 212, 1527, 722] },
  apothecary: { x: 1566, y: 768, interactionX: 1450, interactionY: 793, bounds: [1527, 235, 1672, 794] }
};

interface Place extends Omit<MarketVendor, 'id'> {
  id: PlaceId;
  label: string;
  address: string;
}

function shop(id: MarketVendor['id'], name: string, address: string, greeting: string): Place {
  const vendor = MARKET_VENDORS.find(entry => entry.id === id)!;
  return { ...vendor, label: vendor.name, name, address, greeting };
}

/** The directory follows the painted storefronts from left to right. */
export const PLACES: Record<PlaceId, Place> = {
  kitchen: { id: 'kitchen', name: 'Opera House Kitchen', label: 'Kitchen', keeper: 'Bea', address: 'South Court Square',
    tagline: 'Next-run meals', accent: 0xf49671, greeting: 'The fiddle players never stop for lunch. So I wrap it in a napkin and tuck it in a fiddle case.' },
  tailor: { id: 'tailor', name: 'Thimble & Thread', label: 'Clothing', keeper: 'Ida', address: 'West Court Square',
    tagline: 'Wear & upgrade', accent: 0x79cdc4, greeting: 'My upstairs neighbor tapped out the news in Morse. The clock’s gone quiet. Even my needles can hear it.' },
  forge: shop('forge', 'Blacksmith Alley', 'West Court Square', 'Come around back. I’ve got an edge for every arm and a spare gear for that clock.'),
  outfitter: shop('outfitter', 'Moss & Millinery', 'Greenville Street', 'A hat gets you noticed. A trail of stardust gets you followed.'),
  vince: { id: 'vince', name: 'Vince’s Woodturning', label: 'Vince’s Lathe', keeper: 'Vince', address: 'Market Day pop-up',
    tagline: 'Permanent ornaments', accent: 0xe5a754, greeting: 'Feel those rings? This oak grew up in Cole Town. I’ll turn a grip for the clock key from the offcuts.' },
  hall: { id: 'hall', name: 'Achievement Hall', label: 'Achievement Hall', keeper: 'Nell', address: 'Court Square Gallery',
    tagline: 'Your paintings', accent: 0xeeb964, greeting: 'I paint the hour you came home. Choose a frame and I’ll tell you what happened.' },
  club: { id: 'club', name: 'Wilderness Survival Club', label: 'Survival Club', keeper: 'Kit', address: 'Chattahoochee Bend chapter',
    tagline: 'Battle pass', accent: 0xb1ce78, greeting: 'See the little gold thread? I sew a bit of your last trail into every patch.' },
  curios: shop('curios', 'Wren’s Curios & Charms', 'Jefferson Street', 'Your companions keep secrets. Bring me a rare rock and I’ll show you one.'),
  apothecary: shop('apothecary', 'June’s Apothecary', 'East Court Square', 'A pinch of springwater, two peaches and a little patience. Take that strength on every trip.'),
  clock: { id: 'clock', name: 'The Missing Chime', label: 'Town story', keeper: 'Nell', address: 'The 1904 courthouse',
    tagline: 'The town story', accent: 0xeab456, greeting: 'At noon we count the twelve chimes to guide the little ones home from the woods. Today we counted none.' }
};

export const DIRECTORY = Object.values(PLACES).filter(place => place.id !== 'clock');
export const destinations = Object.values(PLACES).map(place => ({ ...place, ...STOPS[place.id] }));

export function placeAt(x: number, y: number): PlaceId | undefined {
  return destinations.find(({ bounds: [left, top, right, bottom] }) =>
    x >= left && x < right && y >= top && y < bottom)?.id;
}
