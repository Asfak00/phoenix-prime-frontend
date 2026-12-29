import * as THREE from "three";

/**
 * The lens. The scene is drawn once into a picture that can hold very bright light, and everything a real camera adds is done here:
 * glow around bright things, rays that fall past the phoenix and the letters, soft focus in front of and behind the subject, and the film colours.
 */
export type Lens = { focus: number; /** Things nearer than this get soft. */ near: number; blur: number; /** Soft focus of far things, 0 to 1 of blur. */ far: number; glow: number; rays: number; dim: number; sun: THREE.Vector3; /** The ring a click sends over the picture: x, y (0 to 1), seconds since, strength. */ wave?: THREE.Vector4 };
const FULL = `varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const DEPTH = /* glsl */ `uniform sampler2D tDepth; uniform vec2 uClip; float away(vec2 uv){ float z = texture2D(tDepth, uv).r; return uClip.x * uClip.y / max(uClip.y - z * (uClip.y - uClip.x), 0.0001); }`;
/* sharp things give no colour to the blur, so no halo stands around the letters */
const FAR = `float far(float z){ return clamp((1.0 - uFocus / z) * uBlur * 1.5 - 0.16, 0.0, 1.0); }`;
const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, more: THREE.ShaderMaterialParameters = {}) => new THREE.ShaderMaterial({ vertexShader: FULL, fragmentShader: `varying vec2 vUv;\n${fragmentShader}`, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...more });
const tex = () => ({ value: null as THREE.Texture | null }), v2 = () => ({ value: new THREE.Vector2() });
const LEVELS = 6;

export class Post {
  main: THREE.WebGLRenderTarget; /** A tiny twin of the main picture: things are drawn here once in advance. */ warm: THREE.WebGLRenderTarget;
  private half: THREE.WebGLRenderTarget[] = []; private soft: THREE.WebGLRenderTarget[]; private ray: THREE.WebGLRenderTarget[];
  private stage = new THREE.Scene(); private eye = new THREE.Camera(); private tri: THREE.Mesh; private w = 2; private h = 2;
  private down = pass(/* glsl */ `uniform sampler2D tMap; uniform vec2 uStep; uniform float uFirst;
    vec3 get(vec2 o){ return min(texture2D(tMap, vUv + o * uStep).rgb, vec3(24.0)); } float w(vec3 c){ return mix(1.0, 1.0 / (1.0 + max(c.r, max(c.g, c.b))), uFirst); }
    void main(){ vec3 a = get(vec2(0.0)), b = get(vec2(-1.0, -1.0)), c = get(vec2(1.0, -1.0)), d = get(vec2(-1.0, 1.0)), e = get(vec2(1.0, 1.0)); float A = w(a) * 4.0, B = w(b), C = w(c), D = w(d), E = w(e); gl_FragColor = vec4((a * A + b * B + c * C + d * D + e * E) / (A + B + C + D + E), 1.0); }`, { tMap: tex(), uStep: v2(), uFirst: { value: 0 } });
  private up = pass(/* glsl */ `uniform sampler2D tMap; uniform vec2 uStep; uniform float uMix;
    void main(){ vec3 c = vec3(0.0); vec2 s = uStep; c += texture2D(tMap, vUv + vec2(-s.x, 0.0) * 2.0).rgb + texture2D(tMap, vUv + vec2(s.x, 0.0) * 2.0).rgb + texture2D(tMap, vUv + vec2(0.0, s.y) * 2.0).rgb + texture2D(tMap, vUv - vec2(0.0, s.y) * 2.0).rgb; c += (texture2D(tMap, vUv + s).rgb + texture2D(tMap, vUv - s).rgb + texture2D(tMap, vUv + vec2(s.x, -s.y)).rgb + texture2D(tMap, vUv + vec2(-s.x, s.y)).rgb) * 2.0; gl_FragColor = vec4(c / 12.0, uMix); }`, { tMap: tex(), uStep: v2(), uMix: { value: 0.6 } }, { transparent: true, blending: THREE.NormalBlending });
  /* soft focus: colour in rgb, and in alpha how much a near thing spreads over what is behind it */
  private near = pass(/* glsl */ `uniform sampler2D tMap; uniform vec2 uStep; uniform float uFocus, uBlur, uNear, uSoft; ${DEPTH} ${FAR}
    void main(){ vec3 c = vec3(0.0); float n = 0.0, k = 0.0; for (int i = 0; i < 16; i++) { vec2 p = vUv + (vec2(float(i % 4), float(i / 4)) - 1.5) * uStep * 2.4; float z = away(p), q = clamp((uNear / z - 1.15) * 1.1, 0.0, 1.0), w = 0.004 + q * 2.0 + far(z); n += q; c += min(texture2D(tMap, p).rgb, vec3(12.0)) * w; k += w; } gl_FragColor = vec4(c / k, n / 16.0 * uSoft); }`, { tMap: tex(), tDepth: tex(), uClip: v2(), uStep: v2(), uFocus: { value: 10 }, uNear: { value: 5 }, uSoft: { value: 1 }, uBlur: { value: 0 } });
  private spread = pass(/* glsl */ `uniform sampler2D tMap; uniform vec2 uStep; uniform float uFocus, uBlur; ${DEPTH} ${FAR} void main(){ vec4 c = vec4(0.0); float k = 0.0; for (int i = 0; i < 12; i++) { float a = float(i) * 2.399963, r = sqrt((float(i) + 0.5) / 12.0) * 3.4; vec2 q = vUv + vec2(cos(a), sin(a)) * r * uStep; vec4 t = texture2D(tMap, q); float z = away(q), w = 0.004 + far(z) + t.a * 1.5; c.rgb += t.rgb * w; c.a += t.a; k += w; } gl_FragColor = vec4(c.rgb / k, c.a / 12.0); }`, { tMap: tex(), tDepth: tex(), uClip: v2(), uStep: v2(), uFocus: { value: 10 }, uBlur: { value: 0 } });
  /* sun rays: only open sky gives light, everything in front of it cuts a shadow into the rays */
  private open = pass(/* glsl */ `uniform sampler2D tMap, tDepth; uniform vec2 uSun; uniform float uAspect; void main(){ float sky = step(0.99995, texture2D(tDepth, vUv).r); vec2 d = (vUv - uSun) * vec2(uAspect, 1.0); gl_FragColor = vec4(min(texture2D(tMap, vUv).rgb, vec3(5.0)) * sky * exp(-dot(d, d) * 3.2), 1.0); }`, { tMap: tex(), tDepth: tex(), uSun: v2(), uAspect: { value: 1 } });
  private pull = pass(/* glsl */ `uniform sampler2D tMap; uniform vec2 uSun; uniform float uLong; void main(){ vec2 d = (uSun - vUv) * uLong; vec3 c = vec3(0.0); float k = 0.0; for (int i = 0; i < 8; i++) { float w = 1.0 - float(i) * 0.085; c += texture2D(tMap, vUv + d * float(i) / 8.0).rgb * w; k += w; } gl_FragColor = vec4(c / k, 1.0); }`, { tMap: tex(), uSun: v2(), uLong: { value: 0.5 } });
  private film = pass(/* glsl */ `uniform sampler2D tMain, tGlow, tSoft, tRay; uniform float uFocus, uBlur, uGlow, uRays, uDim, uTime, uAspect; uniform vec2 uPx; uniform vec4 uWave; ${DEPTH} ${FAR}
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      /* a click bends the light like a drop on water */
      vec2 uv = vUv; float ring = 0.0; if (uWave.w > 0.002) { vec2 d = (vUv - uWave.xy) * vec2(uAspect, 1.0); float r = length(d), q = r - uWave.z * 0.9; ring = exp(-q * q * 220.0) * uWave.w * exp(-uWave.z * 2.3); uv -= d / max(r, 0.002) / vec2(uAspect, 1.0) * ring * 0.024; }
      vec3 c = texture2D(tMain, uv).rgb;
      if (uBlur > 0.01) { vec4 s = texture2D(tSoft, uv); c = mix(c, s.rgb, clamp(max(far(away(uv)) * 1.3, s.a * 1.5), 0.0, 1.0)); }
      vec3 g = texture2D(tGlow, uv).rgb; c = mix(c, g, uGlow) + g * g * uGlow * 0.10; if (uRays > 0.004) c += texture2D(tRay, uv).rgb * uRays; c += (g + vec3(0.10, 0.05, 0.02)) * vec3(1.0, 0.62, 0.3) * ring * 0.55;
      vec2 q = (vUv - 0.5) * vec2(mix(1.0, uAspect, 0.55), 1.0); c *= mix(1.0, smoothstep(1.05, 0.22, length(q)), 0.46) * (1.0 - uDim);
      /* film curve: strong oranges roll toward gold, the way fire does, and never wash out to pink */
      vec3 k = 1.0 - exp(-max(c, 0.0) * 1.34); k = mix(k, k * k * (3.0 - 2.0 * k), 0.46);
      float l = dot(k, vec3(0.25, 0.6, 0.15)); k = mix(vec3(l), k, 1.10); k += vec3(0.020, 0.002, 0.030) * (1.0 - smoothstep(0.0, 0.34, l)); k *= mix(vec3(1.0), vec3(1.035, 1.0, 0.94), smoothstep(0.35, 1.0, l)); k = clamp(k, 0.0, 1.0);
      vec3 o = mix(k * 12.92, 1.055 * pow(max(k, 0.0001), vec3(0.41667)) - 0.055, step(0.0031308, k));
      o += (hash(gl_FragCoord.xy + fract(uTime) * 61.7) - 0.5) * (0.030 - 0.014 * l); gl_FragColor = vec4(o, 1.0);
    }`, { tMain: tex(), tGlow: tex(), tSoft: tex(), tRay: tex(), tDepth: tex(), uClip: v2(), uFocus: { value: 10 }, uBlur: { value: 0 }, uGlow: { value: 0.1 }, uRays: { value: 0 }, uDim: { value: 0 }, uTime: { value: 0 }, uAspect: { value: 1 }, uPx: v2(), uWave: { value: new THREE.Vector4() } });
  /** Slow devices lose the rays and the soft focus before they lose more sharpness. */
  rich = true;

  constructor(private r: THREE.WebGLRenderer, small: boolean) {
    const gl = r.getContext(), wide = !!gl.getExtension("EXT_color_buffer_float"); if (!wide && !gl.getExtension("EXT_color_buffer_half_float")) throw new Error("no high-range pictures");
    const type = wide ? THREE.UnsignedInt101111Type : THREE.HalfFloatType, format = wide ? THREE.RGBFormat : THREE.RGBAFormat, make = (more: THREE.RenderTargetOptions = {}) => new THREE.WebGLRenderTarget(2, 2, { type, format, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...more }), samples = small ? 2 : 4;
    this.main = make({ depthBuffer: true, samples, depthTexture: new THREE.DepthTexture(2, 2, THREE.UnsignedIntType) }); this.warm = make({ depthBuffer: true, samples, depthTexture: new THREE.DepthTexture(8, 8, THREE.UnsignedIntType) }); this.warm.setSize(8, 8);
    for (let i = 0; i < LEVELS; i++) this.half.push(make()); const h = { type: THREE.HalfFloatType, format: THREE.RGBAFormat }; this.soft = [make(h), make(h)]; this.ray = [make(), make()];
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); this.tri = new THREE.Mesh(g, this.down); this.tri.frustumCulled = false; this.stage.add(this.tri);
  }
  size(w: number, h: number) {
    w = Math.max(2, Math.floor(w)); h = Math.max(2, Math.floor(h)); if (w === this.w && h === this.h) return; this.w = w; this.h = h; this.main.setSize(w, h); this.half.forEach((t, i) => t.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1)))); for (const t of [...this.soft, ...this.ray]) t.setSize(Math.max(2, w >> 2), Math.max(2, h >> 2));
  }
  private draw(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) { this.tri.material = m; this.r.setRenderTarget(to); this.r.render(this.stage, this.eye); }
  private from(m: THREE.ShaderMaterial, t: THREE.WebGLRenderTarget) { m.uniforms.tMap.value = t.texture; (m.uniforms.uStep?.value as THREE.Vector2 | undefined)?.set(1 / t.width, 1 / t.height); }
  render(scene: THREE.Scene, cam: THREE.PerspectiveCamera, lens: Lens, time: number) {
    const { r, half, soft, ray } = this, auto = r.autoClear, depth = this.main.depthTexture; r.autoClear = true; r.setRenderTarget(this.main); r.render(scene, cam); r.autoClear = false;
    this.down.uniforms.uFirst.value = 1; this.from(this.down, this.main); this.draw(this.down, half[0]); this.down.uniforms.uFirst.value = 0; this.from(this.down, half[0]); this.draw(this.down, half[1]);
    const blur = this.rich ? lens.blur : 0, on = this.rich && lens.rays > 0.004 && lens.sun.z < 1 && Math.abs(lens.sun.x) < 1.9 && Math.abs(lens.sun.y) < 1.9;
    if (blur > 0.01) { for (const m of [this.near, this.spread]) { const u = m.uniforms; u.tDepth.value = depth; u.uClip.value.set(cam.near, cam.far); u.uFocus.value = lens.focus; u.uBlur.value = blur * lens.far; } this.near.uniforms.uNear.value = lens.near; this.near.uniforms.uSoft.value = Math.min(1, blur * 1.6); this.from(this.near, this.main); this.draw(this.near, soft[0]); this.from(this.spread, soft[0]); this.draw(this.spread, soft[1]); }
    if (on) { const at = new THREE.Vector2(lens.sun.x * 0.5 + 0.5, lens.sun.y * 0.5 + 0.5), u = this.open.uniforms; u.tMap.value = half[1].texture; u.tDepth.value = depth; u.uSun.value.copy(at); u.uAspect.value = cam.aspect; this.draw(this.open, ray[0]); [0.55, 0.32, 0.12].forEach((long, i) => { this.pull.uniforms.tMap.value = ray[i % 2].texture; this.pull.uniforms.uSun.value.copy(at); this.pull.uniforms.uLong.value = long; this.draw(this.pull, ray[(i + 1) % 2]); }); }
    for (let i = 2; i < LEVELS; i++) { this.from(this.down, half[i - 1]); this.draw(this.down, half[i]); } for (let i = LEVELS - 1; i > 0; i--) { this.up.uniforms.uMix.value = i === 1 ? 0.8 : 0.62; this.from(this.up, half[i]); this.draw(this.up, half[i - 1]); }
    const u = this.film.uniforms; u.tMain.value = this.main.texture; u.tGlow.value = half[0].texture; u.tSoft.value = soft[1].texture; u.tRay.value = ray[1].texture; u.tDepth.value = depth; u.uClip.value.set(cam.near, cam.far); u.uFocus.value = lens.focus; u.uBlur.value = Math.max(blur * lens.far, blur > 0.01 ? 0.011 : 0); u.uGlow.value = lens.glow; u.uRays.value = on ? lens.rays : 0; u.uDim.value = lens.dim; if (lens.wave) u.uWave.value.copy(lens.wave); u.uTime.value = time; u.uAspect.value = cam.aspect; this.draw(this.film, null); r.autoClear = auto;
  }
  dispose() { for (const t of [this.main, this.warm, ...this.half, ...this.soft, ...this.ray]) { t.depthTexture?.dispose(); t.dispose(); } for (const m of [this.down, this.up, this.near, this.spread, this.open, this.pull, this.film]) m.dispose(); this.tri.geometry.dispose(); }
}
