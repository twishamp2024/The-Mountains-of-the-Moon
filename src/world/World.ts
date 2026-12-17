import * as THREE from 'three';
import { dist2, type V3 } from '../core/math';
import type { Prop } from '../gen/props';
import { glow, solid } from '../gen/materials';
import { Colliders, type Collider } from './Colliders';
import { Fire, type Emitter } from './Fire';
import { Scatter } from './Scatter';
import { Terrain } from './Terrain';
import type { Climate, LandShape, Surface, WaterBody } from './types';
import { buildWater } from './Water';
import { C, MeshBuilder, type RGB } from '../gen/MeshBuilder';

/** Something the player can look at and use. */
export interface Interactable {
  id: string; pos: THREE.Vector3; radius: number; label: string;
  act: () => void | Promise<void>;
  enabled?: () => boolean;
  /** Seconds the key must be held. */
  hold?: number;
  object?: THREE.Object3D;
}
/** A named place that is added to the map and journal when the player first comes near. */
export interface Place { id: string; name: string; x: number; z: number; r: number; note?: string; secret?: boolean }
export interface Placed { mesh: THREE.Mesh; cols: Collider[]; pos: THREE.Vector3; remove(): void }

/** Everything that exists in the region being played. Thrown away as a whole when the region changes. */
export class World {
  readonly group = new THREE.Group();
  readonly terrain: Terrain;
  readonly colliders = new Colliders();
  readonly scatter: Scatter;
  readonly items = new Map<string, Interactable>();
  readonly places: Place[] = [];
  readonly fires: Fire[] = [];
  readonly emitters: Emitter[] = [];
  readonly disposers: (() => void)[] = [];
  readonly updaters: ((dt: number, time: number) => void)[] = [];
  /** Height of the roof above a point, in caves. */
  ceiling: ((x: number, z: number) => number) | null = null; private roof: Terrain | null = null;
  /** Places where rain, wind and sun do not reach: x, z, radius. */
  readonly shelters: [number, number, number][] = [];
  private lights: THREE.PointLight[] = [];
  private readonly geoms = new Set<THREE.BufferGeometry>();

  constructor(readonly land: LandShape, readonly waters: WaterBody[], readonly climate: Climate, lightCount = 3) {
    this.terrain = new Terrain(land); this.scatter = new Scatter(this.terrain, this.colliders);
    this.group.add(this.terrain.group, this.scatter.group, buildWater(waters));
    for (let i = 0; i < lightCount; i++) { const l = new THREE.PointLight('#ffb070', 0, 20, 1.6); this.lights.push(l); this.group.add(l); }
  }
  async addRoof(land: LandShape) { const r = new Terrain(land, true); await r.build(() => {}); this.roof = r; this.ceiling = (x, z) => r.height(x, z); this.group.add(r.group); }
  /** True with rock overhead. */
  under(x: number, z: number) { return !!this.ceiling && this.ceiling(x, z) < 100; }
  y(x: number, z: number) { return this.terrain.height(x, z); }
  /** Ground under a body at height `y`: land or any platform it can step onto. */
  floor(x: number, z: number, y: number, step = 0.55) { return Math.max(this.terrain.height(x, z), this.colliders.floor(x, z, y, step)); }
  surface(x: number, z: number, y: number): Surface {
    const t = this.terrain.height(x, z);
    return this.colliders.floor(x, z, y, 0.3) > t + 0.04 ? 'wood' : this.terrain.surface(x, z);
  }
  water(x: number, z: number): { body: WaterBody; depth: number } | null {
    for (const b of this.waters) if (Math.abs(x - b.x) < b.w / 2 && Math.abs(z - b.z) < b.d / 2) { const d = b.level - this.terrain.height(x, z); if (d > 0) return { body: b, depth: d }; }
    return null;
  }
  /** Raises or lowers a body of water, as in a flood. */
  setWater(name: string, level: number) { for (const b of this.waters) if (b.name === name) b.level = level; const m = this.group.getObjectByName(name); if (m) m.position.y = level; }
  nearWater(x: number, z: number, r = 2.2): WaterBody | null {
    for (let i = 0; i < 9; i++) { const a = i * 0.785, k = i === 8 ? 0 : r, w = this.water(x + Math.cos(a) * k, z + Math.sin(a) * k); if (w) return w.body; }
    return null;
  }
  fireNear(x: number, z: number, r: number): Fire | null {
    let best: Fire | null = null, bd = r;
    for (const f of this.fires) { const d = dist2(x, z, f.x, f.z); if (f.lit && d < bd) { bd = d; best = f; } }
    return best;
  }
  sheltered(x: number, z: number) { return this.under(x, z) || this.shelters.some(([a, b, r]) => dist2(x, z, a, b) < r); }

  place(p: Prop, x: number, z: number, rot = 0, o: { y?: number; scale?: number; solid?: boolean } = {}): Placed {
    const y = o.y ?? this.terrain.height(x, z), s = o.scale ?? 1, m = new THREE.Mesh(p.geo, solid);
    m.position.set(x, y, z); m.rotation.y = rot; m.scale.setScalar(s); m.castShadow = m.receiveShadow = true; this.geoms.add(p.geo); this.group.add(m);
    if (p.glow) { const g = new THREE.Mesh(p.glow, glow); this.geoms.add(p.glow); m.add(g); }
    const c = Math.cos(rot), q = Math.sin(rot), cols: Collider[] = [];
    if (o.solid !== false) for (const [bx, bz, hx, hz, y0, y1, r = 0] of p.cols) cols.push(this.colliders.add({ kind: 'box', x: x + (bx * c + bz * q) * s, z: z + (-bx * q + bz * c) * s, hx: hx * s, hz: hz * s, rot: rot + r, y0: y + y0 * s, y1: y + y1 * s }));
    return { mesh: m, cols, pos: m.position, remove: () => { m.removeFromParent(); cols.forEach((k) => this.colliders.remove(k)); } };
  }
  /** Turns a local offset into world coordinates for something placed at x, z with a heading. */
  static local(x: number, z: number, rot: number, lx: number, lz: number): [number, number] { const c = Math.cos(rot), s = Math.sin(rot); return [x + lx * c + lz * s, z - lx * s + lz * c]; }
  addFire(x: number, z: number, fuel = 0, size = 1, endless = false, y = this.terrain.height(x, z)) { const f = new Fire(x, y, z, fuel, size, endless); this.fires.push(f); this.emitters.push(f.emitter); this.group.add(f.group); return f; }
  removeFire(f: Fire) { const i = this.fires.indexOf(f); if (i >= 0) this.fires.splice(i, 1); this.unlight(f.emitter); f.dispose(); }
  light(pos: V3, color = '#ffb866', power = 14, range = 16, flicker = 0.4): Emitter { const e = { pos: new THREE.Vector3(...pos), color, power, range, flicker }; this.emitters.push(e); return e; }
  unlight(e: Emitter) { const i = this.emitters.indexOf(e); if (i >= 0) this.emitters.splice(i, 1); }
  addItem(i: Interactable) { this.items.set(i.id, i); if (i.object && !i.object.parent) this.group.add(i.object); return i; }
  removeItem(id: string) { const i = this.items.get(id); if (i?.object) i.object.removeFromParent(); this.items.delete(id); }
  /** Flat marks on the ground: prints, drag marks, blood, trampled grass. */
  marks(path: [number, number][], draw: (b: MeshBuilder, i: number, heading: number) => void, gap = 0.8): THREE.Mesh {
    const b = new MeshBuilder(17); let n = 0;
    for (let i = 0; i < path.length - 1; i++) {
      const [ax, az] = path[i], [bx, bz] = path[i + 1], l = dist2(ax, az, bx, bz), h = Math.atan2(bx - ax, bz - az);
      for (let d = 0; d < l; d += gap) { const x = ax + ((bx - ax) * d) / l, z = az + ((bz - az) * d) / l, nn = this.terrain.normal(x, z); b.push([x, this.terrain.height(x, z) + 0.025, z], [Math.atan2(nn.z * Math.cos(h) + nn.x * Math.sin(h), nn.y), h, 0]); draw(b, n++, h); b.pop(); }
    }
    const m = new THREE.Mesh(b.build(), solid); m.receiveShadow = true; this.geoms.add(m.geometry); this.group.add(m); return m;
  }
  update(dt: number, hours: number, time: number, focus: THREE.Vector3) {
    for (const f of this.fires) f.update(hours, time);
    for (const u of this.updaters) u(dt, time);
    const near = this.emitters.filter((e) => e.power > 0 && e.pos.distanceToSquared(focus) < 8100).sort((a, b) => a.pos.distanceToSquared(focus) - b.pos.distanceToSquared(focus));
    this.lights.forEach((l, i) => { const e = near[i]; if (!e) { l.intensity = 0; return; } l.position.copy(e.pos); l.color.set(e.color); l.distance = e.range; l.intensity = e.power * (1 + (Math.sin(time * 13 + i * 2) * 0.12 + Math.sin(time * 7.7 + i) * 0.1) * e.flicker); });
  }
  dispose() {
    this.disposers.forEach((d) => d()); this.terrain.dispose(); this.roof?.dispose(); this.scatter.dispose(); this.fires.slice().forEach((f) => f.dispose()); this.geoms.forEach((g) => g.dispose());
    // Whatever is still standing here goes too. A shared shape is simply uploaded again when next drawn.
    this.group.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); if (m.material instanceof THREE.MeshPhongMaterial) m.material.dispose(); });
    this.group.removeFromParent();
  }
}
/** Ready-made ground marks. */
export const MARK = {
  boots: (b: MeshBuilder, i: number) => { const x = i % 2 ? 0.1 : -0.1, c = C('#6d5c3f'); b.quad([x - 0.05, 0, 0], [x - 0.05, 0, 0.2], [x + 0.05, 0, 0.2], [x + 0.05, 0, 0], c); b.quad([x - 0.04, 0, -0.1], [x - 0.04, 0, -0.03], [x + 0.04, 0, -0.03], [x + 0.04, 0, -0.1], c); },
  paw: (size = 1, c: RGB = C('#6b5738')) => (b: MeshBuilder, i: number) => { const x = (i % 2 ? 0.14 : -0.14) * size, d = (px: number, pz: number, r: number) => { for (let k = 0; k < 5; k++) { const a = (k / 5) * 6.283, e = ((k + 1) / 5) * 6.283; b.tri([px, 0, pz], [px + Math.sin(a) * r, 0, pz + Math.cos(a) * r], [px + Math.sin(e) * r, 0, pz + Math.cos(e) * r], c); } }; d(x, 0, 0.07 * size); for (let k = -1.5; k <= 1.5; k++) d(x + k * 0.045 * size, 0.1 * size - Math.abs(k) * 0.015 * size, 0.026 * size); },
  /** The sign of the creature of the Richtersveld: three toes, far too large. */
  threeToe: (b: MeshBuilder, i: number) => { const x = i % 2 ? 0.34 : -0.34, c = C('#2e2a22'); for (let k = -1; k <= 1; k++) b.tri([x - 0.1, 0, 0.02], [x + k * 0.2, 0, 0.42 - Math.abs(k) * 0.07], [x + 0.1, 0, 0.02], c); for (let k = 0; k < 6; k++) { const a = (k / 6) * 6.283, e = ((k + 1) / 6) * 6.283; b.tri([x, 0, 0], [x + Math.sin(a) * 0.15, 0, Math.cos(a) * 0.16], [x + Math.sin(e) * 0.15, 0, Math.cos(e) * 0.16], c); } },
  drag: (b: MeshBuilder, i: number) => { const w = 0.3 + (i % 3) * 0.06, c = C('#7b6238'); b.quad([-w, 0, -0.45], [-w * 0.9, 0, 0.45], [w * 0.9, 0, 0.45], [w, 0, -0.45], c); if (i % 4 === 1) b.quad([-0.1, 0.01, -0.12], [-0.12, 0.01, 0.1], [0.1, 0.01, 0.14], [0.09, 0.01, -0.1], C('#5c1a14')); },
};
