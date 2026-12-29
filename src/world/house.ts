import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { LIGHT, OUT, useEnv } from "./env";
import { V } from "./version";

/** Places in the house, in metres. x runs left to right, y is up, the open front is at z = 0 and the back wall at z = -3.7. */
export const UP = 2.95, bay = (i: number) => -5.4 + 3.6 * i;
export type RoomKey = "bath" | "kitchen" | "medicine" | "laundry" | "skills" | "door" | "living" | "bedroom";
export const ROOM: Record<RoomKey, { i: number; up: 0 | 1; focus: [number, number, number]; near: number; az: number; el: number }> = {
  bath: { i: 0, up: 1, focus: [bay(0) - 0.42, UP + 1.14, -2.95], near: 2.5, az: 9, el: 5 },
  kitchen: { i: 0, up: 0, focus: [bay(0) + 0.3, 1.06, -2.3], near: 2.55, az: -10, el: 15 },
  medicine: { i: 1, up: 0, focus: [bay(1), 1.06, -2.1], near: 2.55, az: 9, el: 11 },
  laundry: { i: 2, up: 1, focus: [bay(2) - 0.02, UP + 0.98, -3.05], near: 3.05, az: -8, el: 6 },
  skills: { i: 3, up: 1, focus: [bay(3) - 0.05, UP + 1.12, -2.95], near: 2.65, az: 9, el: 9 },
  door: { i: 3, up: 0, focus: [bay(3) - 0.05, 1.12, -2.75], near: 2.75, az: -7, el: 4 },
  living: { i: 2, up: 0, focus: [bay(2) - 0.05, 0.8, -2.2], near: 2.75, az: -10, el: 17 },
  bedroom: { i: 1, up: 1, focus: [bay(1) - 0.15, UP + 1.02, -2.6], near: 2.6, az: 10, el: 9 },
};
const slot = (r: { i: number; up: number }) => r.i + 4 * r.up;

const RANGE = 2.5; // the baked pictures store the square root of light, up to this brightness
const clamp = THREE.MathUtils.clamp, step = (x: number, a: number, b: number) => THREE.MathUtils.smoothstep(x, a, b), lerp = THREE.MathUtils.lerp;
const outBounce = (t: number) => { const n = 7.5625, d = 2.75; if (t < 1 / d) return n * t * t; if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75; if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375; return n * (t -= 2.625 / d) * t + 0.984375; };

/**
 * The outside of the house is made of loose pieces: boards, panels, windows, roof battens. Each knows its middle and has a number of its own.
 * uBuild 0 to 1: they fall from the sky and settle, the roof last. uBlow 0 to 1: the front comes apart and hangs in the air beside the house. uAway: those pieces are gone.
 * uKnock: a click sends a wave through them. uRayO, uRayD: they give way to the pointer.
 */
const LOOSE = /* glsl */ `attribute vec4 _piece; uniform float uBuild, uBlow, uAway, uRayK, uTime; uniform vec3 uRayO, uRayD; uniform vec4 uKnock;
mat3 turnBy(vec3 k, float a){ float c = cos(a), s = sin(a), o = 1.0 - c; return mat3(c + k.x*k.x*o, k.y*k.x*o + k.z*s, k.z*k.x*o - k.y*s, k.x*k.y*o - k.z*s, c + k.y*k.y*o, k.z*k.y*o + k.x*s, k.x*k.z*o + k.y*s, k.y*k.z*o - k.x*s, c + k.z*k.z*o); }
float drop(float t){ if (t < 0.5) return 1.0 - 4.0 * t * t; if (t < 0.8) { t = (t - 0.65) / 0.15; return 0.13 * (1.0 - t * t); } t = (t - 0.9) / 0.1; return 0.03 * (1.0 - t * t); }
float land(float t){ t -= 1.0; return 1.0 + t * t * (2.9 * t + 1.9); }
void loose(inout vec3 p, inout vec3 n){
  vec3 c = _piece.xyz, move = vec3(0.0); float s = _piece.w, ang = 0.0, size = 1.0; vec3 r = fract(s * vec3(17.13, 43.71, 91.37)) * 2.0 - 1.0, ax = normalize(r + vec3(0.02, 0.3, 0.01));
  if (uBuild < 1.0) {
    float skin = smoothstep(0.02, 0.05, c.z), roof = smoothstep(5.5, 5.6, c.y), late = mix(0.03 + 0.12 * clamp(c.y / 5.6, 0.0, 1.0) + skin * (0.1 + 0.19 * clamp(c.y / 5.6, 0.0, 1.0) + 0.07 * clamp(c.x / 14.4 + 0.5, 0.0, 1.0) + 0.02 * s), 0.46 + 0.32 * clamp((c.y - 5.6) / 3.2, 0.0, 1.0), roof), q = clamp((uBuild - late) / 0.2, 0.0, 1.0), far = 1.0 - q;
    if (skin > 0.5 && roof < 0.5) { move = (1.0 - land(q)) * vec3(r.x * 1.2 + sign(c.x) * 2.0, 2.6 + r.y * 1.2, 8.5 + r.z * 1.5); ang = far * far * (0.4 + 0.4 * s) * sign(r.x); }
    else { move = vec3(roof * r.x * 0.6 * far, drop(q) * (9.0 + 5.0 * s), 0.0); if (abs(c.x) > 7.0) move.x += sign(c.x) * far * far * 4.0; ax = vec3(0.0, 0.0, 1.0); ang = r.y * far * (roof > 0.5 ? 0.14 : 0.05); }
    size = smoothstep(0.0, 0.08, q);
  }
  #ifdef FRONT
  if (uBlow > 0.0) { /* the outer boards go first; the wall opens like two wings */
    float a = clamp(abs(c.x) / 7.2, 0.0, 1.0), sg = c.x < 0.0 ? -1.0 : 1.0, t = clamp(uBlow * 1.6 - 0.6 * ((1.0 - a) * 0.86 + 0.14 * s), 0.0, 1.0), lift = smoothstep(0.0, 0.45, t), slide = t * t * (3.0 - 2.0 * t), layer = clamp((c.z - 0.05) / 0.1, 0.0, 2.2);
    vec3 to = vec3(sg * (8.5 + 5.6 * a), c.y * 1.13 + 0.12, 0.3 + 5.4 * a * a);
    move += vec3((to.x - c.x) * slide, (to.y - c.y) * lift, (to.z - c.z) * slide + (0.5 + 0.75 * layer) * lift + sin(slide * 3.14159) * (1.6 + 1.6 * a)) + vec3(0.0, sin(uTime * 0.8 + c.x * 0.5 + s * 5.0) * 0.07, 0.0) * lift;
    move += vec3(sg * uAway * uAway * 8.0, uAway * uAway * 2.0, uAway * 2.0); ax = normalize(vec3(r.x * 0.12, 1.0, r.z * 0.12)); ang += -sg * atan(10.8 * a, 5.6) * slide + sin(uTime * 0.6 + s * 30.0) * 0.05 * lift; size *= 1.0 - smoothstep(0.3, 1.0, uAway) * smoothstep(0.2, 0.8, t);
  }
  #endif
  if (uKnock.w < 3.0) { float d = distance(c, uKnock.xyz), q = d - uKnock.w * 9.0, w = exp(-q * q * 0.5) * exp(-uKnock.w * 1.5 - d * 0.05); move += vec3(0.0, c.y > 5.5 ? w * 0.22 : w * 0.04, c.z > 0.0 ? w * 0.42 : 0.0); ang += w * r.y * 0.13; }
  if (uRayK > 0.01 && uBlow > 0.3) { vec3 o = c + move - uRayO; float l = dot(o, uRayD); vec3 away = o - uRayD * l; float d = length(away), w = exp(-d * d * 0.7) * uRayK * step(0.0, l) * uBlow; move += away / max(d, 0.05) * w * 1.3; ang += w * 2.4; }
  if (size < 0.999 || ang != 0.0) { mat3 m = turnBy(ax, ang); p = c + m * (p - c) * size; n = m * n; } p += move;
}`;

const TINT = [ // colour of daylight inside the house through the day
  [0, 0.62, 0.5, 0.42], [0.1, 0.98, 0.86, 0.72], [0.3, 1.02, 0.98, 0.92], [0.5, 1.0, 1.0, 0.98], [0.7, 1.08, 0.86, 0.62], [0.84, 0.62, 0.36, 0.27], [0.93, 0.16, 0.12, 0.2], [1.0, 0.045, 0.055, 0.12], [1.18, 0.2, 0.15, 0.2], [1.4, 0.62, 0.5, 0.42],
];
export type Parts = Record<string, { col: number[]; rough: number }>;

export class House {
  group = new THREE.Group(); lamp = new Float32Array(8); ready = false; whole = false; hands: { h?: THREE.Object3D; m?: THREE.Object3D } = {};
  private uni = { uTint: { value: new THREE.Vector3(1, 1, 1) }, uLamp: { value: this.lamp }, uPorch: { value: 0 } };
  private bits = { uBuild: { value: 1 }, uBlow: { value: 0 }, uAway: { value: 0 }, uRayK: { value: 0 }, uRayO: { value: new THREE.Vector3() }, uRayD: { value: new THREE.Vector3(0, 0, -1) }, uKnock: { value: new THREE.Vector4(0, 0, 0, 9) } };
  /** How far the house is built, 0 to 1. Only the opening changes this. */
  set built(x: number) { this.bits.uBuild.value = x; } get built() { return this.bits.uBuild.value; }
  /** The pieces that hang in the air leave the picture (1) or come back (0). */
  set away(x: number) { this.bits.uAway.value = x; }
  /** A knock on the wall: the boards jump, starting here. */
  knock(at: THREE.Vector3) { this.bits.uKnock.value.set(at.x, at.y, at.z, 0); }
  /** The line of sight under the pointer; the loose pieces give way to it. */
  hand(ray: THREE.Ray | null, dt: number) { const b = this.bits; if (ray) { b.uRayO.value.copy(ray.origin); if (b.uRayK.value < 0.02) b.uRayD.value.copy(ray.direction); else b.uRayD.value.lerp(ray.direction, 1 - Math.exp(-dt * 6)).normalize(); } b.uRayK.value += ((ray ? 1 : 0) - b.uRayK.value) * (1 - Math.exp(-dt * 4)); if (b.uKnock.value.w < 9) b.uKnock.value.w += dt; }
  /** The light of the rooms, for the people and things that are not part of the house. */
  get lights() { return this.uni; }
  private part: Record<string, THREE.Object3D> = {}; private rest: Record<string, { p: THREE.Vector3; r: THREE.Euler; s: THREE.Vector3 }> = {};
  private front: THREE.Object3D[] = []; private drum = new THREE.Group(); private water!: THREE.Mesh; private beam!: THREE.Mesh; private textures: THREE.Texture[] = []; private filled: Record<string, boolean> = {};

  async load(renderer: THREE.WebGLRenderer, small: boolean, idle: () => Promise<void>) {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), q = small ? "-s" : "";
    const tex = async (n: string) => { const b = await (await fetch(`/world/${n}.webp?v=${V}`)).blob(), bmp = await createImageBitmap(b, { imageOrientation: "none", premultiplyAlpha: "none", colorSpaceConversion: "none" }), t = new THREE.Texture(bmp as unknown as HTMLImageElement); t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = Math.min(small ? 2 : 6, renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true; this.textures.push(t); return t; };
    /* The big room pictures go to the graphics chip in strips, one per quiet moment, so the page never stops. */
    const strips = async (t: THREE.Texture) => {
      const { width: w, height: h } = t.image as ImageBitmap, step = 384, to = t.clone(); to.source = new THREE.TextureSource(t.image); to.source.dataReady = false; to.needsUpdate = true; this.textures.push(to); await idle(); renderer.initTexture(to); to.generateMipmaps = false;
      for (let y = 0; y < h; y += step) { await idle(); const b = Math.min(h, y + step); to.generateMipmaps = b === h; renderer.copyTextureToTexture(t, to, new THREE.Box2(new THREE.Vector2(0, y), new THREE.Vector2(w, b)), new THREE.Vector2(0, y)); }
      return to;
    };
    /* The outside first: it is the only part visible at the start. Rooms follow while the visitor reads. */
    const [gltf, parts, oDay, oNight] = await Promise.all([loader.loadAsync(`/world/house.glb?v=${V}`), fetch(`/world/parts.json?v=${V}`).then((r) => r.json() as Promise<Parts>), tex(`outside-day${q}`), tex(`outside-night${q}`)]);
    const outside = this.baked(oDay, oNight, false), wall = this.baked(oDay, oNight, false, true), rooms = { upper: this.baked(oDay, oNight, true), ground: this.baked(oDay, oNight, true) };
    const nodes = [...gltf.scene.children];
    for (const o of nodes) {
      const m = o as THREE.Mesh; m.matrixAutoUpdate = true; m.frustumCulled = true;
      if (o.name === "upper" || o.name === "ground") { m.material = rooms[o.name]; m.visible = false; this.group.add(o); }
      else if (o.name === "exterior") { m.material = outside; this.group.add(o); }
      else if (o.name === "panelL" || o.name === "panelR") { m.material = wall; this.fold(o); }
      else if (o.name.startsWith("gw_")) { m.material = this.windowGlass(); this.fold(o); }
      else if (o.name.startsWith("gl_")) { m.material = this.clear(); m.renderOrder = 5; this.group.add(o); }
      else { m.material = this.plain(parts[o.name] ?? { col: [0.8, 0.8, 0.8], rough: 0.7 }, o.name.startsWith("mv_piece")); this.group.add(o); }
      this.part[o.name] = o; this.rest[o.name] = { p: o.position.clone(), r: o.rotation.clone(), s: o.scale.clone() };
    }
    this.hands = { h: this.part.mv_hour, m: this.part.mv_minute };
    const c = new THREE.Vector3(); const clothes = [0, 1, 2].map((k) => this.part[`mv_drum_${k}`]).filter(Boolean); clothes.forEach((o) => c.add(o.position)); c.divideScalar(Math.max(1, clothes.length)); this.drum.position.copy(c); clothes.forEach((o) => { o.position.sub(c); this.drum.add(o); }); this.group.add(this.drum);
    this.extras(); this.ready = true;
    const inside = Object.values(this.part).filter((o) => o.name.startsWith("mv_") || o.name.startsWith("gl_")); inside.forEach((o) => { o.visible = false; });
    await idle();
    for (const f of ["upper", "ground"] as const) { const [d, n] = await Promise.all([tex(`${f}-day${q}`), tex(`${f}-night${q}`)]); rooms[f].uniforms.tDay.value = await strips(d); rooms[f].uniforms.tNight.value = await strips(n); this.filled[f] = true; await idle(); }
    inside.forEach((o) => { o.visible = true; });
    this.whole = true;
  }
  private fold(o: THREE.Object3D) { o.frustumCulled = false; this.front.push(o); this.group.add(o); }

  private baked(day: THREE.Texture, night: THREE.Texture, inside: boolean, front = false) {
    return new THREE.ShaderMaterial({ side: THREE.DoubleSide, defines: inside ? { INSIDE: 1 } : front ? { FRONT: 1 } : {}, uniforms: { ...useEnv(), ...this.uni, ...(inside ? {} : this.bits), tDay: { value: day }, tNight: { value: night } },
      vertexShader: `varying vec2 vUv; varying vec3 vP, vN; varying vec2 vRoom; ${inside ? "" : LOOSE} void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vN = mat3(modelMatrix) * normal; ${inside ? "" : "loose(w.xyz, vN);"} vP = w.xyz; vRoom = w.xy; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `varying vec2 vUv; varying vec3 vP, vN; varying vec2 vRoom; uniform sampler2D tDay, tNight; uniform vec3 uTint; uniform float uLamp[8], uPorch; ${LIGHT}
      void main(){
        vec3 d = texture2D(tDay, vUv).rgb, n = texture2D(tNight, vUv).rgb; d *= d * ${RANGE.toFixed(1)}; n *= n * ${RANGE.toFixed(1)};
        #ifdef INSIDE
          int r = int(clamp(floor((vRoom.x + 7.2) / 3.6), 0.0, 3.0)) + (vRoom.y > 2.78 ? 4 : 0); float lamp = uLamp[0];
          for (int i = 1; i < 8; i++) if (i == r) lamp = uLamp[i];
          vec3 c = d * uTint * 1.22 + n * (lamp * 1.75 + 0.12 * uNight); float t = hand(vP, 0.85); c += (d + n * 0.5) * vec3(1.15, 0.72, 0.36) * t * (0.42 + 0.5 * uNight);
        #else
          vec3 nn = normalize(vN); vec3 key = uSunCol * (max(dot(nn, uSunDir), 0.0) * 0.55 + 0.1) + mix(uGround, uSky, nn.y * 0.5 + 0.5) * 0.62;
          vec3 c = d * key * mix(1.42, 0.42, uNight) + n * (0.35 * uNight + 1.3 * uPorch); c += d * vec3(1.5, 0.8, 0.34) * hand(vP, 1.7) * (0.55 + 0.6 * uNight);
        #endif
        gl_FragColor = vec4(air(c, vP, cameraPosition), 1.0); ${OUT} }` });
  }
  /** Parts that move are lit by the room they are in. */
  private plain(p: { col: number[]; rough: number }, picture: boolean) {
    return new THREE.ShaderMaterial({ side: THREE.DoubleSide, defines: picture ? { PICTURE: 1 } : {}, uniforms: { ...useEnv(), ...this.uni, uCol: { value: new THREE.Vector3(...p.col) }, uRough: { value: p.rough } },
      vertexShader: `varying vec3 vP, vN; varying vec2 vUv; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `varying vec3 vP, vN; varying vec2 vUv; uniform vec3 uCol, uTint; uniform float uRough, uLamp[8]; ${LIGHT}
      vec3 field(vec2 q){ vec3 c = vec3(0.95 - 0.35 * q.y, 0.62 - 0.1 * abs(q.x - 0.5), 0.28 + 0.45 * q.y); if (length((q - vec2(0.62, 0.56)) * vec2(1.8, 1.0)) < 0.11) c = vec3(1.0, 0.86, 0.3);
        float k = 0.85 + 0.3 * q.y; if (q.y < 0.5 + 0.07 * sin(q.x * 5.0 + 0.5)) c = vec3(0.42, 0.30, 0.42) * k; if (q.y < 0.38 + 0.08 * sin(q.x * 6.0 + 2.0)) c = vec3(0.33, 0.38, 0.16) * k; if (q.y < 0.24 + 0.06 * sin(q.x * 7.0 + 4.0)) c = vec3(0.80, 0.52, 0.06) * k; return c * c; }
      void main(){
        int r = int(clamp(floor((vP.x + 7.2) / 3.6), 0.0, 3.0)) + (vP.y > 2.78 ? 4 : 0); float lamp = uLamp[0]; for (int i = 1; i < 8; i++) if (i == r) lamp = uLamp[i];
        vec3 v = normalize(cameraPosition - vP), n = normalize(vN); if (dot(n, v) < 0.0) n = -n;
        vec3 a = uCol; 
        #ifdef PICTURE
          if (n.y > 0.6) a = field(vec2(vUv.x, 1.0 - vUv.y)); else a = vec3(0.7, 0.62, 0.5);
        #endif
        float sky = 0.42 + 0.34 * n.y + 0.3 * max(n.z, 0.0), back = max(dot(n, normalize(vec3(0.28, 0.62, -0.72))), 0.0);
        vec3 c = a * (uTint * (vec3(0.95, 1.0, 1.08) * sky + vec3(1.2, 0.98, 0.7) * back * 0.75) + vec3(1.0, 0.52, 0.22) * (lamp * 0.75 + 0.05 * uNight) * (0.45 + 0.55 * max(dot(n, normalize(vec3(0.1, 0.9, 0.3))), 0.0)));
        c += a * vec3(1.15, 0.72, 0.36) * hand(vP, 0.85) * 0.7; float g = pow(max(dot(n, normalize(v + normalize(vec3(0.25, 0.7, 0.5)))), 0.0), mix(120.0, 12.0, uRough)) * mix(0.55, 0.02, uRough); c += (uTint + vec3(1.0, 0.6, 0.3) * lamp) * g;
        gl_FragColor = vec4(c, 1.0); ${OUT} }` });
  }
  private windowGlass() {
    return new THREE.ShaderMaterial({ side: THREE.DoubleSide, defines: { FRONT: 1 }, uniforms: { ...useEnv(), ...this.uni, ...this.bits }, vertexShader: `varying vec3 vP, vN, vQ; ${LOOSE} void main(){ vQ = position; vec4 w = modelMatrix * vec4(position, 1.0); vN = mat3(modelMatrix) * normal; loose(w.xyz, vN); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `varying vec3 vP, vN, vQ; uniform float uLamp[8], uPorch; ${LIGHT}
      void main(){ vec3 v = normalize(cameraPosition - vP), n = normalize(vN); if (dot(n, v) < 0.0) n = -n; vec3 r = reflect(-v, n); r.y = abs(r.y) + 0.12; vec3 c = skyColor(normalize(vec3(r.x, r.y, r.z))) * 0.42 + uSky * 0.05;
        float room = floor((vP.x + 7.2) / 3.6) + step(2.78, vP.y) * 4.0; float on = max(clamp(uPorch * 1.6 - fract(room * 0.37), 0.0, 1.0), smoothstep(0.12, 0.6, hand(vP, 1.5)));
        c = mix(c, vec3(1.25, 0.66, 0.24) * (0.75 + 0.25 * sin(vP.x * 3.0)), on * 0.9); gl_FragColor = vec4(air(c, vP, cameraPosition), 1.0); ${OUT} }` });
  }
  private clear() {
    return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...useEnv(), ...this.uni }, vertexShader: `varying vec3 vP, vN; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `varying vec3 vP, vN; uniform vec3 uTint; ${LIGHT} void main(){ vec3 v = normalize(cameraPosition - vP), n = normalize(vN); if (dot(n, v) < 0.0) n = -n; float f = pow(1.0 - max(dot(n, v), 0.0), 2.2); float s = pow(max(dot(n, normalize(v + normalize(vec3(0.4, 0.6, 0.6)))), 0.0), 70.0);
        gl_FragColor = vec4(vec3(0.82, 0.93, 0.95) * (uTint + 0.15) + s, 0.1 + f * 0.55 + s); ${OUT} }` });
  }
  private extras() {
    /* tap water in the washroom */
    const w = new THREE.CylinderGeometry(0.0085, 0.013, 0.2, 10, 8, true); w.translate(0, -0.1, 0);
    this.water = new THREE.Mesh(w, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...useEnv(), ...this.uni }, vertexShader: `varying vec2 vUv; varying vec3 vN; uniform float uTime; void main(){ vUv = uv; vN = normal; vec3 p = position; p.xz *= 1.0 + 0.12 * sin(position.y * 90.0 + uTime * 26.0); gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(p, 1.0); }`,
      fragmentShader: `varying vec2 vUv; varying vec3 vN; uniform float uTime; uniform vec3 uTint; void main(){ float s = 0.5 + 0.5 * sin(vUv.y * 16.0 + uTime * 26.0 + vUv.x * 12.0), e = 1.0 - abs(normalize(vN).z); gl_FragColor = vec4(vec3(0.72, 0.9, 1.0) * (0.86 + 0.14 * s + 0.4 * e) * (uTint * 0.8 + 0.3), 0.42 + 0.12 * s + 0.4 * e); ${OUT} }` }));
    this.water.position.set(bay(0) - 0.02, UP + 1.025, -3.37); this.group.add(this.water);
    /* the light that falls in when the door opens */
    const b = new THREE.BufferGeometry(); b.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, 2.1, 0, 0.5, 2.1, 0, -0.95, 0.03, 2.9, 0.25, 0.03, 2.9, -0.5, 0.02, 0, 0.5, 0.02, 0], 3)); b.setAttribute("uv", new THREE.Float32BufferAttribute([0, 1, 1, 1, 0, 0, 1, 0, 0, 0.9, 1, 0.9], 2)); b.setIndex([0, 2, 1, 1, 2, 3]);
    this.beam = new THREE.Mesh(b, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { ...useEnv(), uOpen: { value: 0 } }, vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }`,
      fragmentShader: `varying vec2 vUv; uniform float uOpen, uTime; uniform vec3 uSunCol; void main(){ float e = smoothstep(0.0, 0.25, vUv.x) * smoothstep(1.0, 0.75, vUv.x); float s = 0.75 + 0.25 * sin(vUv.x * 21.0 + uTime * 0.3) * sin(vUv.x * 9.0 - uTime * 0.2); gl_FragColor = vec4(uSunCol * 0.05 * e * s * uOpen * smoothstep(0.0, 0.5, vUv.y), 1.0); }` }));
    this.beam.position.set(bay(3), 0, -3.68); this.group.add(this.beam);
  }

  /** open: 0 closed, 1 the front has come apart and every room can be seen. */
  update(day: number, open: number, hours: number, porch: number) {
    let i = 0; while (i < TINT.length - 2 && TINT[i + 1][0] <= day) i++; const a = TINT[i], b = TINT[i + 1], t = clamp((day - a[0]) / (b[0] - a[0]), 0, 1);
    this.uni.uTint.value.set(lerp(a[1], b[1], t), lerp(a[2], b[2], t), lerp(a[3], b[3], t)); this.uni.uPorch.value = porch;
    this.bits.uBlow.value = open; const on = open < 0.4 || this.bits.uAway.value < 0.995; for (const o of this.front) o.visible = on;
    if (this.hands.h) this.hands.h.rotation.z = -(hours / 12) * Math.PI * 2; if (this.hands.m) this.hands.m.rotation.z = -hours * Math.PI * 2;
    for (const f of ["upper", "ground"]) if (this.part[f]) this.part[f].visible = open > 0.002 && !!this.filled[f];
  }
  setLamp(room: RoomKey, v: number) { this.lamp[slot(ROOM[room])] = v; }

  /** act: a movement that was started by a click, 0 to 1. turn: a switch, 0 as it was, 1 the other way round (tap, door, curtains). */
  act: Partial<Record<RoomKey, number>> = {}; /** 1: a click. Less: the things only stir, because the pointer passes over them. */ force: Partial<Record<RoomKey, number>> = {}; turn: Partial<Record<RoomKey, number>> = {};
  /** p runs 0 to 1 while the visitor is in the room. Everything here can be scrubbed forward and back. */
  play(room: RoomKey, p: number, time: number) {
    if (!this.ready) return; const P = this.part, R0 = this.rest, D = Math.PI / 180, at = (n: string) => (P[n] ? { o: P[n], r: R0[n] } : null), u = this.act[room] ?? 0, amp = this.force[room] ?? 1, full = amp > 0.9 ? 1 : 0, turn = this.turn[room] ?? 0, other = (x: number) => lerp(x, 1 - x, turn), hop = (late: number, long = 0.45) => { const q = clamp((u - late) / long, 0, 1); return amp * (Math.sin(q * Math.PI) + 0.28 * Math.sin(clamp((u - late - long) / (long * 0.5), 0, 1) * Math.PI)); };
    if (room === "bath") { const on = other(step(p, 0.2, 0.34)); this.water.visible = on > 0.01; this.water.scale.set(1, on * 1.08, 1); }
    if (room === "kitchen") {
      for (let k = 0; k < 13; k++) { const x = at(`mv_food_${k}`); if (!x) continue; const s = 0.16 + ((k * 7) % 13) * 0.031, t = clamp((p - s) / 0.17, 0, 1), f = outBounce(t); x.o.visible = t > 0; x.o.position.set(x.r.p.x + (1 - f) * Math.sin(k * 5.1) * 0.16, x.r.p.y + (1 - f) * 0.62, x.r.p.z + (1 - f) * Math.cos(k * 3.7) * 0.12); x.o.rotation.set(x.r.r.x + (1 - t) * 4 * Math.sin(k), x.r.r.y + (1 - t) * 5, x.r.r.z + (1 - t) * 3 * Math.cos(k)); if (u) { x.o.visible = true; x.o.position.y += hop(((k * 5) % 13) * 0.022) * (0.09 + (k % 3) * 0.03); x.o.rotation.y += full * step(u, 0.1, 0.8) * Math.PI * 2; } }
      const c = at("mv_pancake"); if (c) { const t = clamp((p - 0.5) / 0.26, 0, 1); c.o.position.y = c.r.p.y + Math.sin(t * Math.PI) * 0.42; c.o.rotation.x = c.r.r.x + step(t, 0.05, 0.95) * Math.PI * 3; if (u) { c.o.position.y += Math.sin(clamp(u / 0.8, 0, 1) * Math.PI) * 0.5 * amp; c.o.rotation.x += full * step(u, 0.04, 0.78) * Math.PI * 4; } }
    }
    if (room === "medicine") {
      for (let k = 0; k < 7; k++) { const lid = at(`mv_lid_${k}`); if (lid) lid.o.rotation.x = lid.r.r.x - Math.max(k ? 0 : step(p, 0.2, 0.42) * 112, Math.sin(clamp(u * 1.75 - k * 0.12, 0, 1) * Math.PI) * 96 * amp) * D; }
      for (let k = 0; k < 3; k++) { const x = at(`mv_pill_${k}`); if (!x) continue; const t = step(p, 0.4 + k * 0.05, 0.62 + k * 0.05); x.o.position.set(x.r.p.x + t * (0.56 + k * 0.05), x.r.p.y + Math.sin(t * Math.PI) * 0.24 - t * 0.045, x.r.p.z + t * (0.2 + (k % 2) * 0.05)); x.o.position.y += hop(k * 0.08) * 0.13; x.o.rotation.set(x.r.r.x + t * Math.PI * 4 + full * step(u, 0, 0.7) * Math.PI * 2, x.r.r.y + t * 5, x.r.r.z); }
    }
    if (room === "laundry") {
      this.drum.rotation.z = -(p * 9 + time * 2.4 * step(p, 0.02, 0.12) + full * (1 - Math.pow(1 - u, 3)) * Math.PI * 8);
      for (let k = 0; k < 5; k++) { const x = at(`mv_towel_${k}`); if (!x) continue; const t = clamp((p - 0.16 - k * 0.1) / 0.13, 0, 1), f = outBounce(t); x.o.visible = t > 0; x.o.position.set(x.r.p.x + (1 - t) * (k % 2 ? 0.12 : -0.12), x.r.p.y + (1 - f) * 0.7, x.r.p.z); x.o.rotation.set(x.r.r.x, x.r.r.y + (1 - t) * 1.1 * (k % 2 ? 1 : -1), x.r.r.z + (1 - t) * 0.5); x.o.scale.set(x.r.s.x, x.r.s.y * (1 - 0.35 * Math.sin(clamp((p - 0.29 - k * 0.1) / 0.06, 0, 1) * Math.PI)), x.r.s.z); x.o.position.y += hop(0.1 + k * 0.07) * (0.1 + k * 0.07); }
    }
    if (room === "skills") for (let j = 0; j < 3; j++) for (let k = 0; k < 5; k++) { const x = at(`mv_coin_${j}_${k}`); if (!x) continue; const t = clamp((p - 0.17 - k * 0.1 - j * 0.032) / 0.12, 0, 1), f = outBounce(t); x.o.visible = t > 0; x.o.position.set(x.r.p.x * 1, x.r.p.y + (1 - f) * 0.5, x.r.p.z); x.o.rotation.set(x.r.r.x + (1 - t) * 9, x.r.r.y, x.r.r.z + (1 - t) * 4); if (u) { x.o.position.y += hop(j * 0.1 + k * 0.03) * (0.05 + k * 0.035); x.o.rotation.x += full * step(u, j * 0.1, 0.6 + j * 0.1) * Math.PI * 2; } }
    if (room === "door") { const t = other(step(p, 0.14, 0.56)), a = -t * 100 * D; for (const n of ["mv_door", "mv_doorp", "mv_doorp001", "mv_doorp002", "mv_doorp003", "mv_doorknob"]) { const x = at(n); if (x) x.o.rotation.y = x.r.r.y - a; } (this.beam.material as THREE.ShaderMaterial).uniforms.uOpen.value = t; this.beam.visible = t > 0.01; }
    if (room === "living") {
      for (let k = 0; k < 9; k++) { const x = at(`mv_piece_${k}`); if (!x) continue; const g = ((k * 5) % 9) / 9, t = step(p, 0.12 + g * 0.36, 0.3 + g * 0.36), an = k * 2.4 + 0.5, q = 1 - t; x.o.position.set(x.r.p.x + Math.cos(an) * 0.34 * q, x.r.p.y + Math.sin(t * Math.PI) * 0.16 + q * 0.004, x.r.p.z + Math.sin(an) * 0.24 * q); x.o.rotation.set(Math.sin(t * Math.PI) * 0.5, x.r.r.y + q * (2.2 + (k % 3)), Math.sin(t * Math.PI) * 0.4); if (u) { x.o.position.y += hop(k * 0.045) * 0.13; x.o.rotation.y += full * step(u, k * 0.045, 0.5 + k * 0.045) * Math.PI * 2; } }
      const spin = time * 2 + full * (1 - Math.pow(1 - u, 3)) * Math.PI * 6; if (P.mv_record) P.mv_record.rotation.y = spin; if (P.mv_label) P.mv_label.rotation.y = spin;
    }
    if (room === "bedroom") { const t = other(step(p, 0.2, 0.62)); for (const s of ["L", "R"]) for (const q of ["a", "b"]) { const x = at(`mv_curtain_${s}${q}`); if (!x) continue; const d = q === "a" ? 1 : -1; x.o.scale.x = x.r.s.x * lerp(0.62, 1.04, t); x.o.position.x = x.r.p.x + d * lerp(-0.13, 0.145, t); } }
  }
  dispose() { this.textures.forEach((t) => t.dispose()); }
}
