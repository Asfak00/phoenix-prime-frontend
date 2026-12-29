import * as THREE from "three";
import { LIGHT, OUT, rand, useEnv } from "./env";

/**
 * The phoenix from the logo, built feather by feather.
 * Body faces +z, left wing is +x. Three joints per wing carry about 80 feathers a side; the shader bends each one against the air.
 */
type Feather = { bone: 0 | 1 | 2; at: THREE.Vector3; turn: number; tilt: number; len: number; wide: number; tip: number; c: [THREE.Color, THREE.Color, THREE.Color]; flex: number };
const C = (h: string) => new THREE.Color(h);
export const PLUM = C("#3a0a4a"), VIOLET = C("#6a1470"), WINE = C("#8f1238"), EMBER = C("#e4501a"), ORANGE = C("#ff8a24"), GOLD = C("#ffc23a"), ROSE = C("#c02848");
const mix = (a: THREE.Color, b: THREE.Color, t: number) => a.clone().lerp(b, t);

function blade(seg: number) {
  /* A unit feather: quill at 0, tip at 1 along x, one across z. The shader gives it its outline. */
  const g = new THREE.PlaneGeometry(1, 1, seg, 4); g.rotateX(-Math.PI / 2); g.translate(0.5, 0, 0); return g;
}
const VERT = /* glsl */ `
attribute mat4 aM; attribute vec4 aShape; attribute vec3 aA, aB, aD; attribute float aSeed;
uniform float uTime; uniform mat4 uRoot; varying vec3 vP, vN, vA, vB, vD; varying vec3 vUv; varying float vSeed;
void main(){
  float t = position.x, side = position.z * 2.0;
  /* outline: thin quill, full middle, round or finger-like tip */
  float w = smoothstep(0.0, 0.16, t) * pow(max(1.0 - pow(t, mix(5.0, 3.4, aShape.w)), 0.0), 0.62) * mix(1.0, 0.72 + 0.28 * smoothstep(1.0, 0.35, t), aShape.w);
  float lead = side > 0.0 ? mix(1.0, 0.62, aShape.w) : 1.0;
  vec3 p = vec3(t * aShape.x, 0.0, side * 0.5 * aShape.y * w * lead);
  float bend = aShape.z + 0.012 * sin(uTime * 7.0 + aSeed * 40.0) * t;
  p.y = bend * t * t * aShape.x - abs(side) * abs(side) * 0.05 * aShape.y + side * 0.0;
  p.z -= t * t * aShape.x * 0.06 * aShape.w;
  vec3 n = normalize(vec3(-2.0 * bend * t, 1.0, side * 0.32));
  vec4 q = uRoot * aM * vec4(p, 1.0); vP = q.xyz; vN = mat3(uRoot) * mat3(aM) * n; vA = aA; vB = aB; vD = aD; vUv = vec3(t, side, aShape.w); vSeed = aSeed;
  gl_Position = projectionMatrix * viewMatrix * q;
}`;
const FRAG = /* glsl */ `varying vec3 vP, vN, vA, vB, vD; varying vec3 vUv; varying float vSeed; uniform float uEmber; ${LIGHT}
void main(){
  float t = vUv.x, s = vUv.y; vec3 v = normalize(cameraPosition - vP), n = normalize(vN); if (dot(n, v) < 0.0) n = -n;
  vec3 a = mix(vA, vB, smoothstep(0.05, 0.6, t)); a = mix(a, vD, smoothstep(0.52, 1.02, t + s * s * 0.3 - 0.1));
  float barb = sin((t * 1.0 + abs(s) * 0.16) * 150.0 + vSeed * 20.0) * 0.5 + 0.5; float dist = length(cameraPosition - vP);
  a *= mix(1.0, 0.78 + 0.34 * barb, smoothstep(9.0, 2.0, dist));
  float shaft = smoothstep(0.075, 0.0, abs(s)) * (1.0 - t * 0.6); a = mix(a, vD * 1.1 + 0.05, shaft * 0.5);
  a *= 0.82 + 0.36 * fract(vSeed * 7.31);
  vec3 c = shade(a, n, v, 0.62, mix(0.5, 1.0, smoothstep(0.0, 0.45, t)));
  vec3 hv = normalize(uSunDir + v); c += uSunCol * pow(max(dot(n, hv), 0.0), 26.0) * 0.07;
  float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0); c += uSky * rim * 0.12 * mix(vec3(1.0), a * 2.0, 0.5);
  float heat = smoothstep(0.38, 1.0, t + s * s * 0.12) * (0.72 + 0.28 * sin(uTime * 2.1 + vSeed * 40.0 - t * 5.0)), back = pow(max(dot(-v, uSunDir), 0.0), 2.0);
  c += vD * vD * uEmber * (0.25 + 2.4 * heat * heat) + vec3(1.0, 0.36, 0.06) * uEmber * pow(heat, 5.0) * 1.5; c += vD * uSunCol * back * (0.10 + 0.34 * t) * (1.0 - uNight);
  gl_FragColor = vec4(air(c, vP, cameraPosition), 1.0); ${OUT}
}`;

export class Feathers {
  mesh: THREE.Mesh; m: THREE.InstancedBufferAttribute; shape: THREE.InstancedBufferAttribute;
  constructor(public n: number, seg: number, uniforms: Record<string, THREE.IUniform>) {
    const g = new THREE.InstancedBufferGeometry(), b = blade(seg); g.index = b.index; g.setAttribute("position", b.attributes.position);
    this.m = new THREE.InstancedBufferAttribute(new Float32Array(n * 16), 16); this.shape = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
    this.m.setUsage(THREE.DynamicDrawUsage); this.shape.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute("aM", this.m); g.setAttribute("aShape", this.shape);
    for (const k of ["aA", "aB", "aD"]) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute("aSeed", new THREE.InstancedBufferAttribute(Float32Array.from({ length: n }, (_, i) => (i * 0.61803) % 1), 1)); g.instanceCount = n;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide })); this.mesh.frustumCulled = false;
  }
  look(i: number, f: { len: number; wide: number; tip: number; c: THREE.Color[] }) {
    this.shape.setXYZW(i, f.len, f.wide, 0, f.tip); const a = this.mesh.geometry.attributes;
    (["aA", "aB", "aD"] as const).forEach((k, j) => (a[k] as THREE.BufferAttribute).setXYZ(i, f.c[j].r, f.c[j].g, f.c[j].b));
  }
}

function wingFeathers(): Feather[] {
  const out: Feather[] = [], r = rand(12), V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), D = Math.PI / 180;
  const flight = (t: number): [THREE.Color, THREE.Color, THREE.Color] => [mix(PLUM, VIOLET, r() * 0.7), mix(VIOLET, ROSE, 0.25 + r() * 0.55), mix(EMBER, GOLD, 0.2 + r() * 0.45 * t)];
  /* 10 primaries on the hand: the outer five stand apart like fingers */
  for (let i = 0; i < 10; i++) { const t = i / 9; out.push({ bone: 2, at: V(0.03 + 0.2 * t, -0.002 * i, -0.01 + 0.012 * t), turn: (-72 + 66 * Math.pow(t, 0.9)) * D, tilt: 0.05 - 0.02 * i * 0.3, len: 0.6 + 0.2 * Math.sin(Math.PI * (0.2 + t * 0.62)), wide: 0.118 - 0.02 * t, tip: 0.3 + 0.5 * t, c: flight(1), flex: 1.15 }); }
  /* 13 secondaries on the forearm, 6 tertials by the shoulder */
  for (let i = 0; i < 13; i++) { const t = i / 12; out.push({ bone: 1, at: V(0.01 + 0.32 * t, -0.001 * i, -0.012), turn: (-101 + 26 * t) * D, tilt: 0.04, len: 0.42 + 0.13 * t, wide: 0.1, tip: 0.12, c: flight(0.8), flex: 0.7 }); }
  for (let i = 0; i < 6; i++) { const t = i / 5; out.push({ bone: 0, at: V(0.02 + 0.24 * t, 0.002, -0.02), turn: (-108 + 8 * t) * D, tilt: 0.03, len: 0.3 + 0.1 * t, wide: 0.11, tip: 0.05, c: flight(0.5), flex: 0.45 }); }
  /* coverts: three rows above, two below, each hiding the quills of the row behind it */
  const row = (n: number, len: number, wide: number, y: number, z: number, c: () => [THREE.Color, THREE.Color, THREE.Color]) => {
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n * 2.6, b = Math.min(2, Math.floor(u / 0.95)) as 0 | 1 | 2, f = b === 2 ? (u - 1.9) / 0.7 : (u - b * 0.95) / 0.95, span = [0.27, 0.33, 0.25][b];
      out.push({ bone: b, at: V(span * f, y, z + 0.02 * Math.sin(f * 3)), turn: ([-104, -98 + 24 * f, -72 + 58 * f][b] + (r() - 0.5) * 7) * D, tilt: y > 0 ? 0.05 : -0.05, len: len * (0.9 + r() * 0.2) * (b === 2 ? 1.12 - 0.25 * f : 1), wide, tip: 0.05, c: c(), flex: 0.25 });
    }
  };
  row(24, 0.29, 0.082, 0.012, 0.004, () => [PLUM, mix(VIOLET, WINE, r()), mix(ROSE, ORANGE, r() * 0.7)]);
  row(24, 0.19, 0.07, 0.02, 0.018, () => [PLUM, mix(VIOLET, WINE, r() * 0.8), mix(VIOLET, EMBER, r())]);
  row(26, 0.11, 0.056, 0.026, 0.034, () => [PLUM, VIOLET, mix(VIOLET, ROSE, r())]);
  row(24, 0.25, 0.08, -0.012, 0.006, () => [VIOLET, mix(WINE, EMBER, r() * 0.8), mix(ORANGE, GOLD, r())]);
  row(24, 0.14, 0.066, -0.018, 0.024, () => [PLUM, mix(VIOLET, ROSE, r()), mix(WINE, ORANGE, r())]);
  return out;
}

/** Body as a smooth tube along a curved spine. */
const SPINE: [number, number, number, number][] = [[-0.46, 0.0, 0.028, 0.03], [-0.38, -0.004, 0.07, 0.055], [-0.24, -0.018, 0.116, 0.1], [-0.08, -0.03, 0.148, 0.138], [0.08, -0.026, 0.155, 0.15], [0.21, 0.0, 0.132, 0.134], [0.31, 0.036, 0.096, 0.1], [0.39, 0.075, 0.074, 0.08], [0.46, 0.108, 0.072, 0.077], [0.52, 0.122, 0.069, 0.071], [0.575, 0.118, 0.05, 0.052], [0.61, 0.11, 0.028, 0.034]];
const along = (t: number) => { const x = THREE.MathUtils.clamp(t, 0, 1) * (SPINE.length - 1), i = Math.min(SPINE.length - 2, Math.floor(x)), f = x - i, p = [SPINE[Math.max(0, i - 1)], SPINE[i], SPINE[i + 1], SPINE[Math.min(SPINE.length - 1, i + 2)]]; return [0, 1, 2, 3].map((k) => { const [a, b, c, d] = p.map((q) => q[k]); return 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f * f * f); }) as [number, number, number, number]; };
const surface = (t: number, a: number) => { const [z, y, rx, ry] = along(t); return new THREE.Vector3(Math.cos(a) * rx, y + Math.sin(a) * ry, z); };
function tubeGeometry() {
  const g = new THREE.BufferGeometry(), pos: number[] = [], idx: number[] = [], S = 44, R = 22;
  for (let i = 0; i <= S; i++) for (let k = 0; k <= R; k++) { const p = surface(i / S, (k / R) * Math.PI * 2); pos.push(p.x * 0.95, p.y, p.z); }
  for (let i = 0; i < S; i++) for (let k = 0; k < R; k++) { const a = i * (R + 1) + k; idx.push(a, a + 1, a + R + 1, a + 1, a + R + 2, a + R + 1); }
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function beakGeometry() {
  const g = new THREE.BufferGeometry(), pos: number[] = [], idx: number[] = [], S = 12, R = 12;
  for (let i = 0; i <= S; i++) for (let k = 0; k <= R; k++) {
    const t = i / S, a = (k / R) * Math.PI * 2, rx = 0.027 * Math.pow(1 - t, 0.75), up = Math.sin(a) > 0, ry = (up ? 0.03 : 0.02 * (1 - t * 0.3)) * Math.pow(1 - t, 0.7);
    pos.push(Math.cos(a) * rx, 0.108 + 0.012 * Math.sin(t * 2.2) - 0.052 * Math.pow(t, 2.6) + Math.sin(a) * ry, 0.585 + 0.105 * t - 0.012 * Math.pow(t, 4));
  }
  for (let i = 0; i < S; i++) for (let k = 0; k < R; k++) { const a = i * (R + 1) + k; idx.push(a, a + 1, a + R + 1, a + 1, a + R + 2, a + R + 1); }
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

export class Phoenix {
  group = new THREE.Group(); phase = 0; power = 1; glide = 0; ember = { value: 0.03 };
  private wings: Feather[]; private wing: Feathers; private body: Feathers; private tail: Feathers; private root = { value: new THREE.Matrix4() }; private tailBase: { turn: number; len: number; up: number }[] = [];
  private last = 0; private lift = 0; private solids: THREE.Mesh[] = [];
  constructor(small: boolean) {
    const u = { ...useEnv(), uRoot: this.root, uEmber: this.ember };
    this.wings = wingFeathers(); this.wing = new Feathers(this.wings.length * 2, small ? 5 : 8, u);
    this.wings.forEach((f, i) => { this.wing.look(i, f); this.wing.look(i + this.wings.length, f); });
    this.body = this.dress(u); this.tail = this.fan(u, small);
    const solid = (g: THREE.BufferGeometry, col: string, spec: number) => {
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...u, uCol: { value: C(col) }, uSpec: { value: spec } }, side: THREE.DoubleSide,
        vertexShader: `uniform mat4 uRoot; varying vec3 vP, vN; void main(){ vec4 q = uRoot * modelMatrix * vec4(position, 1.0); vP = q.xyz; vN = mat3(uRoot) * mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * q; }`,
        fragmentShader: /* glsl */ `varying vec3 vP, vN; uniform vec3 uCol; uniform float uSpec, uEmber; ${LIGHT} void main(){ vec3 v = normalize(cameraPosition - vP), n = normalize(vN); if (dot(n, v) < 0.0) n = -n; vec3 c = shade(uCol, n, v, 0.0, 0.9) + uCol * uEmber; vec3 hv = normalize(uSunDir + v); c += (uSunCol + uSky) * (pow(max(dot(n, hv), 0.0), 60.0) + pow(max(dot(n, normalize(v + vec3(0.2, 0.9, 0.1))), 0.0), 90.0) * 0.7) * uSpec; gl_FragColor = vec4(air(c, vP, cameraPosition), 1.0); ${OUT} }` }));
      m.frustumCulled = false; m.matrixAutoUpdate = false; m.updateMatrix(); this.solids.push(m); this.group.add(m); return m;
    };
    solid(tubeGeometry(), "#5a1030", 0.05); solid(beakGeometry(), "#c98a2a", 0.5);
    for (const s of [1, -1]) { const eye = solid(new THREE.SphereGeometry(0.0125, 14, 10), "#120605", 1.6); eye.position.set(s * 0.058, 0.136, 0.545); eye.updateMatrix(); const ring = solid(new THREE.TorusGeometry(0.0125, 0.0036, 8, 18), "#f0b030", 0.4); ring.position.set(s * 0.0615, 0.136, 0.5455); ring.rotation.y = s * 1.25; ring.updateMatrix(); }
    this.group.add(this.wing.mesh, this.body.mesh, this.tail.mesh); this.group.matrixAutoUpdate = false;
    this.pose(0);
  }
  /** Small overlapping feathers over the whole body, plus the golden crest. */
  private dress(u: Record<string, THREE.IUniform>) {
    const r = rand(77), list: { m: THREE.Matrix4; len: number; wide: number; bend: number; c: THREE.Color[] }[] = [], X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
    const put = (t: number, a: number, len: number, wide: number, lift: number, c: THREE.Color[], bend = 0.12) => {
      const p = surface(t, a), back = surface(t - 0.03, a).sub(p).normalize(), side = surface(t, a + 0.1).sub(p).normalize(); Y.crossVectors(back, side).normalize(); if (Y.dot(new THREE.Vector3(p.x, p.y - along(t)[1], 0)) < 0) Y.negate();
      X.copy(back).multiplyScalar(Math.cos(lift)).addScaledVector(Y, Math.sin(lift)).normalize(); Z.crossVectors(X, Y).normalize(); Y.crossVectors(Z, X); list.push({ m: new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(p.addScaledVector(Y, 0.002)), len, wide, bend: -bend, c });
    };
    for (let i = 0; i < 27; i++) {
      const t = 0.97 - i * 0.0335, [, , rx] = along(t), n = Math.max(7, Math.round(rx * 175)), neck = THREE.MathUtils.smoothstep(t, 0.5, 0.78), face = THREE.MathUtils.smoothstep(t, 0.84, 0.95);
      for (let k = 0; k < n; k++) {
        const a = ((k + (i % 2) * 0.5) / n) * Math.PI * 2 + (r() - 0.5) * 0.1, under = THREE.MathUtils.smoothstep(-Math.sin(a), -0.35, 0.75), len = THREE.MathUtils.lerp(0.115, 0.042, neck) * (0.85 + r() * 0.3) * (1 - face * 0.35);
        const top = mix(PLUM, VIOLET, r()), low = mix(WINE, EMBER, r());
        const base = mix(top, low, under * 0.8 + neck * 0.15), edge = mix(mix(VIOLET, ROSE, r()), mix(ORANGE, GOLD, r()), Math.min(1, under * 0.85 + neck * 0.3 * r()));
        put(t, a, len, len * 0.56, 0.12 + r() * 0.1, [mix(base, PLUM, 0.4), base, mix(edge, GOLD, face * 0.35 * r())]);
      }
    }
    for (let i = 0; i < 15; i++) { const t = 0.845 + (i % 5) * 0.021, a = Math.PI / 2 + ((i % 3) - 1) * 0.34 + (r() - 0.5) * 0.1; put(t, a, 0.13 + r() * 0.075, 0.021, 0.62 + r() * 0.34, [mix(EMBER, WINE, 0.3), ORANGE, GOLD], 0.3); }
    const f = new Feathers(list.length, 3, u); list.forEach((x, i) => { f.look(i, { len: x.len, wide: x.wide, tip: 0.02, c: x.c }); f.shape.setZ(i, x.bend); x.m.toArray(f.m.array, i * 16); }); return f;
  }
  private fan(u: Record<string, THREE.IUniform>, small: boolean) {
    const r = rand(31), n = 16, f = new Feathers(n + 8, small ? 7 : 12, u);
    for (let i = 0; i < n; i++) { const t = i / (n - 1) * 2 - 1, len = 1.02 - Math.abs(t) * 0.34 + (i % 2) * 0.09; this.tailBase.push({ turn: t * 0.56, len, up: -Math.abs(t) * 0.012 }); f.look(i, { len, wide: 0.1, tip: 0.55, c: [mix(PLUM, WINE, 0.5), mix(WINE, EMBER, 0.35 + r() * 0.5), mix(ORANGE, GOLD, r())] }); }
    for (let i = 0; i < 8; i++) { const t = (i / 7) * 2 - 1; this.tailBase.push({ turn: t * 0.36, len: 0.34, up: 0.022 }); f.look(n + i, { len: 0.32 + r() * 0.07, wide: 0.085, tip: 0.05, c: [PLUM, mix(VIOLET, ROSE, r()), mix(ROSE, ORANGE, r())] }); }
    return f;
  }
  /** One wingbeat: power on the way down, folded and quick on the way up. */
  tick(dt: number, still = false) {
    if (!still) this.phase += dt * Math.PI * 2 * (0.92 + this.power * 0.5) * (1 - this.glide * 0.88);
    this.pose(dt);
  }
  private pose(dt: number) {
    const p = this.phase, k = (0.25 + 0.75 * this.power) * (1 - this.glide * 0.82), warp = p + 0.42 * Math.sin(p), beat = Math.sin(warp), fold = Math.max(0, Math.cos(warp)), D = Math.PI / 180;
    const up = (12 + 34 * beat * k + this.glide * 5) * D, elbow = (-8 - 22 * k * Math.sin(warp - 0.75)) * D, wrist = (-3 - 20 * k * Math.sin(warp - 1.35)) * D;
    const sweep0 = (10 - 6 * k * fold) * D, sweep1 = (-17 - 26 * k * fold) * D, sweep2 = (12 + 40 * k * fold) * D, twist = (-7 + 15 * k * Math.cos(warp)) * D;
    const speed = dt ? THREE.MathUtils.clamp((beat - this.last) / Math.max(dt, 0.001), -5, 5) : 0; this.last = beat; this.lift += (speed * k - this.lift) * Math.min(1, dt * 14);
    const S = new THREE.Matrix4(), T = new THREE.Matrix4(), E = new THREE.Euler(), J: THREE.Matrix4[] = [];
    S.makeRotationFromEuler(E.set(twist, 0, up, "ZYX")).setPosition(0.1, 0.055, 0.17); S.multiply(T.makeRotationY(-sweep0)); J.push(S.clone());
    S.multiply(T.makeTranslation(0.27, 0, 0)).multiply(T.makeRotationZ(elbow)).multiply(T.makeRotationY(-sweep1)); J.push(S.clone());
    S.multiply(T.makeTranslation(0.33, 0, 0)).multiply(T.makeRotationZ(wrist)).multiply(T.makeRotationY(-sweep2)); J.push(S.clone());
    const n = this.wings.length, M = new THREE.Matrix4(), flip = new THREE.Matrix4().makeScale(-1, 1, 1), arr = this.wing.m.array;
    for (let i = 0; i < n; i++) {
      const f = this.wings[i], close = f.bone === 2 ? 1 - 0.34 * k * fold : 1;
      M.makeRotationFromEuler(E.set(0, -f.turn * (f.bone === 2 ? 2 - close : 1), f.tilt, "YZX")).setPosition(f.at); M.premultiply(J[f.bone]); M.toArray(arr, i * 16); M.premultiply(flip); M.toArray(arr, (i + n) * 16);
      const bend = f.flex * (0.13 + this.glide * 0.1 - this.lift * 0.04); this.wing.shape.setZ(i, bend); this.wing.shape.setZ(i + n, bend);
    }
    this.wing.m.needsUpdate = this.wing.shape.needsUpdate = true;
    const spread = 0.62 + 0.38 * this.glide + 0.12 * Math.sin(p - 0.6) * k, ta = this.tail.m.array;
    this.tailBase.forEach((q, i) => { M.makeRotationFromEuler(E.set(q.turn * -0.35, Math.PI / 2 + q.turn * spread, -0.06 - 0.05 * Math.sin(p - 0.9) * k, "YZX")).setPosition(-Math.sin(q.turn) * 0.05, -0.004 + q.up, -0.4); M.toArray(ta, i * 16); this.tail.shape.setZ(i, -0.05 + 0.1 * k * Math.sin(p - 1.7 - Math.abs(q.turn))); });
    this.tail.m.needsUpdate = this.tail.shape.needsUpdate = true;
  }
  /** Points spread over the whole bird with open wings, for the ember picture of the phoenix. Turned so it looks at the viewer from above. */
  cloud(n: number) {
    const g = this.glide, p = this.phase, pw = this.power; this.glide = 0.12; this.phase = 1.25; this.power = 1; this.pose(0); const out = new Float32Array(n * 3), v = new THREE.Vector3(), M = new THREE.Matrix4(), r = rand(8), sets: [Feathers, number][] = [[this.wing, 0.62], [this.tail, 0.8], [this.body, 1]], turn = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-0.55, -0.62, 0.3, "YXZ"));
    for (let i = 0; i < n; i++) { const q = r(), [f] = sets.find((x) => q < x[1])!, k = Math.floor(r() * f.n), len = f.shape.getX(k), wide = f.shape.getY(k), bend = f.shape.getZ(k), t = Math.pow(r(), 0.7), side = r() < 0.5 ? (r() < 0.5 ? 1 : -1) : r() * 2 - 1; M.fromArray(f.m.array, k * 16); v.set(t * len, bend * t * t * len, side * 0.5 * wide * Math.pow(Math.max(0, 1 - Math.pow(t, 4)), 0.6)).applyMatrix4(M).applyMatrix4(turn); out.set([v.x * 0.98, v.y * 0.98 + 0.12, v.z * 0.98], i * 3); }
    this.glide = g; this.phase = p; this.power = pw; this.pose(0); return out;
  }
  /** Rise and fall of the body that answers each beat. */
  get bob() { return -Math.sin(this.phase + 0.42 * Math.sin(this.phase) - 0.5) * 0.045 * this.power * (1 - this.glide); }
  place(m: THREE.Matrix4) { this.root.value.copy(m); }
}
