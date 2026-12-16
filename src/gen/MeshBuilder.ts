import * as THREE from 'three';
import type { V3 } from '../core/math';
import { TAU } from '../core/math';
import { Rng } from '../core/rng';

export type RGB = [number, number, number];
const cache = new Map<string, RGB>();
/** Hex colour to linear RGB. */
export function C(hex: string): RGB {
  let c = cache.get(hex);
  if (!c) { const k = new THREE.Color(hex); c = [k.r, k.g, k.b]; cache.set(hex, c); }
  return c;
}
export const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const shade = (a: RGB, k: number): RGB => [a[0] * k, a[1] * k, a[2] * k];

/** One cross-section of a loft. Rings are stretched into a skin, and can belong to one or two bones. */
export interface Ring {
  p: V3; rx: number; ry?: number; color?: RGB; bone?: number; bone2?: number; w2?: number;
  /** Flattens the lower half: 1 keeps an ellipse. */
  flat?: number;
}
type PaintFn = (ring: number, seg: number, p: V3) => RGB;
interface LoftOpts { segs?: number; color?: RGB; capA?: boolean; capB?: boolean; up?: V3; paint?: PaintFn; vary?: number; twist?: number }
type Skin = [number, number, number]; // bone, second bone, second weight

/**
 * Collects flat-coloured triangles for low-poly assets.
 * Everything visible in the game is made through this class.
 */
export class MeshBuilder {
  private pos: number[] = [];
  private col: number[] = [];
  private skin: number[] = [];
  private weight: number[] = [];
  private m = new THREE.Matrix4();
  private stack: THREE.Matrix4[] = [];
  private tmp = new THREE.Vector3();
  bone = 0;
  vary = 0.05;
  rng: Rng;
  constructor(seed = 1) { this.rng = new Rng(seed); }

  push(p: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], s: number | V3 = 1): this {
    this.stack.push(this.m.clone());
    const sc = typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2], 'YXZ'));
    this.m.multiply(new THREE.Matrix4().compose(new THREE.Vector3(...p), q, sc));
    return this;
  }
  pop(): this { this.m = this.stack.pop() ?? new THREE.Matrix4(); return this; }

  tri(a: V3, b: V3, c: V3, color: RGB, sk?: [Skin, Skin, Skin], vary = this.vary) {
    const k = 1 + this.rng.sym(vary);
    const ps = [a, b, c];
    for (let i = 0; i < 3; i++) {
      const v = this.tmp.set(...ps[i]).applyMatrix4(this.m);
      this.pos.push(v.x, v.y, v.z);
      this.col.push(color[0] * k, color[1] * k, color[2] * k);
      const s = sk?.[i];
      this.skin.push(s ? s[0] : this.bone, s ? s[1] : 0);
      this.weight.push(s ? 1 - s[2] : 1, s ? s[2] : 0);
    }
  }
  quad(a: V3, b: V3, c: V3, d: V3, color: RGB, vary?: number) { this.tri(a, b, c, color, undefined, vary); this.tri(a, c, d, color, undefined, vary); }
  /** Triangle visible from both sides. */
  leaf(a: V3, b: V3, c: V3, color: RGB) { this.tri(a, b, c, color); this.tri(a, c, b, shade(color, 0.82)); }

  loft(rings: Ring[], o: LoftOpts = {}) {
    const segs = o.segs ?? 6, n = rings.length, base = o.color ?? [0.5, 0.5, 0.5];
    const grid: V3[][] = [];
    const up = new THREE.Vector3(...(o.up ?? [0, 1, 0]));
    const t = new THREE.Vector3(), x = new THREE.Vector3(), y = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const a = rings[Math.max(0, i - 1)].p, b = rings[Math.min(n - 1, i + 1)].p;
      t.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      const u = Math.abs(t.dot(up)) > 0.95 ? new THREE.Vector3(0, 0, t.dot(up) > 0 ? -1 : 1) : up;
      x.crossVectors(u, t).normalize(); y.crossVectors(t, x).normalize();
      const r = rings[i], row: V3[] = [];
      for (let s = 0; s < segs; s++) {
        const an = ((s + 0.5 + (o.twist ?? 0) * i) / segs) * TAU;
        const cx = Math.cos(an) * r.rx;
        let cy = Math.sin(an) * (r.ry ?? r.rx);
        if (cy < 0 && r.flat !== undefined) cy *= r.flat;
        row.push([r.p[0] + x.x * cx + y.x * cy, r.p[1] + x.y * cx + y.y * cy, r.p[2] + x.z * cx + y.z * cy]);
      }
      grid.push(row);
    }
    const sk = (r: Ring): Skin => [r.bone ?? this.bone, r.bone2 ?? 0, r.w2 ?? 0];
    for (let i = 0; i < n - 1; i++) for (let s = 0; s < segs; s++) {
      const s2 = (s + 1) % segs, A = rings[i], B = rings[i + 1];
      const col = o.paint ? o.paint(i, s, grid[i][s]) : (A.color ?? base);
      this.tri(grid[i][s], grid[i][s2], grid[i + 1][s2], col, [sk(A), sk(A), sk(B)], o.vary);
      this.tri(grid[i][s], grid[i + 1][s2], grid[i + 1][s], col, [sk(A), sk(B), sk(B)], o.vary);
    }
    const cap = (i: number, flip: boolean) => {
      const r = rings[i], col = r.color ?? base, k = sk(r);
      for (let s = 0; s < segs; s++) {
        const p = grid[i][s], q = grid[i][(s + 1) % segs];
        if (flip) this.tri(r.p, q, p, col, [k, k, k], o.vary); else this.tri(r.p, p, q, col, [k, k, k], o.vary);
      }
    };
    if (o.capA !== false) cap(0, true);
    if (o.capB !== false) cap(n - 1, false);
  }
  /** Straight tapered limb. */
  limb(a: V3, b: V3, ra: number, rb: number, color: RGB, segs = 6) { this.loft([{ p: a, rx: ra }, { p: b, rx: rb }], { segs, color }); }

  /** Irregular faceted lump: rocks, foliage, hair, clouds. */
  blob(c: V3, r: number | V3, color: RGB | ((y: number, n: V3) => RGB), o: { detail?: number; jitter?: number; flatBottom?: number } = {}) {
    const g = icosphere(o.detail ?? 1), R = typeof r === 'number' ? [r, r, r] : r, j = o.jitter ?? 0.18;
    const vs = g.v.map((v): V3 => {
      const k = 1 + this.rng.sym(j);
      let y = v[1] * k;
      if (o.flatBottom !== undefined && y < -o.flatBottom) y = -o.flatBottom;
      return [c[0] + v[0] * k * R[0], c[1] + y * R[1], c[2] + v[2] * k * R[2]];
    });
    for (const f of g.f) {
      const n: V3 = [0, 1, 2].map((k) => (g.v[f[0]][k] + g.v[f[1]][k] + g.v[f[2]][k]) / 3) as V3;
      this.tri(vs[f[0]], vs[f[1]], vs[f[2]], typeof color === 'function' ? color(n[1], n) : color);
    }
  }
  /** Box sitting on its centre. `taper` narrows the top, `color2` paints the top face. */
  box(c: V3, s: V3, color: RGB, o: { taper?: number; top?: RGB; rot?: V3 } = {}) {
    this.push(c, o.rot ?? [0, 0, 0]);
    const [w, h, d] = [s[0] / 2, s[1] / 2, s[2] / 2], t = o.taper ?? 1;
    const p = (x: number, y: number, z: number): V3 => [x * w * (y > 0 ? t : 1), y * h, z * d * (y > 0 ? t : 1)];
    const [a, b, e, f] = [p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1)];
    const [g, i, j, k] = [p(-1, -1, -1), p(1, -1, -1), p(1, 1, -1), p(-1, 1, -1)];
    this.quad(a, b, e, f, color); this.quad(i, g, k, j, color); this.quad(b, i, j, e, color); this.quad(g, a, f, k, color);
    this.quad(f, e, j, k, o.top ?? color); this.quad(g, i, b, a, color);
    this.pop();
  }
  get triangles() { return this.pos.length / 9; }

  build(skinned = false): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    if (skinned) {
      const n = this.pos.length / 3, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) {
        si[i * 4] = this.skin[i * 2]; si[i * 4 + 1] = this.skin[i * 2 + 1];
        sw[i * 4] = this.weight[i * 2]; sw[i * 4 + 1] = this.weight[i * 2 + 1];
      }
      g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
      g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    }
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
}

interface Sphere { v: V3[]; f: [number, number, number][] }
const spheres: Sphere[] = [];
/** Unit icosphere, built once per detail level. */
function icosphere(detail: number): Sphere {
  if (spheres[detail]) return spheres[detail];
  if (detail === 0) {
    const t = (1 + Math.sqrt(5)) / 2, l = Math.hypot(1, t);
    const v = ([[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]] as V3[])
      .map((a): V3 => [a[0] / l, a[1] / l, a[2] / l]);
    const f: [number, number, number][] = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
      [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    return (spheres[0] = { v, f });
  }
  const s = icosphere(detail - 1), v = s.v.slice(), f: [number, number, number][] = [], mid = new Map<string, number>();
  const m = (a: number, b: number): number => {
    const k = a < b ? a + '_' + b : b + '_' + a;
    let i = mid.get(k);
    if (i === undefined) {
      const p: V3 = [v[a][0] + v[b][0], v[a][1] + v[b][1], v[a][2] + v[b][2]], l = Math.hypot(...p);
      i = v.length; v.push([p[0] / l, p[1] / l, p[2] / l]); mid.set(k, i);
    }
    return i;
  };
  for (const [a, b, c] of s.f) { const x = m(a, b), y = m(b, c), z = m(c, a); f.push([a, x, z], [b, y, x], [c, z, y], [x, y, z]); }
  return (spheres[detail] = { v, f });
}
