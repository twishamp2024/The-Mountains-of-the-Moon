import type { V3 } from '../core/math';
import { clamp, TAU } from '../core/math';
import { hash } from '../core/rng';
import { C, MeshBuilder, mix, shade, type RGB, type Ring } from './MeshBuilder';
import { Rig } from './Rig';

/** Measurements of a four-legged animal, in metres. The same generator builds every mammal. */
export interface Quad {
  len: number; hip: number; shoulder: number;
  rear: [number, number]; belly: [number, number]; chest: [number, number];
  neck: { len: number; up: number; r0: number; r1: number };
  head: { len: number; w: number; h: number; muzzle: number; drop?: number };
  leg: { r: number; foot: number; hoof?: string };
  tail: { len: number; r: number; tuft?: string; up?: number };
  ears: { w: number; h: number; round?: boolean };
  coat: string; under?: string; legs?: string; face?: string; ear?: string;
  pattern?: (p: V3, ring: number, seg: number, part: 'body' | 'neck' | 'leg' | 'head') => RGB | null;
  mane?: { color: string; kind: 'lion' | 'crest' | 'cape' }; horns?: 'spiral' | 'buffalo' | 'ossicone'; trunk?: boolean; eye?: string;
}
export const Q = { hip: 0, spine: 1, chest: 2, neck: 3, neck2: 4, head: 5, jaw: 6, tail: 7, tail2: 8, tail3: 9, FL: 10, FR: 13, BL: 16, BR: 19, trunk: 22, trunk2: 23, trunk3: 24 };
const spots = (bg: string, fg: string, size: number, amount: number) => (p: V3): RGB | null => (hash(Math.round(p[0] / size), Math.round(p[1] / size), Math.round(p[2] / size)) < amount ? C(fg) : C(bg));

export const QUADS = {
  lion: { len: 1.5, hip: 0.95, shoulder: 1.02, rear: [0.2, 0.24], belly: [0.2, 0.24], chest: [0.23, 0.31], neck: { len: 0.42, up: 0.45, r0: 0.24, r1: 0.17 }, head: { len: 0.42, w: 0.155, h: 0.15, muzzle: 0.09 }, leg: { r: 0.105, foot: 0.085 }, tail: { len: 0.95, r: 0.028, tuft: '#3d2a1a' }, ears: { w: 0.07, h: 0.08, round: true }, coat: '#c1965a', under: '#dcc091', mane: { color: '#6b4325', kind: 'lion' }, eye: '#e0a030' },
  lioness: { len: 1.4, hip: 0.9, shoulder: 0.94, rear: [0.18, 0.22], belly: [0.18, 0.22], chest: [0.2, 0.27], neck: { len: 0.4, up: 0.4, r0: 0.19, r1: 0.14 }, head: { len: 0.38, w: 0.14, h: 0.135, muzzle: 0.08 }, leg: { r: 0.095, foot: 0.078 }, tail: { len: 0.9, r: 0.025, tuft: '#3d2a1a' }, ears: { w: 0.07, h: 0.08, round: true }, coat: '#c49d63', under: '#e0c89c', eye: '#e0a030' },
  leopard: { len: 1.15, hip: 0.64, shoulder: 0.66, rear: [0.14, 0.17], belly: [0.135, 0.165], chest: [0.155, 0.2], neck: { len: 0.27, up: 0.35, r0: 0.14, r1: 0.105 }, head: { len: 0.27, w: 0.1, h: 0.1, muzzle: 0.055 }, leg: { r: 0.07, foot: 0.055 }, tail: { len: 0.9, r: 0.026, up: -0.1 }, ears: { w: 0.04, h: 0.05, round: true }, coat: '#c99b52', under: '#e8d8b4', pattern: (p, _r, _s, part) => (part === 'head' ? null : spots('#c99b52', '#33241a', 0.085, 0.33)(p)), eye: '#cfd05a' },
  zebra: { len: 1.45, hip: 1.25, shoulder: 1.25, rear: [0.25, 0.3], belly: [0.28, 0.31], chest: [0.24, 0.31], neck: { len: 0.72, up: 0.95, r0: 0.21, r1: 0.12 }, head: { len: 0.52, w: 0.105, h: 0.135, muzzle: 0.075, drop: 0.75 }, leg: { r: 0.09, foot: 0.055, hoof: '#2b2522' }, tail: { len: 0.6, r: 0.022, tuft: '#221d1a', up: -1.1 }, ears: { w: 0.045, h: 0.15 }, coat: '#e9e3d4', under: '#e9e3d4', mane: { color: '#2b2522', kind: 'crest' }, pattern: (_p, r, s, part) => (part === 'head' ? (r > 2 ? C('#2b2522') : r % 2 ? C('#2b2522') : C('#e9e3d4')) : (r + (part === 'body' && s % 5 === 0 ? 1 : 0)) % 2 ? C('#2a2421') : C('#e9e3d4')) },
  giraffe: { len: 1.75, hip: 2.5, shoulder: 2.95, rear: [0.33, 0.42], belly: [0.37, 0.48], chest: [0.36, 0.55], neck: { len: 2.35, up: 1.12, r0: 0.34, r1: 0.14 }, head: { len: 0.62, w: 0.12, h: 0.15, muzzle: 0.08, drop: 0.9 }, leg: { r: 0.13, foot: 0.085, hoof: '#3b2f26' }, tail: { len: 0.9, r: 0.03, tuft: '#2b211a', up: -1.2 }, ears: { w: 0.07, h: 0.2 }, coat: '#e6cd98', under: '#eee0bd', horns: 'ossicone', pattern: (p, r, s, part) => (part === 'head' ? null : part === 'leg' && p[1] < 1.3 ? C('#eadfc0') : hash(Math.floor(r * 0.5 + (s % 2) * 0.5), Math.floor(s / 2), 5) > 0.28 && (r + s) % 4 !== 0 ? C('#a0602f') : C('#e9d5a5')) },
  antelope: { len: 1.05, hip: 0.92, shoulder: 0.9, rear: [0.16, 0.2], belly: [0.17, 0.2], chest: [0.16, 0.21], neck: { len: 0.48, up: 1.0, r0: 0.12, r1: 0.07 }, head: { len: 0.29, w: 0.065, h: 0.08, muzzle: 0.04, drop: 0.6 }, leg: { r: 0.055, foot: 0.032, hoof: '#2a211b' }, tail: { len: 0.22, r: 0.02, tuft: '#2b211a', up: -0.9 }, ears: { w: 0.035, h: 0.14 }, coat: '#b9793f', under: '#f1e6d0', horns: 'spiral', pattern: (p, _r, _s, part) => (part === 'body' ? (p[1] < 0.8 ? C('#f1e6d0') : p[1] < 0.86 ? C('#4b2d1b') : C('#b9793f')) : null) },
  buffalo: { len: 1.9, hip: 1.35, shoulder: 1.45, rear: [0.35, 0.42], belly: [0.42, 0.46], chest: [0.4, 0.52], neck: { len: 0.5, up: 0.12, r0: 0.34, r1: 0.22 }, head: { len: 0.58, w: 0.18, h: 0.2, muzzle: 0.13, drop: 0.7 }, leg: { r: 0.13, foot: 0.085, hoof: '#1d1815' }, tail: { len: 0.7, r: 0.026, tuft: '#1d1815', up: -1.2 }, ears: { w: 0.08, h: 0.2 }, coat: '#3a302a', under: '#332a25', horns: 'buffalo' },
  elephant: { len: 3.2, hip: 2.35, shoulder: 2.65, rear: [0.68, 0.8], belly: [0.82, 0.92], chest: [0.72, 0.86], neck: { len: 0.6, up: 0.15, r0: 0.6, r1: 0.5 }, head: { len: 0.85, w: 0.42, h: 0.5, muzzle: 0.26, drop: 0.5 }, leg: { r: 0.3, foot: 0.23, hoof: '#6a625a' }, tail: { len: 1.1, r: 0.04, tuft: '#2f2a27', up: -1.25 }, ears: { w: 0.75, h: 1.05 }, coat: '#857b70', under: '#78706a', trunk: true },
  hyena: { len: 1.05, hip: 0.68, shoulder: 0.82, rear: [0.14, 0.17], belly: [0.16, 0.19], chest: [0.18, 0.24], neck: { len: 0.36, up: 0.4, r0: 0.17, r1: 0.12 }, head: { len: 0.31, w: 0.11, h: 0.11, muzzle: 0.065 }, leg: { r: 0.07, foot: 0.05 }, tail: { len: 0.32, r: 0.03, tuft: '#2b2320', up: -0.8 }, ears: { w: 0.06, h: 0.09, round: true }, coat: '#a08a63', under: '#8f7b5b', legs: '#6b5a45', face: '#4d4036', mane: { color: '#6e5d45', kind: 'crest' }, pattern: (p, _r, _s, part) => (part === 'head' ? null : spots('#a08a63', '#4a3c2f', 0.11, 0.3)(p)) },
  jackal: { len: 0.62, hip: 0.43, shoulder: 0.43, rear: [0.075, 0.095], belly: [0.075, 0.095], chest: [0.085, 0.115], neck: { len: 0.2, up: 0.6, r0: 0.075, r1: 0.05 }, head: { len: 0.2, w: 0.05, h: 0.055, muzzle: 0.022 }, leg: { r: 0.034, foot: 0.022 }, tail: { len: 0.34, r: 0.035, tuft: '#2b2320', up: -0.8 }, ears: { w: 0.035, h: 0.1 }, coat: '#b88a52', under: '#e3cfa7', pattern: (p, _r, _s, part) => (part === 'body' && p[1] > 0.44 ? C('#57504b') : null) },
  wilddog: { len: 0.85, hip: 0.64, shoulder: 0.65, rear: [0.1, 0.13], belly: [0.1, 0.13], chest: [0.115, 0.165], neck: { len: 0.28, up: 0.6, r0: 0.105, r1: 0.075 }, head: { len: 0.27, w: 0.075, h: 0.08, muzzle: 0.042 }, leg: { r: 0.046, foot: 0.032 }, tail: { len: 0.38, r: 0.035, tuft: '#eee5d2', up: -0.7 }, ears: { w: 0.075, h: 0.12, round: true }, coat: '#7a5a38', under: '#5e4832', face: '#2c241f', pattern: (p, _r, _s, part) => { const h = hash(Math.round(p[0] / 0.1), Math.round(p[1] / 0.12), Math.round(p[2] / 0.15)); return part === 'head' ? null : h < 0.35 ? C('#2a221d') : h < 0.6 ? C('#c08f4b') : h < 0.75 ? C('#eadfca') : C('#7a5a38'); } },
  baboon: { len: 0.62, hip: 0.5, shoulder: 0.6, rear: [0.1, 0.13], belly: [0.11, 0.14], chest: [0.14, 0.18], neck: { len: 0.14, up: 0.6, r0: 0.12, r1: 0.09 }, head: { len: 0.28, w: 0.08, h: 0.085, muzzle: 0.045 }, leg: { r: 0.055, foot: 0.036 }, tail: { len: 0.5, r: 0.02, up: 0.7 }, ears: { w: 0.03, h: 0.035, round: true }, coat: '#75683f', under: '#82754e', face: '#3b302c', mane: { color: '#6d6040', kind: 'cape' } },
  colobus: { len: 0.5, hip: 0.4, shoulder: 0.42, rear: [0.085, 0.11], belly: [0.095, 0.12], chest: [0.1, 0.13], neck: { len: 0.1, up: 0.8, r0: 0.09, r1: 0.07 }, head: { len: 0.15, w: 0.065, h: 0.075, muzzle: 0.035 }, leg: { r: 0.042, foot: 0.028 }, tail: { len: 0.75, r: 0.03, tuft: '#f0ece2', up: -0.9 }, ears: { w: 0.02, h: 0.025, round: true }, coat: '#241f20', under: '#241f20', face: '#3a3534', mane: { color: '#eeeae0', kind: 'cape' } },
  mule: { len: 1.35, hip: 1.18, shoulder: 1.18, rear: [0.21, 0.26], belly: [0.24, 0.28], chest: [0.21, 0.28], neck: { len: 0.66, up: 0.9, r0: 0.17, r1: 0.11 }, head: { len: 0.5, w: 0.1, h: 0.13, muzzle: 0.075, drop: 0.7 }, leg: { r: 0.08, foot: 0.05, hoof: '#2b2320' }, tail: { len: 0.7, r: 0.026, tuft: '#2b211c', up: -1.15 }, ears: { w: 0.05, h: 0.26 }, coat: '#7c6249', under: '#b39c7c', mane: { color: '#33271f', kind: 'crest' } },
  /** Never shown clearly. Only its mass, its stoop and its three toes matter. */
  creature: { len: 1.5, hip: 1.3, shoulder: 1.85, rear: [0.36, 0.42], belly: [0.45, 0.5], chest: [0.58, 0.62], neck: { len: 0.3, up: 0.35, r0: 0.45, r1: 0.3 }, head: { len: 0.45, w: 0.21, h: 0.24, muzzle: 0.13 }, leg: { r: 0.2, foot: 0.16 }, tail: { len: 0.05, r: 0.02 }, ears: { w: 0.01, h: 0.01 }, coat: '#14110f', under: '#14110f', eye: '#14110f' },
} satisfies Record<string, Quad>;
export type QuadKind = keyof typeof QUADS;

export function buildQuad(kind: QuadKind, seed = 1): Rig {
  const q: Quad = QUADS[kind], b = new MeshBuilder(seed), z1 = q.len / 2, z0 = -z1, coat = C(q.coat), under = C(q.under ?? q.coat), legC = C(q.legs ?? q.coat), faceC = C(q.face ?? q.coat);
  const striped = kind === 'zebra', fine = kind === 'giraffe' || kind === 'leopard' || kind === 'hyena' || kind === 'wilddog';
  b.vary = 0.04;
  const by = q.hip - q.rear[1] * 0.55, cy = q.shoulder - q.chest[1] * 0.75, n = striped ? 17 : fine ? 12 : 8, segs = fine ? 10 : 8, body: Ring[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, z = z0 + t * q.len, mid = Math.sin(t * Math.PI), end = Math.min(1, Math.min(t, 1 - t) * 5 + 0.42);
    const rx = (q.rear[0] * (1 - t) + q.chest[0] * t) * (1 - mid * 0.5) + q.belly[0] * mid * 0.5, ry = (q.rear[1] * (1 - t) + q.chest[1] * t) * (1 - mid * 0.5) + q.belly[1] * mid * 0.5;
    const [bo, b2, w2] = t < 0.5 ? [Q.hip, Q.spine, clamp(t * 2.4 - 0.2)] : [Q.spine, Q.chest, clamp((t - 0.5) * 2.4)];
    body.push({ p: [0, by + (cy - by) * t - mid * 0.02, z], rx: rx * end, ry: ry * end, bone: bo, bone2: b2, w2 });
  }
  b.loft(body, { segs, paint: (i, s, p) => q.pattern?.(p, i, s, 'body') ?? (s >= segs / 2 ? under : coat) });

  // Neck
  const nb: V3 = [0, cy + q.chest[1] * 0.35, z1 - q.chest[0] * 0.45], cu = Math.cos(q.neck.up), su = Math.sin(q.neck.up), nn = striped ? 8 : kind === 'giraffe' ? 11 : 3, nk: Ring[] = [];
  const at = (t: number): V3 => [0, nb[1] + su * q.neck.len * t, nb[2] + cu * q.neck.len * t];
  for (let i = 0; i <= nn; i++) { const t = i / nn; nk.push({ p: at(t), rx: (q.neck.r0 + (q.neck.r1 - q.neck.r0) * t) * 0.8, ry: q.neck.r0 + (q.neck.r1 - q.neck.r0) * t, bone: t < 0.15 ? Q.chest : t < 0.6 ? Q.neck : Q.neck2 }); }
  b.loft(nk, { segs: fine ? 8 : 7, paint: (i, s, p) => q.pattern?.(p, i, s, 'neck') ?? (s > 3 && s < 6 ? under : coat) });

  // Head
  const hp = at(1), hd = q.head, dr = hd.drop ?? 0.25;
  b.push(hp, [dr, 0, 0]); b.bone = Q.head;
  const L = hd.len;
  b.loft([{ p: [0, 0, -hd.h * 0.7], rx: hd.w * 0.5, ry: hd.h * 0.6 }, { p: [0, 0.01, 0], rx: hd.w, ry: hd.h }, { p: [0, 0, L * 0.3], rx: hd.w * 0.95, ry: hd.h * 0.92 }, { p: [0, -hd.h * 0.18, L * 0.52], rx: (hd.w + hd.muzzle) * 0.5, ry: (hd.h + hd.muzzle) * 0.46 }, { p: [0, -hd.h * 0.28, L * 0.82], rx: hd.muzzle, ry: hd.muzzle * 0.92 }, { p: [0, -hd.h * 0.3, L * 0.93], rx: hd.muzzle * 0.55, ry: hd.muzzle * 0.5 }],
    { segs: 8, paint: (i, s, p) => q.pattern?.(p, i, s, 'head') ?? (i >= 4 ? shade(faceC, 0.55) : i >= 3 ? mix(faceC, under, kind === 'lion' || kind === 'lioness' ? 0.7 : 0.2) : faceC) });
  b.bone = Q.jaw;
  b.loft([{ p: [0, -hd.h * 0.62, L * 0.2], rx: hd.w * 0.5, ry: hd.h * 0.26 }, { p: [0, -hd.h * 0.62, L * 0.8], rx: hd.muzzle * 0.7, ry: hd.muzzle * 0.28 }], { segs: 6, color: under });
  b.bone = Q.head;
  for (const s of [-1, 1]) {
    const e = Math.max(hd.w * 0.17, 0.012); b.box([s * hd.w * 0.8, hd.h * 0.3, L * 0.36], [e, e * 0.85, e * 1.2], C(q.eye ?? '#1a120c'));
    const ew = q.ears.w, eh = q.ears.h, c = C(q.ear ?? q.coat);
    if (q.trunk) { b.leaf([s * hd.w * 0.8, hd.h * 0.5, -0.05], [s * (hd.w + ew), hd.h * 0.6, -0.3], [s * (hd.w + ew * 0.8), -eh * 0.35, -0.35], c); b.leaf([s * hd.w * 0.8, hd.h * 0.5, -0.05], [s * (hd.w + ew * 0.8), -eh * 0.35, -0.35], [s * hd.w * 0.75, -eh * 0.55, -0.08], shade(c, 0.9)); }
    else if (q.ears.round) b.blob([s * hd.w * 0.72, hd.h * 0.95, 0], [ew, eh, 0.025], c, { detail: 0, jitter: 0.05 });
    else b.leaf([s * hd.w * 0.45, hd.h * 0.8, 0.02], [s * (hd.w * 0.55 + ew), hd.h * 0.75, -0.03], [s * (hd.w * 0.7 + ew * 1.5), hd.h * 0.8 + eh, -0.04], c);
    const horn = C('#4a3f35');
    if (q.horns === 'spiral') b.loft([0, 0.35, 0.7, 1].map((t, i) => ({ p: [s * (0.028 + Math.sin(t * 2.6) * 0.06), hd.h * 0.8 + t * 0.3, -0.02 - Math.sin(t * 2) * 0.08] as V3, rx: 0.02 * (1 - i * 0.28) })), { segs: 5, color: horn });
    if (q.horns === 'ossicone') b.loft([{ p: [s * 0.05, hd.h * 0.8, 0], rx: 0.026 }, { p: [s * 0.06, hd.h + 0.16, -0.03], rx: 0.024 }, { p: [s * 0.062, hd.h + 0.2, -0.03], rx: 0.034 }], { segs: 5, paint: (i) => (i ? C('#2b211a') : C('#a0602f')) });
    if (q.horns === 'buffalo') b.loft([{ p: [0, hd.h * 0.95, 0.05], rx: 0.1, ry: 0.08 }, { p: [s * 0.2, hd.h * 0.9, 0.03], rx: 0.085 }, { p: [s * 0.45, hd.h * 0.45, 0], rx: 0.06 }, { p: [s * 0.56, hd.h * 1.1, 0.02], rx: 0.04 }, { p: [s * 0.44, hd.h * 1.7, 0.06], rx: 0.01 }], { segs: 6, color: horn });
    if (q.trunk) b.loft([{ p: [s * 0.2, -hd.h * 0.4, L * 0.55], rx: 0.06 }, { p: [s * 0.27, -hd.h * 0.85, L * 0.85], rx: 0.05 }, { p: [s * 0.26, -hd.h * 0.85, L * 1.3], rx: 0.015 }], { segs: 6, color: C('#efe6d0') });
  }
  if (q.mane?.kind === 'lion') for (let i = 0; i < 22; i++) { const a = (i / 11) * TAU, back = i < 11 ? 0 : 1, r = back ? 0.25 : 0.2; b.bone = back ? Q.neck2 : Q.head; b.blob([Math.cos(a) * r, Math.sin(a) * r * 1.1 - 0.03 - back * 0.06, -0.06 - back * 0.16], [0.11, 0.13, 0.11], mix(C(q.mane.color), C('#9c6a37'), back ? b.rng.next() * 0.3 : 0.4 + b.rng.next() * 0.5), { detail: 0, jitter: 0.3 }); }
  b.pop();
  if (q.trunk) {
    const t0: V3 = [0, hp[1] - 0.45, hp[2] + 0.62]; const gy = hp[1] - 0.45;
    b.loft([{ p: [0, hp[1] - 0.15, hp[2] + 0.45], rx: 0.22, bone: Q.head }, { p: t0, rx: 0.19, bone: Q.trunk }, { p: [0, gy * 0.6, t0[2] + 0.16], rx: 0.14, bone: Q.trunk, bone2: Q.trunk2, w2: 0.6 }, { p: [0, gy * 0.3, t0[2] + 0.18], rx: 0.1, bone: Q.trunk2, bone2: Q.trunk3, w2: 0.6 }, { p: [0, 0.22, t0[2] + 0.24], rx: 0.065, bone: Q.trunk3 }], { segs: 7, paint: (i, s) => shade(coat, 0.92 + ((i + s) % 2) * 0.1) });
  }
  if (q.mane && q.mane.kind !== 'lion') {
    const c = C(q.mane.color);
    if (q.mane.kind === 'crest') for (let i = 0; i < 9; i++) { const t = i / 9, p = at(t), p2 = at(t + 0.12), r = q.neck.r0 + (q.neck.r1 - q.neck.r0) * t, o: V3 = [0, r * cu, -r * su]; b.bone = t < 0.5 ? Q.neck : Q.neck2; b.leaf([0, p[1] + o[1] * 0.9, p[2] + o[2] * 0.9], [0, p2[1] + o[1] * 0.9, p2[2] + o[2] * 0.9], [0, p[1] + o[1] * 1.55 + 0.03, p[2] + o[2] * 1.55], c); }
    else { b.bone = Q.chest; for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI; b.blob([Math.cos(a) * q.chest[0] * 0.95, cy + Math.sin(a) * q.chest[1] * 0.8, z1 * 0.55], [0.09, 0.1, 0.13], c, { detail: 0, jitter: 0.3 }); } }
  }
  // Tail
  const tp: V3 = [0, by + q.rear[1] * 0.5, z0 + 0.03], tu = q.tail.up ?? -0.75, tc = Math.cos(tu), ts = Math.sin(tu), T = (t: number): V3 => [0, tp[1] + ts * q.tail.len * t, tp[2] - tc * q.tail.len * t];
  b.loft([{ p: tp, rx: q.tail.r * 1.6, bone: Q.hip }, { p: T(0.33), rx: q.tail.r, bone: Q.tail }, { p: T(0.66), rx: q.tail.r * 0.8, bone: Q.tail2 }, { p: T(0.92), rx: q.tail.r * 0.7, bone: Q.tail3 }], { segs: 5, color: coat });
  if (q.tail.tuft) { b.bone = Q.tail3; b.blob(T(1), [q.tail.r * 1.7, q.tail.len * 0.1 + 0.03, q.tail.r * 1.7], C(q.tail.tuft), { detail: 0 }); }

  // Legs. Hind legs bend back at the hock, front legs stay almost straight.
  const joints: { p: V3; parent: number }[] = [];
  const leg = (s: number, front: boolean, base: number) => {
    const top = front ? cy : by, r = q.leg.r, x = s * ((front ? q.chest[0] : q.rear[0]) - r * 0.55), z = front ? z1 - q.chest[0] * 0.75 : z0 + q.rear[0] * 0.75, f = q.leg.foot;
    const A: V3 = [x, top, z], K: V3 = [x, top * 0.55, z + (front ? 0.01 : top * 0.07)], H: V3 = [x, top * 0.24, z - (front ? 0 : top * 0.08)], G: V3 = [x, f * 0.5, z + (front ? 0.01 : 0)];
    joints[base] = { p: A, parent: front ? Q.chest : Q.hip }; joints[base + 1] = { p: K, parent: base }; joints[base + 2] = { p: H, parent: base + 1 };
    const rr = striped ? 2 : 1, rings: Ring[] = [{ p: [x, top + r * 0.7, z], rx: r * 0.9, ry: r * 1.6, bone: front ? Q.chest : Q.hip, bone2: base, w2: 0.6 }];
    const seg = (a: V3, c: V3, ra: number, rb: number, bo: number, nx: number) => { for (let i = 1; i <= rr; i++) { const t = i / rr; rings.push({ p: [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t, a[2] + (c[2] - a[2]) * t], rx: ra + (rb - ra) * t, ry: (ra + (rb - ra) * t) * (t < 1 ? 1.2 : 1.05), bone: bo, bone2: nx, w2: t === 1 ? 0.5 : 0 }); } };
    seg(A, [x, (top + K[1]) / 2, (A[2] + K[2]) / 2], r * 1.05, r, base, base); seg([x, (top + K[1]) / 2, z], K, r, r * 0.66, base, base + 1); seg(K, H, r * 0.66, r * 0.45, base + 1, base + 2); seg(H, G, r * 0.45, r * 0.42, base + 2, base + 2);
    b.loft(rings, { segs: 6, paint: (i, sg, p) => q.pattern?.(p, i, sg, 'leg') ?? legC });
    b.bone = base + 2;
    if (kind === 'creature') for (let k = -1; k <= 1; k++) b.loft([{ p: [x, 0.07, z], rx: 0.07 }, { p: [x + k * 0.1, 0.05, z + 0.2], rx: 0.05 }, { p: [x + k * 0.14, 0.02, z + 0.32], rx: 0.01 }], { segs: 5, color: coat });
    else b.loft([{ p: [x, f * 1.1, z - f * 0.1], rx: f * 0.75 }, { p: [x, 0, z + f * 0.3], rx: f, ry: f * 1.15 }], { segs: 6, color: q.leg.hoof ? C(q.leg.hoof) : shade(legC, 0.9) });
  };
  joints[0] = { p: [0, by, z0 * 0.7], parent: -1 }; joints[1] = { p: [0, (by + cy) / 2, 0], parent: 0 }; joints[2] = { p: [0, cy, z1 * 0.6], parent: 1 }; joints[3] = { p: nb, parent: 2 }; joints[4] = { p: at(0.55), parent: 3 }; joints[5] = { p: hp, parent: 4 }; joints[6] = { p: [0, hp[1] - hd.h * 0.4, hp[2] + 0.02], parent: 5 };
  joints[7] = { p: tp, parent: 0 }; joints[8] = { p: T(0.33), parent: 7 }; joints[9] = { p: T(0.66), parent: 8 };
  leg(1, true, Q.FL); leg(-1, true, Q.FR); leg(1, false, Q.BL); leg(-1, false, Q.BR);
  if (q.trunk) { const y = hp[1] - 0.45, z = hp[2] + 0.62; joints[22] = { p: [0, y, z], parent: 5 }; joints[23] = { p: [0, y * 0.6, z + 0.16], parent: 22 }; joints[24] = { p: [0, y * 0.3, z + 0.18], parent: 23 }; }
  return new Rig(b.build(true), joints);
}

export type QuadPose = 'stand' | 'graze' | 'lie' | 'sit' | 'stalk' | 'alert' | 'roar' | 'pounce' | 'dead' | 'lean';
export function poseQuad(r: Rig, kind: QuadKind, pose: QuadPose, speed: number, phase: number, time: number, top: number, look = 0) {
  r.reset();
  const { sin, cos, max } = Math, q = QUADS[kind] as Quad, go = clamp(speed / (top * 0.12)), gallop = clamp((speed / top - 0.45) / 0.3), t = time;
  const amp = (0.32 + gallop * 0.5) * go, knee = (0.6 + gallop * 0.7) * go, wag = sin(t * 1.3) * 0.18;
  r.set(Q.tail, 0.1 * sin(t * 0.7) - gallop * 0.5, wag); r.set(Q.tail2, 0, wag * 1.2); r.set(Q.tail3, 0.1, wag);
  const leg = (bo: number, ph: number, front: boolean) => {
    const a = phase + ph, f = sin(a) * amp, k = max(0, cos(a)) * knee;
    r.set(bo, -f - (front ? 0 : gallop * 0.1)); r.set(bo + 1, front ? k : k * 0.9); r.set(bo + 2, front ? k * 0.5 : -k * 0.35);
  };
  const g = gallop; // blends walk footfalls into a gallop
  leg(Q.FL, 1.57 * (1 - g) + 0.4 * g, true); leg(Q.FR, 4.71 * (1 - g) + 0 * g, true); leg(Q.BL, 0 * (1 - g) + 3.4 * g, false); leg(Q.BR, 3.14 * (1 - g) + 3.0 * g, false);
  r.off.y = sin(phase * 2) * 0.012 * go * q.hip + gallop * sin(phase) * 0.05 * q.hip; r.set(Q.spine, gallop * cos(phase) * 0.14); r.set(Q.chest, -gallop * cos(phase) * 0.12);
  r.set(Q.neck, sin(phase * 2) * 0.03 * go + sin(t * 0.5) * 0.03 + gallop * 0.25, look * 0.5); r.set(Q.head, 0, look * 0.5 + sin(t * 0.37) * 0.08);
  if (q.trunk) { r.set(Q.trunk, 0.06 * sin(t * 0.8), 0.1 * sin(t * 0.5)); r.set(Q.trunk2, 0.1 * sin(t * 0.8 + 0.5), 0.14 * sin(t * 0.5)); r.set(Q.trunk3, 0.15 * sin(t * 0.8 + 1)); }
  const bend = (fl: number, fs: number, bl: number, bs: number) => { for (const o of [Q.FL, Q.FR]) { r.set(o, fl); r.set(o + 1, fs); r.set(o + 2, -fs * 0.4); } for (const o of [Q.BL, Q.BR]) { r.set(o, bl); r.set(o + 1, bs); r.set(o + 2, -bs * 0.7); } };
  const down = clamp((q.neck.up + 0.75) / (q.neck.len > 1 ? 1.15 : 1), 0.5, 2);
  switch (pose) {
    case 'graze':
      if (q.trunk) { r.set(Q.trunk, 0.2 + 0.2 * sin(t)); r.set(Q.trunk2, 0.5 + 0.4 * sin(t)); r.set(Q.trunk3, 1 + 0.4 * sin(t)); }
      else if (kind === 'giraffe') { r.set(Q.neck, -0.12 + sin(t * 0.6) * 0.06); r.set(Q.head, -0.35 + sin(t * 3) * 0.04); }
      else { r.set(Q.neck, down * 0.85, sin(t * 0.4) * 0.15); r.set(Q.neck2, down * 0.4); r.set(Q.head, -down * 0.35 + sin(t * 5) * 0.03); r.set(Q.jaw, 0.06 + sin(t * 6) * 0.05); } break;
    case 'lie': r.off.y = -(q.hip - q.rear[1] * 0.55) + q.rear[1] * 0.95; bend(-1.35, 2.3, -1.5, 2.2); break;
    case 'sit': r.off.pitch = -0.72; r.off.y = -q.hip * 0.4; for (const o of [Q.BL, Q.BR]) { r.set(o, -0.75); r.set(o + 1, 1.9); r.set(o + 2, -0.6); } for (const o of [Q.FL, Q.FR]) { r.set(o, 0.72); r.set(o + 1, 0); } r.set(Q.neck, 0.5 + sin(t * 0.5) * 0.05, look * 0.5 + sin(t * 0.23) * 0.3); break;
    case 'stalk': r.off.y -= q.hip * 0.14; for (const o of [Q.FL, Q.FR]) { r.target[o * 3] -= 0.35; r.target[(o + 1) * 3] += 0.75; } for (const o of [Q.BL, Q.BR]) { r.target[o * 3] -= 0.3; r.target[(o + 1) * 3] += 0.5; } r.set(Q.neck, 0.42, look * 0.5); r.set(Q.head, -0.38); break;
    case 'alert': r.set(Q.neck, -0.12, look * 0.6); r.set(Q.head, -0.04, look * 0.5); break;
    case 'roar': r.set(Q.neck, 0.32); r.set(Q.head, -0.3 + sin(t * 22) * 0.02); r.set(Q.jaw, 0.62); break;
    case 'pounce': r.off.pitch = -0.35; bend(-1.1, 0.5, 0.7, 0.3); r.set(Q.jaw, 0.5); r.set(Q.head, -0.2); break;
    case 'lean': r.off.pitch = -0.95; r.off.y = 0.2; for (const o of [Q.FL, Q.FR]) r.set(o, -1.0); for (const o of [Q.BL, Q.BR]) r.set(o, 0.85); break;
    case 'dead': r.off.roll = 1.5; r.off.y = -(q.hip - q.rear[1] * 0.55) + q.rear[0]; bend(-0.2, 0.2, 0.15, 0.2); r.set(Q.neck, 0.2); break;
  }
}

/** A snake: one tapering tube with a bone in every section. */
export function buildSnake(len: number, r: number, top: string, belly: string, hood = false): { rig: Rig; n: number; seg: number } {
  const n = 14, seg = len / n, b = new MeshBuilder(3), rings: Ring[] = [], joints: { p: V3; parent: number }[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, w = i === n ? 0.55 : i === n - 1 ? 1.15 : i === n - 2 ? 0.75 : Math.min(1, 0.12 + t * 2.4) * (t > 0.75 ? 0.85 : 1), h = hood && (i === n - 2 || i === n - 3) ? 2.6 : 1;
    rings.push({ p: [0, r, i * seg], rx: r * w * h, ry: r * w * 0.85, bone: Math.min(i, n - 1) });
    if (i < n) joints.push({ p: [0, r, i * seg], parent: i - 1 });
  }
  b.loft(rings, { segs: 6, paint: (i, s) => (s >= 3 ? C(belly) : i % 3 === 0 ? shade(C(top), 0.85) : C(top)) });
  b.bone = n - 1;
  for (const s of [-1, 1]) b.box([s * r * 0.7, r * 1.5, len - seg * 0.45], [r * 0.3, r * 0.3, r * 0.3], C('#ffdf6b'));
  return { rig: new Rig(b.build(true), joints), n, seg };
}
/** `raise` lifts the front of the body off the ground (0..1). */
export function poseSnake(r: Rig, n: number, time: number, speed: number, raise: number, sway = 0) {
  r.reset();
  for (let i = 1; i < n; i++) {
    const t = i / n, front = clamp((t - 0.5) / 0.5);
    r.set(i, raise > 0 ? (i === Math.round(n * 0.55) ? -1.35 * raise : i === n - 1 ? 1.25 * raise : 0) : 0, Math.sin(time * (2 + speed * 3) - i * 0.85) * 0.42 * (1 - raise * front) + sway * front * 0.12);
  }
}

/** A bird with folding wings. Bones: body, left wing (2), right wing (2), neck. */
export function buildBird(kind: 'vulture' | 'parrot' | 'weaver'): Rig {
  const b = new MeshBuilder(9), s = kind === 'vulture' ? 1 : kind === 'parrot' ? 0.34 : 0.2, [bc, wc, hc] = kind === 'vulture' ? ['#5a4a3c', '#3a302a', '#c9a790'] : kind === 'parrot' ? ['#3f9a4a', '#c43c32', '#d8b23a'] : ['#d9b03c', '#7b6a35', '#3a3028'];
  b.push([0, 0, 0], [0, 0, 0], s);
  b.loft([{ p: [0, 0.3, -0.35], rx: 0.04 }, { p: [0, 0.34, -0.15], rx: 0.13, ry: 0.12 }, { p: [0, 0.38, 0.1], rx: 0.15, ry: 0.16 }, { p: [0, 0.43, 0.26], rx: 0.08 }], { segs: 7, color: C(bc) });
  b.leaf([-0.06, 0.31, -0.3], [0.06, 0.31, -0.3], [0.1, 0.28, -0.62], C(wc)); b.leaf([-0.06, 0.31, -0.3], [0.1, 0.28, -0.62], [-0.1, 0.28, -0.62], C(wc));
  b.bone = 5; b.loft([{ p: [0, 0.43, 0.22], rx: 0.06 }, { p: [0, 0.56, 0.32], rx: 0.035 }, { p: [0, 0.62, 0.36], rx: 0.055 }, { p: [0, 0.61, 0.44], rx: 0.03 }, { p: [0, 0.57, 0.5], rx: 0.008 }], { segs: 6, paint: (i) => (i > 2 ? C('#4a4038') : C(hc)) });
  for (const k of [1, -1]) { const o = k > 0 ? 1 : 3; b.bone = o; b.leaf([k * 0.1, 0.42, 0.2], [k * 0.62, 0.43, 0.22], [k * 0.62, 0.41, -0.16], C(wc)); b.leaf([k * 0.1, 0.42, 0.2], [k * 0.62, 0.41, -0.16], [k * 0.1, 0.4, -0.14], C(bc)); b.bone = o + 1; b.leaf([k * 0.62, 0.43, 0.22], [k * 1.2, 0.43, 0.04], [k * 0.62, 0.41, -0.16], C(wc)); b.leaf([k * 1.2, 0.43, 0.04], [k * 1.1, 0.42, -0.2], [k * 0.62, 0.41, -0.16], shade(C(wc), 0.8)); }
  b.bone = 0; for (const k of [-1, 1]) b.limb([k * 0.05, 0.28, 0], [k * 0.06, 0, 0.02], 0.02, 0.015, C('#8a7a66'), 4);
  b.pop();
  return new Rig(b.build(true), ([{ p: [0, 0.38, 0], parent: -1 }, { p: [0.1, 0.42, 0.05], parent: 0 }, { p: [0.62, 0.42, 0.05], parent: 1 }, { p: [-0.1, 0.42, 0.05], parent: 0 }, { p: [-0.62, 0.42, 0.05], parent: 3 }, { p: [0, 0.43, 0.22], parent: 0 }] as { p: V3; parent: number }[]).map((j) => ({ p: j.p.map((v) => v * s) as V3, parent: j.parent })));
}
export function poseBird(r: Rig, mode: 'soar' | 'flap' | 'perch', t: number) {
  r.reset();
  if (mode === 'perch') { r.set(1, 0, 1.15, -0.35); r.set(2, 0, 1.4, 0); r.set(3, 0, -1.15, 0.35); r.set(4, 0, -1.4, 0); r.set(5, Math.sin(t * 0.8) * 0.2, Math.sin(t * 0.5) * 0.7); return; }
  const f = mode === 'flap' ? Math.sin(t * 9) * 0.75 : 0.14 + Math.sin(t * 0.9) * 0.05;
  r.set(1, 0, 0, f); r.set(2, 0, 0, f * 0.6); r.set(3, 0, 0, -f); r.set(4, 0, 0, -f * 0.6); r.off.roll = mode === 'soar' ? 0.3 : 0;
}
