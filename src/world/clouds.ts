import * as THREE from "three";
import { LIGHT, OUT, rand, useEnv } from "./env";

/** The sea of clouds between the field and the house. Soft lit puffs, painted once into a small picture. */
function puffs(renderer: THREE.WebGLRenderer) {
  const t = new THREE.WebGLRenderTarget(1024, 512, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: /* glsl */ `varying vec2 vUv; float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6.0-15.0)+10.0); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
    float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 7; i++) { s += a * n(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.53; } return s; }
    float dens(vec2 p, float k){ vec2 w = vec2(fbm(p * 1.7 + k * 17.0), fbm(p * 1.7 + k * 31.0 + 5.2)) - 0.5; float f = fbm(p * 2.6 + w * 1.5 + k * 9.0), r = length(p * vec2(0.92, 1.25) + w * 0.42); return smoothstep(0.0, 0.62, (f - 0.42) * 1.5 + 0.92 - r * 1.15) * smoothstep(1.0, 0.78, max(abs(p.x), abs(p.y))); }
    void main(){ vec2 g = vUv * vec2(4.0, 2.0), id = floor(g), p = fract(g) * 2.0 - 1.0; float k = id.x + id.y * 4.0 + 1.0, d = dens(p, k); vec2 e = vec2(0.09, 0.0); gl_FragColor = vec4(d, clamp((d - dens(p + e.xy, k)) * 1.1 + 0.5, 0.0, 1.0), clamp((d - dens(p + e.yx, k)) * 1.1 + 0.5, 0.0, 1.0), 1.0); }` });
  const s = new THREE.Scene(), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); q.frustumCulled = false; s.add(q); renderer.setRenderTarget(t); renderer.render(s, new THREE.Camera()); renderer.setRenderTarget(null); q.geometry.dispose(); m.dispose(); return t;
}
export const DECK = 19; // height of the cloud layer, in metres

export class Clouds {
  group = new THREE.Group(); private map: THREE.WebGLRenderTarget; private u; private g: THREE.InstancedBufferGeometry;
  constructor(renderer: THREE.WebGLRenderer, small: boolean) {
    this.map = puffs(renderer); const r = rand(23), list: number[][] = [], n = small ? 46 : 84;
    for (let i = 0; i < n; i++) { const far = Math.pow(i / n, 1.5), z = 74 - far * 250, wide = 26 + far * 120, x = (((i * 0.61803) % 1) * 2 - 1) * wide, size = 11 + far * 30 + r() * 9; list.push([x, DECK - 3 - far * 2 + (r() - 0.5) * 5, z, size, Math.floor(r() * 8), (r() - 0.5) * 0.5, 0.75 + r() * 0.25, r()]); }
    list.sort((a, b) => a[2] - b[2]); const g = (this.g = new THREE.InstancedBufferGeometry()), q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute("position", q.attributes.position); g.setAttribute("uv", q.attributes.uv); g.setAttribute("aAt", new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((a) => a.slice(0, 4))), 4)); g.setAttribute("aLook", new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((a) => a.slice(4))), 4)); g.instanceCount = n;
    this.u = { ...useEnv(), tPuff: { value: this.map.texture }, uOn: { value: 0 }, uSplit: { value: 14 } };
    /* drawn in two halves, behind and in front of the letters */
    for (const near of [0, 1]) {
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, defines: { NEAR: near }, uniforms: this.u,
        vertexShader: /* glsl */ `attribute vec4 aAt, aLook; uniform float uTime, uSplit; varying vec2 vUv, vTurn; varying vec3 vP; varying float vA, vTop;
        void main(){ vec3 c = aAt.xyz; c.x += sin(uTime * 0.05 + aLook.w * 6.0) * 2.4 + uTime * 0.12; float d = -(viewMatrix * vec4(c, 1.0)).z; vA = aLook.z * smoothstep(1.5, 9.0, d);
          if (d < 0.5 || (NEAR == 1) != (d < uSplit)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          float a = aLook.y + sin(uTime * 0.04 + aLook.w * 9.0) * 0.05; vTurn = vec2(cos(a), sin(a)); vec2 q = mat2(vTurn.x, vTurn.y, -vTurn.y, vTurn.x) * position.xy * aAt.w * vec2(1.5, 0.86); vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); vP = c + right * q.x + up * q.y; vTop = position.y + 0.5;
          vUv = (vec2(mod(aLook.x, 4.0), floor(aLook.x / 4.0)) + uv) / vec2(4.0, 2.0); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`,
        fragmentShader: /* glsl */ `varying vec2 vUv, vTurn; varying vec3 vP; varying float vA, vTop; uniform sampler2D tPuff; uniform float uOn; uniform vec3 uCloudLit, uCloudDark; ${LIGHT}
        void main(){ vec3 t = texture2D(tPuff, vUv).rgb; float a = t.r * vA * uOn; if (a < 0.004) discard; vec3 v = normalize(vP - cameraPosition); vec2 g = (t.gb - 0.5) * 2.0; g = vec2(g.x * vTurn.x - g.y * vTurn.y, g.x * vTurn.y + g.y * vTurn.x); vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
          float side = dot(uSunDir, right), lit = clamp(0.30 + g.y * 1.25 + g.x * side * 1.1 + vTop * 0.34, 0.0, 1.0), s = max(dot(v, uSunDir), 0.0), thin = 1.0 - t.r;
          vec3 c = mix(uCloudDark * 0.42, uCloudLit * 0.74, lit * lit) + uSunCol * (pow(s, 8.0) * (0.02 + thin * 0.20) + pow(s, 60.0) * thin * 0.8) + uSunCol * lit * lit * 0.05; gl_FragColor = vec4(air(c, vP, cameraPosition), a * 0.94); ${OUT} }` }));
      m.frustumCulled = false; m.renderOrder = near ? 26 : 21; this.group.add(m);
    }
  }
  /** The layer shows only when the camera is near or above it. From the field the open sky stays free. */
  tick(on: number) { this.u.uOn.value = on; this.group.visible = on > 0.004; }
  dispose() { this.map.dispose(); this.g.dispose(); }
}

/** What floats in the air around the camera: pollen in the sun, petals in the wind, dust in the rooms. It moves with the camera, so it never ends. */
export class Air {
  group = new THREE.Group(); private u = { ...useEnv(), uBox: { value: 14 }, uOn: { value: 1 }, uPx: { value: 500 }, uPetal: { value: 1 } }; private petals: THREE.Mesh;
  constructor(small: boolean) {
    const r = rand(61), seeds = (n: number, k: number) => Float32Array.from({ length: n * k }, () => r()), n = small ? 150 : 320, g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(seeds(n, 3), 3)); g.setAttribute("aS", new THREE.BufferAttribute(seeds(n, 1), 1));
    const wrap = `uniform float uTime, uBox; vec3 wrap(vec3 s, vec3 wind){ return mod(s * uBox + wind - cameraPosition, uBox) - uBox * 0.5 + cameraPosition; }`;
    const dust = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: this.u,
      vertexShader: /* glsl */ `attribute float aS; uniform float uPx; varying float vA, vS; ${wrap} void main(){ vec3 k = vec3(1.0) / 14.0 * uBox; vec3 p = wrap(position, vec3(uTime * 0.35 + sin(uTime * 0.5 + aS * 30.0) * 0.5, sin(uTime * 0.37 + aS * 50.0) * 0.6 + uTime * 0.05, cos(uTime * 0.31 + aS * 20.0) * 0.5) * k); vec4 q = viewMatrix * vec4(p, 1.0); float d = -q.z / uBox; vA = smoothstep(0.02, 0.10, d) * smoothstep(0.5, 0.3, d) * (0.45 + 0.55 * sin(uTime * (0.8 + aS) + aS * 40.0)); vS = aS; gl_PointSize = clamp(uPx * (0.010 + 0.014 * aS * aS) * uBox / 14.0 / max(-q.z, 0.05), 1.4, 46.0); gl_Position = projectionMatrix * q; }`,
      fragmentShader: /* glsl */ `varying float vA, vS; uniform float uOn, uNight; uniform vec3 uSunCol; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; if (r > 1.0) discard; vec3 c = mix(uSunCol * 0.42 + vec3(0.12, 0.08, 0.03), vec3(1.5, 0.52, 0.12), uNight * 0.85); gl_FragColor = vec4(c * smoothstep(1.0, 0.15, r) * max(vA, 0.0) * uOn, 1.0); ${OUT} }` })); dust.frustumCulled = false; dust.renderOrder = 28;
    const m = small ? 26 : 54, p = new THREE.InstancedBufferGeometry(), leaf = new THREE.PlaneGeometry(1, 1, 1, 3), at = leaf.attributes.position as THREE.BufferAttribute; for (let i = 0; i < at.count; i++) { const y = at.getY(i) + 0.5, w = [0.12, 0.42, 0.36, 0.02][Math.round(y * 3)]; at.setXYZ(i, Math.sign(at.getX(i)) * w, y - 0.5, 0.22 * Math.sin(y * 3.1)); } leaf.computeVertexNormals(); p.index = leaf.index; p.setAttribute("position", at); p.setAttribute("normal", leaf.attributes.normal); p.setAttribute("aAt", new THREE.InstancedBufferAttribute(seeds(m, 3), 3)); p.setAttribute("aS", new THREE.InstancedBufferAttribute(seeds(m, 1), 1)); p.instanceCount = m;
    this.petals = new THREE.Mesh(p, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: this.u,
      vertexShader: /* glsl */ `attribute vec3 aAt; attribute float aS; uniform float uPetal; varying vec3 vP, vN; varying float vT; ${wrap} vec3 rot(vec3 v, float a, float b){ v = vec3(v.x, cos(a) * v.y - sin(a) * v.z, sin(a) * v.y + cos(a) * v.z); return vec3(cos(b) * v.x + sin(b) * v.z, v.y, -sin(b) * v.x + cos(b) * v.z); }
      void main(){ vec3 c = wrap(aAt, vec3(uTime * (0.9 + aS * 0.6), sin(uTime * 0.6 + aS * 40.0) * 0.8 + uTime * 0.12, uTime * 0.25 + cos(uTime * 0.5 + aS * 21.0) * 0.7)); float d = length(c - cameraPosition), k = 0.13 * uPetal * smoothstep(0.5, 1.6, d) * smoothstep(uBox * 0.5, uBox * 0.38, d), a = uTime * (1.0 + aS * 1.6) + aS * 20.0, b = uTime * 0.7 + aS * 60.0; vN = rot(normal, a, b); vP = c + rot(position * vec3(0.8, 1.7, 1.0), a, b) * k; vT = position.y + 0.5; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`,
      fragmentShader: /* glsl */ `varying vec3 vP, vN; varying float vT; ${LIGHT} void main(){ vec3 v = normalize(cameraPosition - vP), n = normalize(vN); if (dot(n, v) < 0.0) n = -n; gl_FragColor = vec4(air(shade(mix(vec3(0.86, 0.31, 0.01), vec3(0.98, 0.62, 0.05), vT), n, v, 1.0, 1.0), vP, cameraPosition), 1.0); ${OUT} }` })); this.petals.frustumCulled = false; this.group.add(dust, this.petals);
  }
  /** box: how big the cloud of dust is. In a room it is small and close. */
  tick(on: number, box: number, petals: number, px: number) { this.u.uOn.value = on; this.u.uBox.value = box; this.u.uPx.value = px; this.u.uPetal.value = petals; this.petals.visible = petals > 0.02; this.group.visible = on > 0.01 || petals > 0.02; }
}
