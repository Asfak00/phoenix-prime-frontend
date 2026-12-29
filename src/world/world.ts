import * as THREE from "three";
import { Cast, type Outside } from "./cast";
import { LAND, Story } from "./story";
import { Air, Clouds, DECK } from "./clouds";
import { env, height, setDay } from "./env";
import { Guide, Sparks } from "./guide";
import { bay, House, ROOM, UP, type RoomKey } from "./house";
import { Ink, Veil } from "./ink";
import { laneX, makeLand } from "./land";
import { Phoenix } from "./phoenix";
import { Post, type Lens } from "./post";
import { Embers, SHAPES, type ShapeKey } from "./shapes";
import { makeSky } from "./sky";
import { Track, type Key } from "./track";

/** One scene of the page: its kind, where it begins and how long it is. shapes: the ember pictures shown one after the other. */
export type Stop = { kind: string; room?: string; time?: string; shapes?: string[]; top: number; height: number };
/** The part of the screen the subject may fill when text stands beside or below it, as fractions: left, top, width, height. */
/** What lies under the pointer. room: a room you can go into. play: the things in the room you are in. light: its lamp. */
export type Hit = { kind: "room" | "play" | "light"; room: RoomKey; at: THREE.Vector3 } | { kind: "bird" | "house" | "field" | "sky" | "person" | "thing"; at: THREE.Vector3 };
export type Free = { x: number; y: number; w: number; h: number };

const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, D = Math.PI / 180;
const HOURS: [number, number][] = [[5.4, 0], [7, 0.09], [9, 0.17], [12, 0.42], [14.5, 0.5], [16.6, 0.68], [18.4, 0.84], [19.4, 0.93], [20.4, 1], [28.4, 1.02], [29.2, 1.18], [30.2, 1.4]];
export const dayAt = (h: number) => { for (let i = 1; i < HOURS.length; i++) if (h <= HOURS[i][0]) { const a = HOURS[i - 1], b = HOURS[i]; return lerp(a[1], b[1], clamp((h - a[0]) / (b[0] - a[0]), 0, 1)); } return 1.4; };
export const hoursOf = (t?: string) => { const m = /^(\d{1,2}):(\d{2})$/.exec(t ?? ""); return m ? clamp(+m[1] + +m[2] / 60, 5.5, 21) : 12; };
const LAMPS: RoomKey[] = ["living", "bedroom", "kitchen", "medicine", "door", "skills", "laundry", "bath"];
const isRoom = (r?: string): r is RoomKey => !!r && r in ROOM;

const ROOMS = Object.keys(ROOM) as RoomKey[], BOX = Object.fromEntries(ROOMS.map((k) => { const R = ROOM[k], x = bay(R.i), y = R.up * UP; return [k, new THREE.Box3(new THREE.Vector3(x - 1.78, y, -3.72), new THREE.Vector3(x + 1.78, y + 2.76, 0))]; })) as Record<RoomKey, THREE.Box3>, SHELL = new THREE.Box3(new THREE.Vector3(-7.4, 0, -4), new THREE.Vector3(7.4, 8, 0.35));
const SWITCH: RoomKey[] = ["bath", "door", "bedroom"]; // the tap, the front door and the curtains stay the way you leave them
/* the phoenix as it is in the logo: in the middle of the picture, wings open */
const isShape = (k?: string): k is ShapeKey => !!k && (SHAPES as readonly string[]).includes(k);
/* where the ember pictures stand: above the house, seen from the field */
const SKY = new THREE.Vector3(0, 10.4, 16);

/* one key of the camera: position, target, field of view, day, front open, sheet shift, window light, clock, lamps, focus distance (0: on the target), soft focus, tilt to the side, darkness */
type Cam = { p: THREE.Vector3; t: THREE.Vector3; fov: number; day: number; open: number; shift: number; porch: number; hours: number; lamps: number; focus: number; blur: number; roll: number; dim: number };
const pack = (c: Cam) => [c.p.x, c.p.y, c.p.z, c.t.x, c.t.y, c.t.z, c.fov, c.day, c.open, c.shift, c.porch, c.hours, c.lamps, c.focus, c.blur, c.roll, c.dim];

export class World {
  private r: THREE.WebGLRenderer; private scene = new THREE.Scene(); private cam = new THREE.PerspectiveCamera(36, 1, 0.08, 900); private land; private sky; private bird: Phoenix; private guide = new Guide(); private sparks: Sparks; private house = new House(); private cast: Cast; private post: Post; private clouds: Clouds; private airy: Air; private embers: Embers; readonly ink = new Ink(); readonly veil = new Veil(); private lens: Lens = { focus: 10, near: 5, blur: 0, far: 1, glow: 0.1, rays: 0, dim: 0, sun: new THREE.Vector3(), wave: new THREE.Vector4(0, 0, 9, 0) }; private forms: { s: number; k: ShapeKey; power: number }[] = []; private flow = 0;
  private w = 1; private h = 1; private free: Free = { x: 0, y: 0, w: 1, h: 1 }; private stops: Stop[] = []; private track = new Track([]); private birds = new Track([]); private guides = new Track([]);
  private s = 0; private goal = 0; private v: number[] = []; private b: number[] = []; private g: number[] = []; private from: { v: number[]; b: number[]; g: number[] } | null = null; private blend = 0; private time = 0;
  private mouse = new THREE.Vector2(); private aim = new THREE.Vector2(); private dpr: number; private most = 1; private least = 0.7; /** Below this, sharpness is only given up for a scroll that really stutters. */ private fair = 1; private steps: number[] = []; private slow = 0; private calmFor = 0; private patience = 16; private raised = false; private frames = 0; private spent = 0; private m4 = new THREE.Matrix4(); private joy = 0; private drawn = false;
  active = true; ready = false; onReady?: () => void;

  constructor(canvas: HTMLCanvasElement, private small: boolean, private still: boolean) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: false, depth: false, stencil: false, alpha: false, powerPreference: "high-performance" }); this.r.toneMapping = THREE.NoToneMapping; this.dpr = this.most = Math.min(devicePixelRatio || 1, small ? 1.5 : 1.3); this.least = Math.min(this.most, small ? 0.8 : 0.7); this.fair = small ? 1.25 : 1; this.r.setPixelRatio(this.dpr); this.r.info.autoReset = false; this.post = new Post(this.r, small);
    this.sky = makeSky(this.r, small); this.land = makeLand(small); this.bird = new Phoenix(small); this.clouds = new Clouds(this.r, small); this.airy = new Air(small); this.sparks = new Sparks(small ? 500 : 1000); this.embers = new Embers(small, (n) => this.bird.cloud(n)); this.embers.at.copy(SKY); this.cast = new Cast(this.house, small);
    this.scene.add(this.house.group, this.cast.group, this.land.group, this.sky.mesh, this.bird.group, this.sparks.points, this.guide.group, this.clouds.group, this.airy.group, this.embers.points, this.ink.group, this.veil.mesh); this.scene.matrixWorldAutoUpdate = true;
  }
  async load() {
    /* Heavy work waits for a quiet moment, and never happens while the opening plays. */
    const idle = () => new Promise<void>((ok) => { const ask = () => (document.documentElement.classList.contains("opening-play") ? setTimeout(ask, 100) : "requestIdleCallback" in window ? requestIdleCallback(() => ok(), { timeout: 400 }) : setTimeout(ok, 30)); ask(); });
    const first = this.cast.first().catch((e) => console.error(e)), all = this.house.load(this.r, this.small, idle); await Promise.race([all, new Promise<void>((ok) => { const t = setInterval(() => { if (this.house.ready) { clearInterval(t); ok(); } }, 30); })]);
    /* the picture that stands here until now shows the people too, so wait for them a moment */
    await Promise.race([first, new Promise((ok) => setTimeout(ok, 1600))]); this.apply(0); this.r.setRenderTarget(this.post.main); try { await this.r.compileAsync(this.scene, this.cam); } catch { /* older browsers compile on first draw */ } this.r.setRenderTarget(null); this.apply(0); this.post.render(this.scene, this.cam, { ...this.lens, blur: 1, rays: 1, sun: new THREE.Vector3() }, 0);
    void this.embers.ready([...new Set(this.forms.map((f) => f.k))], idle); this.idle = idle; this.ready = true; this.drawn = false; this.onReady?.();
    const people = first.then(async () => { if (!this.still) this.fresh.push(...this.cast.meshes); await idle(); await this.cast.rest(idle); try { await this.r.compileAsync(this.cast.group, this.cam, this.scene); } catch { /* compiled on first draw */ } this.whole = true; this.drawn = false; });
    Promise.all([all, people]).then(async () => { await idle(); this.drawn = false; if (!this.still) this.warm(); this.settled = true; }).catch((e) => console.error(e));
  }
  /**
   * The first drawing of a thing is slow. So every part of the open house is drawn once in advance: one part per frame, very small, into a
   * tiny twin of the main picture (same kind of picture, so nothing has to be built twice).
   */
  /** Everybody is in place; every room is there and has been drawn once. */
  whole = false; settled = false; get quiet() { return this.settled && !this.fresh.length; }
  /** One title and one photo, with the parts they are made of. */
  private letters() { const g = this.ink.group.children as THREE.Mesh[], pick = [g.find((m) => m.userData.key !== "photo"), g.find((m) => m.userData.key === "photo")].filter((m) => !!m); return pick.flatMap((m) => [m, ...(m.children as THREE.Mesh[])]); }
  private warm() { this.fresh.push(...this.cast.meshes, ...this.letters()); this.house.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) this.fresh.push(o as THREE.Mesh); }); }
  private fresh: THREE.Mesh[] = []; private idle: (() => Promise<void>) | null = null;
  private warmOne() {
    const o = this.fresh.pop()!, c = this.cam.clone(), r = this.r; this.house.update(this.v[7], 1, 8, 0); c.clearViewOffset(); c.position.set(0, 3.5, 20); c.lookAt(0, 3, 0); c.updateMatrixWorld(); c.layers.set(5); o.layers.enable(5); const culled = o.frustumCulled, hid: THREE.Object3D[] = []; o.frustumCulled = false; for (let q: THREE.Object3D | null = o; q; q = q.parent) if (!q.visible) { hid.push(q); q.visible = true; }
    r.setRenderTarget(this.post.warm); r.render(this.scene, c); r.setRenderTarget(null); o.layers.disable(5); o.frustumCulled = culled; for (const q of hid) q.visible = false;
  }

  resize(w: number, h: number, free: Free) { this.w = w; this.h = h; this.free = free; this.r.setSize(w, h, false); this.post.size(w * this.dpr, h * this.dpr); this.cam.aspect = w / h; this.drawn = false; }
  private hasHand = false;
  point(x: number, y: number, over = true) { this.aim.set(x, y); this.hasHand = over; }
  scroll(s: number, now = false) { this.goal = s; if (now) this.s = s; }
  /** Called after a message is sent: every window lights up, and the embers gather into a heart. */
  celebrate() { this.joy = 1; this.forms = [{ s: -1e6, k: "heart", power: 1 }]; this.embers.power = 1; }
  /** A jump to another part of the page: the camera flies there from where it is now. */
  fly() { if (this.v.length && !this.still) { this.from = { v: [...this.v], b: [...this.b], g: [...this.g] }; this.blend = 1; } this.drawn = false; }

  /* ---------- the opening: the phoenix waits where it is in the logo, then flies to its place ---------- */
  private story: Story | null = null;
  get flying() { return this.blend > 0.12; }
  /** Everything is taken back to an empty morning field. */
  private inked = 0;
  hold() { this.inked = 0; this.ink.wait = true; this.house.built = 0; this.grow(0); this.story = new Story(this.tall, this.tall ? 50 : 38, (name, at) => { const n = at.clone().project(this.cam); this.sparks.burst(at, name === "seed" ? 110 : name === "bird" ? 150 : 16, name === "folk" ? 0.8 : name === "bird" ? 3 : 1.6); if (name !== "folk") this.lens.wave!.set(n.x * 0.5 + 0.5, n.y * 0.5 + 0.5, 0, name === "seed" ? 1.6 : 1.1); }); this.story.rate = 0; }
  /** True when the opening can run without a stop: the people are there and have been drawn once. */
  get set() { return this.ready && this.cast.ready && this.inked >= 90 && !this.fresh.length; }
  begin() { if (this.story) this.story.rate = 1; }
  /** A visitor in a hurry sees it four times as fast. */
  hurry() { if (this.story) this.story.rate = 4; }
  get storyTime() { return this.story?.t ?? 0; } get over() { return !this.story || this.story.done; }
  titles() { this.ink.wait = false; }
  /** The opening is over, or was left early: everything stands in its place. */
  release() { this.story = null; this.ink.wait = false; this.house.built = 1; this.land.flowers.uniforms.uGrow.value.w = 0; }
  private grow(r: number) { this.land.flowers.uniforms.uGrow.value.set(LAND.x, LAND.z, r, r < 130 ? 1 : 0); }

  /* ---------- everything answers a click ---------- */
  private ray = new THREE.Raycaster(); private trick = 0; private call = { at: new THREE.Vector3(), t: 9 }; private lit = new Map<RoomKey, boolean>(); private turned = new Set<RoomKey>(); private warmth = new Float32Array(8); private hot: RoomKey | null = null; private panes = { want: 1, left: 0, own: 0, now: 0 };
  /** The room the visitor is in right now, or null when the whole house is in view. */
  private get inside(): RoomKey | null { const m = this.s, q = this.stops.find((x) => x.kind === "room" && m >= x.top + x.height * 0.12 && m < x.top + x.height * 0.93); return q && isRoom(q.room) ? q.room : null; }
  /** x and y run from -1 to 1, y downward. */
  pick(x: number, y: number): Hit | null {
    if (!this.ready || !this.active || !this.v.length) return null; const c = this.cam, tv = Math.tan((this.v[6] * D) / 2), open = this.v[8];
    if (this.bird.group.visible) { const at = new THREE.Vector3().setFromMatrixPosition(this.m4), n = at.clone().project(c); if (Math.hypot((x - n.x) * c.aspect, -y - n.y) < Math.max(0.07, (0.66 * this.b[8]) / (this.b[2] * tv))) return { kind: "bird", at }; }
    this.ray.setFromCamera(new THREE.Vector2(x, -y), c); const o = this.ray.ray.origin, hit = new THREE.Vector3(), out = new THREE.Vector3(), one = this.cast.pick(this.ray.ray); this.one = one;
    if (one && (one.thing || open < 0.4 || this.inside)) return { kind: one.who ? "person" : "thing", at: one.at };
    if (open > 0.4) {
      const here = this.inside; let best: RoomKey | null = null, near = Infinity; for (const k of ROOMS) { if (BOX[k].containsPoint(o)) { best = k; this.ray.ray.intersectBox(BOX[k], hit); break; } if (this.ray.ray.intersectBox(BOX[k], out)) { const d = out.distanceTo(o); if (d < near) { near = d; best = k; hit.copy(out); } } }
      if (best) { /* go on to the back of the room, that is where the things are */ const t = (-3.2 - o.z) / this.ray.ray.direction.z, back = t > 0 ? this.ray.ray.at(t, new THREE.Vector3()) : hit, at = BOX[best].clampPoint(back, new THREE.Vector3()); at.z = Math.max(at.z, -3); const floor = ROOM[best].up * UP; if (best !== here) return { kind: "room", room: best, at }; at.y = Math.max(at.y, floor + 0.2); return { kind: at.y > floor + 1.95 ? "light" : "play", room: best, at }; }
    }
    if (this.ray.ray.intersectBox(SHELL, hit)) return { kind: "house", at: hit };
    /* walk along the line of sight until it meets the ground or the heads of the flowers */
    for (let t = 0.8; t < 120; t += 0.12 + t * 0.035) { this.ray.ray.at(t, out); const field = out.z > 15 && Math.abs(out.x - laneX(out.z)) > 1.4; if (out.y < height(out.x, out.z) + (field ? 1.15 : 0)) return { kind: "field", at: out }; }
    return { kind: "sky", at: this.ray.ray.at(20, out) };
  }
  /** The pointer rests on something. In the open house, that room lights up. */
  hover(h: Hit | null) {
    this.hot = this.told ?? (h?.kind === "room" ? h.room : null); if (this.told) return; const f = this.feel, on = !!h && h.kind !== "sky" && h.kind !== "bird" && !this.still; f.kind = h?.kind ?? ""; f.want = on ? 1 : 0; if (h && on) { if (f.on < 0.05) { f.at.copy(h.at); f.v.set(0, 0, 0); } f.to.copy(h.at); }
    /* the things of a room stir when the pointer comes to them */
    const peek = h?.kind === "play" && !this.still ? h.room : null; if (peek && peek !== this.peek && !SWITCH.includes(peek) && this.house.act[peek] === undefined) { this.house.act[peek] = 0.001; this.house.force[peek] = 0.32; } this.peek = peek;
  }
  /** Shows where a service is: its window lights up, or its lamp when the house is open. */
  show(room: string | null) { const k = room && isRoom(room) ? room : null, f = this.feel; this.told = k; this.hot = k; if (!k) { f.want = 0; return; } const R = ROOM[k], q = new THREE.Vector3(bay(R.i), R.up * UP + 1.6, this.v[8] > 0.4 ? -2.2 : 0.2); if (f.on < 0.05) { f.at.copy(q); f.v.set(0, 0, 0); } f.to.copy(q); f.want = 1; f.kind = "house"; }
  private feel = { at: new THREE.Vector3(), to: new THREE.Vector3(), v: new THREE.Vector3(), on: 0, want: 0, kind: "" }; private told: RoomKey | null = null; private peek: RoomKey | null = null; private fond = 0; private field = 0;
  /** A ring of bent light runs over the picture. x and y in pixels. */
  ripple(x: number, y: number, force = 1) { if (!this.still) this.lens.wave!.set(x / this.w, 1 - y / this.h, 0, force); }
  /** Sparks from a place on the screen, for things that are not in the scene themselves: buttons, titles, photographs. */
  spark(x: number, y: number, n = 14, far = 5) { if (this.still || !this.ready || !this.v.length) return; const v = new THREE.Vector3((x / this.w) * 2 - 1, 1 - (y / this.h) * 2, 0.5).unproject(this.cam).sub(this.cam.position).normalize().multiplyScalar(far).add(this.cam.position); this.sparks.burst(v, n, far / 5); }
  tap(x: number, y: number) {
    const h = this.pick(x, y); if (!h || this.still) return h; const far = h.at.distanceTo(this.cam.position), big = clamp(far / 5, 0.55, 6);
    if (h.kind === "sky" && this.embers.power > 0.5 && this.embers.shape !== "stream") { this.embers.bang(); this.cast.hello(); return h; }
    if ((h.kind === "person" || h.kind === "thing") && this.one) { this.cast.greet(this.one); this.sparks.burst(h.at, h.kind === "person" ? 22 : 40, big); return h; }
    if (h.kind === "bird" || h.kind === "sky") { this.greet(); return h; }
    if (h.kind === "field") { this.land.flowers.uniforms.uPoke.value.set(h.at.x, h.at.z, 0, 1); this.sparks.burst(h.at.setY(h.at.y + 1), 14, big); return h; }
    if (h.kind === "house") { this.house.knock(h.at); this.panes.want = this.panes.now > 0.5 ? 0 : 1; this.panes.left = 14; this.sparks.burst(h.at, 18, big); return h; }
    if (h.kind === "room") return h;
    if (h.kind === "light") this.light(h.room, h.at); else if (h.kind === "play") this.play(h.room, h.at); return h;
  }
  private one: ReturnType<Cast["pick"]> = null;
  /** The phoenix rolls over once and throws sparks. */
  greet() { if (this.trick > 0.35 || this.still) return; this.trick = 1; if (this.bird.group.visible) this.sparks.burst(new THREE.Vector3().setFromMatrixPosition(this.m4), 60, clamp(this.b[2] / 5, 0.7, 4)); }
  /** The feather flies to the thing, and it moves. */
  play(room: RoomKey, at?: THREE.Vector3) {
    if (this.still) return; const p = at ?? new THREE.Vector3(...ROOM[room].focus); this.call.at.copy(p); this.call.t = 0; this.sparks.burst(p, 16, 0.55);
    if (SWITCH.includes(room)) { if (!this.turned.delete(room)) this.turned.add(room); } else if ((this.house.act[room] ?? 1) > 0.55 || (this.house.force[room] ?? 1) < 1) { this.house.act[room] = 0.001; this.house.force[room] = 1; }
  }
  light(room: RoomKey, at?: THREE.Vector3) { const i = LAMPS.indexOf(room), on = this.lit.get(room) ?? this.v[12] - i > 0.5; this.lit.set(room, !on); if (at) { this.call.at.copy(at); this.call.t = 0; this.sparks.burst(at, 16, 0.55); } }
  /** Moves everything a click has started. */
  private answer(dt: number) {
    const f = this.feel, W = this.lens.wave!; f.v.addScaledVector(f.to.clone().sub(f.at), 130 * dt).multiplyScalar(Math.exp(-dt * 12)); f.at.addScaledVector(f.v, dt); f.on += (f.want - f.on) * (1 - Math.exp(-dt * 6)); env.uTouch.value.set(f.at.x, f.at.y, f.at.z, f.kind === "field" ? 0 : f.on); if (W.w && (W.z += dt) > 2.4) W.w = 0;
    this.field += ((f.kind === "field" ? f.want : 0) - this.field) * (1 - Math.exp(-dt * 5)); const U = this.land.flowers.uniforms; U.uHand.value.set(f.at.x, f.at.z, clamp(f.at.distanceTo(this.cam.position) * 0.1, 1.1, 7), this.field); U.uLean.value.set(clamp(f.v.x * 0.09, -1, 1), clamp(f.v.z * 0.09, -1, 1)); this.fond += ((f.kind === "bird" ? 1 : 0) - this.fond) * (1 - Math.exp(-dt * 4));
    if (this.trick > 0) this.trick = Math.max(0, this.trick - dt / 1.35); this.call.t += dt;
    this.panes.left = Math.max(0, this.panes.left - dt); this.panes.own += ((this.panes.left > 0 ? 1 : 0) - this.panes.own) * (1 - Math.exp(-dt * 7));
    const poke = this.land.flowers.uniforms.uPoke.value; if (poke.w > 0 && (poke.z += dt) > 5) poke.w = 0; const now = this.inside;
    for (const k of ROOMS) { const a = this.house.act[k]; if (a !== undefined) { if (a >= 1) delete this.house.act[k]; else this.house.act[k] = Math.min(1, a + dt / 1.5); } const own = this.turned.has(k) ? 1 : 0, w = this.peek === k && this.call.t > 1.2 ? Math.abs(own - 0.13) : own, t = this.house.turn[k] ?? 0; if (Math.abs(w - t) > 0.0005) this.house.turn[k] = t + (w - t) * (1 - Math.exp(-dt * 5.5)); else if (t !== w) this.house.turn[k] = w; if (now && now !== k) { this.turned.delete(k); this.lit.delete(k); } }
  }

  private get tall() { return this.w / this.h < 0.85 || this.w < 860; }
  private look(at: [number, number, number], az: number, el: number, wide: number, high: number, fov: number, shift: number) {
    const fw = lerp(1, this.free.w, shift), fh = lerp(1, this.free.h, shift), tv = Math.tan((fov * D) / 2), th = tv * (this.w / this.h), d = Math.max(wide / (2 * th * fw), high / (2 * tv * fh)), t = new THREE.Vector3(...at);
    return { p: new THREE.Vector3(Math.sin(az * D) * Math.cos(el * D), Math.sin(el * D), Math.cos(az * D) * Math.cos(el * D)).multiplyScalar(d).add(t), t };
  }
  setStops(stops: Stop[], vh: number, animate: boolean) {
    this.stops = stops; const K: Key[] = [], B: Key[] = [], G: Key[] = [], T = this.tall, F = T ? 50 : 38, forms: typeof this.forms = []; let skies = 0;
    const cam = (s: number, c: Partial<Cam> & { p: THREE.Vector3; t: THREE.Vector3 }) => K.push({ s, v: pack({ fov: F, day: 0, open: 0, shift: 0, porch: 0, hours: 6, lamps: 0, focus: 0, blur: 0.5, roll: 0, dim: 0, ...c }) });
    /* phoenix: screen x, screen y, distance, heading, pitch, roll, glide, power, size, how visible */
    const bird = (s: number, ...v: number[]) => B.push({ s, v }); const drop = (s: number, x: number, y: number, z: number, on: number, rest = 0) => G.push({ s, v: [x, y, z, on, rest] });
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), eye = (z: number, up: number, dx = 0) => V(laneX(z) + dx, height(laneX(z) + dx, z) + up, z), form = (s: number, k: ShapeKey, power: number) => forms.push({ s, k, power });
    const lying = this.w < 860 && this.w / this.h > 1.3;
    stops.forEach((q, i) => {
      const a = q.top, L = Math.max(1, q.height - (q.kind === "room" ? 0 : vh)), prev = stops[i - 1], next = stops[i + 1];
      if (q.kind === "hero") {
        form(a - 1e5, "stream", 0); cam(a, { p: eye(66, 1.2), t: V(0, T ? 9 : 11.2, 0), porch: 0.35, focus: 8.5, blur: 0.9 }); cam(a + L * 0.55, { p: eye(62, 1.8), t: V(0, 10.8, 0), day: 0.015, hours: 6.2, porch: 0.3, focus: 8.5, blur: 0.9 }); cam(a + L, { p: eye(57, 5.2), t: V(0, 11, 0), day: 0.03, hours: 6.3, porch: 0.3, fov: F + 5, focus: 16, blur: 0.5, roll: -3 });
        if (T && !lying) { bird(a, 0.06, 0.08, 7.8, -52, -16, 18, 0.1, 0.9, 1, 1); bird(a + L * 0.6, 0.0, 0.05, 7, -64, -20, 10, 0.1, 1, 1, 1); bird(a + L, -0.25, 0.2, 8, -130, -20, -18, 0.1, 1, 1, 1); }
        else { bird(a, 0.43, 0.15, 5.6, -52, -20, 20, 0.1, 0.9, 1, 1); bird(a + L * 0.6, 0.1, 0.12, 4.6, -66, -24, 8, 0.1, 1, 1, 1); bird(a + L, -0.3, 0.2, 7, -130, -22, -20, 0.1, 1, 1, 1); }
      }
      if (q.kind === "flight") {
        /* up through the clouds, along above them, and down again to the house */
        const c = { focus: 40, blur: 0.4 }; cam(a + L * 0.1, { p: V(2.5, 13, 57), t: V(-6, 14.5, 0), day: 0.03, hours: 6.5, porch: 0.2, fov: F + 12, roll: -7, ...c }); cam(a + L * 0.34, { p: V(5, DECK + 7.5, 53), t: V(-17, DECK + 3.6, -20), day: 0.035, hours: 6.7, fov: F + 9, roll: -2, ...c }); cam(a + L * 0.66, { p: V(-1, DECK + 6.4, 42), t: V(-15, DECK + 2.4, -30), day: 0.045, hours: 6.9, fov: F + 8, roll: 3, ...c }); cam(a + L * 0.88, { p: V(-3.5, DECK - 0.5, 36), t: V(0, 7, 0), day: 0.055, hours: 7, fov: F + 8, roll: 5, focus: 30, blur: 0.3 });
        bird(a + L * 0.2, T ? 0.1 : -0.42, 0.42, 9, -168, -24, 16, 0.15, 1, 1, 1); bird(a + L * 0.4, T ? 0.2 : 0.5, T ? 0.1 : -0.02, 7, -152, -8, -20, 0.55, 0.9, 1, 1); bird(a + L * 0.62, T ? 0.1 : 0.42, T ? 0.02 : -0.16, 8.5, -186, 2, 12, 0.7, 0.8, 1, 1); bird(a + L * 0.86, 0.12, -0.12, 13, -182, 26, -8, 0.4, 1, 1, 1); bird(a + L, 0.42, 0.36, 24, -200, -8, -16, 0.3, 1, 1, 1);
      }
      if (q.kind === "arrive") {
        const e = { day: T ? 0.06 : 0.036, hours: 7, porch: 0.7 }, o = this.look([0, T ? 5.8 : 5.4, 0], -11, -1.5, T ? 17 : 27, T ? 13 : 13.5, F, 0); if (o.p.y < 1.4) o.p.y = 1.4; cam(a + L * 0.12, { ...o, ...e, focus: 24, blur: 0.4 }); cam(a + L * 0.42, { ...this.look([0, T ? 5.2 : 4.8, 0], -5, 0.5, T ? 16 : 21, 12, F, 0), ...e, open: 0.0, focus: 20, blur: 0.4 });
        cam(a + L * 0.86, { ...this.look([0, T ? 3.4 : 3.1, -0.6], 5, 4, T ? 14 : 14.6, 8, F, 0), ...e, day: 0.12, porch: 0.2, open: 1, blur: 0.4 }); bird(a + L * 0.3, 0.7, 0.9, 30, -200, -20, -10, 0.3, 1, 1, 1); bird(a + L * 0.5, 0.9, 1.7, 34, -200, -20, -10, 0.3, 1, 1, 0); drop(a - vh * 0.2, 1.6, 12.5, 6, 0); drop(a + L * 0.2, 1.6, 9.6, 5, 1); drop(a + L * 0.8, 0.4, 6.0, 3.6, 1);
      }
      if (q.kind === "room" && isRoom(q.room)) {
        const R = ROOM[q.room], hours = hoursOf(q.time), day = dayAt(hours), lamps = hours > 19 ? 2 : hours > 16.2 ? 1 : 0, x = bay(R.i), y = R.up * UP, sh = T ? 1 : 0.42, base = { day, open: 1, shift: sh, hours, lamps, blur: 0.62 }, nh = next?.kind === "room" ? hoursOf(next.time) : Math.min(21, hours + 0.4), mid = lerp(hours, nh, 0.35), late = { ...base, hours: mid, day: dayAt(mid) };
        const wide = (az: number) => this.look([x, y + 1.3, -1.5], az, 3, T ? 3.0 : 3.7, 1.9, F, sh), k = T ? 0.86 : 1.18;
        cam(a + L * 0.05, { ...wide(-R.az * 0.7), ...base, blur: 0.4 }); cam(a + L * 0.38, { ...this.look(R.focus, R.az * 1.15, R.el, R.near * k, R.near * 0.6, F, sh), ...base }); cam(a + L * 0.76, { ...this.look([R.focus[0], R.focus[1] - 0.02, R.focus[2]], -R.az * 0.8, R.el * 0.8, R.near * k * 1.1, R.near * 0.7, F, sh), ...base }); cam(a + L * 0.96, { ...wide(R.az * 0.4), ...late, blur: 0.4 });
        const [fx, fy, fz] = R.focus, side = R.i === 1 ? -1 : 1; drop(a + L * 0.05, x - side * 0.4, y + 2.0, 0.2, 1); drop(a + L * 0.26, fx + side * R.near * 0.27, fy + R.near * 0.21, fz + 0.3, 1, 0.5); drop(a + L * 0.7, fx + side * R.near * 0.3, fy + R.near * 0.2, fz + 0.3, 1, 0.5); drop(a + L * 0.95, x + side * 0.5, y + 1.9, 0.7, 1);
        if (!prev || prev.kind !== "arrive" && prev.kind !== "room") bird(a, 0.5, 1.7, 34, -200, 0, 0, 0.3, 1, 1, 0);
      }
      if (q.kind === "night") {
        const e = { day: 1, open: 1, shift: T ? 0.7 : 1, blur: 0.3 }; form(a - vh * 0.2, "stream", 1); cam(a + vh * 0.05, { ...this.look([0, T ? 1.8 : 3.4, -0.6], -6, 2, T ? 15 : 17, 9, F, e.shift), ...e, hours: 21, lamps: 3 }); cam(a + L * 0.55, { ...this.look([0, T ? 2.6 : 4.6, -0.6], 8, 1.2, T ? 17 : 21, 12, F, e.shift), ...e, hours: 21.4, lamps: 8 }); cam(a + L, { ...this.look([0, T ? 4.0 : 6.4, -0.6], 13, 0.4, T ? 19 : 27, 15, F, e.shift), ...e, hours: 21.8, lamps: 8 });
        drop(a, 0, 8.5, 2, 0); bird(a, 1.5, 0.75, 26, -96, -4, 14, 0.7, 0.8, 1.6, 1); bird(a + L * 0.5, T ? 0.5 : 0.62, T ? 0.72 : 0.66, 24, -92, -4, 10, 0.75, 0.7, 1.6, 1); bird(a + L, T ? -0.1 : -0.2, 0.86, 26, -84, -6, 8, 0.7, 0.8, 1.6, 1); bird(a + L + vh, -1.6, 0.9, 30, -84, -6, 8, 0.7, 0.8, 1.6, 0);
      }
      if (q.kind === "sky") {
        /* the ember pictures over the house at night, seen from the field, with a slow walk around them */
        const n = q.shapes?.length ?? 0, turn = (k: number) => Math.sin(k * 1.9 + 0.6), c = { day: 1.0, open: 0, hours: 22, porch: 1, lamps: 8, shift: 1, blur: 0.35, focus: 14, fov: F + 5 }, at = (k: number) => ({ p: eye(46.6 + Math.cos(k * 1.3) * 0.5, 1.75 + 0.25 * Math.cos(k * 1.7), 0.25 + turn(k) * 0.7), t: V(turn(k) * -0.6, T ? 7.6 : 7.8, 14) });
        cam(a + vh * 0.05, { ...at(skies), ...c }); cam(a + L * 0.98, { ...at(skies + Math.max(1, n * 0.5)), ...c }); skies += Math.max(1, n * 0.5); if (!prev || prev.kind !== "night" && prev.kind !== "sky") bird(a, -1.6, 0.9, 30, -84, 0, 0, 0.7, 0.8, 1.6, 0);
        (q.shapes ?? []).forEach((k, j) => { if (isShape(k)) form(j ? a + (L / n) * j - vh * 0.06 : a - vh * 0.42, k, 1); });
      }
      if (q.kind === "team") { const c = { day: 1.1, open: 0, hours: 28, porch: 1, lamps: 3, blur: 0.4, focus: 30, dim: 0 }; form(a - vh * 0.4, "stars", 0.85); cam(a + vh * 0.1, { p: eye(47.4, 3.7, 0.6), t: V(0, 15.4, 0), ...c }); cam(a + L, { p: eye(48.6, 3.7, -0.4), t: V(0, 15.8, 0), ...c, day: 1.15, hours: 28.6 }); if (!prev || prev.kind !== "sky") bird(a, -1.6, 0.9, 30, -84, 0, 0, 0.7, 0.8, 1.6, 0); }
      if (q.kind === "sunrise") {
        const c = { open: 0, shift: 0, focus: 10, blur: 0.8 }, end = a + Math.max(L, vh * 0.4); form(a - vh * 0.55, "phoenix", 1); form(a + vh * 0.12, "phoenix", 0); cam(a - vh * 0.5, { p: eye(49, 2.8, -0.3), t: V(0, 9.4, 0), ...c, day: 1.18, hours: 29.1, porch: 0.9 }); cam(a + L * 0.5, { p: eye(55, T ? 2.7 : 2.3, T ? 0 : -0.6), t: V(0, 10.6, 0), ...c, day: 1.33, hours: 29.8, porch: 0.6 }); cam(end, { p: eye(60, 1.7), t: V(0, 10.9, 0), ...c, day: 1.4, hours: 30.2, porch: 0.4 });
        const x = T ? 0.0 : 0.44, y = T ? 0.06 : 0.02, d = T ? 7.6 : 5.6; bird(a - vh * 0.5, 0, 0.1, 9, -20, -62, 0, 0.2, 1, 1, 0); bird(a + vh * 0.05, x * 0.4, y, d + 1.4, -30, -52, 10, 0.1, 1, 1, 0.05); bird(a + vh * 0.2, x * 0.6, y, d + 0.8, -36, -44, 14, 0.1, 1, 1, 1); bird(end, x, y, d, -50, -18, 18, 0.1, 0.9, 1, 1);
      }
      if (q.kind === "about") {
        const c = { open: 0, shift: 0, day: 0.74, hours: 17, porch: 0.15, focus: 10, blur: 0.7 }; form(a - 1e5, "stream", 0); cam(a, { p: V(T ? -15.6 : -17, height(-17, 24) + 1.75, 24), t: V(T ? -4 : -3, T ? 4.4 : 4.7, 0), ...c }); cam(a + L * 0.6, { p: V(-13, height(-13, 27) + 3.4, 27), t: V(-1, 6.2, 0), ...c, day: 0.8, hours: 18, porch: 0.5 }); cam(a + Math.max(L, vh), { p: V(-9, height(-9, 31) + 5.5, 31), t: V(0, 7.6, 0), ...c, day: 0.88, hours: 19, porch: 1 });
        if (T) { bird(a, 0.1, -0.08, 8, 58, -14, -16, 0.2, 0.9, 1, 1); bird(a + Math.max(L, vh), 0.5, 0.5, 14, 90, -14, -8, 0.5, 0.8, 1, 1); } else { bird(a, 0.46, -0.1, 5.4, 52, -14, -16, 0.2, 0.9, 1, 1); bird(a + L * 0.6, 0.3, 0.3, 8, 76, -14, -10, 0.4, 0.8, 1, 1); bird(a + Math.max(L, vh), -0.5, 0.7, 14, 120, -14, -8, 0.5, 0.8, 1, 1); }
      }
      if (q.kind === "open") {
        const c = { day: T ? 0.055 : 0.038, hours: 7, porch: 0.7, shift: 0, focus: 22, blur: 0.4 }; form(a - 1e5, "stream", 0); cam(a, { ...this.look([0, T ? 6.8 : 7.4, 0], T ? -9 : 1, 0, T ? 17 : 26, 13.5, F, 0), ...c }); cam(a + L * 0.5, { ...this.look([0, T ? 5.2 : 5.0, 0], -3, 1, T ? 15.6 : 21, 11, F, 0), ...c, open: 0.25 }); cam(a + Math.max(L, vh * 0.7), { ...this.look([0, 3.3, -0.6], 3, 3, T ? 14.4 : 15, 8.2, F, 0), ...c, open: 1 }); bird(a, T ? 0.2 : 0.62, T ? 0.3 : 0.5, 13, 64, -10, -14, 0.3, 0.9, 1, 1); bird(a + vh, 1.6, 1.0, 20, 70, -6, -10, 0.4, 0.9, 1, 1); drop(a, 0, 9, 4, 0); drop(a + L, 0, 7, 3, 1);
      }
      if (q.kind === "contact") {
        const c = { open: 0, shift: 1, day: 0.83, hours: 18.3, blur: 0.6 }; form(a - 1e5, "stream", 0.5); cam(a, { ...this.look([5.0, 2.0, 0.2], -18, 1, T ? 5.4 : 7.4, 4, F, 1), ...c, porch: 0.75, focus: 9 }); cam(a + Math.max(L, vh * 0.6), { ...this.look([3.6, 3.4, 0.2], -8, 1, T ? 8 : 12, 7, F, 1), ...c, day: 0.9, porch: 1, focus: 14 }); bird(a, T ? 0.5 : 0.72, 0.62, 12, -76, -10, 14, 0.4, 0.9, 1, 1); bird(a + Math.max(L, vh), 0.2, 0.8, 16, -90, -10, 10, 0.4, 0.9, 1, 1);
      }
    });
    if (animate && this.v.length && !this.still) { this.from = { v: [...this.v], b: [...this.b], g: [...this.g] }; this.blend = 1; }
    this.track = new Track(K); this.birds = new Track(B); this.guides = new Track(G); this.forms = forms.sort((x, y) => x.s - y.s); if (this.idle) void this.embers.ready([...new Set(forms.map((f) => f.k))], this.idle); this.drawn = false;
  }
  /** For visitors who ask for less motion: one calm picture for each stop, two for the house: closed, and open when a room can be chosen. */
  private calm(s: number) { let q = this.stops[0]; for (const x of this.stops) if (s >= x.top - this.h * 0.45) q = x; return q ? q.top + (q.kind === "room" ? q.height * 0.71 : q.kind === "arrive" ? (q.height - this.h) * (s > q.top + (q.height - this.h) * 0.56 ? 0.9 : 0.4) : q.kind === "hero" || q.kind === "about" || q.kind === "open" ? 0 : Math.max(0, q.height - this.h) * 0.5) : s; }

  tick(dt: number) {
    if (!this.ready || !this.active) return; dt = Math.min(dt, 0.05);
    if (this.still) { const s = this.calm(this.goal); if (this.drawn && Math.abs(s - this.s) < 1) return; this.s = s; this.time = 2; this.embers.power = this.formAt().power; this.embers.to(this.formAt().k, true); this.apply(0); this.apply(0); this.draw(); this.drawn = true; return; }
    this.time += dt; this.s += (this.goal - this.s) * (1 - Math.exp(-dt * 9)); if (Math.abs(this.goal - this.s) < 0.05) this.s = this.goal;
    if (this.blend > 0) this.blend = Math.max(0, this.blend - dt / 1.7); this.mouse.lerp(this.aim, 1 - Math.exp(-dt * 3)); this.answer(dt);
    if (this.story && !this.story.rate && this.inked < 90) { const l = this.letters(); this.inked = l.length ? 90 : this.inked + 1; this.fresh.push(...l); }
    if (this.fresh.length && this.v.length && !this.story?.rate) { this.warmOne(); if (this.story) for (let i = 0; i < 3 && this.fresh.length; i++) this.warmOne(); }
    this.apply(dt); this.draw(); this.pace(dt);
  }
  private draw() { this.r.info.reset(); this.post.render(this.scene, this.cam, this.lens, this.time); }
  private formAt() { let f = this.forms[0] ?? { s: 0, k: "stream" as ShapeKey, power: 0 }; for (const x of this.forms) if (this.s >= x.s) f = x; return f; }
  /** If the device cannot keep up, draw fewer pixels first. Sharpness goes down a little, motion stays smooth. */
  /**
   * Keeps the scroll smooth: a slow device gets fewer pixels, and gets them back when nobody scrolls and it is quiet again. Every try that fails doubles the wait for the next one.
   * The aim is 60 pictures a second. Most frames take exactly one step of the screen, so the middle one of 45 tells how fast the screen itself is:
   * when the average is longer than that, frames are being missed. A screen that only shows 50 a second is not a slow device.
   */
  private pace(dt: number) {
    this.steps[this.frames++] = dt; this.spent += dt; if (this.frames < 45) return; const ms = (this.spent / this.frames) * 1000, step = this.steps.sort((a, b) => a - b)[22] * 1000, missed = ms > 18.4 && ms > step * 1.08; this.frames = this.spent = 0;
    if (ms > 23 || (missed && this.dpr > this.fair)) { this.calmFor = 0; if (++this.slow >= 2 && this.dpr > this.least) { if (this.raised) this.patience = Math.min(400, this.patience * 2); this.raised = false; this.sharp(Math.max(ms > 23 ? this.least : this.fair, this.dpr * 0.84)); this.slow = 0; } else if (this.slow >= 4 && this.post.rich) { this.post.rich = false; this.slow = 0; } return; }
    this.slow = 0; if (this.dpr < this.most && ms < 18.5 && !missed && ++this.calmFor >= this.patience && Math.abs(this.goal - this.s) < 1) { this.calmFor = 0; this.raised = true; this.sharp(Math.min(this.most, this.dpr / 0.84)); }
  }
  private sharp(dpr: number) { this.dpr = dpr; this.r.setPixelRatio(dpr); this.r.setSize(this.w, this.h, false); this.post.size(this.w * dpr, this.h * dpr); }

  private apply(dt: number) {
    const v = this.track.at(this.s, this.v), b = this.birds.at(this.s, this.b), g = this.guides.at(this.s, this.g); if (!v.length) return; if (this.guides.empty) g.length = 0;
    if (this.blend > 0 && this.from) { const x = this.blend, e = x * x * x * (x * (x * 6 - 15) + 10), both = v[2] < 9 && this.from.v[2] < 9 && v[8] > 0.5 && this.from.v[8] > 0.5, long = Math.abs(v[2] - this.from.v[2]) > 14; this.from.v.forEach((o, i) => { v[i] = lerp(v[i], o, e); }); if (this.from.b.length === b.length) this.from.b.forEach((o, i) => { b[i] = lerp(b[i], o, e); }); if (g.length && this.from.g.length === g.length) this.from.g.forEach((o, i) => { g[i] = lerp(g[i], o, e); }); /* from room to room: step back out of the house, then in again */ if (both) { const w = 4 * e * (1 - e); v[2] += w * 8.5; v[9] *= 1 - w * 0.5; } /* over the sunflowers, not through them */ if (long) { const w = 4 * e * (1 - e); v[1] += w * 4.6; v[4] += w * 0.8; } }
    if (this.story) { this.story.play(dt, v, b); this.house.built = this.story.built; this.grow(this.story.grown); }
    if (b.length && this.trick > 0) { const x = 1 - this.trick, e = x * x * (3 - 2 * x), w = Math.sin(x * Math.PI); b[5] += e * 360; b[6] = 0; b[7] = 1; b[1] += w * 0.07; b[2] *= 1 - w * 0.16; }
    /* the phoenix feels the pointer: it turns its breast to it, beats faster and glows */
    if (b.length && this.fond > 0.01) { const e = this.fond; b[2] *= 1 - 0.1 * e; b[3] += this.mouse.x * 16 * e; b[5] += (12 + this.mouse.y * 14) * e; b[6] *= 1 - e; b[7] = lerp(b[7], 1.25, e); }
    if (this.call.t < 2.4) { const t = this.call.t, w = THREE.MathUtils.smoothstep(t, 0, 0.4) * (1 - THREE.MathUtils.smoothstep(t, 1.3, 2.4)), c = this.call.at; if (!g.length) g.push(c.x, c.y + 0.12, c.z + 0.25, 0, 0); g[0] = lerp(g[0], c.x, w); g[1] = lerp(g[1], c.y + 0.12, w); g[2] = lerp(g[2], c.z + 0.25, w); g[3] = Math.max(g[3], w); }
    const [px, py, pz, tx, ty, tz, fov, day, open, shift, porch, hours, lamps, focus, blur, roll, dim] = v, t = this.time, c = this.cam; env.uTime.value = t; setDay(day); this.sky.tick(t);
    /* camera, with a light answer to the pointer and a breath of hand-held movement */
    const p = new THREE.Vector3(px, py, pz), at = new THREE.Vector3(tx, ty, tz), dist = p.distanceTo(at), side = new THREE.Vector3().subVectors(at, p).cross(new THREE.Vector3(0, 1, 0)).normalize(), k = this.still ? 0 : Math.min(dist, 14) * 0.022;
    p.addScaledVector(side, this.mouse.x * k * 1.7 + Math.sin(t * 0.37) * k * 0.22); p.y += -this.mouse.y * k * 0.9 + Math.sin(t * 0.51 + 1) * k * 0.16; const floor = height(p.x, p.z) + 0.5; if (p.y < floor && p.z > 2) p.y = floor;
    if (this.story) this.story.shake(p); c.position.copy(p); c.fov = fov; c.lookAt(at); c.rotateZ((roll + Math.sin(t * 0.29) * (this.still ? 0 : 0.25) + this.mouse.x * -0.5) * D); const f = this.free, ox = (f.x + f.w / 2 - 0.5) * this.w, oy = (f.y + f.h / 2 - 0.5) * this.h; c.setViewOffset(this.w, this.h, -ox * shift, -oy * shift, this.w, this.h); c.updateMatrixWorld();
    /* phoenix */
    this.bird.group.visible = b.length > 0 && b[9] > 0.02 && b[1] < 1.6 && b[0] < 1.45 && b[0] > -1.6;
    if (this.bird.group.visible) {
      const [nx, ny, d, yaw, pitch, roll, glide, power, size] = b, tv = Math.tan((fov * D) / 2); this.bird.glide = clamp(glide + 0.5 * THREE.MathUtils.smoothstep(Math.sin(t * 0.33), 0.55, 0.95), 0, 1); this.bird.power = power; this.bird.tick(dt, this.still);
      const local = new THREE.Vector3(nx * d * tv * c.aspect + Math.sin(t * 0.43) * 0.05 * d * tv, (ny + (this.bird.bob * 3.2) / d) * d * tv + Math.sin(t * 0.61) * 0.02 * d, -d), q = new THREE.Quaternion().setFromEuler(new THREE.Euler((pitch + Math.sin(t * 0.61 + 1) * 2.5) * D, (yaw + Math.sin(t * 0.43) * 4) * D, (roll + Math.sin(t * 0.43 + 0.6) * 5) * D, "YXZ")), cy = Math.atan2(p.x - at.x, p.z - at.z);
      q.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cy)); this.m4.compose(local.applyMatrix4(c.matrixWorld), q, new THREE.Vector3().setScalar(size)); this.bird.place(this.m4); this.bird.ember.value = 0.5 + env.uNight.value * 0.35 + this.trick * 0.8 + this.fond * 0.45;
    }
    const pxs = (this.h * this.dpr) / (2 * Math.tan((fov * D) / 2)), seen = this.bird.group.visible, night = env.uNight.value, away = b.length ? b[2] : 10; this.sparks.tick(this.m4, dt, seen ? 0.55 + night * 0.4 + this.trick + this.fond * 0.7 : 0, pxs, clamp(away / 7, 0.8, 3) * (b.length ? b[8] : 1));
    /* the ember pictures, and the hand that moves through them */
    const f0 = this.formAt(), E = this.embers; E.power = f0.power; if (!this.still) E.to(f0.k); const rising = f0.k === "phoenix" && this.stops.some((q) => q.kind === "sunrise" && f0.s >= q.top - this.h); if (rising && b.length) { E.at.setFromMatrixPosition(this.m4); E.size = 1.25; } else { E.at.copy(SKY); E.size = this.tall ? 3.5 : 4.1; }
    let hand: THREE.Vector3 | null = null; if (E.power > 0.1 && !rising && this.hasHand) { this.ray.setFromCamera(new THREE.Vector2(this.aim.x, -this.aim.y), c); const o = this.ray.ray, k = (E.at.z - o.origin.z) / o.direction.z; if (k > 0) hand = o.at(k, new THREE.Vector3()); } E.tick(dt, pxs, Math.sin(t * 0.32) * 0.42 + this.mouse.x * 0.25, hand);
    /* clouds, pollen, dust */
    const inside = open > 0.4 ? THREE.MathUtils.smoothstep(9 - p.z, 0, 5) : 0; this.clouds.tick(THREE.MathUtils.smoothstep(p.y, 5, 13)); this.airy.tick(lerp(1, 0.55, inside) * (1 - THREE.MathUtils.smoothstep(p.y, 14, 20) * 0.6), lerp(14, 3.2, inside), (1 - inside) * (1 - THREE.MathUtils.smoothstep(p.y, 9, 15)) * (1 - THREE.MathUtils.smoothstep(open, 0, 0.6)), pxs);
    /* the lens */
    const sun = this.lens.sun.copy(env.uSunDir.value).multiplyScalar(500).add(p).project(c), high = env.uSunDir.value.y, L = this.lens; L.focus = focus || dist; L.near = lerp(Math.min(L.focus, this.h < 500 ? 1.3 : this.free.y > 0 ? 2.6 : 5), L.focus, inside); L.blur = blur; L.far = 1 - night * 0.9; L.dim = dim; L.glow = lerp(0.115, 0.17, night) * (1 - inside * 0.4); L.rays = 0.55 * THREE.MathUtils.smoothstep(high, -0.03, 0.05) * (1 - THREE.MathUtils.smoothstep(high, 0.25, 0.6)) * (1 - night) * (1 - inside);
    this.flow += ((this.goal - this.s) / Math.max(1, this.h) * 9 - this.flow) * (dt ? 1 - Math.exp(-dt * 6) : 0); if (!this.still) { this.ink.tick(dt, this.w, this.h, this.mouse, sun, this.flow); this.veil.tick(dt, this.free.y > 0); this.burn(dt, c); }
    if (g.length) this.guide.tick(g, t, dt); else this.guide.group.visible = false;
    /* house */
    if (this.joy > 0) this.joy = Math.max(0, this.joy - dt * 0.08); this.house.update(day, clamp(open, 0, 1), hours, this.panes.now = lerp(Math.max(porch, Math.min(1, this.joy * 5)), this.panes.want, this.panes.own));
    LAMPS.forEach((r, i) => { const base = THREE.MathUtils.smoothstep(lamps - i, 0, 1), own = this.lit.get(r), want = (own === undefined ? base : own ? 1 : 0) + (this.hot === r ? 0.55 : 0); this.warmth[i] += (want - base - this.warmth[i]) * (this.still ? 1 : 1 - Math.exp(-dt * 8)); this.house.setLamp(r, clamp(base + this.warmth[i], 0, 1.5)); });
    if (open > 0.002) for (const q of this.stops) if (q.kind === "room" && isRoom(q.room)) { const x = (this.s - q.top) / q.height; if (x > -0.6 && x < 1.6 || !this.touched.has(q.room)) { this.house.play(q.room, clamp((x - 0.06) / 0.64, 0, 1), t); if (this.house.whole) this.touched.add(q.room); } }
    this.people(dt, t, c, clamp(open, 0, 1)); this.land.flowers.cull(c.position);
  }
  private readonly seen = new THREE.Vector3(); private readonly line = new THREE.Raycaster();
  /** The people: in the rooms they follow the same clock as the things there. */
  private people(dt: number, t: number, c: THREE.PerspectiveCamera, open: number) {
    const s = this.s, far = (q: Stop) => clamp((s - q.top) / Math.max(1, q.height - this.h), 0, 1), near = (q: Stop, a: number, b: number) => s > q.top - this.h * a && s < q.top + q.height + this.h * b;
    const out: Outside[] = []; let fly = 0; if (this.story) out.push({ kind: "opening", k: this.story.t }); for (const q of this.stops) { if ((q.kind === "hero" || q.kind === "sunrise" || q.kind === "about" || q.kind === "contact" || q.kind === "sky") && near(q, 0.75, 0.2) && (q.kind !== "about" || s < q.top + this.h * 0.6)) out.push({ kind: q.kind, k: far(q) }); if (q.kind === "flight" && near(q, 0.3, 0.1)) fly = clamp((s - q.top + this.h * 0.3) / q.height, 0.001, 1); }
    let hand: THREE.Ray | null = null; if (this.hasHand && !this.still) { this.line.setFromCamera(new THREE.Vector2(this.aim.x, -this.aim.y), c); hand = this.line.ray; } this.house.hand(open > 0.2 ? hand : null, dt);
    /* the loose pieces of the front hang beside the open house, and leave when the visitor goes in */
    const first = this.stops.find((q) => q.kind === "room" || q.kind === "night"), last = this.stops.findLast((q) => q.kind === "room" || q.kind === "night"); this.house.away = first && last ? THREE.MathUtils.smoothstep(s, first.top - this.h * 0.34, first.top + this.h * 0.16) * (1 - THREE.MathUtils.smoothstep(s, last.top + last.height - this.h * 1.0, last.top + last.height - this.h * 0.3)) : 0;
    this.cast.tall = this.tall; this.cast.update(this.still ? 0 : dt, t, c, open, (k) => { const q = this.stops.find((x) => x.kind === "room" && x.room === k), x = q ? (s - q.top) / q.height : 1; return { p: clamp((x - 0.06) / 0.64, 0, 1), t, u: (this.house.act[k] ?? 0) * ((this.house.force[k] ?? 1) > 0.9 ? 1 : 0.45), turn: this.house.turn[k] ?? 0 }; }, out, fly, this.bird.group.visible ? this.seen.setFromMatrixPosition(this.m4) : null, hand);
  }
  /** Embers rise from a title while it leaves. */
  private burn(dt: number, c: THREE.PerspectiveCamera) {
    const r = this.ink.leaving(); if (!r || Math.random() > dt * 60 * 0.9) return; for (let i = 0; i < 5; i++) { const v = new THREE.Vector3(((r.left + Math.random() * r.width) / this.w) * 2 - 1, 1 - ((r.top + (0.1 + Math.random() * 0.85) * r.height) / this.h) * 2, 0.5).unproject(c).sub(c.position).normalize().multiplyScalar(6.5).add(c.position); this.sparks.rise(v, 1); }
  }
  private touched = new Set<string>();
  snapshot() { const v = this.veil.mesh, u = [this.ink.group, v]; this.apply(0); for (const m of u) m.visible = false; this.draw(); this.ink.group.visible = true; return this.r.domElement.toDataURL("image/webp", 0.86); }
  get stats() { return { dpr: this.dpr, tris: this.r.info.render.triangles, calls: this.r.info.render.calls, s: this.s, textures: this.r.info.memory.textures, ms: this.spent / Math.max(1, this.frames) * 1000 }; }
  dispose() { this.active = false; this.ink.dispose(); this.post.dispose(); this.clouds.dispose(); this.embers.dispose(); this.house.dispose(); this.cast.dispose(); this.sky.dispose(); this.scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); const x = m.material as THREE.Material | undefined; x?.dispose?.(); }); this.r.dispose(); }
}
