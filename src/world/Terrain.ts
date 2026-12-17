import * as THREE from 'three';
import { clamp } from '../core/math';
import { hash } from '../core/rng';
import { solid } from '../gen/materials';
import type { LandShape, Surface } from './types';

const CHUNK = 20; // cells per chunk side

/** Baked heightfield with three detail levels per chunk. The same triangles are drawn and walked on. */
export class Terrain {
  readonly group = new THREE.Group();
  readonly nx: number; readonly nz: number;
  readonly data: Float32Array;
  private lods: THREE.LOD[] = [];
  private x0: number; private z0: number;

  /** A roof is the same kind of surface seen from below, so its triangles face down. */
  constructor(readonly land: LandShape, private roof = false) {
    this.nx = Math.round(land.size[0] / land.cell) + 1;
    this.nz = Math.round(land.size[1] / land.cell) + 1;
    this.x0 = -land.size[0] / 2; this.z0 = -land.size[1] / 2;
    this.data = new Float32Array(this.nx * this.nz);
  }
  /** Bakes heights and builds meshes in slices so the loading screen can update. */
  async build(progress: (k: number) => void, view = 1) {
    let last = performance.now();
    const breathe = async (k: number) => {
      if (performance.now() - last > 24) { progress(k); await yieldFrame(); last = performance.now(); }
    };
    for (let j = 0; j < this.nz; j++) {
      this.bakeRow(j);
      await breathe((j / this.nz) * 0.6);
    }
    const cx = Math.ceil((this.nx - 1) / CHUNK), cz = Math.ceil((this.nz - 1) / CHUNK);
    for (let j = 0; j < cz; j++) for (let i = 0; i < cx; i++) {
      const lod = new THREE.LOD(), size = CHUNK * this.land.cell;
      const px = this.x0 + (i + 0.5) * size, pz = this.z0 + (j + 0.5) * size, py = this.height(px, pz);
      lod.position.set(px, py, pz);
      (this.land.solid ? [[1, 0]] : [[1, 0], [2, size * 2.2 * view], [5, size * 5 * view]]).forEach(([step, dist]) => {
        const m = new THREE.Mesh(this.chunk(i * CHUNK, j * CHUNK, step, px, py, pz), solid);
        m.receiveShadow = step === 1; m.castShadow = step === 1; m.matrixAutoUpdate = false;
        lod.addLevel(m, dist, 0.08);
      });
      lod.updateMatrix(); lod.matrixAutoUpdate = false;
      this.lods.push(lod); this.group.add(lod);
      await breathe(0.6 + ((j * cx + i) / (cx * cz)) * 0.4);
    }
    progress(1);
  }
  bakeRow(j: number) {
    const { cell } = this.land;
    for (let i = 0; i < this.nx; i++) this.data[j * this.nx + i] = this.land.height(this.x0 + i * cell, this.z0 + j * cell);
  }
  private at(i: number, j: number) { return this.data[clamp(j, 0, this.nz - 1) * this.nx + clamp(i, 0, this.nx - 1)]; }

  private chunk(ci: number, cj: number, step: number, ox: number, oy: number, oz: number): THREE.BufferGeometry {
    const { cell } = this.land, pos: number[] = [], col: number[] = [], shut = (p: number[]) => this.land.solid!(p[0] + ox, p[2] + oz);
    const P = (i: number, j: number) => [this.x0 + i * cell - ox, this.at(i, j) - oy, this.z0 + j * cell - oz];
    const tri = (a: number[], b: number[], c: number[]) => {
      if (this.land.solid && ((shut(a) && shut(b) && shut(c)) || Math.max(a[1], b[1], c[1]) + oy > 200)) return;
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      const ny = uz * vx - ux * vz, nx = uy * vz - uz * vy, nz = ux * vy - uy * vx;
      const slope = Math.acos(clamp(ny / Math.hypot(nx, ny, nz), -1, 1));
      const x = (a[0] + b[0] + c[0]) / 3 + ox, y = (a[1] + b[1] + c[1]) / 3 + oy, z = (a[2] + b[2] + c[2]) / 3 + oz;
      const k = 0.94 + hash(Math.round(x * 3), Math.round(z * 3)) * 0.12, cc = this.land.color(x, z, y, slope);
      if (this.roof) pos.push(...a, ...c, ...b); else pos.push(...a, ...b, ...c);
      for (let n = 0; n < 3; n++) col.push(cc[0] * k, cc[1] * k, cc[2] * k);
    };
    const i1 = Math.min(ci + CHUNK, this.nx - 1), j1 = Math.min(cj + CHUNK, this.nz - 1);
    for (let j = cj; j < j1; j += step) for (let i = ci; i < i1; i += step) {
      const ie = Math.min(i + step, i1), je = Math.min(j + step, j1);
      const a = P(i, j), b = P(ie, j), c = P(i, je), d = P(ie, je);
      tri(a, c, b); tri(b, c, d);
      if (!this.land.solid && (step > 1 || i === ci || j === cj || ie === i1 || je === j1)) {
        // Skirts hide the cracks between neighbouring detail levels.
        const drop = step * cell * 0.9, low = (p: number[]) => [p[0], p[1] - drop, p[2]];
        const skirt = (p: number[], q: number[]) => {
          const x = (p[0] + q[0]) / 2 + ox, z = (p[2] + q[2]) / 2 + oz, cc = this.land.color(x, z, p[1] + oy, 0.2);
          pos.push(...p, ...low(p), ...q, ...q, ...low(p), ...low(q));
          for (let n = 0; n < 6; n++) col.push(...cc);
        };
        if (i === ci) skirt(a, c); if (ie === i1) skirt(d, b); if (j === cj) skirt(b, a); if (je === j1) skirt(c, d);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }

  /** Height of the drawn surface, using the same triangle split as the mesh. */
  height(x: number, z: number): number {
    const { cell } = this.land, fx = (x - this.x0) / cell, fz = (z - this.z0) / cell;
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    const b = this.at(i + 1, j), c = this.at(i, j + 1);
    if (u + v < 1) { const a = this.at(i, j); return a + (b - a) * u + (c - a) * v; }
    const d = this.at(i + 1, j + 1);
    return d + (c - d) * (1 - u) + (b - d) * (1 - v);
  }
  normal(x: number, z: number, out = new THREE.Vector3(), e = 0.6): THREE.Vector3 {
    return out.set(this.height(x - e, z) - this.height(x + e, z), 2 * e, this.height(x, z - e) - this.height(x, z + e)).normalize();
  }
  slope(x: number, z: number) { return Math.acos(clamp(this.normal(x, z, _n, 1.2).y, -1, 1)); }
  surface(x: number, z: number): Surface { return this.land.surface(x, z, this.height(x, z), this.slope(x, z)); }
  inBounds(x: number, z: number, margin = 12) { return Math.abs(x) < this.land.size[0] / 2 - margin && Math.abs(z) < this.land.size[1] / 2 - margin; }
  update(cam: THREE.Camera) { for (const l of this.lods) l.update(cam); }
  dispose() { this.group.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); this.lods.length = 0; }
}
const _n = new THREE.Vector3();
/** Lets the browser paint. Message channels are not slowed down in background tabs, unlike timers. */
function yieldFrame() { return new Promise<void>((r) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); }); }
