import { describe, expect, it } from 'vitest';
import { Player, type Wish } from '../src/entities/Player';
import { World } from '../src/world/World';
import type { LandShape } from '../src/world/types';

const climate = { min: 10, max: 30, fog: 0.001, latitude: 0, sky: { zenith: '#fff', horizon: '#fff', dusk: '#fff', night: '#000', ground: '#fff' }, weather: [['clear', 1]] as [any, number][] };
const still: Wish = { x: 0, z: 0, sprint: false, walk: false, crouch: false, jump: false, jumpHeld: false }, fit = { speed: 1, sprint: true, climb: true, limp: 0 };
function world(height: (x: number, z: number) => number, waters: any[] = []) { const land: LandShape = { size: [120, 120], cell: 1, height, color: () => [1, 1, 1], surface: () => 'grass' }; const w = new World(land, waters, climate); for (let j = 0; j < w.terrain.nz; j++) w.terrain.bakeRow(j); return w; }
function run(p: Player, w: World, wish: Partial<Wish>, sec: number, dt = 1 / 60) { let top = -1e9; const modes = new Set<string>(); for (let t = 0; t < sec; t += dt) { p.update(dt, { ...still, ...wish }, w, fit); top = Math.max(top, p.pos.y); modes.add(p.mode); } return { top, modes }; }

describe('player', () => {
  it('covers the same ground at 30 and 144 frames a second', () => { const d = [30, 144].map((f) => { const w = world(() => 0), p = new Player(); p.teleport(0, 20, Math.PI, w); run(p, w, { z: -1 }, 3, 1 / f); return 20 - p.pos.z; }); expect(Math.abs(d[0] - d[1])).toBeLessThan(0.35); expect(d[0]).toBeGreaterThan(8); });
  it('jumps and lands', () => { const w = world(() => 0), p = new Player(); p.teleport(0, 0, 0, w); run(p, w, {}, 0.2); p.update(1 / 60, { ...still, jump: true, jumpHeld: true }, w, fit); const r = run(p, w, { jumpHeld: true }, 1.5); expect(r.top).toBeGreaterThan(0.6); expect(p.pos.y).toBeCloseTo(0, 2); expect(p.mode).toBe('walk'); });
  it('climbs a steep slope but not a cliff', () => { const s = world((_, z) => (z < 0 ? Math.min(12, -z * 1.7) : 0)), a = new Player(); a.teleport(0, 2, Math.PI, s); const r = run(a, s, { z: -1 }, 25); expect(r.modes.has('climb')).toBe(true); expect(r.top).toBeGreaterThan(8); const c = world((_, z) => (z < 0 ? Math.min(30, -z * 12) : 0)), b = new Player(); b.teleport(0, 3, Math.PI, c); expect(run(b, c, { z: -1 }, 8).top).toBeLessThan(3); });
  it('swims in deep water and walks out again', () => { const w = world((_, z) => (z < 0 && z > -20 ? -4 : 0), [{ x: 0, z: -10, w: 60, d: 22, level: -0.2, name: 'pool', safe: true }]), p = new Player(); p.teleport(0, 4, Math.PI, w); const r = run(p, w, { z: -1 }, 40); expect(r.modes.has('swim')).toBe(true); expect(p.pos.z).toBeLessThan(-20); });
  it('is stopped by walls and steps onto low platforms', () => { const w = world(() => 0); w.colliders.add({ kind: 'box', x: 0, z: -5, hx: 6, hz: 0.3, rot: 0, y0: 0, y1: 3 }); w.colliders.add({ kind: 'box', x: 20, z: -5, hx: 3, hz: 3, rot: 0, y0: 0, y1: 0.45 }); const a = new Player(); a.teleport(0, 0, Math.PI, w); run(a, w, { z: -1 }, 3); expect(a.pos.z).toBeGreaterThan(-4.8); const b = new Player(); b.teleport(20, 0, Math.PI, w); run(b, w, { z: -1 }, 1.2); expect(b.pos.y).toBeCloseTo(0.45, 1); });
  it('cannot leave the region', () => { const w = world(() => 0), p = new Player(); p.teleport(0, 40, 0, w); run(p, w, { z: 1, sprint: true }, 20); expect(Math.abs(p.pos.z)).toBeLessThan(60); });
});
