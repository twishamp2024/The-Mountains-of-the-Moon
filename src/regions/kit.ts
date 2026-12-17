import * as THREE from 'three';
import { dist2, lerp, smooth } from '../core/math';
import { fbm, Rng } from '../core/rng';
import { C, mix } from '../gen/MeshBuilder';
import { distant, glow, solid } from '../gen/materials';
import * as props from '../gen/props';
import type { ItemId } from '../systems/items';
import type { Kit } from './types';

/** Things lying about to be gathered. Each is remembered once taken, and grows back after some days. */
export function gather(k: Kit, o: { id: string; item: ItemId; amount?: number; n: number; seed: number; label: string; geo: THREE.BufferGeometry; area: [number, number, number, number]; where?: (x: number, z: number) => boolean; days?: number; hold?: number }) {
  const r = new Rng(o.seed), [x0, z0, x1, z1] = o.area, { w, g } = k; let n = 0;
  for (let t = 0; t < o.n * 30 && n < o.n; t++) {
    const x = r.range(x0, x1), z = r.range(z0, z1), rot = r.next() * 6.28; if (w.water(x, z) || w.terrain.slope(x, z) > 0.6 || (o.where && !o.where(x, z))) continue;
    const id = `${g.region!.def.id}.${o.id}.${n++}`, key = `gone.${id}`, gone = () => { const at = g.flags[key] as number | undefined; return at !== undefined && g.clock.t - at < (o.days ?? 2) * 24; };
    const m = new THREE.Mesh(o.geo, solid); m.position.set(x, w.y(x, z), z); m.rotation.y = rot; m.castShadow = true; w.group.add(m);
    w.addItem({ id, pos: new THREE.Vector3(x, w.y(x, z) + 0.4, z), radius: 2, label: o.label, hold: o.hold ?? 0, enabled: () => !gone(), act: () => { const got = g.bag.add(o.item, o.amount ?? 1); if (!got) { g.think('I cannot carry any more.'); return; } g.flags[key] = Math.round(g.clock.t); } });
    let tick = 0; w.updaters.push((dt) => { if ((tick -= dt) > 0) return; tick = 0.4 + r.next() * 0.1; m.visible = dist2(x, z, g.player.pos.x, g.player.pos.z) < 85 && !gone(); });
  }
}
/** A box, sack or tin that can be opened once. */
export function cache(k: Kit, id: string, x: number, z: number, label: string, items: Partial<Record<ItemId, number>>, text = '', prop: props.Prop | null = props.crate(3), y?: number) {
  const { w, g } = k, key = `${g.region!.def.id}.${id}`; if (prop) w.place(prop, x, z, x * 0.7, y === undefined ? {} : { y });
  if (g.taken.has(key)) return;
  w.addItem({ id: key, pos: new THREE.Vector3(x, (y ?? w.y(x, z)) + 0.7, z), radius: 2.2, label, hold: 0.6, act: () => { g.taken.add(key); w.items.delete(key); for (const i in items) g.bag.add(i as ItemId, items[i as ItemId]); if (text) g.write(text); } });
}
/** Something to look at closely. */
export function look(k: Kit, id: string, x: number, z: number, label: string, text: string, o: { y?: number; write?: boolean; radius?: number } = {}) {
  const { w, g } = k; w.addItem({ id: 'look.' + id, pos: new THREE.Vector3(x, (o.y ?? w.y(x, z)) + 0.7, z), radius: o.radius ?? 2.4, label, act: () => { g.hud.toast(text, '', 3000 + text.length * 55); const key = `read.${id}`; if (o.write && !g.flags[key]) { g.flags[key] = true; g.write(text); } } });
}
/** A lamp that lights itself at dusk. */
export function lamp(k: Kit, x: number, y: number, z: number, power = 10) {
  const p = props.lantern(), m = new THREE.Mesh(p.geo, solid), f = new THREE.Mesh(p.glow!, glow); m.position.set(x, y, z); m.add(f); k.w.group.add(m); const e = k.w.light([x, y + 0.2, z], '#ffb35c', power, 13, 0.3);
  k.w.updaters.push(() => { const on = k.g.clock.daylight < 0.5; e.power = on ? power : 0; f.visible = on; }); return e;
}
/** Mountains beyond the edge of the region. Drawn without fog, already tinted by distance. `seen` makes them fade in, as haze allows. */
export function farRange(k: Kit, o: { z: number; x?: number; width: number; height: number; seed: number; low: string; high: string; snow?: string; peaks?: [number, number, number][]; turn?: number; seen?: () => number; level?: number }) {
  const n = Math.min(140, Math.round(o.width / 22)), rows = 6, pos: number[] = [], col: number[] = [], x0 = (o.x ?? 0) - o.width / 2, dx = o.width / n, away = Math.sign(o.z || 1), base = o.level ?? 0;
  const crest = (i: number) => { const x = x0 + i * dx, e = Math.sin((i / n) * Math.PI), rough = fbm(i * 0.43, o.seed + 3, 3, o.seed); let h = (0.4 + Math.abs(fbm(i * 0.13, o.seed, 4, o.seed)) * 1.5 + rough * 0.25) * o.height; for (const [px, ph, pw] of o.peaks ?? []) h = Math.max(h, ph * Math.max(0, 1 - Math.abs(x - px) / pw) ** 1.15 * (1 + rough * 0.45)); return Math.max(2, h) * Math.max(0, e) ** 0.5; };
  const at = (i: number, j: number): [number, number, number] => { const t = j / rows, h = crest(i), spur = Math.sin(i * 1.9 + o.seed) * 0.5 + fbm(i * 0.6, j * 0.5, 2, o.seed); return [x0 + i * dx + (j % 2 ? dx * 0.35 : 0), base + h * t ** 1.15 - 30 * (1 - t), o.z + away * (t * o.height * 0.9 + spur * o.height * 0.35 * (1 - t))]; };
  const u = new THREE.Vector3(), v = new THREE.Vector3(), sun = new THREE.Vector3(0.62, 0.6, -0.5 * away).normalize();
  for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) for (const tri of [[[i, j], [i + 1, j], [i, j + 1]], [[i + 1, j], [i + 1, j + 1], [i, j + 1]]]) {
    const p = tri.map(([a, b]) => at(a, b)), top = Math.max(...p.map((q) => q[1])) - base; u.set(p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]); v.set(p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]); u.cross(v).normalize(); if (u.y < 0) u.negate();
    const shade = 0.84 + u.dot(sun) * 0.26, c = o.snow && top > o.height * 0.95 ? C(o.snow) : mix(C(o.low), C(o.high), j / rows); for (const q of p) { pos.push(...q); col.push(c[0] * shade, c[1] * shade, c[2] * shade); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const m = distant(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide, transparent: !!o.seen }), base - 25, base + o.height * 0.75), mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; if (o.turn) mesh.rotation.y = o.turn; k.w.group.add(mesh);
  k.w.disposers.push(() => { g.dispose(); m.dispose(); }); k.w.updaters.push(() => { const d = k.g.clock.daylight, warm = smooth(0.42, 0.02, Math.abs(k.g.clock.sunHeight - 0.06)) * smooth(0.05, 0.5, d); m.color.setRGB(lerp(0.05, 1 + warm * 0.28, d), lerp(0.07, 1 - warm * 0.1, d), lerp(0.14, 1 - warm * 0.38, d)); if (o.seen) { m.opacity = o.seen(); mesh.visible = m.opacity > 0.01; } }); return mesh;
}
