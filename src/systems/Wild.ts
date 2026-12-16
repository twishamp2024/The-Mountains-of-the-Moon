import { dist2 } from '../core/math';
import { Rng } from '../core/rng';
import { Animal, Bird, type AnimalHost, type Sense } from '../entities/Animal';
import type { QuadKind } from '../gen/animals';
import type { World } from '../world/World';

/** Owns every animal in the region: herds placed by the region, and visitors that the night brings. */
export class Wild {
  readonly animals: Animal[] = []; readonly birds: Bird[] = [];
  private frame = 0; private night = 0;
  /** What may come at night, and how often on average (hours). */
  prowlers: { kind: QuadKind; n: [number, number]; every: number }[] = [];
  constructor(private w: World) {}
  add(a: Animal) { this.animals.push(a); return a; }
  remove(a: Animal) { const i = this.animals.indexOf(a); if (i >= 0) this.animals.splice(i, 1); a.dispose(); }
  herd(kind: QuadKind, x: number, z: number, n: number, seed = 1, range = 40) {
    const r = new Rng(seed * 31 + n); let lead: Animal | null = null;
    for (let i = 0; i < n; i++) { let hx = x, hz = z; for (let k = 0; k < 8; k++) { hx = x + r.sym(4 + n * 1.6); hz = z + r.sym(4 + n * 1.6); if (!this.w.water(hx, hz) && this.w.terrain.slope(hx, hz) < 0.6) break; } const a = new Animal(kind, seed * 7 + i).put(hx, hz, this.w, r.next() * 6.28); a.range = range; if (lead) a.leader = lead; else lead = a; this.add(a); }
  }
  bird(kind: Bird['kind'], x: number, z: number, r: number, alt: number) { const b = new Bird(kind, x, z, r, alt); this.w.group.add(b.rig.group); this.birds.push(b); return b; }
  scare(x: number, z: number, r: number) { for (const a of this.animals) { const d = dist2(a.x, a.z, x, z); if (d < r) a.scare(1 - d / r * 0.6); } }
  /** Nearest animal that means harm. */
  threat(x: number, z: number): { a: Animal; d: number } | null { let b: { a: Animal; d: number } | null = null; for (const a of this.animals) if (a.state !== 'dead' && a.dangerous) { const d = dist2(a.x, a.z, x, z); if (!b || d < b.d) b = { a, d }; } return b; }

  update(dt: number, hours: number, time: number, host: AnimalHost, p: Sense) {
    this.frame++;
    for (let i = 0; i < this.animals.length; i++) this.animals[i].update(dt, time, host, p, this.frame + i);
    for (const b of this.birds) b.update(dt, this.w);
    if (host.night && !host.calm && this.prowlers.length) {
      this.night += hours;
      for (const s of this.prowlers) if (Math.random() < hours / s.every) {
        if (this.animals.filter((a) => a.kind === s.kind && dist2(a.x, a.z, p.x, p.z) < 120).length) continue;
        const n = s.n[0] + Math.floor(Math.random() * (s.n[1] - s.n[0] + 1)), a0 = Math.random() * 6.283, x = p.x + Math.cos(a0) * 62, z = p.z + Math.sin(a0) * 62;
        if (this.w.terrain.inBounds(x, z, 14) && !this.w.water(x, z)) this.herd(s.kind, x, z, n, Math.floor(Math.random() * 900), 60);
      }
    } else if (!host.night && this.night > 0) { this.night = 0; for (const a of this.animals.slice()) if (a.sp.active === 'night' && a.state !== 'scripted' && a.state !== 'dead' && dist2(a.x, a.z, p.x, p.z) > 130 && this.animals.length > 40) this.remove(a); }
  }
  dispose() { this.animals.splice(0).forEach((a) => a.dispose()); this.birds.splice(0).forEach((b) => b.dispose()); }
}
