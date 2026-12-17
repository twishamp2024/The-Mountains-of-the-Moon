import * as THREE from 'three';

/** Shared uniforms and materials. Vertex colours carry nearly all surface detail, so there are no textures. */
export const shared = { time: { value: 0 }, wind: { value: 0.5 }, player: { value: new THREE.Vector3(0, -999, 0) } };

const flat = { vertexColors: true, flatShading: true } as const;
export const solid = new THREE.MeshLambertMaterial({ ...flat });
export const solidDouble = new THREE.MeshLambertMaterial({ ...flat, side: THREE.DoubleSide });
export const glow = new THREE.MeshBasicMaterial({ vertexColors: true });

function swaying(amount: number, bend: boolean) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: !bend }); // grass is lit like the ground it grows on
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = shared.time; s.uniforms.uWind = shared.wind; s.uniforms.uPlayer = shared.player;
    s.vertexShader = 'uniform float uTime; uniform float uWind; uniform vec3 uPlayer;\n' + s.vertexShader.replace('#include <begin_vertex>', `
      vec3 transformed = vec3(position);
      #ifdef USE_INSTANCING
        vec3 wp = (modelMatrix * instanceMatrix * vec4(0.,0.,0.,1.)).xyz;
      #else
        vec3 wp = modelMatrix[3].xyz;
      #endif
      float h = max(position.y, 0.);
      float g = sin(uTime*1.3 + wp.x*.11 + wp.z*.07) + .5*sin(uTime*2.9 + wp.x*.31 + position.x);
      float a = h*h*${amount.toFixed(4)}*(.35+uWind);
      transformed.x += g*a; transformed.z += cos(uTime*1.1 + wp.z*.13)*a*.6;
      ${bend ? `vec2 d = wp.xz - uPlayer.xz; float q = smoothstep(1.3,.2,length(d))*step(abs(wp.y-uPlayer.y),1.6);
      transformed.y *= 1. - .62*q;` : ''}
      transformed.y *= smoothstep(.45, ${bend ? '2.1' : '1.2'}, distance(wp.xz, cameraPosition.xz)); // nothing grows into the lens`);
  };
  m.customProgramCacheKey = () => `sway${amount}${bend}`;
  return m;
}
export const treeMat = swaying(0.0016, false);
export const bushMat = swaying(0.018, false);
export const grassMat = swaying(0.05, true);
