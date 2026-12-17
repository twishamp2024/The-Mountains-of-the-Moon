import type * as THREE from 'three';
import type { V3 } from '../core/math';
import { TAU } from '../core/math';
import { C, MeshBuilder, mix, shade, type RGB, type Ring } from './MeshBuilder';

/** A plant or rock ready for instancing: detailed and distant meshes, plus the radius that blocks the player. */
export interface Species { near: THREE.BufferGeometry; far: THREE.BufferGeometry; radius: number; height: number; sway: 'tree' | 'bush' | 'none' }
type Draw = (b: MeshBuilder, low: boolean) => void;
function species(seed: number, radius: number, height: number, sway: Species['sway'], draw: Draw): Species {
  const a = new MeshBuilder(seed), b = new MeshBuilder(seed);
  draw(a, false); draw(b, true);
  return { near: a.build(), far: b.build(), radius, height, sway };
}
/** Foliage colour that catches light on top and deepens underneath. */
const leafy = (dark: RGB, light: RGB) => (y: number): RGB => mix(dark, light, Math.min(1, Math.max(0, y * 0.6 + 0.5)));

/** A bending branch. Returns its tip. */
function branch(b: MeshBuilder, p: V3, dir: V3, len: number, r0: number, r1: number, color: RGB, o: { n?: number; bend?: number; lift?: number; segs?: number } = {}): V3 {
  const n = o.n ?? 3, rings: Ring[] = [{ p, rx: r0 }], d: V3 = [...dir], q: V3 = [...p];
  for (let i = 1; i <= n; i++) {
    d[0] += b.rng.sym(o.bend ?? 0.2); d[2] += b.rng.sym(o.bend ?? 0.2); d[1] += o.lift ?? 0;
    const l = Math.hypot(...d);
    for (let k = 0; k < 3; k++) q[k] += (d[k] / l) * (len / n);
    rings.push({ p: [...q], rx: r0 + (r1 - r0) * (i / n) });
  }
  b.loft(rings, { segs: o.segs ?? 5, color, capA: false });
  return q;
}
const around = (i: number, n: number, off = 0) => (i / n) * TAU + off;

export const acacia = (seed: number) => species(seed, 0.35, 7, 'tree', (b, low) => {
  const bark = C('#6f5a45'), lf = leafy(C('#5b6b2c'), C('#a3a94f'));
  const fork = branch(b, [0, -0.3, 0], [b.rng.sym(0.25), 1, b.rng.sym(0.25)], 2.6, 0.3, 0.2, bark, { segs: low ? 4 : 6 });
  const n = 4;
  for (let i = 0; i < n; i++) {
    const a = around(i, n, b.rng.sym(0.5)), tip = branch(b, fork, [Math.cos(a) * 0.9, 0.85, Math.sin(a) * 0.9], b.rng.range(2.8, 3.8), 0.16, 0.05, bark, { segs: low ? 3 : 4, bend: 0.15 });
    b.blob([tip[0], tip[1] + 0.15, tip[2]], [b.rng.range(1.7, 2.4), b.rng.range(0.42, 0.62), b.rng.range(1.7, 2.4)], lf, { detail: low ? 0 : 1, jitter: 0.2, flatBottom: 0.3 });
  }
  b.blob([fork[0], fork[1] + 3, fork[2]], [2.2, 0.6, 2.2], lf, { detail: low ? 0 : 1, jitter: 0.2, flatBottom: 0.3 });
});

export const baobab = (seed: number) => species(seed, 1.9, 13, 'tree', (b, low) => {
  const bark = C('#9a8576'), dark = C('#7d6a5f'), segs = low ? 6 : 11, rings: Ring[] = [];
  [[-0.5, 2.7], [0.4, 2.25], [1.8, 2.0], [3.6, 2.15], [5.6, 1.85], [6.9, 1.3], [7.6, 0.7]].forEach(([y, r]) => rings.push({ p: [b.rng.sym(0.12), y, b.rng.sym(0.12)], rx: r * b.rng.range(0.94, 1.06), ry: r * b.rng.range(0.94, 1.06) }));
  b.loft(rings, { segs, paint: (i, s) => mix(bark, dark, ((s * 7 + i * 3) % 5) / 5), twist: 0.12 });
  if (!low) for (let i = 0; i < 7; i++) { const a = b.rng.next() * TAU; b.blob([Math.cos(a) * 2, b.rng.range(0.8, 4.5), Math.sin(a) * 2], [0.45, 0.7, 0.45], bark, { detail: 0 }); }
  for (let i = 0; i < 8; i++) {
    const a = around(i, 8, b.rng.sym(0.3)), tip = branch(b, [Math.cos(a) * 0.9, 6.3 + b.rng.next(), Math.sin(a) * 0.9], [Math.cos(a), 0.55, Math.sin(a)], b.rng.range(3, 4.4), 0.5, 0.14, bark, { bend: 0.3, segs: low ? 3 : 5 });
    for (let k = 0; k < (low ? 1 : 3); k++) {
      const c = around(k, 3, a), t = low ? tip : branch(b, tip, [Math.cos(c), 0.5, Math.sin(c)], 1.5, 0.12, 0.03, bark, { n: 2, segs: 3 });
      if (k !== 1) b.blob(t, [0.85, 0.5, 0.85], leafy(C('#5f6d36'), C('#8f9b50')), { detail: low ? 0 : 1 });
    }
  }
});

export const euphorbia = (seed: number) => species(seed, 0.3, 5, 'none', (b, low) => {
  const g = C('#5d7a4a'), k = C('#6b5e4a');
  b.limb([0, -0.2, 0], [0, 1.6, 0], 0.24, 0.2, k, 6);
  const n = low ? 6 : 11;
  for (let i = 0; i < n; i++) {
    const a = around(i, n, b.rng.sym(0.3)), r = b.rng.range(0.5, 1.3), h = b.rng.range(2.6, 4.2);
    b.loft([{ p: [0, 1.4, 0], rx: 0.1 }, { p: [Math.cos(a) * r, 1.9, Math.sin(a) * r], rx: 0.14 }, { p: [Math.cos(a) * r * 1.15, h * 0.8 + 0.6, Math.sin(a) * r * 1.15], rx: 0.13 }, { p: [Math.cos(a) * r * 1.1, h + 0.7, Math.sin(a) * r * 1.1], rx: 0.04 }],
      { segs: 4, color: mix(g, C('#8aa05c'), b.rng.next() * 0.5) });
  }
});

/** Tall rainforest tree with buttress roots and hanging creepers. */
export const giant = (seed: number, moss = false) => species(seed, 0.75, 22, 'tree', (b, low) => {
  const bark = moss ? C('#4d5a38') : C('#5c4c3c'), lf = leafy(moss ? C('#2c4128') : C('#1f4726'), moss ? C('#71834a') : C('#5c8d3d'));
  const h = b.rng.range(12, 16), top = branch(b, [0, -0.6, 0], [b.rng.sym(0.08), 1, b.rng.sym(0.08)], h, 0.75, 0.36, bark, { n: 4, bend: 0.05, segs: low ? 5 : 8 });
  for (let i = 0; i < 5; i++) {
    const a = around(i, 5, b.rng.sym(0.3)), c = Math.cos(a), s = Math.sin(a), l = b.rng.range(1.4, 2.2);
    b.leaf([c * 0.4, b.rng.range(2, 3), s * 0.4], [c * l, -0.5, s * l], [c * 0.3 - s * 0.16, -0.3, s * 0.3 + c * 0.16], shade(bark, 0.9));
    if (!low) b.leaf([c * 0.4, 2.2, s * 0.4], [c * 0.3 + s * 0.16, -0.3, s * 0.3 - c * 0.16], [c * l, -0.5, s * l], shade(bark, 0.8));
  }
  const n = moss ? 4 : 5;
  for (let i = 0; i < n; i++) {
    const a = around(i, n, b.rng.sym(0.5)), y = h * b.rng.range(0.72, 0.95), tip = branch(b, [top[0] * 0.8, y, top[2] * 0.8], [Math.cos(a), 0.55, Math.sin(a)], b.rng.range(3, 4.6), 0.26, 0.09, bark, { segs: low ? 3 : 5 });
    b.blob([tip[0], tip[1] + 0.7, tip[2]], [b.rng.range(2.4, 3.3), b.rng.range(1.3, 1.9), b.rng.range(2.4, 3.3)], lf, { detail: low ? 0 : 1, jitter: 0.22 });
    if (!low) for (let k = 0; k < (moss ? 6 : 2); k++) {
      const t = b.rng.next(), p: V3 = [tip[0] * t + top[0] * (1 - t), tip[1] - 0.1 - (1 - t) * 1.2, tip[2] * t + top[2] * (1 - t)], d = b.rng.range(moss ? 2 : 4, moss ? 6 : 9), w = moss ? 0.16 : 0.05;
      b.leaf([p[0] - w, p[1], p[2]], [p[0] + w, p[1], p[2] + w], [p[0] + b.rng.sym(0.4), p[1] - d, p[2] + b.rng.sym(0.4)], moss ? C('#8d9a5f') : C('#48633a'));
    }
  }
  b.blob([top[0], top[1] + 1.5, top[2]], [3.2, 2.1, 3.2], lf, { detail: low ? 0 : 1, jitter: 0.22 });
});

/** Mid-height forest tree. `bloom` adds blossom, as on the red erythrina. */
export const broadleaf = (seed: number, bloom?: string, dark = '#2b5a2c', light = '#74a044') => species(seed, 0.32, 8, 'tree', (b, low) => {
  const bark = C('#66543f'), top = branch(b, [0, -0.3, 0], [b.rng.sym(0.2), 1, b.rng.sym(0.2)], b.rng.range(3.4, 4.6), 0.3, 0.16, bark, { segs: low ? 4 : 6 }), lf = leafy(C(dark), C(light));
  for (let i = 0; i < 5; i++) {
    const a = around(i, 5, b.rng.sym(0.5)), tip = branch(b, [top[0], top[1] - b.rng.range(0, 1), top[2]], [Math.cos(a), 0.8, Math.sin(a)], b.rng.range(1.5, 2.4), 0.13, 0.04, bark, { n: 2, segs: 3 });
    const f = bloom ? (y: number, n: V3) => (y > 0.1 && Math.sin(n[0] * 9 + i) > 0.1 ? C(bloom) : lf(y)) : lf;
    b.blob(tip, [b.rng.range(1.1, 1.7), b.rng.range(0.9, 1.3), b.rng.range(1.1, 1.7)], f, { detail: low ? 0 : 1, jitter: 0.22 });
  }
});

/** A great cottonwood wrapped in a flowering creeper: white and red blooms hanging in ropes. */
export const cottonwood = (seed: number) => species(seed, 1, 20, 'tree', (b, low) => {
  const bark = C('#b9ad95'), lf = leafy(C('#3f6b34'), C('#8fae58')); b.loft([{ p: [0, -0.5, 0], rx: 1.7 }, { p: [0, 1.4, 0], rx: 0.95 }, { p: [0.3, 7, 0], rx: 0.75 }, { p: [0, 12, 0.2], rx: 0.6 }], { segs: low ? 5 : 8, color: bark, capA: false });
  for (let i = 0; i < 6; i++) { const a = around(i, 6, b.rng.sym(0.3)), tip = branch(b, [0.1, 10 + b.rng.next() * 2, 0.1], [Math.cos(a), 0.5, Math.sin(a)], b.rng.range(4.5, 6.5), 0.32, 0.1, bark, { segs: low ? 3 : 5 }); b.blob([tip[0], tip[1] + 0.6, tip[2]], [3, 1.6, 3], lf, { detail: low ? 0 : 1, jitter: 0.24, flatBottom: 0.3 });
    if (!low) for (let k = 0; k < 4; k++) { const x = tip[0] * (0.35 + k * 0.2), z = tip[2] * (0.35 + k * 0.2), y = tip[1] - 0.4, l = b.rng.range(3.5, 8.2); b.limb([x, y, z], [x + b.rng.sym(0.3), y - l, z + b.rng.sym(0.3)], 0.05, 0.03, C('#4d6b33'), 3); for (let j = 1; j < 7; j++) b.blob([x + b.rng.sym(0.22), y - (l * j) / 6.5, z + b.rng.sym(0.22)], b.rng.range(0.14, 0.27), j % 3 === k % 3 ? C('#c8352f') : C('#f3eee0'), { detail: 0, jitter: 0.2 }); } }
  for (let i = 0; i < 26; i++) { const t = i / 26, a = t * 19, r = 1.5 - t * 0.85; b.blob([Math.cos(a) * r, 0.2 + t * 10, Math.sin(a) * r], [0.22, 0.3, 0.22], i % 4 === 0 ? C('#f3eee0') : i % 4 === 2 ? C('#c8352f') : C('#4d6b33'), { detail: 0 }); }
});
export const palm = (seed: number) => species(seed, 0.28, 9, 'tree', (b, low) => {
  const top = branch(b, [0, -0.3, 0], [b.rng.sym(0.3), 1, b.rng.sym(0.3)], b.rng.range(6, 8), 0.26, 0.16, C('#85735b'), { n: 5, bend: 0.08, segs: low ? 4 : 6 }), n = low ? 7 : 12;
  for (let i = 0; i < n; i++) {
    const a = around(i, n, b.rng.sym(0.2)), c = Math.cos(a), s = Math.sin(a), l = b.rng.range(2.2, 3), up = b.rng.range(0.2, 0.9), col = mix(C('#4c7330'), C('#8aa24b'), b.rng.next());
    const m: V3 = [top[0] + c * l * 0.55, top[1] + up, top[2] + s * l * 0.55], e: V3 = [top[0] + c * l, top[1] - 0.9 + up * 0.4, top[2] + s * l], w = 0.34;
    b.leaf(top, [m[0] - s * w, m[1] - 0.14, m[2] + c * w], m, col); b.leaf(top, m, [m[0] + s * w, m[1] - 0.14, m[2] - c * w], shade(col, 0.9));
    b.leaf(m, [m[0] - s * w, m[1] - 0.14, m[2] + c * w], e, col); b.leaf(m, e, [m[0] + s * w, m[1] - 0.14, m[2] - c * w], shade(col, 0.85));
  }
});

export const bamboo = (seed: number) => species(seed, 0.7, 9, 'tree', (b, low) => {
  const n = low ? 6 : 12;
  for (let i = 0; i < n; i++) {
    const a = b.rng.next() * TAU, r = b.rng.range(0.1, 0.9), lean = b.rng.range(0.05, 0.2), h = b.rng.range(5.5, 9), col = mix(C('#7d9a48'), C('#b3b866'), b.rng.next());
    const tip: V3 = [Math.cos(a) * (r + h * lean), h, Math.sin(a) * (r + h * lean)], mid: V3 = [Math.cos(a) * (r + h * lean * 0.3), h * 0.55, Math.sin(a) * (r + h * lean * 0.3)];
    b.loft([{ p: [Math.cos(a) * r, -0.2, Math.sin(a) * r], rx: 0.07 }, { p: mid, rx: 0.06 }, { p: tip, rx: 0.02 }], { segs: low ? 3 : 4, color: col, capA: false, capB: false });
    for (let k = 0; k < (low ? 2 : 6); k++) {
      const t = b.rng.range(0.35, 1), c = b.rng.next() * TAU, p: V3 = [mid[0] + (tip[0] - mid[0]) * t, mid[1] + (tip[1] - mid[1]) * t, mid[2] + (tip[2] - mid[2]) * t], l = low ? 1.3 : 0.8;
      b.leaf(p, [p[0] + Math.cos(c) * l, p[1] - 0.15, p[2] + Math.sin(c) * l], [p[0] + Math.cos(c + 0.5) * l * 0.6, p[1] + 0.12, p[2] + Math.sin(c + 0.5) * l * 0.6], mix(C('#587f34'), C('#9fb853'), b.rng.next()));
    }
  }
});

export const bush = (seed: number, dark = '#55612f', light = '#98a052', flower?: string) => species(seed, 0, 1.4, 'bush', (b, low) => {
  const f = leafy(C(dark), C(light));
  for (let i = 0; i < (low ? 2 : 4); i++) b.blob([b.rng.sym(0.6), b.rng.range(0.25, 0.65), b.rng.sym(0.6)], [b.rng.range(0.45, 0.8), b.rng.range(0.4, 0.65), b.rng.range(0.45, 0.8)],
    flower ? (y, n) => (y > 0.2 && Math.sin(n[0] * 11 + n[2] * 7) > 0.45 ? C(flower) : f(y)) : f, { detail: low ? 0 : 1, jitter: 0.26 });
});
export const thorn = (seed: number) => species(seed, 0, 1.8, 'bush', (b, low) => {
  for (let i = 0; i < (low ? 5 : 11); i++) {
    const a = b.rng.next() * TAU, t = branch(b, [0, -0.1, 0], [Math.cos(a) * 0.8, 1, Math.sin(a) * 0.8], b.rng.range(1, 1.9), 0.05, 0.015, C('#7b6b55'), { n: 2, segs: 3 });
    if (!low) b.blob(t, [0.28, 0.2, 0.28], leafy(C('#77793f'), C('#a5a25d')), { detail: 0 });
  }
});
export const fern = (seed: number, col = '#4f8a3a') => species(seed, 0, 1, 'bush', (b, low) => {
  const n = low ? 5 : 10;
  for (let i = 0; i < n; i++) {
    const a = around(i, n, b.rng.sym(0.3)), c = Math.cos(a), s = Math.sin(a), l = b.rng.range(0.7, 1.2), k = mix(C(col), C('#93b657'), b.rng.next() * 0.6), m: V3 = [c * l * 0.55, b.rng.range(0.5, 0.85), s * l * 0.55], e: V3 = [c * l, 0.25, s * l];
    b.leaf([0, 0, 0], [m[0] - s * 0.17, m[1], m[2] + c * 0.17], [m[0] + s * 0.17, m[1], m[2] - c * 0.17], k);
    b.leaf([m[0] - s * 0.17, m[1], m[2] + c * 0.17], e, [m[0] + s * 0.17, m[1], m[2] - c * 0.17], shade(k, 1.08));
  }
});
/** Dense clump of razor grass, taller than a man. */
export const elephantGrass = (seed: number, a = '#8c8a44', z = '#cdbb72') => species(seed, 0, 2.6, 'bush', (b, low) => {
  const n = low ? 13 : 30;
  for (let i = 0; i < n; i++) {
    const an = b.rng.next() * TAU, r = b.rng.next() * 0.55, h = b.rng.range(1.9, 3.3), l = b.rng.range(0.2, 0.9), w = low ? 0.13 : 0.07, x = Math.cos(an) * r, y = Math.sin(an) * r;
    const k = mix(C(a), C(z), b.rng.next()), mx = x + Math.cos(an) * l * 0.3, my = y + Math.sin(an) * l * 0.3;
    if (!low) { b.leaf([x - w, -0.1, y], [x + w, -0.1, y + w], [mx + w * 0.7, h * 0.6, my], shade(k, 0.72)); b.leaf([x - w, -0.1, y], [mx + w * 0.7, h * 0.6, my], [mx - w * 0.7, h * 0.6, my], shade(k, 0.72)); b.leaf([mx - w * 0.7, h * 0.6, my], [mx + w * 0.7, h * 0.6, my], [x + Math.cos(an) * l, h, y + Math.sin(an) * l], k); }
    else b.leaf([x - w, -0.1, y], [x + w, -0.1, y + w], [x + Math.cos(an) * l, h, y + Math.sin(an) * l], k);
  }
});
export const dead = (seed: number) => species(seed, 0.25, 5, 'none', (b, low) => {
  const k = C('#8f8270'), t = branch(b, [0, -0.3, 0], [b.rng.sym(0.3), 1, b.rng.sym(0.3)], 2.6, 0.26, 0.15, k, { segs: 5 });
  for (let i = 0; i < 4; i++) { const a = around(i, 4, b.rng.sym(0.6)), e = branch(b, t, [Math.cos(a), b.rng.range(0.4, 1), Math.sin(a)], b.rng.range(1.2, 2.2), 0.11, 0.03, k, { segs: 3 }); if (!low) branch(b, e, [Math.cos(a + 1), 0.7, Math.sin(a + 1)], 0.9, 0.03, 0.01, k, { n: 2, segs: 3 }); }
});
export const flowers = (seed: number, col: string) => species(seed, 0, 0.5, 'bush', (b) => {
  for (let i = 0; i < 7; i++) {
    const x = b.rng.sym(0.4), z = b.rng.sym(0.4), h = b.rng.range(0.25, 0.55), c = C(col);
    b.leaf([x - 0.02, 0, z], [x + 0.02, 0, z], [x, h, z], C('#5d7f3c'));
    for (let k = 0; k < 4; k++) { const a = around(k, 4), a2 = a + 1.1; b.leaf([x, h, z], [x + Math.cos(a) * 0.1, h + 0.05, z + Math.sin(a) * 0.1], [x + Math.cos(a2) * 0.1, h + 0.05, z + Math.sin(a2) * 0.1], c); }
  }
});

export const rock = (seed: number, a = '#8d7f6c', z = '#b5a58b') => species(seed, 0.85, 1.2, 'none', (b, low) => {
  const lo = C(a), hi = C(z);
  b.blob([0, 0.3, 0], [1, b.rng.range(0.6, 0.95), b.rng.range(0.75, 1)], (y) => mix(lo, hi, Math.max(0, y)), { detail: low ? 0 : 1, jitter: 0.2, flatBottom: 0.5 });
  if (b.rng.chance(0.6)) b.blob([b.rng.sym(0.7), 0.1, b.rng.sym(0.7)], [0.5, 0.4, 0.5], (y) => mix(lo, hi, Math.max(0, y) * 0.8), { detail: 0, jitter: 0.25 });
});
/** Balanced stack of weathered boulders, as on a kopje. */
export const boulder = (seed: number, a = '#8e7259', z = '#c19c74') => species(seed, 2.2, 4.5, 'none', (b, low) => {
  const lo = C(a), hi = C(z); let y = 0;
  for (let i = 0; i < 3; i++) { const r = 2.4 - i * 0.55; b.blob([b.rng.sym(0.4), y + r * 0.5, b.rng.sym(0.4)], [r * b.rng.range(0.9, 1.1), r * 0.72, r * b.rng.range(0.85, 1.05)], (q) => mix(lo, hi, q * 0.5 + 0.5), { detail: low ? 0 : 1, jitter: 0.13 }); y += r * 1.05; }
});
export const log = (seed: number, moss = false) => species(seed, 0.4, 0.7, 'none', (b) => {
  const k = C('#6b553f');
  b.loft([{ p: [-2.2, 0.25, 0], rx: 0.34 }, { p: [0, 0.32, b.rng.sym(0.2)], rx: 0.36 }, { p: [2.1, 0.22, b.rng.sym(0.3)], rx: 0.26 }], { segs: 7, paint: (_, s) => (moss && s > 0 && s < 4 ? C('#6d8a3c') : k) });
  branch(b, [0.8, 0.4, 0], [0.3, 1, 0.5], 0.8, 0.1, 0.04, k, { n: 2, segs: 4 });
});

/** One grass tuft. Thousands of these are drawn around the player. */
export function grassTuft(tall: boolean, blades = 9): THREE.BufferGeometry {
  const b = new MeshBuilder(tall ? 5 : 3); b.vary = 0.12;
  const w: RGB = [1, 1, 1], h = tall ? 0.92 : 0.36;
  for (let i = 0; i < blades; i++) {
    const a = around(i, blades, b.rng.sym(0.6)), r = b.rng.range(0.04, tall ? 0.46 : 0.34), k = h * b.rng.range(0.5, 1.15), l = k * b.rng.range(0.12, 0.45), t = tall ? 0.028 : 0.022;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    b.tri([x - Math.sin(a) * t, 0, z + Math.cos(a) * t], [x + Math.sin(a) * t, 0, z - Math.cos(a) * t], [x + Math.cos(a) * l, k, z + Math.sin(a) * l], shade(w, 0.85));
    b.tri([x + Math.sin(a) * t, 0, z - Math.cos(a) * t], [x - Math.sin(a) * t, 0, z + Math.cos(a) * t], [x + Math.cos(a) * l, k, z + Math.sin(a) * l], w);
  }
  const g = b.build(), n = g.attributes.normal, p = g.attributes.position, c = g.attributes.color;
  // Dark at the root and bright at the tip, so the tufts melt into the ground.
  for (let i = 0; i < n.count; i++) { n.setXYZ(i, 0, 1, 0); const k = p.getY(i) > 0.05 ? 1.12 : 0.74; c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k); }
  return g;
}
