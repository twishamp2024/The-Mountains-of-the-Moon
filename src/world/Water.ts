import * as THREE from 'three';
import { shared } from '../gen/materials';
import type { WaterBody } from './types';

const mats: THREE.Material[] = [];
function material(color: string) {
  const m = new THREE.MeshPhongMaterial({ color, flatShading: true, transparent: true, opacity: 0.84, shininess: 90, specular: '#9fb3b8', depthWrite: false });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = shared.time; s.uniforms.uWind = shared.wind;
    s.vertexShader = 'uniform float uTime,uWind;\n' + s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = vec3(position);
      vec3 wp = (modelMatrix*vec4(position,1.)).xyz;
      transformed.y += (sin(wp.x*.35+uTime*1.2)+sin(wp.z*.42-uTime*.9+wp.x*.12)+.6*sin((wp.x+wp.z)*.9+uTime*1.9))*.045*(.6+uWind);`);
  };
  mats.push(m);
  return m;
}
/** Lakes, rivers and pools: flat sheets with faceted ripples. */
export function buildWater(bodies: WaterBody[]): THREE.Group {
  const g = new THREE.Group();
  for (const b of bodies) {
    const cell = Math.max(2.5, Math.min(9, Math.max(b.w, b.d) / 70)), geo = new THREE.PlaneGeometry(b.w, b.d, Math.ceil(b.w / cell), Math.ceil(b.d / cell));
    geo.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(geo, material(b.color ?? '#3f7f8c'));
    m.name = b.name; m.position.set(b.x, b.level, b.z); m.receiveShadow = true; m.renderOrder = 1; g.add(m);
  }
  return g;
}
