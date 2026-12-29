import * as THREE from "three";
import { OUT_CLEAR, rand, SHINE, useEnv } from "./env";

/** Embers from the chimney that gather into pictures: a heart, a home, a key… One texture row block per picture, the graphics chip does the rest. */
export const SHAPES = ["stream", "heart", "home", "mind", "phoenix", "plan", "key", "people", "shield", "flower", "stars"] as const;
export type ShapeKey = (typeof SHAPES)[number];
const TAU = Math.PI * 2;

/* Flat drawings on a 200 x 200 sheet. They are filled with points and blown up like a pillow. */
const DRAW: Partial<Record<ShapeKey, (c: CanvasRenderingContext2D) => void>> = {
  home: (c) => { c.beginPath(); c.moveTo(100, 22); c.lineTo(184, 96); c.lineTo(172, 110); c.lineTo(162, 101); c.lineTo(162, 178); c.lineTo(38, 178); c.lineTo(38, 101); c.lineTo(28, 110); c.lineTo(16, 96); c.closePath(); c.fill(); c.fillRect(136, 30, 18, 40); c.globalCompositeOperation = "destination-out"; c.beginPath(); c.roundRect(84, 122, 32, 60, [16, 16, 0, 0]); c.fill(); for (const x of [54, 126]) { c.beginPath(); c.roundRect(x, 112, 20, 24, 3); c.fill(); } c.beginPath(); c.arc(100, 80, 11, 0, TAU); c.fill(); },
  mind: (c) => { c.beginPath(); c.moveTo(70, 186); c.bezierCurveTo(74, 164, 66, 154, 56, 142); c.bezierCurveTo(28, 110, 34, 58, 72, 34); c.bezierCurveTo(112, 10, 160, 32, 166, 76); c.bezierCurveTo(168, 92, 176, 102, 184, 114); c.bezierCurveTo(188, 121, 178, 125, 172, 126); c.lineTo(172, 142); c.bezierCurveTo(171, 160, 156, 161, 138, 158); c.lineTo(136, 186); c.closePath(); c.fill(); c.globalCompositeOperation = "destination-out"; c.beginPath(); c.moveTo(106, 126); c.bezierCurveTo(60, 98, 70, 56, 92, 60); c.bezierCurveTo(100, 61, 104, 67, 106, 73); c.bezierCurveTo(108, 67, 112, 61, 120, 60); c.bezierCurveTo(142, 56, 152, 98, 106, 126); c.fill(); },
  plan: (c) => { c.beginPath(); c.roundRect(42, 30, 116, 152, 14); c.fill(); c.beginPath(); c.roundRect(76, 16, 48, 28, 10); c.fill(); c.globalCompositeOperation = "destination-out"; c.lineWidth = 9; c.lineCap = "round"; c.lineJoin = "round"; for (const y of [76, 112, 148]) { c.beginPath(); c.moveTo(58, y); c.lineTo(66, y + 8); c.lineTo(80, y - 9); c.stroke(); c.beginPath(); c.moveTo(97, y); c.lineTo(140, y); c.stroke(); } },
  key: (c) => { c.save(); c.translate(100, 100); c.rotate(-0.72); c.beginPath(); c.arc(-46, 0, 40, 0, TAU); c.fill(); c.beginPath(); c.roundRect(-14, -11, 104, 22, 8); c.fill(); c.fillRect(48, 4, 15, 32); c.fillRect(72, 4, 15, 24); c.globalCompositeOperation = "destination-out"; c.beginPath(); c.moveTo(-46, 23); c.bezierCurveTo(-78, 3, -68, -22, -54, -19); c.bezierCurveTo(-49, -18, -47, -14, -46, -11); c.bezierCurveTo(-45, -14, -43, -18, -38, -19); c.bezierCurveTo(-24, -22, -14, 3, -46, 23); c.fill(); c.restore(); },
  people: (c) => { /* two people, one arm around the other */ c.beginPath(); c.arc(70, 52, 23, 0, TAU); c.fill(); c.beginPath(); c.arc(134, 68, 20, 0, TAU); c.fill(); c.beginPath(); c.moveTo(24, 182); c.bezierCurveTo(24, 116, 40, 84, 70, 84); c.bezierCurveTo(96, 84, 104, 100, 112, 116); c.lineTo(108, 182); c.closePath(); c.fill(); c.beginPath(); c.moveTo(116, 182); c.lineTo(119, 122); c.bezierCurveTo(116, 100, 126, 96, 138, 96); c.bezierCurveTo(166, 96, 178, 128, 178, 182); c.closePath(); c.fill(); c.globalCompositeOperation = "destination-out"; c.lineWidth = 6; c.lineCap = "round"; c.beginPath(); c.moveTo(60, 128); c.bezierCurveTo(92, 146, 122, 138, 160, 118); c.stroke(); c.globalCompositeOperation = "source-over"; c.lineWidth = 17; c.beginPath(); c.moveTo(58, 112); c.bezierCurveTo(92, 134, 124, 126, 160, 107); c.stroke(); },
  shield: (c) => { c.beginPath(); c.moveTo(100, 14); c.bezierCurveTo(124, 32, 150, 38, 172, 38); c.bezierCurveTo(176, 104, 154, 158, 100, 188); c.bezierCurveTo(46, 158, 24, 104, 28, 38); c.bezierCurveTo(50, 38, 76, 32, 100, 14); c.fill(); c.globalCompositeOperation = "destination-out"; c.beginPath(); c.moveTo(100, 146); c.bezierCurveTo(44, 110, 56, 60, 82, 64); c.bezierCurveTo(92, 65, 97, 73, 100, 80); c.bezierCurveTo(103, 73, 108, 65, 118, 64); c.bezierCurveTo(144, 60, 156, 110, 100, 146); c.fill(); },
};
function drawn(k: ShapeKey, n: number, r: () => number) {
  const S = 200, can = document.createElement("canvas"); can.width = can.height = S; const c = can.getContext("2d", { willReadFrequently: true })!; DRAW[k]!(c); const px = c.getImageData(0, 0, S, S).data, d = new Float32Array(S * S);
  /* how far each spot lies from the edge of the drawing, found in two sweeps */
  for (let i = 0; i < S * S; i++) d[i] = px[i * 4 + 3] > 127 ? 1e3 : 0; for (let y = 1; y < S; y++) for (let x = 1; x < S - 1; x++) { const i = y * S + x; d[i] = Math.min(d[i], d[i - 1] + 1, d[i - S] + 1, d[i - S - 1] + 1.41, d[i - S + 1] + 1.41); } for (let y = S - 2; y >= 0; y--) for (let x = S - 2; x > 0; x--) { const i = y * S + x; d[i] = Math.min(d[i], d[i + 1] + 1, d[i + S] + 1, d[i + S + 1] + 1.41, d[i + S - 1] + 1.41); }
  const inside: number[] = [], rim: number[] = []; for (let i = 0; i < S * S; i++) if (d[i] > 0.5) { inside.push(i); if (d[i] < 2.2) rim.push(i); } const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const edge = r() < 0.42, l = edge ? rim : inside, p = l[Math.floor(r() * l.length)], x = (p % S) + r(), y = Math.floor(p / S) + r(), deep = Math.sqrt(Math.min(d[p], 26)) * 0.034 + 0.035; out[i * 3] = (x - 100) / 88; out[i * 3 + 1] = (100 - y) / 88; out[i * 3 + 2] = (r() < 0.5 ? -1 : 1) * deep * (edge ? r() : 0.75 + r() * 0.25); } return out;
}
function solid(k: ShapeKey, n: number, r: () => number, bird: (n: number) => Float32Array): Float32Array {
  if (DRAW[k]) return drawn(k, n, r); if (k === "phoenix") return bird(n); const out = new Float32Array(n * 3), set = (i: number, x: number, y: number, z: number) => out.set([x, y, z], i * 3);
  for (let i = 0; i < n; i++) {
    if (k === "heart") { const t = r() * TAU, u = Math.acos(2 * r() - 1), s = Math.sin(u), shell = r() < 0.8 ? 1 : Math.cbrt(r()); set(i, 0.062 * 16 * Math.pow(Math.sin(t), 3) * s * shell, (0.062 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) + 0.12) * s * shell, 0.44 * Math.cos(u) * shell); }
    else if (k === "flower") { const q = i / n; if (q < 0.42) { const j = i * 1.0, a = j * 2.399963, R = 0.4 * Math.sqrt(j / (n * 0.42)); set(i, Math.cos(a) * R, Math.sin(a) * R, 0.16 * Math.cos(R * 3.6) + (r() - 0.5) * 0.02); } else { const ring = r() < 0.55 ? 0 : 1, m = ring ? 17 : 21, p = Math.floor(r() * m), t = Math.pow(r(), 0.8), w = 0.115 * Math.sin(Math.PI * Math.min(0.1 + t * 0.88, 1)), s = (r() < 0.45 ? (r() < 0.5 ? 1 : -1) : r() * 2 - 1) * w, a = ((p + ring * 0.5) / m) * TAU, L = 0.42 + t * (ring ? 0.44 : 0.58); set(i, Math.cos(a) * L - Math.sin(a) * s, Math.sin(a) * L + Math.cos(a) * s, (ring ? 0.1 : 0) + Math.sin(t * 2.4) * 0.12 - Math.abs(s) * 0.4); } }
    else if (k === "stars") { const a = r() * TAU, R = 1.6 + 5.2 * Math.sqrt(r()); set(i, Math.cos(a) * R * 1.7, (r() - 0.42) * 6.5, Math.sin(a) * R * 0.8); }
    else set(i, 0, 0, 0); /* stream: the way up from the chimney, made in the shader */
  }
  return out;
}

export class Embers {
  points: THREE.Points; private data: Float32Array; private tex: THREE.DataTexture; private made = new Set<ShapeKey>(); private rows: number; private W = 256; private n: number; private u; private r = rand(17); private queue: ShapeKey = "stream";
  at = new THREE.Vector3(0, 9.5, 14); size = 3.6; power = 0; root = new THREE.Vector3(3.4, 8.2, -1.2);
  constructor(small: boolean, private bird: (n: number) => Float32Array) {
    this.n = small ? 13000 : 34000; this.rows = Math.ceil(this.n / this.W); this.n = this.rows * this.W; this.data = new Float32Array(this.W * this.rows * SHAPES.length * 4); this.tex = new THREE.DataTexture(this.data, this.W, this.rows * SHAPES.length, THREE.RGBAFormat, THREE.FloatType); this.tex.needsUpdate = true;
    const g = new THREE.BufferGeometry(), id = new Float32Array(this.n * 3); for (let i = 0; i < this.n; i++) id.set([i % this.W, Math.floor(i / this.W), this.r()], i * 3); g.setAttribute("position", new THREE.BufferAttribute(id, 3));
    this.u = { ...useEnv(), tAt: { value: this.tex }, uRows: { value: this.rows }, uFrom: { value: 0 }, uTo: { value: 0 }, uMix: { value: 1 }, uAt: { value: this.at }, uRoot: { value: this.root }, uSize: { value: this.size }, uSpin: { value: 0 }, uPx: { value: 500 }, uPower: { value: 0 }, uHand: { value: new THREE.Vector4(0, 0, 0, 0) }, uBang: { value: 0 }, uDot: { value: small ? 1.3 : 1 }, uGain: { value: 1 } };
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({ ...SHINE, uniforms: this.u,
      vertexShader: /* glsl */ `uniform sampler2D tAt; uniform float uTime, uRows, uFrom, uTo, uMix, uSize, uSpin, uPx, uPower, uBang, uDot, uGain; uniform vec3 uAt, uRoot; uniform vec4 uHand; varying vec3 vC;
      vec3 swirl(vec3 p){ return vec3(sin(p.y * 1.7 + uTime * 0.5) + cos(p.z * 2.1 - uTime * 0.3), sin(p.z * 1.9 + uTime * 0.4) + cos(p.x * 1.6 + uTime * 0.35), sin(p.x * 2.2 - uTime * 0.45) + cos(p.y * 1.8 + uTime * 0.25)) * 0.5; }
      float ha(float n){ return fract(sin(n) * 43758.5453); } vec3 stream(float s){ float t = fract(uTime * 0.045 * (0.6 + ha(s * 311.0) * 0.8) + ha(s * 917.0)), r = sqrt(ha(s * 127.0)), g = ha(s * 269.0) * 6.2832; vec3 o = vec3(cos(g) * r, 0.0, sin(g) * r), a = uRoot + o * 0.16, b = uAt + (o * 0.9 + vec3(0.0, 0.5 + ha(s * 77.0) * 0.8, 0.0)) * uSize; float w = 0.35 + t * 1.6; return mix(a, b, t * t * 0.45 + t * 0.55) + vec3(sin(t * 6.0 - uTime * 0.35) * w + o.x * w * 0.7, 0.0, cos(t * 5.0 - uTime * 0.3) * w * 0.6 + o.z * w * 0.7) * smoothstep(0.0, 0.25, t); }
      vec3 where(float k, float s){ vec3 o; if (k < 0.5) o = stream(s); else { vec3 p = texelFetch(tAt, ivec2(int(position.x), int(position.y + k * uRows)), 0).xyz; float c = cos(uSpin), q = sin(uSpin); p.xz = mat2(c, q, -q, c) * p.xz; o = uAt + p * uSize; } return o; }
      void main(){ float s = position.z, m = clamp(uMix * 1.55 - s * 0.55, 0.0, 1.0); m = m * m * m * (m * (m * 6.0 - 15.0) + 10.0); vec3 a = where(uFrom, s), b = where(uTo, s), p = mix(a, b, m); float free = sin(m * 3.14159); vec3 z = swirl((p - uAt) / uSize * 1.4 + s * 2.0);
        p += z * uSize * (free * 0.55 + 0.012 + 0.05 * step(0.965, s)); if (uTo < 0.5) p += z * 0.2; p.y += free * uSize * 0.25 * s; p += normalize(p - uAt + 0.001) * uBang * uSize * (0.35 + s * 0.9) + z * uBang * uSize * 0.4;
        if (uHand.w > 0.01) { vec3 d = p - uHand.xyz; float l = length(d.xy); p.xy += d.xy / max(l, 0.05) * uSize * 0.26 * uHand.w * exp(-l * l / (uSize * uSize * 0.07)); p.z += uHand.w * exp(-l * l / (uSize * uSize * 0.05)) * uSize * 0.3; }
        vec4 q = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * q; float big = step(0.965, s), tw = 0.62 + 0.38 * sin(uTime * (1.2 + s * 2.6) + s * 80.0); gl_PointSize = clamp(uPx * uDot * uSize * (0.0066 + 0.0055 * fract(s * 13.7) + 0.013 * big) / max(-q.z, 0.1), 1.0, 26.0);
        float up = clamp((p.y - uAt.y) / uSize * 0.5 + 0.5, 0.0, 1.0); vec3 c = mix(vec3(1.0, 0.24, 0.05), vec3(1.0, 0.62, 0.20), fract(s * 5.3) * 0.75 + up * 0.25); c = mix(c, vec3(1.0, 0.86, 0.6), big * 0.7); vC = c * tw * uPower * uGain * (0.62 + 0.8 * free + 2.6 * big) * (uTo < 0.5 && uMix > 0.99 ? 0.8 : 1.0); }`,
      fragmentShader: /* glsl */ `varying vec3 vC; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; if (r > 1.0) discard; gl_FragColor = vec4(vC * pow(1.0 - r, 1.3), 1.0); ${OUT_CLEAR} }` })); this.points.frustumCulled = false; this.points.renderOrder = 27; this.points.visible = false;
  }
  private make(k: ShapeKey) { if (this.made.has(k)) return; this.made.add(k); const p = solid(k, this.n, this.r, this.bird), row = SHAPES.indexOf(k) * this.rows * this.W * 4; for (let i = 0; i < this.n; i++) { this.data[row + i * 4] = p[i * 3]; this.data[row + i * 4 + 1] = p[i * 3 + 1]; this.data[row + i * 4 + 2] = p[i * 3 + 2]; } this.tex.needsUpdate = true; }
  /** Prepares the pictures a page needs, one per quiet moment. */
  async ready(list: ShapeKey[], idle: () => Promise<void>) { for (const k of list) if (!this.made.has(k)) { await idle(); this.make(k); } }
  to(k: ShapeKey, now = false) { this.queue = k; if (now) { this.make(k); this.u.uFrom.value = this.u.uTo.value = SHAPES.indexOf(k); this.u.uMix.value = 1; } }
  get shape() { return this.queue; }
  bang() { if (this.u.uBang.value < 0.2) this.hit = 1; } private hit = 0;
  tick(dt: number, px: number, spin: number, hand: THREE.Vector3 | null) {
    const u = this.u, want = SHAPES.indexOf(this.queue); u.uPower.value += (this.power - u.uPower.value) * (dt ? 1 - Math.exp(-dt * 2.6) : 1); this.points.visible = u.uPower.value > 0.01; if (!this.points.visible) { if (u.uTo.value !== want) this.to(this.queue, true); return; }
    if (u.uTo.value !== want && u.uMix.value >= 1) { this.make(this.queue); u.uFrom.value = u.uTo.value; u.uTo.value = want; u.uMix.value = 0; } u.uMix.value = Math.min(1, u.uMix.value + (dt / 1.5) * (u.uTo.value !== want ? 3 : 1));
    this.hit = Math.max(0, this.hit - dt / 1.5); const x = 1 - this.hit; u.uBang.value = this.hit > 0 ? Math.sin(Math.PI * Math.pow(x, 0.55)) * 0.9 : 0; u.uSpin.value = spin; u.uPx.value = px;
    /* The small phoenix packs all its sparks into one spot, and painting them over each other is slow. Fewer and brighter ones look the same. */
    if (this.n > 20000) { const bird = SHAPES.indexOf("phoenix"), m = u.uTo.value === bird ? u.uMix.value : u.uFrom.value === bird ? 1 - u.uMix.value : 0; this.points.geometry.setDrawRange(0, Math.round(this.n * (1 - 0.42 * m))); u.uGain.value = 1 + 0.5 * m; }
    u.uSize.value = this.size;
    const h = u.uHand.value; if (hand) { h.x = hand.x; h.y = hand.y; h.z = hand.z; } h.w += ((hand ? 1 : 0) - h.w) * (1 - Math.exp(-dt * 5));
  }
  dispose() { this.tex.dispose(); }
}
