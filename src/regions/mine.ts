import * as THREE from 'three';
import { dist2, lerp, pathDist, segDist, smooth } from '../core/math';
import { fbm, Rng } from '../core/rng';
import { C, MeshBuilder, mix, type RGB } from '../gen/MeshBuilder';
import { solid, solidDouble } from '../gen/materials';
import * as L from '../gen/plants';
import * as P from '../gen/props';
import type { Beat, Story } from '../story/Story';
import { leaveBehind, takeBack } from '../story/scenes';
import type { ItemId } from '../systems/items';
import type { World } from '../world/World';
import { Grass } from '../world/Scatter';
import type { LandShape } from '../world/types';
import { farRange, look } from './kit';
import { blend, channel, rim } from './shape';
import type { Kit, RegionDef } from './types';

/**
 * The lost mine: a forecourt in the open, a hall, a cave with three walls, and behind them two mazes.
 * All passages are polylines with a width, a height and a floor level; floor and roof are both made from them.
 */
type At = readonly [number, number];
type Bend = readonly [x: number, z: number, half: number, high: number, floor: number];
const MOUTH = 74, WET = 3, MAZE = 6;
const J1: Bend = [-30, -40, 5, 5.5, 3.15], J2: Bend = [2, -24, 4.4, 5, 3.15], S2: Bend = [-44, -46, 2.2, 3.6, 3.15];
const HALL: Bend[] = [[0, 80, 6.4, 7.5, 0.1], [0, 64, 8, 9, 0.1], [0, 50, 11, 12, 0.1], [-1, 42, 10, 11, 0.1]];
const CRYSTAL: Bend[] = [[-7, 42, 2, 3, 0.1], [-19, 35, 1.7, 2.7, 0.4], [-27, 38, 4, 4.2, 0.4]];
const RIGHT: Bend[] = [[7, 41, 1.7, 2.8, 0.1], [17, 32, 2, 3, 1.2], [25, 24, 3, 3.8, 2.6], [31, 14, 4, 4.6, 3.4]];
const LANE: Bend[] = [[41, 17, 2.4, 4, 3.4], [47, 18, 1.5, 4, 3.6], [56, 14, 1.5, 6, 4], [60, 4, 1.5, 7, 4.3], [54, -6, 1.5, 7, 4.6], [62, -16, 1.5, 6, 5], [72, -14, 1.5, 6, 5.2], [78, -2, 1.5, 7, 5.4], [73, 12, 1.5, 6, 5.7], [80, 28, 1.6, 5, 6]];
const STEM: Bend[] = [[-66, -59, 2.2, 2.6, 3.2], [-58, -50, 2, 3.4, 3.15], S2, J1];
const LOOP_A: Bend[] = [S2, [-52, -34, 1.8, 3, 3.15], [-50, -22, 2, 3.4, 3.15], [-36, -24, 1.8, 2.8, 3.15], J1];
const SUMP_B: Bend[] = [J1, [-18, -50, 1.8, 3, 3.15], [-4, -54, 1.8, 2.4, 3.15], [10, -50, 2.6, 2.6, 3.15]];
const COIL_C: Bend[] = [J1, [-20, -32, 2, 3.2, 3.15], [-8, -30, 2, 3, 3.15], J2];
const LOOP_D: Bend[] = [J2, [10, -36, 1.8, 2.8, 3.15], [22, -37, 2, 3.2, 3.15], [27, -27, 1.8, 2.6, 3.15], [16, -19, 1.7, 2.4, 3.15], J2];
const BLIND_E: Bend[] = [J2, [-6, -13, 1.7, 2.6, 3.15], [-19, -9, 1.6, 2, 3.2], [-30, -4, 3, 3, 3.4]];
const LOW_F: Bend[] = [J2, [7, -12, 1.8, 2.5, 3.15], [13, -4, 1.8, 1.75, 3.15], [22, -1, 2, 1.7, 3.3]];
const A: At = [60, -100], N: Record<string, At> = { b: [40, -92], c: [20, -105], d: [0, -96], e: [-22, -108], f: [-44, -98], g: [-62, -86], h: [-40, -78], i: [-16, -80], j: [8, -76], k: [30, -74], l: [56, -78], m: [74, -90] };
const bend = (p: At, half = 1.8, high = 3.4): Bend => [p[0], p[1], half, high, MAZE];
const MAZES: Bend[][] = [
  [bend(A, 2.4), bend(N.b), bend(N.c, 2.6, 4.4), bend(N.d, 2), bend(N.e, 2.4, 4), bend(N.f), bend(N.g, 2.4), bend(N.h, 1.7, 2.6), bend(N.i, 2.6, 5), bend(N.j), bend(N.k, 2.2), bend(N.l, 1.7, 2.6), bend(N.m), bend(A, 2.4)],
  [bend(N.b), bend(N.k)], [bend(N.d), bend(N.i)], [bend(N.f), bend(N.h)], [bend(N.e), bend([-32, -115], 1.8, 2.4)], [bend(N.g, 2.4), bend([-78, -90], 2, 2.6)], [bend(N.g, 2.4), bend([-66, -74], 2, 2.6)], [bend(N.c, 2.6, 4), bend([22, -115], 1.7, 2.2)],
];
const WAYS = [HALL, CRYSTAL, RIGHT, LANE, STEM, LOOP_A, SUMP_B, COIL_C, LOOP_D, BLIND_E, LOW_F, ...MAZES];
const THREE_WALLS: readonly At[] = [[22, 16], [46, 20], [36, -4]], TRI: At = [34.5, 10];
const CRAWL1: At = [-66, -72.6], CRAWL1B: At = [-66, -59], CRAWL2: At = [21.5, -1], CRAWL2B: At = [34.4, 4.6], COIL: At = [-9, -30], SIGN: At = [-30, -4];
const flow = (w: Bend[]): [number, number][] => w.map((p) => [p[0], p[1]]);
const BROOK: [number, number][] = [[-9, 45], [-5, 56], [-3, 70], [-4, 84], [-9, 98], [-16, 119]];
/** Where water runs, listed in the direction it flows. A turns back on the main stream, so walking into it means walking upstream. */
const STREAMS: [number, number][][] = [flow(STEM), flow(LOOP_A), flow(SUMP_B), flow(COIL_C), flow(LOOP_D).slice(0, 4), flow(BLIND_E).slice(0, 3), flow(LOW_F).slice(0, 3), BROOK];
const inBrook = (x: number, z: number) => STREAMS.reduce((m, s) => Math.min(m, pathDist(x, z, s)[0]), 99);

/** Open height and floor level at a point. A negative height is solid rock. */
const memo = new Map<number, [number, number]>();
function space(x: number, z: number): [gap: number, level: number] {
  const key = Math.round((x + 200) * 5) * 4096 + Math.round((z + 200) * 5), got = memo.get(key); if (got) return got;
  let g = -2.4, sw = 1e-4, sy = 1e-4 * 8; const n = 1 + fbm(x * 0.21, z * 0.21, 2, 91) * 0.34;
  const take = (t: number, high: number, level: number) => { if (t > 1.7) return; const q = high * (1 - t ** 4); if (q > g) g = q; const k = Math.max(0, 1.7 - t) ** 4; sw += k; sy += k * level; };
  for (const w of WAYS) for (let i = 0; i < w.length - 1; i++) {
    const a = w[i], b = w[i + 1]; if (x < Math.min(a[0], b[0]) - 22 || x > Math.max(a[0], b[0]) + 22 || z < Math.min(a[1], b[1]) - 22 || z > Math.max(a[1], b[1]) + 22) continue;
    const [d, t] = segDist(x, z, a[0], a[1], b[0], b[1]); take(d / (lerp(a[2], b[2], t) * Math.max(0.86, n)), lerp(a[3], b[3], t), lerp(a[4], b[4], t));
  }
  let inner = 99; for (let i = 0; i < 3; i++) { const p = THREE_WALLS[i], q = THREE_WALLS[(i + 1) % 3], l = dist2(...p, ...q); inner = Math.min(inner, ((x - p[0]) * -(q[1] - p[1]) + (z - p[1]) * (q[0] - p[0])) / l * -1); } take(1 - inner / 6.6, 6.5, 3.4);
  const r: [number, number] = [Math.max(-2.4, g), sy / sw]; memo.set(key, r); return r;
}
const rough = (x: number, z: number) => fbm(x * 0.5, z * 0.5, 2, 12) * 0.12;
const inside = (z: number) => z <= MOUTH + 0.01;
const floorY = (x: number, z: number) => { const [g, y] = space(x, z); if (g < 0 && z > MOUTH - 4) return 0; return y + rough(x, z) + Math.max(0, 1.2 - g) * 0.22; };
const land: LandShape = {
  size: [180, 240], cell: 0.8, solid: (x, z) => inside(z) && space(x, z)[0] < 0,
  height(x, z) {
    let h: number; const d = inBrook(x, z);
    if (inside(z)) h = floorY(x, z); else { h = 0.12 + Math.max(0, fbm(x * 0.05, z * 0.05, 3, 5)) * 1.6 * smooth(6, 22, d) + rim(x, z, 180, 240, 0.62, 15) * smooth(MOUTH, MOUTH + 22, z + Math.abs(x) * 0.5) * lerp(0.12, 1, smooth(12, 38, Math.abs(x))) * smooth(0, 14, Math.abs(z - 98) + Math.max(0, 40 - x) * 0.4); }
    if (z > 40) return channel(h, x, z, BROOK, 0.9, 0.8, -0.42); return d < 1.15 && h < 4 ? lerp(WET - 0.24, h, smooth(0.55, 1.15, d)) : h;
  },
  color(x, z, h, s) {
    const v = fbm(x * 0.23, z * 0.23, 3, 8) * 0.5 + 0.5;
    if (!inside(z)) return s > 0.75 ? blend('#6f6a5c', '#938b78', v) : dist2(x, z, 0, 78) < 13 + v * 6 ? blend('#6d5f49', '#8a7a5e', v) : blend('#4d6a35', '#86974f', v);
    const c = blend('#3b3631', '#6e655a', v), d = inBrook(x, z); return d < 2 ? mix(C('#57544a'), c, smooth(0.8, 2, d)) : s > 0.9 && v > 0.62 ? C('#a39c8c') : c;
  },
  surface: (x, z, h) => (inBrook(x, z) < 1 && h < WET + 0.1 ? 'water' : inside(z) ? (z < 24 && z > -5 && x > 20 && x < 48 ? 'mud' : 'rock') : dist2(x, z, 0, 78) < 13 ? 'rock' : 'grass'),
};
const roof: LandShape = {
  size: land.size, cell: land.cell, solid: land.solid,
  height(x, z) { const [g] = space(x, z); if (z > MOUTH + 1 || (!inside(z) && g > 0)) return 1000; return floorY(x, z) + g + (g > 0 ? fbm(x * 0.45, z * 0.45, 2, 33) * 0.35 : 0); },
  color(x, z) { const v = fbm(x * 0.2, z * 0.2, 3, 21) * 0.5 + 0.5, white = smooth(0.5, 0.75, fbm(x * 0.13, z * 0.13, 3, 64) * 0.5 + 0.5 + (z > 38 && z < 60 ? 0.16 : 0)); return mix(blend('#37322e', '#6b6157', v), C('#d6d0c1'), white * 0.85); },
  surface: () => 'rock',
};

/** The hill above the mouth, seen from outside. */
function hill(): THREE.BufferGeometry {
  const b = new MeshBuilder(5), xs: number[] = []; for (let i = 0; i <= 225; i++) { const x = -90 + i * 0.8; if (Math.abs(x) < 13 || i % 4 === 0) xs.push(x); }
  const zr = -120 + Math.floor((MOUTH + 120) / 0.8) * 0.8, low = (x: number) => { const [g] = space(x, zr); return g > 0 ? roof.height(x, zr) : -0.8; }, top = (x: number) => 19 + fbm(x * 0.045, 3, 3, 15) * 11;
  const at = (x: number, j: number): [number, number, number] => { const y0 = low(x); if (j === 0) return [x, y0, zr - 0.06]; const t = (j - 1) / 8, rise = top(x) * t ** 0.75 + Math.max(0, j - 9) * 2.2, n = fbm(x * 0.16, j * 0.7, 2, 44); return [x, Math.max(y0 + 0.9 + j * 0.5, rise + n * 1.4), zr + 0.5 - (j - 1) * (j > 9 ? 4 : 1.5) + n * (j > 1 ? 1.6 : 0.5)]; };
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < 18; j++) { const p = at(xs[i], j), q = at(xs[i + 1], j), r = at(xs[i + 1], j + 1), s = at(xs[i], j + 1), v = fbm(xs[i] * 0.2, j * 0.4, 2, 9) * 0.5 + 0.5, c: RGB = j > 8 ? blend('#486232', '#7f9350', v) : j > 5 && v > 0.55 ? C('#6f7d4c') : blend('#6b6558', '#a0967f', v); b.quad(p, q, r, s, c); }
  return b.build();
}
/** White stone hanging from the roof, like the pendants of a chandelier, and the stumps under it. */
function pendants(w: World) {
  const b = new MeshBuilder(77), r = new Rng(404), white = C('#e4dfd2'), cream = C('#b9ae99'); let n = 0;
  const hang = (x: number, z: number, long: number, fat: number) => { const top = roof.height(x, z), fl = floorY(x, z), len = Math.min(long, top - fl - 2.15); if (space(x, z)[0] < 2.5 || len < 0.3) return false; b.loft([{ p: [x, top + 0.5, z], rx: fat * 1.5 }, { p: [x, top - len * 0.25, z], rx: fat }, { p: [x + r.sym(0.05), top - len * 0.65, z], rx: fat * 0.5 }, { p: [x, top - len, z], rx: 0.012 }], { segs: 5, color: r.next() < 0.7 ? white : cream }); return true; };
  for (let t = 0; t < 900 && n < 170; t++) { const x = r.range(-12, 12), z = r.range(38, 68); if (hang(x, z, r.range(1, 6.5) * (1 - Math.abs(z - 49) / 40), r.range(0.07, 0.26))) n++; }
  for (const way of WAYS.slice(1)) for (let i = 0; i < way.length - 1; i++) for (let k = 0; k < 5; k++) { const t = r.next(), a = way[i], q = way[i + 1]; hang(lerp(a[0], q[0], t) + r.sym(1.5), lerp(a[1], q[1], t) + r.sym(1.5), r.range(0.3, 1.5), r.range(0.04, 0.12)); }
  for (const [x, z, h, f] of [[-8, 50, 1.5, 0.4], [8.4, 53, 2.1, 0.5], [6.6, 47.5, 0.9, 0.35], [-6.4, 60, 1.1, 0.35], [-29, 39.6, 0.9, 0.25], [-25, 40, 1.3, 0.3], [7, 57.5, 0.7, 0.3], [-27.5, 35.8, 1.6, 0.3]] as const) { const y = floorY(x, z); b.loft([{ p: [x, y - 0.2, z], rx: f * 1.5 }, { p: [x, y + h * 0.5, z], rx: f * 0.8 }, { p: [x, y + h, z], rx: 0.05 }], { segs: 6, color: cream }); w.colliders.add({ kind: 'cyl', x, z, r: f * 1.2, y0: y - 1, y1: y + h }); }
  const m = new THREE.Mesh(b.build(), solid); m.receiveShadow = true; w.group.add(m); w.disposers.push(() => m.geometry.dispose());
}
/** Thousands of pale greenish stones line the water. Nobody in this chapter knows what they are. */
function pebbles(w: World) {
  const g = P.pebble(3).geo, mat = new THREE.MeshPhongMaterial({ color: '#d3d8a6', vertexColors: true, flatShading: true, shininess: 140, specular: '#e8f2d0' }), m = new THREE.InstancedMesh(g, mat, 1500), r = new Rng(61), o = new THREE.Object3D(); let n = 0;
  const run = STREAMS.slice(0, 7); for (let t = 0; t < 9000 && n < 1500; t++) { const s = r.pick(run), i = Math.floor(r.next() * (s.length - 1)), k = r.next(), side = (r.chance(0.5) ? 1 : -1) * r.range(0.1, 1.5), [ax, az] = s[i], [bx, bz] = s[i + 1], l = dist2(ax, az, bx, bz) || 1, x = lerp(ax, bx, k) - ((bz - az) / l) * side, z = lerp(az, bz, k) + ((bx - ax) / l) * side; if (space(x, z)[0] < 0.4) continue; o.position.set(x, w.y(x, z) - 0.005, z); o.rotation.set(r.sym(0.5), r.next() * 6.28, r.sym(0.5)); o.scale.setScalar(r.range(0.7, 2.1)); o.updateMatrix(); m.setMatrixAt(n++, o.matrix); }
  m.count = n; m.frustumCulled = false; w.group.add(m); w.disposers.push(() => { g.dispose(); mat.dispose(); m.dispose(); });
}
/** Flecks of light carried by the water, so the direction of the current can be seen as well as felt. */
function flecks(k: Kit) {
  const geo = new THREE.PlaneGeometry(0.16, 0.035).rotateX(-Math.PI / 2), mat = new THREE.MeshBasicMaterial({ color: '#4d6c74', transparent: true, opacity: 0.75, depthWrite: false }), m = new THREE.InstancedMesh(geo, mat, 320), r = new Rng(17), o = new THREE.Object3D();
  const run = STREAMS.map((s) => { const at = [0]; for (let i = 1; i < s.length; i++) at.push(at[i - 1] + dist2(...s[i - 1], ...s[i])); return { s, at, len: at[at.length - 1] }; }), bits = Array.from({ length: 320 }, (_, i) => ({ q: run[i % run.length], d: r.next(), off: r.sym(0.42), v: r.range(0.5, 0.95) }));
  m.frustumCulled = false; m.renderOrder = 2; k.w.group.add(m);
  k.w.updaters.push((dt) => { bits.forEach((b, i) => { b.d += (b.v * dt) / b.q.len; if (b.d >= 1) b.d -= 1; const d = b.d * b.q.len; let j = 0; while (j < b.q.at.length - 2 && b.q.at[j + 1] < d) j++; const [ax, az] = b.q.s[j], [bx, bz] = b.q.s[j + 1], l = b.q.at[j + 1] - b.q.at[j], t = (d - b.q.at[j]) / l; o.position.set(lerp(ax, bx, t) - ((bz - az) / l) * b.off, (b.q.s === BROOK ? -0.1 : WET) + 0.075, lerp(az, bz, t) + ((bx - ax) / l) * b.off); o.rotation.y = Math.atan2(-(bz - az), bx - ax); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.instanceMatrix.needsUpdate = true; });
  k.w.disposers.push(() => { geo.dispose(); mat.dispose(); m.dispose(); });
}
/** Signs laid with pebbles. Remembered, so that a loaded game still shows them. */
function sign(w: World, kind: 'two' | 's' | 'cross', x: number, z: number) {
  const b = new MeshBuilder(9), c = C('#dfe4bd'), dot = (px: number, pz: number) => b.blob([x + px, w.y(x + px, z + pz) + 0.05, z + pz], [0.07, 0.055, 0.065], c, { detail: 0, jitter: 0.12 });
  if (kind === 'two') { dot(-0.1, 0); dot(0.1, 0.04); } else if (kind === 'cross') for (let i = -3; i <= 3; i++) { dot(i * 0.16, i * 0.16); if (i) dot(i * 0.16, -i * 0.16); } else for (let i = 0; i < 11; i++) { const t = (i / 10) * Math.PI * 3 - Math.PI / 2, q = i / 10; dot(Math.cos(q * Math.PI * 3) * 0.28 * (q < 0.5 ? 1 : -1) * (q < 0.5 ? 1 : 1), (q - 0.5) * 1.15 + Math.sin(t) * 0.03); }
  const m = new THREE.Mesh(b.build(), solid); m.receiveShadow = true; w.group.add(m); w.disposers.push(() => m.geometry.dispose());
}
/** The branches that can be marked with two pebbles: first where each begins, then what is said on trying it. */
const FORKS: [string, number, number][] = [['a', -33, -34], ['b', -25.5, -44.5], ['c', -24.5, -36], ['d', 6, -29.5], ['e', -1.6, -19], ['f', 5, -18.6]];

const beats: Beat[] = [];
export const mine: RegionDef = {
  id: 'mine', name: 'The Cave', chapter: 'Part Four', intro: 'On the fifth day he stopped to rest at the foot of a hill.', land, roof, dark: true, lights: 3, base: 0, marker: false, map: false, noMap: 'No map shows the inside of a hill.',
  climate: { min: 15, max: 24, fog: 0.0045, latitude: -18, sky: { zenith: '#4f8ac4', horizon: '#d3dcc6', dusk: '#e78d58', night: '#141d33', ground: '#6f7050' }, weather: [['clear', 1]] },
  waters: [{ x: -24, z: -31.5, w: 108, d: 69, level: WET, name: 'the stream', safe: true, color: '#35626b' }, { x: -8, z: 81, w: 30, d: 78, level: -0.1, name: 'the brook', safe: true, color: '#4d7f80' }],
  start: { x: 24, z: 106, heading: -2.5, hour: 14.2 }, mood: (h) => (h > 18 || h < 6 ? 'calm' : 'wonder'), sound: { insects: 0.8, birds: 0.8, heat: 0.2 }, next: 'kalahari', beats,
  build(k) {
    const { w, g } = k, sc = w.scatter; const face = new THREE.Mesh(hill(), solidDouble); face.castShadow = face.receiveShadow = true; w.group.add(face); w.disposers.push(() => face.geometry.dispose());
    farRange(k, { z: 900, width: 2600, height: 70, seed: 9, low: '#6b8468', high: '#8f9f8c' }); pendants(w); pebbles(w); flecks(k);
    const out = (x: number, z: number) => z > MOUTH + 5 && inBrook(x, z) > 2.4 && dist2(x, z, 0, 82) > 12 && dist2(x, z, 24, 106) > 5 && Math.abs(x) > 15 && !(x > 20 && Math.abs(z - 100) < 5);
    sc.add([L.broadleaf(4), L.broadleaf(9), L.giant(6)], { every: 8, where: (x, z) => (out(x, z) ? 0.62 : 0), scale: [0.7, 1.2], near: 40, far: 160, seed: 3 }); sc.add([L.bush(5, '#3f5a2b', '#7a9148'), L.fern(6), L.fern(8, '#5f9440')], { every: 3.4, where: (x, z) => (out(x, z) ? 0.5 : 0), near: 34, far: 110, seed: 8 });
    sc.add([L.rock(3, '#6b6558', '#9a917d'), L.rock(8, '#5e584d', '#8f8673')], { every: 5, where: (x, z) => (z > MOUTH + 2 && inBrook(x, z) > 1.6 && Math.abs(x) > 4 ? 0.22 : 0), scale: [0.4, 1.1], near: 40, far: 130, seed: 12 });
    sc.add([L.rock(21, '#3f3a34', '#6f665a'), L.rock(22, '#443e37', '#7a7062')], { every: 1.9, where: (x, z) => { if (z > MOUTH - 2) return 0; const [q] = space(x, z); return q > 0.15 && q < 2.1 && inBrook(x, z) > 1.3 ? 0.42 : 0; }, scale: [0.16, 0.42], near: 30, far: 46, solid: false, seed: 5 });
    sc.grass = new Grass(w.terrain, (x, z, _h, s) => (z < MOUTH + 4 || s > 0.8 || inBrook(x, z) < 1.4 || dist2(x, z, 0, 78) < 10 ? null : { density: 0.6, height: 0.55, color: [0.2, 0.3, 0.09] })); w.group.add(sc.grass.mesh);
    for (const [x, d, r] of [[-34, 7, 1], [-19, 10, 2], [-6, 12, 3], [9, 9, 4], [21, 12, 5], [38, 8, 6], [52, 11, 7], [-52, 10, 8]]) w.place({ geo: L.broadleaf(r + 40).near, cols: [] }, x, MOUTH - d - 3, r, { y: 15 + fbm(x * 0.045, 3, 3, 15) * 9, scale: 1.1 });
    w.places.push({ id: 'mouth', name: 'The mouth of the cave', x: 0, z: 84, r: 12 }, { id: 'hall', name: 'The hall of hanging stone', x: 0, z: 50, r: 9 }, { id: 'crystal', name: 'The white closet', x: -27, z: 38, r: 4, secret: true }, { id: 'three', name: 'The cave with three walls', x: TRI[0], z: TRI[1], r: 6 }, { id: 'stream', name: 'The stream under the hill', x: -66, z: -59, r: 5 }, { id: 'sign', name: 'The other man’s lantern', x: SIGN[0], z: SIGN[1], r: 3.4, secret: true, note: 'At the end of one branch there was a lantern, rusted through, and two letters scratched in the wall. Somebody has been here before me. I did not find him, only his lantern.' });
    look(k, 'white', -27, 39.4, 'Look at the wall', 'Every finger of stone is wet, and at the tip of each hangs one drop that has been getting ready to fall since before there were people.', { write: true });
    w.place(P.lantern(), SIGN[0] - 0.6, SIGN[1] + 0.8, 0.4, { solid: false }); look(k, 'ag', SIGN[0] - 0.9, SIGN[1] + 1, 'Look at the lantern', 'The lantern is eaten through with rust. Beside it two letters are scratched in the rock, small and neat, as in a schoolbook: A. G.', { write: true, radius: 2.6 });
    look(k, 'crack', CRAWL2B[0] - 0.8, CRAWL2B[1] - 0.2, 'Look into the crack', 'A crack at the foot of the wall, too low to see into. Cold air comes out of it. Very far in, something is talking to itself.', { radius: 1.8 });
    for (const [id, x, z] of FORKS) if (g.flags['two.' + id]) sign(w, 'two', x, z); if (g.flags.cross) sign(w, 'cross', J1[0] + 1.6, J1[1] + 2.4); if (g.flags.ess) sign(w, 's', J2[0] - 2, J2[1] + 1.6);
    const daylight = (x: number, z: number) => (z > MOUTH ? 0 : z < 34 || (x > 12 && z < 46) || x < -14 ? 1 : smooth(MOUTH + 1, 46, z));
    const bounce = w.light([0, 0, 0], '#ffdca8', 0, 17, 0.1); let dark = daylight(g.player.pos.x, g.player.pos.z); w.updaters.push((dt) => { const p = g.player.pos, want = daylight(p.x, p.z); dark += (want - dark) * Math.min(1, dt * 4); g.sky.dark = dark; const f = g.player.forward; bounce.pos.set(p.x + f.x * 1.1, p.y + 1.5, p.z + f.z * 1.1); bounce.power = g.torch ? lerp(1.6, 11, smooth(0.03, 0.5, g.bag.charge)) * dark : 0; bounce.color = g.bag.charge < 0.16 ? '#ff7a45' : '#ffdca8'; if (g.flags.ember && g.bag.charge < 0.05) g.bag.charge = 0.05; mine.sound.birds = mine.sound.insects = 0.8 * (1 - dark); });
  },
};

// ---- helpers for the story
/** Wandering in the maze: done after reaching some crossings not yet visited on this walk. Nothing tells the player which. */
async function wander(s: Story, n: number) {
  const all = [A, ...Object.values(N)], seen = new Set(all.filter((p) => s.near(p[0], p[1], 5))); n += seen.size;
  await s.until(() => { let best: At | null = null, bd = 1e9; for (const p of all) { if (seen.has(p)) continue; const d = dist2(p[0], p[1], s.p.pos.x, s.p.pos.z); if (d < 4) seen.add(p); else if (d < bd) { bd = d; best = p; } } s.goal = best ? { x: best[0], z: best[1], r: 4 } : null; return s.auto || seen.size >= n || !best; }); s.goal = null;
}
const PACK: ItemId[] = ['biscuit', 'tin', 'biltong', 'fish', 'rawfish', 'rawmeat', 'meat', 'fruit', 'tea', 'wood', 'matches', 'cartridge', 'battery', 'candle', 'bandage', 'quinine', 'carbolic', 'rifle', 'glass', 'compass', 'map', 'bedroll', 'canteen', 'canteen2', 'letter', 'rod', 'revolver'];
const packs = new WeakMap<World, (() => void)[]>();
function pack(s: Story, on: boolean) { const had = packs.get(s.w); if (on && !had) { const a = s.w.place(P.bedroll(), 5.4, 81, 0.5, { solid: false }), b = s.w.place(P.rifle(), 6.4, 80.6, 0.2, { y: s.w.y(6.4, 80.6) + 0.1, solid: false }); packs.set(s.w, [a.remove, b.remove]); } if (!on && had) { had.forEach((f) => f()); packs.delete(s.w); } }
const lightOut = (s: Story) => { s.g.torch = false; if (s.p.hold === 'torch') s.p.hold = 'none'; };
/** Everything left outside, and only the torch in hand, however the chapter was started. */
function bare(s: Story, charge: number) { s.flag('needle', true); s.flag('calm', true); s.flag('safe', false); leaveBehind(s, PACK); pack(s, true); if (!s.bag.has('torch')) s.give('torch'); s.bag.charge = s.auto ? charge : Math.min(s.bag.charge || charge, charge); if (s.bag.charge < charge * 0.6) s.bag.charge = charge; }
/** The sound of the stream, coming through the rock. */
async function murmur(s: Story, at: At, on: () => boolean) { while (on()) { s.sfx.play('gurgle', { at: [at[0], WET + 1, at[1]], v: 1.2 }); await s.wait(s.auto ? 0.05 : 0.7 + Math.random() * 0.5); } }
/** Two pebbles can be laid at any branch, once there are pebbles in the pocket. */
function markable(s: Story) { for (const [id, x, z] of FORKS) { if (s.flags['two.' + id]) continue; const i = s.spot({ id: 'two.' + id, x, z, label: 'Lay two pebbles beside the water', radius: 1.9, enabled: () => !!s.flags.pebbles && !s.scene }, () => { s.flag('two.' + id); s.sfx.play('stone'); sign(s.w, 'two', x, z); s.w.removeItem(i.id); }); } }
/** Thoughts at the ends of the wrong branches. */
function ends(s: Story) {
  const say: [string, number, number, string][] = [['a', -50, -23, 'The water runs against my feet here. This branch only bends back to where I came from.'], ['b', 8, -50.6, 'The roof comes down to the water and the water goes on without me. Not this way.'], ['d', 26.5, -28, 'It is turning left, and left again. I know this trick by now.'], ['e', -27, -5, 'A dead end. But somebody has sat here before me.']];
  const on = (dt: number) => { void dt; for (const [id, x, z, t] of say) if (!s.flags['end.' + id] && s.near(x, z, 3.4)) { s.flag('end.' + id); s.g.think(t); } }; s.w.updaters.push(on);
}

beats.push(
  { id: 'mouth', title: 'A hole in the hill', async run(s) {
    s.flag('needle', true); s.flag('calm', true); s.flag('safe', false); s.flag('ember', ''); s.flag('mercy', ''); s.g.weather.forced = 'clear'; s.ensure(24, 106, 40, 0, 80); await s.fade(0, 1.6); await s.say('think', 'The fifth day. I have not heard my own voice since the second.');
    s.objective('Rest at the foot of the hill', 'A thin stream comes from there. Follow it up to where it begins.'); await s.reach(1, 85, 6.5); s.g.mood = 'wonder'; await s.say('think', 'That is not a hole, it is a gate. I have never seen so large a cave. And there is the stream, walking out of it as if it lived there.');
    s.objective('Put down your pack by the mouth', 'You will only be a little while.'); await s.use({ id: 'drop', x: 5.4, z: 81, label: 'Put down the pack and the rifle', hold: 0.9, radius: 2.8 }); s.sfx.play('thud'); s.p.hold = 'none'; leaveBehind(s, PACK); pack(s, true); if (!s.bag.has('torch')) s.give('torch'); s.bag.charge = Math.max(s.bag.charge, 0.75);
    s.objective('Go in and light the torch', 'A quick look. Then back for something to eat.'); await s.reach(0, 62, 6); s.goal = { x: 0, z: 58, r: 5 }; await s.until(() => s.auto || s.g.torch || s.p.pos.z < 52); s.goal = null; await s.reach(0, 51, 6);
    await s.say('', 'White stone hangs from the roof in hundreds, long and short, like the pendants of a chandelier in some rich man’s house. Where the light touches them they shine, and behind them others shine, and go out.'); await s.say('think', 'Calcium carbonate. Two lines in the geography book. They might have mentioned that it was beautiful.');
    s.objective('Look further in', 'There are two openings at the back of the hall, one to the left and one to the right.'); await s.reach(17, 32, 4); await s.say('think', 'The walls are running with water. It is narrow, but it is getting wider.'); await s.reach(TRI[0], TRI[1], 5); await s.say('think', 'Wet earth underfoot, and three walls. Somebody has cut a slice out of the hill and taken the cake away.');
    s.journal('I have found an enormous cave at the foot of a hill, with a stream coming out of it. I am going in a little way, to see.'); s.objective('See where the far corner leads', 'There is one more opening, in the corner.'); await s.reach(47, 18, 3.4);
  } },
  { id: 'lane', title: 'The winding lane', async run(s) {
    bare(s, 0.7); s.flag('ember', ''); s.flag('mercy', ''); s.ensure(47, 18, 60, 56, 14); s.g.mood = 'wonder'; s.objective('Follow the lane', 'High walls on both sides, and just room enough between them.'); await s.reach(60, 4, 4); await s.say('think', 'Right. Now left. Who built a lane, and then put a hill on top of it?'); await s.reach(62, -16, 4); await s.say('think', 'Right again. Alvarez would have liked this.'); await s.reach(78, -2, 4); await s.reach(80, 26, 3.4);
    await s.card('', ['Right, then left, then right again.', 'Two hours went by in this way.'], 3.4); s.jump(17); s.bag.charge = 0.5; s.place(A[0], A[1], N.b[0], N.b[1]); await s.fade(0, 1.2); await s.say('think', 'Enough. I am hungry, and my biscuits are outside. Back to the cave with three walls.');
    s.objective('Turn back', 'Find the cave with three walls.'); await wander(s, 2); await s.say('think', 'It was just here. The lane came out of it, and the lane has ended. So where is it?'); await wander(s, 2); s.g.mood = 'dread'; await s.say('think', 'I have passed this stone before. Or its brother.'); await wander(s, 2);
    await s.say('shankar', 'Hello!'); s.sfx.play('stone', { at: [s.p.pos.x + 20, 8, s.p.pos.z + 12] }); await s.wait(1.2); await s.say('', 'Hello, says the hill, politely, from four directions.'); s.objective('Sit down and think'); const [x, z] = [s.p.pos.x, s.p.pos.z]; await s.use({ id: 'sit', x, z, label: 'Sit down', hold: 0.6, radius: 6 }); s.p.locked = true; s.p.pose = 'sit';
    await s.say('think', 'I must not be afraid. Being afraid is how people walk off the edge of things. Think.'); await s.say('alvarez', 'When you go far into a strange place, filho, leave a mark. A stone, a cut on a tree, your hat. The road out is only the road in, if it remembers you.'); await s.say('think', 'He told me that. He told me that twice. I left him nothing. I left myself nothing.'); s.p.pose = null; s.p.locked = false;
    s.journal('I am lost in the cave. I made no marks. He told me to make marks.');
  } },
  { id: 'dark', title: 'Three days', async run(s) {
    bare(s, 0.24); s.flag('ember'); s.flag('mercy', true); s.ensure(N.d[0], N.d[1], 120, N.i[0], N.i[1]); s.g.mood = 'dread'; if (s.clock.hour < 19 && s.clock.hour > 12) s.jump(19); s.objective('Find the way back', 'It is stuffy in here, and hot, and the light is turning red.'); await wander(s, 2); await s.say('think', 'Half past seven. It will be dark outside now as well.'); await wander(s, 2); s.bag.charge = Math.min(s.bag.charge, 0.1); await s.say('think', 'This cell has burned since three in the afternoon. It is the colour of a coal. Two new ones are in the pack. And a box of matches. In the pack.');
    s.objective('Put out the torch', 'While there is a little left in it, there is a little left in me.'); s.goal = null; let t = 0; await s.until((dt) => s.auto || !s.g.torch || (t += dt) > 45); lightOut(s); s.sfx.play('click'); s.p.locked = true; s.p.pose = 'sit'; await s.wait(1.5); await s.say('', 'It is a darkness one could lean against.'); await s.say('think', 'Let the night pass. Then I will see.'); await s.say('think', 'See what? Day and night are the same thing here.'); await s.timelapse(6.2, 7); await s.say('', 'By the watch it was morning.'); s.p.pose = null; s.p.locked = false;
    s.v.water = Math.min(s.v.water, 30); s.v.food = Math.min(s.v.food, 26); s.v.rest = Math.min(s.v.rest, 40); s.objective('Feel your way along the walls', 'Keep one hand on the rock.'); await wander(s, 2); const lick = (id: string) => { const a = s.p.pos.x, b = s.p.pos.z; return s.use({ id, x: a, z: b, label: 'Lick the water from the wall', hold: 1.2, radius: 5 }); };
    await s.say('think', 'The wall is wet. A little. One drop, and another.'); s.objective('Drink what there is'); await lick('lick1'); await s.say('think', 'Like licking a slate. It makes the thirst worse. But it is wet, and it was mine.'); await s.card('The second day', ['There was nothing alive in the cave. No lizard, no rat, no scorpion.', 'He would have eaten any of them.'], 4); s.jump(15); await s.fade(0, 1.2); s.v.water = Math.min(s.v.water, 24); s.v.food = Math.min(s.v.food, 16); await wander(s, 1);
    s.objective('Find something to eat', 'There is nothing here except what you are wearing.'); await s.use({ id: 'sole', x: s.p.pos.x, z: s.p.pos.z, label: 'Cut a strip from the sole of your boot', hold: 1.6, radius: 6 }); s.sfx.play('tear'); await s.wait(0.6); s.sfx.play('eat'); s.v.food = Math.min(100, s.v.food + 8); await s.say('think', 'Cawnpore leather. Very well made. It will outlast me.'); await s.card('The third day', ['Day, night, hour, minute and second had been wiped out.', 'It seemed to him that the earth had ended, that the sun and moon had been put out, and that he was the one thing somebody had forgotten.'], 5); s.jump(21); await s.fade(0, 1.6); s.p.locked = true; s.p.pose = 'lie'; await s.wait(1.5);
    await s.say('think', 'If I lie here it will not even hurt.'); await s.say('think', 'Where did the stream go? I have not met it since the hall. One end of it is outside. If I could find the other end, it would have to take me with it.'); await s.say('think', 'I am Alvarez’s pupil. I will not die sitting down with my arms folded.'); s.p.pose = null; s.p.locked = false; s.objective('Get up', 'Go on. Anywhere.'); await wander(s, 1); await s.fade(1, 1.4);
  } },
  { id: 'sound', title: 'Kulu-kulu', async run(s) {
    bare(s, 0.1); s.flag('ember'); s.flag('mercy', true); lightOut(s); s.jump(0); s.place(N.f[0], N.f[1], N.g[0], N.g[1]); s.v.water = Math.min(s.v.water, 22); s.p.locked = true; s.p.pose = 'lie'; await s.fade(0, 2); await s.say('', 'He had slept, or fainted. The watch said twelve. He supposed that it meant midnight.'); s.p.pose = null; s.p.locked = false; let live = true; void murmur(s, [CRAWL1[0], CRAWL1[1] + 4], () => live).catch(() => {});
    s.objective('Stand still and listen', 'There is something under the silence.'); await s.wait(5); s.g.mood = 'wonder'; await s.say('think', 'Kulu-kulu. Kulu-kulu. Am I making that noise?'); await s.say('think', 'No. It is outside my head. It is water.'); s.objective('Go toward the sound', 'Kulu-kulu. It is louder on one side than on the other.'); await s.reach(CRAWL1[0] + 0.4, CRAWL1[1] - 1.4, 2.8);
    s.objective('Put your ear to the wall'); await s.use({ id: 'ear', x: CRAWL1[0], z: CRAWL1[1], label: 'Put your ear to the rock', hold: 1, radius: 2.8 }); await s.say('think', 'It is there. On the other side. Not three yards from my face.'); s.objective('Light the torch and search the wall', 'It will give a minute or two, if you are kind to it.'); let t = 0; s.goal = { x: CRAWL1[0], z: CRAWL1[1], r: 2.5 }; await s.until((dt) => s.auto || s.g.torch || (t += dt) > 40); s.goal = null; await s.say('think', 'There. At the bottom. A gap that a dog would think about twice.');
    s.objective('Crawl through the gap'); await s.use({ id: 'crawl', x: CRAWL1[0], z: CRAWL1[1], label: 'Crawl through on your stomach', hold: 1.4, radius: 2.8 }); s.sfx.play('rustle'); s.p.locked = true; await s.fade(1, 1.2); s.sfx.play('stone'); await s.wait(1.4); live = false; s.p.locked = false; s.place(CRAWL1B[0], CRAWL1B[1], S2[0], S2[1]); await s.fade(0, 1); s.sfx.play('splash'); await s.say('', 'His hands go into ice.');
    s.objective('Drink'); await s.use({ id: 'sip', x: CRAWL1B[0] + 1, z: CRAWL1B[1] + 1.4, label: 'Put your face in the water', hold: 1, radius: 4 }); s.p.pose = 'kneel'; s.p.locked = true; s.sfx.play('drink'); s.v.water = 100; s.v.heat = 0; await s.wait(1.4); s.sfx.play('drink'); await s.say('think', 'Sweet. It is sweet. Slowly. He said slowly.'); await s.say('think', 'Ankle deep, and going somewhere. Nobody puts the mouth of a cave upstream.'); s.p.pose = null; s.p.locked = false; s.journal('I have found the stream again. I heard it through the rock.');
  } },
  { id: 'stream', title: 'Stones for a trail', async run(s) {
    bare(s, 0.1); s.flag('ember'); s.flag('mercy', true); s.ensure(CRAWL1B[0], CRAWL1B[1], 45, S2[0], S2[1]); s.v.water = Math.max(s.v.water, 80); s.g.mood = null; ends(s); s.objective('Go the way the water goes', 'Put the torch out when you can. Your feet can feel the current.'); await s.reach(S2[0], S2[1], 3.4); await s.reach(J1[0] - 1, J1[1], 4);
    await s.say('think', 'It divides. One, two, three. All of them talking at once.'); await s.say('think', 'No. Not again. This time I leave a mark.'); s.objective('Find something to mark the way with', 'Look on the banks.'); await s.use({ id: 'pebbles', x: J1[0] + 0.6, z: J1[1] + 1.4, label: 'Fill a pocket with pebbles', hold: 1, radius: 2.6 }); s.sfx.play('stone'); s.flag('pebbles'); await s.say('think', 'There are thousands. The whole stream runs over them. Heavy for their size, with a greasy shine, and no two sides the same. They will show up well.');
    markable(s); s.objective('Lay a cross at the great junction'); await s.use({ id: 'cross', x: J1[0] + 1.6, z: J1[1] + 2.4, label: 'Lay a cross of pebbles', hold: 1.2, radius: 2.6 }); s.flag('cross'); s.sfx.play('stone'); sign(s.w, 'cross', J1[0] + 1.6, J1[1] + 2.4); await s.say('think', 'There, old man. I remembered. It only took me four days.'); s.objective('Try the branches one after another', 'Lay two pebbles at the mouth of each, so you know it again.'); s.goal = { x: COIL[0] - 2.4, z: COIL[1] - 0.2, r: 3.2 }; await s.until(() => s.auto || s.near(COIL[0] - 2, COIL[1], 3.2)); s.goal = null;
  } },
  { id: 'coil', title: 'Something cold', async run(s) {
    bare(s, 0.1); s.flag('ember'); s.flag('mercy', true); s.flag('pebbles'); s.ensure(COIL[0] - 3.4, COIL[1] - 0.4, 14, COIL[0], COIL[1]); markable(s); ends(s); const n = s.snake('python', COIL[0] + 0.6, s.w.y(COIL[0] + 0.6, COIL[1]), COIL[1], -Math.PI / 2); if (!s.auto) lightOut(s); s.g.mood = 'dread'; s.shake(0.35); await s.say('think', 'Something cold. Colder than the water. And it moved.');
    s.objective('Light the torch'); s.goal = null; let t = 0; await s.until((dt) => s.auto || s.g.torch || (t += dt) > 8); if (!s.g.torch && !s.auto) { s.g.torch = true; s.p.hold = 'torch'; s.sfx.play('click'); } n.wantRaise = 0.85; s.sfx.voice('hiss', n.x, n.y + 0.6, n.z, 1); await s.say('think', 'A python. As thick as my leg. I have stood on it.');
    s.objective('Keep the light in its eyes', 'It is dazzled. Do not go nearer, and do not look away.'); let held = 0, bite = 0; await s.until((dt) => { const dx = n.x - s.p.pos.x, dz = n.z - s.p.pos.z, d = Math.hypot(dx, dz) || 1, f = s.p.forward, on = s.g.torch && (f.x * dx + f.z * dz) / d > 0.86 && d < 12; n.heading = Math.atan2(-dx, -dz); n.sway = on ? 1 : 0.2; if (on && d > 1.3) held += dt; else { held = Math.max(0, held - dt * 0.5); if (d < 4.5 && (bite += dt) > 2.2) { bite = 0; n.strike = 1; s.v.damage(16, 'A python'); s.g.hud.hurt(0.8); s.shake(1); s.sfx.voice('hiss', n.x, n.y, n.z, 1); const l = 3 / d; s.p.vel.x -= dx * l * 2; s.p.vel.z -= dz * l * 2; s.g.think('The light. Keep the light on it.'); } } return s.auto || held > 5 || d > 13; });
    n.wantRaise = 0; s.sfx.voice('hiss', n.x, n.y, n.z, 0.7); await s.say('', 'It sways. Its eyes are two cowrie shells. Then it lets itself down, loop by loop, and pours itself into the rock.'); n.crawl(COIL[0] + 1, COIL[1] - 5, 1.1); await s.wait(4.4); n.gone = true; await s.say('think', 'One may get out of the mouth of a tiger. Nobody gets out of that. And I have to walk on in the dark, wondering who else is asleep.'); s.g.mood = null;
  } },
  { id: 'way', title: 'A roof like a hand', async run(s) {
    bare(s, 0.1); s.flag('ember'); s.flag('mercy', true); s.flag('pebbles'); s.ensure(COIL[0] + 2, COIL[1], 45, J2[0], J2[1]); markable(s); ends(s); s.objective('Follow the water on', 'If it will let you.'); await s.reach(J2[0], J2[1], 3.8); await s.say('think', 'More forks. Of course. It has the manners of a lawyer.'); s.objective('Mark this junction too'); await s.use({ id: 'ess', x: J2[0] - 2, z: J2[1] + 1.6, label: 'Lay the pebbles in an S', hold: 1.2, radius: 2.6 }); s.flag('ess'); s.sfx.play('stone'); sign(s.w, 's', J2[0] - 2, J2[1] + 1.6); await s.say('think', 'S for south. S for Salisbury. S for a fool called Shankar.');
    s.objective('Find the branch that leads out', 'Two pebbles for each one you try. Feel for moving air.'); let hint = 0; s.goal = { x: 13, z: -4, r: 3 }; await s.until((dt) => { if ((hint += dt) > 75) { hint = 0; s.g.think('There is a breath of air from the low one, on the right of the water.'); } return s.auto || s.near(13, -4, 3); }); s.goal = null; await s.say('think', 'The roof is coming down. Bend. Lower. Like an old man of eighty looking for his spectacles.'); s.objective('Go on under the low roof', 'There is air moving. It smells of leaves.'); await s.reach(CRAWL2[0] - 1, CRAWL2[1], 2.6);
    await s.use({ id: 'squeeze', x: CRAWL2[0] + 0.6, z: CRAWL2[1], label: 'Squeeze through the crack', hold: 1.6, radius: 2.8 }); s.sfx.play('rustle'); s.p.locked = true; lightOut(s); await s.fade(1, 1); s.sfx.play('stone'); await s.wait(1.2); s.p.locked = false; s.jump(2.8); s.place(CRAWL2B[0], CRAWL2B[1], TRI[0], TRI[1]); await s.fade(0, 1); await s.say('think', 'Mud. Not stone, mud. I can stand up.'); s.objective('Light the torch once more'); let t = 0; await s.until((dt) => s.auto || s.g.torch || (t += dt) > 30); s.g.mood = 'wonder'; await s.say('think', 'One wall. Two walls.'); await s.say('shankar', 'Three! Three walls!');
    s.objective('Go out', 'Through the narrow way, and the hall with the hanging stone.'); await s.reach(17, 32, 4); await s.reach(2, 46, 7); await s.say('', 'Far off, in a frame of darkness, somebody has left several stars.'); s.goal = { x: 0, z: 78, r: 5 }; await s.until(() => s.auto || s.p.pos.z > 75); s.goal = null;
  } },
  { id: 'stars', title: 'A road with lamps', async run(s) {
    s.flag('needle', true); s.flag('calm', true); s.flag('safe', true); s.flag('mercy', ''); s.flag('ember', ''); s.ensure(0, 80, 14, 0, 100); pack(s, true); if (!s.between(2, 5)) s.jump(3); s.g.weather.forced = 'clear'; s.g.mood = 'wonder'; s.objective(''); await s.reach(0, 86, 6); lightOut(s); await s.wait(1.5); await s.say('', 'It is three in the morning, and there is no moon. After that darkness the night seems to him like a street in a great city, with all its lamps lit.'); s.p.locked = true; s.p.pose = 'kneel'; await s.wait(2); await s.say('shankar', 'Thank you. Whoever it is. Thank you.'); s.p.pose = null; s.p.locked = false;
    s.objective('Take up your things', 'They are where you left them, by the mouth.'); await s.use({ id: 'take', x: 5.4, z: 81, label: 'Take up the pack and the rifle', hold: 0.8, radius: 2.8 }); pack(s, false); if (!s.flags.stash) leaveBehind(s, []); takeBack(s); if (!s.bag.has('canteen')) s.give('canteen'); s.bag.water = s.bag.waterMax; s.bag.clean = true; s.bag.charge = Math.max(s.bag.charge, 0.05); s.sfx.play('eat'); s.v.food = Math.max(s.v.food, 62); s.v.water = Math.max(s.v.water, 85); s.v.health = Math.max(s.v.health, 70); await s.say('think', 'Biscuits. Four days old, and the best thing that was ever baked.'); await s.say('think', 'Four days. I went in for a quick look.');
    await s.fade(1, 1.2); s.jump(6.4); s.v.rest = Math.max(s.v.rest, 75); s.place(5, 88, 60, 100); await s.fade(0, 1.6); s.g.mood = 'calm'; await s.say('think', 'I will not stay one minute longer in this place.'); await s.say('', 'There is one pebble left in his pocket. He looks at it in the sun, and is about to throw it away.'); s.give('pebble'); await s.say('think', 'No. You showed me the road. You can come too.'); s.journal('I was lost in the cave for four days. What saved me was a stream, and a pocketful of stones to mark the way. I have kept one of them, to remember it by.');
    s.objective('Walk on, away from the hill', 'South-east, by the sun.'); await s.reach(64, 100, 9); await s.say('think', 'Two marks at every crossing from now on, Alvarez. I promise.'); s.flag('safe', false); s.g.mood = null; s.g.weather.forced = null; await s.fade(1, 1.6);
  } },
);
