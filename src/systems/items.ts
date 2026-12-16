export type ItemId = 'biscuit' | 'tin' | 'biltong' | 'fish' | 'rawfish' | 'fruit' | 'rawmeat' | 'meat' | 'tea' | 'wood' | 'matches' | 'bandage' | 'quinine' | 'carbolic' | 'cartridge' | 'battery' | 'candle' |
  'rifle' | 'torch' | 'glass' | 'compass' | 'map' | 'book' | 'letter' | 'gattiletter' | 'bedroll' | 'canteen' | 'canteen2' | 'pebble' | 'diamonds' | 'revolver' | 'rod' | 'photo';
export interface ItemDef { name: string; note: string; food?: number; water?: number; rest?: number; weight: number; max: number; kind: 'food' | 'supply' | 'medicine' | 'tool' | 'keepsake'; cook?: ItemId; risk?: number }
export const ITEMS: Record<ItemId, ItemDef> = {
  biscuit: { name: 'Hard biscuit', note: 'Dry, plain and it keeps for months.', food: 12, water: -2, weight: 0.1, max: 12, kind: 'food' },
  tin: { name: 'Tinned meat', note: 'Bully beef from the railway stores.', food: 34, weight: 0.4, max: 6, kind: 'food' },
  biltong: { name: 'Dried meat', note: 'Strips dried in the sun. Alvarez makes it.', food: 24, water: -3, weight: 0.2, max: 10, kind: 'food' },
  fish: { name: 'Roasted fish', note: 'Best while it is hot.', food: 30, weight: 0.4, max: 6, kind: 'food' },
  rawfish: { name: 'Raw fish', note: 'Cook it at a fire.', food: 10, weight: 0.4, max: 6, kind: 'food', cook: 'fish', risk: 0.4 },
  rawmeat: { name: 'Raw meat', note: 'Cook it at a fire.', food: 12, weight: 0.5, max: 6, kind: 'food', cook: 'meat', risk: 0.5 },
  meat: { name: 'Roasted meat', note: 'Roasted on a stick over the coals.', food: 38, weight: 0.4, max: 6, kind: 'food' },
  fruit: { name: 'Wild fruit', note: 'A sort Alvarez pointed out as safe.', food: 9, water: 8, weight: 0.1, max: 10, kind: 'food' },
  tea: { name: 'Tea', note: 'Boil it at a fire. It clears the head.', water: 14, rest: 8, weight: 0.05, max: 8, kind: 'food' },
  wood: { name: 'Firewood', note: 'Each bundle feeds a fire for about two hours.', weight: 1.2, max: 8, kind: 'supply' },
  matches: { name: 'Matches', note: 'Keep them dry.', weight: 0.01, max: 40, kind: 'supply' },
  cartridge: { name: 'Cartridge', note: 'For the Mannlicher rifle.', weight: 0.03, max: 40, kind: 'supply' },
  battery: { name: 'Dry cell', note: 'For the electric torch.', weight: 0.2, max: 5, kind: 'supply' },
  candle: { name: 'Candle', note: 'A little light.', weight: 0.1, max: 6, kind: 'supply' },
  bandage: { name: 'Bandage', note: 'Binds a wound or a bad joint.', weight: 0.05, max: 6, kind: 'medicine' },
  quinine: { name: 'Quinine', note: 'For fever.', weight: 0.02, max: 8, kind: 'medicine' },
  carbolic: { name: 'Carbolic acid', note: 'Snakes hate the smell.', weight: 0.3, max: 3, kind: 'medicine' },
  rifle: { name: 'Mannlicher rifle', note: 'Five rounds in the magazine. Used as a last resort.', weight: 3.6, max: 1, kind: 'tool' },
  revolver: { name: 'Revolver', note: 'Heavy and loud.', weight: 1, max: 1, kind: 'tool' },
  torch: { name: 'Electric torch', note: 'A strong beam, while the cells last.', weight: 0.5, max: 1, kind: 'tool' },
  glass: { name: 'Field glass', note: 'Brings far things near.', weight: 0.5, max: 1, kind: 'tool' },
  compass: { name: 'Compass', note: 'North, if nothing disturbs the needle.', weight: 0.1, max: 1, kind: 'tool' },
  map: { name: 'Survey map', note: 'Alvarez drew in what the surveyors left blank.', weight: 0.1, max: 1, kind: 'tool' },
  bedroll: { name: 'Bedroll', note: 'A blanket, a groundsheet and a habit of sleeping lightly.', weight: 2, max: 1, kind: 'tool' },
  canteen: { name: 'Water bottle', note: 'Holds six drinks.', weight: 0.4, max: 1, kind: 'tool' },
  canteen2: { name: 'Second water bottle', note: 'Alvarez’s. Holds six more.', weight: 0.4, max: 1, kind: 'tool' },
  rod: { name: 'Fishing line', note: 'A line, two hooks and patience.', weight: 0.1, max: 1, kind: 'tool' },
  book: { name: 'Notebook', note: 'Every page is dated. Some are stained with rain.', weight: 0.2, max: 1, kind: 'keepsake' },
  photo: { name: 'Family photograph', note: 'Mother, outside the house in the village.', weight: 0, max: 1, kind: 'keepsake' },
  letter: { name: 'Alvarez’s papers', note: 'Maps, letters and a name cut into a tree: D.A.', weight: 0.1, max: 1, kind: 'keepsake' },
  gattiletter: { name: 'Gatti’s letter', note: 'Found beside him, sealed in a bottle of skin.', weight: 0, max: 1, kind: 'keepsake' },
  pebble: { name: 'Clear pebble', note: 'Yellowish white, like a lump of quartz. Good for marking a path.', weight: 0.05, max: 60, kind: 'keepsake' },
  diamonds: { name: 'Five rough stones', note: 'They were in the dead man’s boots.', weight: 0.1, max: 1, kind: 'keepsake' },
};
export const CANTEEN = 6;
export interface BagData { items: Partial<Record<ItemId, number>>; water: number; clean: boolean; loaded: number; charge: number }

/** What Shankar carries. */
export class Inventory {
  items: Partial<Record<ItemId, number>> = {};
  /** Drinks left in the water bottles, and whether the water is safe. */
  water = 0; clean = true;
  /** Rounds in the rifle and torch charge (0..1). */
  loaded = 0; charge = 1;
  onChange: ((id: ItemId, by: number) => void) | null = null;
  count(id: ItemId) { return this.items[id] ?? 0; }
  has(id: ItemId, n = 1) { return this.count(id) >= n; }
  /** Adds up to the carrying limit and returns how many fitted. */
  add(id: ItemId, n = 1) { const a = Math.min(n, ITEMS[id].max - this.count(id)); if (a > 0) { this.items[id] = this.count(id) + a; this.onChange?.(id, a); } return Math.max(0, a); }
  take(id: ItemId, n = 1) { if (!this.has(id, n)) return false; const k = this.count(id) - n; if (k) this.items[id] = k; else delete this.items[id]; this.onChange?.(id, -n); return true; }
  get waterMax() { return (this.has('canteen') ? CANTEEN : 0) + (this.has('canteen2') ? CANTEEN : 0); }
  get weight() { let w = this.water * 0.25; for (const k in this.items) w += ITEMS[k as ItemId].weight * this.items[k as ItemId]!; return w; }
  data(): BagData { return { items: { ...this.items }, water: this.water, clean: this.clean, loaded: this.loaded, charge: this.charge }; }
  load(d: BagData) { this.items = {}; for (const k in d.items) if (k in ITEMS) this.items[k as ItemId] = Math.max(0, Math.min(ITEMS[k as ItemId].max, Math.floor(d.items[k as ItemId]!))); this.water = Math.min(this.waterMax, d.water); this.clean = d.clean; this.loaded = d.loaded; this.charge = d.charge; }
}
