import { clamp, dampAngle, dist2, headingTo } from '../core/math';
import type { World } from '../world/World';

export interface Mover { x: number; y: number; z: number; heading: number; speed: number; radius: number; height: number }
/** True where a walking body should not go. */
function bad(w: World, x: number, z: number, y: number, swims: boolean, steep: number) {
  if (!w.terrain.inBounds(x, z, 10)) return 9;
  const wt = w.water(x, z), h = w.floor(x, z, y);
  return (wt && wt.depth > (swims ? 1.4 : 0.5) ? 4 : 0) + (Math.abs(h - y) > steep ? 3 : 0) + (w.colliders.hits(x, h + 0.7, z, 0.35) ? 2 : 0);
}
/** Walks toward a point, choosing the clearest of a few directions around obstacles. Returns the distance left. */
export function steer(m: Mover, w: World, tx: number, tz: number, speed: number, dt: number, o: { turn?: number; swims?: boolean; climb?: number } = {}): number {
  const d = dist2(m.x, m.z, tx, tz);
  if (d > 0.05 && speed > 0) {
    const want = headingTo(m.x, m.z, tx, tz), look = Math.min(d, 1.2 + speed * 0.55), steep = look * (o.climb ?? 0.95);
    let best = want, bc = Infinity;
    for (const a of [0, 0.45, -0.45, 0.95, -0.95, 1.6, -1.6, 2.4, -2.4]) {
      const h = want + a, c = bad(w, m.x + Math.sin(h) * look, m.z + Math.cos(h) * look, m.y, !!o.swims, steep) * 2 + Math.abs(a) + Math.abs(clamp(((h - m.heading + Math.PI * 5) % (Math.PI * 2)) - Math.PI, -1, 1)) * 0.12;
      if (c < bc) { bc = c; best = h; }
      if (a === 0 && c < 0.5) break;
    }
    m.heading = dampAngle(m.heading, best, o.turn ?? 5, dt);
  }
  m.speed += (Math.min(speed, d * 3) - m.speed) * (1 - Math.exp(-5 * dt));
  advance(m, w, dt);
  return d;
}
export function advance(m: Mover, w: World, dt: number) {
  m.x += Math.sin(m.heading) * m.speed * dt; m.z += Math.cos(m.heading) * m.speed * dt;
  w.colliders.resolve(m, m.y, m.height, m.radius, 0.6);
  const f = w.floor(m.x, m.z, m.y, 0.7), wt = w.water(m.x, m.z), g = wt && wt.depth > 1.1 ? Math.max(f, wt.body.level - 1.2) : f;
  m.y += (g - m.y) * (1 - Math.exp(-14 * dt));
}
