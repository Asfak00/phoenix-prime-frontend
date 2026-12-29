import * as THREE from "three";
import { DECK } from "./clouds";
import { height } from "./env";
import { bay, ROOM, UP, type House, type RoomKey } from "./house";
import { laneX } from "./land";
import { FOLK } from "./story";
import { loadPeople, Person, thing, type Lights, type Name, type Pose, type Thing } from "./people";

/** Who is where, and what they do. Everybody follows the scroll (p), the clock (t) and a click (u). */
const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, step = (x: number, a: number, b: number) => THREE.MathUtils.smoothstep(x, a, b), D = Math.PI / 180;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** one walked metre in steps, for a person of this size */
const STEP = 0.536;
type Beat = { p: number; t: number; u: number; turn: number };
type Play = (c: Beat, dt: number) => void;
type Site = { at: string; people: Person[]; things: THREE.Mesh[]; play: Play; box: THREE.Box3; group: THREE.Group };
/** The outdoor scenes: where on the page they are, and how far the visitor is in them, 0 to 1. */
export type Outside = { kind: string; k: number };
type Floater = { o: THREE.Mesh; at: THREE.Vector3; r: number; spin: THREE.Vector3; v: THREE.Vector3; off: THREE.Vector3; w: THREE.Vector3; turn: THREE.Vector3; face: boolean; seed: number };

export class Cast {
  group = new THREE.Group(); ready = false; /** a narrow screen */ tall = false; private sites: Site[] = []; private sky: Floater[] = []; private lights: Lights; private bird = V(0, 20, 0); private frustum = new THREE.Frustum(); private m = new THREE.Matrix4();
  constructor(private house: House, private small: boolean) { this.lights = house.lights; }
  /** The people of the first view and of the opening. */
  async first() { await loadPeople(); for (const k of ["opening", "hero"]) this.make(k, false, null, V(0, 0, 0), OUTDOORS[k]); this.float(); this.ready = true; }
  /** Everybody else, one scene per quiet moment. */
  async rest(idle: () => Promise<void>) {
    const room = (k: RoomKey, make: (R: Maker) => Play) => this.make(k, true, new THREE.Box3(V(bay(ROOM[k].i) - 1.75, ROOM[k].up * UP, k === "door" ? -6 : -3.7), V(bay(ROOM[k].i) + 1.75, ROOM[k].up * UP + 2.7, 0)), V(bay(ROOM[k].i), ROOM[k].up * UP, 0), make);
    for (const [k, f] of Object.entries(ROOMS) as [RoomKey, (R: Maker) => Play][]) { room(k, f); await idle(); }
    for (const [k, f] of Object.entries(OUTDOORS)) if (k !== "opening" && k !== "hero") { this.make(k, false, null, V(0, 0, 0), f); await idle(); }
  }
  private make(at: string, inside: boolean, box: THREE.Box3 | null, base: THREE.Vector3, f: (R: Maker) => Play) {
    const group = new THREE.Group(), people: Person[] = [], things: THREE.Mesh[] = [], lights = this.lights, bird = this.bird; group.visible = false; this.group.add(group);
    const R: Maker = { W: (x, y, z) => V(base.x + x, base.y + y, base.z + z), bird, person: (n) => { const p = new Person(n, lights, inside); if (!inside) p.mat.uniforms.uWarm.value = at === "about" ? 1.6 : at === "sky" ? 4 : at === "sunrise" || at === "opening" ? 3.2 : 2.6; p.group.visible = true; people.push(p); group.add(p.group); return p; }, thing: (n, parent) => { const o = thing(n, lights, inside); things.push(o); (parent ?? group).add(o); return o; } };
    this.sites.push({ at, people, things, play: f(R), box: box ?? new THREE.Box3(V(-900, -900, -900), V(900, 900, 900)), group });
  }
  /** The big things between the clouds: what a day at home is made of. */
  private float() {
    /* how far ahead of the camera, how far to its right, height over the clouds, size, two turning speeds */
    const L: [Thing, number, number, number, number, number, number][] = [["clock", 17, 5.4, 5.4, 13, 0.1, 0.35], ["teapot", 13.5, 1.9, 1.6, 8, -0.1, -0.45], ["heart", 24, 1.6, 7.6, 14, 0.05, 0.4], ["key", 14, 6.6, 9.2, 9, 0.3, 0.5], ["pills", 17, 6.2, 0.6, 11, 0.2, 0.35], ["cup", 20, 9.6, 4.2, 26, 0.25, -0.5], ["wool", 27, -5.6, 2.2, 13, 0, 0.35], ["frame", 30, 7.4, 10.4, 12, 0.05, -0.3], ["can", 34, 3.8, 3.2, 17, 0.1, 0.5], ["heart", 40, 13, 6.6, 15, 0, 0.5], ["ukulele", 36, 14, 12, 13, 0.15, 0.25]];
    L.slice(0, this.small ? 8 : 11).forEach(([n, d, side, y, s, a, b], i) => { const o = thing(n, this.lights, false), u = (o.material as THREE.ShaderMaterial).uniforms, x = 3.4 - 0.288 * d + 0.957 * side, z = 49.6 - 0.957 * d - 0.288 * side; u.uAir.value = 0.3; u.uWarm.value = 3.4; o.scale.setScalar(s); o.visible = false; this.group.add(o); this.sky.push({ o, at: V(x, DECK + y, z), r: s * 0.17, spin: V(a, b, a * 0.5), v: V(0, 0, 0), off: V(0, 0, 0), w: V(0, 0, 0), turn: V(0, -i * 2.3 + (i % 2 ? 0.35 : -0.3), 0), face: n === "clock" || n === "frame", seed: i * 2.3 }); });
  }
  /** rooms: how far the visitor is in each room. hand: the ray of the pointer, or null. */
  update(dt: number, t: number, cam: THREE.PerspectiveCamera, open: number, beats: (r: RoomKey) => Beat, outs: Outside[], fly: number, bird: THREE.Vector3 | null, hand: THREE.Ray | null) {
    if (!this.ready) return; if (bird) this.bird.copy(bird); this.frustum.setFromProjectionMatrix(this.m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    for (const q of this.sites) {
      const inside = q.at in ROOM, out = outs.find((o) => o.kind === q.at), on = inside ? open > 0.003 && this.house.whole && this.frustum.intersectsBox(q.box) : !!out; if (!on) { if (q.group.visible) { q.group.visible = false; q.people.forEach((p) => p.reset()); } continue; } q.group.visible = true;
      for (const p of q.people) { const h = p.where("head"), far = h.distanceTo(cam.position); p.detail(far < (this.small ? 5 : 8.5)); p.tall = this.tall; p.pointer = null; if (hand && far < 26) { const near = hand.distanceToPoint(h); if (near < 0.32 + far * 0.028) p.pointer = hand.at(Math.max(0.3, far - 1.1), V(0, 0, 0)); } }
      q.play(inside ? beats(q.at as RoomKey) : { p: out!.k, t, u: 0, turn: 0 }, dt);
    }
    /* the floating things: they hang in the air, turn slowly, and give way to the hand */
    const show = fly > 0 && cam.position.y > DECK - 9; for (const f of this.sky) {
      f.o.visible = show; if (!show) continue; const p = f.o.position; if (dt > 0) { if (hand) { const near = hand.distanceToPoint(p), r = f.r + 0.6; if (near < r * 1.5) { const q = hand.closestPointToPoint(p, V(0, 0, 0)), away = p.clone().sub(q); if (away.lengthSq() < 1e-4) away.set(0, 1, 0); away.normalize(); const k = 1 - near / (r * 1.5); f.v.addScaledVector(away, k * 26 * dt); f.w.addScaledVector(V(-away.y, away.x, 0.4), k * 22 * dt); } } f.v.addScaledVector(f.off, -7 * dt).multiplyScalar(Math.exp(-dt * 1.5)); f.off.addScaledVector(f.v, dt); f.w.multiplyScalar(Math.exp(-dt * 0.9)); if (!f.face) f.turn.addScaledVector(f.spin, dt * 0.55); f.turn.addScaledVector(f.w, dt); if (f.face) f.turn.y += (Math.round((f.turn.y + f.seed) / (Math.PI * 2)) * Math.PI * 2 - f.seed - f.turn.y) * (1 - Math.exp(-dt * 0.8)), f.turn.z *= Math.exp(-dt);  }
      const rise = step(fly, 0.04, 0.3); p.copy(f.at).add(f.off); p.y += Math.sin(t * 0.55 + f.seed) * 0.35 - (1 - rise) * 9; f.o.rotation.set(Math.sin(t * 0.4 + f.seed) * 0.16 + (f.face ? 0 : f.turn.x * 0.3), f.turn.y + f.seed + (f.face ? Math.sin(t * 0.35 + f.seed) * 0.45 : 0), Math.sin(t * 0.33 + f.seed * 2) * 0.18 + f.turn.z);
    }
  }
  /** What the pointer meets: a person, or one of the floating things. */
  pick(ray: THREE.Ray): { at: THREE.Vector3; who?: Person; thing?: Floater; far: number } | null {
    let best: ReturnType<Cast["pick"]> = null; const from = ray.origin;
    for (const q of this.sites) if (q.group.visible) for (const p of q.people) { const a = p.where("head"), b = p.where("hips"), mid = V(0, 0, 0), on = V(0, 0, 0), d2 = ray.distanceSqToSegment(b, a.clone().add(V(0, 0.14, 0)), on, mid), far = on.distanceTo(from); if (d2 < 0.032 && (!best || far < best.far)) best = { at: on, who: p, far }; }
    for (const f of this.sky) if (f.o.visible) { const d = ray.distanceToPoint(f.o.position), far = f.o.position.distanceTo(from); if (d < f.r && (!best || far < best.far)) best = { at: f.o.position.clone(), thing: f, far }; }
    return best;
  }
  /** A click on somebody: a wave and a small jump, and the others look over. On a floating thing: it whirls round. */
  greet(h: NonNullable<ReturnType<Cast["pick"]>>) { if (h.who) h.who.wave(); if (h.thing) { h.thing.w.y += 13; h.thing.w.x += 3; h.thing.v.y += 5; } }
  /** Everybody who can be seen waves. */
  hello() { for (const q of this.sites) if (q.group.visible) q.people.forEach((p, i) => setTimeout(() => p.wave(), i * 160)); }
  get meshes() { return [...this.sites.flatMap((q) => [...q.people.map((p) => p.mesh as THREE.Mesh), ...q.things]), ...this.sky.map((f) => f.o)]; }
  dispose() { this.sites.forEach((q) => q.people.forEach((p) => p.dispose())); }
}

type Maker = { W: (x: number, y: number, z: number) => THREE.Vector3; bird: THREE.Vector3; person: (n: Name) => Person; thing: (n: Thing, parent?: THREE.Object3D) => THREE.Mesh };
const hold = (p: Person, bone: string, o: THREE.Object3D, at: [number, number, number], turn: [number, number, number] = [0, 0, 0], size = 1) => { p.attach(bone, o); o.position.set(...at).multiplyScalar(p.size); o.rotation.set(turn[0] * D, turn[1] * D, turn[2] * D); o.scale.setScalar(size); };
/** the place in the hand where a thing is held; m is 1 for the left hand */
const PALM = (m: number): [number, number, number] => [0.052 * m, -0.072, 0.006];
/** Keeps a held thing turned the way the world is, however the hand turns. */
const Q0 = new THREE.Quaternion(), E0 = new THREE.Euler(); const keep = (o: THREE.Object3D, x: number, y: number, z: number) => { o.parent!.getWorldQuaternion(Q0).invert(); o.quaternion.copy(Q0).multiply(new THREE.Quaternion().setFromEuler(E0.set(x, y, z, "YXZ"))); };
/** a chair on wheels that goes with its person */
function chair(R: Maker, p: Person) { const c = R.thing("wheelchair", p.group), w = [1, -1].map((s) => { const o = R.thing("wheel", c); o.position.set(s * 0.272, 0.305, -0.06); o.scale.x = s; return o; }); return (roll: number) => w.forEach((o) => { o.rotation.x = roll; }); }

/* x runs left to right in the room, y up from its floor, z = 0 is the open front and -3.7 the back wall */
const ROOMS: Record<RoomKey, (R: Maker) => Play> = {
  bath: (R) => {
    const w = R.person("walter"), m = R.person("maya"), cloth = R.thing("towel"); hold(m, "handL", cloth, [0, 0, 0], [0, 0, 0], 0.95);
    return ({ p, t, u }, dt) => { const rub = Math.sin(t * 2.3) * 0.045, nod = step(p, 0.15, 0.4);
      w.pose({ at: R.W(-1.0, 0, -2.8), yaw: 24, sit: 0.52, lean: 3 + nod * 4, bow: 5 + Math.sin(t * 0.8) * 3, look: R.W(0.4, 1.2 - 0.25 * nod, -1.2), tilt: Math.sin(t * 1.15) * 2.2 }, t, dt);
      const side = w.where("armR", V(0, 0, 0), V(-0.02, 0.11 + Math.abs(rub) * 0.6, 0.03 + rub)), back = w.where("armR", V(0, 0, 0), V(-0.17, 0.0, 0.06));
      m.pose({ at: R.W(-1.46, 0, -3.0), yaw: 48, lean: 7 + rub * 30, tilt: 3, look: Math.sin(t * 0.4) > 0.5 ? null : w.where("head", V(0, 0, 0), V(0, 0.12, 0.1)), L: { at: side, fingers: [0.9, -0.3, 0.3], palm: [0.2, -1, 0], grip: 0.35 }, R: { at: back, fingers: [0.8, 0.1, 0.5], palm: [0.6, 0, -0.8], grip: 0.3 } }, t, dt); if (u > 0.98) w.cheer = 1; keep(cloth, 0, w.group.rotation.y + 1.57, 0); m.bone.handL.worldToLocal(cloth.position.copy(w.where("armR", V(0, 0, 0), V(0.03, 0.074 + Math.abs(rub) * 0.25, 0.012 + rub * 0.4)))); }; },
  kitchen: (R) => {
    const m = R.person("maya"), r = R.person("rose"), sp = R.thing("spatula"), cup = R.thing("cup"); hold(m, "handR", sp, PALM(-1), [0, 0, 0]); hold(r, "handL", cup, [0.075, -0.06, 0.035], [0, 0, 0]);
    return ({ p, t, u }, dt) => { const a = t * (2.1 + step(p, 0.1, 0.8) * 1.5), toss = Math.sin(clamp(u * 1.4, 0, 1) * Math.PI) * 0.16, bowl = R.W(-0.02, 1.0 + toss, -2.05);
      m.pose({ at: R.W(-0.16, 0, -2.68), yaw: 6, lean: 9 - toss * 20, look: Math.sin(t * 0.42) > 0.5 ? r.where("head") : bowl.clone().add(V(0, -0.1, 0)), R: { at: bowl.clone().add(V(Math.cos(a) * 0.05 - 0.17, 0.15, Math.sin(a) * 0.035 - 0.13)), fingers: [0.55, -0.45, 0.6], palm: [0.5, -0.8, -0.2], grip: 0.95 }, L: { at: R.W(0.2, 0.9 + toss * 0.4, -2.2), fingers: [-0.25, -0.15, 1], palm: [-0.7, -0.7, 0], grip: 0.4 } }, t, dt); keep(sp, -0.62 + Math.sin(a) * 0.1, 0.55, 0.5 + Math.cos(a) * 0.12);
      const s = step(Math.sin(t * 0.5 + 1), 0.55, 0.9), mouth = r.where("head", V(0, 0, 0), V(0, 0.03, 0.235)); /* a sip of tea now and then */
      r.pose({ at: R.W(1.2, 0, -2.12), yaw: -66, sit: 0.5, lean: 5 - s * 4, look: s > 0.4 ? R.W(0, 1, -2) : m.where("head"), L: { at: R.W(0.86, 0.9, -1.95).lerp(mouth.add(V(0, -0.03, 0.05)), s), fingers: [-0.8, 0.25, -0.6], palm: [-0.4, 0, -1], grip: 0.75 }, R: { at: R.W(0.86, 0.84, -2.2), fingers: [-1, 0, 0.2], palm: [0, -1, 0], grip: 0.15 } }, t, dt); keep(cup, 0, r.group.rotation.y - 0.7, 0); cup.rotateOnWorldAxis(V(0, 1, 0), 0); if (s > 0.01) keep(cup, -s * 0.5, r.group.rotation.y, 0); }; },
  medicine: (R) => {
    const r = R.person("rose"), s = R.person("sam"); return ({ p, t, u }, dt) => { const open = step(p, 0.16, 0.34), take = step(p, 0.42, 0.64), hop = Math.sin(clamp(u * 1.4, 0, 1) * Math.PI) * 0.12, box = R.W(-0.18, 0.93, -1.86), pill = R.W(0.24, 0.9, -1.62);
      s.pose({ at: R.W(0.93, 0, -2.1), yaw: -74, sit: 0.5, lean: 8 + open * 7 - take * 5, look: take > 0.8 || Math.sin(t * 0.5) > 0.7 ? r.where("head") : box, L: { at: R.W(0.42, 0.88, -1.72).lerp(box.clone().add(V(0, 0.05 + hop, 0.02)), open).lerp(pill.clone().add(V(0.04, 0.05 + hop, 0)), take), fingers: [-1, -0.25, 0], palm: [0, -1, 0.2], grip: 0.3 }, R: { at: R.W(0.48, 0.84, -2.3), fingers: [-1, 0, 0.1], palm: [0, -1, 0], grip: 0.2 } }, t, dt);
      r.pose({ at: R.W(-0.9, 0, -2.1), yaw: 74, sit: 0.5, lean: 7, bow: take * (1 - step(p, 0.7, 0.9)) * 6 * Math.abs(Math.sin(t * 2)), look: take > 0.75 ? s.where("head") : box, R: { at: R.W(-0.46, 0.84, -1.76), fingers: [1, 0, 0], palm: [0, -1, 0], grip: 0.2 }, L: { at: R.W(-0.46, 0.84, -2.28), fingers: [1, 0, 0], palm: [0, -1, 0], grip: 0.2 } }, t, dt); }; },
  laundry: (R) => {
    const m = R.person("maya"), cloth = R.thing("towel"); hold(m, "handR", cloth, [-0.06, -0.075, 0], [0, 90, 0], 1.1);
    return ({ p, t, u }, dt) => { const n = clamp((p - 0.16) / 0.1, 0, 5), k = Math.floor(n), f = n - k, top = 0.95 + Math.min(5, k) * 0.07 + Math.sin(clamp(u * 1.3, 0, 1) * Math.PI) * 0.28, lift = p > 0.1 && p < 0.72 ? Math.sin(f * Math.PI) * 0.26 : Math.max(0, Math.sin(t * 1.2)) * 0.05;
      m.pose({ at: R.W(-0.44, 0, -2.62), yaw: -112, lean: 9, twist: -4, look: Math.sin(t * 0.45) > 0.45 ? R.W(0.2, 1.5, 1.5) : R.W(-1.0, top, -3.1), R: { at: R.W(-0.92, top + lift + 0.05, -3.1), fingers: [-1, -0.2, -0.3], palm: [0, -1, 0], grip: 0.35 }, L: { at: R.W(-0.9, top + lift * 0.7 + 0.04, -2.95), fingers: [-1, -0.2, -0.2], palm: [0, -1, 0], grip: 0.25 } }, t, dt); cloth.visible = p < 0.72; }; },
  skills: (R) => {
    const l = R.person("leo"), s = R.person("sam"), roll = chair(R, l); return ({ p, t, u }, dt) => { const n = clamp((p - 0.17) / 0.1, 0, 5), j = (n * 3) % 3, busy = p > 0.14 && p < 0.72, x = busy ? lerp(-0.27, 0.23, clamp(Math.floor(j) / 2, 0, 1)) : -0.3, drop = busy ? Math.abs(Math.sin(j * Math.PI)) * 0.1 : 0, joy = step(p, 0.72, 0.8) + (u > 0 ? Math.sin(clamp(u * 1.4, 0, 1) * Math.PI) : 0), into = step(p, 0, 0.14); roll(into * 3);
      l.pose({ at: R.W(-1.12 - (1 - into) * 0.12, 0, -2.86), yaw: 84, sit: 0.52, lean: 8 + (busy ? 8 : 0) - joy * 8, feet: [[0.09, 0.09, 0.44], [-0.09, 0.09, 0.42]], look: joy > 0.5 ? s.where("head") : R.W(x, 0.95, -3.2), L: { at: R.W(-0.62, 0.84, -3.1), fingers: [1, 0, 0], palm: [0, -1, 0], grip: 0.2 }, R: { at: R.W(x - 0.13, 1.14 + drop, -3.06).lerp(R.W(-0.86, 1.86, -2.62), clamp(joy, 0, 1)), fingers: [1 - joy, -0.4 + joy * 1.4, -0.2], palm: [0.2, -1, 0], grip: 0.45 + joy * 0.5 } }, t, dt);
      s.pose({ at: R.W(0.95, 0, -2.74), yaw: -74, lean: 12 - joy * 8, look: joy > 0.5 || Math.sin(t * 0.5) > 0.6 ? l.where("head") : R.W(x, 1, -3.2), R: { at: R.W(0.46, 1.16 + Math.sin(t * 2.2) * 0.02, -3.0), fingers: [-1, -0.35, -0.25], palm: [0, -1, 0], grip: 0.3 }, L: { at: R.W(0.66, 0.86, -2.62), fingers: [-0.6, -0.3, -0.6], palm: [0, -1, 0], grip: 0.3 } }, t, dt); }; },
  door: (R) => {
    const w = R.person("walter"), m = R.person("maya"), stick = R.thing("cane"), bag = R.thing("bag"); hold(w, "handR", stick, PALM(-1)); hold(m, "handR", bag, [-0.05, -0.085, 0]);
    const upright = (o: THREE.Object3D, y: number, swing = 0) => keep(o, swing, y, 0);
    return ({ p, t }, dt) => { const go = step(p, 0.24, 1.0), wz = lerp(-6.2, -2.3, go), mz = lerp(-6.9, -2.7, go), on = go > 0.004 && go < 0.985, dist = 3.9 * go, sw = Math.sin((dist / (STEP * w.size)) * Math.PI);
      const wx = lerp(-0.2, -0.4, step(wz, -3.4, -1.7)), mx = lerp(0.24, 0.38, step(mz, -3.6, -2.1));
      w.pose({ at: R.W(wx, 0, wz), yaw: on ? -6 : 8, lean: 5, steps: on ? dist / (STEP * w.size) : undefined, look: go > 0.95 ? null : m.where("head").add(V(-0.2, 0, 2)), R: { own: true, at: [-0.2, 0.735, 0.15 + (on ? sw * 0.13 : 0)], fingers: [0.1, -0.6, 0.75], palm: [0.2, -0.8, -0.5], grip: 0.9 } }, t, dt); upright(stick, w.group.rotation.y, on ? -sw * 0.14 : 0);
      m.pose({ at: R.W(mx, 0, mz), yaw: on ? 0 : -14, lean: 2, steps: on ? (4.2 * go) / (STEP * m.size) + 0.6 : undefined, look: go > 0.97 ? null : w.where("head"), R: { own: true, at: [-0.235, 0.66, 0.03], fingers: [0, -1, 0.1], palm: [1, 0, 0], grip: 1 }, L: go > 0.9 ? { at: w.where("foreL", V(0, 0, 0)).add(V(0.05, 0.05, 0)), grip: 0.4, palm: [-1, 0, 0] } : undefined }, t, dt); upright(bag, m.group.rotation.y + 0.3, on ? Math.sin(dist * 5) * 0.08 : Math.sin(t * 1.2) * 0.02); }; },
  living: (R) => {
    const r = R.person("rose"), m = R.person("maya"), l = R.person("walter"); return ({ p, t, u }, dt) => { const busy = p > 0.08 && p < 0.7, a = p * 34, joy = step(p, 0.72, 0.82) * (1 - step(p, 0.97, 1)), hop = Math.sin(clamp(u * 1.4, 0, 1) * Math.PI) * 0.1, mid = R.W(-0.22, 0.52, -1.72);
      r.pose({ at: R.W(-0.62, 0, -2.74), yaw: 16, sit: 0.57, lean: busy ? 22 : 13 - joy * 8, look: joy > 0.5 ? m.where("head") : mid, R: { at: R.W(-0.62 + (busy ? Math.sin(a) * 0.05 : 0), 0.6 + hop + joy * 0.12, -2.14), fingers: [0.2, -0.3, 1], palm: [0.2, -1, 0], grip: 0.45 }, L: { at: R.W(-0.38 + joy * 0.02, 0.6 + (busy ? Math.max(0, Math.sin(a * 0.7)) * 0.07 : 0) + hop + joy * 0.12, -2.1), fingers: [0.1, -0.3, 1], palm: [-0.2, -1, 0], grip: 0.4 } }, t, dt);
      l.pose({ at: R.W(0.32, 0, -2.76), yaw: -14, sit: 0.57, lean: 8 - joy * 5, look: Math.sin(t * 0.6) > 0.3 ? r.where("head") : mid, tilt: -3 }, t, dt);
      m.pose({ at: R.W(0.6, 0, -1.42), yaw: -96, sit: 0.13, lean: 14 - joy * 9, feet: [[0.11, 0.0, -0.2], [-0.11, 0.0, -0.22]], look: joy > 0.5 || Math.sin(t * 0.5) > 0.55 ? r.where("head") : mid, R: { at: R.W(0.02 + (busy ? Math.cos(a * 0.8) * 0.07 : 0), 0.56 + hop + (busy ? Math.max(0, Math.sin(a * 0.8)) * 0.09 : 0), -1.72), fingers: [-1, -0.4, -0.1], palm: [0, -1, 0], grip: 0.5 }, L: { at: R.W(0.12, 0.52, -1.42), fingers: [-1, -0.1, 0], palm: [0, -1, 0], grip: 0.2 } }, t, dt); }; },
  bedroom: (R) => {
    const w = R.person("walter"), m = R.person("maya"), rug = R.thing("throw"), book = R.thing("album"); rug.position.copy(R.W(-0.4, 0.645, -2.2)); rug.scale.set(1.5, 1.05, 1.12); rug.rotation.y = 0.02;
    return ({ p, t, u }, dt) => { const show = step(p, 0.3, 0.6), at = R.W(-0.44, 1.0 + Math.sin(clamp(u * 1.3, 0, 1) * Math.PI) * 0.06, -2.56), page = Math.sin(t * 0.7);
      w.pose({ at: R.W(-0.4, 0, -3.02), yaw: 4, sit: 0.66, lean: -13 + show * 8, bow: show * 8, feet: [[0.1, 0.62, 0.74], [-0.1, 0.62, 0.72]], look: show > 0.5 ? (Math.sin(t * 0.4) > 0.6 ? m.where("head") : at) : R.W(0.6, 1.6, 0.5), L: { at: at.clone().add(V(0.19, -0.02, -0.02)), fingers: [-0.4, 0.2, 0.9], palm: [-0.4, 1, 0], grip: 0.45 }, R: { at: at.clone().add(V(-0.19, -0.02, -0.02)), fingers: [0.4, 0.2, 0.9], palm: [0.4, 1, 0], grip: 0.45 } }, t, dt);
      book.position.copy(at); book.rotation.set(0.62, 0.02, 0);
      m.pose({ at: R.W(-1.06, 0, -2.44), yaw: 62, lean: 12 + show * 8, look: show > 0.3 && Math.sin(t * 0.55 + 2) < 0.5 ? at : w.where("head"), L: { at: w.where("armR", V(0, 0, 0)).add(V(-0.03, 0.09, 0.02)), fingers: [1, 0, -0.5], palm: [0, -1, 0], grip: 0.3 }, R: { at: at.clone().add(V(-0.12 + page * 0.04, 0.09, 0.03)), fingers: [0.8, -0.6, -0.1], palm: [0.1, -1, 0], grip: 0.55 } }, t, dt); }; },
};

/** a place on the path to the house */
const lane = (dx: number, z: number) => { const x = laneX(z) + dx; return V(x, height(x, z), z); }, ground = (x: number, z: number) => V(x, height(x, z), z);
/** grows like a flower: up, a little too far, and back */
const spring = (x: number) => (x <= 0 ? 0.001 : 1 - Math.exp(-x * 6) * Math.cos(x * 13));
const OUTDOORS: Record<string, (R: Maker) => Play> = {
  /* the opening: one after the other they spring up in front of the new home, wave, and look up to the phoenix */
  opening: (R) => {
    const who = Object.fromEntries(Object.keys(FOLK).map((n) => [n, R.person(n as Name)])) as Record<Name, Person>, roll = chair(R, who.leo), stick = R.thing("cane"), waved = new Set<string>(); hold(who.walter, "handR", stick, PALM(-1)); roll(0.2);
    return ({ p, t }, dt) => { for (const [n, [x, z, yaw, at]] of Object.entries(FOLK) as [Name, readonly [number, number, number, number]][]) {
      const o = who[n], s = spring((p - at) / 0.62), up = p > 4.35; o.group.visible = p > at; if (p < at) waved.delete(n); o.group.scale.set(1 + (1 - s) * 0.35, 1, 1 + (1 - s) * 0.35).multiplyScalar(Math.max(0.001, s)); if (p > at + 0.42 && !waved.has(n)) { waved.add(n); if (n !== "walter") o.wave(); }
      o.pose({ at: ground(x, z), yaw, look: up ? R.bird : null, bow: up ? -6 : 0, ...(n === "leo" ? { sit: 0.52, feet: [[0.09, 0.09, 0.44], [-0.09, 0.09, 0.42]] as Pose["feet"] } : n === "walter" ? { R: { own: true, at: [-0.2, 0.735, 0.13], fingers: [0.1, -0.6, 0.75], palm: [0.2, -0.8, -0.5], grip: 0.9 } as Pose["R"] } : {}) }, t, dt); } keep(stick, 0, who.walter.group.rotation.y, 0); }; },
  /* on the way home, arm in arm, with the phoenix above them */
  hero: (R) => {
    const r = R.person("rose"), m = R.person("maya"); return ({ p, t }, dt) => { const z = (r.tall ? 51 : 56.4) - p * 3.2, on = false, a = lane(0.18, z), b = lane(0.74, z + 0.05), join = a.clone().lerp(b, 0.5).add(V(0.02, 0.86, -0.1));
      r.pose({ at: a, yaw: 168, look: R.bird, R: { at: join, fingers: [0.4, -0.4, -1], palm: [0, -1, 0], grip: 0.4 }, steps: on ? p : undefined }, t, dt); m.pose({ at: b, yaw: 188, look: Math.sin(t * 0.4) > 0.5 ? r.where("head") : R.bird, L: { at: join.add(V(0.02, 0.05, 0)), fingers: [-0.5, -0.2, -1], palm: [0, -1, 0], grip: 0.4 } }, t, dt); }; },
  /* the whole family at the next sunrise */
  sunrise: (R) => {
    const m = R.person("maya"), r = R.person("rose"), w = R.person("walter"), s = R.person("sam"), l = R.person("leo"), roll = chair(R, l), stick = R.thing("cane"), uke = R.thing("ukulele"); hold(w, "handR", stick, PALM(-1)); roll(0.4); l.group.add(uke);
    return ({ t }, dt) => { const z = 53.2, at = (dx: number, dz: number) => lane(dx + (m.tall ? -0.12 : 1.42), z + dz), strum = Math.sin(t * 7.5) * 0.05; r.pose({ at: at(-0.62, 0.1), yaw: 8, look: null }, t, dt); m.pose({ at: at(-0.05, -0.12), yaw: 0, L: { at: w.where("armR", V(0, 0, 0)).add(V(0, 0.08, 0.05)), palm: [0, -1, 0], fingers: [1, 0, 0.2], grip: 0.3 }, R: { at: r.where("armL", V(0, 0, 0)).add(V(0, 0.09, 0.05)), palm: [0, -1, 0], fingers: [-1, 0, 0.2], grip: 0.3 } }, t, dt);
      w.pose({ at: at(0.58, 0.05), yaw: -8, R: { own: true, at: [-0.2, 0.735, 0.13], fingers: [0.1, -0.6, 0.75], palm: [0.2, -0.8, -0.5], grip: 0.9 } }, t, dt); keep(stick, 0, w.group.rotation.y, 0); s.pose({ at: at(-1.34, -0.1), yaw: 14, L: { at: r.where("armR", V(0, 0, 0)).add(V(0, 0.08, 0.04)), palm: [0, -1, 0], fingers: [1, 0, 0.2], grip: 0.3 } }, t, dt);
      l.pose({ at: at(1.32, 0.3), yaw: -16, sit: 0.52, feet: [[0.09, 0.09, 0.44], [-0.09, 0.09, 0.42]], bow: 6, tilt: Math.sin(t * 1.9) * 4, look: null, L: { own: true, at: [0.24, 0.86, 0.26], fingers: [-0.2, 0.5, 0.6], palm: [-0.6, 0.4, -0.5], grip: 0.8 }, R: { own: true, at: [-0.1, 0.74 + strum, 0.235], fingers: [0.8, -0.5, 0.1], palm: [0, 0, -1], grip: 0.5 } }, t, dt); uke.position.set(-0.06, 0.88, 0.2); uke.rotation.set(-0.1, 0.12, -1.02); }; },
  /* a bench in the field at night: they watch the embers make pictures in the sky */
  sky: (R) => {
    const seat = R.thing("bench"), r = R.person("rose"), w = R.person("walter"), m = R.person("maya"), l = R.person("leo"), roll = chair(R, l); roll(0.3); const Z = 38.4, X = 0.12, at = (x: number, z: number) => lane(X + x, Z + z), up = V(0, 10.4, 16);
    return ({ t }, dt) => { const c = at(0, 0); seat.position.copy(c); seat.rotation.y = Math.PI; const talk = Math.sin(t * 0.37), point = step(Math.sin(t * 0.31 + 1.2), 0.35, 0.8);
      r.pose({ at: at(-0.36, -0.02).setY(c.y), yaw: 176, sit: 0.47, lean: -7, tilt: 5, look: talk > 0.75 ? w.where("head") : up }, t, dt); w.pose({ at: at(0.36, -0.02).setY(c.y), yaw: 184, sit: 0.47, lean: -7, look: talk < -0.7 ? r.where("head") : up, L: { at: r.where("chest", V(0, 0, 0), V(0.02, 0.1, -0.13)), fingers: [-1, 0.1, 0], palm: [0, 0, -1], grip: 0.2 } }, t, dt);
      l.pose({ at: at(1.45, -0.25), yaw: 196, sit: 0.52, feet: [[0.09, 0.09, 0.44], [-0.09, 0.09, 0.42]], lean: -4, look: up, R: point > 0.05 ? { at: l.where("armR", V(0, 0, 0)).add(V(-0.1, 0.12 + 0.24 * point, -0.4 * point)), fingers: [-0.1, 0.7, -0.8], palm: [0, -1, 0], grip: 0.6 } : undefined }, t, dt);
      m.pose({ at: at(-1.12, 0.18), yaw: 166, lean: 3, look: talk > 0.4 ? r.where("head") : up, R: { at: at(-0.68, 0.3).setY(c.y + 0.98), fingers: [0.8, -0.3, 0], palm: [0, -1, 0], grip: 0.35 } }, t, dt); }; },
  /* a talk on the bench beside the house */
  about: (R) => {
    const seat = R.thing("bench"), w = R.person("walter"), r = R.person("rose"), s = R.person("sam"), cup = R.thing("cup"); hold(r, "handR", cup, [-0.075, -0.06, 0.03]); const c = ground(-10.95, 16.7), q = -34 * D, at = (x: number, z: number) => V(x, 0, z).applyAxisAngle(V(0, 1, 0), q).add(c);
    return ({ t }, dt) => { seat.position.copy(c); seat.rotation.y = q; const talk = Math.sin(t * 0.45), up = seat.position.y; r.pose({ at: at(-0.36, 0.02), yaw: -26, sit: 0.47, lean: -4, look: talk > 0 ? w.where("head") : null, R: { own: true, at: [-0.16, 0.76, 0.3], fingers: [0.4, 0, 1], palm: [1, 0, 0], grip: 0.7 } }, t, dt); keep(cup, 0, r.group.rotation.y, 0);
      w.pose({ at: at(0.36, 0.02), yaw: -54, sit: 0.47, lean: -3, look: talk > 0 ? r.where("head") : null, L: talk > 0.1 ? { own: true, at: [0.24 + Math.sin(t * 2.2) * 0.03, 0.92 + Math.sin(t * 3.1) * 0.04, 0.33], fingers: [0.2, 0.5, 1], palm: [0, 1, 0], grip: 0.2 } : undefined }, t, dt);
      s.pose({ at: at(1.32, -0.2).setY(up), yaw: -62, look: talk > 0.3 ? w.where("head") : null, R: { at: at(0.74, -0.32).setY(up + 0.98), fingers: [-0.8, -0.3, 0], palm: [0, -1, 0], grip: 0.4 } }, t, dt); }; },
  /* at the front door, with the phone at the ear */
  contact: (R) => {
    const m = R.person("maya"), ph = R.thing("phone"); hold(m, "handL", ph, [0.05, -0.07, 0.022], [0, -45, 45], 1.1);
    return ({ t }, dt) => { m.pose({ at: V(4.0, height(4.0, 3.0), 3.0), yaw: -4, tilt: 3, look: null, bow: Math.sin(t * 0.9) * 2, L: { at: m.where("head", V(0, 0, 0), V(0.175, 0.1, 0.03)), fingers: [-0.1, 1, -0.05], palm: [-1, 0, 0], grip: 0.4 }, R: { own: true, at: [-0.19 + Math.sin(t * 1.7) * 0.02, 0.86 + Math.sin(t * 2.3) * 0.03, 0.26], fingers: [-0.1, 0.4, 1], palm: [0.2, 1, 0], grip: 0.25 } }, t, dt); }; },
};
