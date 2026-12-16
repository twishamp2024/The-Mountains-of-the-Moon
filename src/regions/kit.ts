import * as THREE from 'three';
import { dist2 } from '../core/math';
import { Rng } from '../core/rng';
import { glow, solid } from '../gen/materials';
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
