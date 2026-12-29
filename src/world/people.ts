import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { LIGHT, OUT, useEnv } from "./env";
import { V } from "./version";

/**
 * The people of the house. The figures are sculpted in ../people-3d. Nothing here is a recorded animation: every frame says where the hands,
 * the feet and the eyes should be, springs carry them there, and arms and legs follow. So a person can hold real things, walk with the scroll and look at the visitor.
 */
export const NAMES = ["maya", "sam", "rose", "walter", "leo"] as const;
export type Name = (typeof NAMES)[number];
type P3 = readonly [number, number, number] | THREE.Vector3;
/** at: a place in the world, or (own) in the room of the person: x to their left, z forward. fingers and palm: where they point. grip: 0 open hand, 1 fist. */
export type Reach = { at: P3; own?: boolean; fingers?: P3; palm?: P3; grip?: number };
export type Pose = {
  at: P3; yaw: number; /** height of the seat, 0: stands */ sit?: number; /** lies on the back, 1: flat */ lie?: number; lean?: number; twist?: number; tilt?: number; bow?: number; /** 0 to 1: how far the knees give */ dip?: number;
  look?: P3 | null; L?: Reach; R?: Reach; /** steps taken since the start, for walking */ steps?: number; feet?: [P3, P3]; smile?: number;
};
const v3 = (a: P3) => (a instanceof THREE.Vector3 ? a.clone() : new THREE.Vector3(a[0], a[1], a[2]));
const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, D = Math.PI / 180, Y = new THREE.Vector3(0, 1, 0);

/** A value on a spring. It runs after its goal, goes a little too far and comes back. */
class Spring { x: number; v = 0; constructor(x = 0, private k = 70, private z = 0.72) { this.x = x; } to(goal: number, dt: number) { if (dt <= 0) { this.x = goal; this.v = 0; return goal; } const w = Math.sqrt(this.k); this.v += (this.k * (goal - this.x) - 2 * this.z * w * this.v) * dt; this.x += this.v * dt; return this.x; } }
class Spring3 { x = new THREE.Vector3(); v = new THREE.Vector3(); private a = new THREE.Vector3(); constructor(private k = 80, private z = 0.74) {} to(goal: THREE.Vector3, dt: number) { if (dt <= 0) { this.x.copy(goal); this.v.set(0, 0, 0); return this.x; } const w = 2 * this.z * Math.sqrt(this.k); this.a.subVectors(goal, this.x).multiplyScalar(this.k).addScaledVector(this.v, -w); this.v.addScaledVector(this.a, dt); this.x.addScaledVector(this.v, dt); return this.x; } }

/** The turn that takes one pair of directions to another: along to along, side to side. */
const M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), T1 = new THREE.Vector3(), T2 = new THREE.Vector3(), T3 = new THREE.Vector3();
function frame(m: THREE.Matrix4, along: THREE.Vector3, side: THREE.Vector3) { T1.copy(along).normalize(); T2.copy(side).addScaledVector(T1, -side.dot(T1)); if (T2.lengthSq() < 1e-8) T2.set(T1.y, -T1.x, 0.01); T2.normalize(); T3.crossVectors(T1, T2); return m.makeBasis(T1, T2, T3); }
const aim = (a0: THREE.Vector3, s0: THREE.Vector3, a1: THREE.Vector3, s1: THREE.Vector3) => new THREE.Quaternion().setFromRotationMatrix(frame(M, a1, s1).multiply(frame(M2, a0, s0).transpose()));

type Kit = { geo: THREE.BufferGeometry; far: THREE.BufferGeometry; joints: [string, number, number, number, number][]; size: number; tone: number[] };
export type Lights = { uTint: THREE.IUniform; uLamp: THREE.IUniform; uPorch: THREE.IUniform };

const VERT = /* glsl */ `
#include <common>
#include <skinning_pars_vertex>
attribute vec4 tone; attribute float kind; varying vec4 vTone; varying vec3 vP, vN, vB; varying float vKind;
void main() {
  #include <skinbase_vertex>
  #include <beginnormal_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  vB = position; vTone = tone; vKind = kind; vec4 w = modelMatrix * vec4(transformed, 1.0); vP = w.xyz; vN = mat3(modelMatrix) * objectNormal; gl_Position = projectionMatrix * viewMatrix * w;
}`;
const FRAG = /* glsl */ `
varying vec4 vTone; varying vec3 vP, vN, vB; varying float vKind; uniform vec3 uTint; uniform float uLamp[8], uPorch, uIn, uSize, uWarm, uAir; ${LIGHT}
void main() {
  vec3 a = vTone.rgb * vTone.rgb, v = normalize(cameraPosition - vP), n = normalize(vN), b = vB / uSize; float ao = vTone.a, k = floor(vKind * 255.0 + 0.5), far = length(cameraPosition - vP);
  bool skin = k < 0.5, hair = k > 1.5 && k < 2.5, gloss = k > 2.5 && k < 3.5, knit = k > 3.5 && k < 4.5;
  if (skin && b.y > 1.27) { /* warm cheeks, nose and ears */
    vec3 c = vec3(abs(b.x), b.yz) - vec3(0.0724, 1.3603, 0.1281), e = vec3(abs(b.x), b.yz) - vec3(0.1549, 1.4060, 0.0011), m = b - vec3(0.0000, 1.3857, 0.1814); float r = exp(-dot(c, c) * 950.0) * 0.85 + exp(-dot(e, e) * 880.0) * 0.45 + exp(-dot(m, m) * 2300.0) * 0.5; a = mix(a, a * vec3(1.22, 0.62, 0.52), min(r, 1.0));
  }
  if (knit) { float s = 1.0 - smoothstep(2.2, 5.5, far), y = b.y * 330.0, x = (abs(b.x) > 0.17 ? b.z * 1.4 + b.x : b.x + b.z * 0.4) * 300.0; float w = sin(x) * 0.5 + 0.5, h = sin(y + abs(sin(x * 0.5)) * 2.6); a *= 1.0 + s * (0.1 * h + 0.09 * w - 0.07); n = normalize(n + s * 0.13 * vec3(cos(x), h, 0.0)); }
  float nv = max(dot(n, v), 0.0), edge = pow(1.0 - nv, 3.0); vec3 c;
  if (uIn > 0.5) {
    int r = int(clamp(floor((vP.x + 7.2) / 3.6), 0.0, 3.0)) + (vP.y > 2.78 ? 4 : 0); float lamp = uLamp[0]; for (int i = 1; i < 8; i++) if (i == r) lamp = uLamp[i];
    vec3 key = normalize(vec3(-0.46, 0.55, 0.7)), win = normalize(vec3(0.3, 0.55, -0.78)), lam = normalize(vec3(0.15, 0.95, 0.25)); float kd = dot(n, key), wrap = skin ? 0.42 : 0.22, k1 = clamp((kd + wrap) / (1.0 + wrap), 0.0, 1.0); k1 *= k1 * 0.35 + 0.65;
    vec3 soft = skin ? mix(vec3(1.0, 0.42, 0.26), vec3(1.0), smoothstep(0.0, 0.42, k1)) : vec3(1.0);
    c = a * uTint * (vec3(0.8, 0.86, 0.98) * (0.3 + 0.2 * n.y) * ao + vec3(1.12, 1.0, 0.86) * k1 * soft * mix(0.42, 1.0, ao) * 0.98 + vec3(1.2, 0.95, 0.68) * max(dot(n, win), 0.0) * 0.42 * ao);
    c += a * vec3(1.0, 0.54, 0.24) * (lamp * 1.02 + 0.05 * uNight) * (0.3 + 0.7 * clamp(dot(n, lam) * 0.6 + 0.4, 0.0, 1.0) + 0.32 * k1) * mix(0.4, 1.0, ao);
    c += (uTint * vec3(1.05, 0.92, 0.75) * 0.24 + vec3(1.0, 0.55, 0.25) * lamp * 0.1) * edge * (hair ? 1.4 : skin ? 0.9 : 0.6) * ao * (0.3 + a); c += a * vec3(1.15, 0.72, 0.36) * hand(vP, 0.7) * 0.75;
    vec3 h1 = normalize(v + key); float p = gloss ? 90.0 : hair ? 26.0 : skin ? 22.0 : 9.0, q = gloss ? 0.9 : hair ? 0.16 : skin ? 0.075 : 0.02; c += (uTint + vec3(1.0, 0.6, 0.3) * lamp * 0.6) * pow(max(dot(n, h1), 0.0), p) * q * ao;
  } else {
    c = shade(a, n, v, hair ? 0.35 : skin ? 0.22 : 0.08, ao); float s = max(dot(n, uSunDir), 0.0); c += uSunCol * edge * (0.1 + a) * (0.25 + pow(max(dot(-v, uSunDir), 0.0), 2.0) * 1.4) * ao * 0.5; vec3 front = normalize(vec3(v.x - 0.35, 0.62, v.z)); c += a * (uSky * 0.55 + uLow * 0.16) * max(dot(n, front), 0.0) * ao * uWarm;
    c += a * vec3(1.0, 0.56, 0.26) * uPorch * 0.55 * smoothstep(9.0, 1.5, length(vP - vec3(5.4, 2.0, 0.6))) * (0.4 + 0.6 * max(dot(n, normalize(vec3(5.4, 2.4, 0.6) - vP)), 0.0)); c += uSunCol * pow(max(dot(n, normalize(v + uSunDir)), 0.0), gloss ? 90.0 : 24.0) * (gloss ? 0.5 : 0.03) * s; if (gloss) c += pow(max(dot(n, normalize(v + front)), 0.0), 70.0) * 0.4 * uSky; c += a * vec3(1.5, 0.8, 0.34) * hand(vP, 1.6) * 0.6; c = mix(c, air(c, vP, cameraPosition), uAir);
  }
  gl_FragColor = vec4(c, 1.0); ${OUT}
}`;

const kits = new Map<Name, Kit>(), goods = new Map<string, THREE.BufferGeometry>(); let coming: Promise<void> | null = null;
export type Thing = "wheelchair" | "wheel" | "cane" | "album" | "cup" | "towel" | "bag" | "spatula" | "plate" | "phone" | "throw" | "bench" | "ukulele" | "can" | "heart" | "key" | "clock" | "teapot" | "wool" | "pills" | "frame";
/** A thing that somebody holds, sits in, or that floats between the clouds. It takes the same light as the people. */
export function thing(name: Thing, lights: Lights, inside: boolean) {
  const m = new THREE.Mesh(goods.get(name)!, new THREE.ShaderMaterial({ side: name === "cup" || name === "plate" || name === "teapot" ? THREE.DoubleSide : THREE.FrontSide, vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...useEnv(), ...lights, uIn: { value: inside ? 1 : 0 }, uSize: { value: 1 }, uWarm: { value: 1 }, uAir: { value: 1 } } })); m.name = name; return m;
}
export function loadPeople() {
  return (coming ??= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`/world/people.glb?v=${V}`).then((g) => {
    const far = new Map<string, THREE.BufferGeometry>(); for (const o of g.scene.children) if (o.name.endsWith("_far")) far.set(o.name.slice(0, -4), (o as THREE.Mesh).geometry);
    for (const o of g.scene.children) { if (o.name.endsWith("_far")) continue; const m = o as THREE.Mesh, q = m.geometry, x = m.userData as { size: number; tone: number[]; joints: Kit["joints"] }, uv = q.getAttribute("uv"), kind = new Uint8Array(uv.count); for (let i = 0; i < uv.count; i++) kind[i] = uv.getX(i); q.setAttribute("kind", new THREE.BufferAttribute(kind, 1, true)); q.setAttribute("tone", q.getAttribute("color")); q.deleteAttribute("color"); q.deleteAttribute("uv"); if (!x.joints) { goods.set(m.name, q); continue; } const light = far.get(m.name)!; for (const n of ["color", "uv"]) light.deleteAttribute(n); for (const n in q.attributes) light.setAttribute(n, q.attributes[n]); kits.set(m.name as Name, { geo: q, far: light, joints: x.joints, size: x.size, tone: x.tone }); }
  }));
}
export const peopleReady = () => kits.size > 0;

const SHADOW = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), A0 = new THREE.Vector3(Math.SQRT1_2, -Math.SQRT1_2, 0);
export class Person {
  group = new THREE.Group(); mesh: THREE.SkinnedMesh; shadow: THREE.Mesh; mat: THREE.ShaderMaterial; readonly size: number; bone: Record<string, THREE.Bone> = {};
  private at0: Record<string, THREE.Vector3> = {}; private Q: Record<string, THREE.Quaternion> = {}; private W: Record<string, THREE.Vector3> = {};
  private place = new Spring3(60, 0.9); private yaw = new Spring(0, 40, 0.8); private hip = new Spring3(90, 0.7); private lean = new Spring(0, 60, 0.62); private twist = new Spring(0, 55, 0.62); private tilt = new Spring(0, 55, 0.6); private lie = new Spring(0, 40, 1); private bow = new Spring(0, 60, 0.6);
  private hands = { L: new Spring3(95, 0.62), R: new Spring3(95, 0.62) }; private fing = { L: new Spring3(80, 0.7), R: new Spring3(80, 0.7) }; private palm = { L: new Spring3(80, 0.7), R: new Spring3(80, 0.7) }; private grip = { L: new Spring(0, 120, 0.8), R: new Spring(0, 120, 0.8) }; private feet = { L: new Spring3(260, 0.9), R: new Spring3(260, 0.9) };
  private gaze = new Spring3(42, 0.78); private fresh = true; private blink = Math.random() * 3; private seed = Math.random() * 40; /** a wave or a laugh after a click, runs 1 to 0 */ cheer = 0; private hop = new Spring(0, 190, 0.32); /** 0 to 1: the visitor's pointer is near */ near = 0; pointer: THREE.Vector3 | null = null;
  /** a narrow screen: scenes stand closer together */ tall = false;
  constructor(readonly name: Name, lights: Lights, inside: boolean) {
    const k = kits.get(name)!; this.size = k.size; const list: THREE.Bone[] = [];
    k.joints.forEach(([n, p, x, y, z]) => { const b = new THREE.Bone(); b.name = n; this.bone[n] = b; this.at0[n] = new THREE.Vector3(x, y, z); this.Q[n] = new THREE.Quaternion(); this.W[n] = new THREE.Vector3(); if (p >= 0) { const o = list[p]; b.position.copy(this.at0[n]).sub(this.at0[o.name]); o.add(b); } list.push(b); });
    this.mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...useEnv(), ...lights, uIn: { value: inside ? 1 : 0 }, uSize: { value: k.size }, uWarm: { value: 1 }, uAir: { value: 1 } } });
    this.mesh = new THREE.SkinnedMesh(k.geo, this.mat); this.mesh.add(list[0]); this.mesh.bind(new THREE.Skeleton(list, list.map((b) => new THREE.Matrix4().makeTranslation(this.at0[b.name].clone().negate()))), new THREE.Matrix4()); this.mesh.frustumCulled = false;
    this.shadow = new THREE.Mesh(SHADOW, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { uA: { value: inside ? 0.5 : 0.42 } }, vertexShader: `varying vec2 vUv; void main(){ vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`, fragmentShader: `varying vec2 vUv; uniform float uA; void main(){ float r = length(vUv); float s = smoothstep(1.0, 0.0, r); gl_FragColor = vec4(0.07, 0.02, 0.06, s * s * uA); }` })); this.shadow.renderOrder = 2;
    this.group.add(this.mesh, this.shadow); this.group.visible = false;
  }
  /** Far away a much lighter figure is enough. */
  detail(near: boolean) { const k = kits.get(this.name)!, g = near ? k.geo : k.far; if (this.mesh.geometry !== g) this.mesh.geometry = g; }
  /** Where a hand or the head is now, in the world. */
  where(n: string, out = new THREE.Vector3(), off?: THREE.Vector3) { const b = this.bone[n]; out.copy(off ?? T1.set(0, 0, 0)); return b.localToWorld(out); }
  attach(n: string, o: THREE.Object3D) { this.bone[n].add(o); }
  wave() { this.cheer = 1; this.hop.v += 1.5; }
  private limb(root: string, mid: string, end: string, goal: THREE.Vector3, pole: THREE.Vector3, pole0: THREE.Vector3, longer = 0) {
    const a = this.W[root], l1 = this.at0[mid].distanceTo(this.at0[root]), l2 = this.at0[end].distanceTo(this.at0[mid]) + longer, d = new THREE.Vector3().subVectors(goal, a), full = (l1 + l2) * 0.998; let L = d.length(); if (L > full) L = full; L = Math.max(L, Math.abs(l1 - l2) * 1.05 + 0.02); d.normalize();
    const up = pole.clone().addScaledVector(d, -pole.dot(d)); if (up.lengthSq() < 1e-6) up.set(0, 0, 1); up.normalize(); const c = clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1), s = Math.sqrt(1 - c * c), e = a.clone().addScaledVector(d, l1 * c).addScaledVector(up, l1 * s), g = a.clone().addScaledVector(d, L);
    const d1 = e.clone().sub(a).normalize(), d2 = g.clone().sub(e).normalize(), b1 = this.at0[mid].clone().sub(this.at0[root]).normalize(), b2 = this.at0[end].clone().sub(this.at0[mid]).normalize(), back = up.clone().negate(), back0 = pole0.clone().negate();
    /* the inside of the joint keeps looking away from the elbow or knee */
    const i1 = back.clone().addScaledVector(d1, -back.dot(d1)), i2 = back.clone().addScaledVector(d2, -back.dot(d2)); this.Q[root].copy(aim(b1, back0, d1, i1)); this.Q[mid].copy(aim(b2, back0, d2, i2.lengthSq() < 1e-5 ? i1 : i2)); this.W[mid].copy(e); this.W[end].copy(e).addScaledVector(d2, l2 - longer); return d2;
  }
  private follow(n: string, parent: string) { this.W[n].copy(this.at0[n]).sub(this.at0[parent]).applyQuaternion(this.Q[parent]).add(this.W[parent]); }

  /** t: seconds. dt 0: jump into the pose at once. */
  pose(p: Pose, t: number, dt: number) {
    if (this.fresh) { dt = 0; this.fresh = false; } if (dt > 0) dt = Math.min(dt, 1 / 30); const S = this.size, G = this.group, tt = t + this.seed, q = new THREE.Quaternion(); if (this.cheer > 0) this.cheer = Math.max(0, this.cheer - dt / 2.4); const ch = this.cheer > 0 ? Math.sin(Math.min(1, (1 - this.cheer) * 3.2) * Math.PI * 0.5) * THREE.MathUtils.smoothstep(this.cheer, 0, 0.22) : 0;
    G.position.copy(this.place.to(v3(p.at), dt)); let dy = p.yaw * D - this.yaw.x; if (Math.abs(dy) > Math.PI) this.yaw.x += Math.sign(dy) * Math.PI * 2; G.rotation.y = this.yaw.to(p.yaw * D, dt); G.updateMatrixWorld(true); const inv = G.matrixWorld.clone().invert(), local = (a: P3) => v3(a).applyMatrix4(inv), turn = (a: P3) => v3(a).transformDirection(inv), hop = this.hop.to(0, dt || 0.0001);
    const sit = p.sit ?? 0, steps = p.steps ?? 0, walking = p.steps !== undefined, ph = steps * Math.PI, lie = this.lie.to(p.lie ?? 0, dt), breath = Math.sin(tt * 1.45), sway = Math.sin(tt * 0.62), stand = this.at0.hips.y;
    /* hips: the seat, the walk, the breath, and the hop after a click */
    const hip = this.hip.to(new THREE.Vector3(sit ? 0 : walking ? Math.sin(ph) * 0.018 * S : sway * 0.012 * S, sit ? sit + 0.088 * S : stand - (p.dip ?? 0) * 0.16 * S - (walking ? 0.012 + 0.014 * Math.cos(ph * 2) : 0.004) * S, 0), dt).clone(); hip.y += Math.max(-0.05, hop * 0.055) * (sit || lie > 0.5 ? 0.35 : 1);
    const lean = this.lean.to((p.lean ?? 0) + breath * 0.5 - ch * 4, dt), twist = this.twist.to((p.twist ?? 0) + (walking ? Math.sin(ph) * 5 : sway * 1.2), dt), tilt = this.tilt.to((p.tilt ?? 0) + sway * 0.9 + ch * 3, dt), Q = this.Q, W = this.W; W.root.set(0, 0, 0); Q.root.identity(); if (lie > 0.001) { Q.root.setFromAxisAngle(T1.set(1, 0, 0), -lie * Math.PI * 0.5); hip.applyQuaternion(Q.root); hip.multiplyScalar(1 - lie); hip.y += lie * 0.11 * S; }
    W.hips.copy(hip); const E = (x: number, y: number, z: number) => q.setFromEuler(new THREE.Euler(x * D, y * D, z * D, "YXZ")); Q.hips.copy(Q.root).multiply(E(lean * 0.28 - (sit ? 5 : 0), twist * 0.18 + (walking ? Math.sin(ph) * -5 : 0), tilt * 0.2 + (sit ? 0 : sway * -1.1)));
    this.follow("spine", "hips"); Q.spine.copy(Q.hips).multiply(E(lean * 0.34 + (sit ? 3 : 0), twist * 0.36, tilt * 0.4)); this.follow("chest", "spine"); W.chest.y += (breath * 0.5 + 0.5) * 0.004 * S; Q.chest.copy(Q.spine).multiply(E(lean * 0.38 + breath * 0.45, twist * 0.46, tilt * 0.4)); this.follow("neck", "chest");
    /* the head turns to what it looks at, the eyes a little faster */
    this.near += ((this.pointer ? 1 : 0) - this.near) * (dt ? 1 - Math.exp(-dt * 5) : 0); let look = p.look ? local(p.look) : new THREE.Vector3(sway * 0.3, W.neck.y + 0.12 + breath * 0.02, 2.2).applyQuaternion(Q.root); if (this.pointer && this.near > 0.02) look = look.lerp(local(this.pointer), this.near * 0.85); const gz = this.gaze.to(look, dt), hc = W.neck.clone().add(T3.set(0, 0.15 * S, 0).applyQuaternion(Q.chest)), dir = gz.clone().sub(hc).normalize().applyQuaternion(Q.chest.clone().invert()), hy = clamp(Math.atan2(dir.x, dir.z) / D, -72, 72), hx = clamp((-Math.asin(clamp(dir.y, -1, 1))) / D, -32, 38) + this.bow.to(p.bow ?? 0, dt);
    Q.neck.copy(Q.chest).multiply(E(hx * 0.35 - lean * 0.1, hy * 0.36, 0)); this.follow("head", "neck"); Q.head.copy(Q.neck).multiply(E(hx * 0.6, hy * 0.6, tilt * 0.3 + Math.sin(tt * 0.47 + 1) * 1.6 + ch * 7)); for (const n of ["eyes", "brow"]) { this.follow(n, "head"); Q[n].copy(Q.head); }
    /* legs */
    const seatZ = 0.335 * S;
    for (const s of ["L", "R"] as const) {
      const m = s === "L" ? 1 : -1; this.follow("leg" + s, "hips"); let f: THREE.Vector3, toe = 0;
      if (p.feet) f = v3(p.feet[m > 0 ? 0 : 1]); else if (walking) { const c = (((steps + (m > 0 ? 0 : 1)) / 2) % 1 + 1) % 1, st = 0.3 * S; if (c < 0.56) f = new THREE.Vector3(0.07 * m * S, 0, lerp(st, -st, c / 0.56)); else { const u = (c - 0.56) / 0.44; f = new THREE.Vector3(0.07 * m * S, Math.sin(u * Math.PI) * 0.085 * S, lerp(-st, st, u * u * (3 - 2 * u))); toe = Math.sin(u * Math.PI * 1.15) * 26 * (1 - u) - u * 12; } }
      else if (sit) f = new THREE.Vector3(0.085 * m * S, 0, seatZ + (m > 0 ? 0.02 : -0.03)); else f = new THREE.Vector3(0.09 * m * S, 0, m * -0.012);
      f.y += this.at0["foot" + s].y; if (lie > 0.001) f.lerp(new THREE.Vector3(0.09 * m * S, 0.12 * S, hip.z + 0.68 * S), lie); f = this.feet[s].to(f, dt).clone(); if (!sit && hop > 0.02) f.y += hop * 0.05;
      this.limb("leg" + s, "shin" + s, "foot" + s, f, new THREE.Vector3(0.12 * m, sit || lie > 0.5 ? 0.6 : 0, 1), new THREE.Vector3(0, 0, 1)); Q["foot" + s].setFromEuler(new THREE.Euler(toe * D - lie * Math.PI * 0.42, (sit ? 7 : 9) * m * D, 0));
    }
    /* arms and hands */
    for (const s of ["L", "R"] as const) {
      const m = s === "L" ? 1 : -1, r = p[s], sh = this.W["arm" + s]; this.follow("arm" + s, "chest"); sh.y += breath * 0.0025; const swing = walking ? Math.sin(ph + (m > 0 ? Math.PI : 0)) : 0;
      let goal: THREE.Vector3, fin = new THREE.Vector3(), pal = new THREE.Vector3(), g = r?.grip ?? 0.25;
      if (r) { goal = r.own ? v3(r.at).multiplyScalar(S) : local(r.at); if (r.fingers) fin = r.own ? v3(r.fingers) : turn(r.fingers); if (r.palm) pal = r.own ? v3(r.palm) : turn(r.palm); }
      else if (sit) { goal = new THREE.Vector3(m * 0.085 * S, sit + 0.19 * S, seatZ * 0.72); fin.set(m * -0.15, -0.18, 1); pal.set(0, -1, 0); }
      else if (lie > 0.5) { goal = new THREE.Vector3(m * 0.1, 0.17 * S, -0.16).add(hip); fin.set(-m * 0.6, 0, 0.8); pal.set(0, -1, 0); }
      else { goal = sh.clone().add(T1.set(m * (0.062 + sway * 0.006) * S, -0.515 * S, (0.035 + swing * 0.16) * S)); fin.set(m * 0.08, -1, 0.14 + swing * 0.2); pal.set(-m, 0, 0.1); }
      if (ch > 0.01 && s === "R") { const w = new THREE.Vector3(m * (0.27 + Math.sin(tt * 12) * 0.055) * S, 0.2 * S + Math.abs(Math.sin(tt * 12)) * 0.012, 0.17 * S).add(sh); goal.lerp(w, ch); if (!fin.lengthSq()) fin.set(0, 1, 0); fin.lerp(T1.set(m * (0.05 + Math.sin(tt * 12) * 0.42), 1, 0.08), ch).normalize(); if (!pal.lengthSq()) pal.set(0, 0, 1); pal.lerp(T1.set(0, 0, 1), ch); g *= 1 - ch; }
      const to = this.hands[s].to(goal, dt), pole = new THREE.Vector3(m * 0.55, -0.55, -0.62).applyQuaternion(Q.chest); if (ch > 0.01 && s === "R") pole.lerp(new THREE.Vector3(m * 0.8, -1, 0), ch);
      const reach = 0.078 * S, set = fin.lengthSq() > 0.01; let wrist = to.clone(); if (set) { const f = this.fing[s].to(fin.normalize(), dt).clone().normalize(); wrist = to.clone().addScaledVector(f, -reach); const d2 = this.limb("arm" + s, "fore" + s, "hand" + s, wrist, pole, new THREE.Vector3(0, 0, -1)); /* a wrist does not bend more than about 70 degrees */ const an = f.angleTo(d2); if (an > 1.2) f.lerp(d2, 1 - 1.2 / an).normalize(); if (!pal.lengthSq()) pal.set(-m, -0.2, 0); const pl = this.palm[s].to(pal.normalize(), dt); Q["hand" + s].copy(aim(new THREE.Vector3(A0.x * m, A0.y, 0), new THREE.Vector3(-A0.x * m, A0.y, 0), f, pl)); }
      else { this.limb("arm" + s, "fore" + s, "hand" + s, wrist, pole, new THREE.Vector3(0, 0, -1), reach); Q["hand" + s].copy(Q["fore" + s]); this.fing[s].x.set(A0.x * m, A0.y, 0).applyQuaternion(Q["hand" + s]); this.palm[s].x.set(-A0.x * m, A0.y, 0).applyQuaternion(Q["hand" + s]); }
      const gr = this.grip[s].to(g, dt); Q["fing" + s].copy(Q["hand" + s]).multiply(new THREE.Quaternion().setFromAxisAngle(T1.set(0, 0, 1), -m * gr * 1.45 + m * 0.12));
    }
    /* put it on the bones */
    const B = this.bone; B.root.quaternion.copy(Q.root); B.hips.position.copy(W.hips).applyQuaternion(q.copy(Q.root).invert()); for (const n in B) { const o = B[n].parent as THREE.Bone; if (n !== "root") B[n].quaternion.copy(q.copy(Q[o.name] ?? Q.root).invert().multiply(Q[n])); }
    this.blink -= dt; if (this.blink < -0.16) this.blink = 1.6 + ((Math.sin(tt * 7.3) + 1) * 2.1); const shut = Math.max(this.blink < 0 ? Math.sin((-this.blink / 0.16) * Math.PI) : 0, p.lie && p.smile === 0 ? 1 : 0, ch * 0.45 * (p.smile === 0 ? 0 : 1)); B.eyes.scale.set(1 + shut * 0.08, 1 - shut * 0.9, 1); B.eyes.position.x = this.at0.eyes.x + clamp(hy, -40, 40) * 0.00006; B.brow.position.y = this.at0.brow.y - this.at0.head.y + (ch * 0.009 + this.near * 0.004 + Math.max(0, Math.sin(tt * 0.31)) ** 20 * 0.006) * S;
    this.shadow.position.set(hip.x * 0.5, 0.012, lie > 0.5 ? 9e3 : sit ? seatZ * 0.62 : 0.02); this.shadow.scale.set((sit ? 0.62 : 0.66) * S, 1, (sit ? 0.86 : 0.6) * S); G.updateMatrixWorld(true);
  }
  reset() { this.fresh = true; }
  dispose() { this.mat.dispose(); (this.shadow.material as THREE.Material).dispose(); this.mesh.skeleton.dispose(); }
}
