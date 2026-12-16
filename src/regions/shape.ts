import { clamp, lerp, pathDist, smooth } from '../core/math';
import { fbm } from '../core/rng';
import { C, mix, type RGB } from '../gen/MeshBuilder';

export type Path = readonly (readonly [number, number])[];
/** Levels a disc of ground, blending into what surrounds it. */
export const pad = (h: number, x: number, z: number, cx: number, cz: number, r: number, blend: number, level: number) => lerp(level, h, smooth(r, r + blend, Math.hypot(x - cx, z - cz)));
/** Levels a strip along a path to the heights given at each of its points. */
export function strip(h: number, x: number, z: number, path: Path, levels: readonly number[], half: number, blend: number) {
  const [d, t] = pathDist(x, z, path); if (d > half + blend) return h;
  const k = t * (path.length - 1), i = Math.min(path.length - 2, Math.floor(k)); return lerp(lerp(levels[i], levels[i + 1], k - i), h, smooth(half, half + blend, d));
}
/** Cuts a channel: `depth` metres below `level` in the middle, with banks. */
export function channel(h: number, x: number, z: number, path: Path, half: number, bank: number, bed: number) { const [d] = pathDist(x, z, path), w = half * (1 + fbm(x * 0.02, z * 0.02, 2, 41) * 0.5); return lerp(bed, h, smooth(w * 0.45, w + bank, d)); }
/** Rising country around the rim, so the region ends in hills instead of at an edge. */
export function rim(x: number, z: number, w: number, d: number, inner: number, height: number) { const e = Math.max(Math.abs(x) / (w / 2), Math.abs(z) / (d / 2)); return smooth(inner, 1, e) * height; }
export const blend = (a: string, b: string, t: number): RGB => mix(C(a), C(b), clamp(t));
