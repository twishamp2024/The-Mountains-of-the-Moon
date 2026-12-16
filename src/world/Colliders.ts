import { dist2 } from '../core/math';

export interface Cyl { kind: 'cyl'; x: number; z: number; r: number; y0: number; y1: number; off?: boolean }
export interface Box { kind: 'box'; x: number; z: number; hx: number; hz: number; rot: number; y0: number; y1: number; off?: boolean; walk?: boolean }
export type Collider = Cyl | Box;

/** Static obstacles in a spatial hash. */
export class Colliders {
  private cells = new Map<number, Collider[]>();
  private size = 8;
  private key(i: number, j: number) { return (i + 2048) * 4096 + (j + 2048); }

  add<T extends Collider>(c: T): T {
    const r = c.kind === 'cyl' ? c.r : Math.hypot(c.hx, c.hz);
    for (let i = Math.floor((c.x - r) / this.size); i <= Math.floor((c.x + r) / this.size); i++)
      for (let j = Math.floor((c.z - r) / this.size); j <= Math.floor((c.z + r) / this.size); j++) {
        const k = this.key(i, j), l = this.cells.get(k);
        if (l) l.push(c); else this.cells.set(k, [c]);
      }
    return c;
  }
  remove(c: Collider) { for (const l of this.cells.values()) { const i = l.indexOf(c); if (i >= 0) l.splice(i, 1); } }
  private near(x: number, z: number, r: number, f: (c: Collider) => void) {
    const a = Math.floor((x - r) / this.size), b = Math.floor((x + r) / this.size);
    const c = Math.floor((z - r) / this.size), d = Math.floor((z + r) / this.size);
    for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) this.cells.get(this.key(i, j))?.forEach((o) => { if (!o.off) f(o); });
  }
  /** Pushes a standing body out of obstacles. Returns true if anything was touched. */
  resolve(p: { x: number; z: number }, y: number, h: number, r: number, step: number): boolean {
    let touched = false;
    this.near(p.x, p.z, r, (c) => {
      if (y + h < c.y0 || y + step > c.y1) return;
      if (c.kind === 'cyl') {
        const d = dist2(p.x, p.z, c.x, c.z), m = r + c.r;
        if (d < m) { const k = d > 1e-4 ? m / d : 0; p.x = c.x + (k ? (p.x - c.x) * k : m); p.z = c.z + (p.z - c.z) * k; touched = true; }
        return;
      }
      const s = Math.sin(c.rot), q = Math.cos(c.rot), dx = p.x - c.x, dz = p.z - c.z;
      let lx = dx * q - dz * s, lz = dx * s + dz * q;
      const nx = Math.max(-c.hx, Math.min(c.hx, lx)), nz = Math.max(-c.hz, Math.min(c.hz, lz));
      let ex = lx - nx, ez = lz - nz;
      const d = Math.hypot(ex, ez);
      if (d >= r) return;
      if (d > 1e-4) { lx = nx + (ex / d) * r; lz = nz + (ez / d) * r; }
      else { ex = c.hx - Math.abs(lx); ez = c.hz - Math.abs(lz); if (ex < ez) lx = Math.sign(lx || 1) * (c.hx + r); else lz = Math.sign(lz || 1) * (c.hz + r); }
      p.x = c.x + lx * q + lz * s; p.z = c.z - lx * s + lz * q; touched = true;
    });
    return touched;
  }
  /** Highest walkable top at or below `y + step`. */
  floor(x: number, z: number, y: number, step: number): number {
    let best = -Infinity;
    this.near(x, z, 0.1, (c) => {
      if (c.y1 > y + step || c.y1 <= best) return;
      if (c.kind === 'cyl') { if (dist2(x, z, c.x, c.z) < c.r) best = c.y1; return; }
      const s = Math.sin(c.rot), q = Math.cos(c.rot), dx = x - c.x, dz = z - c.z;
      if (Math.abs(dx * q - dz * s) <= c.hx && Math.abs(dx * s + dz * q) <= c.hz) best = c.y1;
    });
    return best;
  }
  /** True under something tall, such as a tree crown or a roof. */
  shade(x: number, z: number, y: number): boolean {
    let s = false;
    this.near(x, z, 3.2, (c) => { if (!s && c.y1 > y + 3.2 && c.y0 < y + 3) s = dist2(x, z, c.x, c.z) < (c.kind === 'cyl' ? c.r : Math.min(c.hx, c.hz)) + 3; });
    return s;
  }
  hits(x: number, y: number, z: number, r: number): boolean {
    let h = false;
    this.near(x, z, r, (c) => {
      if (h || y < c.y0 || y > c.y1) return;
      if (c.kind === 'cyl') { h = dist2(x, z, c.x, c.z) < c.r + r; return; }
      const s = Math.sin(c.rot), q = Math.cos(c.rot), dx = x - c.x, dz = z - c.z;
      h = Math.abs(dx * q - dz * s) < c.hx + r && Math.abs(dx * s + dz * q) < c.hz + r;
    });
    return h;
  }
}
