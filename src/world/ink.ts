import * as THREE from "three";
import { CLEAR, MARK, useEnv } from "./env";

/**
 * Photographs that stand inside the 3D scene. The HTML keeps the real pictures (for search engines, screen readers and the layout). Here each one is
 * drawn again at exactly the same place on the screen, but at a real distance, so the phoenix, the roof and the flowers can pass in front of it.
 * Titles are not drawn here: they are page text, because letters inside the scene can never be as sharp as the screen.
 */
type Shown = { el: HTMLElement; mesh: THREE.Mesh; u: Record<string, THREE.IUniform>; show: number; gone: number; on: boolean; dead?: boolean; /** speed of the springs it hangs on */ v: THREE.Vector3 };
const DEPTH = `
uniform vec2 uView, uAt, uTilt; uniform float uDist, uTime, uFlow;
vec4 put(vec2 px, float dz){ vec2 n = vec2(px.x / uView.x * 2.0 - 1.0, 1.0 - px.y / uView.y * 2.0); float d = uDist * (1.0 + dz + dot(n, uTilt)); return vec4(n * uDist, projectionMatrix[2][2] * -d + projectionMatrix[3][2], d); }`;
const NOISE = `float h1(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float n1(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }`;

const PHOTO_V = /* glsl */ `uniform vec2 uBox; uniform vec3 uLean; uniform float uShow, uGone; varying vec2 vUv, vPx; ${DEPTH}
void main(){ vUv = uv; vec2 q = vec2(uv.x, 1.0 - uv.y), px = uAt + q * uBox; vPx = px / uView.y; float e = 1.0 - pow(1.0 - uShow, 3.0), c = (q.y - 0.5) * 2.0; px.y += sin(uTime * 0.6 + uAt.x * 0.01) * 5.0;
  /* under the hand a photograph gives way like a card on water, and swings back */ vec2 half1 = uAt + uBox * 0.5, o = (q - 0.5) * 2.0; px = half1 + (px - half1) * (1.0 + uLean.z * 0.05) / (1.0 + dot(o, uLean.xy) * 0.13); gl_Position = put(px, (1.0 - e) * 0.5 - uGone * 0.15 + (1.0 - c * c) * uFlow + cos(uTime * 0.45 + uAt.x * 0.01) * (q.x - 0.5) * 0.05); }`;
const PHOTO_F = /* glsl */ `uniform sampler2D tPic; uniform vec2 uBox, uCrop; uniform float uShow, uGone, uRound, uNight, uTime, uDepthOnly; uniform vec3 uGlow, uLean; uniform vec4 uTap; varying vec2 vUv, vPx; ${NOISE}
void main(){
  vec2 p = (vUv - 0.5) * uBox; float r = uRound > 0.5 ? min(uBox.x, uBox.y) * 0.5 : min(uBox.x, uBox.y) * 0.035; vec2 b = abs(p) - uBox * 0.5 + r; float d = length(max(b, 0.0)) + min(max(b.x, b.y), 0.0) - r;
  float n = n1(vUv * uBox / 46.0) * 0.6 + n1(vUv * uBox / 13.0) * 0.4, out1 = uRound > 0.5 ? length(vUv - 0.5) * 1.4 : length((vUv - 0.5) * vec2(1.0, 0.8)) * 1.3, k = max(1.0 - uShow, uGone) * 2.1 - (1.0 - out1) * 0.9 - n * 0.55;
  float a = smoothstep(0.75, -0.75, d) * smoothstep(0.03, -0.03, k); if (a < 0.01) discard; if (uDepthOnly > 0.5) { if (a < 0.5) discard; gl_FragColor = vec4(gl_FragCoord.w); return; } vec2 far1 = vUv * vec2(uBox.x / uBox.y, 1.0) - uTap.xy; float m = length(far1), ring = uTap.w * sin((m - uTap.z * 0.85) * 26.0) * exp(-pow((m - uTap.z * 0.7) * 3.4, 2.0)) * exp(-uTap.z * 1.7); vec3 c = texture2D(tPic, ((vUv - 0.5) * (1.0 - uLean.z * 0.05) + far1 / max(m, 0.02) * ring * 0.045) * uCrop + 0.5, -0.3).rgb; c *= 1.0 + ring * 0.7 + dot((vUv - 0.5) * vec2(1.0, -1.0), uLean.xy) * 0.5; c *= c * mix(1.12, 0.74, uNight);
  c += vec3(3.6, 1.1, 0.2) * smoothstep(-0.16, 0.0, k) * step(0.002, max(1.0 - uShow, uGone)); gl_FragColor = vec4(c, a);
}`;

/** How far away a photograph stands, in metres. One that nothing may cover (nearer than 8) comes closer on phones, where the flowers are close too. */
const away = (el: HTMLElement) => { const d = Number(el.dataset.far ?? 9); return d < 10 && innerHeight < 500 ? d * 0.27 : d < 8 && innerHeight > innerWidth ? d * 0.38 : d; };
export class Ink {
  group = new THREE.Group(); private items = new Map<HTMLElement, Shown>(); private env = useEnv(); private common = { uView: { value: new THREE.Vector2(1, 1) }, uTilt: { value: new THREE.Vector2() }, uFlow: { value: 0 } };
  /** While the opening plays, the photographs wait. */
  wait = false;
  /** Every photograph of the page that is open now. Called again when the page or the window changes. */
  sync(els: HTMLElement[]) {
    for (const [el, s] of this.items) if (!els.includes(el)) this.drop(el, s);
    for (const el of els) { const old = this.items.get(el), made = this.photo(el, old); el.classList.toggle("is-ink", !!made); el.classList.toggle("is-flat", !made); if (made) this.items.set(el, made); }
  }
  private drop(el: HTMLElement, s: Shown) { this.group.remove(s.mesh); s.mesh.geometry.dispose(); (s.mesh.material as THREE.Material).dispose(); s.mesh.children.forEach((c) => ((c as THREE.Mesh).material as THREE.Material).dispose()); s.u.tPic.value?.dispose?.(); s.dead = true; el.classList.remove("is-ink"); this.items.delete(el); }
  has(el: HTMLElement) { return this.items.has(el); }
  show(el: HTMLElement, on: boolean) { const s = this.items.get(el); if (!s) return; if (on && !s.on && s.gone > 0.98) { s.show = 0; s.gone = 0; } s.on = on; }

  private photo(el: HTMLElement, old?: Shown): Shown | null {
    const img = el.querySelector("img"); if (!img) return null; if (old) return old; const fit = { value: new THREE.Vector2(1, 1) }, map = new THREE.Texture(); map.colorSpace = THREE.NoColorSpace; map.generateMipmaps = true; map.minFilter = THREE.LinearMipmapLinearFilter; map.anisotropy = 4;
    const u = { ...this.env, ...this.common, tPic: { value: map }, uAt: { value: new THREE.Vector2() }, uBox: { value: new THREE.Vector2(1, 1) }, uCrop: fit, uDist: { value: away(el) }, uShow: { value: 0 }, uGone: { value: 0 }, uRound: { value: el.dataset.round !== undefined ? 1 : 0 }, uLean: { value: new THREE.Vector3() }, uTap: { value: new THREE.Vector4(0, 0, 9, 0) }, uDepthOnly: { value: 0 } }, g = new THREE.PlaneGeometry(1, 1, 1, 14);
    const mat = (only: boolean) => new THREE.ShaderMaterial({ vertexShader: PHOTO_V, fragmentShader: PHOTO_F, uniforms: only ? { ...u, uDepthOnly: { value: 1 } } : u, ...(only ? MARK : CLEAR), side: THREE.DoubleSide }), mesh = this.mesh(g, mat(false), mat(true), u.uDist.value), s: Shown = { el, mesh, u, show: 0, gone: 0, on: false, v: new THREE.Vector3() }; mesh.userData.ready = false;
    /* the picture comes from the page itself, in the size the browser chose, and is unpacked away from the main thread */
    const take = async () => { try { const b = await createImageBitmap(img, { imageOrientation: "flipY" }); if (s.dead) return b.close(); map.image = b; map.flipY = false; map.needsUpdate = true; mesh.userData.w = b.width / b.height; mesh.userData.ready = true; } catch { this.drop(el, s); el.classList.add("is-flat"); } }; img.loading = "eager"; if (img.complete && img.naturalWidth) void take(); else img.addEventListener("load", () => void take(), { once: true });
    return s;
  }
  private mesh(g: THREE.BufferGeometry, m: THREE.Material, depth: THREE.Material, far: number) { const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 23 + (90 - far) / 100; mesh.visible = false; const d = new THREE.Mesh(g, depth); d.frustumCulled = false; d.renderOrder = mesh.renderOrder + 0.001; mesh.add(d); this.group.add(mesh); return mesh; }

  private hand = new THREE.Vector2(-1e4, -1e4); private at = new THREE.Vector2(-1e4, -1e4); private pull = new THREE.Vector2(); private feel = 0;
  /** Where the pointer is, in pixels. Null: there is none. */
  point(x: number | null, y = 0) { if (x === null) { this.feel = 0; return; } if (!this.feel) this.at.set(x, y); this.feel = 1; this.hand.set(x, y); }
  /** A click on a photograph. */
  hit(el: HTMLElement, x: number, y: number) {
    const s = this.items.get(el); if (!s || s.show < 0.6 || s.gone > 0.3) return false; const r = el.getBoundingClientRect();
    s.u.uTap.value.set((x - r.left) / r.height, 1 - (y - r.top) / r.height, 0, 1); s.v.add(new THREE.Vector3(((x - r.left) / r.width - 0.5) * 26, ((y - r.top) / r.height - 0.5) * 26, -14)); return true;
  }
  /** Follows the page: a photograph sits exactly where the HTML has it. */
  tick(dt: number, w: number, h: number, tilt: THREE.Vector2, flow: number) {
    this.common.uView.value.set(w, h); this.common.uTilt.value.set(tilt.x * 0.07, -tilt.y * 0.05); this.common.uFlow.value = THREE.MathUtils.clamp(flow * 0.012, -0.09, 0.09);
    const hand = this.at; this.pull.x += ((this.hand.x - hand.x) * 170 - this.pull.x * 19) * dt; this.pull.y += ((this.hand.y - hand.y) * 170 - this.pull.y * 19) * dt; hand.addScaledVector(this.pull, dt);
    for (const s of this.items.values()) {
      const box = s.u.uBox.value, ready = s.mesh.userData.ready; if (s.on && ready && !this.wait) { s.show = Math.min(1, s.show + dt / 0.95); s.gone = Math.max(0, s.gone - dt / 0.35); } else if (!s.on) s.gone = s.show > 0 ? Math.min(1, s.gone + dt / 0.6) : 1;
      let see = ready && s.show > 0.001 && s.gone < 0.999; if (see) { const r = s.el.getBoundingClientRect(); see = r.bottom > -60 && r.top < h + 60; if (see) { s.u.uAt.value.set(r.left, r.top); box.set(r.width, r.height); const a = r.width / r.height, b = s.mesh.userData.w; s.u.uCrop.value.set(a < b ? a / b : 1, a < b ? 1 : b / a); const v = s.v, L = s.u.uLean.value, x = (hand.x - r.left) / r.width, y = (hand.y - r.top) / r.height, over = this.feel && x > 0 && x < 1 && y > 0 && y < 1 ? 1 : 0; v.x += ((over * (x - 0.5) * 2 - L.x) * 95 - v.x * 7) * dt; v.y += ((over * (y - 0.5) * 2 - L.y) * 95 - v.y * 7) * dt; v.z += ((over - L.z) * 95 - v.z * 8) * dt; L.addScaledVector(v, dt); const t = s.u.uTap.value; if (t.w && (t.z += dt) > 3) t.w = 0; } }
      s.mesh.visible = see; s.u.uShow.value = s.show; s.u.uGone.value = s.gone;
    }
  }
  dispose() { for (const [el, s] of [...this.items]) this.drop(el, s); }
}

/**
 * A deep plum shade behind texts. data-veil: how dark it is, on the side of the screen or (data-low) along the lower edge. data-high: how dark it is behind
 * a title in the upper left corner. data-top: the same over the whole upper part. It lies inside the scene, so embers stay bright on it and no edge ever moves over the picture.
 */
export class Veil {
  mesh: THREE.Mesh; private u = { uOn: { value: new THREE.Vector4() }, uTall: { value: 0 } }; private want = new Map<HTMLElement, THREE.Vector4>(); private sum = new THREE.Vector4();
  constructor() {
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, ...CLEAR, depthTest: false, vertexShader: `varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.5, 1.0); }`,
      fragmentShader: `varying vec2 vUv; uniform vec4 uOn; uniform float uTall; void main(){ float up = 1.0 - smoothstep(0.34, 0.72, vUv.y), side = mix(1.0 - smoothstep(0.28, 0.78, vUv.x + (vUv.y - 0.5) * 0.06), up, uTall), low = mix(1.0 - smoothstep(0.32, 0.68, vUv.y + vUv.x * 0.15), up, uTall), top = smoothstep(0.36, 0.66, vUv.y), high = top * mix(1.0 - smoothstep(0.36, 0.86, vUv.x), 1.0, uTall); vec4 k = 1.0 - vec4(side, low, high, top) * uOn; float a = 1.0 - k.x * k.y * k.z * k.w; if (a < 0.002) discard; gl_FragColor = vec4(0.0095, 0.0022, 0.017, a); }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 22; this.mesh.visible = false;
  }
  set(el: HTMLElement, on: boolean) { const d = el.dataset, k = Number(d.veil); if (on) this.want.set(el, new THREE.Vector4(d.low || d.top ? 0 : k, d.low ? k : 0, Number(d.high ?? 0), d.top ? k : 0)); else this.want.delete(el); }
  tick(dt: number, tall: boolean) { const m = this.sum.set(0, 0, 0, 0); for (const [el, k] of this.want) if (el.isConnected) m.max(k); if (tall && m.x && m.y) { m.x = Math.max(m.x, m.y); m.y = 0; } const on = this.u.uOn.value.lerp(m, 1 - Math.exp(-dt * 4.2)); this.u.uTall.value = tall ? 1 : 0; this.mesh.visible = on.x + on.y + on.z + on.w > 0.004; }
}
