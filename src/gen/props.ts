import type * as THREE from 'three';
import type { V3 } from '../core/math';
import { TAU } from '../core/math';
import { C, MeshBuilder, mix, shade, type RGB } from './MeshBuilder';

/** Obstacle in the prop's own space: centre x/z, half sizes, bottom and top. */
export type LocalBox = [x: number, z: number, hx: number, hz: number, y0: number, y1: number, rot?: number];
export interface Prop { geo: THREE.BufferGeometry; cols: LocalBox[]; glow?: THREE.BufferGeometry }
const WOOD = C('#7a5b3c'), DARK = C('#4f3b28'), IRON = C('#3d3f42'), CANVAS = C('#d8c79c'), THATCH = C('#b89a5c'), MUD = C('#a3754d'), BRASS = C('#b98f3d');
function make(draw: (b: MeshBuilder) => LocalBox[] | void, seed = 1, glow?: (b: MeshBuilder) => void): Prop {
  const b = new MeshBuilder(seed); b.vary = 0.06;
  const cols = draw(b) ?? [];
  let g: THREE.BufferGeometry | undefined;
  if (glow) { const k = new MeshBuilder(seed); k.vary = 0.04; glow(k); g = k.build(); }
  return { geo: b.build(), cols, glow: g };
}
/** Wall along x with rectangular openings, adding colliders around each opening. */
function wall(b: MeshBuilder, cols: LocalBox[], x0: number, x1: number, z: number, y0: number, h: number, th: number, color: RGB, holes: [number, number, number, number][] = [], turn = false) {
  const put = (a: number, c: number, lo: number, hi: number) => {
    if (c - a < 0.02 || hi - lo < 0.02) return;
    const m = (a + c) / 2, n = Math.max(1, Math.round((c - a) / 1.4));
    for (let i = 0; i < n; i++) { const w = (c - a) / n, p = a + w * (i + 0.5); b.box(turn ? [z, (lo + hi) / 2, p] : [p, (lo + hi) / 2, z], turn ? [th, hi - lo, w] : [w, hi - lo, th], color); }
    cols.push(turn ? [z, m, th / 2, (c - a) / 2, lo, hi] : [m, z, (c - a) / 2, th / 2, lo, hi]);
  };
  let x = x0;
  for (const [a, c, lo, hi] of [...holes].sort((p, q) => p[0] - q[0])) { put(x, a, y0, y0 + h); put(a, c, y0, y0 + lo); put(a, c, y0 + hi, y0 + h); x = c; }
  put(x, x1, y0, y0 + h);
}

export const tent = (seed = 1, w = 2.6, l = 3.4, h = 2.1, color = '#d8c79c') => make((b) => {
  const c = C(color), z = l / 2, x = w / 2;
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) { const a = -z + (l * i) / 3, e = a + l / 3, sag = (i === 1 ? 0.08 : 0.04); b.leaf([0, h - (i ? sag : 0), a], [s * x, 0.05, a], [s * x, 0.05, e], shade(c, s > 0 ? 1 : 0.9)); b.leaf([0, h - (i ? sag : 0), a], [s * x, 0.05, e], [0, h - (i < 2 ? sag : 0), e], shade(c, s > 0 ? 0.96 : 0.86)); }
    b.limb([s * x, 0.05, -z], [s * (x + 0.8), 0, -z - 0.5], 0.012, 0.012, DARK, 3); b.limb([s * x, 0.05, z], [s * (x + 0.8), 0, z + 0.5], 0.012, 0.012, DARK, 3);
    b.leaf([0, h, z], [s * x, 0.05, z], [s * x * 0.55, 0.05, z + 0.35], shade(c, 0.8));
  }
  b.leaf([0, h, -z], [-x, 0.05, -z], [x, 0.05, -z], shade(c, 0.7));
  b.limb([0, 0, z], [0, h + 0.1, z], 0.035, 0.03, WOOD, 5); b.limb([0, 0, -z], [0, h + 0.1, -z], 0.035, 0.03, WOOD, 5);
  b.box([-w * 0.22, 0.06, -0.1], [0.75, 0.1, 1.9], C('#8c6f4c')); b.box([-w * 0.22, 0.15, -0.8], [0.55, 0.1, 0.35], C('#c4b48c'));
  return [[x * 0.78, 0, 0.14, z, 0, 1.2], [-x * 0.78, 0, 0.14, z, 0, 1.2], [0, -z, x * 0.8, 0.1, 0, 1.8]];
}, seed);

export const marquee = () => make((b) => {
  const c = C('#cdb98a');
  for (const s of [-1, 1]) { b.leaf([-4, 3.1, 0], [-4, 1.9, s * 2.6], [4, 1.9, s * 2.6], shade(c, s > 0 ? 1 : 0.88)); b.leaf([-4, 3.1, 0], [4, 1.9, s * 2.6], [4, 3.1, 0], shade(c, s > 0 ? 0.97 : 0.85)); for (const x of [-4, 0, 4]) b.limb([x, 0, s * 2.6], [x, 1.95, s * 2.6], 0.05, 0.04, WOOD, 5); }
  b.limb([-4, 0, 0], [-4, 3.2, 0], 0.06, 0.05, WOOD, 5); b.limb([4, 0, 0], [4, 3.2, 0], 0.06, 0.05, WOOD, 5);
  b.box([0, 0.74, 0], [4.2, 0.07, 0.95], WOOD); for (const x of [-1.9, 1.9]) for (const z of [-0.38, 0.38]) b.box([x, 0.37, z], [0.07, 0.74, 0.07], DARK);
  for (const z of [-0.95, 0.95]) b.box([0, 0.43, z], [4, 0.06, 0.3], WOOD);
  for (let i = 0; i < 5; i++) b.box([-1.6 + i * 0.8, 0.81, i % 2 ? 0.2 : -0.2], [0.14, 0.06, 0.14], C('#d8d2c2'), { taper: 1.2 });
  return [[0, 0, 2.2, 0.55, 0, 0.8]];
});

/** The lonely station: one brick room under an iron roof, with a glass door and holes along the floor. */
export const STATION = { w: 5.4, d: 4.4, floor: 0.5 };
export const station = () => make((b) => {
  const cols: LocalBox[] = [], brick = C('#a8694a'), plaster = C('#d9c9a4'), { w, d, floor } = STATION, x = w / 2, z = d / 2;
  b.box([0, floor / 2, 0], [w + 0.5, floor, d + 0.5], C('#8f7d64')); cols.push([0, 0, w / 2 + 0.25, d / 2 + 0.25, 0, floor]);
  b.box([0, floor * 0.45, z + 2.1], [w + 7, floor * 0.9, 3.8], C('#9d8c70')); cols.push([0, z + 2.1, (w + 7) / 2, 1.9, 0, floor * 0.9]);
  for (const s of [-1, 1]) { b.box([s * (w / 2 + 4.2), floor * 0.2, z + 2.1], [1.2, floor * 0.4, 2.4], C('#8f7d64')); cols.push([s * (w / 2 + 4.2), z + 2.1, 0.6, 1.2, 0, floor * 0.45]); }
  wall(b, cols, -x, x, z, floor, 2.7, 0.22, brick, [[-0.5, 0.5, 0, 2.15], [1.25, 2.15, 0.95, 1.95]]);
  wall(b, cols, -x, x, -z, floor, 2.7, 0.22, brick, [[-0.55, 0.45, 1.1, 1.9]]);
  wall(b, cols, -z, z, x, floor, 2.7, 0.22, shade(brick, 0.93), [], true); wall(b, cols, -z, z, -x, floor, 2.7, 0.22, shade(brick, 0.93), [], true);
  for (const s of [-1, 1]) { b.box([s * (x - 0.13), floor + 1.35, 0], [0.04, 2.7, d - 0.25], plaster); }
  b.box([0, floor + 2.72, 0], [w - 0.1, 0.05, d - 0.1], C('#8a7352'));
  for (let i = 0; i < 12; i++) { const p = -x - 0.7 + (i + 0.5) * ((w + 1.4) / 12), c = shade(C('#7f8786'), i % 2 ? 1 : 0.84), q = (w + 1.4) / 24; for (const s of [-1, 1]) { const zz = s > 0 ? z + 1.9 : -z - 0.6; b.leaf([p - q, floor + 3.9, 0], [p - q, floor + 2.6, zz], [p + q, floor + 2.6, zz], c); b.leaf([p - q, floor + 3.9, 0], [p + q, floor + 2.6, zz], [p + q, floor + 3.9, 0], c); } }
  for (const s of [-1, 1]) b.leaf([s * x, floor + 2.7, -z], [s * x, floor + 2.7, z], [s * x, floor + 3.85, 0], brick);
  for (const px of [-x - 0.4, 0, x + 0.4].filter(Boolean)) { b.limb([px, floor, z + 1.8], [px, floor + 2.65, z + 1.8], 0.06, 0.05, DARK, 5); cols.push([px, z + 1.8, 0.07, 0.07, floor, floor + 2.6]); }
  // furniture: cot, table, stool, shelf
  b.box([-x + 0.65, floor + 0.36, -z + 1.2], [0.85, 0.1, 1.95], C('#8a6d4a')); b.box([-x + 0.65, floor + 0.44, -z + 1.2], [0.8, 0.08, 1.9], C('#c9bb95')); b.box([-x + 0.65, floor + 0.52, -z + 0.45], [0.6, 0.1, 0.32], C('#e3dac0'));
  for (const a of [-0.36, 0.36]) for (const c of [-0.9, 0.9]) b.box([-x + 0.65 + a, floor + 0.17, -z + 1.2 + c], [0.06, 0.34, 0.06], DARK);
  cols.push([-x + 0.65, -z + 1.2, 0.42, 0.97, floor, floor + 0.5]);
  b.box([x - 0.6, floor + 0.74, -z + 1.0], [0.8, 0.06, 1.3], WOOD); for (const a of [-0.33, 0.33]) for (const c of [-0.55, 0.55]) b.box([x - 0.6 + a, floor + 0.36, -z + 1 + c], [0.06, 0.72, 0.06], DARK);
  cols.push([x - 0.6, -z + 1, 0.4, 0.65, floor, floor + 0.78]);
  b.box([x - 0.6, floor + 0.8, -z + 0.7], [0.3, 0.06, 0.4], C('#6f2f2a')); b.box([x - 0.55, floor + 0.79, -z + 1.2], [0.42, 0.03, 0.3], C('#eee3c5'));
  b.box([x - 0.25, floor + 1.7, 1.1], [0.28, 0.04, 1.3], WOOD); for (let i = 0; i < 5; i++) b.box([x - 0.25, floor + 1.83, 0.6 + i * 0.24], [0.16, 0.22, 0.13], [C('#8c3f32'), C('#cdb05b'), C('#5d7a6b')][i % 3]);
  // skirting holes
  for (const p of [-1.7, 0.2, 1.6]) b.box([p, floor + 0.07, -z + 0.115], [0.16, 0.13, 0.02], C('#120d0a'));
  return cols;
}, 4);
/** The sign board, lamp post and gate beside the line. */
export const stationSign = () => make((b) => { for (const s of [-1, 1]) b.box([s * 1.1, 0.9, 0], [0.09, 1.8, 0.09], DARK); b.box([0, 1.6, 0], [2.5, 0.6, 0.07], C('#e6dcc0')); b.box([0, 1.6, 0.04], [2.1, 0.06, 0.02], C('#33291f')); return [[0, 0, 1.2, 0.08, 0, 1.9]]; });
export const gate = () => make((b) => { for (const s of [-1, 1]) b.box([s * 1.6, 0.8, 0], [0.18, 1.6, 0.18], C('#e0d6ba')); for (let i = 0; i < 4; i++) b.box([0, 0.35 + i * 0.32, 0], [3, 0.1, 0.06], C('#d4c8a8')); b.box([0, 0.8, 0.02], [3.1, 0.08, 0.05], C('#c4b690'), { rot: [0, 0, 0.36] }); return [[0, 0, 1.7, 0.12, 0, 1.6]]; });
export const telegraph = () => make((b) => { b.limb([0, -0.3, 0], [0, 6, 0], 0.1, 0.07, DARK, 5); b.box([0, 5.6, 0], [1.4, 0.1, 0.1], DARK); for (const s of [-0.6, -0.2, 0.2, 0.6]) b.box([s, 5.72, 0], [0.07, 0.14, 0.07], C('#cfd6cf')); return [[0, 0, 0.1, 0.1, 0, 6]]; });
/** Six metres of metre-gauge track. */
export const track = () => make((b) => { b.loft([{ p: [0, 0.02, -3.05], rx: 1.7, ry: 0.16 }, { p: [0, 0.02, 3.05], rx: 1.7, ry: 0.16 }], { segs: 6, color: C('#8d8171') }); for (let i = 0; i < 8; i++) b.box([0, 0.19, -2.62 + i * 0.75], [1.9, 0.12, 0.22], DARK); for (const s of [-1, 1]) b.box([s * 0.52, 0.31, 0], [0.07, 0.14, 6.04], C('#8c8984'), { top: C('#b9b6ae') }); });

const wheel = (b: MeshBuilder, x: number, y: number, z: number, r: number, c = IRON) => { b.loft([{ p: [x - 0.06, y, z], rx: r }, { p: [x + 0.06, y, z], rx: r }], { segs: 12, color: c, up: [0, 1, 0] }); b.box([x + Math.sign(x) * 0.07, y, z], [0.03, r * 1.5, 0.08], C('#8b2f25')); b.box([x + Math.sign(x) * 0.07, y, z], [0.03, 0.08, r * 1.5], C('#8b2f25')); };
export const locomotive = () => make((b) => {
  const g = C('#2f4a3a');
  b.box([0, 0.85, 0], [1.5, 0.24, 7.4], IRON);
  b.loft([{ p: [0, 1.75, -0.8], rx: 0.68 }, { p: [0, 1.75, 2.9], rx: 0.68 }, { p: [0, 1.75, 3.4], rx: 0.7 }, { p: [0, 1.75, 3.55], rx: 0.45 }], { segs: 12, paint: (i) => (i === 1 ? IRON : g) });
  for (const z of [0, 1.4, 2.7]) b.loft([{ p: [0, 1.75, z], rx: 0.71 }, { p: [0, 1.75, z + 0.08], rx: 0.71 }], { segs: 12, color: BRASS });
  b.loft([{ p: [0, 2.35, 3], rx: 0.2 }, { p: [0, 3, 3], rx: 0.18 }, { p: [0, 3.25, 3], rx: 0.3 }, { p: [0, 3.35, 3], rx: 0.22 }], { segs: 9, color: IRON }); b.blob([0, 2.5, 1.2], [0.28, 0.35, 0.28], BRASS, { jitter: 0.02 });
  b.box([0, 2.2, -1.9], [1.8, 0.1, 2], IRON); for (const s of [-1, 1]) { b.box([s * 0.85, 1.6, -1.9], [0.07, 1.2, 1.9], g); b.box([s * 0.85, 2.85, -1], [0.07, 1.3, 0.1], g); b.box([s * 0.85, 2.85, -2.8], [0.07, 1.3, 0.1], g); } b.box([0, 1.9, -0.95], [1.7, 1.8, 0.08], g); b.box([0, 3.5, -1.9], [2.1, 0.1, 2.3], IRON);
  for (const s of [-1, 1]) { for (const z of [-2.2, -0.6, 1]) wheel(b, s * 0.62, 0.62, z, 0.55); wheel(b, s * 0.62, 0.42, 2.7, 0.36); b.box([s * 0.78, 0.62, -0.6], [0.06, 0.1, 3.4], C('#a9a49a')); b.loft([{ p: [s * 0.75, 0.85, 2.1], rx: 0.22 }, { p: [s * 0.75, 0.85, 3], rx: 0.22 }], { segs: 8, color: g }); }
  b.box([0, 0.5, 3.8], [1.7, 0.5, 0.15], C('#8b2f25'), { rot: [-0.3, 0, 0] });
  return [[0, 0, 0.9, 3.8, 0, 3.2]];
}, 3, (b) => b.blob([0, 2.55, 3.55], 0.16, C('#ffe2a0'), { detail: 0, jitter: 0 }));
export const carriage = (kind: 'coach' | 'wagon' | 'tank' = 'coach') => make((b) => {
  b.box([0, 0.82, 0], [1.7, 0.2, 7], IRON); for (const s of [-1, 1]) for (const z of [-2.5, -1.7, 1.7, 2.5]) wheel(b, s * 0.6, 0.42, z, 0.36);
  if (kind === 'coach') { const c = C('#8a4a2e'), k = C('#dccb9f'); for (const s of [-1, 1]) { b.box([s * 0.95, 1.45, 0], [0.08, 1.1, 6.9], c); b.box([s * 0.95, 2.75, 0], [0.08, 0.35, 6.9], k); for (let i = 0; i < 7; i++) b.box([s * 0.95, 2.28, -3.4 + i * 1.133], [0.08, 0.62, 0.22], k); } for (const z of [-3.45, 3.45]) b.box([0, 1.9, z], [1.95, 2, 0.08], c); b.loft([{ p: [0, 2.95, -3.8], rx: 1.15, ry: 0.28 }, { p: [0, 2.95, 3.8], rx: 1.15, ry: 0.28 }], { segs: 8, color: C('#6f7672') }); }
  if (kind === 'wagon') { const c = C('#75563a'); for (const s of [-1, 1]) b.box([s * 0.95, 1.4, 0], [0.08, 0.95, 6.9], c); for (const z of [-3.45, 3.45]) b.box([0, 1.4, z], [1.95, 0.95, 0.08], c); for (let i = 0; i < 7; i++) b.box([b.rng.sym(0.4), 1.35 + b.rng.next() * 0.3, -2.8 + i * 0.9], [0.9, 0.7, 0.7], mix(WOOD, CANVAS, b.rng.next() * 0.6), { rot: [0, b.rng.sym(0.3), 0] }); }
  if (kind === 'tank') b.loft([{ p: [0, 1.75, -3.2], rx: 0.8 }, { p: [0, 1.75, -3], rx: 0.9 }, { p: [0, 1.75, 3], rx: 0.9 }, { p: [0, 1.75, 3.2], rx: 0.8 }], { segs: 10, color: C('#5a6264') });
  return [[0, 0, 1, 3.6, 0, 3]];
}, 5);

export const hut = (seed = 1, r = 2.1) => make((b) => {
  const n = 12, cols: LocalBox[] = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU, a2 = ((i + 1) / n) * TAU, door = i === 2 || i === 3, h0 = door ? 1.65 : 0, c = mix(MUD, C('#8a6443'), b.rng.next()); const P = (t: number, y: number, k = 1): V3 => [Math.cos(t) * r * k, y, Math.sin(t) * r * k]; b.quad(P(a2, h0), P(a, h0), P(a, 2), P(a2, 2), c); b.quad(P(a, h0, 0.94), P(a2, h0, 0.94), P(a2, 2, 0.94), P(a, 2, 0.94), shade(c, 0.6)); if (!door) { const m = (a + a2) / 2; cols.push([Math.cos(m) * r * 0.96, Math.sin(m) * r * 0.96, r * 0.27, 0.1, 0, 2, -m - Math.PI / 2]); } }
  b.loft([{ p: [0, 1.75, 0], rx: r * 1.4 }, { p: [0, 2.5, 0], rx: r * 0.98 }, { p: [0, 3.3, 0], rx: r * 0.45 }, { p: [0, 3.9, 0], rx: 0.06 }], { segs: 14, paint: (i, s) => mix(THATCH, C('#8d7440'), ((i * 5 + s * 3) % 7) / 8), capA: false, vary: 0.12 });
  b.loft([{ p: [0, 1.74, 0], rx: r * 1.38 }, { p: [0, 3.7, 0], rx: 0.1 }], { segs: 14, color: C('#4d3c22'), capA: true, capB: false });
  return cols;
}, seed);
export const granary = () => make((b) => { for (const s of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) b.limb([s[0], 0, s[1]], [s[0], 0.8, s[1]], 0.07, 0.06, DARK, 5); b.loft([{ p: [0, 0.75, 0], rx: 0.8 }, { p: [0, 1.3, 0], rx: 0.95 }, { p: [0, 1.9, 0], rx: 0.8 }], { segs: 9, color: MUD }); b.loft([{ p: [0, 1.8, 0], rx: 1.2 }, { p: [0, 2.8, 0], rx: 0.05 }], { segs: 9, color: THATCH }); return [[0, 0, 0.7, 0.7, 0, 2]]; });
/** Ring of cut thorn, with a gap. */
export const boma = (r = 9, seed = 2) => make((b) => { const cols: LocalBox[] = [], n = Math.round(r * 3.4); for (let i = 0; i < n; i++) { const a = (i / n) * TAU; if (a < 0.28 || a > TAU - 0.28) continue; const x = Math.sin(a) * r, z = Math.cos(a) * r; for (let k = 0; k < 4; k++) { const q = b.rng.next() * TAU; b.limb([x + b.rng.sym(0.3), 0, z + b.rng.sym(0.3)], [x + Math.cos(q) * 0.7, b.rng.range(0.7, 1.4), z + Math.sin(q) * 0.7], 0.04, 0.01, mix(C('#87755c'), C('#6f7140'), b.rng.next()), 3); } cols.push([x, z, (Math.PI * r) / n + 0.1, 0.3, 0, 1.3, a]); } return cols; }, seed);

/** Rest house: wide iron roof, deep veranda. Opens on the +z side. */
export const restHouse = () => make((b) => {
  const cols: LocalBox[] = [], w = C('#e0d4b4'); b.box([0, 0.25, 0.6], [9, 0.5, 8], C('#84725a')); cols.push([0, 0.6, 4.5, 4, 0, 0.5]); b.box([0, 0.12, 5], [2, 0.25, 0.9], C('#84725a')); cols.push([0, 5, 1, 0.45, 0, 0.25]);
  wall(b, cols, -4, 4, 2, 0.5, 2.7, 0.2, w, [[-0.6, 0.6, 0, 2.2], [-3, -1.8, 0.9, 1.9], [1.8, 3, 0.9, 1.9]]); wall(b, cols, -4, 4, -3, 0.5, 2.7, 0.2, w, [[-2.6, -1.4, 0.9, 1.9], [1.4, 2.6, 0.9, 1.9]]); wall(b, cols, -3, 2, 4, 0.5, 2.7, 0.2, shade(w, 0.93), [], true); wall(b, cols, -3, 2, -4, 0.5, 2.7, 0.2, shade(w, 0.93), [], true);
  for (let i = 0; i < 16; i++) { const p = -4.9 + (i + 0.5) * 0.6125, c = shade(C('#8d4b38'), i % 2 ? 1 : 0.87); for (const s of [-1, 1]) { const zz = s > 0 ? 4.7 : -3.6, yy = s > 0 ? 2.75 : 3; b.leaf([p - 0.31, 4.9, -0.4], [p - 0.31, yy, zz], [p + 0.31, yy, zz], c); b.leaf([p - 0.31, 4.9, -0.4], [p + 0.31, yy, zz], [p + 0.31, 4.9, -0.4], c); } }
  for (const s of [-1, 1]) { b.leaf([s * 4, 3.2, -3], [s * 4, 3.2, 2], [s * 4, 4.75, -0.4], w); } b.box([0, 3.22, -0.5], [8, 0.05, 5], C('#8a7352'));
  for (const x of [-4.2, -1.4, 1.4, 4.2]) { b.limb([x, 0.5, 4.4], [x, 2.85, 4.4], 0.07, 0.06, DARK, 5); cols.push([x, 4.4, 0.08, 0.08, 0.5, 2.8]); }
  b.box([-2.6, 1.2, -1.4], [1.2, 0.07, 1.8], WOOD); for (const x of [-3.1, -2.1]) for (const z of [-2.2, -0.6]) b.box([x, 0.85, z], [0.08, 0.7, 0.08], DARK); cols.push([-2.6, -1.4, 0.6, 0.9, 0.5, 1.25]); b.box([2.9, 0.9, -1.8], [1, 0.14, 2], C('#c9bb95')); cols.push([2.9, -1.8, 0.5, 1, 0.5, 1]);
  b.box([-2.6, 0.95, 3.2], [0.7, 0.08, 0.7], WOOD); b.box([-2.6, 1.3, 2.88], [0.7, 0.7, 0.07], WOOD); cols.push([-2.6, 3.2, 0.36, 0.36, 0.5, 1]); return cols;
}, 8);
/** Trading-post storefront for the river port. */
export const store = (seed = 1) => make((b) => { const cols: LocalBox[] = [], w = mix(C('#c9a878'), C('#d9d0b8'), b.rng.next()); wall(b, cols, -3, 3, 2, 0, 3, 0.16, w, [[-0.6, 0.6, 0, 2.2], [1.2, 2.4, 1, 2]]); wall(b, cols, -3, 3, -2, 0, 3, 0.16, w); wall(b, cols, -2, 2, 3, 0, 3, 0.16, shade(w, 0.92), [], true); wall(b, cols, -2, 2, -3, 0, 3, 0.16, shade(w, 0.92), [], true); for (const s of [-1, 1]) { b.leaf([-3.5, 4.3, 0], [-3.5, 2.8, s * 2.8], [3.5, 2.8, s * 2.8], THATCH); b.leaf([-3.5, 4.3, 0], [3.5, 2.8, s * 2.8], [3.5, 4.3, 0], shade(THATCH, 0.92)); b.leaf([s * 3, 3, -2], [s * 3, 3, 2], [s * 3, 4.2, 0], w); } b.box([0, 3.1, 2.15], [2.6, 0.5, 0.08], C('#e8dcb8')); b.box([0, 1, -0.6], [4.4, 0.1, 0.7], WOOD); b.box([0, 0.5, -0.4], [4.4, 1, 0.1], DARK); cols.push([0, -0.6, 2.2, 0.4, 0, 1.05]); for (let i = 0; i < 9; i++) b.box([-2 + i * 0.5, 1.15 + (i % 3) * 0.08, -0.7], [0.26, 0.25 + (i % 3) * 0.12, 0.26], [C('#8c3f32'), C('#5d7a6b'), C('#cdb05b')][i % 3]); return cols; }, seed);
export const jetty = (l = 22) => make((b) => { for (let i = 0; i < l / 0.4; i++) b.box([0, 0, i * 0.4], [2.6, 0.08, 0.34], mix(WOOD, C('#9c8462'), b.rng.next())); for (let i = 0; i <= l / 4; i++) for (const s of [-1, 1]) b.limb([s * 1.2, -4, i * 4], [s * 1.2, 0.7, i * 4], 0.11, 0.1, DARK, 6); return [[0, l / 2, 1.3, l / 2, -0.6, 0.04]]; });
export const steamer = () => make((b) => {
  const h = C('#e8e0cc'), z = 11;
  b.loft([{ p: [0, 0.2, -z], rx: 1.6, ry: 1 }, { p: [0, 0.15, -z * 0.5], rx: 2.5, ry: 1.3 }, { p: [0, 0.15, z * 0.4], rx: 2.5, ry: 1.3 }, { p: [0, 0.4, z * 0.85], rx: 1.2, ry: 1.2 }, { p: [0, 0.8, z * 1.08], rx: 0.1, ry: 0.8 }], { segs: 8, paint: (_, s) => (s > 3 ? C('#7c2f28') : h) });
  b.box([0, 1.25, -1], [4.6, 0.14, 19], WOOD); b.box([0, 2.5, -2], [3.2, 2.3, 10], h); b.box([0, 3.75, -1.5], [4.6, 0.14, 13.5], C('#b9a884')); for (let i = 0; i < 8; i++) for (const s of [-1, 1]) { b.box([s * 1.63, 2.65, -6.2 + i * 1.2], [0.05, 0.55, 0.5], C('#3c5560')); b.limb([s * 2.2, 1.3, -7.6 + i * 1.75], [s * 2.2, 3.75, -7.6 + i * 1.75], 0.04, 0.04, C('#d8ceb2'), 4); }
  b.box([0, 4.6, 2.4], [2.2, 1.6, 2], h); b.box([0, 4.9, 3.42], [1.9, 0.6, 0.04], C('#3c5560')); b.box([0, 5.45, 2.4], [2.7, 0.1, 2.6], C('#b9a884')); b.limb([0, 3.7, -2.6], [0, 7.6, -2.6], 0.48, 0.44, C('#2d2a28'), 9); b.limb([0, 6.2, -2.6], [0, 6.8, -2.6], 0.5, 0.49, C('#a8372c'), 9); b.limb([0, 1.2, 7.5], [0, 7, 7.5], 0.09, 0.05, WOOD, 5);
  return [[0, -1, 2.3, 9.5, -1, 1.32], [0, -2, 1.6, 5, 1.2, 3.8]];
}, 2);
export const canoe = () => make((b) => { const c = C('#6a4a30'), P = [[-2.4, 0.05], [-1.6, 0.34], [0, 0.42], [1.6, 0.34], [2.4, 0.05]]; for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const [z, w] = P[i], [z2, w2] = P[i + 1], y = i === 0 ? 0.5 : 0.4, y2 = i === 3 ? 0.5 : 0.4; b.leaf([s * w, y, z], [0, 0, z * 0.9], [0, 0, z2 * 0.9], c); b.leaf([s * w, y, z], [0, 0, z2 * 0.9], [s * w2, y2, z2], shade(c, 0.9)); } return [[0, 0, 0.45, 2.3, 0, 0.45]]; });

export const crate = (seed = 1) => make((b) => { const s = b.rng.range(0.55, 0.85); b.box([0, s / 2, 0], [s * 1.2, s, s], WOOD); for (const y of [0.1, 0.5, 0.9]) b.box([0, s * y, 0], [s * 1.24, 0.06, s * 1.04], DARK); return [[0, 0, s * 0.6, s / 2, 0, s]]; }, seed);
export const barrel = () => make((b) => { b.loft([{ p: [0, 0, 0], rx: 0.27 }, { p: [0, 0.25, 0], rx: 0.33 }, { p: [0, 0.6, 0], rx: 0.33 }, { p: [0, 0.85, 0], rx: 0.27 }], { segs: 9, color: WOOD }); for (const y of [0.2, 0.65]) b.loft([{ p: [0, y, 0], rx: 0.335 }, { p: [0, y + 0.05, 0], rx: 0.335 }], { segs: 9, color: IRON }); return [[0, 0, 0.3, 0.3, 0, 0.85]]; });
export const sacks = () => make((b) => { for (const [x, y, z] of [[-0.4, 0.2, 0], [0.4, 0.2, 0.1], [0, 0.55, 0]] as V3[]) b.blob([x, y, z], [0.42, 0.24, 0.3], C('#b8a375'), { jitter: 0.1, flatBottom: 0.6 }); return [[0, 0, 0.7, 0.35, 0, 0.7]]; });
export const cot = () => make((b) => { b.box([0, 0.38, 0], [0.75, 0.07, 1.9], CANVAS); for (const s of [-1, 1]) { b.box([s * 0.36, 0.38, 0], [0.05, 0.06, 1.95], DARK); for (const z of [-0.85, 0.85]) b.box([s * 0.34, 0.18, z], [0.05, 0.36, 0.05], DARK); } b.box([0, 0.46, -0.75], [0.5, 0.1, 0.3], C('#e3dac0')); return [[0, 0, 0.38, 0.95, 0, 0.42]]; });
export const fireRing = () => make((b) => { for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; b.blob([Math.cos(a) * 0.46, 0.07, Math.sin(a) * 0.46], [0.15, 0.12, 0.13], C('#7c7268'), { detail: 0 }); } for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + 0.3; b.limb([Math.cos(a) * 0.42, 0.05, Math.sin(a) * 0.42], [-Math.cos(a) * 0.05, 0.24, -Math.sin(a) * 0.05], 0.045, 0.035, i % 2 ? C('#3a2a1f') : DARK, 5); } });
export const ash = () => make((b) => { for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; b.blob([Math.cos(a) * 0.42, 0.05, Math.sin(a) * 0.42], [0.13, 0.1, 0.12], C('#7c7268'), { detail: 0 }); } b.blob([0, 0.01, 0], [0.36, 0.06, 0.36], C('#2d2826'), { jitter: 0.1 }); });
export const bedroll = () => make((b) => { b.box([0, 0.05, 0], [0.8, 0.08, 1.9], C('#7d4f36')); b.box([0, 0.1, -0.72], [0.55, 0.1, 0.32], C('#c4b48c')); b.box([0, 0.1, 0.35], [0.82, 0.05, 1.1], C('#3f5474')); });
export const firewood = () => make((b) => { for (let i = 0; i < 5; i++) b.limb([b.rng.sym(0.1) - 0.45, 0.06 + (i > 2 ? 0.09 : 0), -0.16 + (i % 3) * 0.15], [0.45 + b.rng.sym(0.1), 0.06 + (i > 2 ? 0.09 : 0), -0.13 + (i % 3) * 0.15], 0.05, 0.035, mix(DARK, C('#8f7a5d'), b.rng.next()), 5); });
export const lantern = () => make((b) => { b.loft([{ p: [0, 0, 0], rx: 0.09 }, { p: [0, 0.06, 0], rx: 0.08 }], { segs: 7, color: BRASS }); b.loft([{ p: [0, 0.24, 0], rx: 0.07 }, { p: [0, 0.31, 0], rx: 0.03 }], { segs: 7, color: BRASS }); for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; b.box([Math.cos(a) * 0.065, 0.15, Math.sin(a) * 0.065], [0.012, 0.2, 0.012], IRON); } }, 1, (b) => b.blob([0, 0.14, 0], [0.04, 0.07, 0.04], C('#ffd27a'), { detail: 0, jitter: 0.05 }));
export const rifle = () => make((b) => { b.loft([{ p: [0, -0.045, -0.34], rx: 0.022, ry: 0.062 }, { p: [0, -0.012, -0.08], rx: 0.02, ry: 0.034 }, { p: [0, 0, 0.1], rx: 0.024, ry: 0.032 }, { p: [0, 0.002, 0.5], rx: 0.018, ry: 0.02 }], { segs: 6, color: C('#6a3f22') }); b.limb([0, 0.026, 0], [0, 0.03, 0.82], 0.013, 0.01, IRON, 6); b.box([0, 0.03, 0.02], [0.034, 0.034, 0.2], IRON); b.limb([0.015, 0.03, -0.03], [0.07, 0.01, -0.05], 0.007, 0.01, C('#8b8d8f'), 4); b.box([0, 0.055, 0.2], [0.01, 0.02, 0.03], IRON); b.box([0, 0.048, 0.8], [0.005, 0.018, 0.015], IRON); b.box([0, -0.05, 0.02], [0.008, 0.03, 0.07], IRON); });
export const torchProp = () => make((b) => { b.limb([0, 0, -0.1], [0, 0, 0.09], 0.02, 0.02, C('#2f3234'), 7); b.limb([0, 0, 0.09], [0, 0, 0.14], 0.021, 0.034, C('#a9a69c'), 7); }, 1, (b) => b.limb([0, 0, 0.14], [0, 0, 0.145], 0.03, 0.028, C('#fff1c8'), 7));
export const fieldGlass = () => make((b) => { for (const s of [-1, 1]) { b.limb([s * 0.035, 0, 0], [s * 0.035, 0, 0.09], 0.02, 0.022, BRASS, 7); b.limb([s * 0.035, 0, 0.09], [s * 0.04, 0, 0.16], 0.024, 0.032, C('#2e2420'), 7); } b.box([0, 0, 0.05], [0.04, 0.012, 0.03], BRASS); });
export const book = () => make((b) => { b.box([0, 0.02, 0], [0.16, 0.035, 0.22], C('#5b2d25')); b.box([0.005, 0.02, 0], [0.155, 0.025, 0.212], C('#e8ddc0')); });
export const letter = () => make((b) => { b.box([0, 0.006, 0], [0.17, 0.008, 0.24], C('#e2d3a8')); b.box([0.02, 0.012, 0.01], [0.17, 0.006, 0.24], C('#ecdfb9'), { rot: [0, 0.12, 0] }); });
export const bottle = () => make((b) => { b.loft([{ p: [0, 0, 0], rx: 0.04 }, { p: [0, 0.14, 0], rx: 0.04 }, { p: [0, 0.18, 0], rx: 0.016 }, { p: [0, 0.23, 0], rx: 0.016 }], { segs: 7, color: C('#4a6b52') }); });
export const compass = () => make((b) => { b.loft([{ p: [0, 0, 0], rx: 0.045 }, { p: [0, 0.014, 0], rx: 0.045 }], { segs: 10, color: BRASS }); b.box([0, 0.017, 0], [0.008, 0.003, 0.06], C('#b03a2c'), { rot: [0, 0.7, 0] }); });
/** A clear yellowish-white pebble: easily taken for quartz. */
export const pebble = (seed = 1) => make((b) => b.blob([0, 0.03, 0], [0.035, 0.028, 0.03], (y) => mix(C('#a8b2b0'), C('#e6ecdf'), y * 0.5 + 0.5), { detail: 0, jitter: 0.12 }), seed);
export const cairn = () => make((b) => { for (let i = 0; i < 26; i++) { const a = b.rng.next() * TAU, r = Math.sqrt(b.rng.next()); b.blob([Math.cos(a) * r * 0.65, 0.12 + (1 - r) * 0.32, Math.sin(a) * r * 1.15], [0.22, 0.17, 0.2], mix(C('#8b8176'), C('#b0a593'), b.rng.next()), { detail: 0 }); } b.limb([0, 0, -1.2], [0, 1.25, -1.2], 0.045, 0.04, DARK, 5); b.limb([-0.35, 0.92, -1.2], [0.35, 0.95, -1.2], 0.035, 0.035, DARK, 5); return [[0, 0, 0.7, 1.2, 0, 0.45]]; });
export const skeleton = () => make((b) => { const k = C('#d9ceb0'); b.blob([0, 0.62, 0.02], [0.1, 0.12, 0.12], k, { jitter: 0.04 }); for (const s of [-1, 1]) b.box([s * 0.04, 0.63, 0.12], [0.035, 0.04, 0.03], C('#241c15')); b.limb([0, 0.05, -0.04], [0, 0.52, -0.02], 0.03, 0.025, k, 5); for (let i = 0; i < 5; i++) for (const s of [-1, 1]) b.limb([0, 0.46 - i * 0.06, -0.03], [s * 0.15, 0.42 - i * 0.06, 0.07], 0.012, 0.01, k, 4); for (const s of [-1, 1]) { b.limb([s * 0.16, 0.48, 0], [s * 0.26, 0.22, 0.1], 0.018, 0.015, k, 4); b.limb([s * 0.26, 0.22, 0.1], [s * 0.16, 0.06, 0.34], 0.014, 0.012, k, 4); b.limb([s * 0.08, 0.06, 0], [s * 0.2, 0.08, 0.48], 0.024, 0.02, k, 4); b.limb([s * 0.2, 0.08, 0.48], [s * 0.22, 0.06, 0.82], 0.02, 0.018, k, 4); b.loft([{ p: [s * 0.22, 0.02, 0.78], rx: 0.05 }, { p: [s * 0.22, 0.2, 0.8], rx: 0.055 }], { segs: 6, color: C('#4b3424') }); b.box([s * 0.23, 0.04, 0.88], [0.09, 0.07, 0.2], C('#4b3424')); } });
export const bones = () => make((b) => { const k = C('#ddd3b8'); b.blob([0, 0.12, 0.6], [0.16, 0.14, 0.26], k, { jitter: 0.08 }); for (let i = 0; i < 7; i++) for (const s of [-1, 1]) b.limb([0, 0.28, -i * 0.16], [s * 0.26, 0.02, -i * 0.16], 0.018, 0.012, k, 4); b.limb([0, 0.28, 0.3], [0, 0.26, -1.1], 0.035, 0.025, k, 5); });
export const aeroplane = () => make((b) => { const c = C('#ddd0a8'); for (const y of [0, 1.35]) { b.box([0, y, 0], [8.6, 0.06, 1.35], c); } for (const x of [-3.6, -1.6, 1.6, 3.6]) for (const z of [-0.5, 0.5]) b.limb([x, 0, z], [x, 1.35, z], 0.03, 0.03, WOOD, 4); for (const s of [-1, 1]) for (const y of [0.25, 1.1]) b.limb([s * 0.55, y, -0.4], [s * 0.3, 0.7, -4.6], 0.03, 0.025, WOOD, 4); b.box([0, 0.75, -4.6], [2.6, 0.05, 0.8], c); b.box([0, 1.1, -4.7], [0.05, 1, 0.7], c); b.box([0, 0.2, 0.2], [0.5, 0.4, 1.3], C('#8b6b45')); b.blob([0, 0.75, 0.1], [0.16, 0.3, 0.16], C('#4a3a2c'), { detail: 0 }); b.blob([0, 1.08, 0.12], 0.11, C('#6e4b34'), { detail: 0 }); b.box([0, 0.65, -0.75], [0.1, 2, 0.06], DARK, { rot: [0, 0, 0.5] }); for (const s of [-1, 1]) b.loft([{ p: [s * 0.65 - 0.03, -0.75, 0.2], rx: 0.28 }, { p: [s * 0.65 + 0.03, -0.75, 0.2], rx: 0.28 }], { segs: 9, color: IRON }); for (const s of [-1, 1]) b.limb([s * 0.4, 0, 0.2], [s * 0.65, -0.75, 0.2], 0.025, 0.025, WOOD, 4); });
export const saddle = () => make((b) => { b.blob([0, 0.16, 0], [0.22, 0.12, 0.3], C('#7b4a2a'), { flatBottom: 0.4, jitter: 0.06 }); b.box([0, 0.3, 0.22], [0.1, 0.14, 0.06], C('#5f3820')); for (const s of [-1, 1]) b.box([s * 0.24, 0.1, 0], [0.04, 0.2, 0.2], C('#5f3820')); });
export const sticks = () => make((b) => { for (let i = 0; i < 3; i++) b.limb([b.rng.sym(0.2), 0.02, b.rng.sym(0.2)], [b.rng.sym(0.2), 0.03, 0.3 + b.rng.sym(0.2)], 0.02, 0.012, DARK, 4); });
/** A long overhanging shelter of rock with an open front (+z). */
export const rockShelter = (a = '#8e7259', z = '#b8936b', deep = 5) => make((b) => { const f = (y: number) => mix(C(a), C(z), y * 0.5 + 0.5); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) b.blob([s * 3.1, 1.1, -i * deep / 2.6 + 0.4], [1.2, 2, 1.5], f, { jitter: 0.15 }); for (let i = -1; i <= 1; i++) b.blob([i * 2.2, 1.1, -deep], [1.7, 2.1, 1.2], f, { jitter: 0.15 }); for (let i = 0; i < 3; i++) { b.blob([-1.5, 3.2, -i * deep / 2.4 + 0.5], [2.6, 0.95, 1.9], f, { jitter: 0.12 }); b.blob([1.6, 3.35, -i * deep / 2.4 + 0.3], [2.6, 1.05, 1.9], f, { jitter: 0.12 }); } b.blob([0, 4.3, -deep / 2], [2.8, 1.1, 3], f, { jitter: 0.15 }); return [[-3.1, -deep / 2 + 0.7, 1.0, deep / 2 + 1, 0, 3], [3.1, -deep / 2 + 0.7, 1.0, deep / 2 + 1, 0, 3], [0, -deep, 3.5, 1.0, 0, 3]]; }, 6);
/** A patch of cut bark with two letters in it. Faces +z. */
export const carving = (text: 'D.A.' | 'mark' = 'D.A.') => make((b) => { b.box([0, 0, 0], [1.02, 0.72, 0.05], C('#c9ac7c'), { taper: 0.9 }); const k = C('#3b2a1c'), s = (x: number, y: number, w: number, h: number, r = 0) => b.box([x, y, 0.035], [w, h, 0.03], k, { rot: [0, 0, r] }); if (text === 'mark') { s(0, 0, 0.07, 0.52, 0.6); s(0, 0, 0.07, 0.52, -0.6); return; } s(-0.33, 0, 0.07, 0.48); s(-0.22, 0.2, 0.22, 0.07, -0.25); s(-0.22, -0.2, 0.22, 0.07, 0.25); s(-0.1, 0, 0.07, 0.3); s(0.03, -0.2, 0.07, 0.07); s(0.17, 0, 0.07, 0.5, -0.3); s(0.32, 0, 0.07, 0.5, 0.3); s(0.245, -0.05, 0.17, 0.06); s(0.44, -0.2, 0.06, 0.07); });
/** A low mound with a cross of two branches bound by creepers. `garland` adds wild flowers. */
export const grave = (garland = false) => make((b) => { b.blob([0, 0.05, 0.9], [0.62, 0.34, 1.25], C('#5b4630'), { detail: 1, jitter: 0.12, flatBottom: 0.5 }); for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; b.blob([Math.cos(a) * 0.72, 0.08, 0.9 + Math.sin(a) * 1.3], [0.17, 0.13, 0.17], C('#8d8a80'), { detail: 0, jitter: 0.2 }); } const w = C('#75583a'); b.limb([0, -0.3, -0.5], [0.04, 1.62, -0.52], 0.065, 0.045, w, 5); b.limb([-0.46, 1.14, -0.46], [0.48, 1.2, -0.46], 0.05, 0.045, w, 5); for (let i = 0; i < 4; i++) b.limb([-0.1, 1.06 + i * 0.06, -0.41], [0.12, 1.1 + i * 0.06, -0.41], 0.016, 0.016, C('#4d6b33'), 3); if (garland) for (let i = 0; i < 15; i++) { const a = (i / 15) * TAU; b.blob([0.03 + Math.cos(a) * 0.27, 1.04 + Math.sin(a) * 0.3, -0.39], 0.06, C(['#f3eee0', '#d1452f', '#8c6fc0', '#eec24c'][i % 4]), { detail: 0 }); } });
export const DIAMOND = C('#f0f4ea');
export const tint = (a: RGB, b: RGB, t: number) => mix(a, b, t);

// ---- The last chapters: the desert cave, the survey camp and the town.
/** A burial inside the desert cave: sand, stones, and a cross of two cask staves held by rusty nails. */
export const staveGrave = () => make((b) => { b.blob([0, 0.04, 0.9], [0.55, 0.26, 1.15], C('#b98a5c'), { detail: 1, jitter: 0.1, flatBottom: 0.5 }); for (let i = 0; i < 11; i++) { const a = (i / 11) * TAU; b.blob([Math.cos(a) * 0.62, 0.07, 0.9 + Math.sin(a) * 1.18], [0.14, 0.1, 0.14], C('#8e7259'), { detail: 0, jitter: 0.2 }); } b.box([0, 0.6, -0.4], [0.13, 1.35, 0.035], WOOD, { rot: [0.04, 0, 0.03] }); b.box([0.01, 0.92, -0.365], [0.74, 0.12, 0.035], mix(WOOD, DARK, 0.3), { rot: [0, 0, -0.05] }); for (const [x, y] of [[-0.03, 0.95], [0.04, 0.89]]) b.box([x, y, -0.34], [0.022, 0.022, 0.02], C('#8a4526')); });
/** The desert as heat paints it: a dome, date palms and a lake that are not there. */
export const mirage = () => make((b) => {
  const pale = C('#f3e6cf'), gold = C('#e6c98f'), leaf = C('#86a08a'); b.vary = 0.02;
  b.box([0, 5, 0], [26, 10, 8], pale); b.loft([{ p: [0, 10, 0], rx: 6.4 }, { p: [0, 13.4, 0], rx: 7 }, { p: [0, 17, 0], rx: 5.2 }, { p: [0, 20, 0], rx: 1.8 }, { p: [0, 22.5, 0], rx: 0.1 }], { segs: 11, color: gold }); for (const s of [-1, 1]) { b.limb([s * 17, 0, 0], [s * 17, 21, 0], 1.5, 1.2, pale, 8); b.loft([{ p: [s * 17, 21, 0], rx: 2 }, { p: [s * 17, 23.5, 0], rx: 1.7 }, { p: [s * 17, 26.5, 0], rx: 0.1 }], { segs: 8, color: gold }); }
  for (let i = -2; i <= 2; i++) b.box([i * 4.6, 3.2, 4.1], [2.2, 6.4, 0.2], C('#b9a78c'));
  for (const [x, h] of [[-38, 12], [-31, 15], [-26, 11], [25, 13], [31, 16], [38, 12], [44, 14]]) { b.limb([x, 0, 2], [x + 1, h, 2], 0.5, 0.35, C('#a3917a'), 5); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; b.leaf([x + 1, h, 2], [x + 1 + Math.cos(a) * 2.4, h + 1, 2 + Math.sin(a) * 2.4], [x + 1 + Math.cos(a) * 5, h - 1.6, 2 + Math.sin(a) * 5], leaf); } }
  for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU, e = ((i + 1) / 18) * TAU; b.leaf([0, -0.6, 10], [Math.cos(a) * 58, -0.6, 10 + Math.sin(a) * 13], [Math.cos(e) * 58, -0.6, 10 + Math.sin(e) * 13], C('#a9cfe0')); }
}, 5);
/** A motor car of the survey, running on belts instead of back wheels. Front is +z. */
export const motorcar = () => make((b) => {
  const body = C('#77745a'), tyre = C('#2f2b28'); const wheel = (x: number, z: number, r: number, w = 0.16) => { b.loft([{ p: [x - w / 2, r, z], rx: r }, { p: [x + w / 2, r, z], rx: r }], { segs: 11, color: tyre }); b.loft([{ p: [x - w / 2 - 0.01, r, z], rx: r * 0.62 }, { p: [x + w / 2 + 0.01, r, z], rx: r * 0.62 }], { segs: 9, color: C('#a89a72') }); };
  for (const s of [-1, 1]) { wheel(s * 0.72, 1.35, 0.42); wheel(s * 0.8, 1.35, 0.42, 0.1); wheel(s * 0.76, -0.75, 0.34, 0.24); wheel(s * 0.76, -1.75, 0.34, 0.24); b.box([s * 0.76, 0.7, -1.25], [0.3, 0.06, 1.15], tyre); b.box([s * 0.76, 0.04, -1.25], [0.3, 0.06, 1.15], tyre); for (let i = 0; i < 6; i++) for (const y of [0.01, 0.75]) b.box([s * 0.76, y, -1.75 + i * 0.2], [0.32, 0.05, 0.07], C('#463f39')); b.box([s * 0.76, 0.95, 1.35], [0.34, 0.05, 1], body, { rot: [0.05, 0, 0] }); }
  b.box([0, 0.62, -0.2], [1.1, 0.14, 4], DARK); b.box([0, 1.0, 1.35], [0.82, 0.62, 1.15], body, { taper: 0.9 }); b.box([0, 1.0, 1.95], [0.7, 0.6, 0.08], BRASS); for (const s of [-1, 1]) b.blob([s * 0.44, 1.12, 1.98], 0.12, C('#e7d9a4'), { detail: 0 });
  b.box([0, 1.0, -0.9], [1.35, 0.62, 3], body); b.box([0, 1.34, 0.2], [1.1, 0.16, 0.5], C('#5b3a28')); b.box([0, 1.64, -0.05], [1.1, 0.5, 0.12], C('#5b3a28')); b.box([0, 1.7, 0.74], [1.16, 0.62, 0.04], C('#b9c6c2')); b.limb([0.3, 1.2, 0.72], [0.3, 1.55, 0.42], 0.02, 0.02, IRON, 4); b.loft([{ p: [0.3, 1.55, 0.42], rx: 0.19 }, { p: [0.3, 1.58, 0.4], rx: 0.19 }], { segs: 9, color: DARK });
  for (const s of [-1, 1]) for (const z of [0.1, -1, -2.2]) b.limb([s * 0.64, 1.3, z], [s * 0.64, 2.25, z], 0.025, 0.025, WOOD, 4); b.box([0, 2.28, -1.05], [1.5, 0.06, 2.6], CANVAS); b.box([0, 1.5, -1.5], [1, 0.42, 1], CANVAS); b.box([0.1, 1.5, -0.75], [0.7, 0.36, 0.4], WOOD); return [[0, -0.2, 0.95, 2.2, 0, 1.6]];
}, 4);
/** A town building of two floors with an iron veranda over the pavement. Front is +z. `sign` paints its board. */
export const townhouse = (seed = 1, wallC = '#d9c6a0', sign = '#7c2f28', w = 8) => make((b) => {
  const cols: LocalBox[] = [], c = C(wallC), x = w / 2, d = 7, trim = C('#f0e6cc'), glass = C('#4c626c');
  b.box([0, 3.3, -d / 2], [w, 6.6, d], c); cols.push([0, -d / 2, x, d / 2, 0, 6.6]); b.box([0, 6.75, -d / 2], [w + 0.4, 0.3, d + 0.4], trim); b.box([0, 7.2, -0.1], [w * 0.55, 0.8, 0.3], trim, { taper: 0.8 }); b.box([0, 0.08, 1.35], [w + 0.6, 0.16, 2.9], C('#a89a82')); cols.push([0, 1.35, x + 0.3, 1.45, 0, 0.16]);
  b.box([0, 1.15, 0.03], [1.25, 2.3, 0.08], DARK); b.box([0, 1.45, 0.08], [0.8, 1.3, 0.03], glass); for (const s of [-1, 1]) { b.box([s * x * 0.56, 1.35, 0.03], [x * 0.55, 1.5, 0.08], trim); b.box([s * x * 0.56, 1.35, 0.08], [x * 0.49, 1.3, 0.04], glass); }
  for (let i = 0; i < 3; i++) { const a = (i - 1) * w * 0.31; b.box([a, 4.75, 0.04], [1.2, 1.7, 0.08], trim); b.box([a, 4.75, 0.09], [0.96, 1.45, 0.03], glass); b.box([a, 4.75, 0.11], [0.05, 1.45, 0.03], trim); for (const s of [-1, 1]) b.box([a + s * 0.82, 4.75, 0.06], [0.4, 1.6, 0.05], C(sign)); }
  const n = Math.round(w / 0.5); for (let i = 0; i < n; i++) { const p = -x + (i + 0.5) * (w / n), k = shade(C('#8f5a44'), i % 2 ? 1 : 0.86); b.leaf([p - w / n / 2, 3.45, 0], [p - w / n / 2, 2.95, 2.75], [p + w / n / 2, 2.95, 2.75], k); b.leaf([p - w / n / 2, 3.45, 0], [p + w / n / 2, 2.95, 2.75], [p + w / n / 2, 3.45, 0], k); }
  for (const s of [-1, -0.34, 0.34, 1]) { b.limb([s * (x - 0.15), 0.1, 2.6], [s * (x - 0.15), 2.95, 2.6], 0.06, 0.05, trim, 6); cols.push([s * (x - 0.15), 2.6, 0.07, 0.07, 0, 2.9]); } b.box([0, 2.78, 2.68], [w * 0.62, 0.46, 0.07], C(sign)); for (let i = 0; i < 9; i++) b.box([(i - 4) * w * 0.06, 2.78, 2.73], [w * 0.035 * b.rng.range(0.5, 1), 0.22, 0.02], trim); return cols;
}, seed, (b) => { for (const s of [-1, 1]) b.box([s * (w / 2) * 0.56, 1.35, 0.11], [(w / 2) * 0.44, 1.15, 0.01], C('#f4cf8a')); });
export const lampPost = () => make((b) => { b.limb([0, 0, 0], [0, 4.6, 0], 0.09, 0.05, IRON, 7); b.box([0, 0.25, 0], [0.3, 0.5, 0.3], IRON, { taper: 0.6 }); b.limb([0, 4.45, 0], [0, 4.6, 0.7], 0.03, 0.03, IRON, 4); b.loft([{ p: [0, 4.6, 0.7], rx: 0.28 }, { p: [0, 4.74, 0.7], rx: 0.08 }], { segs: 8, color: IRON }); return [[0, 0, 0.12, 0.12, 0, 4]]; }, 1, (b) => b.blob([0, 4.5, 0.7], 0.12, C('#ffe6a8'), { detail: 0 }));
/** An open-ended electric tram. Runs along z. */
export const tram = () => make((b) => { const red = C('#8e3328'), cream = C('#eadfbf'); b.box([0, 0.5, 0], [1.9, 0.24, 7.2], DARK); b.box([0, 1.1, 0], [2, 0.95, 5], red); b.box([0, 2, 0], [1.9, 0.86, 5], C('#59707a')); for (let i = 0; i <= 5; i++) for (const s of [-1, 1]) b.box([s * 0.97, 2, -2.5 + i], [0.07, 0.9, 0.12], cream); b.box([0, 2.58, 0], [2.1, 0.3, 7.2], cream); b.box([0, 2.84, 0], [1.2, 0.24, 4.6], red); for (const s of [-1, 1]) { b.box([0, 1.05, s * 3.5], [1.8, 0.85, 0.1], red); for (const x of [-0.85, 0.85]) b.limb([x, 0.6, s * 3.45], [x, 2.5, s * 3.45], 0.04, 0.04, BRASS, 4); b.blob([0, 1.15, s * 3.6], 0.13, C('#f2e3ab'), { detail: 0 }); for (const x of [-0.75, 0.75]) b.loft([{ p: [x - 0.05, 0.36, s * 1.3], rx: 0.36 }, { p: [x + 0.05, 0.36, s * 1.3], rx: 0.36 }], { segs: 9, color: IRON }); } b.limb([0, 2.9, 0.4], [0, 5.5, -1.9], 0.04, 0.03, IRON, 4); return [[0, 0, 1.05, 3.6, 0, 2.9]]; }, 3);
export const rickshaw = () => make((b) => { for (const s of [-1, 1]) { b.loft([{ p: [s * 0.46 - 0.03, 0.52, 0], rx: 0.52 }, { p: [s * 0.46 + 0.03, 0.52, 0], rx: 0.52 }], { segs: 12, color: C('#5c2f25') }); b.loft([{ p: [s * 0.46 - 0.035, 0.52, 0], rx: 0.43 }, { p: [s * 0.46 + 0.035, 0.52, 0], rx: 0.43 }], { segs: 10, color: C('#cdb98e') }); b.limb([s * 0.34, 0.62, 0.2], [s * 0.3, 0.12, 1.9], 0.025, 0.02, DARK, 4); } b.box([0, 0.78, -0.02], [0.74, 0.14, 0.55], C('#7d2b2b')); b.box([0, 1.12, -0.3], [0.76, 0.66, 0.1], C('#7d2b2b')); b.leaf([-0.4, 1.95, -0.2], [0.4, 1.95, -0.2], [0.4, 1.4, -0.42], C('#2e2a28')); b.leaf([-0.4, 1.95, -0.2], [0.4, 1.4, -0.42], [-0.4, 1.4, -0.42], C('#2e2a28')); b.leaf([-0.42, 1.95, -0.22], [-0.42, 1.8, 0.5], [0.42, 1.8, 0.5], C('#38322f')); b.leaf([-0.42, 1.95, -0.22], [0.42, 1.8, 0.5], [0.42, 1.95, -0.22], C('#38322f')); return [[0, 0, 0.5, 0.5, 0, 1.2]]; });
/** A café table with two chairs. */
export const table = () => make((b) => { b.box([0, 0.74, 0], [0.9, 0.06, 0.9], C('#e9dfc6')); b.limb([0, 0, 0], [0, 0.74, 0], 0.06, 0.05, DARK, 6); for (const s of [-1, 1]) { b.box([s * 0.8, 0.45, 0], [0.42, 0.05, 0.42], WOOD); b.box([s * 1, 0.8, 0], [0.04, 0.7, 0.42], WOOD); for (const z of [-0.17, 0.17]) b.box([s * 0.8, 0.22, z], [0.36, 0.44, 0.04], DARK); } b.blob([0.2, 0.81, 0.1], [0.1, 0.04, 0.1], C('#f4efe2'), { detail: 0 }); b.blob([-0.18, 0.82, -0.12], [0.16, 0.05, 0.12], C('#c98e45'), { detail: 0 }); return [[0, 0, 0.45, 0.45, 0, 0.78]]; });
