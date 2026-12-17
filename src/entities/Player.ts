import * as THREE from 'three';
import { MOVE } from '../core/config';
import { clamp, damp, dampAngle } from '../core/math';
import type { World } from '../world/World';
import type { Surface } from '../world/types';
import { B, buildPerson, posePerson, type Hold, type Look, type Motion } from '../gen/people';
import { rifle, torchProp } from '../gen/props';
import { glow, solid } from '../gen/materials';

export const SHANKAR: Look = { skin: '#9a6440', hair: '#14100e', shirt: '#d3c39a', trousers: '#8f7b52', hat: 'topi', hatColor: '#d6c79c', satchel: true, height: 1.75 };
export interface Wish { x: number; z: number; sprint: boolean; walk: boolean; crouch: boolean; jump: boolean; jumpHeld: boolean }
/** Limits that come from the player's condition. */
export interface Ability { speed: number; sprint: boolean; climb: boolean; limp: number }
export type Mode = 'walk' | 'air' | 'swim' | 'climb';

/** Shankar's body: how he moves through the world, and the figure seen in third person. */
export class Player {
  readonly pos = new THREE.Vector3();
  readonly vel = new THREE.Vector3();
  /** View direction. yaw 0 looks north (-z); pitch is positive upward. */
  yaw = 0; pitch = 0;
  /** Direction the body faces. */
  facing = Math.PI;
  mode: Mode = 'walk';
  crouching = false; sprinting = false;
  locked = false;
  /** Standing on something that moves, which sets the position itself. */
  carried = false;
  /** Overrides the animation during story moments. */
  pose: Motion['mode'] | null = null;
  hold: Hold = 'none';
  speed = 0; phase = 0; slope = 0; depth = 0;
  eye = MOVE.eye;
  onStep: ((s: Surface, loud: number) => void) | null = null;
  onLand: ((speed: number) => void) | null = null;
  onSplash: (() => void) | null = null;
  readonly rig = buildPerson(SHANKAR);
  private gun = new THREE.Mesh(rifle().geo, solid); private lamp = new THREE.Mesh(torchProp().geo, solid); private lampGlow = new THREE.Mesh(torchProp().glow!, glow);
  hasRifle = false;
  private fallFrom = 0; private lastStep = 0; private grace = 0; private air = 0;

  constructor() {
    this.gun.castShadow = true; this.rig.attach(B.chest, this.gun, [0.05, 0.12, -0.17], [0, 0, 0]);
    this.rig.attach(B.handR, this.lamp, [0, -0.08, 0.02], [Math.PI / 2, 0, 0]); this.lamp.add(this.lampGlow);
  }
  teleport(x: number, z: number, heading: number, w: World, y?: number) {
    this.pos.set(x, y ?? w.floor(x, z, w.y(x, z) + 1.2, 0.8), z); this.vel.set(0, 0, 0);
    this.facing = heading; this.yaw = heading + Math.PI; this.pitch = 0; this.mode = 'walk'; this.fallFrom = this.pos.y; this.air = 0;
  }
  get height() { return this.crouching ? 1.15 : MOVE.height; }
  get forward() { return new THREE.Vector3(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch)); }

  update(dt: number, wish: Wish, w: World, can: Ability) {
    if (this.carried) { this.vel.set(0, 0, 0); this.speed = this.depth = this.slope = 0; this.mode = 'walk'; this.sprinting = this.crouching = false; this.fallFrom = this.pos.y; this.eye = damp(this.eye, this.pose === 'sit' ? 0.85 : MOVE.eye, 9, dt); return; }
    if (this.locked) wish = { x: 0, z: 0, sprint: false, walk: false, crouch: this.crouching, jump: false, jumpHeld: false };
    const p = this.pos, len = Math.hypot(wish.x, wish.z), want = len > 0.01;
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), dx = want ? (wish.x * c + wish.z * s) / Math.max(1, len) : 0, dz = want ? (-wish.x * s + wish.z * c) / Math.max(1, len) : 0;
    const ground = w.floor(p.x, p.z, p.y), water = w.water(p.x, p.z), onLand = ground - w.y(p.x, p.z) < 0.05;
    this.depth = water ? water.body.level - Math.max(ground, w.y(p.x, p.z)) : 0;
    const nrm = w.terrain.normal(p.x, p.z, _n), slope = onLand ? Math.acos(clamp(nrm.y, -1, 1)) : 0; this.slope = slope;
    const down = _d.set(nrm.x, 0, nrm.z).normalize(), up = -(dx * down.x + dz * down.z);

    this.crouching = wish.crouch && this.mode === 'walk';
    if (!this.crouching && w.ceiling && w.ceiling(p.x, p.z) - p.y < 1.75) this.crouching = true;

    // Choose a way of moving.
    if (this.depth > 1.22 && p.y < water!.body.level - 1.1) { if (this.mode !== 'swim') { this.onSplash?.(); this.mode = 'swim'; } }
    else if (this.mode === 'swim') this.mode = 'walk';
    this.grace = Math.max(0, this.grace - dt);
    const grounded = p.y <= ground + 0.06;
    if (this.mode !== 'swim' && this.mode !== 'air' && grounded && slope > MOVE.slide && onLand) this.mode = can.climb && slope < MOVE.climbMax ? 'climb' : 'walk';
    else if (this.mode === 'climb') this.mode = 'walk';

    let max: number = MOVE.run;
    this.sprinting = wish.sprint && want && can.sprint && !this.crouching && this.mode === 'walk' && this.depth < 0.6;
    if (wish.walk) max = MOVE.walk; if (this.sprinting) max = MOVE.sprint; if (this.crouching) max = MOVE.crouch;
    max *= can.speed * (1 - clamp(this.depth / 1.6) * 0.55);
    if (this.mode === 'walk' && slope > 0.25) max *= 1 - clamp(up) * clamp((slope - 0.25) / 0.6) * 0.55;
    let vx = dx * max * Math.min(1, len), vz = dz * max * Math.min(1, len), accel = MOVE.accel;

    if (this.mode === 'swim') { vx = dx * MOVE.swim * can.speed; vz = dz * MOVE.swim * can.speed; accel = 3.5; }
    if (this.mode === 'climb') { const k = MOVE.climb * can.speed * (1 - Math.abs(up) * (1 - Math.cos(slope)) * 0.9); vx = dx * k; vz = dz * k; accel = 16; }
    if (this.mode === 'air') accel = 1.6;
    this.vel.x = damp(this.vel.x, vx, accel, dt); this.vel.z = damp(this.vel.z, vz, accel, dt);
    // Too steep to stand on and not climbing: slide.
    if (this.mode === 'walk' && slope > MOVE.slide && onLand && grounded) { this.vel.x = damp(this.vel.x, down.x * 5, 5, dt); this.vel.z = damp(this.vel.z, down.z * 5, 5, dt); }

    if (wish.jump && grounded && this.mode === 'walk' && slope < MOVE.slide && !this.crouching) { this.vel.y = MOVE.jump; this.mode = 'air'; this.fallFrom = p.y; this.grace = 0.15; this.air = 0; }

    const steps = Math.ceil(Math.max(1, (Math.hypot(this.vel.x, this.vel.z) * dt) / 0.25));
    for (let i = 0; i < steps; i++) {
      const nx = p.x + (this.vel.x * dt) / steps, nz = p.z + (this.vel.z * dt) / steps, rise = w.floor(nx, nz, p.y) - p.y, run = Math.hypot(nx - p.x, nz - p.z);
      const roof = w.ceiling ? w.ceiling(nx, nz) - Math.max(p.y, w.y(nx, nz)) < 1.15 : false;
      if (roof || (run > 1e-5 && rise > 0.02 && this.mode !== 'swim' && rise / run > Math.tan(MOVE.climbMax) && w.y(nx, nz) > p.y + 0.05)) {
        // Blocked by rock: slide along it.
        const n2 = w.terrain.normal(nx, nz, _m), l = Math.hypot(n2.x, n2.z) || 1, ax = n2.x / l, az = n2.z / l, vn = this.vel.x * ax + this.vel.z * az;
        if (vn < 0) { this.vel.x -= ax * vn; this.vel.z -= az * vn; } p.x += ax * 0.01; p.z += az * 0.01;
      } else { p.x = nx; p.z = nz; }
      w.colliders.resolve(p, p.y, this.height, MOVE.radius, MOVE.step);
    }
    if (!w.terrain.inBounds(p.x, p.z, 8)) { const [W, D] = w.land.size; p.x = clamp(p.x, -W / 2 + 8, W / 2 - 8); p.z = clamp(p.z, -D / 2 + 8, D / 2 - 8); }

    const g = w.floor(p.x, p.z, p.y);
    if (this.mode === 'swim') { const lvl = water ? water.body.level - 1.27 : g; p.y = Math.max(g, damp(p.y, lvl + Math.sin(this.phase) * 0.04, 4, dt)); this.vel.y = 0; this.fallFrom = p.y; }
    else if (this.mode === 'air') {
      this.vel.y -= MOVE.gravity * dt; p.y += this.vel.y * dt; this.air += dt; this.fallFrom = Math.max(this.fallFrom, p.y);
      if (w.ceiling && p.y + this.height > w.ceiling(p.x, p.z)) { p.y = w.ceiling(p.x, p.z) - this.height; this.vel.y = Math.min(0, this.vel.y); }
      if (p.y <= g && this.grace <= 0) { p.y = g; const drop = this.fallFrom - g; this.vel.y = 0; this.mode = 'walk'; if (this.air > 0.2) this.onLand?.(this.depth > 1 ? 0 : drop); }
    } else if (p.y > g + 0.42) { this.mode = 'air'; this.vel.y = 0; this.fallFrom = p.y; this.air = 0; }
    else { p.y = p.y < g ? (g - p.y > 0.12 ? damp(p.y, g, 18, dt) : g) : damp(p.y, g, 22, dt); if (Math.abs(p.y - g) < 0.01) p.y = g; this.vel.y = 0; this.fallFrom = p.y; }

    this.speed = Math.hypot(this.vel.x, this.vel.z);
    if (this.speed > 0.25 && this.mode !== 'air') this.facing = dampAngle(this.facing, Math.atan2(this.vel.x, this.vel.z), 11, dt);
    if (this.hold === 'aim' || this.hold === 'rifle' || this.hold === 'torch') this.facing = dampAngle(this.facing, this.yaw + Math.PI, 14, dt);
    if (this.mode === 'climb' && want) this.facing = dampAngle(this.facing, Math.atan2(-down.x, -down.z), 10, dt);
    this.phase += (this.mode === 'swim' ? 1.5 : this.mode === 'climb' ? this.speed * 5 : this.speed * (this.sprinting ? 1.75 : this.speed > 2.4 ? 2.2 : 3.0)) * dt;
    if (this.mode === 'walk' && this.speed > 0.4 && this.phase - this.lastStep > Math.PI) { this.lastStep = this.phase; this.onStep?.(this.depth > 0.08 ? 'water' : w.surface(p.x, p.z, p.y), this.crouching ? 0.25 : this.sprinting ? 1 : this.speed > 2.4 ? 0.7 : 0.45); }
    this.eye = damp(this.eye, this.pose === 'sit' ? 0.85 : this.pose === 'lie' ? 0.35 : this.pose === 'kneel' ? 1.1 : this.crouching ? MOVE.crouchEye : MOVE.eye, 9, dt);
  }

  animate(dt: number, time: number, limp: number) {
    const m: Motion['mode'] = this.pose ?? (this.mode === 'swim' ? 'swim' : this.mode === 'climb' ? 'climb' : this.mode === 'air' ? 'air' : this.crouching ? 'crouch' : 'stand');
    const hold = this.pose ? 'none' : this.hold;
    posePerson(this.rig, { mode: m, speed: this.speed, phase: this.phase, time, hold, lookPitch: -this.pitch, lookYaw: clamp(((this.yaw + Math.PI - this.facing + Math.PI * 5) % (Math.PI * 2)) - Math.PI, -1, 1), limp });
    this.rig.apply(dt);
    this.rig.group.position.copy(this.pos); this.rig.group.rotation.set(0, this.facing, 0);
    this.gun.visible = this.hasRifle; this.lamp.visible = hold === 'torch';
    if (hold === 'aim') { this.gun.position.set(-0.1, 0.2, 0.22); this.gun.rotation.set(-this.pitch, 0, 0); }
    else if (hold === 'rifle') { this.gun.position.set(-0.02, 0.0, 0.3); this.gun.rotation.set(-0.5, 0.75, 0.2); }
    else { this.gun.position.set(0.06, 0.12, -0.17); this.gun.rotation.set(-1.35, 0.5, 0.15); }
  }
}
const _n = new THREE.Vector3(), _m = new THREE.Vector3(), _d = new THREE.Vector3();
