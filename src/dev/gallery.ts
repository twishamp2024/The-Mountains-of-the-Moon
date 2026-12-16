/** Development-only page for reviewing generated models. Not part of the production build. */
import * as THREE from 'three';
import { buildBird, buildQuad, buildSnake, poseBird, poseQuad, poseSnake, QUADS, type QuadKind, type QuadPose } from '../gen/animals';
import { buildPerson, posePerson, type Look, type Motion } from '../gen/people';
import * as plants from '../gen/plants';
import { bushMat, solid, treeMat } from '../gen/materials';

const R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); document.body.append(R.domElement);
R.toneMapping = THREE.ACESFilmicToneMapping; R.shadowMap.enabled = true;
const S = new THREE.Scene(); S.background = new THREE.Color('#c9d6cf');
const cam = new THREE.PerspectiveCamera(35, 1, 0.1, 500), sun = new THREE.DirectionalLight('#fff0d8', 3.2); sun.position.set(8, 14, 12); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, far: 80 }); sun.shadow.normalBias = 0.03;
S.add(sun, new THREE.HemisphereLight('#cfe4ff', '#8a7650', 1.6));
const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshLambertMaterial({ color: '#b3a06c' })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; S.add(floor);
const set = new THREE.Group(); S.add(set);
const size = () => { R.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); }; size(); addEventListener('resize', size);
export const LOOKS: Record<string, Look> = {
  shankar: { skin: '#9a6440', hair: '#14100e', shirt: '#d3c39a', trousers: '#8f7b52', hat: 'topi', satchel: true, height: 1.75 },
  alvarez: { skin: '#a8653f', hair: '#8c4a26', beard: '#a2552c', eyes: '#3f7fb0', shirt: '#7f7a5c', trousers: '#5e5340', hat: 'slouch', hatColor: '#6b5238', dress: 'coat', bulk: 1.12, height: 1.8, torn: true },
  sahib: { skin: '#d99a78', hair: '#6b5136', moustache: '#6b5136', shirt: '#e4dcc3', trousers: '#c9b88c', hat: 'topi', bulk: 1.05, height: 1.82 },
  maasai: { skin: '#4d2e1f', dress: 'shuka', height: 1.86, bulk: 0.92 }, matabele: { skin: '#4a2b1d', dress: 'loin', fur: true, hat: 'feathers', height: 1.85 }, shopkeeper: { skin: '#a06b45', dress: 'dhoti', shirt: '#eee8d8', hat: 'turban', hatColor: '#c7632f', moustache: '#1c1613' },
};
const views: Record<string, () => void> = {
  people: () => { Object.values(LOOKS).forEach((l, i) => { const r = buildPerson(l); r.group.position.x = (i - 2.5) * 0.95; r.group.rotation.y = 0.35; const m: Motion = { mode: 'stand', speed: i % 2 ? 1.6 : 0, phase: 1.2, time: i, hold: 'none' }; posePerson(r, m); r.apply(0); set.add(r.group); }); cam.position.set(0, 1.5, 7.6); cam.lookAt(0, 0.95, 0); },
  poses: () => { const ms: Partial<Motion>[] = [{ speed: 1.6, phase: 1.5 }, { speed: 6, phase: 1.2 }, { mode: 'crouch', speed: 1, phase: 1 }, { hold: 'rifle' }, { hold: 'aim' }, { mode: 'sit' }, { mode: 'climb' }, { mode: 'swim', speed: 1.5 }, { mode: 'kneel' }, { mode: 'lie' }];
    ms.forEach((m, i) => { const r = buildPerson(LOOKS.shankar); r.group.position.set((i % 5 - 2) * 1.6, 0, i < 5 ? 0 : 2.4); r.group.rotation.y = 1.1; posePerson(r, { mode: 'stand', speed: 0, phase: 0, time: 1, hold: 'none', ...m }); r.apply(0); set.add(r.group); }); cam.position.set(0, 4, 10); cam.lookAt(0, 0.7, 1); },
  animals: () => { let x = -9, z = -3; (Object.keys(QUADS) as QuadKind[]).forEach((k, i) => { const r = buildQuad(k), w = QUADS[k].len + 1.1; if (i === 5) { x = -10; z = 3; } if (i === 9) { x = -7; z = 7; } r.group.position.set(x + w / 2, 0, z); x += w + 0.4; r.group.rotation.y = 1.25; poseQuad(r, k, 'stand', i % 2 ? 0 : 1.5, 1, 1 + i, 8); r.apply(0); set.add(r.group); }); cam.position.set(0, 6, 24); cam.lookAt(0, 1.3, 0); },
  quadposes: () => { (['stand', 'graze', 'lie', 'sit', 'stalk', 'roar', 'pounce', 'dead'] as QuadPose[]).forEach((p, i) => { for (const [j, k] of (['lion', 'antelope'] as const).entries()) { const r = buildQuad(k); r.group.position.set((i % 8 - 3.5) * 2.4, 0, j * 4 - 2); r.group.rotation.y = 1.1; poseQuad(r, k, p, 0, 1, 1, 8); r.apply(0); set.add(r.group); } }); const s = buildSnake(2.4, 0.04, '#26221f', '#6a6458', true); poseSnake(s.rig, s.n, 1, 0, 1); s.rig.apply(0); s.rig.group.position.set(-3, 0, 5); set.add(s.rig.group); const b = buildBird('vulture'); poseBird(b, 'perch', 1); b.apply(0); b.group.position.set(0, 0, 5); set.add(b.group); const b2 = buildBird('vulture'); poseBird(b2, 'soar', 1); b2.apply(0); b2.group.position.set(2.5, 1, 5); set.add(b2.group); cam.position.set(0, 6, 17); cam.lookAt(0, 0.5, 0); },
  trees: () => { const t = [plants.acacia(2), plants.baobab(3), plants.euphorbia(1), plants.giant(4), plants.giant(5, true), plants.broadleaf(1, '#c8341f'), plants.palm(2), plants.bamboo(1), plants.dead(1), plants.boulder(2)]; let x = -34; t.forEach((s) => { const m = new THREE.Mesh(s.near, s.sway === 'tree' ? treeMat : solid); m.position.set(x, 0, 0); x += 7.5; m.castShadow = m.receiveShadow = true; set.add(m); }); [plants.bush(1), plants.thorn(1), plants.fern(1), plants.elephantGrass(1), plants.flowers(1, '#d9578a'), plants.rock(1), plants.log(1, true), plants.bush(3, '#3d6a33', '#7da04c', '#f2ead6')].forEach((s, i) => { const m = new THREE.Mesh(s.near, s.sway === 'bush' ? bushMat : solid); m.position.set((i - 3.5) * 4, 0, 16); m.castShadow = true; set.add(m); }); cam.position.set(0, 13, 58); cam.lookAt(0, 6, 0); },
};
(window as any).show = (v: string) => { set.clear(); views[v](); R.render(S, cam); R.render(S, cam); };
(window as any).show(new URLSearchParams(location.search).get('v') ?? 'people');
