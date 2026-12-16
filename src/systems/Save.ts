import { SAVE_VERSION } from '../core/config';
import type { BagData } from './items';
import type { VitalsData } from './Survival';

export interface Entry { day: number; hour: number; text: string; region: string }
export interface SaveData {
  version: number; at: number; region: string; beat: string; chapter: string;
  clock: { t: number; moonAge: number }; player: { x: number; y: number; z: number; yaw: number; third: boolean };
  vitals: VitalsData; bag: BagData; flags: Record<string, number | string | boolean>;
  journal: Entry[]; found: string[]; seen: Record<string, string>; taken: string[]; played: number; fires?: [number, number, number][];
}
export type Slot = 'auto' | '1' | '2' | '3';
export const SLOTS: Slot[] = ['auto', '1', '2', '3'];
const key = (s: Slot) => 'motm.save.' + s;

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
/** Rejects anything that is not a complete, sane save. */
export function validate(d: any): d is SaveData {
  return !!d && num(d.version) && d.version <= SAVE_VERSION && typeof d.region === 'string' && typeof d.beat === 'string' && num(d.clock?.t) && num(d.clock?.moonAge) && num(d.player?.x) && num(d.player?.y) && num(d.player?.z) && num(d.player?.yaw) &&
    ['health', 'water', 'food', 'rest', 'stamina', 'heat', 'wet'].every((k) => num(d.vitals?.[k])) && !!d.vitals.ail && !!d.bag?.items && num(d.bag.water) && !!d.flags && Array.isArray(d.journal) && Array.isArray(d.found) && Array.isArray(d.taken);
}
/** Upgrades older saves step by step. Version 1 is the first. */
export function migrate(d: SaveData): SaveData { d.version = SAVE_VERSION; d.seen ??= {}; d.played ??= 0; return d; }

/** Saves live in the browser. Each write keeps the previous copy, so a broken write cannot lose the journey. */
export class SaveStore {
  constructor(private s: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> = localStorage) {}
  write(slot: Slot, d: SaveData): boolean {
    try { const old = this.s.getItem(key(slot)); if (old) this.s.setItem(key(slot) + '.bak', old); this.s.setItem(key(slot), JSON.stringify(d)); return this.read(slot)?.at === d.at; } catch { return false; }
  }
  read(slot: Slot): SaveData | null {
    for (const k of [key(slot), key(slot) + '.bak']) try { const d = JSON.parse(this.s.getItem(k) ?? 'null'); if (validate(d)) return migrate(d); } catch { /* try the backup */ }
    return null;
  }
  remove(slot: Slot) { this.s.removeItem(key(slot)); this.s.removeItem(key(slot) + '.bak'); }
  latest(): { slot: Slot; data: SaveData } | null { let b: { slot: Slot; data: SaveData } | null = null; for (const slot of SLOTS) { const data = this.read(slot); if (data && (!b || data.at > b.data.at)) b = { slot, data }; } return b; }
}
