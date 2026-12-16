import * as THREE from 'three';
import type { V3 } from '../core/math';
import { solid } from './materials';

/** A skinned low-poly body whose pose is computed every frame and eased between states. */
export class Rig {
  readonly group = new THREE.Group();
  readonly mesh: THREE.SkinnedMesh;
  readonly bones: THREE.Bone[] = [];
  /** Target rotation per bone, written by the pose functions. */
  readonly target: Float32Array;
  private cur: Float32Array;
  /** Body offset and tilt, eased like the bones. */
  readonly off = { y: 0, z: 0, pitch: 0, roll: 0 };
  private rest: THREE.Vector3[];

  constructor(geo: THREE.BufferGeometry, joints: { p: V3; parent: number }[], mat: THREE.Material = solid) {
    joints.forEach((j, i) => {
      const b = new THREE.Bone(), par = j.parent >= 0 ? joints[j.parent].p : ([0, 0, 0] as V3);
      b.position.set(j.p[0] - par[0], j.p[1] - par[1], j.p[2] - par[2]);
      if (j.parent >= 0) this.bones[j.parent].add(b);
      this.bones[i] = b;
    });
    this.mesh = new THREE.SkinnedMesh(geo, mat);
    this.mesh.add(this.bones[0]);
    this.mesh.bind(new THREE.Skeleton(this.bones));
    this.mesh.castShadow = true; this.mesh.receiveShadow = true; this.mesh.frustumCulled = false;
    this.group.add(this.mesh);
    this.target = new Float32Array(joints.length * 3); this.cur = new Float32Array(joints.length * 3);
    this.rest = this.bones.map((b) => b.position.clone());
  }
  set(bone: number, x: number, y = 0, z = 0) { this.target[bone * 3] = x; this.target[bone * 3 + 1] = y; this.target[bone * 3 + 2] = z; }
  reset() { this.target.fill(0); this.off.y = this.off.z = this.off.pitch = this.off.roll = 0; }
  private oy = 0; private oz = 0; private op = 0; private or = 0;
  apply(dt: number, rate = 14) {
    const k = dt <= 0 ? 1 : 1 - Math.exp(-rate * dt), c = this.cur, t = this.target;
    for (let i = 0; i < c.length; i++) c[i] += (t[i] - c[i]) * k;
    this.oy += (this.off.y - this.oy) * k; this.oz += (this.off.z - this.oz) * k; this.op += (this.off.pitch - this.op) * k; this.or += (this.off.roll - this.or) * k;
    this.bones.forEach((b, i) => b.rotation.set(c[i * 3], c[i * 3 + 1], c[i * 3 + 2]));
    const r = this.bones[0], p = this.rest[0];
    r.position.set(p.x, p.y + this.oy, p.z + this.oz); r.rotation.x += this.op; r.rotation.z += this.or;
  }
  attach(bone: number, o: THREE.Object3D, p: V3 = [0, 0, 0], rot: V3 = [0, 0, 0]) { o.position.set(...p); o.rotation.set(...rot); this.bones[bone].add(o); }
  dispose() { this.mesh.geometry.dispose(); this.mesh.skeleton.dispose(); this.group.removeFromParent(); }
}
