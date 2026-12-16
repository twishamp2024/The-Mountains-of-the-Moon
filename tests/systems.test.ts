import { describe, expect, it } from 'vitest';
import { DAY_SECONDS } from '../src/core/config';
import { Inventory } from '../src/systems/items';
import { Explored } from '../src/systems/Explore';
import { SaveStore, validate, type SaveData } from '../src/systems/Save';
import { Survival, type Exposure } from '../src/systems/Survival';
import { WorldClock } from '../src/world/WorldClock';

const calm: Exposure = { air: 22, sun: 0, rain: 0, wind: 0, fire: 0, shelter: false, water: 0, effort: 0, sprinting: false, climbing: false, swimming: false, asleep: false, resting: false };
const store = () => { const m = new Map<string, string>(); return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }; };
const save = (over: Partial<SaveData> = {}): SaveData => ({ version: 1, at: 5, region: 'savanna', beat: 'wood', chapter: 'x', clock: { t: 30, moonAge: 3 }, player: { x: 1, y: 2, z: 3, yaw: 0, third: true }, vitals: new Survival().data(), bag: new Inventory().data(), flags: { a: true }, journal: [], found: [], seen: {}, taken: [], played: 10, ...over });

describe('world clock', () => {
  it('advances one full day in the configured time at any frame rate', () => {
    for (const dt of [1 / 30, 1 / 144]) { const c = new WorldClock(); c.t = 0; for (let t = 0; t < DAY_SECONDS - dt / 2; t += dt) c.update(dt); expect(c.t).toBeCloseTo(24, 1); }
  });
  it('stops while paused and skips forward, never back', () => { const c = new WorldClock(); c.t = 20; c.paused = true; expect(c.update(5)).toBe(0); expect(c.t).toBe(20); c.skipTo(6); expect(c.t).toBe(30); expect(c.day).toBe(1); });
});
describe('survival', () => {
  it('lets a rested traveller go a day without food before it hurts', () => { const s = new Survival(); for (let h = 0; h < 20; h += 0.1) s.update(6, 0.1, calm); expect(s.health).toBeGreaterThan(90); expect(s.food).toBeLessThan(80); expect(s.water).toBeLessThan(s.food); });
  it('makes heat cost water', () => { const a = new Survival(), b = new Survival(); for (let h = 0; h < 5; h += 0.1) { a.update(6, 0.1, calm); b.update(6, 0.1, { ...calm, air: 44, sun: 1 }); } expect(b.water).toBeLessThan(a.water - 10); });
  it('kills by thirst slowly, and reports the cause once', () => { const s = new Survival(); let n = 0, why = ''; s.onDeath = (c) => { n++; why = c; }; s.water = 0; let h = 0; while (s.health > 0 && h < 60) { s.update(6, 0.1, calm); h += 0.1; } expect(h).toBeGreaterThan(8); expect(n).toBe(1); expect(why).toBe('Thirst'); });
  it('restores rest by sleeping', () => { const s = new Survival(); s.rest = 10; for (let h = 0; h < 8; h += 0.1) s.update(6, 0.1, { ...calm, asleep: true }); expect(s.rest).toBeGreaterThan(95); });
  it('never lets a fire overheat someone', () => { const s = new Survival(); s.update(1, 0.1, { ...calm, air: 30, fire: 1 }); expect(s.felt).toBeLessThanOrEqual(31); });
});
describe('inventory', () => {
  it('respects limits', () => { const b = new Inventory(); expect(b.add('tin', 99)).toBe(6); expect(b.add('tin')).toBe(0); expect(b.take('tin', 7)).toBe(false); expect(b.count('tin')).toBe(6); });
});
describe('saves', () => {
  it('round-trips', () => { const s = new SaveStore(store()), d = save(); expect(s.write('1', d)).toBe(true); expect(s.read('1')).toEqual(d); });
  it('falls back to the previous copy when the latest is damaged', () => { const m = store(), s = new SaveStore(m); s.write('auto', save({ at: 1 })); s.write('auto', save({ at: 2 })); m.setItem('motm.save.auto', '{"version":1'); expect(s.read('auto')?.at).toBe(1); });
  it('rejects incomplete, broken and future saves', () => { expect(validate({})).toBe(false); expect(validate(save({ version: 99 }))).toBe(false); expect(validate({ ...save(), player: { x: NaN, y: 0, z: 0, yaw: 0 } })).toBe(false); });
  it('reports a full or blocked store instead of throwing', () => { const m = store(); m.setItem = () => { throw new Error('quota'); }; expect(new SaveStore(m).write('1', save())).toBe(false); });
  it('finds the newest journey', () => { const s = new SaveStore(store()); s.write('1', save({ at: 9 })); s.write('auto', save({ at: 4 })); expect(s.latest()?.slot).toBe('1'); });
});
describe('explored map', () => {
  it('packs and unpacks', () => { const a = new Explored(900, 800); a.reveal(0, 0, 60); a.reveal(-440, 390, 60); const b = new Explored(900, 800, a.data()); expect([...b.cells]).toEqual([...a.cells]); expect(a.share).toBeGreaterThan(0.005); });
});
