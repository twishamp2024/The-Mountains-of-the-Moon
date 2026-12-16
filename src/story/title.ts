import * as THREE from 'three';
import { ridge } from '../core/rng';
import { solid } from '../gen/materials';
import { bamboo, broadleaf } from '../gen/plants';
import { C, mix } from '../gen/MeshBuilder';

/** The snow peak of Shankar's dream. It appears only here: he never reaches it. (A11) */
export function buildTitle(): THREE.Object3D {
  const g = new THREE.Group(), n = 96, s = 760, pos: number[] = [], col: number[] = [];
  const H = (x: number, z: number) => { const d = Math.hypot(x * 0.8, z + 330), peak = Math.max(0, 1 - d / 330); return peak ** 1.35 * 235 * (0.72 + ridge(x * 0.008, z * 0.008, 4, 3) * 0.42) + ridge(x * 0.006, z * 0.006, 3, 8) * 34 * Math.min(1, Math.max(0, (-z + 10) / 130)) - 12; };
  const P = (i: number, j: number) => { const x = (i / n - 0.5) * s * 1.5, z = 60 - (j / n) * s; return [x, H(x, z), z]; };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) for (const t of [[P(i, j), P(i + 1, j), P(i, j + 1)], [P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)]]) {
    const y = (t[0][1] + t[1][1] + t[2][1]) / 3, steep = Math.max(...t.map((p) => p[1])) - Math.min(...t.map((p) => p[1])), snow = Math.min(1, Math.max(0, (y - 88 - steep * 1.4) / 22)), c = mix(mix(C('#2f4a35'), C('#5d6670'), Math.min(1, Math.max(0, (y - 30) / 50))), C('#f1f4f6'), snow); t.forEach((p) => { pos.push(...p); col.push(...c); }); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.computeVertexNormals(); g.add(new THREE.Mesh(geo, solid));
  const kinds = [bamboo(1), bamboo(2), broadleaf(4, undefined, '#1d3a2c', '#47684a')]; kinds.forEach((k, q) => { const m = new THREE.InstancedMesh(k.near, solid, 110), o = new THREE.Object3D(); let c = 0; for (let i = 0; i < 900 && c < 110; i++) { const x = (Math.sin(i * 12.9 + q * 5) * 0.5) * 210, z = 22 - Math.abs(Math.sin(i * 78.2 + q)) * 150; if (Math.abs(x) < 9 + (22 - z) * 0.23 && z > -90) continue; o.position.set(x, H(x, z) - 0.5, z); o.rotation.y = i; o.scale.setScalar(0.8 + ((i * 7) % 10) / 18); o.updateMatrix(); m.setMatrixAt(c++, o.matrix); } m.count = c; m.frustumCulled = false; g.add(m); });
  return g;
}
export function titleCamera(cam: THREE.PerspectiveCamera, t: number) { cam.position.set(Math.sin(t * 0.045) * 5, 6.5 + Math.sin(t * 0.08) * 0.5, 52); cam.lookAt(Math.sin(t * 0.03) * 8, 44, -260); if (cam.fov !== 58) { cam.fov = 58; cam.updateProjectionMatrix(); } }
