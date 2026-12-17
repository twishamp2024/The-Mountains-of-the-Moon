/** A stand-in player for testing: it walks, interacts and fights its way through a chapter with real key presses. */
import type { Game } from '../Game';
import { dist2, headingTo } from '../core/math';
import { ITEMS, type ItemId } from '../systems/items';

const key = (code: string, down: boolean) => dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }));
/** Shortest walkable way on a half-metre grid, around walls, trees and cliffs. Null when there is none. */
/** A walkable way if there is one; failing that, one with some climbing in it. */
export const route = (g: Game, tx: number, tz: number, near: number) => search(g, tx, tz, near, 1.2) ?? search(g, tx, tz, near, 1.9);
function search(g: Game, tx: number, tz: number, near: number, steep: number): [number, number][] | null {
  const w = g.world!, p = g.player.pos, N = 360, G = 0.5, ox = (p.x + tx) / 2 - (N * G) / 2, oz = (p.z + tz) / 2 - (N * G) / 2, at = (x: number, z: number) => Math.round((x - ox) / G) + Math.round((z - oz) / G) * N, open: [number, number][] = [], cost = new Float32Array(N * N).fill(Infinity), from = new Int32Array(N * N).fill(-1), shut = new Uint8Array(N * N), hgt = (i: number) => { const x = ox + (i % N) * G, z = oz + Math.floor(i / N) * G; return w.floor(x, z, w.y(x, z) + 0.6); };
  const free = (i: number) => { const q = { x: ox + (i % N) * G, z: oz + Math.floor(i / N) * G }, y = hgt(i); return !w.colliders.resolve(q, y, 1.5, 0.36, 0.45) && (!w.ceiling || w.ceiling(q.x, q.z) - y > 1.25); };
  const push = (c: number, i: number) => { open.push([c, i]); let k = open.length - 1; while (k) { const u = (k - 1) >> 1; if (open[u][0] <= open[k][0]) break; [open[u], open[k]] = [open[k], open[u]]; k = u; } };
  const pop = () => { const r = open[0], l = open.pop()!; if (open.length) { open[0] = l; let k = 0; for (;;) { let m = k; for (const c of [2 * k + 1, 2 * k + 2]) if (c < open.length && open[c][0] < open[m][0]) m = c; if (m === k) break; [open[m], open[k]] = [open[k], open[m]]; k = m; } } return r; };
  let start = at(p.x, p.z); if (start < 0 || start >= N * N) return null;
  if (!free(start)) { let bd = 1e9; const c = start; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const i = c + a + b * N, q = dist2(ox + (i % N) * G, oz + Math.floor(i / N) * G, p.x, p.z); if (q < bd && free(i)) { bd = q; start = i; } } } // hugging a wall: begin on our own side of it
  cost[start] = 0; push(0, start);
  while (open.length) {
    const i = pop()[1]; if (shut[i]) continue; shut[i] = 1; const ix = i % N, iz = Math.floor(i / N), x = ox + ix * G, z = oz + iz * G;
    if (dist2(x, z, tx, tz) <= near) { const out: [number, number][] = []; for (let k = i; k !== -1; k = from[k]) out.unshift([ox + (k % N) * G, oz + Math.floor(k / N) * G]); return out; }
    const y = hgt(i); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const jx = ix + a, jz = iz + b; if (jx < 1 || jz < 1 || jx >= N - 1 || jz >= N - 1) continue; const j = jx + jz * N; if (shut[j] || !free(j)) continue; const step = Math.hypot(a, b) * G, rise = (hgt(j) - y) / step; if (Math.abs(rise) > steep) continue; const c = cost[i] + step * (1 + Math.max(0, rise) * 2.5 + (Math.abs(rise) > 0.62 ? 14 : 0)); if (c < cost[j]) { cost[j] = c; from[j] = i; push(c + dist2(ox + jx * G, oz + jz * G, tx, tz), j); } }
  }
  return null;
}
export async function play(g: Game, run: (sec: number) => Promise<unknown>, o: { until?: string; limit?: number; patience?: number } = {}): Promise<string[]> {
  const log: string[] = [], held = new Set<string>(), hold = (code: string, on: boolean) => { if (on !== held.has(code)) { key(code, on); if (on) held.add(code); else held.delete(code); } }, tap = (code: string) => { key(code, true); key(code, false); };
  let needle: [number, number, number] | null = null; const meter = g.hud.meter.bind(g.hud); g.hud.meter = (t, at = 0, lo = 0, hi = 0) => { needle = t === null ? null : [at, lo, hi]; meter(t, at, lo, hi); };
  let sips = 0, bites = 0, way: [number, number][] = [], lost = 0, was = '', moved = 0, beat = '', t = 0, since = 0, best = 1e9, stuck = 0, dodge = 0, side = 1, enter = 0, hits = 0, hp = g.vitals.health, goalKey = '', roam = Math.random() * 6; const limit = o.limit ?? 1800, patience = o.patience ?? 150; const errs: string[] = [], err = (e: PromiseRejectionEvent) => errs.push(String(e.reason?.stack ?? e.reason)); addEventListener('unhandledrejection', err);
  try {
    for (; t < limit; t += 1 / 30) {
      if (errs.length) { log.push('ERROR ' + errs.join(' | ')); break; }
      if (g.state === 'loading') { await new Promise((r) => setTimeout(r, 30)); continue; }
      if (g.state === 'menu' && g.menus.page === 'paper') { g.resume(); continue; }
      if (g.state !== 'play' || !g.world) { log.push(`state ${g.state} after ${t.toFixed(0)}s`); if (g.state === 'dead') log.push('died: ' + g.vitals.cause + ' in ' + g.beat); break; }
      const s = g.story, p = g.player, w = g.world, id = g.region!.def.id + '.' + g.beat;
      if (id !== beat) { log.push(`${id} @${t.toFixed(0)}s hp${g.vitals.health.toFixed(0)} w${g.vitals.water.toFixed(0)} f${g.vitals.food.toFixed(0)} r${g.vitals.rest.toFixed(0)} ${g.clock.label()}`); beat = id; since = t; if (o.until && id.endsWith('.' + o.until)) break; }
      const step = g.objectiveText + (s.goal ? s.goal.x.toFixed(0) : ''); if (step !== was) { was = step; moved = t; }
      if (t - moved > patience) { log.push(`STUCK ${id}: "${g.objectiveText}" goal ${JSON.stringify(s.goal)} at ${p.pos.x.toFixed(0)},${p.pos.y.toFixed(1)},${p.pos.z.toFixed(0)} ${p.mode} locked ${p.locked}`); break; }
      if (g.vitals.health < hp - 4) hits++; hp = g.vitals.health;
      // He lives on what he carries: the satchel first, and only with nothing left does the tester step in and say so.
      if (g.vitals.water < 40 && !p.locked) { if (g.bag.water >= 1) { g.drink(); sips++; } else if (g.vitals.water < 8) { log.push(`(no water left in ${g.beat} at ${(t - since).toFixed(0)}s)`); g.vitals.water = 60; } }
      { const b = w.nearWater(p.pos.x, p.pos.z, 1.6); if (b && g.bag.water < g.bag.waterMax && !p.locked) g.fillFrom(b); }
      if (g.vitals.food < 35 && !p.locked) { const f = (Object.keys(ITEMS) as ItemId[]).find((k) => ITEMS[k].kind === 'food' && !ITEMS[k].risk && ITEMS[k].food && g.bag.has(k)); if (f) { g.useItem(f); bites++; } else if (g.vitals.food < 4) { log.push(`(no food left in ${g.beat} at ${(t - since).toFixed(0)}s)`); g.vitals.food = 45; } }
      if (g.vitals.health < 20) { log.push(`(near death in ${g.beat}: ${g.vitals.cause})`); g.vitals.health = 70; }
      if (g.hud.choosing) { hold('KeyW', false); hold('KeyE', false); g.hud.key('Digit1'); } else if ((enter += 1 / 30) > 0.7) { enter = 0; tap('Enter'); }
      hold('KeyG', false); let target: [number, number, number] | null = null, use = false; const a = s.people.get('alvarez'), text = g.objectiveText;
      const snake = s.snakes?.[0]; if (snake && !snake.gone && snake.wantRaise > 0.5 && !p.locked && !g.weapon.targets.length) { p.yaw = headingTo(p.pos.x, p.pos.z, snake.x, snake.z) + Math.PI; p.pitch = Math.atan2(snake.y + 0.75 - p.pos.y - 1.5, dist2(snake.x, snake.z, p.pos.x, p.pos.z)); hold('KeyW', false); await run(1 / 30); continue; }
      const aim = g.weapon.targets[0]; if (aim && !p.locked && g.bag.loaded > 0) { const d = dist2(aim.pos.x, aim.pos.z, p.pos.x, p.pos.z); p.yaw = headingTo(p.pos.x, p.pos.z, aim.pos.x, aim.pos.z) + Math.PI; p.pitch = Math.atan2(aim.pos.y - p.pos.y - 1.5, d); hold('KeyW', false); hold('KeyE', false); if (p.hold !== 'rifle' && p.hold !== 'aim') tap('KeyQ'); else if (Math.floor(t * 30) % 45 === 0) g.input.fireHit = true; await run(1 / 30); continue; }
      if (/^Fire/.test(text) && !p.locked && g.bag.loaded > 0) { hold('KeyW', false); if (p.hold !== 'rifle' && p.hold !== 'aim') tap('KeyQ'); else if (Math.floor(t * 30) % 45 === 0) g.input.fireHit = true; await run(1 / 30); continue; }
      if (s.hands && needle) { const n = needle as [number, number, number], mid = (n[1] + n[2]) / 2; hold('KeyW', false); hold('KeyE', Math.abs(n[0] - mid) < (n[2] - n[1]) * 0.3); await run(1 / 30); continue; }
      const back = /Back away/.test(text), cold = w.fires.find((f) => !f.endless && f.lit && f.fuel < 1.1 && dist2(f.x, f.z, p.pos.x, p.pos.z) < 30);
      if (cold && g.bag.has('wood') && s.clock.rate > 1) { target = [cold.x, cold.z, 1.8]; use = true; }
      else if (/torch/.test(text + g.objectiveHint) && !g.torch && g.bag.charge > 0) tap('KeyF');
      else if (/field glass/.test(text) && s.goal && s.goal.r > 300) { p.yaw = headingTo(p.pos.x, p.pos.z, s.goal.x, s.goal.z) + Math.PI; p.pitch = 0; hold('KeyW', false); hold('KeyG', true); await run(1 / 30); continue; }
      else if (/^Gather|hole|Catch a fish/.test(text)) { let d = 1e9; for (const i of w.items.values()) if (/Pick up|Cut |Break|Cast|hole/i.test(i.label) && (!i.enabled || i.enabled())) { const q = dist2(i.pos.x, i.pos.z, p.pos.x, p.pos.z); if (q < d) { d = q; target = [i.pos.x, i.pos.z, 1.1]; } } use = true; }
      else if (s.goal) { const item = [...w.items.values()].some((i) => dist2(i.pos.x, i.pos.z, s.goal!.x, s.goal!.z) < 0.3 && !i.id.startsWith('look')); target = [s.goal.x, s.goal.z, item ? 1.3 : s.goal.r * 0.6]; use = item; }
      else if (a && /Follow|Stay|with Alvarez/.test(text)) target = [a.x, a.z, 4];
      if (back) { const l = [...g.wild!.animals].filter((x) => x.kind === 'lion' || x.kind === 'lioness' || x.kind === 'leopard').sort((x, y) => dist2(x.x, x.z, p.pos.x, p.pos.z) - dist2(y.x, y.z, p.pos.x, p.pos.z))[0]; if (l) p.yaw = headingTo(p.pos.x, p.pos.z, l.x, l.z) + Math.PI; hold('KeyW', false); hold('KeyS', true); hold('AltLeft', true); await run(1 / 30); continue; } hold('KeyS', false); hold('AltLeft', false);
      const gk = target ? target.map((v) => Math.round(v / 3)).join() : ''; if (gk !== goalKey) { goalKey = gk; best = 1e9; stuck = 0; way = []; lost = 0; }
      if (target && !p.locked) {
        while (way.length && dist2(way[0][0], way[0][1], p.pos.x, p.pos.z) < 0.45) way.shift(); const d = dist2(target[0], target[1], p.pos.x, p.pos.z), h = way.length ? headingTo(p.pos.x, p.pos.z, way[0][0], way[0][1]) : headingTo(p.pos.x, p.pos.z, target[0], target[1]);
        const left = way.length ? way.length * 0.55 + dist2(way[0][0], way[0][1], p.pos.x, p.pos.z) : d; if (left < best - 0.5) { best = left; stuck = 0; } else stuck += 1 / 30; if (stuck > 1.6 && d < 130 && lost < 14) { lost++; stuck = 0; const r = route(g, target[0], target[1], Math.max(1, target[2] - 0.3)); if (r) { way = r; dodge = 0; best = r.length * 0.55 + 2; } else log.push(`no way from ${p.pos.x.toFixed(0)},${p.pos.z.toFixed(0)} to ${target[0].toFixed(0)},${target[1].toFixed(0)} in ${g.beat}`); } else if (stuck > 2.5) { stuck = 0; best = left; way = []; dodge = 1.2 + Math.random() * 2; side = Math.random() < 0.5 ? -1 : 1; }
        dodge = Math.max(0, dodge - 1 / 30); p.yaw = h + Math.PI + (dodge > 0 ? side * 1.3 : 0); const close = d < target[2] && dodge <= 0; hold('KeyW', !close); hold('ShiftLeft', d > 25 && !way.length && g.vitals.stamina > 40); hold('KeyE', use && d < target[2] + 0.8 && Math.floor(t * 3) % 9 !== 0); if (dodge > 0 && Math.random() < 0.03) tap('Space');
      } else { hold('KeyE', false); hold('ShiftLeft', false); if (!p.locked && t - since > 20 && !s.scene) { roam += (Math.random() - 0.5) * 0.1; p.yaw = roam; hold('KeyW', Math.floor(t / 6) % (/^(Look around|Walk)/.test(text) ? 2 : 4) === 0 && p.slope < 0.5); } else hold('KeyW', false); }
      await run(1 / 30);
    }
  } finally { held.forEach((c) => key(c, false)); g.hud.meter = meter; removeEventListener('unhandledrejection', err); }
  log.push(`finished at ${t.toFixed(0)}s, hit ${hits} times, drank ${sips}, ate ${bites}, bottle ${g.bag.water}`); return log;
}
