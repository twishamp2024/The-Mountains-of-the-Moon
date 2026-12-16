export type V3 = [number, number, number];
export const TAU = Math.PI * 2;
export const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Frame-rate independent approach toward a target. */
export const damp = (a: number, b: number, rate: number, dt: number) => lerp(a, b, 1 - Math.exp(-rate * dt));
export const wrapAngle = (a: number) => {
  a = (a + Math.PI) % TAU;
  return a < 0 ? a + Math.PI : a - Math.PI;
};
export const dampAngle = (a: number, b: number, rate: number, dt: number) => a + wrapAngle(b - a) * (1 - Math.exp(-rate * dt));
export const dist2 = (ax: number, az: number, bx: number, bz: number) => Math.hypot(ax - bx, az - bz);
export const headingTo = (ax: number, az: number, bx: number, bz: number) => Math.atan2(bx - ax, bz - az);
/** Distance from a point to a segment in the XZ plane, with the position along it. */
export function segDist(px: number, pz: number, ax: number, az: number, bx: number, bz: number): [number, number] {
  const dx = bx - ax, dz = bz - az;
  const l = dx * dx + dz * dz;
  const t = l ? clamp(((px - ax) * dx + (pz - az) * dz) / l) : 0;
  return [Math.hypot(px - ax - dx * t, pz - az - dz * t), t];
}
/** Nearest distance to a polyline, and how far along it (0..1). */
export function pathDist(px: number, pz: number, path: readonly (readonly [number, number])[]): [number, number] {
  let best = Infinity, at = 0;
  for (let i = 0; i < path.length - 1; i++) {
    const [d, t] = segDist(px, pz, path[i][0], path[i][1], path[i + 1][0], path[i + 1][1]);
    if (d < best) { best = d; at = (i + t) / (path.length - 1); }
  }
  return [best, at];
}
