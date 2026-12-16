import * as THREE from 'three';
import { clamp, dampAngle, dist2, headingTo, wrapAngle } from '../core/math';
import { B, buildPerson, posePerson, type Look, type Motion } from '../gen/people';
import { rifle } from '../gen/props';
import { solid } from '../gen/materials';
import type { World } from '../world/World';
import { steer, type Mover } from './steer';

export type Task = { kind: 'stay' } | { kind: 'go'; x: number; z: number; speed: number; done?: () => void } |
  { kind: 'follow'; gap: number } | { kind: 'lead'; path: [number, number][]; i: number; wait: number; speed: number; done?: () => void };

/** A character other than Shankar. */
export class Person implements Mover {
  x = 0; y = 0; z = 0; heading = 0; speed = 0; radius = 0.3; height = 1.7;
  task: Task = { kind: 'stay' };
  pose: Motion['mode'] = 'stand';
  talking = 0; armed = false; aiming = false; lookAtPlayer = true; hidden = false;
  readonly rig; private phase = Math.random() * 6; private gun: THREE.Mesh | null = null; private stuck = 0; private seed = Math.random() * 9;
  constructor(readonly id: string, readonly name: string, look: Look) { this.rig = buildPerson(look); }
  put(x: number, z: number, heading: number, w: World, y?: number) { this.x = x; this.z = z; this.y = y ?? w.floor(x, z, w.y(x, z) + 1, 0.8); this.heading = heading; this.speed = 0; this.task = { kind: 'stay' }; this.pose = 'stand'; if (!this.rig.group.parent) w.group.add(this.rig.group); return this; }
  arm() { if (!this.gun) { this.gun = new THREE.Mesh(rifle().geo, solid); this.gun.castShadow = true; this.rig.attach(B.chest, this.gun); } this.armed = true; return this; }
  go(x: number, z: number, speed = 1.7) { return new Promise<void>((done) => { this.pose = 'stand'; this.task = { kind: 'go', x, z, speed, done }; }); }
  follow(gap = 3) { this.pose = 'stand'; this.task = { kind: 'follow', gap }; }
  /** Walks a route and waits whenever the player falls behind. */
  lead(path: [number, number][], speed = 2.6, wait = 14) { return new Promise<void>((done) => { this.pose = 'stand'; this.task = { kind: 'lead', path, i: 0, wait, speed, done }; }); }
  stay(pose: Motion['mode'] = 'stand') { this.task = { kind: 'stay' }; this.pose = pose; }
  face(x: number, z: number) { this.heading = headingTo(this.x, this.z, x, z); }

  update(dt: number, time: number, w: World, px: number, pz: number, pspeed: number) {
    const t = this.task, pd = dist2(this.x, this.z, px, pz);
    let moving = false;
    if (t.kind === 'go') { moving = true; if (steer(this, w, t.x, t.z, t.speed, dt, { climb: 1.5 }) < 0.5) { this.task = { kind: 'stay' }; t.done?.(); } else if (this.jammed(dt)) { if (pd > 30) { this.x = t.x; this.z = t.z; } else this.nudge(w, t.x, t.z); } }
    else if (t.kind === 'follow') {
      if (pd > t.gap || (this.speed > 0.3 && pd > t.gap * 0.7)) { moving = true; steer(this, w, px, pz, pd > 9 ? 5.2 : pd > 5 ? Math.max(3.2, pspeed) : Math.max(1.3, Math.min(3.4, pspeed * 0.95)), dt, { climb: 2.5, swims: true }); if (this.jammed(dt)) this.nudge(w, px, pz); }
      if (pd > 42) { const h = headingTo(px, pz, this.x, this.z); this.x = px + Math.sin(h) * 16; this.z = pz + Math.cos(h) * 16; this.y = w.floor(this.x, this.z, w.y(this.x, this.z) + 1); }
    } else if (t.kind === 'lead') {
      const [gx, gz] = t.path[t.i], ahead = dist2(px, pz, gx, gz) < dist2(this.x, this.z, gx, gz);
      if (pd < t.wait || ahead) { moving = true; if (steer(this, w, gx, gz, pd < 3.5 && !ahead ? t.speed * 1.15 : t.speed, dt, { climb: 2.5, swims: true }) < 1.6 && ++t.i >= t.path.length) { this.task = { kind: 'stay' }; t.done?.(); } else if (this.jammed(dt)) this.nudge(w, gx, gz); }
      else if (pd > 70) { const h = headingTo(px, pz, gx, gz); this.x = px + Math.sin(h) * 12; this.z = pz + Math.cos(h) * 12; this.y = w.y(this.x, this.z); }
    }
    if (!moving) { this.speed *= Math.exp(-8 * dt); if (this.pose !== 'lie') this.y += (w.floor(this.x, this.z, this.y, 0.7) - this.y) * (1 - Math.exp(-12 * dt)); w.colliders.resolve(this, this.y, 1.7, 0.25, 0.6); }
    const to = headingTo(this.x, this.z, px, pz), rel = wrapAngle(to - this.heading), look = this.lookAtPlayer && pd < 9 && this.pose !== 'lie';
    if (look && !moving && this.pose === 'stand' && Math.abs(rel) > (this.talking > 0 ? 0.3 : 1.2)) this.heading = dampAngle(this.heading, to, 3.5, dt);
    this.talking = Math.max(0, this.talking - dt);
    this.phase += this.speed * (this.speed > 2.6 ? 2.2 : 3) * dt;
    if (pd > 170) { this.rig.group.visible = false; return; }
    this.rig.group.visible = !this.hidden;
    const still = this.speed < 0.15;
    posePerson(this.rig, { mode: still ? this.pose : 'stand', speed: this.speed, phase: this.phase, time, hold: this.aiming ? 'aim' : 'none', talk: this.talking > 0 && still && this.pose !== 'lie', lookYaw: look ? clamp(rel, -1.1, 1.1) : 0, seed: this.seed });
    this.rig.apply(dt, 10); this.rig.group.position.set(this.x, this.y, this.z); this.rig.group.rotation.y = this.heading;
    if (this.gun) { this.gun.visible = this.armed && this.pose !== 'lie'; if (this.aiming) { this.gun.position.set(-0.1, 0.2, 0.22); this.gun.rotation.set(0, 0, 0); } else { this.gun.position.set(0.06, 0.12, -0.19); this.gun.rotation.set(-1.35, 0.5, 0.15); } }
  }
  private jammed(dt: number) { this.stuck = this.speed < 0.35 ? this.stuck + dt : Math.max(0, this.stuck - dt * 2); return this.stuck > 1.4; }
  private nudge(w: World, x: number, z: number) { const h = headingTo(this.x, this.z, x, z); this.x += Math.sin(h) * 1.4; this.z += Math.cos(h) * 1.4; this.y = w.floor(this.x, this.z, w.y(this.x, this.z) + 0.6); this.stuck = 0; }
  dispose() { this.gun?.geometry.dispose(); this.rig.dispose(); }
}
