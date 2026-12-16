import type { V3 } from '../core/math';
import { clamp, TAU } from '../core/math';
import { C, MeshBuilder, mix, shade, type RGB } from './MeshBuilder';
import { Rig } from './Rig';

export const B = { hips: 0, spine: 1, chest: 2, neck: 3, head: 4, armL: 5, foreL: 6, handL: 7, armR: 8, foreR: 9, handR: 10, thighL: 11, shinL: 12, footL: 13, thighR: 14, shinR: 15, footR: 16 };
const J: { p: V3; parent: number }[] = [
  { p: [0, 0.93, 0], parent: -1 }, { p: [0, 1.04, 0], parent: 0 }, { p: [0, 1.22, 0], parent: 1 }, { p: [0, 1.46, 0], parent: 2 }, { p: [0, 1.53, 0.01], parent: 3 },
  { p: [0.195, 1.405, 0], parent: 2 }, { p: [0.215, 1.12, 0], parent: 5 }, { p: [0.225, 0.87, 0], parent: 6 }, { p: [-0.195, 1.405, 0], parent: 2 }, { p: [-0.215, 1.12, 0], parent: 8 }, { p: [-0.225, 0.87, 0], parent: 9 },
  { p: [0.09, 0.9, 0], parent: 0 }, { p: [0.095, 0.49, 0.005], parent: 11 }, { p: [0.1, 0.085, 0], parent: 12 }, { p: [-0.09, 0.9, 0], parent: 0 }, { p: [-0.095, 0.49, 0.005], parent: 14 }, { p: [-0.1, 0.085, 0], parent: 15 },
];

export interface Look {
  skin: string; hair?: string; shirt?: string; trousers?: string; boots?: string; height?: number; bulk?: number; seed?: number;
  hat?: 'topi' | 'slouch' | 'cap' | 'turban' | 'fez' | 'feathers'; hatColor?: string;
  beard?: string; moustache?: string; bald?: boolean; eyes?: string;
  dress?: 'shirt' | 'shuka' | 'dhoti' | 'loin' | 'coat'; satchel?: boolean; belt?: boolean; fur?: boolean; torn?: boolean; braces?: boolean;
}

export function buildPerson(l: Look): Rig {
  const b = new MeshBuilder(l.seed ?? 5), skin = C(l.skin), hair = C(l.hair ?? '#1d1712'), shirt = C(l.shirt ?? '#c8b78e'), leg = C(l.trousers ?? '#8a7750'), boot = C(l.boots ?? '#4a3323');
  const w = l.bulk ?? 1, dress = l.dress ?? 'shirt', bare = dress === 'loin', cloth = bare ? skin : shirt;
  b.vary = 0.035;
  // Torso: one continuous skin from pelvis to neck.
  b.loft([
    { p: [0, 0.83, 0], rx: 0.14 * w, ry: 0.1 * w, bone: B.hips }, { p: [0, 0.94, 0], rx: 0.162 * w, ry: 0.112 * w, bone: B.hips }, { p: [0, 1.03, 0.004], rx: 0.148 * w, ry: 0.103 * w, bone: B.spine },
    { p: [0, 1.14, 0.008], rx: 0.156 * w, ry: 0.11 * w, bone: B.spine, bone2: B.chest, w2: 0.5 }, { p: [0, 1.28, 0.012], rx: 0.182 * w, ry: 0.122 * w, bone: B.chest }, { p: [0, 1.38, 0.004], rx: 0.19 * w, ry: 0.112 * w, bone: B.chest },
    { p: [0, 1.445, -0.006], rx: 0.125 * w, ry: 0.082, bone: B.chest }, { p: [0, 1.48, -0.004], rx: 0.062, ry: 0.062, bone: B.neck },
  ], { segs: 8, paint: (i) => (i === 0 ? (bare ? C('#7a5233') : dress === 'shirt' || dress === 'coat' ? leg : cloth) : i === 6 ? skin : l.torn && b.rng.chance(0.12) ? shade(cloth, 0.6) : cloth) });
  if (dress === 'shirt' || dress === 'coat') { // open collar
    b.bone = B.chest;
    b.tri([-0.045, 1.455, 0.075], [0, 1.36, 0.122], [0.045, 1.455, 0.075], skin);
    b.tri([0.045, 1.46, 0.078], [0, 1.36, 0.128], [0.088, 1.4, 0.118], shade(cloth, 1.12)); b.tri([-0.045, 1.46, 0.078], [-0.088, 1.4, 0.118], [0, 1.36, 0.128], shade(cloth, 1.12));
    for (const x of [-0.09, 0.09]) b.box([x, 1.27, 0.128 * w], [0.07, 0.07, 0.012], shade(cloth, 0.88));
  }
  if (l.belt !== false && (dress === 'shirt' || dress === 'coat')) b.loft([{ p: [0, 0.975, 0], rx: 0.168 * w, ry: 0.12 * w, bone: B.hips }, { p: [0, 1.015, 0], rx: 0.162 * w, ry: 0.116 * w, bone: B.hips }], { segs: 8, color: C('#4b3220') });
  if (l.braces) { b.bone = B.chest; for (const x of [-0.08, 0.08]) b.box([x, 1.22, 0.125], [0.025, 0.4, 0.01], C('#54402c')); }
  if (dress === 'coat') b.loft([{ p: [0, 0.68, 0], rx: 0.19 * w, ry: 0.15 * w, bone: B.hips }, { p: [0, 0.98, 0], rx: 0.17 * w, ry: 0.125 * w, bone: B.hips }], { segs: 8, color: shade(cloth, 0.92), capA: false, capB: false });
  if (dress === 'dhoti' || dress === 'loin') {
    const c = dress === 'dhoti' ? C(l.trousers ?? '#e6dfcb') : C('#8a5f3a'), y = dress === 'dhoti' ? 0.5 : 0.66;
    b.loft([{ p: [0, y, 0], rx: 0.2, ry: 0.15, bone: B.hips }, { p: [0, 0.8, 0], rx: 0.18, ry: 0.13, bone: B.hips }, { p: [0, 0.99, 0], rx: 0.155, ry: 0.113, bone: B.hips }], { segs: 9, color: c, capA: false, capB: false, vary: 0.08 });
  }
  if (dress === 'shuka') {
    const c = C(l.shirt ?? '#a8322a');
    b.loft([{ p: [0, 0.5, 0], rx: 0.22, ry: 0.17, bone: B.hips }, { p: [0, 0.85, 0], rx: 0.185, ry: 0.14, bone: B.hips }, { p: [0, 1.15, 0.01], rx: 0.175, ry: 0.13, bone: B.spine }, { p: [0, 1.4, 0], rx: 0.2, ry: 0.125, bone: B.chest }],
      { segs: 9, paint: (i, s) => ((i + s) % 3 === 0 ? shade(c, 0.62) : c), capA: false, capB: false });
  }
  if (l.fur) { b.bone = B.chest; for (let i = 0; i < 11; i++) { const a = (i / 11) * TAU; b.blob([Math.cos(a) * 0.15, 1.42, Math.sin(a) * 0.1], [0.06, 0.07, 0.05], mix(C('#b98a4c'), C('#7c5428'), b.rng.next()), { detail: 0, jitter: 0.3 }); } }

  // Head
  const H = B.head, segs = 8;
  b.loft([
    { p: [0, 1.455, -0.004], rx: 0.054, bone: B.neck }, { p: [0, 1.515, 0.006], rx: 0.05, ry: 0.052, bone: B.neck, bone2: H, w2: 0.5 }, { p: [0, 1.528, 0.022], rx: 0.056, ry: 0.07, bone: H }, { p: [0, 1.565, 0.018], rx: 0.072, ry: 0.088, bone: H },
    { p: [0, 1.62, 0.008], rx: 0.08, ry: 0.098, bone: H }, { p: [0, 1.675, 0], rx: 0.079, ry: 0.095, bone: H }, { p: [0, 1.715, -0.006], rx: 0.055, ry: 0.066, bone: H }, { p: [0, 1.73, -0.008], rx: 0.02, bone: H },
  ], { segs, color: skin });
  b.bone = H;
  const dk = shade(skin, 0.72);
  b.tri([0, 1.645, 0.1], [-0.018, 1.585, 0.104], [0, 1.59, 0.134], skin); b.tri([0, 1.645, 0.1], [0, 1.59, 0.134], [0.018, 1.585, 0.104], shade(skin, 0.93)); b.tri([-0.018, 1.585, 0.104], [0.018, 1.585, 0.104], [0, 1.59, 0.134], dk);
  for (const s of [-1, 1]) {
    b.box([s * 0.034, 1.634, 0.0985], [0.03, 0.015, 0.008], C('#ece4d6')); b.box([s * 0.034, 1.634, 0.1005], [0.012, 0.015, 0.01], C(l.eyes ?? '#2a1a10'));
    b.box([s * 0.036, 1.654, 0.1], [0.042, 0.011, 0.012], l.bald ? dk : hair, { rot: [0, 0, s * -0.1] });
    b.box([s * 0.082, 1.618, 0], [0.014, 0.046, 0.028], dk);
  }
  b.box([0, 1.557, 0.1], [0.042, 0.009, 0.008], shade(C('#8d4a3a'), 0.5 + skin[0] * 0.7));
  if (l.moustache) b.box([0, 1.573, 0.106], [0.062, 0.014, 0.014], C(l.moustache), { taper: 0.7 });
  if (l.beard) {
    const c = C(l.beard); b.box([0, 1.573, 0.106], [0.07, 0.016, 0.016], c, { taper: 0.75 });
    b.loft([{ p: [0, 1.44, 0.075], rx: 0.02 }, { p: [0, 1.49, 0.062], rx: 0.055, ry: 0.044 }, { p: [0, 1.545, 0.036], rx: 0.073, ry: 0.075 }, { p: [0, 1.6, 0.004], rx: 0.084, ry: 0.088 }], { segs: 8, color: c, vary: 0.14, capB: false });
  }
  if (!l.bald && l.hat !== 'turban') b.loft([{ p: [0, 1.6, -0.034], rx: 0.079, ry: 0.07 }, { p: [0, 1.66, -0.018], rx: 0.088, ry: 0.094 }, { p: [0, 1.71, -0.008], rx: 0.078, ry: 0.09 }, { p: [0, 1.745, -0.008], rx: 0.044, ry: 0.054 }], { segs: 8, color: hair, vary: 0.2 });
  const hc = C(l.hatColor ?? '#cdbb8b');
  if (l.hat === 'topi') b.loft([{ p: [0, 1.66, -0.01], rx: 0.155, ry: 0.185 }, { p: [0, 1.685, -0.006], rx: 0.112, ry: 0.134 }, { p: [0, 1.74, -0.006], rx: 0.102, ry: 0.122 }, { p: [0, 1.79, -0.006], rx: 0.066, ry: 0.08 }, { p: [0, 1.81, -0.006], rx: 0.016 }], { segs: 10, paint: (i) => (i === 1 ? shade(hc, 0.72) : hc) });
  if (l.hat === 'slouch') b.loft([{ p: [0, 1.672, 0], rx: 0.2, ry: 0.205 }, { p: [0, 1.685, 0], rx: 0.1, ry: 0.112 }, { p: [0, 1.76, 0], rx: 0.088, ry: 0.1 }, { p: [0, 1.775, 0], rx: 0.04, ry: 0.07 }], { segs: 10, paint: (i) => (i === 1 ? shade(hc, 0.6) : hc) });
  if (l.hat === 'cap') b.loft([{ p: [0, 1.665, 0], rx: 0.09, ry: 0.108 }, { p: [0, 1.73, -0.006], rx: 0.094, ry: 0.11 }, { p: [0, 1.76, -0.01], rx: 0.05, ry: 0.06 }], { segs: 8, color: hc, vary: 0.12 });
  if (l.hat === 'fez') b.loft([{ p: [0, 1.69, -0.005], rx: 0.076, ry: 0.09 }, { p: [0, 1.79, -0.005], rx: 0.06, ry: 0.07 }], { segs: 8, color: hc });
  if (l.hat === 'turban') for (let i = 0; i < 3; i++) b.loft([{ p: [0, 1.655 + i * 0.034, -0.006], rx: 0.096 - i * 0.008, ry: 0.114 - i * 0.008 }, { p: [0, 1.678 + i * 0.034, -0.006], rx: 0.108 - i * 0.012, ry: 0.126 - i * 0.012 }, { p: [0, 1.7 + i * 0.034, -0.006], rx: 0.088 - i * 0.02, ry: 0.1 - i * 0.02 }], { segs: 9, color: shade(hc, 1 - i * 0.06), twist: 0.2 });
  if (l.hat === 'feathers') for (let i = -2; i <= 2; i++) b.leaf([i * 0.025, 1.72, -0.03], [i * 0.025 + 0.02, 1.72, -0.03], [i * 0.07, 1.93 - Math.abs(i) * 0.03, -0.07], i % 2 ? C('#e7e0cf') : C('#3a2e28'));

  // Limbs
  for (const s of [1, -1]) {
    const L = s > 0, [u, f, h] = L ? [B.armL, B.foreL, B.handL] : [B.armR, B.foreR, B.handR], sleeve = bare || dress === 'shuka' ? skin : cloth, low = dress === 'coat' ? cloth : skin;
    b.loft([{ p: [s * 0.15, 1.425, 0], rx: 0.05, bone: B.chest }, { p: [s * 0.196, 1.4, 0], rx: 0.06 * w, bone: u }, { p: [s * 0.208, 1.28, 0], rx: 0.053 * w, bone: u }, { p: [s * 0.215, 1.14, 0], rx: 0.045 * w, bone: u, bone2: f, w2: 0.4 }], { segs: 6, color: sleeve });
    b.loft([{ p: [s * 0.215, 1.15, 0], rx: 0.049 * w, bone: u, bone2: f, w2: 0.5 }, { p: [s * 0.217, 1.1, 0], rx: 0.047 * w, bone: f }, { p: [s * 0.22, 1.04, 0], rx: 0.043 * w, bone: f }, { p: [s * 0.225, 0.88, 0], rx: 0.029 * w, bone: f }], { segs: 6, paint: (i) => (i === 0 && sleeve !== skin ? shade(sleeve, 0.85) : low) });
    b.bone = h;
    b.box([s * 0.227, 0.825, 0.006], [0.034, 0.095, 0.072], skin, { taper: 0.85 }); b.box([s * 0.212, 0.845, 0.047], [0.022, 0.055, 0.022], skin, { rot: [0.35, 0, 0] });
    const [t, n, o] = L ? [B.thighL, B.shinL, B.footL] : [B.thighR, B.shinR, B.footR], bareLeg = bare || dress === 'dhoti' || dress === 'shuka', lc = bareLeg ? skin : leg;
    b.loft([{ p: [s * 0.08, 0.93, 0], rx: 0.083 * w, ry: 0.1, bone: B.hips, bone2: t, w2: 0.5 }, { p: [s * 0.09, 0.8, 0], rx: 0.083 * w, ry: 0.09, bone: t }, { p: [s * 0.094, 0.64, 0.004], rx: 0.07 * w, ry: 0.076, bone: t }, { p: [s * 0.095, 0.5, 0.008], rx: 0.056, ry: 0.062, bone: t, bone2: n, w2: 0.5 },
      { p: [s * 0.097, 0.36, -0.012], rx: 0.054, ry: 0.062, bone: n }, { p: [s * 0.1, 0.12, 0], rx: 0.038, ry: 0.042, bone: n }], { segs: 7, color: lc, paint: !bareLeg && l.boots !== 'bare' ? (i) => (i >= 4 ? shade(leg, 0.8) : leg) : undefined });
    const shoe = bareLeg || l.boots === 'bare' ? skin : boot;
    if (!bareLeg) b.loft([{ p: [s * 0.1, 0.2, 0], rx: 0.05, ry: 0.055, bone: n }, { p: [s * 0.1, 0.08, 0.004], rx: 0.048, ry: 0.056, bone: o }], { segs: 7, color: shoe });
    b.bone = o;
    b.loft([{ p: [s * 0.1, 0.04, -0.06], rx: 0.036, ry: 0.04 }, { p: [s * 0.1, 0.05, 0.02], rx: 0.046, ry: 0.05 }, { p: [s * 0.103, 0.034, 0.12], rx: 0.046, ry: 0.032 }, { p: [s * 0.102, 0.024, 0.18], rx: 0.03, ry: 0.02 }], { segs: 6, color: shoe });
  }
  if (l.satchel) {
    b.bone = B.chest; const k = C('#6b4628');
    b.loft([{ p: [-0.14, 1.43, 0.03], rx: 0.012, ry: 0.02 }, { p: [0, 1.28, 0.145], rx: 0.012, ry: 0.02 }, { p: [0.17, 1.02, 0.09], rx: 0.012, ry: 0.02 }], { segs: 4, color: k });
    b.loft([{ p: [-0.14, 1.43, -0.02], rx: 0.012, ry: 0.02 }, { p: [0, 1.28, -0.135], rx: 0.012, ry: 0.02 }, { p: [0.17, 1.02, -0.06], rx: 0.012, ry: 0.02 }], { segs: 4, color: k });
    b.bone = B.hips; b.box([0.205, 0.9, 0], [0.075, 0.2, 0.24], C('#8a6238'), { taper: 1.05 }); b.box([0.245, 0.95, 0], [0.012, 0.12, 0.25], C('#6f4a29'));
  }
  const r = new Rig(b.build(true), J);
  r.group.scale.setScalar((l.height ?? 1.74) / 1.74);
  return r;
}

export type Hold = 'none' | 'rifle' | 'aim' | 'torch' | 'item';
export interface Motion {
  mode: 'stand' | 'crouch' | 'swim' | 'climb' | 'sit' | 'lie' | 'kneel' | 'air' | 'hurt' | 'carry';
  speed: number; phase: number; time: number; hold: Hold; talk?: boolean; lookYaw?: number; lookPitch?: number; limp?: number; seed?: number;
}

/** Writes a person's pose for this moment. Angles in radians: negative x swings a limb forward. */
export function posePerson(r: Rig, m: Motion) {
  r.reset();
  const { sin, cos, abs, max } = Math, t = m.time + (m.seed ?? 0) * 3.7, run = clamp((m.speed - 2.2) / 3), go = clamp(m.speed / 1.1), p = m.phase, breathe = sin(t * 1.5);
  r.set(B.chest, breathe * 0.012); r.set(B.neck, (m.lookPitch ?? 0) * 0.35 + sin(t * 0.43) * 0.03, (m.lookYaw ?? 0) * 0.4 + sin(t * 0.31) * 0.07 * (1 - go)); r.set(B.head, (m.lookPitch ?? 0) * 0.5, (m.lookYaw ?? 0) * 0.5);
  r.set(B.armL, 0.02 + breathe * 0.015, 0, 0.09); r.set(B.armR, 0.02 - breathe * 0.015, 0, -0.09); r.set(B.foreL, -0.16); r.set(B.foreR, -0.16);

  const stride = (amp: number, knee: number, arm: number, crouch = 0) => {
    const a = sin(p), limp = m.limp ?? 0;
    const leg = (s: number, T: number, S: number, F: number, weak: number) => {
      const f = s * a * amp * (1 - weak * 0.55), k = max(0, s * cos(p)) ** 0.8 * knee * (1 - weak * 0.7) + 0.06;
      r.set(T, -f - crouch * 0.95 - run * 0.12 * go); r.set(S, k + crouch * 1.5); r.set(F, f * 0.35 - k * 0.2 - crouch * 0.55);
    };
    leg(1, B.thighL, B.shinL, B.footL, 0); leg(-1, B.thighR, B.shinR, B.footR, limp);
    r.set(B.armL, a * arm - crouch * 0.3, 0, 0.1 + run * 0.08); r.set(B.armR, -a * arm - crouch * 0.3, 0, -0.1 - run * 0.08);
    r.set(B.foreL, -0.22 - run * 1.25 * go - max(0, -a) * arm * 0.5); r.set(B.foreR, -0.22 - run * 1.25 * go - max(0, a) * arm * 0.5);
    r.set(B.hips, 0, a * 0.09 * go, 0); r.set(B.spine, run * 0.12 * go + crouch * 0.45, -a * 0.12 * go); r.set(B.chest, breathe * 0.012 + crouch * 0.2, -a * 0.08 * go); r.set(B.neck, -crouch * 0.5 + (m.lookPitch ?? 0) * 0.35, (m.lookYaw ?? 0) * 0.4);
    r.off.y = abs(cos(p)) * 0.028 * go * (1 + run) - crouch * 0.34 - go * 0.02 - limp * max(0, -a) * 0.06; r.off.roll = limp * max(0, -a) * 0.1;
  };
  switch (m.mode) {
    case 'stand': if (go > 0.02) stride((0.42 + run * 0.42) * go, (0.75 + run * 0.95) * go, (0.36 + run * 0.6) * go); break;
    case 'crouch': stride(0.34 * go, 0.5 * go, 0.2 * go, 1); break;
    case 'air': r.set(B.thighL, -0.55); r.set(B.shinL, 0.8); r.set(B.thighR, 0.15); r.set(B.shinR, 0.5); r.set(B.armL, -0.5, 0, 0.6); r.set(B.armR, -0.5, 0, -0.6); r.set(B.foreL, -0.7); r.set(B.foreR, -0.7); break;
    case 'swim': {
      const a = t * 2.6, up = 1 - go; r.off.pitch = 1.25 * go + 0.15; r.off.y = -0.15; r.off.z = -0.2 * go;
      r.set(B.armL, -1.9 - cos(a) * 1.1, 0, 0.35 + max(0, sin(a)) * 0.9); r.set(B.armR, -1.9 - cos(a) * 1.1, 0, -0.35 - max(0, sin(a)) * 0.9); r.set(B.foreL, -0.4); r.set(B.foreR, -0.4);
      r.set(B.thighL, sin(a * 1.6) * 0.35 - up * 0.3); r.set(B.thighR, -sin(a * 1.6) * 0.35 - up * 0.3); r.set(B.shinL, 0.35 + up * 0.3); r.set(B.shinR, 0.35 + up * 0.3); r.set(B.footL, 0.7); r.set(B.footR, 0.7); r.set(B.neck, -0.5 * go); r.set(B.head, -0.4 * go); break;
    }
    case 'climb': {
      const a = sin(p * 1.2); r.set(B.armL, -2.5 - a * 0.35, 0, 0.2); r.set(B.armR, -2.5 + a * 0.35, 0, -0.2); r.set(B.foreL, -0.5 - a * 0.4); r.set(B.foreR, -0.5 + a * 0.4);
      r.set(B.thighL, -1 + a * 0.45, 0, 0.2); r.set(B.thighR, -1 - a * 0.45, 0, -0.2); r.set(B.shinL, 1.2 - a * 0.3); r.set(B.shinR, 1.2 + a * 0.3); r.set(B.neck, -0.3); r.off.z = -0.1; break;
    }
    case 'sit': r.off.y = -0.72; r.set(B.spine, 0.2 + breathe * 0.02); r.set(B.thighL, -1.75, 0.35, 0.28); r.set(B.thighR, -1.6, -0.3, -0.25); r.set(B.shinL, 1.95); r.set(B.shinR, 1.6); r.set(B.armL, -0.75, 0, 0.16); r.set(B.armR, -0.75, 0, -0.16); r.set(B.foreL, -0.75); r.set(B.foreR, -0.75); break;
    case 'kneel': r.off.y = -0.43; r.set(B.spine, 0.35); r.set(B.thighL, -1.5); r.set(B.shinL, 1.5); r.set(B.thighR, -0.05); r.set(B.shinR, 1.55); r.set(B.footR, 0.9); r.set(B.armL, -0.9); r.set(B.armR, -0.95 + sin(t * 3) * 0.12); r.set(B.foreL, -0.5); r.set(B.foreR, -0.5); break;
    case 'lie': r.off.pitch = -Math.PI / 2; r.off.y = -0.8; r.off.z = 0; r.set(B.armL, 0.02, 0, 0.35); r.set(B.armR, -0.3, 0, -0.1); r.set(B.foreR, -1.3); r.set(B.thighL, -0.12, 0, 0.08); r.set(B.shinL, 0.25); r.set(B.chest, breathe * 0.04); r.set(B.neck, 0.15, 0.3); break;
    case 'hurt': stride(0.2 * go, 0.3 * go, 0.12 * go); r.set(B.spine, 0.3 + breathe * 0.03); r.set(B.neck, 0.35); r.set(B.armL, -0.5, 0, -0.15); r.set(B.foreL, -1.5); break;
    case 'carry': stride(0.3 * go, 0.5 * go, 0.05); r.set(B.armL, -0.6, 0, 0.5); r.set(B.foreL, -1.2); r.set(B.armR, -1.0, 0, 0.1); r.set(B.foreR, -0.9); break;
  }
  if (m.mode === 'stand' || m.mode === 'crouch' || m.mode === 'air') {
    const lp = m.lookPitch ?? 0;
    if (m.hold === 'rifle') { r.set(B.armR, -0.45, 0, -0.16); r.set(B.foreR, -1.15); r.set(B.armL, -0.75, 0, -0.32); r.set(B.foreL, -1.05, 0.3); }
    if (m.hold === 'aim') { r.set(B.armR, -1.15 + lp, 0.1, -0.35); r.set(B.foreR, -1.15); r.set(B.armL, -1.42 + lp, 0, -0.42); r.set(B.foreL, -0.35); r.set(B.neck, lp * 0.35 + 0.1, 0, -0.1); }
    if (m.hold === 'torch') { r.set(B.armR, -0.95 + lp * 0.8, 0, -0.12); r.set(B.foreR, -0.65); }
    if (m.hold === 'item') { r.set(B.armR, -0.7, 0, 0.12); r.set(B.foreR, -1.25); }
  }
  if (m.talk) { r.set(B.armR, -0.45 + sin(t * 2.3) * 0.16, 0, -0.2 + sin(t * 1.1) * 0.12); r.set(B.foreR, -1.1 + sin(t * 2.9) * 0.28); r.set(B.head, sin(t * 3.1) * 0.05 + (m.lookPitch ?? 0) * 0.5, (m.lookYaw ?? 0) * 0.5 + sin(t * 1.7) * 0.05); }
}
export const skinTone = (c: RGB) => c;
