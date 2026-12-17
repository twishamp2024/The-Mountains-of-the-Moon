import * as THREE from 'three';
import { clamp } from '../core/math';
import { hash, noise2, Rng } from '../core/rng';
import { bushMat, grassMat, solid, treeMat } from '../gen/materials';
import { grassTuft, type Species } from '../gen/plants';
import type { RGB } from '../gen/MeshBuilder';
import type { Colliders } from './Colliders';
import type { Terrain } from './Terrain';

const BIN = 32, STRIDE = 7; // x y z rot scale tint tilt

/** All placed copies of one species. Only those near the player are sent to the GPU. */
class Layer {
  readonly items: number[] = [];
  private bins = new Map<number, number[]>();
  private near: THREE.InstancedMesh; private far: THREE.InstancedMesh;
  constructor(readonly sp: Species, private nearR: number, private farR: number, group: THREE.Group, private cap = 1400) {
    const mat = sp.sway === 'tree' ? treeMat : sp.sway === 'bush' ? bushMat : solid;
    this.near = new THREE.InstancedMesh(sp.near, mat, 420); this.far = new THREE.InstancedMesh(sp.far, mat, cap);
    for (const m of [this.near, this.far]) { m.frustumCulled = false; m.count = 0; m.setColorAt(0, _c.set('#fff')); group.add(m); }
    this.near.castShadow = true; this.near.receiveShadow = true;
  }
  add(x: number, y: number, z: number, rot: number, scale: number, tint: number, tilt: number) {
    const i = this.items.length, k = Math.floor(x / BIN) * 4096 + Math.floor(z / BIN);
    this.items.push(x, y, z, rot, scale, tint, tilt);
    const b = this.bins.get(k); if (b) b.push(i); else this.bins.set(k, [i]);
  }
  /** `view` is the direction the camera looks (x, z) and the cosine of the cone to keep. Plants outside it and not close by are skipped. */
  refresh(px: number, pz: number, k: number, view: readonly [number, number, number]) {
    let n = 0, f = 0;
    const R = this.farR * k, r2 = (this.nearR * k) ** 2, R2 = R * R, b = Math.ceil(R / BIN), ci = Math.floor(px / BIN), cj = Math.floor(pz / BIN), a = this.items;
    // Rings from the centre outward, so the nearest plants win if a limit is reached.
    for (let ring = 0; ring <= b; ring++) for (let i = -ring; i <= ring; i++) for (let j = -ring; j <= ring; j++) {
      if (Math.max(Math.abs(i), Math.abs(j)) !== ring) continue;
      const bin = this.bins.get((ci + i) * 4096 + cj + j);
      if (!bin) continue;
      for (const o of bin) {
        const dx = a[o] - px, dz = a[o + 2] - pz, d = dx * dx + dz * dz;
        if (d > R2 || (d > 2500 && dx * view[0] + dz * view[1] < view[2] * Math.sqrt(d))) continue;
        const close = d < r2 && n < 420;
        if (!close && f >= this.cap) continue;
        const s = a[o + 4] * (d > R2 * 0.8 ? clamp((1 - d / R2) / 0.2, 0.05, 1) : 1), t = a[o + 5];
        _m.compose(_p.set(a[o], a[o + 1], a[o + 2]), _q.setFromEuler(_e.set(a[o + 6], a[o + 3], 0)), _s.set(s, s * (0.9 + t * 0.2), s));
        const mesh = close ? this.near : this.far, id = close ? n++ : f++;
        mesh.setMatrixAt(id, _m); mesh.setColorAt(id, _c.setRGB(0.86 + t * 0.26, 0.88 + t * 0.2, 0.84 + (1 - t) * 0.2));
      }
    }
    for (const [m, c] of [[this.near, n], [this.far, f]] as const) { m.count = c; m.visible = c > 0; m.instanceMatrix.needsUpdate = true; m.instanceColor!.needsUpdate = true; }
  }
  dispose() { this.near.dispose(); this.far.dispose(); this.sp.near.dispose(); this.sp.far.dispose(); }
}

export interface ScatterOpts {
  /** Average spacing in metres. */
  every: number;
  /** Chance (0..1) that a plant grows at a point. */
  where: (x: number, z: number, h: number, slope: number) => number;
  scale?: [number, number]; near?: number; far?: number; sink?: number; tilt?: number; solid?: boolean; seed?: number;
  area?: [number, number, number, number]; // x0 z0 x1 z1
}

/** Places and draws vegetation and rocks. */
export class Scatter {
  readonly group = new THREE.Group();
  private layers: Layer[] = [];
  private lx = 1e9; private lz = 1e9; private turn = 0; private vx = 0; private vz = 0;
  grass: Grass | null = null;
  constructor(private terrain: Terrain, private colliders: Colliders) {}

  /** Jittered-grid placement: even coverage without visible rows. */
  add(variants: Species[], o: ScatterOpts) {
    const [w, d] = this.terrain.land.size, [x0, z0, x1, z1] = o.area ?? [-w / 2 + 4, -d / 2 + 4, w / 2 - 4, d / 2 - 4], rng = new Rng((o.seed ?? 1) * 7919 + variants.length);
    const layers = variants.map((v) => { const l = new Layer(v, o.near ?? 55, o.far ?? 380, this.group); this.layers.push(l); return l; });
    for (let x = x0; x < x1; x += o.every) for (let z = z0; z < z1; z += o.every) {
      const px = x + rng.next() * o.every, pz = z + rng.next() * o.every, roll = rng.next(), s = rng.range(...(o.scale ?? [0.8, 1.25])), r = rng.next() * 6.283, t = rng.next(), v = rng.pick(layers), tl = rng.sym(o.tilt ?? 0.05);
      const h = this.terrain.height(px, pz);
      if (roll > o.where(px, pz, h, this.terrain.slope(px, pz))) continue;
      this.put(v, px, h - (o.sink ?? 0.05) * s, pz, r, s, t, tl, o.solid !== false);
    }
  }
  /** Places individual copies by hand. */
  place(sp: Species, spots: [number, number, number?, number?][], o: { far?: number; sink?: number } = {}) {
    const l = new Layer(sp, 70, o.far ?? 600, this.group, 200); this.layers.push(l);
    spots.forEach(([x, z, s = 1, r = x * 7.3 + z], i) => this.put(l, x, this.terrain.height(x, z) - (o.sink ?? 0.1) * s, z, r, s, (i * 0.37) % 1, 0, true));
  }
  private put(l: Layer, x: number, y: number, z: number, r: number, s: number, t: number, tilt: number, block: boolean) {
    l.add(x, y, z, r, s, t, tilt);
    if (block && l.sp.radius > 0) this.colliders.add({ kind: 'cyl', x, z, r: l.sp.radius * s, y0: y - 1, y1: y + l.sp.height * s });
  }
  update(px: number, pz: number, quality: number, density: number, cam?: THREE.PerspectiveCamera) {
    // Looking steeply up or down shows a wider part of the horizon, so nothing is skipped then.
    const v = cam?.getWorldDirection(_p), l = v ? Math.hypot(v.x, v.z) : 0, vx = l > 0.6 ? v!.x / l : 0, vz = l > 0.6 ? v!.z / l : 0;
    if (Math.hypot(px - this.lx, pz - this.lz) > 7 || quality !== this.turn || vx * this.vx + vz * this.vz < 0.955 && (l > 0.6 || this.vx || this.vz)) {
      this.lx = px; this.lz = pz; this.turn = quality; this.vx = vx; this.vz = vz;
      const half = cam ? Math.atan(Math.tan((cam.fov * Math.PI) / 360) * cam.aspect) + 0.42 : Math.PI, cone = [vx, vz, l > 0.6 ? Math.cos(Math.min(half, 3.1)) : -2] as const; for (const k of this.layers) k.refresh(px, pz, quality, cone);
    }
    this.grass?.update(px, pz, density);
  }
  force() { this.lx = 1e9; this.grass?.force(); }
  get count() { return this.layers.reduce((s, l) => s + l.items.length / STRIDE, 0); }
  dispose() { this.layers.forEach((l) => l.dispose()); this.grass?.dispose(); }
}

export interface GrassRule { density: number; height: number; color: RGB }
/** A patch of grass that follows the player. Each tuft's place is fixed, so grass never appears to slide. */
export class Grass {
  readonly mesh: THREE.InstancedMesh;
  /** Floors and tents: places where nothing grows. */
  avoid: readonly [number, number, number][] = [];
  private lx = 1e9; private lz = 1e9; private ld = 0;
  constructor(private terrain: Terrain, private rule: (x: number, z: number, h: number, slope: number) => GrassRule | null, private radius = 46, private gap = 0.6, tall = true) {
    this.mesh = new THREE.InstancedMesh(grassTuft(tall), grassMat, Math.ceil((Math.PI * radius * radius) / (gap * gap)));
    this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.count = 0; this.mesh.setColorAt(0, _c.set('#fff'));
  }
  force() { this.lx = 1e9; }
  update(px: number, pz: number, density: number) {
    if (Math.hypot(px - this.lx, pz - this.lz) < 4 && density === this.ld) return;
    this.lx = px; this.lz = pz; this.ld = density;
    const g = this.gap / Math.sqrt(density), r = this.radius, i0 = Math.floor((px - r) / g), i1 = Math.ceil((px + r) / g), j0 = Math.floor((pz - r) / g), j1 = Math.ceil((pz + r) / g);
    let n = 0; const max = this.mesh.instanceMatrix.count;
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const a = hash(i, j, 3), b = hash(i, j, 4), x = (i + a) * g, z = (j + b) * g, d = Math.hypot(x - px, z - pz);
      if (d > r || n >= max) continue;
      const h = this.terrain.height(x, z), rule = this.rule(x, z, h, this.terrain.slope(x, z));
      const c = hash(i, j, 5);
      if (this.avoid.some(([ax, az, ar]) => Math.abs(ax - x) < ar && Math.abs(az - z) < ar)) continue;
      if (!rule || c > rule.density * (0.55 + noise2(x * 0.06, z * 0.06, 9) * 0.6 + 0.25)) continue;
      const s = rule.height * (0.7 + a * 0.6) * clamp((r - d) / 9, 0.05, 1);
      _m.compose(_p.set(x, h - 0.04, z), _q.setFromEuler(_e.set(0, b * 6.283, 0)), _s.set(0.75 + rule.height * 0.45, s, 0.75 + rule.height * 0.45));
      this.mesh.setMatrixAt(n, _m); const k = 0.82 + c * 0.4; this.mesh.setColorAt(n++, _c.setRGB(rule.color[0] * k, rule.color[1] * k, rule.color[2] * k));
    }
    this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor!.needsUpdate = true;
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.dispose(); }
}
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _c = new THREE.Color();
