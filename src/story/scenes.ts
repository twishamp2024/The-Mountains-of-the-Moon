import { Vector3 } from 'three';
import { tent } from '../gen/props';
import type { Placed, World } from '../world/World';
import type { ItemId } from '../systems/items';
import { clamp, dist2, headingTo, wrapAngle } from '../core/math';
import { keyLabel } from '../core/settings';
import type { Person } from '../entities/Person';
import { Animal } from '../entities/Animal';
import type { QuadKind } from '../gen/animals';
import type { Kit } from '../regions/types';
import type { Fire } from '../world/Fire';
import type { CastId } from './cast';
import type { Story } from './Story';

/** Someone who should be in this beat: kept where they are if already here, placed if the beat was loaded. */
export function here(s: Story, id: CastId, x: number, z: number, heading = 0, y?: number): Person { return s.people.get(id) ?? s.npc(id, x, z, heading, y); }
/** Alvarez walks with Shankar through regions 2 and 3. */
export function companion(s: Story, gap = 3.2): Person { const a = s.people.get('alvarez') ?? s.npc('alvarez', s.p.pos.x - Math.sin(s.p.facing) * 2.5 + 1, s.p.pos.z - Math.cos(s.p.facing) * 2.5 + 1, s.p.facing); a.arm(); a.follow(gap); return a; }

/**
 * A needle swings back and forth: press interact inside the zone. Returns how many were hit.
 * Missing costs time, never the game.
 */
export async function steady(s: Story, text: string, o: { hits: number; width?: number; speed?: number; misses?: number }): Promise<boolean> {
  if (s.auto) { await s.wait(0.01); return true; }
  let t = 0, hit = 0, miss = 0, at = 0.35, w = o.width ?? 0.2; const i = s.g.input; s.hands = true;
  try { await s.until((dt) => { t += dt * (o.speed ?? 0.9); const n = 0.5 + 0.5 * Math.sin(t * 2.2); s.g.hud.meter(`${text}  ${keyLabel(s.g.settings.keys.interact)}`, n, at, at + w); if (i.pressed('interact')) { if (n > at && n < at + w) { hit++; at = 0.08 + Math.random() * (0.84 - w); s.sfx.play('pick'); } else { miss++; s.sfx.play('click'); } } return hit >= o.hits || (o.misses !== undefined && miss > o.misses); }); } finally { s.hands = false; s.g.hud.meter(null); }
  return hit >= o.hits;
}
/** A place to fish. Available whenever the player carries a line. */
export function fishingSpot(k: Kit, id: string, x: number, z: number, wx: number, wz: number) {
  const { w, g } = k; let busy = false;
  w.addItem({ id, pos: new Vector3(x, w.y(x, z) + 0.5, z), radius: 3, label: 'Cast the line', hold: 0.4, enabled: () => g.bag.has('rod') && !busy && !g.story.scene, act: () => { busy = true; void cast(g.story, wx, wz).catch(() => {}).finally(() => { busy = false; }); } });
}
export async function cast(s: Story, wx: number, wz: number): Promise<boolean> {
  const p = s.p; p.pose = 'sit'; p.locked = true; p.facing = headingTo(p.pos.x, p.pos.z, wx, wz); s.sfx.play('splash'); s.g.hud.toast('The line drifts. Wait for a pull.');
  try { await s.wait(2.5 + Math.random() * 5); s.sfx.play('splash'); const ok = await steady(s, 'Something took the hook. Pull in time:', { hits: 3, misses: 1, width: 0.24, speed: 1.15 }); s.clock.advance(0.35); if (ok) s.give('rawfish'); else s.g.hud.toast('It slipped the hook.'); return ok; } finally { p.pose = null; p.locked = s.scene; }
}

/**
 * Facing a lion without a weapon: keep it in view and move slowly until far enough away.
 * Running or turning away brings a charge, which hurts but does not end the scene.
 */
export async function backAway(s: Story, a: Animal, safe: () => boolean, hint: string) {
  if (s.auto) { await s.wait(0.05); return; }
  s.objective('Back away slowly. Keep facing it.', hint); let nerve = 0, step = 0;
  await s.until((dt) => {
    const d = dist2(a.x, a.z, s.p.pos.x, s.p.pos.z), off = Math.abs(wrapAngle(headingTo(s.p.pos.x, s.p.pos.z, a.x, a.z) - (s.p.yaw + Math.PI)));
    const bad = off > 1.1 || s.p.speed > 2.9; nerve = clamp(nerve + (bad ? dt * 0.75 : -dt * 0.4), 0, 1); a.face = [s.p.pos.x, s.p.pos.z];
    if ((step -= dt) < 0) { step = 2.6; if (d > 9) void a.go(a.x + (s.p.pos.x - a.x) * 0.22, a.z + (s.p.pos.z - a.z) * 0.22, 0.9); else a.hold('stalk'); if (nerve > 0.45) s.sfx.voice('snarl', a.x, a.y + 1, a.z, 1); }
    if (nerve >= 1 && d < 26) { nerve = 0; s.sfx.voice('lion', a.x, a.y + 1, a.z, 1); const h = headingTo(s.p.pos.x, s.p.pos.z, a.x, a.z); a.put(s.p.pos.x + Math.sin(h) * 2.2, s.p.pos.z + Math.cos(h) * 2.2, s.w); s.g.bitten(a, 24); void a.go(s.p.pos.x + Math.sin(h) * 13, s.p.pos.z + Math.cos(h) * 13, 6); step = 4; s.g.think('Do not run. Do not turn your back.'); }
    return safe();
  });
}

/** A night spent feeding a fire while something circles beyond the light. Ends at the given hour. */
export async function nightWatch(s: Story, fire: Fire, until: number, o: { kinds: QuadKind[]; n: number; rate?: number; lines?: [number, () => Promise<void> | void][] }) {
  const need = (until - s.clock.hour + 24) % 24, end = s.clock.t + need; if (s.auto) { s.clock.advance(need); fire.add(4); await s.wait(0.05); return; }
  const list: Animal[] = []; for (let i = 0; i < o.n; i++) { const a = (i / o.n) * 6.283, k = s.animal(o.kinds[i % o.kinds.length], fire.x + Math.cos(a) * 24, fire.z + Math.sin(a) * 24); k.set('circle', 999); list.push(k); }
  const start = s.clock.t, lines = (o.lines ?? []).slice(); s.clock.rate = o.rate ?? 4; let warned = false; s.flag('calm', false);
  try { await s.until(() => { for (const a of list) if (a.state === 'roam' || a.state === 'graze' || a.state === 'rest') a.set('circle', 60); if (fire.lit && fire.fuel < 0.8 && !warned) { warned = true; s.g.think('The fire is sinking.'); } else if (fire.fuel > 1.2) warned = false; if (lines.length && (s.clock.t - start) / need > lines[0][0]) void Promise.resolve(lines.shift()![1]()).catch(() => {}); return s.clock.t >= end; }); }
  finally { s.clock.rate = 1; for (const a of list) { if (a.state !== 'dead') { a.scare(1); a.set('leave', 20); } } }
}
/** Makes sure the fire for a story night exists, and that there is something to feed it with. */
export function storyFire(s: Story, x: number, z: number, fuel = 3): Fire { let f = s.w.fires.find((k) => dist2(k.x, k.z, x, z) < 1.5); if (!f) f = s.w.addFire(x, z, fuel); else if (f.fuel < fuel) f.add(fuel - f.fuel); return f; }
/** Waits while the player gathers something, updating the objective. */
export async function collect(s: Story, item: Parameters<Story['give']>[0], n: number, text: string, hint: string) { if (s.auto && !s.bag.has(item, n)) s.give(item, n - s.bag.count(item)); let last = -1; await s.until(() => { const c = Math.min(n, s.bag.count(item)); if (c !== last) { last = c; s.objective(`${text} (${c} of ${n})`, hint); } return c >= n; }); }
/** Moves everyone asleep or awake, on black, to another hour. */
export async function nightPasses(s: Story, title: string, lines: string[], hour: number) { await s.fade(1, 0.8); s.jump(hour); s.v.rest = Math.max(s.v.rest, 82); s.v.health = Math.min(100, s.v.health + 25); s.v.food = Math.max(s.v.food, 55); s.v.water = Math.max(s.v.water, 65); await s.card(title, lines); await s.fade(0, 1.2); }

const camps = new WeakMap<World, Map<string, { tent: Placed; shelter: [number, number, number] }>>();
/** Puts up the expedition's tent. Safe to call again when a beat is loaded from a save. */
export function pitch(s: Story, id: string, x: number, z: number, rot: number) { const m = camps.get(s.w) ?? new Map(); camps.set(s.w, m); if (m.has(id)) return; const shelter: [number, number, number] = [x, z, 1.6]; m.set(id, { tent: s.w.place(tent(3, 3.2, 3.6, 2.2, '#b7a678'), x, z, rot), shelter }); s.w.shelters.push(shelter); s.w.scatter.grass?.force(); }
export function strike(s: Story, id: string) { const c = camps.get(s.w)?.get(id); if (!c) return; c.tent.remove(); s.w.shelters.splice(s.w.shelters.indexOf(c.shelter), 1); camps.get(s.w)!.delete(id); }
/** Things left behind at camp for a while. Kept in the flags so a save made meanwhile does not lose them. */
export function leaveBehind(s: Story, ids: ItemId[]) { const o: Record<string, number> = JSON.parse((s.flags.stash as string) || '{}'); for (const i of ids) { const n = s.bag.count(i); if (n) { o[i] = (o[i] ?? 0) + n; s.bag.take(i, n); } } s.flag('stash', JSON.stringify(o)); }
export function takeBack(s: Story) { const o: Record<string, number> = JSON.parse((s.flags.stash as string) || '{}'); for (const i in o) s.bag.add(i as ItemId, o[i]); s.flag('stash', ''); }
