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
};
export const useEnv = () => env as unknown as Record<string, THREE.IUniform>;

type Key = { at: number; el: number; az: number; sun: string; power: number; sky: string; skyPower: number; ground: string; top: string; mid: string; low: string; glow: string; lit: string; dark: string; fog: number; night: number };
/* Colours read from the logo: gold sun, ember glow, plum shadow, slate blue sky, olive hills. */
const KEYS: Key[] = [
  { at: 0.0, el: 5.4, az: 12, sun: "#ffb865", power: 2.2, sky: "#b9b4dc", skyPower: 0.92, ground: "#4a3a1c", top: "#4f86bd", mid: "#e6bfa0", low: "#ffb648", glow: "#ff9a1e", lit: "#ffb876", dark: "#8d7ba6", fog: 0.0036, night: 0 },
  { at: 0.16, el: 24, az: 16, sun: "#ffdca0", power: 2.5, sky: "#bcd2ea", skyPower: 1.0, ground: "#5d5a2c", top: "#4a8ccc", mid: "#a9cfea", low: "#ffe2a8", glow: "#ffc75e", lit: "#fff3dc", dark: "#a9b8d2", fog: 0.0028, night: 0 },
  { at: 0.45, el: 52, az: 4, sun: "#fff0d2", power: 2.6, sky: "#b4d4f4", skyPower: 1.1, ground: "#66662f", top: "#2f7fcb", mid: "#84bae6", low: "#d3e8f4", glow: "#fff0c0", lit: "#ffffff", dark: "#adc3de", fog: 0.0022, night: 0 },
  { at: 0.7, el: 20, az: -14, sun: "#ffbe6e", power: 2.6, sky: "#bdbfe0", skyPower: 0.92, ground: "#5e4c24", top: "#4a86c4", mid: "#f0c390", low: "#ffbe5e", glow: "#ffa830", lit: "#ffdca6", dark: "#a08cae", fog: 0.003, night: 0 },
  { at: 0.84, el: 3.2, az: -17, sun: "#ff7030", power: 2.0, sky: "#9a7ab4", skyPower: 0.66, ground: "#3c2224", top: "#3a3f86", mid: "#d06a68", low: "#ff8430", glow: "#ff5e18", lit: "#ff8e56", dark: "#5a3a72", fog: 0.004, night: 0.25 },
  { at: 0.93, el: -4, az: -19, sun: "#c05a78", power: 0.5, sky: "#6450a0", skyPower: 0.5, ground: "#1c122c", top: "#18164a", mid: "#523068", low: "#c25450", glow: "#c24a38", lit: "#74447a", dark: "#261848", fog: 0.0042, night: 0.75 },
  { at: 1.0, el: 30, az: 24, sun: "#9fb0f0", power: 0.62, sky: "#4a5aa6", skyPower: 0.5, ground: "#141230", top: "#080c2c", mid: "#17204f", low: "#3f3164", glow: "#4a3a78", lit: "#342e66", dark: "#100c2e", fog: 0.0042, night: 1 },
  { at: 1.18, el: -3, az: 13, sun: "#ff8a5a", power: 0.65, sky: "#7468ac", skyPower: 0.55, ground: "#241a30", top: "#243478", mid: "#a4608a", low: "#ff904a", glow: "#ff7028", lit: "#e08080", dark: "#443266", fog: 0.0042, night: 0.45 },
  { at: 1.4, el: 5.4, az: 12, sun: "#ffb865", power: 2.2, sky: "#b9b4dc", skyPower: 0.92, ground: "#4a3a1c", top: "#4f86bd", mid: "#e6bfa0", low: "#ffb648", glow: "#ff9a1e", lit: "#ffb876", dark: "#8d7ba6", fog: 0.0036, night: 0 },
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
uniform vec3 uSunDir, uSunCol, uSky, uGround, uTop, uMid, uLow, uGlow;
vec3 skyColor(vec3 d) {
  float h = max(d.y, 0.0);
  vec3 c = mix(uLow, uMid, smoothstep(0.0, 0.15, h));
  c = mix(c, uTop, smoothstep(0.07, 0.4, h));
  float s = max(dot(normalize(vec3(d.x, d.y * 1.25, d.z)), normalize(vec3(uSunDir.x, uSunDir.y * 1.25, uSunDir.z))), 0.0);
  c += uGlow * (pow(s, 5.0) * 0.13 + pow(s, 34.0) * 0.32 + pow(s, 420.0) * 0.6) * (1.0 - uNight * 0.75);
  return c;
}
vec3 shade(vec3 albedo, vec3 n, vec3 v, float thin, float ao) {
  float d = dot(n, uSunDir);
  float lit = max(d, 0.0) * 0.82 + max(d * 0.5 + 0.5, 0.0) * 0.18;
  vec3 amb = mix(uGround, uSky, n.y * 0.5 + 0.5);
  float through = thin * (max(-d, 0.0) * 0.55 + 0.25) * (0.35 + 0.65 * pow(max(dot(-v, uSunDir), 0.0), 3.0));
  return albedo * (uSunCol * lit * mix(0.55, 1.0, ao) + amb * ao) + albedo * mix(albedo, vec3(dot(albedo, vec3(0.33))), 0.12) * uSunCol * through * 1.7;
}
vec3 air(vec3 c, vec3 world, vec3 cam) {
  vec3 d = world - cam; float l = length(d); d /= max(l, 0.001);
  float f = 1.0 - exp(-pow(l * uFog, 1.35));
  vec3 s = skyColor(normalize(vec3(d.x, max(d.y, 0.0) * 0.6 + 0.015, d.z)));
  return mix(c, s, clamp(f, 0.0, 1.0));
}`;
export const OUT = /* glsl */ `
/* Own film curve: strong oranges roll toward gold, the way fire does, and never wash out to pink. */
{ vec3 k = 1.0 - exp(-gl_FragColor.rgb * 1.32); gl_FragColor.rgb = mix(k, k * k * (3.0 - 2.0 * k), 0.32); }
#include <colorspace_fragment>`;

/** Rolling ground. The same function places every flower, the house and the camera. */
export function height(x: number, z: number) {
  const r = Math.hypot(x * 0.75, z + 2), flat = THREE.MathUtils.smoothstep(r, 9, 34);
  const roll = Math.sin(x * 0.052 + 1.3) * 1.15 + Math.sin(z * 0.061 + x * 0.021) * 1.0 + Math.sin(x * 0.13 - z * 0.08) * 0.32;
  const down = -THREE.MathUtils.smoothstep(z, 8, 70) * 5.2 - THREE.MathUtils.smoothstep(-z, 14, 90) * 7;
  return (roll * 0.8 + down) * flat - 0.02;
}
export const rand = (seed: number) => { let s = seed >>> 0; return () => ((s = (Math.imul(s ^ (s >>> 15), 1 | s) + 0x6d2b79f5) >>> 0), ((s ^ (s >>> 14)) >>> 0) / 4294967296); };
