import { describe, expect, it } from 'vitest';
import { REGIONS } from '../src/regions';
import { strip, type Path } from '../src/regions/shape';

describe('regions', () => {
  it('lead from the first to the end, each visited once', () => {
    const seen: string[] = []; let id: string | null = REGIONS[0].id;
    while (id !== 'end') { expect(seen).not.toContain(id); seen.push(id!); const r = REGIONS.find((q) => q.id === id); expect(r, String(id)).toBeDefined(); id = r!.next; }
    expect(seen.length).toBe(REGIONS.length);
  });
  it('name every beat once, so that a save always finds its place', () => { for (const r of REGIONS) { const ids = r.beats.map((b) => b.id); expect(ids.length).toBeGreaterThan(0); expect(new Set(ids).size, r.id).toBe(ids.length); } });
  it('begin on dry, finite ground inside their borders', () => {
    for (const r of REGIONS) {
      const { x, z } = r.start, [w, d] = r.land.size, h = r.land.height(x, z); expect(Number.isFinite(h), r.id).toBe(true); expect(Math.abs(x) < w / 2 && Math.abs(z) < d / 2, r.id).toBe(true);
      for (const p of r.waters) if (Math.abs(x - p.x) < p.w / 2 && Math.abs(z - p.z) < p.d / 2) expect(h, `${r.id}: ${p.name}`).toBeGreaterThan(p.level - 1);
    }
  });
  it('give the same ground every time', () => { for (const r of REGIONS) for (const [x, z] of [[0, 0], [71, -53]]) expect(r.land.height(x, z)).toBe(r.land.height(x, z)); });
  it('keep the mountain trail walkable', () => { const path: Path = [[0, 0], [40, 0]]; expect(strip(90, 20, 0, path, [10, 20], 3, 10)).toBeCloseTo(15); expect(strip(90, 20, 30, path, [10, 20], 3, 10)).toBe(90); });
});
