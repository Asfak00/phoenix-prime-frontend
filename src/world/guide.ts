import * as THREE from "three";
import { env, useEnv, OUT } from "./env";
import { Feathers } from "./phoenix";

/** One feather the phoenix lets fall. It drifts from room to room, and where it lands, something begins. */
export class Guide {
  group = new THREE.Group(); private f: Feathers; private root = { value: new THREE.Matrix4() }; private halo: THREE.Mesh; private halfway = new THREE.Vector3(); private last = new THREE.Vector3(); private speed = new THREE.Vector3();
  constructor() {
    this.f = new Feathers(1, 16, { ...useEnv(), uRoot: this.root, uEmber: { value: 0.75 } }); this.f.look(0, { len: 0.36, wide: 0.105, tip: 0.12, c: [new THREE.Color("#7a1a6a"), new THREE.Color("#e4501a"), new THREE.Color("#ffc23a")] }); new THREE.Matrix4().setPosition(-0.18, 0, 0).toArray(this.f.m.array, 0); this.f.shape.setZ(0, 0.32);
    this.halo = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uOn: { value: 1 } }, vertexShader: `varying vec2 vUv; void main(){ vUv = uv; vec4 p = viewMatrix * vec4(modelMatrix[3].xyz, 1.0); p.xy += position.xy; p.z += 0.02; gl_Position = projectionMatrix * p; }`,
      fragmentShader: `varying vec2 vUv; uniform float uOn; void main(){ float r = length(vUv - 0.5) * 2.0; gl_FragColor = vec4(vec3(1.0, 0.5, 0.14) * pow(max(1.0 - r, 0.0), 2.6) * 0.34 * uOn, 1.0); ${OUT} }` })); this.halo.frustumCulled = false;
    this.group.add(this.f.mesh, this.halo);
  }
  tick(p: number[], time: number, dt: number) {
    this.group.visible = p[3] > 0.02; if (!this.group.visible) return;
    const rest = p[4], sway = 1 - rest * 0.9; this.halfway.set(p[0] + Math.sin(time * 1.1) * 0.09 * sway, p[1] + Math.sin(time * 1.9) * 0.05 * sway + rest * 0.0, p[2] + Math.cos(time * 0.9) * 0.05 * sway);
    if (dt) { this.speed.lerp(this.halfway.clone().sub(this.last).divideScalar(Math.max(dt, 0.008)), 0.08); } this.last.copy(this.halfway);
    const e = new THREE.Euler(0.35 * sway * Math.sin(time * 1.1 + 1) + 0.25 - THREE.MathUtils.clamp(this.speed.z * 0.2, -0.6, 0.6), time * 0.25 * sway + 0.6, 0.5 * sway * Math.sin(time * 1.4) - THREE.MathUtils.clamp(this.speed.x * 0.25, -0.8, 0.8) + 0.18, "YXZ"), k = Math.min(1, p[3]);
    this.root.value.compose(this.halfway, new THREE.Quaternion().setFromEuler(e), new THREE.Vector3(k, k, k)); this.halo.position.copy(this.halfway); this.halo.updateMatrixWorld(); (this.halo.material as THREE.ShaderMaterial).uniforms.uOn.value = p[3] * (0.28 + 0.62 * env.uNight.value + 0.1 * Math.sin(time * 2.3));
  }
}
/** Sparks that leave the phoenix. */
export class Sparks {
  points: THREE.Points; private pos: Float32Array; private vel: Float32Array; private life: Float32Array; private size: Float32Array; private next = 0;
  constructor(private n = 170) {
    this.pos = new Float32Array(n * 3).fill(-999); this.vel = new Float32Array(n * 3); this.life = new Float32Array(n); this.size = new Float32Array(n).fill(1); const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3)); g.setAttribute("aLife", new THREE.BufferAttribute(this.life, 1)); g.setAttribute("aSize", new THREE.BufferAttribute(this.size, 1));
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uPx: { value: 1 } }, vertexShader: `attribute float aLife, aSize; uniform float uPx; varying float vL; void main(){ vL = aLife; vec4 p = viewMatrix * vec4(position, 1.0); gl_PointSize = uPx * 0.045 * aSize * (0.35 + aLife) / max(-p.z, 0.1); gl_Position = projectionMatrix * p; }`,
      fragmentShader: `varying float vL; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(mix(vec3(1.0, 0.22, 0.05), vec3(1.0, 0.72, 0.25), vL) * pow(max(1.0 - r, 0.0), 1.7) * vL * 1.8, 1.0); ${OUT} }` })); this.points.frustumCulled = false;
  }
  /** A handful of sparks that fly out from one point. big: bigger and faster for places far away. */
  burst(at: THREE.Vector3, count: number, big: number) {
    for (let q = 0; q < count; q++) { const i = this.next++ % this.n, a = Math.random() * Math.PI * 2, s = (0.35 + Math.random() * 0.75) * big; at.toArray(this.pos, i * 3); this.vel[i * 3] = Math.cos(a) * s; this.vel[i * 3 + 1] = (0.25 + Math.random() * 0.9) * big; this.vel[i * 3 + 2] = Math.sin(a) * s * 0.6; this.life[i] = 0.65 + Math.random() * 0.35; this.size[i] = big * (0.6 + Math.random() * 0.7); }
  }
  tick(from: THREE.Matrix4, dt: number, on: number) {
    const v = new THREE.Vector3(), make = Math.random() < on * dt * 26 ? 1 : 0;
    if (make) { const i = this.next++ % this.n; v.set((Math.random() - 0.5) * 1.5, (Math.random() - 0.5) * 0.2, -0.5 - Math.random() * 0.9).applyMatrix4(from); v.toArray(this.pos, i * 3); this.vel[i * 3] = (Math.random() - 0.5) * 0.3; this.vel[i * 3 + 1] = 0.05 + Math.random() * 0.2; this.vel[i * 3 + 2] = (Math.random() - 0.5) * 0.3; this.life[i] = this.size[i] = 1; }
    for (let i = 0; i < this.n; i++) if (this.life[i] > 0) { this.life[i] = Math.max(0, this.life[i] - dt * 0.55); for (let k = 0; k < 3; k++) this.pos[i * 3 + k] += (this.vel[i * 3 + k] + Math.sin(this.pos[i * 3 + 1] * 4 + i) * 0.05) * dt; }
    this.points.geometry.attributes.position.needsUpdate = this.points.geometry.attributes.aLife.needsUpdate = this.points.geometry.attributes.aSize.needsUpdate = true;
  }
}
