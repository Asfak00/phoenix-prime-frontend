import * as THREE from "three";
import { CLEAR, MARK, useEnv } from "./env";

/**
 * Titles and photographs that stand inside the 3D scene. The HTML keeps the real text and the real pictures (for search engines, screen readers
 * and the layout). Here every letter is drawn again at exactly the same place on the screen, but at a real distance, so the phoenix, the roof
 * and the flowers can pass in front of it, the sun shines past it, and it can arrive and leave like a thing made of light.
 */
type Shown = { el: HTMLElement; mesh: THREE.Mesh; u: Record<string, THREE.IUniform>; show: number; gone: number; on: boolean; dead?: boolean; /** speed of the springs a photograph hangs on */ v?: THREE.Vector3 };
const DEPTH = `
uniform vec2 uView, uAt, uTilt; uniform float uDist, uTime, uFlow;
vec4 put(vec2 px, float dz){ vec2 n = vec2(px.x / uView.x * 2.0 - 1.0, 1.0 - px.y / uView.y * 2.0); float d = uDist * (1.0 + dz + dot(n, uTilt)); return vec4(n * uDist, projectionMatrix[2][2] * -d + projectionMatrix[3][2], d); }`;
const NOISE = `float h1(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float n1(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }`;

const LETTER_V = /* glsl */ `attribute vec4 aBox, aUv; attribute vec2 aSeed; uniform float uShow, uGone, uSize; uniform vec3 uHand; uniform vec4 uHit; varying vec2 vUv, vPx; varying float vOn, vOff, vY, vHot, vSide; ${DEPTH}
void main(){
  float on = clamp(uShow * 1.9 - aSeed.x * 0.9, 0.0, 1.0); on = 1.0 - pow(1.0 - on, 3.0); float off = clamp(uGone * 1.7 - aSeed.y * 0.7, 0.0, 1.0); off *= off;
  vec2 mid = uAt + aBox.xy + aBox.zw * 0.5, q = (position.xy - 0.5) * aBox.zw; float turn = (1.0 - on) * (aSeed.y - 0.5) * 0.5 + off * (aSeed.x - 0.5) * 0.9;
  /* the hand: letters near it lean back, step aside and glow */
  vec2 d = (mid - uHand.xy) / uSize; float near = exp(-dot(d, d) * 1.15) * uHand.z, spin = clamp(d.x, -1.0, 1.0) * near * -0.95;
  /* a click: a wave runs through the title, and every letter it meets turns once around itself */
  float m = length(mid - uHit.xy) / uSize, w = uHit.w * smoothstep(0.0, 1.0, (uHit.z * 7.0 - m) / 4.6), wave = sin(w * 3.14159); spin += w * 6.28318;
  float c = cos(spin), deep = sin(spin) * q.x / uSize; q.x *= c; q *= (1.0 + near * 0.13 + wave * 0.22) / (1.0 + deep * 0.42); q = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * q;
  vec2 px = mid + q + d / max(length(d), 0.3) * near * uSize * 0.1; px.y += (1.0 - on) * uSize * (0.55 + 0.35 * aSeed.y) - off * uSize * (0.5 + aSeed.y * 1.1) - wave * uSize * 0.3; px.x += off * uSize * (aSeed.y - 0.35) * 0.9; px.y += sin(uTime * 0.7 + aSeed.x * 6.0) * uSize * 0.006;
  vUv = mix(aUv.xy, aUv.zw, position.xy); vPx = px / uView.y; vOn = on; vOff = off; vY = position.y; vHot = near * 0.85 + wave + deep * near * 0.8; vSide = 1.0 - abs(c); gl_Position = put(px, (1.0 - on) * 0.55 - off * 0.25);
}`;
const LETTER_F = /* glsl */ `uniform sampler2D tInk; uniform vec2 uSunAt, uView; uniform vec3 uGlow, uSunCol; uniform float uNight, uTime, uDepthOnly; varying vec2 vUv, vPx; varying float vOn, vOff, vY, vHot, vSide; ${NOISE}
void main(){
  float soft = max((1.0 - vOn) * 4.6, vOff * 3.0), a = soft > 0.05 ? textureLod(tInk, vUv, soft).r : texture2D(tInk, vUv, -0.4).r; if (soft > 0.05) a = smoothstep(0.0, 1.0 - 0.25 * min(soft, 1.0), a);
  float n = n1(vPx * 34.0) * 0.5 + n1(vPx * 90.0) * 0.3 + n1(vPx * 210.0) * 0.2, edge = vOff * 1.35 - 0.12 - n; a *= smoothstep(0.03, -0.12, edge) * smoothstep(0.0, 0.55, vOn); if (a < 0.004) discard;
  if (uDepthOnly > 0.5) { if (a < 0.5) discard; gl_FragColor = vec4(gl_FragCoord.w); return; }
  float sun = exp(-length((vPx - uSunAt) * vec2(1.0, 1.2)) * 3.4); vec3 c = mix(vec3(1.0, 0.94, 0.83), vec3(1.0, 0.80, 0.58), smoothstep(0.25, 0.95, vY)) * mix(1.62, 1.35, uNight); c += uGlow * sun * 0.5; c = mix(c, vec3(2.9, 1.18, 0.3), clamp(vHot, 0.0, 1.0) * 0.8) * (1.0 - vSide * 0.35);
  c = mix(c, vec3(3.6, 0.95, 0.12), smoothstep(-0.42, -0.06, edge) * step(0.001, vOff)); gl_FragColor = vec4(c, a);
}`;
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

const LATIN = /^[\u0000-\u024F\u1E00-\u1EFF\u2000-\u206F\u20A0-\u20CF\u2122]*$/;
const parts = (t: string) => (LATIN.test(t) ? [...t] : t.split(/(\s+)/)); // scripts that join their letters stay whole words

/** How far away a title stands, in metres. Text that nothing may cover (nearer than 8) comes closer on phones, where the flowers are close too. */
const away = (el: HTMLElement) => { const d = Number(el.dataset.far ?? 9); return d < 10 && innerHeight < 500 ? d * 0.27 : d < 8 && innerHeight > innerWidth ? d * 0.38 : d; };
export class Ink {
  group = new THREE.Group(); private items = new Map<HTMLElement, Shown>(); private quad = new THREE.PlaneGeometry(1, 1); private env = useEnv(); private common = { uView: { value: new THREE.Vector2(1, 1) }, uTilt: { value: new THREE.Vector2() }, uSunAt: { value: new THREE.Vector2() }, uFlow: { value: 0 }, uHand: { value: new THREE.Vector3(-1e4, -1e4, 0) }, uHit: { value: new THREE.Vector4(0, 0, 9, 0) } };
  /** While the opening plays, the titles wait. */
  wait = false;
  constructor() { this.quad.translate(0.5, 0.5, 0); }
  /** Every title and photo of the page that is open now. Called again when the page or the window changes. */
  sync(els: HTMLElement[]) {
    for (const [el, s] of this.items) if (!els.includes(el)) this.drop(el, s);
    for (const el of els) { const old = this.items.get(el), made = el.dataset.ink === "photo" ? this.photo(el, old) : this.title(el, old); el.classList.toggle("is-ink", !!made); el.classList.toggle("is-flat", !made); if (made) this.items.set(el, made); }
  }
  private drop(el: HTMLElement, s: Shown) { this.group.remove(s.mesh); s.mesh.geometry.dispose(); (s.mesh.material as THREE.Material).dispose(); s.mesh.children.forEach((c) => ((c as THREE.Mesh).material as THREE.Material).dispose()); (s.u.tInk ?? s.u.tPic)?.value?.dispose?.(); s.dead = true; el.classList.remove("is-ink"); this.items.delete(el); }
  has(el: HTMLElement) { return this.items.has(el); }
  show(el: HTMLElement, on: boolean, now = false) { const s = this.items.get(el); if (!s) return; if (on && !s.on && s.gone > 0.98) { s.show = 0; s.gone = 0; } s.on = on; if (now) { s.show = 1; s.gone = on ? 0 : 1; } }

  private title(el: HTMLElement, old?: Shown): Shown | null {
    const css = getComputedStyle(el), size = parseFloat(css.fontSize), box = el.getBoundingClientRect(), key = `${el.textContent}|${size}|${Math.round(box.width)}`; if (!box.width) return old ?? null; if (old && old.mesh.userData.key === key) return old;
    const wide = parseFloat(css.fontStretch) || 100, face = `${css.fontWeight} ${wide >= 118 ? "expanded" : wide >= 106 ? "semi-expanded" : "normal"}`, res = Math.min(2, Math.max(1, (Math.min(devicePixelRatio, 1.5) * 150) / 150)), px = Math.min(size * res, 190), scale = px / size, pad = Math.ceil(px * 0.2), can = document.createElement("canvas"), ctx = can.getContext("2d", { willReadFrequently: false })!, font = `${face} ${px}px ${css.fontFamily}`; ctx.font = font;
    const m = ctx.measureText("Hg"), up = m.fontBoundingBoxAscent, tall = Math.ceil(up + m.fontBoundingBoxDescent), cell = new Map<string, { x: number; y: number; w: number }>(), glyphs: { t: string; x: number; y: number; w: number; h: number }[] = [], walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), range = document.createRange(); let want = 0, got = 0;
    for (let node = walk.nextNode(); node; node = walk.nextNode()) { let i = 0; for (const t of parts(node.textContent ?? "")) { const from = i; i += t.length; if (!t.trim()) continue; range.setStart(node, from); range.setEnd(node, i); const r = range.getClientRects()[0]; if (!r) continue; glyphs.push({ t, x: r.left - box.left, y: r.top - box.top, w: r.width, h: r.height }); want += r.width; got += ctx.measureText(t).width / scale; } }
    /* If the browser draws the letters with other widths than the page does, the page keeps its own title. */
    if (!glyphs.length || Math.abs(got + (parseFloat(css.letterSpacing) || 0) * glyphs.length - want) / want > 0.05) { console.warn("title stays flat", el.textContent, got, want); return null; }
    const W = 1024; let x = 0, y = 0; for (const g of glyphs) if (!cell.has(g.t)) { const w = Math.ceil(ctx.measureText(g.t).width) + pad * 2; if (x + w > W) { x = 0; y += tall + pad * 2; } cell.set(g.t, { x, y, w }); x += w; } const H = Math.min(4096, y + tall + pad * 2);
    can.width = Math.max(W, ...[...cell.values()].map((c) => c.w)); can.height = H; ctx.fillStyle = "#000"; ctx.fillRect(0, 0, can.width, H); ctx.font = font; ctx.fillStyle = "#fff"; ctx.textBaseline = "alphabetic"; for (const [t, c] of cell) ctx.fillText(t, c.x + pad, c.y + pad + up);
    const map = new THREE.CanvasTexture(can); map.flipY = false; map.generateMipmaps = true; map.minFilter = THREE.LinearMipmapLinearFilter; map.colorSpace = THREE.NoColorSpace; map.anisotropy = 2;
    const n = glyphs.length, B = new Float32Array(n * 4), U = new Float32Array(n * 4), S = new Float32Array(n * 2), P = pad / scale; glyphs.forEach((g, i) => { const c = cell.get(g.t)!; B.set([g.x - P, g.y - P + (g.h - tall / scale) / 2, c.w / scale, (tall + pad * 2) / scale], i * 4); U.set([c.x / can.width, c.y / H, (c.x + c.w) / can.width, (c.y + tall + pad * 2) / H], i * 4); S.set([i / Math.max(1, n - 1), (Math.sin(i * 12.9898) * 43758.5453) % 1 < 0 ? 1 + ((Math.sin(i * 12.9898) * 43758.5453) % 1) : (Math.sin(i * 12.9898) * 43758.5453) % 1], i * 2); });
    const g = new THREE.InstancedBufferGeometry(); g.index = this.quad.index; g.setAttribute("position", this.quad.attributes.position); g.setAttribute("aBox", new THREE.InstancedBufferAttribute(B, 4)); g.setAttribute("aUv", new THREE.InstancedBufferAttribute(U, 4)); g.setAttribute("aSeed", new THREE.InstancedBufferAttribute(S, 2)); g.instanceCount = n;
    const u = { ...this.env, ...this.common, tInk: { value: map }, uAt: { value: new THREE.Vector2() }, uDist: { value: away(el) }, uShow: { value: 0 }, uGone: { value: 0 }, uSize: { value: size }, uDepthOnly: { value: 0 } }, mat = (only: boolean) => new THREE.ShaderMaterial({ vertexShader: LETTER_V, fragmentShader: LETTER_F, uniforms: only ? { ...u, uDepthOnly: { value: 1 } } : u, ...(only ? MARK : CLEAR), side: THREE.DoubleSide });
    const mesh = this.mesh(g, mat(false), mat(true), key, u.uDist.value), was = old; if (was) this.drop(el, was); return { el, mesh, u, show: was?.show ?? 0, gone: was?.gone ?? 0, on: was?.on ?? false };
  }
  private photo(el: HTMLElement, old?: Shown): Shown | null {
    const img = el.querySelector("img"); if (!img) return null; if (old) return old; const fit = { value: new THREE.Vector2(1, 1) }, map = new THREE.Texture(); map.colorSpace = THREE.NoColorSpace; map.generateMipmaps = true; map.minFilter = THREE.LinearMipmapLinearFilter; map.anisotropy = 4;
    const u = { ...this.env, ...this.common, tPic: { value: map }, uAt: { value: new THREE.Vector2() }, uBox: { value: new THREE.Vector2(1, 1) }, uCrop: fit, uDist: { value: away(el) }, uShow: { value: 0 }, uGone: { value: 0 }, uRound: { value: el.dataset.round !== undefined ? 1 : 0 }, uLean: { value: new THREE.Vector3() }, uTap: { value: new THREE.Vector4(0, 0, 9, 0) }, uDepthOnly: { value: 0 } }, g = new THREE.PlaneGeometry(1, 1, 1, 14);
    const mat = (only: boolean) => new THREE.ShaderMaterial({ vertexShader: PHOTO_V, fragmentShader: PHOTO_F, uniforms: only ? { ...u, uDepthOnly: { value: 1 } } : u, ...(only ? MARK : CLEAR), side: THREE.DoubleSide }), mesh = this.mesh(g, mat(false), mat(true), "photo", u.uDist.value), s: Shown = { el, mesh, u, show: 0, gone: 0, on: false, v: new THREE.Vector3() }; mesh.userData.ready = false;
    /* the picture comes from the page itself, in the size the browser chose, and is unpacked away from the main thread */
    const take = async () => { try { const b = await createImageBitmap(img, { imageOrientation: "flipY" }); if (s.dead) return b.close(); map.image = b; map.flipY = false; map.needsUpdate = true; mesh.userData.w = b.width / b.height; mesh.userData.ready = true; } catch { this.drop(el, s); el.classList.add("is-flat"); } }; img.loading = "eager"; if (img.complete && img.naturalWidth) void take(); else img.addEventListener("load", () => void take(), { once: true });
    return s;
  }
  private mesh(g: THREE.BufferGeometry, m: THREE.Material, depth: THREE.Material, key: string, far: number) { const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 23 + (90 - far) / 100; mesh.visible = false; mesh.userData.key = key; const d = new THREE.Mesh(g, depth); d.frustumCulled = false; d.renderOrder = mesh.renderOrder + 0.001; mesh.add(d); this.group.add(mesh); return mesh; }

  private hand = new THREE.Vector2(-1e4, -1e4); private pull = new THREE.Vector2(); private feel = 0;
  /** Where the pointer is, in pixels. Null: there is none. */
  point(x: number | null, y = 0) { if (x === null) { this.feel = 0; return; } if (!this.feel) this.common.uHand.value.set(x, y, 0); this.feel = 1; this.hand.set(x, y); }
  /** A click on a title or a photograph. */
  hit(el: HTMLElement, x: number, y: number) {
    const s = this.items.get(el); if (!s || s.show < 0.6 || s.gone > 0.3) return false; const r = el.getBoundingClientRect();
    if (s.v) { s.u.uTap.value.set((x - r.left) / r.height, 1 - (y - r.top) / r.height, 0, 1); s.v.add(new THREE.Vector3(((x - r.left) / r.width - 0.5) * 26, ((y - r.top) / r.height - 0.5) * 26, -14)); } else { const h = this.common.uHit.value; if (h.w && h.z < 0.7) return false; h.set(x, y, 0, 1); } return true;
  }
  /** Follows the page: a title sits exactly where the HTML has it. sun: where the sun stands on the screen, -1 to 1. */
  tick(dt: number, w: number, h: number, tilt: THREE.Vector2, sun: THREE.Vector3, flow: number) {
    this.common.uView.value.set(w, h); this.common.uTilt.value.set(tilt.x * 0.07, -tilt.y * 0.05); this.common.uSunAt.value.set(((sun.x * 0.5 + 0.5) * w) / h, 0.5 - sun.y * 0.5); this.common.uFlow.value = THREE.MathUtils.clamp(flow * 0.012, -0.09, 0.09);
    const hand = this.common.uHand.value, hit = this.common.uHit.value; this.pull.x += ((this.hand.x - hand.x) * 170 - this.pull.x * 19) * dt; this.pull.y += ((this.hand.y - hand.y) * 170 - this.pull.y * 19) * dt; hand.x += this.pull.x * dt; hand.y += this.pull.y * dt; hand.z += (this.feel * Math.min(1, 0.55 + this.pull.length() / 1500) - hand.z) * (1 - Math.exp(-dt * 7)); if (hit.w && (hit.z += dt) > 3.4) hit.w = 0;
    for (const s of this.items.values()) {
      const photo = s.u.uBox, ready = !photo || s.mesh.userData.ready; if (s.on && ready && !this.wait) { s.show = Math.min(1, s.show + dt / 0.95); s.gone = Math.max(0, s.gone - dt / 0.35); } else if (!s.on) s.gone = s.show > 0 ? Math.min(1, s.gone + dt / 0.6) : 1;
      let see = ready && s.show > 0.001 && s.gone < 0.999; if (see) { const r = s.el.getBoundingClientRect(); see = r.bottom > -60 && r.top < h + 60; if (see) { s.u.uAt.value.set(r.left, r.top); if (photo) { photo.value.set(r.width, r.height); const a = r.width / r.height, b = s.mesh.userData.w; s.u.uCrop.value.set(a < b ? a / b : 1, a < b ? 1 : b / a); const v = s.v!, L = s.u.uLean.value, x = (hand.x - r.left) / r.width, y = (hand.y - r.top) / r.height, over = this.feel && x > 0 && x < 1 && y > 0 && y < 1 ? 1 : 0; v.x += ((over * (x - 0.5) * 2 - L.x) * 95 - v.x * 7) * dt; v.y += ((over * (y - 0.5) * 2 - L.y) * 95 - v.y * 7) * dt; v.z += ((over - L.z) * 95 - v.z * 8) * dt; L.addScaledVector(v, dt); const t = s.u.uTap.value; if (t.w && (t.z += dt) > 3) t.w = 0; } } }
      s.mesh.visible = see; s.u.uShow.value = s.show; s.u.uGone.value = s.gone;
    }
  }
  /** Titles that are leaving right now, as points on the screen, so embers can rise from them. */
  leaving(): DOMRect | null { for (const s of this.items.values()) if (!s.u.uBox && !s.on && s.gone > 0.02 && s.gone < 0.75 && s.mesh.visible) return s.el.getBoundingClientRect(); return null; }
  dispose() { for (const [el, s] of [...this.items]) this.drop(el, s); this.quad.dispose(); }
}

/** A deep plum shade behind the letters: on the side of the screen, or along its lower edge. It lies inside the scene, so letters and embers stay bright on it and no edge ever moves over the picture. */
export class Veil {
  mesh: THREE.Mesh; private u = { uOn: { value: new THREE.Vector2() }, uTall: { value: 0 } }; private want = new Map<HTMLElement, [number, number]>();
  constructor() { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, ...CLEAR, depthTest: false, vertexShader: `varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.5, 1.0); }`, fragmentShader: `varying vec2 vUv; uniform vec2 uOn; uniform float uTall; void main(){ float up = 1.0 - smoothstep(0.34, 0.72, vUv.y), side = mix(1.0 - smoothstep(0.16, 0.74, vUv.x + (vUv.y - 0.5) * 0.06), up, uTall), low = mix(1.0 - smoothstep(0.2, 0.6, vUv.y + vUv.x * 0.24), up, uTall); float a = 1.0 - (1.0 - side * uOn.x) * (1.0 - low * uOn.y); if (a < 0.002) discard; gl_FragColor = vec4(0.0095, 0.0022, 0.017, a); }` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 22; this.mesh.visible = false; }
  set(el: HTMLElement, dark: number, low = false) { if (dark) this.want.set(el, low ? [0, dark] : [dark, 0]); else this.want.delete(el); }
  tick(dt: number, tall: boolean) { let x = 0, y = 0; for (const [el, k] of this.want) if (el.isConnected) { x = Math.max(x, k[0]); y = Math.max(y, k[1]); } if (tall && x && y) { x = Math.max(x, y); y = 0; } const on = this.u.uOn.value, e = 1 - Math.exp(-dt * 4.2); on.x += (x - on.x) * e; on.y += (y - on.y) * e; this.u.uTall.value = tall ? 1 : 0; this.mesh.visible = on.x + on.y > 0.004; }
}
