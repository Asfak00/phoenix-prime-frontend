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
/** The fire that follows the phoenix, and the sparks of every click. Each spark is written once when it is born; the graphics chip moves it. */
export class Sparks {
  points: THREE.Points; private a: Float32Array; private b: Float32Array; private c: Float32Array; private next = 0; private now = 0; private owed = 0; private was = new THREE.Vector3(); private g = new THREE.BufferGeometry(); private u = { ...useEnv(), uPx: { value: 1 }, uNow: { value: 0 } };
  constructor(private n = 900) {
    this.a = new Float32Array(n * 4).fill(-99); this.b = new Float32Array(n * 4).fill(1); this.c = new Float32Array(n * 2); this.g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3)); this.g.setAttribute("aAt", new THREE.BufferAttribute(this.a, 4)); this.g.setAttribute("aGo", new THREE.BufferAttribute(this.b, 4)); this.g.setAttribute("aLook", new THREE.BufferAttribute(this.c, 2)); for (const k of ["aAt", "aGo", "aLook"]) (this.g.attributes[k] as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage);
    this.points = new THREE.Points(this.g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: this.u,
      vertexShader: /* glsl */ `attribute vec4 aAt, aGo; attribute vec2 aLook; uniform float uPx, uNow, uNight; varying vec3 vC; void main(){ float t = (uNow - aAt.w) / aGo.w; if (t < 0.0 || t > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; } float age = uNow - aAt.w, s = aLook.y; vec3 p = aAt.xyz + aGo.xyz * (1.0 - exp(-age * 1.5)) / 1.5;
        p += vec3(sin(age * 2.3 + s * 40.0), 0.0, cos(age * 1.9 + s * 60.0)) * 0.11 * age * aLook.x; p.y += age * age * 0.07 * aLook.x; vec4 q = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * q; gl_PointSize = clamp(uPx * 0.030 * aLook.x * (0.35 + 0.65 * (1.0 - t)) * (0.6 + 0.4 * sin(age * (9.0 + s * 9.0) + s * 30.0)) / max(-q.z, 0.1), 0.8, 60.0);
        vec3 c = mix(vec3(1.0, 0.72, 0.30), vec3(1.0, 0.20, 0.03), smoothstep(0.0, 0.6, t)); vC = c * (1.0 - t) * smoothstep(0.0, 0.06, t + 0.02) * mix(2.6, 2.0, uNight); }`,
      fragmentShader: /* glsl */ `varying vec3 vC; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; if (r > 1.0) discard; gl_FragColor = vec4(vC * pow(1.0 - r, 1.6), 1.0); ${OUT} }` })); this.points.frustumCulled = false; this.points.renderOrder = 27;
  }
  private put(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number) { const i = this.next++ % this.n; this.a.set([x, y, z, this.now - Math.random() * 0.016], i * 4); this.b.set([vx, vy, vz, life], i * 4); this.c.set([size, Math.random()], i * 2); this.dirty = true; } private dirty = false;
  /** A handful of sparks that fly out from one point. big: bigger and faster for places far away. */
  burst(at: THREE.Vector3, count: number, big: number) { for (let q = 0; q < count * 2; q++) { const a = Math.random() * Math.PI * 2, s = (0.3 + Math.random() * 1.1) * big; this.put(at.x, at.y, at.z, Math.cos(a) * s, (0.2 + Math.random() * 1.2) * big, Math.sin(a) * s * 0.6, 0.8 + Math.random() * 1.5, big * (0.5 + Math.random() * 1.1)); } }
  /** Embers that rise from a line of points, used when a title burns away. */
  rise(at: THREE.Vector3, big: number) { this.put(at.x, at.y, at.z, (Math.random() - 0.3) * 0.5 * big, (0.25 + Math.random() * 0.9) * big, (Math.random() - 0.5) * 0.5 * big, 0.9 + Math.random() * 1.6, big * (0.35 + Math.random() * 0.7)); }
  tick(from: THREE.Matrix4, dt: number, on: number, px: number, big: number) {
    this.now += dt; this.u.uNow.value = this.now; this.u.uPx.value = px; const v = new THREE.Vector3(), back = new THREE.Vector3(0, 0, -1).transformDirection(from), here = new THREE.Vector3().setFromMatrixPosition(from), moved = here.clone().sub(this.was).divideScalar(Math.max(dt, 0.008)).clampLength(0, 30); this.was.copy(here); if (moved.length() > 29) moved.set(0, 0, 0); this.owed += on * dt * 95;
    while (this.owed > 1) { this.owed--; const k = Math.random(); if (k < 0.45) v.set((Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.12, -0.55 - Math.random() * 0.9); else { const s = Math.random() < 0.5 ? -1 : 1; v.set(s * (0.5 + Math.random() * 0.75), 0.05 + Math.random() * 0.12, -0.15 - Math.random() * 0.4); } v.applyMatrix4(from); const s = (0.3 + Math.random() * 0.7) * big; this.put(v.x, v.y, v.z, back.x * s + moved.x * 0.25 + (Math.random() - 0.5) * 0.35 * big, back.y * s + moved.y * 0.25 + (0.05 + Math.random() * 0.3) * big, back.z * s + moved.z * 0.25 + (Math.random() - 0.5) * 0.35 * big, 0.8 + Math.random() * 1.7, big * (0.35 + Math.random() * 0.9)); }
    if (this.dirty) { this.dirty = false; for (const k of ["aAt", "aGo", "aLook"]) this.g.attributes[k].needsUpdate = true; }
  }
}
