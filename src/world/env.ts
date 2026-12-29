import * as THREE from "three";

/** Light and air for the whole world. `day` runs 0 (sunrise) to 1 (night), and 1 to 1.4 is the next sunrise. */
export const env = {
  uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0.2, 0.2, -1).normalize() },
  uSunCol: { value: new THREE.Color() },
  uSky: { value: new THREE.Color() },
  uGround: { value: new THREE.Color() },
  uTop: { value: new THREE.Color() },
  uMid: { value: new THREE.Color() },
  uLow: { value: new THREE.Color() },
  uGlow: { value: new THREE.Color() },
  uCloudLit: { value: new THREE.Color() },
  uCloudDark: { value: new THREE.Color() },
  uFog: { value: 0.0045 },
  uNight: { value: 0 },
  /** The place under the pointer, in metres, and how strongly it is touched. A warm light goes with the hand. */
  uTouch: { value: new THREE.Vector4(0, -99, 0, 0) },
};
export const useEnv = () => env as unknown as Record<string, THREE.IUniform>;

type Key = { at: number; el: number; az: number; sun: string; power: number; sky: string; skyPower: number; ground: string; top: string; mid: string; low: string; glow: string; lit: string; dark: string; fog: number; night: number };
/* Colours read from the logo: gold sun, ember glow, plum shadow, olive hills. The sky stays deep enough to carry light letters. */
const KEYS: Key[] = [
  { at: 0.0, el: 4.6, az: 9, sun: "#ffa24a", power: 3.3, sky: "#8a78c4", skyPower: 0.62, ground: "#3a2320", top: "#2a1c55", mid: "#b14f74", low: "#ff9440", glow: "#ff8420", lit: "#ffa868", dark: "#5b3a72", fog: 0.0052, night: 0 },
  { at: 0.08, el: 8, az: 10, sun: "#ffb45e", power: 3.2, sky: "#9c90d0", skyPower: 0.7, ground: "#46302a", top: "#33286c", mid: "#c86e7c", low: "#ffae58", glow: "#ff9a34", lit: "#ffc48a", dark: "#6d4b86", fog: 0.0044, night: 0 },
  { at: 0.16, el: 16, az: 14, sun: "#ffcf8c", power: 2.9, sky: "#a9b0de", skyPower: 0.85, ground: "#57482c", top: "#3a549c", mid: "#d79a92", low: "#ffcb84", glow: "#ffb450", lit: "#ffe2bc", dark: "#8e84ae", fog: 0.0036, night: 0 },
  { at: 0.45, el: 46, az: 4, sun: "#ffeecb", power: 2.6, sky: "#aecbf0", skyPower: 1.0, ground: "#66602f", top: "#2c6fbe", mid: "#86b2de", low: "#dfe2e4", glow: "#ffe9b4", lit: "#ffffff", dark: "#a6b8d6", fog: 0.0026, night: 0 },
  { at: 0.7, el: 14, az: -14, sun: "#ffb35c", power: 3.0, sky: "#a99fd4", skyPower: 0.78, ground: "#54391f", top: "#3b4c98", mid: "#dc8f74", low: "#ffb250", glow: "#ff9c2c", lit: "#ffcf92", dark: "#7c5c94", fog: 0.0038, night: 0 },
  { at: 0.84, el: 3.2, az: -16, sun: "#ff6a2a", power: 2.6, sky: "#7e62ac", skyPower: 0.55, ground: "#34191f", top: "#2a2260", mid: "#b04a66", low: "#ff7a2c", glow: "#ff5a18", lit: "#ff8650", dark: "#4a2c66", fog: 0.0048, night: 0.25 },
  { at: 0.93, el: -4, az: -19, sun: "#c05a78", power: 0.5, sky: "#5c469c", skyPower: 0.44, ground: "#180e28", top: "#130f3c", mid: "#46265e", low: "#b04a48", glow: "#b84034", lit: "#74447a", dark: "#221440", fog: 0.0044, night: 0.75 },
  { at: 1.0, el: 30, az: 24, sun: "#a4acf0", power: 0.62, sky: "#4c50a4", skyPower: 0.44, ground: "#141030", top: "#080722", mid: "#1b1646", low: "#4b2a5c", glow: "#5a3a78", lit: "#38296a", dark: "#0f0a2a", fog: 0.0044, night: 1 },
  { at: 1.18, el: -3, az: 9, sun: "#ff8a5a", power: 0.65, sky: "#6a5aa8", skyPower: 0.5, ground: "#211630", top: "#191748", mid: "#7c3f74", low: "#f0793e", glow: "#ff6424", lit: "#d06e78", dark: "#3a265c", fog: 0.0046, night: 0.45 },
  { at: 1.4, el: 5.2, az: 7, sun: "#ffa850", power: 3.4, sky: "#9080c8", skyPower: 0.66, ground: "#3e2822", top: "#2e2160", mid: "#bc5a74", low: "#ff9e48", glow: "#ff8c26", lit: "#ffb274", dark: "#60407a", fog: 0.005, night: 0 },
];
const col = (h: string) => new THREE.Color(h);
const K = KEYS.map((k) => ({ ...k, cSun: col(k.sun), cSky: col(k.sky), cGround: col(k.ground), cTop: col(k.top), cMid: col(k.mid), cLow: col(k.low), cGlow: col(k.glow), cLit: col(k.lit), cDark: col(k.dark) }));

export function setDay(day: number) {
  const d = THREE.MathUtils.clamp(day, 0, 1.4);
  let i = 0;
  while (i < K.length - 2 && K[i + 1].at <= d) i++;
  const a = K[i], b = K[i + 1], t = THREE.MathUtils.smoothstep(d, a.at, b.at), mix = (x: number, y: number) => x + (y - x) * t;
  /* The sun sets and the moon rises on the other side, so the direction must not swing across the sky between them. */
  const cut = a.at === 0.93 || a.at === 1.0;
  const s = cut ? (t < 0.5 ? a : b) : null, el = THREE.MathUtils.degToRad(s ? s.el : mix(a.el, b.el)), az = THREE.MathUtils.degToRad(s ? s.az : mix(a.az, b.az));
  const dip = cut ? Math.abs(t * 2 - 1) : 1;
  env.uSunDir.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();
  env.uSunCol.value.lerpColors(a.cSun, b.cSun, t).multiplyScalar(mix(a.power, b.power) * dip);
  env.uSky.value.lerpColors(a.cSky, b.cSky, t).multiplyScalar(mix(a.skyPower, b.skyPower));
  env.uGround.value.lerpColors(a.cGround, b.cGround, t);
  env.uTop.value.lerpColors(a.cTop, b.cTop, t);
  env.uMid.value.lerpColors(a.cMid, b.cMid, t);
  env.uLow.value.lerpColors(a.cLow, b.cLow, t);
  env.uGlow.value.lerpColors(a.cGlow, b.cGlow, t).multiplyScalar(dip);
  env.uCloudLit.value.lerpColors(a.cLit, b.cLit, t);
  env.uCloudDark.value.lerpColors(a.cDark, b.cDark, t);
  env.uFog.value = mix(a.fog, b.fog);
  env.uNight.value = mix(a.night, b.night);
}

/** Shared shader code: one sun, one sky, soft light through thin things, and air that takes the colour of the sky behind it. */
export const LIGHT = /* glsl */ `
uniform float uTime, uFog, uNight;
uniform vec4 uTouch;
uniform vec3 uSunDir, uSunCol, uSky, uGround, uTop, uMid, uLow, uGlow;
vec3 skyColor(vec3 d) {
  float h = max(d.y, 0.0);
  vec3 c = mix(uLow, uMid, smoothstep(0.0, 0.15, h));
  c = mix(c, uTop, smoothstep(0.07, 0.4, h));
  float s = max(dot(normalize(vec3(d.x, d.y * 1.25, d.z)), normalize(vec3(uSunDir.x, uSunDir.y * 1.25, uSunDir.z))), 0.0);
  c += uGlow * (pow(s, 5.0) * 0.16 + pow(s, 34.0) * 0.42 + pow(s, 420.0) * 1.3) * (1.0 - uNight * 0.75);
  return c;
}
vec3 shade(vec3 albedo, vec3 n, vec3 v, float thin, float ao) {
  float d = dot(n, uSunDir);
  float lit = max(d, 0.0) * 0.82 + max(d * 0.5 + 0.5, 0.0) * 0.18;
  vec3 amb = mix(uGround, uSky, n.y * 0.5 + 0.5);
  float through = thin * (max(-d, 0.0) * 0.55 + 0.25) * (0.35 + 0.65 * pow(max(dot(-v, uSunDir), 0.0), 3.0));
  return albedo * (uSunCol * lit * mix(0.55, 1.0, ao) + amb * ao) + albedo * mix(albedo, vec3(dot(albedo, vec3(0.33))), 0.12) * uSunCol * through * 1.7;
}
/* the warm light of the hand: at the place itself full, and gone a few steps away */
float hand(vec3 world, float wide) { vec3 d = world - uTouch.xyz; return uTouch.w * exp(-dot(d, d) / (wide * wide)); }
vec3 air(vec3 c, vec3 world, vec3 cam) {
  vec3 d = world - cam; float l = length(d); d /= max(l, 0.001);
  float f = 1.0 - exp(-pow(l * uFog, 1.35));
  vec3 s = skyColor(normalize(vec3(d.x, max(d.y, 0.0) * 0.6 + 0.015, d.z)));
  return mix(c, s, clamp(f, 0.0, 1.0));
}`;
/**
 * Every surface gives back plain light. The film colours are added once for the whole picture, in post.ts.
 * The fourth number of the picture is not opacity but how near the thing is (1 / metres, 0 for the sky). The lens in post.ts needs it, and
 * copying the depth buffer instead costs a quarter of the frame on a laptop. So: solid things end with OUT, see-through things end with OUT_CLEAR
 * and take their blending from CLEAR or SHINE, which leave the fourth number as it is.
 */
export const OUT_CLEAR = /* glsl */ `gl_FragColor.rgb = clamp(gl_FragColor.rgb, 0.0, 40.0);`, OUT = `${OUT_CLEAR} gl_FragColor.a = gl_FragCoord.w;`;
const keep = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor } as const;
/** Glass, clouds, letters. */
export const CLEAR = { ...keep, blendDst: THREE.OneMinusSrcAlphaFactor } as const;
/** Light that is added: sparks, dust, beams. */
export const SHINE = { ...keep, blendDst: THREE.OneFactor } as const;
/** Changes no colour, only says how near the thing is. For letters and photographs, whose own fourth number is opacity. */
/** What the letters of a title write as their fourth number. No real thing comes so near (the camera sees from 0.08 m, so 12.5 is the most), so post.ts knows them by it. */
export const LETTER = 100;
export const MARK = { ...keep, depthWrite: true, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.ZeroFactor } as const;

/** Rolling ground. The same function places every flower, the house and the camera. */
export function height(x: number, z: number) {
  const r = Math.hypot(x * 0.75, z + 2), flat = THREE.MathUtils.smoothstep(r, 9, 34);
  const roll = Math.sin(x * 0.052 + 1.3) * 1.15 + Math.sin(z * 0.061 + x * 0.021) * 1.0 + Math.sin(x * 0.13 - z * 0.08) * 0.32;
  const down = -THREE.MathUtils.smoothstep(z, 8, 70) * 5.2 - THREE.MathUtils.smoothstep(-z, 14, 90) * 7;
  return (roll * 0.8 + down) * flat - 0.02;
}
export const rand = (seed: number) => { let s = seed >>> 0; return () => ((s = (Math.imul(s ^ (s >>> 15), 1 | s) + 0x6d2b79f5) >>> 0), ((s ^ (s >>> 14)) >>> 0) / 4294967296); };
