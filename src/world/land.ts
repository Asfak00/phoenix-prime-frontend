import * as THREE from "three";
import { height, LIGHT, OUT, rand, useEnv } from "./env";

/** Lane through the flowers that the camera flies along. */
export const laneX = (z: number) => Math.sin(z * 0.045) * 1.6 * THREE.MathUtils.smoothstep(z, 12, 40);

function ground(small: boolean) {
  const seg = small ? 110 : 170, g = new THREE.PlaneGeometry(260, 260, seg, seg);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    /* Denser rows near the house and lane, wider ones far away. */
    const x = Math.sign(p.getX(i)) * Math.pow(Math.abs(p.getX(i)) / 130, 1.35) * 150, z = Math.sign(p.getZ(i)) * Math.pow(Math.abs(p.getZ(i)) / 130, 1.25) * 150;
    p.setXYZ(i, x, height(x, z), z);
  }
  g.computeVertexNormals();
  const m = new THREE.ShaderMaterial({
    uniforms: useEnv(),
    vertexShader: `varying vec3 vP, vN; void main(){ vP = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `varying vec3 vP, vN; ${LIGHT}
    float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
    void main(){
      vec3 v = normalize(cameraPosition - vP); float dist = length(cameraPosition - vP);
      float big = n(vP.xz * 0.07) * 0.6 + n(vP.xz * 0.21) * 0.4, fine = n(mat2(0.8, 0.6, -0.6, 0.8) * vP.xz * 3.7 + n(vP.xz * 2.1) * 2.0) * 0.45 + n(mat2(0.28, 0.96, -0.96, 0.28) * vP.xz * 11.0) * 0.35 + n(mat2(0.6, 0.8, -0.8, 0.6) * vP.xz * 31.0) * 0.2;
      vec3 grass = mix(vec3(0.105, 0.145, 0.030), vec3(0.235, 0.235, 0.055), big);
      grass *= mix(1.0, 0.72 + 0.56 * fine, exp(-dist * 0.035));
      float lane = sin(vP.z * 0.045) * 1.6 * smoothstep(12.0, 40.0, vP.z);
      float path = smoothstep(1.15, 0.65, abs(vP.x - lane) + (n(vP.xz * 1.7) - 0.5) * 0.5) * smoothstep(4.6, 5.6, vP.z);
      vec3 soil = vec3(0.34, 0.235, 0.13) * (0.8 + 0.4 * fine);
      vec3 a = mix(grass, soil, path * 0.85);
      /* Far flowers are too small to draw one by one, so the ground itself turns gold in rows. */
      float field = smoothstep(13.0, 18.0, vP.z) * smoothstep(1.6, 3.0, abs(vP.x - lane));
      a = mix(a, vec3(0.62, 0.36, 0.02) * (0.65 + 0.5 * n(vP.xz * 2.2)), field * smoothstep(16.0, 60.0, dist) * 0.72);
      vec3 nn = normalize(normalize(vN) + vec3(n(vP.xz * 3.1) - 0.5, 0.0, n(vP.zx * 3.3) - 0.5) * 0.35 * exp(-dist * 0.03));
      gl_FragColor = vec4(air(shade(a, nn, v, 0.12, mix(1.0, 0.55, field * exp(-dist * 0.05))), vP, cameraPosition), 1.0); ${OUT}
    }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false;
  return mesh;
}

/** Hill lines behind the house, like the layered hills in the logo. */
function hills() {
  const group = new THREE.Group();
  const rows = [
    { z: -105, base: -7, amp: 9, f: 0.021, seed: 2.1, tint: [0.15, 0.17, 0.045] },
    { z: -165, base: -6, amp: 16, f: 0.0135, seed: 5.7, tint: [0.13, 0.145, 0.06] },
    { z: -250, base: -6, amp: 30, f: 0.0085, seed: 9.4, tint: [0.12, 0.12, 0.10] },
  ];
  for (const r of rows) {
    const n = 220, g = new THREE.BufferGeometry(), pos: number[] = [], nor: number[] = [], idx: number[] = [], w = 520;
    const top = (x: number) => r.base + r.amp * (0.55 + 0.32 * Math.sin(x * r.f + r.seed) + 0.2 * Math.sin(x * r.f * 2.3 + r.seed * 2) + 0.05 * Math.sin(x * r.f * 7.1));
    for (let i = 0; i <= n; i++) for (let k = 0; k <= 5; k++) {
      const x = (i / n - 0.5) * w, t = k / 5, y = top(x) * (1 - t * t) - 14 * t * t, s = (top(x + 1) - top(x - 1)) / 2;
      pos.push(x, y, r.z + t * 46);
      const v = new THREE.Vector3(-s * 1.4, 1 - t * 0.35, 0.35 + t * 0.4).normalize(); nor.push(v.x, v.y, v.z);
      if (i < n && k < 5) { const a = i * 6 + k; idx.push(a, a + 1, a + 6, a + 1, a + 7, a + 6); }
    }
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
    const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...useEnv(), uTint: { value: new THREE.Vector3(...r.tint) } },
      vertexShader: `varying vec3 vP, vN; void main(){ vP = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `varying vec3 vP, vN; uniform vec3 uTint; ${LIGHT}
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ float t = n(vP.xz * vec2(0.09, 0.14)); float trees = smoothstep(0.62, 0.72, n(vP.xz * vec2(0.22, 0.3) + 4.0));
        vec3 a = uTint * (0.8 + 0.6 * t) * mix(1.0, 0.5, trees);
        gl_FragColor = vec4(air(shade(a, normalize(vN), normalize(cameraPosition - vP), 0.05, 1.0), vP, cameraPosition), 1.0); ${OUT} }` });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; group.add(mesh);
  }
  return group;
}

/* ---------- sunflowers ---------- */
type Part = { pos: number[]; nor: number[]; col: number[]; kind: number[]; idx: number[] };
const part = (): Part => ({ pos: [], nor: [], col: [], kind: [], idx: [] });
/** kind: 0 stem and leaf, 1 petal, 2 seed disc */
function strip(o: Part, pts: { c: THREE.Vector3; side: THREE.Vector3; w: number; n: THREE.Vector3 }[], cA: number[], cB: number[], kind: number, cup = 0) {
  const b = o.pos.length / 3;
  pts.forEach((p, i) => {
    const t = i / (pts.length - 1), c = cA.map((v, k) => v + (cB[k] - v) * t);
    for (const s of cup ? [-1, 0, 1] : [-1, 1]) {
      const v = p.c.clone().addScaledVector(p.side, s * p.w).addScaledVector(p.n, cup * p.w * (Math.abs(s) - 0.5)), n = p.n.clone().addScaledVector(p.side, -s * cup * 0.9).normalize();
      o.pos.push(v.x, v.y, v.z); o.nor.push(n.x, n.y, n.z); o.col.push(...c); o.kind.push(kind);
    }
  });
  const per = cup ? 3 : 2;
  for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < per - 1; k++) { const a = b + i * per + k; o.idx.push(a, a + per, a + 1, a + 1, a + per, a + per + 1); }
}
function flower(lod: 0 | 1 | 2) {
  const o = part(), r = rand(7), H = 1.45, head = new THREE.Vector3(0, H, 0.1), face = new THREE.Vector3(0, 0.3, 1).normalize();
  const U = new THREE.Vector3(1, 0, 0), V = new THREE.Vector3().crossVectors(face, U).normalize();
  /* stem */
  const sides = [5, 3, 2][lod], segs = [5, 2, 1][lod], rings: number[][] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, y = t * H, z = 0.1 * Math.pow(t, 3) - 0.03 * t, rad = 0.021 * (1.15 - t * 0.35), ring: number[] = [];
    for (let k = 0; k < sides; k++) { const a = (k / sides) * Math.PI * 2; ring.push(o.pos.length / 3); o.pos.push(Math.cos(a) * rad, y, z + Math.sin(a) * rad); o.nor.push(Math.cos(a), 0, Math.sin(a)); o.col.push(0.13, 0.2, 0.045); o.kind.push(0); }
    rings.push(ring);
  }
  for (let i = 0; i < segs; i++) for (let k = 0; k < sides; k++) { const n = (k + 1) % sides; o.idx.push(rings[i][k], rings[i + 1][k], rings[i][n], rings[i][n], rings[i + 1][k], rings[i + 1][n]); }
  /* leaves */
  const leaves = [7, 4, 2][lod], ls = [5, 3, 2][lod];
  for (let i = 0; i < leaves; i++) {
    const a = i * 2.4 + 0.6, y = 0.28 + (i / leaves) * 0.92, L = 0.36 - (i / leaves) * 0.13, d = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), side = new THREE.Vector3(-d.z, 0, d.x), pts = [];
    for (let k = 0; k <= ls; k++) { const t = k / ls; pts.push({ c: new THREE.Vector3(d.x * L * t, y + 0.13 * Math.sin(t * 2.4) - 0.1 * t * t, d.z * L * t), side, w: 0.115 * Math.sin(Math.PI * Math.pow(Math.min(t * 0.97 + 0.03, 1), 0.62)) + 0.004, n: new THREE.Vector3(-d.x * (0.4 - t), 1, -d.z * (0.4 - t)).normalize() }); }
    strip(o, pts, [0.11, 0.19, 0.035], [0.19, 0.27, 0.05], 0, lod === 0 ? 0.25 : 0);
  }
  /* petals: two or three rings, never perfectly even */
  const ringsOf = lod === 0 ? [{ n: 20, L: 0.23, lift: 0.015, w: 0.041 }, { n: 17, L: 0.19, lift: 0.06, w: 0.038 }] : lod === 1 ? [{ n: 14, L: 0.215, lift: 0.03, w: 0.056 }] : [{ n: 9, L: 0.2, lift: 0.03, w: 0.082 }], ps = [4, 2, 1][lod];
  ringsOf.forEach((ring, ri) => { for (let i = 0; i < ring.n; i++) {
    const a = ((i + ri * 0.5) / ring.n) * Math.PI * 2 + (r() - 0.5) * 0.14, d = U.clone().multiplyScalar(Math.cos(a)).addScaledVector(V, Math.sin(a)), side = new THREE.Vector3().crossVectors(face, d), L = ring.L * (0.86 + r() * 0.28), curl = (r() - 0.35) * 0.09, pts = [];
    for (let k = 0; k <= ps; k++) {
      const t = k / ps, w = lod === 2 ? (k ? 0.012 : ring.w) : ring.w * Math.pow(Math.sin(Math.PI * Math.min(0.12 + t * 0.87, 0.995)), 0.72);
      pts.push({ c: head.clone().addScaledVector(d, 0.1 + L * t).addScaledVector(face, ring.lift + Math.sin(t * 2.2) * 0.035 - curl * t * t), side, w, n: face.clone().addScaledVector(d, 0.35 - t * 0.6).normalize() });
    }
    strip(o, pts, [0.86, 0.31, 0.004], [0.97, 0.57, 0.012], 1, lod === 0 ? 0.35 : 0);
  } });
  /* seed disc */
  const rs = [6, 2, 1][lod], sg = [18, 9, 6][lod], b = o.pos.length / 3;
  o.pos.push(...head.clone().addScaledVector(face, 0.055).toArray()); o.nor.push(...face.toArray()); o.col.push(0.09, 0.045, 0.012); o.kind.push(2);
  for (let i = 1; i <= rs; i++) for (let k = 0; k < sg; k++) {
    const t = i / rs, a = (k / sg) * Math.PI * 2, d = U.clone().multiplyScalar(Math.cos(a)).addScaledVector(V, Math.sin(a)), p = head.clone().addScaledVector(d, 0.122 * t).addScaledVector(face, 0.03 + 0.03 * Math.cos(t * 1.5) * (0.7 + 0.5 * Math.sin(t * 5)));
    o.pos.push(p.x, p.y, p.z); const n = face.clone().addScaledVector(d, t * 0.75).normalize(); o.nor.push(n.x, n.y, n.z);
    const c = t < 0.45 ? [0.1, 0.06, 0.014] : t < 0.8 ? [0.2, 0.085, 0.015] : [0.3, 0.13, 0.015]; o.col.push(...c); o.kind.push(2);
    const cur = b + 1 + (i - 1) * sg + k, nxt = b + 1 + (i - 1) * sg + ((k + 1) % sg);
    if (i === 1) o.idx.push(b, cur, nxt); else o.idx.push(cur - sg, cur, nxt - sg, nxt - sg, cur, nxt);
  }
  /* green back of the head */
  if (lod < 2) { const back = o.pos.length / 3; o.pos.push(...head.clone().addScaledVector(face, -0.05).toArray()); o.nor.push(...face.clone().negate().toArray()); o.col.push(0.12, 0.19, 0.04); o.kind.push(0);
    for (let k = 0; k < sg; k++) { const a = (k / sg) * Math.PI * 2, d = U.clone().multiplyScalar(Math.cos(a)).addScaledVector(V, Math.sin(a)), p = head.clone().addScaledVector(d, 0.135); o.pos.push(p.x, p.y, p.z); const n = d.clone().sub(face).normalize(); o.nor.push(n.x, n.y, n.z); o.col.push(0.15, 0.23, 0.05); o.kind.push(0); o.idx.push(back, back + 1 + ((k + 1) % sg), back + 1 + k); } }
  return o;
}
const FLOWER_VERT = /* glsl */ `
attribute vec3 aCol; attribute float aKind; attribute vec4 aAt; attribute vec4 aTurn;
uniform float uTime, uStir; uniform vec4 uPoke, uHand; uniform vec2 uLean; uniform vec4 uGrow; varying vec3 vP, vN, vC, vL; varying float vKind, vAO;
void main(){
  float c = cos(aTurn.x), s = sin(aTurn.x); vec3 p = position * aAt.w;
  /* the opening: the field springs up in a ring that runs outward from x, z */
  if (uGrow.w > 0.0) { float q = clamp((uGrow.z - distance(aAt.xz, uGrow.xy) - aTurn.z * 2.0) / 13.0, 0.0, 1.0), up = q <= 0.0 ? 0.0 : 1.0 - exp(-q * 6.5) * cos(q * 15.0); p *= vec3(clamp(up, 0.0, 1.0), up, clamp(up, 0.0, 1.0)); } vec3 n = normal;
  /* nod the head */
  float lean = aTurn.y * smoothstep(0.6, 1.45, position.y); p.z += lean * 0.25; p.y -= lean * lean * 0.12;
  p = vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z); n = vec3(c * n.x + s * n.z, n.y, -s * n.x + c * n.z);
  float h = p.y * p.y * 0.36;
  float gust = sin(uTime * 0.85 + aAt.x * 0.17 + aAt.z * 0.11) * 0.6 + sin(uTime * 1.9 + aAt.x * 0.6 - aAt.z * 0.37) * 0.28 + sin(uTime * 4.3 + aTurn.z * 40.0) * 0.07;
  p.x += gust * 0.085 * h * (1.0 + uStir); p.z += gust * 0.045 * h; p.y -= abs(gust) * 0.01 * h;
  /* a click sends a ring through the field: x, z, seconds since, strength */
  if (uPoke.w > 0.0) { vec2 off = aAt.xz - uPoke.xy; float d = length(off), q = d - uPoke.z * 8.0, ring = (exp(-q * q * 0.35) + 0.55 * exp(-d * 0.7) * cos(uPoke.z * 9.0) * exp(-uPoke.z * 1.6)) * uPoke.w * exp(-uPoke.z * 0.75); p.xz += off / max(d, 0.2) * ring * h * 0.75; p.y -= abs(ring) * h * 0.22; }
  /* the hand that goes through the field: the flowers bend out of its way and swing back */
  float touch = 0.0; if (uHand.w > 0.004) { vec2 off = aAt.xz - uHand.xy; float d = length(off); touch = exp(-d * d / (uHand.z * uHand.z)) * uHand.w; p.xz += (off / max(d, 0.25) * 0.55 + uLean) * touch * h * 1.05; p.y -= touch * h * 0.2; }
  if (aKind > 0.5 && aKind < 1.5) p += n * sin(uTime * 5.0 + position.x * 30.0 + aTurn.z * 60.0) * 0.004;
  vL = position; vP = p + aAt.xyz; vN = n; vC = aCol * (0.82 + aTurn.w * 0.36) * (1.0 + touch * 0.7); vKind = aKind; vAO = mix(0.28, 1.0, smoothstep(0.1, 1.25, position.y));
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
}`;
const FLOWER_FRAG = /* glsl */ `varying vec3 vP, vN, vC, vL; varying float vKind, vAO; ${LIGHT}
void main(){
  vec3 v = normalize(cameraPosition - vP), n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0); vec3 a = vC; float thin = vKind < 0.5 ? 0.5 : vKind < 1.5 ? 1.0 : 0.0;
  if (vKind > 1.5) { vec2 q = vL.xy - vec2(0.0, 1.45); float r = length(q), an = atan(q.y, q.x); float seeds = sin(an * 21.0 + r * 210.0) * sin(an * 34.0 - r * 170.0); a *= 1.0 + seeds * 0.55 * smoothstep(9.0, 2.0, length(cameraPosition - vP)); }
  gl_FragColor = vec4(air(shade(a, n, v, thin, vAO), vP, cameraPosition), 1.0); ${OUT}
}`;

type Chunk = { center: THREE.Vector3; mesh: THREE.Mesh[]; radius: number };
/** Open places in the field, where people sit and stand: x, z, radius. */
const CLEAR = [[0, 15.6, 3.9], [laneX(44) - 2.2, 44, 2.1], [laneX(53.4) + 1.75, 53.3, 2.6], [laneX(56) + 1.7, 56, 1.9], [-10.95, 16.6, 2.4], [-13, 18.9, 2.2], [-15, 21.3, 2], [-16.6, 23.7, 2]];
function sunflowers(small: boolean) {
  const group = new THREE.Group(), r = rand(41), chunks: Chunk[] = [], uniforms = { ...useEnv(), uStir: { value: 0 }, uPoke: { value: new THREE.Vector4(0, 0, 9, 0) }, uHand: { value: new THREE.Vector4(0, 0, 2, 0) }, uLean: { value: new THREE.Vector2() }, uGrow: { value: new THREE.Vector4(0, 0, 0, 0) } };
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: FLOWER_VERT, fragmentShader: FLOWER_FRAG, side: THREE.DoubleSide });
  const geos = ([0, 1, 2] as const).map((l) => { const o = flower(l), g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(o.pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(o.nor, 3)); g.setAttribute("aCol", new THREE.Float32BufferAttribute(o.col, 3)); g.setAttribute("aKind", new THREE.Float32BufferAttribute(o.kind, 1)); g.setIndex(o.idx); return g; });
  const size = 9, span = small ? 36 : 54, beside = rand(77);
  const plant = (cx: number, cz: number, r: () => number, free: (x: number, z: number) => boolean, thin = 1) => {
    const at: number[] = [], turn: number[] = [], edge = Math.max(0, Math.abs(cx + size / 2) - 14) / span, step = (small ? 0.86 : 0.7) * (1 + edge * 0.9) * thin;
    for (let x = cx; x < cx + size; x += step) for (let z = cz; z < cz + size; z += step) {
      const px = x + (r() - 0.5) * step * 0.85, pz = z + (r() - 0.5) * step * 0.85, d = Math.abs(px - laneX(pz));
      if (d < 1.15 + r() * 0.4 || CLEAR.some(([a, b, R]) => Math.hypot(px - a, pz - b) < R) || free(px, pz) || r() < 0.05) continue;
      const s = (0.66 + r() * 0.52) * (d < 2.4 ? 0.86 : 1);
      at.push(px, height(px, pz) - 0.02, pz, s); turn.push((r() - 0.5) * 1.5 - px * 0.012, r() * 0.9, r(), r());
    }
    if (!at.length) return;
    const y = height(cx + size / 2, cz + size / 2), c: Chunk = { center: new THREE.Vector3(cx + size / 2, y + 0.8, cz + size / 2), mesh: [], radius: size * 0.75 + 1.2 };
    const A = new THREE.InstancedBufferAttribute(new Float32Array(at), 4), T = new THREE.InstancedBufferAttribute(new Float32Array(turn), 4);
    for (const src of geos) {
      const g = new THREE.InstancedBufferGeometry(); g.index = src.index; for (const k of ["position", "normal", "aCol", "aKind"]) g.setAttribute(k, src.getAttribute(k));
      g.setAttribute("aAt", A); g.setAttribute("aTurn", T); g.instanceCount = at.length / 4; g.boundingSphere = new THREE.Sphere(c.center, c.radius);
      const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; m.visible = false; c.mesh.push(m); group.add(m);
    }
    chunks.push(c);
  };
  const front = (x: number) => 15 + Math.sin(x * 0.5) * 1.2 + Math.abs(x) * 0.05;
  for (let cx = -span; cx < span; cx += size) for (let cz = 14; cz < 95; cz += size) plant(cx, cz, r, (x, z) => z < front(x));
  /* the field also comes up to the garden on both sides, in soft curves, so the house stands between flowers */
  for (let cx = -18; cx < 18; cx += size) for (const cz of [-2.5, 6.5]) plant(cx, cz, beside, (x, z) => z >= Math.min(front(x), 15.5) || Math.abs(x) < 4.6 + (z - 6.5) * -0.12 + Math.sin(z * 0.9) * 0.5 || z < Math.max(1.5, 13.4 - (Math.abs(x) - 4) * 0.95) + Math.sin(x * 0.8) * 0.6, 1.25);
  const near = small ? 7 : 11, mid = small ? 24 : 42;
  return { group, uniforms, cull(cam: THREE.Vector3) { for (const c of chunks) { const d = c.center.distanceTo(cam) - c.radius * 0.5, l = d < near ? 0 : d < mid ? 1 : 2; c.mesh.forEach((m, i) => { m.visible = i === l; m.renderOrder = 1 + d * 0.001; }); } } };
}

/* ---------- trees and grass by the house ---------- */
function trees(small: boolean) {
  const r = rand(99), at: number[] = [], nor: number[] = [], look: number[] = [], trunks = new THREE.Group();
  const spots = [[-15.5, -7, 1.25], [-20, -13, 1.5], [14.8, -9, 1.35], [20.5, -4, 1.05], [24, -15, 1.6], [-27, -5, 1.2], [-11.5, -16, 1.2], [9.5, -18, 1.3], [31, -9, 1.3], [-35, -14, 1.5]];
  for (const [x, z, s] of spots) {
    const y = height(x, z), blobs = Array.from({ length: 13 }, (_, i) => { const u = i / 12, a = i * 2.4, out = Math.sin(Math.PI * (0.18 + u * 0.74)) * (1.35 + r() * 0.75); return { c: new THREE.Vector3(x + Math.cos(a) * out * s, y + (2.1 + u * 3.5 + r() * 0.5) * s, z + Math.sin(a) * out * s), R: (0.55 + r() * 0.55) * s }; });
    const count = small ? 45 : 105;
    for (const b of blobs) for (let i = 0; i < count; i++) {
      const d = new THREE.Vector3(r() - 0.5, (r() - 0.5) * 0.85, r() - 0.5).normalize(), q = b.c.clone().addScaledVector(d, b.R * (0.72 + r() * 0.34));
      const n = q.clone().sub(new THREE.Vector3(x, y + 3.4 * s, z)).normalize().lerp(d, 0.45).normalize();
      at.push(q.x, q.y, q.z, (0.2 + r() * 0.17) * s); nor.push(n.x, n.y, n.z); look.push(r() * 6.28, r(), 0, 0);
    }
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.1 * s, 0.2 * s, 3.2 * s, 7), undefined as unknown as THREE.Material); t.position.set(x, y + 1.5 * s, z); trunks.add(t);
  }
  const g = new THREE.InstancedBufferGeometry(); const q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute("position", q.attributes.position); g.setAttribute("uv", q.attributes.uv);
  g.setAttribute("aAt", new THREE.InstancedBufferAttribute(new Float32Array(at), 4)); g.setAttribute("aNor", new THREE.InstancedBufferAttribute(new Float32Array(nor), 3)); g.setAttribute("aLook", new THREE.InstancedBufferAttribute(new Float32Array(look), 4)); g.instanceCount = at.length / 4;
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: useEnv(),
    vertexShader: /* glsl */ `attribute vec4 aAt, aLook; attribute vec3 aNor; uniform float uTime; varying vec3 vP, vN; varying vec2 vUv; varying float vS;
    void main(){ vUv = uv; vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
      float a = aLook.x + sin(uTime * 1.1 + aAt.x * 0.7 + aLook.x) * 0.09; vec2 q = mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy * aAt.w * 1.7;
      vP = aAt.xyz + right * q.x + up * q.y; vN = aNor; vS = aLook.y; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`,
    fragmentShader: /* glsl */ `varying vec3 vP, vN; varying vec2 vUv; varying float vS; ${LIGHT}
    float leaf(vec2 p, float a){ p = mat2(cos(a), sin(a), -sin(a), cos(a)) * p; p.y -= 0.24; return length(p * vec2(2.7, 1.0)) - 0.2; }
    void main(){ vec2 p = vUv - 0.5; float d = 1.0; for (int i = 0; i < 7; i++) d = min(d, leaf(p, float(i) * 0.898 + vS * 3.0)); if (d > 0.0) discard;
      vec3 a = mix(vec3(0.055, 0.095, 0.018), vec3(0.16, 0.19, 0.035), vS * 0.7 + max(vN.y, 0.0) * 0.4);
      gl_FragColor = vec4(air(shade(a, normalize(vN), normalize(cameraPosition - vP), 0.75, 0.55 + 0.45 * smoothstep(-0.5, 0.7, vN.y)), vP, cameraPosition), 1.0); ${OUT} }` });
  const leaves = new THREE.Mesh(g, m); leaves.frustumCulled = false;
  const bark = new THREE.ShaderMaterial({ uniforms: useEnv(), vertexShader: `varying vec3 vP, vN; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; vN = normal; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `varying vec3 vP, vN; ${LIGHT} void main(){ gl_FragColor = vec4(air(shade(vec3(0.12, 0.075, 0.045), normalize(vN), normalize(cameraPosition - vP), 0.0, 0.8), vP, cameraPosition), 1.0); ${OUT} }` });
  trunks.children.forEach((t) => { (t as THREE.Mesh).material = bark; });
  const group = new THREE.Group(); group.add(leaves, trunks); return group;
}
function grass(small: boolean) {
  const r = rand(5), at: number[] = [], look: number[] = [], n = small ? 5000 : 15000;
  for (let i = 0; i < n; i++) {
    const x = (r() - 0.5) * 46, z = -9 + r() * 28; if (Math.abs(x) < 8.2 && z < 1.4 && z > -6.2) continue; if (Math.abs(x - laneX(z)) < 1.05 && z > 2) continue;
    at.push(x, height(x, z), z, 0.09 + r() * 0.15); look.push(r() * 6.28, r());
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([-0.09, 0, 0, 0.09, 0, 0, 0, 1, 0.12, -0.02, 0, 0.09, 0.09, 0, -0.06, 0.32, 0.8, 0, -0.12, 0, -0.04, 0.02, 0, -0.1, -0.36, 0.74, -0.06], 3));
  g.setAttribute("aAt", new THREE.InstancedBufferAttribute(new Float32Array(at), 4)); g.setAttribute("aLook", new THREE.InstancedBufferAttribute(new Float32Array(look), 2)); g.instanceCount = at.length / 4;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: useEnv(),
    vertexShader: /* glsl */ `attribute vec4 aAt; attribute vec2 aLook; uniform float uTime; varying vec3 vP; varying float vH, vS;
    void main(){ float c = cos(aLook.x), s = sin(aLook.x); vec3 p = position * vec3(1.0, 1.0, 1.0) * aAt.w * vec3(1.6, 1.0, 1.6); p = vec3(c*p.x+s*p.z, p.y, -s*p.x+c*p.z); p.x += sin(uTime * 1.5 + aAt.x * 0.8 + aAt.z * 0.5) * 0.18 * p.y; vH = position.y; vS = aLook.y; vP = p + aAt.xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`,
    fragmentShader: /* glsl */ `varying vec3 vP; varying float vH, vS; ${LIGHT} void main(){ vec3 a = mix(vec3(0.075, 0.115, 0.022), mix(vec3(0.2, 0.24, 0.05), vec3(0.33, 0.29, 0.09), vS * vS), vH); gl_FragColor = vec4(air(shade(a, vec3(0.0, 1.0, 0.0), normalize(cameraPosition - vP), 0.6, 0.5 + 0.5 * vH), vP, cameraPosition), 1.0); ${OUT} }` }));
  m.frustumCulled = false; return m;
}

export function makeLand(small: boolean) {
  const group = new THREE.Group(), flowers = sunflowers(small);
  /* Near things are drawn first, so the ground and the hills are only worked out where they can be seen: people, house and phoenix 0, flowers 1 (the nearest first), then these, the sky last (10). */
  const base = ground(small), far = hills(), wood = trees(small), lawn = grass(small); lawn.renderOrder = 2; wood.children.forEach((o) => o.traverse((q) => { q.renderOrder = 3; })); base.renderOrder = 4; far.children.forEach((o) => { o.renderOrder = 5; });
  group.add(base, far, flowers.group, wood, lawn);
  return { group, flowers };
}
