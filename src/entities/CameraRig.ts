import * as THREE from 'three';
import { clamp, damp, lerp } from '../core/math';
import type { World } from '../world/World';
import type { Player } from './Player';
import { C, MeshBuilder } from '../gen/MeshBuilder';
import { rifle, torchProp } from '../gen/props';
import { glow, solid } from '../gen/materials';

/** Switchable first- and third-person camera. It only looks: it never changes the player's state. */
export class CameraRig {
  readonly cam = new THREE.PerspectiveCamera(70, 1, 0.08, 2400);
  third = true;
  distance = 3.6;
  fov = 70; bob = true;
  /** 0 first person, 1 third person. Moves smoothly when the view changes. */
  blend = 1;
  /** Zoom of the rifle sights or field glass. */
  zoom = 1;
  shake = 0;
  /** A fixed shot used by story moments: camera position and what it looks at. */
  shot: { from: THREE.Vector3; to: THREE.Vector3; ease: number } | null = null;
  /** Height of the floor the player stands on, so boards and platforms count as ground for the camera. */
  private feet = 0; private room = 3.6; private t = 0;
  private eye = new THREE.Vector3(); private look = new THREE.Vector3(); private started = false;
  readonly hands = new THREE.Group();
  private gun: THREE.Group; private lamp: THREE.Group; private sway = { x: 0, y: 0 }; private recoil = 0;

  constructor() {
    const arm = (s: number) => { const b = new MeshBuilder(2); b.loft([{ p: [s * 0.02, -0.1, 0.46], rx: 0.055 }, { p: [0, -0.03, 0.14], rx: 0.046 }], { segs: 6, color: C('#d3c39a') }); b.loft([{ p: [0, -0.034, 0.16], rx: 0.04 }, { p: [0, -0.012, 0.02], rx: 0.03 }], { segs: 6, color: C('#9a6440') }); b.box([0, -0.005, -0.04], [0.06, 0.042, 0.1], C('#9a6440')); return new THREE.Mesh(b.build(), solid); };
    this.gun = new THREE.Group(); const g = new THREE.Mesh(rifle().geo, solid); g.rotation.y = Math.PI; this.gun.add(g);
    const r = arm(1), l = arm(-1); r.position.set(0.02, -0.055, 0.12); l.position.set(-0.02, -0.05, -0.28); l.rotation.y = -0.45; l.scale.setScalar(0.95); this.gun.add(r, l);
    this.lamp = new THREE.Group(); const t = torchProp(), tm = new THREE.Mesh(t.geo, solid); tm.rotation.y = Math.PI; tm.add(new THREE.Mesh(t.glow!, glow)); this.lamp.add(tm, arm(1));
    this.hands.add(this.gun, this.lamp); this.cam.add(this.hands);
    this.cam.rotation.order = 'YXZ';
  }
  toggle() { this.third = !this.third; }
  kick() { this.recoil = 1; this.shake = Math.max(this.shake, 0.4); }
  snap() { this.started = false; this.blend = this.third ? 1 : 0; this.room = this.distance; }

  update(dt: number, p: Player, w: World, wheel: number) {
    this.t += dt; this.feet = p.pos.y;
    if (this.third && wheel) this.distance = clamp(this.distance + wheel * 0.45, 1.8, 7.5);
    this.blend = this.started ? damp(this.blend, this.third ? 1 : 0, 8, dt) : this.third ? 1 : 0;
    if (Math.abs(this.blend - (this.third ? 1 : 0)) < 0.004) this.blend = this.third ? 1 : 0;
    this.zoom = damp(this.zoom, this.wantZoom, 10, dt); this.recoil = damp(this.recoil, 0, 9, dt); this.shake = damp(this.shake, 0, 2.2, dt);

    const walk = p.mode === 'walk' ? clamp(p.speed / 4) : 0, bob = this.bob ? walk : 0;
    const eye = _a.set(p.pos.x, p.pos.y + p.eye + Math.abs(Math.sin(p.phase)) * 0.045 * bob * (1 - this.blend), p.pos.z);
    if (p.mode === 'swim') eye.y = p.pos.y + 1.45;
    // Small vertical smoothing keeps steps and rough ground comfortable.
    if (!this.started || eye.distanceTo(this.eye) > 4) this.eye.copy(eye); else { this.eye.x = eye.x; this.eye.z = eye.z; this.eye.y = damp(this.eye.y, eye.y, 16, dt); }
    const aim = this.third && p.hold === 'aim' ? 1 : 0, fwd = _f.set(-Math.sin(p.yaw) * Math.cos(p.pitch), Math.sin(p.pitch), -Math.cos(p.yaw) * Math.cos(p.pitch)), right = _r.set(Math.cos(p.yaw), 0, -Math.sin(p.yaw));
    const want = aim ? Math.min(this.distance, 1.7) : this.distance, side = aim ? 0.5 : 0.28;

    const pivot = _p.copy(this.eye).addScaledVector(right, side * this.blend); pivot.y += 0.12 * this.blend;
    if (this.blend > 0) {
      if (this.blocked(w, pivot)) pivot.copy(this.eye);
      const free = this.clear(w, pivot, fwd, want);
      // Pull in at once when something is in the way, ease back out afterwards.
      this.room = free < this.room ? free : damp(this.room, free, 4, dt);
      pivot.addScaledVector(fwd, -this.room * this.blend);
      const g = w.floor(pivot.x, pivot.z, this.feet) + 0.22; if (pivot.y < g) pivot.y = g;
      if (w.ceiling) pivot.y = Math.min(pivot.y, w.ceiling(pivot.x, pivot.z) - 0.18);
    } else this.room = Math.min(this.room, 1.2);

    if (this.shot) { const k = this.started ? 1 - Math.exp(-this.shot.ease * dt) : 1; this.cam.position.lerp(this.shot.from, k); this.look.lerp(this.shot.to, k); this.cam.up.set(0, 1, 0); this.cam.lookAt(this.look); }
    else {
      this.cam.position.copy(pivot); this.look.copy(pivot).addScaledVector(fwd, 8);
      this.cam.rotation.set(p.pitch, p.yaw, bob * Math.sin(p.phase) * 0.004 * (1 - this.blend));
    }
    if (this.shake > 0.005) { this.cam.position.x += Math.sin(this.t * 47) * 0.05 * this.shake; this.cam.position.y += Math.sin(this.t * 53) * 0.05 * this.shake; this.cam.rotation.z += Math.sin(this.t * 41) * 0.014 * this.shake; }
    const fov = lerp(this.fov, this.fov + 5, p.sprinting ? 1 : 0) / this.zoom; if (Math.abs(this.cam.fov - fov) > 0.05) { this.cam.fov = damp(this.cam.fov, fov, 12, dt); this.cam.updateProjectionMatrix(); }

    // The body hides when the camera is inside it.
    p.rig.group.visible = !!this.shot || (this.blend > 0.2 && this.cam.position.distanceTo(this.eye) > 0.55);
    this.hands.visible = !this.shot && this.blend < 0.2 && !p.pose && this.zoom < 2.2;
    this.gun.visible = p.hold === 'rifle' || p.hold === 'aim'; this.lamp.visible = p.hold === 'torch';
    const bx = Math.sin(p.phase) * 0.012 * walk, by = Math.abs(Math.cos(p.phase)) * 0.012 * walk, a = p.hold === 'aim' ? 1 : 0; this.sway.x = damp(this.sway.x, a, 12, dt);
    const k = this.sway.x; this.gun.position.set(lerp(0.17, 0, k) + bx * (1 - k), lerp(-0.2, -0.062, k) - by * (1 - k), lerp(-0.42, -0.3, k) + this.recoil * 0.09); this.gun.rotation.set(lerp(0.06, 0, k) + this.recoil * 0.12, lerp(0.12, 0, k), 0);
    this.lamp.position.set(0.22 + bx, -0.2 - by, -0.42); this.lamp.rotation.set(0.1, 0.05, 0);
    this.started = true;
  }
  wantZoom = 1;
  private blocked(w: World, p: THREE.Vector3) { return p.y < w.floor(p.x, p.z, this.feet) + 0.15 || w.colliders.hits(p.x, p.y, p.z, 0.15) || (!!w.ceiling && p.y > w.ceiling(p.x, p.z) - 0.15); }
  /** Free distance behind the pivot. */
  private clear(w: World, from: THREE.Vector3, fwd: THREE.Vector3, max: number) {
    for (let d = 0.2; d <= max; d += 0.14) { _q.copy(from).addScaledVector(fwd, -d); if (this.blocked(w, _q)) return Math.max(0.15, d - 0.25); }
    return max;
  }
}
const _a = new THREE.Vector3(), _f = new THREE.Vector3(), _r = new THREE.Vector3(), _p = new THREE.Vector3(), _q = new THREE.Vector3();
