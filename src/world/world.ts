import * as THREE from "three";
import { env, height, setDay } from "./env";
import { Guide, Sparks } from "./guide";
import { bay, House, ROOM, UP, type RoomKey } from "./house";
import { laneX, makeLand } from "./land";
import { Phoenix } from "./phoenix";
import { makeSky } from "./sky";
import { Track, type Key } from "./track";

/** gap: on narrow screens, where the title ends and where the text box begins (0 = top of the screen, 1 = bottom). */
export type Stop = { kind: string; room?: string; time?: string; top: number; height: number; gap?: [number, number] };
/** The part of the screen that is not covered by a text sheet, as fractions: left, top, width, height. */
const STRIP = 0.29;
/** What lies under the pointer. room: a room you can go into. play: the things in the room you are in. light: its lamp. */
export type Hit = { kind: "room" | "play" | "light"; room: RoomKey; at: THREE.Vector3 } | { kind: "bird" | "house" | "field" | "sky"; at: THREE.Vector3 };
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
const HELLO = [0, 0.02, 11.5, -62, -14, 16, 0, 1, 1, 1];

/* one key of the camera: position, target, field of view, day, front open, sheet shift, window light, clock, lamps */
type Cam = { p: THREE.Vector3; t: THREE.Vector3; fov: number; day: number; open: number; shift: number; porch: number; hours: number; lamps: number };
const pack = (c: Cam) => [c.p.x, c.p.y, c.p.z, c.t.x, c.t.y, c.t.z, c.fov, c.day, c.open, c.shift, c.porch, c.hours, c.lamps];

export class World {
  private r: THREE.WebGLRenderer; private scene = new THREE.Scene(); private cam = new THREE.PerspectiveCamera(36, 1, 0.08, 900); private land; private sky; private bird: Phoenix; private guide = new Guide(); private sparks = new Sparks(); private house = new House();
  private w = 1; private h = 1; private free: Free = { x: 0, y: 0, w: 1, h: 1 }; private stops: Stop[] = []; private track = new Track([]); private birds = new Track([]); private guides = new Track([]);
  private s = 0; private goal = 0; private v: number[] = []; private b: number[] = []; private g: number[] = []; private from: { v: number[]; b: number[]; g: number[] } | null = null; private blend = 0; private time = 0;
  private mouse = new THREE.Vector2(); private aim = new THREE.Vector2(); private dpr: number; private most = 1; private least = 0.7; private slow = 0; private calmFor = 0; private patience = 8; private raised = false; private frames = 0; private spent = 0; private m4 = new THREE.Matrix4(); private joy = 0; private drawn = false;
  active = true; ready = false; onReady?: () => void;

  constructor(canvas: HTMLCanvasElement, private small: boolean, private still: boolean) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance", stencil: false }); this.r.toneMapping = THREE.NoToneMapping; this.dpr = this.most = Math.min(devicePixelRatio || 1, small ? 1.6 : 1.5); this.least = Math.min(this.most, small ? 0.9 : 0.75); this.r.setPixelRatio(this.dpr); this.r.info.autoReset = true;
    this.sky = makeSky(this.r, small); this.land = makeLand(small); this.bird = new Phoenix(small); this.scene.add(this.house.group, this.land.group, this.sky.mesh, this.bird.group, this.sparks.points, this.guide.group); this.scene.matrixWorldAutoUpdate = true;
  }
  async load() {
    /* Heavy work waits for a quiet moment, and never happens while the opening plays. */
    const idle = () => new Promise<void>((ok) => { const ask = () => (document.documentElement.classList.contains("opening-on") ? setTimeout(ask, 100) : "requestIdleCallback" in window ? requestIdleCallback(() => ok(), { timeout: 400 }) : setTimeout(ok, 30)); ask(); });
    const all = this.house.load(this.r, this.small, idle); await Promise.race([all, new Promise<void>((ok) => { const t = setInterval(() => { if (this.house.ready) { clearInterval(t); ok(); } }, 30); })]);
    this.apply(0); try { await this.r.compileAsync(this.scene, this.cam); } catch { /* older browsers compile on first draw */ }
    this.ready = true; this.drawn = false; this.onReady?.();
    all.then(async () => { await idle(); if (!this.still) this.warm(); }).catch((e) => console.error(e));
  }
  /**
   * The first drawing of a thing is slow. So every part of the open house is drawn once in advance: one part per frame, very small, in the
   * corner of the frame that the normal picture then covers. (Not in a separate render target: three.js would build all shaders a second time.)
   */
  private warm() { this.fresh = []; this.house.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) this.fresh.push(o as THREE.Mesh); }); }
  private fresh: THREE.Mesh[] = [];
  private warmOne() {
    const o = this.fresh.pop()!, c = this.cam.clone(), r = this.r; this.house.update(this.v[7], 1, 8, 0); c.clearViewOffset(); c.position.set(0, 3.5, 20); c.lookAt(0, 3, 0); c.updateMatrixWorld(); c.layers.set(5); o.layers.enable(5); const culled = o.frustumCulled; o.frustumCulled = false;
    r.setViewport(0, 0, 8, 8); r.render(this.scene, c); r.setViewport(0, 0, this.w, this.h); o.layers.disable(5); o.frustumCulled = culled;
  }

  resize(w: number, h: number, free: Free) { this.w = w; this.h = h; this.free = free; this.r.setSize(w, h, false); this.cam.aspect = w / h; this.drawn = false; }
  point(x: number, y: number) { this.aim.set(x, y); }
  scroll(s: number, now = false) { this.goal = s; if (now) this.s = s; }
  /** Called after a message is sent: every window lights up. */
  celebrate() { this.joy = 1; }
  /** A jump to another part of the page: the camera flies there from where it is now. */
  fly() { if (this.v.length && !this.still) { this.from = { v: [...this.v], b: [...this.b], g: [...this.g] }; this.blend = 1; } this.drawn = false; }

  /* ---------- the opening: the phoenix waits where it is in the logo, then flies to its place ---------- */
  private hello = 0; private waiting = false;
  get flying() { return this.blend > 0.12; }
  hold() { this.hello = 1; this.waiting = true; }
  release() { this.waiting = false; }

  /* ---------- everything answers a click ---------- */
  private ray = new THREE.Raycaster(); private trick = 0; private call = { at: new THREE.Vector3(), t: 9 }; private lit = new Map<RoomKey, boolean>(); private turned = new Set<RoomKey>(); private warmth = new Float32Array(8); private hot: RoomKey | null = null; private panes = { want: 1, left: 0, own: 0, now: 0 };
  /** The room the visitor is in right now, or null when the whole house is in view. */
  private get inside(): RoomKey | null { const m = this.s, q = this.stops.find((x) => x.kind === "room" && m >= x.top + x.height * 0.12 && m < x.top + x.height * 0.93); return q && isRoom(q.room) ? q.room : null; }
  /** x and y run from -1 to 1, y downward. */
  pick(x: number, y: number): Hit | null {
    if (!this.ready || !this.active || !this.v.length) return null; const c = this.cam, tv = Math.tan((this.v[6] * D) / 2), open = this.v[8];
    if (this.bird.group.visible) { const at = new THREE.Vector3().setFromMatrixPosition(this.m4), n = at.clone().project(c); if (Math.hypot((x - n.x) * c.aspect, -y - n.y) < Math.max(0.07, (0.66 * this.b[8]) / (this.b[2] * tv))) return { kind: "bird", at }; }
    this.ray.setFromCamera(new THREE.Vector2(x, -y), c); const o = this.ray.ray.origin, hit = new THREE.Vector3(), out = new THREE.Vector3();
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
  hover(h: Hit | null) { this.hot = h?.kind === "room" ? h.room : null; }
  tap(x: number, y: number) {
    const h = this.pick(x, y); if (!h || this.still) return h; const far = h.at.distanceTo(this.cam.position), big = clamp(far / 5, 0.55, 6);
    if (h.kind === "bird" || h.kind === "sky") { this.greet(); return h; }
    if (h.kind === "field") { this.land.flowers.uniforms.uPoke.value.set(h.at.x, h.at.z, 0, 1); this.sparks.burst(h.at.setY(h.at.y + 1), 14, big); return h; }
    if (h.kind === "house") { this.panes.want = this.panes.now > 0.5 ? 0 : 1; this.panes.left = 14; this.sparks.burst(h.at, 18, big); return h; }
    if (h.kind === "room") return h;
    if (h.kind === "light") this.light(h.room, h.at); else if (h.kind === "play") this.play(h.room, h.at); return h;
  }
  /** The phoenix rolls over once and throws sparks. */
  greet() { if (this.trick > 0.35 || this.still) return; this.trick = 1; if (this.bird.group.visible) this.sparks.burst(new THREE.Vector3().setFromMatrixPosition(this.m4), 30, clamp(this.b[2] / 6, 0.7, 3)); }
  /** The feather flies to the thing, and it moves. */
  play(room: RoomKey, at?: THREE.Vector3) {
    if (this.still) return; const p = at ?? new THREE.Vector3(...ROOM[room].focus); this.call.at.copy(p); this.call.t = 0; this.sparks.burst(p, 16, 0.55);
    if (SWITCH.includes(room)) { if (!this.turned.delete(room)) this.turned.add(room); } else if ((this.house.act[room] ?? 1) > 0.55) this.house.act[room] = 0.001;
  }
  light(room: RoomKey, at?: THREE.Vector3) { const i = LAMPS.indexOf(room), on = this.lit.get(room) ?? this.v[12] - i > 0.5; this.lit.set(room, !on); if (at) { this.call.at.copy(at); this.call.t = 0; this.sparks.burst(at, 16, 0.55); } }
  /** Moves everything a click has started. */
  private answer(dt: number) {
    if (this.trick > 0) this.trick = Math.max(0, this.trick - dt / 1.35); if (this.hello > 0 && !this.waiting) this.hello = Math.max(0, this.hello - dt / 2.3); this.call.t += dt;
    this.panes.left = Math.max(0, this.panes.left - dt); this.panes.own += ((this.panes.left > 0 ? 1 : 0) - this.panes.own) * (1 - Math.exp(-dt * 7));
    const poke = this.land.flowers.uniforms.uPoke.value; if (poke.w > 0 && (poke.z += dt) > 5) poke.w = 0; const now = this.inside;
    for (const k of ROOMS) { const a = this.house.act[k]; if (a !== undefined) { if (a >= 1) delete this.house.act[k]; else this.house.act[k] = Math.min(1, a + dt / 1.5); } const w = this.turned.has(k) ? 1 : 0, t = this.house.turn[k] ?? 0; if (Math.abs(w - t) > 0.0005) this.house.turn[k] = t + (w - t) * (1 - Math.exp(-dt * 5.5)); else if (t !== w) this.house.turn[k] = w; if (now && now !== k) { this.turned.delete(k); this.lit.delete(k); } }
  }

  private get tall() { return this.w / this.h < 0.85 || this.w < 860; }
  private look(at: [number, number, number], az: number, el: number, wide: number, high: number, fov: number, shift: number) {
    const fw = lerp(1, this.free.w, shift), fh = lerp(1, this.free.h, shift), tv = Math.tan((fov * D) / 2), th = tv * (this.w / this.h), d = Math.max(wide / (2 * th * fw), high / (2 * tv * fh)), t = new THREE.Vector3(...at);
    return { p: new THREE.Vector3(Math.sin(az * D) * Math.cos(el * D), Math.sin(el * D), Math.cos(az * D) * Math.cos(el * D)).multiplyScalar(d).add(t), t };
  }
  setStops(stops: Stop[], vh: number, animate: boolean) {
    this.stops = stops; const K: Key[] = [], B: Key[] = [], G: Key[] = [], T = this.tall, F = T ? 48 : 36;
    const cam = (s: number, c: Partial<Cam> & { p: THREE.Vector3; t: THREE.Vector3 }) => K.push({ s, v: pack({ fov: F, day: 0, open: 0, shift: 0, porch: 0, hours: 6, lamps: 0, ...c }) });
    /* phoenix: screen x, screen y, distance, heading, pitch, roll, glide, power, size, how visible */
    const bird = (s: number, ...v: number[]) => B.push({ s, v }); const drop = (s: number, x: number, y: number, z: number, on: number, rest = 0) => G.push({ s, v: [x, y, z, on, rest] });
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), eye = (z: number, up: number, dx = 0) => V(laneX(z) + dx, height(laneX(z) + dx, z) + up, z);
    /* on narrow screens the bird stays in the free strip between the title and the text box, and moves away when that strip is low */
    const lying = this.w < 860 && this.w / this.h > 1.3, side = (x: number) => (lying ? 0.62 : x), strip = (q: Stop, y: number, d: number) => { if (lying) return [0.1, d]; if (!q.gap || q.gap[1] - q.gap[0] < 0.05) return [y, d]; const room = Math.min(q.gap[1], 1) - q.gap[0]; return [1 - q.gap[0] - Math.min(q.gap[1], 1), clamp((d * STRIP) / room, d, d * 2.2)]; };
    stops.forEach((q, i) => {
      const a = q.top, L = Math.max(1, q.height - (q.kind === "room" ? 0 : vh)), prev = stops[i - 1], next = stops[i + 1];
      if (q.kind === "hero") {
        cam(a, { p: eye(66, 1.85), t: V(0, T ? 3.2 : 3.9, 0), porch: 0.35 }); cam(a + L, { p: eye(59, 2.05), t: V(0, 3.4, 0), day: 0.02, hours: 6.3, porch: 0.3 });
        if (T) { const [y, d] = strip(q, 0.13, 7.6); bird(a, side(0.08), y, d, -58, -13, 16, 0.1, 0.85, 1, 1); bird(a + L, 0.2, 0.1, 9, -120, -8, -14, 0.1, 1, 1, 1); } else { bird(a, 0.4, 0.2, 5.4, -60, -13, 16, 0.1, 0.85, 1, 1); bird(a + L, 0.36, 0.3, 8, -115, -9, -16, 0.1, 1, 1, 1); }
      }
      if (q.kind === "flight") {
        cam(a + L * 0.35, { p: eye(47, 2.35), t: V(0, 3.2, 0), day: 0.04, hours: 6.5, porch: 0.25 }); cam(a + L * 0.7, { p: eye(33, 2.7), t: V(0, 3.1, 0), day: 0.06, hours: 6.8, porch: 0.15 }); cam(a + L, { p: eye(24, 3.0), t: V(0, 3.15, 0), day: 0.08, hours: 7, porch: 0.05 });
        bird(a + L * 0.4, T ? 0.25 : 0.42, 0.42, 15, -176, -6, 6, 0.2, 1, 1, 1); bird(a + L * 0.8, 0.3, 0.6, 24, -190, -12, -10, 0.3, 1, 1, 1); bird(a + L, 0.36, 0.86, 30, -200, -16, -12, 0.3, 1, 1, 1);
      }
      if (q.kind === "arrive") {
        const o = this.look([0, T ? 3.3 : 3.5, 0], 0, 3, T ? 15.5 : 17, T ? 13 : 12.6, F, 0); cam(a + L * 0.16, { ...o, day: 0.09, hours: 7 }); cam(a + L * 0.72, { ...this.look([0, T ? 2.9 : 2.75, -0.6], 4, 4, T ? 15.2 : 15.8, T ? 11 : 9.6, F, T ? 0 : 0.35), day: 0.1, open: 1, shift: T ? 0 : 0.35, hours: 7 });
        cam(a + L * 0.32, { ...o, day: 0.09, hours: 7, open: 0.02 }); bird(a + L * 0.2, 0.5, 1.7, 34, -200, -20, -10, 0.3, 1, 1, 0); drop(a - vh * 0.4, 1.6, 10.5, 5, 0); drop(a, 1.6, 9.2, 5, 1); drop(a + L * 0.6, 0.4, 6.0, 3.6, 1);
      }
      if (q.kind === "room" && isRoom(q.room)) {
        const R = ROOM[q.room], hours = hoursOf(q.time), day = dayAt(hours), lamps = hours > 19 ? 2 : hours > 16.2 ? 1 : 0, x = bay(R.i), y = R.up * UP, base = { day, open: 1, shift: 1, hours, lamps }, nh = next?.kind === "room" ? hoursOf(next.time) : Math.min(21, hours + 0.4), mid = lerp(hours, nh, 0.35), late = { ...base, hours: mid, day: dayAt(mid) };
        const wide = (az: number) => this.look([x, y + 1.24, -1.5], az, 3.5, T ? 3.3 : 3.75, 2.8, F, 1), k = T ? 0.86 : 1;
        cam(a + L * 0.06, { ...wide(-R.az * 0.5), ...base }); cam(a + L * 0.36, { ...this.look(R.focus, R.az, R.el, R.near * k, R.near * 0.72, F, 1), ...base }); cam(a + L * 0.72, { ...this.look([R.focus[0], R.focus[1] - 0.02, R.focus[2]], -R.az * 0.55, R.el * 0.85, R.near * k * 1.12, R.near * 0.8, F, 1), ...base }); cam(a + L * 0.95, { ...wide(R.az * 0.35), ...late });
        const [fx, fy, fz] = R.focus, side = R.i === 1 ? -1 : 1; drop(a + L * 0.05, x - side * 0.4, y + 2.0, 0.2, 1); drop(a + L * 0.26, fx + side * R.near * 0.27, fy + R.near * 0.21, fz + 0.3, 1, 0.5); drop(a + L * 0.7, fx + side * R.near * 0.3, fy + R.near * 0.2, fz + 0.3, 1, 0.5); drop(a + L * 0.95, x + side * 0.5, y + 1.9, 0.7, 1);
        if (!prev || prev.kind !== "arrive" && prev.kind !== "room") bird(a, 0.5, 1.7, 34, -200, 0, 0, 0.3, 1, 1, 0);
      }
      if (q.kind === "night") {
        const e = { day: 1, open: 1, shift: 1 }; cam(a + vh * 0.1, { ...this.look([0, 3.0, -0.6], -5, 2, T ? 15 : 15.6, 8.8, F, 1), ...e, hours: 21, lamps: 2 }); cam(a + L * 0.55, { ...this.look([0, 3.9, -0.6], 7, 1.5, T ? 16 : 18.5, 12, F, 1), ...e, hours: 21.4, lamps: 7 }); cam(a + L, { ...this.look([0, 5.0, -0.6], 14, 0.5, T ? 17.5 : 23, 15, F, 1), ...e, hours: 21.8, lamps: 8 });
        drop(a, 0, 8.5, 2, 0); bird(a, 1.5, 0.75, 26, -96, -4, 14, 0.7, 0.8, 1.6, 1); bird(a + L * 0.5, T ? 0.5 : 0.62, T ? 0.72 : 0.62, 24, -92, -4, 10, 0.75, 0.7, 1.6, 1); bird(a + L, T ? -0.1 : 0.16, 0.74, 22, -84, -6, 8, 0.7, 0.8, 1.6, 1);
      }
      if (q.kind === "sunrise") {
        const c = { open: 0, shift: 0 }; cam(a - vh, { p: eye(46, 1.45, 0.4), t: V(0, 4.4, 0), ...c, day: 1.16, hours: 29.1, porch: 0.9, lamps: 0 }); cam(a + L * 0.5, { p: eye(50, 1.75), t: V(0, 5.4, 0), ...c, day: 1.3, hours: 29.8, porch: 0.6 }); cam(a + Math.max(L, vh * 0.4), { p: eye(54, 2.1), t: V(0, 6.0, 0), ...c, day: 1.4, hours: 30.2, porch: 0.4 });
        const [uy, ud] = T ? strip(q, 0.12, 6.2) : [0.5, 6.2], u = [T ? side(0.1) : 0.5, uy]; bird(a - vh, u[0] + 0.25, -0.9, 7.5, -42, -34, 10, 0, 1, 1, 1); bird(a, u[0] + 0.1, -0.1, 6.8, -48, -30, 14, 0, 1, 1, 1); bird(a + Math.max(L, vh * 0.4), u[0], u[1], ud, -58, -20, 18, 0.1, 0.9, 1, 1);
      }
      if (q.kind === "about") {
        const c = { open: 0, shift: 0, day: 0.72, hours: 17, porch: 0.15 }; cam(a, { p: V(T ? -13 : -19, height(-19, 21) + 2.6, 21), t: V(T ? 0.5 : -1.2, T ? 4.6 : 4.9, 0), ...c }); cam(a + Math.max(L, vh), { p: V(-13, height(-13, 24) + 4.4, 24), t: V(T ? 1 : -1.5, 4.0, 0), ...c, day: 0.8, hours: 18, porch: 0.7 });
        const [by, bd] = T ? strip(q, 0.05, 9.5) : [0.5, 9.5]; bird(a, T ? side(0.2) : 0.66, by, bd, 62, -10, -14, 0.35, 0.8, 1, 1); bird(a + Math.max(L, vh), 0.7, 0.7, 14, 80, -10, -8, 0.5, 0.8, 1, 1);
      }
      if (q.kind === "open") {
        const c = { day: 0.3, hours: 10, shift: T ? 0.6 : 0.75 }; cam(a, { ...this.look([0, T ? 5.1 : 4.7, 0], -9, 3, T ? 15 : 18.5, 12.5, F, 0.75), ...c, open: 0.35 }); cam(a + Math.max(L * 0.8, vh * 0.7), { ...this.look([0, T ? 5.6 : 4.3, -0.6], 3, 3, T ? 14.6 : 15.4, 8.2, F, T ? 0.6 : 1), ...c, shift: T ? 0.6 : 1, open: 1 }); bird(a, 0.75, 0.72, 17, 70, -6, -10, 0.4, 0.9, 1, 1); bird(a + vh, 1.6, 0.9, 20, 70, -6, -10, 0.4, 0.9, 1, 1); drop(a, 0, 9, 4, 0); drop(a + L, 0, 7, 3, 1);
      }
      if (q.kind === "contact") {
        const c = { open: 0, shift: 1, day: 0.8, hours: 18.3 }; cam(a, { ...this.look([5.0, 1.75, 0.2], -16, 2, T ? 4.6 : 6.4, 3.9, F, 1), ...c, porch: 0.75 }); cam(a + Math.max(L, vh * 0.6), { ...this.look([4.6, 2.3, 0.2], -8, 3, T ? 6 : 8, 5.4, F, 1), ...c, day: 0.85, porch: 1 }); bird(a, 1.6, 0.8, 9, -80, -6, 10, 0.5, 0.8, 1, 0);
      }
      if (q.kind === "end") { /* the last scene holds */ }
    });
    if (animate && this.v.length && !this.still) { this.from = { v: [...this.v], b: [...this.b], g: [...this.g] }; this.blend = 1; }
    this.track = new Track(K); this.birds = new Track(B); this.guides = new Track(G); this.drawn = false;
  }
  /** For visitors who ask for less motion: one calm picture for each stop. */
  private calm(s: number) { let q = this.stops[0]; for (const x of this.stops) if (s >= x.top - this.h * 0.45) q = x; return q ? q.top + (q.kind === "room" ? q.height * 0.71 : q.kind === "arrive" ? (q.height - this.h) * 0.75 : q.kind === "hero" ? 0 : Math.max(0, q.height - this.h) * 0.5) : s; }

  tick(dt: number) {
    if (!this.ready || !this.active) return; dt = Math.min(dt, 0.05);
    if (this.still) { const s = this.calm(this.goal); if (this.drawn && Math.abs(s - this.s) < 1) return; this.s = s; this.time = 2; this.apply(0); this.r.render(this.scene, this.cam); this.drawn = true; return; }
    this.time += dt; this.s += (this.goal - this.s) * (1 - Math.exp(-dt * 9)); if (Math.abs(this.goal - this.s) < 0.05) this.s = this.goal;
    if (this.blend > 0) this.blend = Math.max(0, this.blend - dt / 1.7); this.mouse.lerp(this.aim, 1 - Math.exp(-dt * 3)); this.answer(dt);
    if (this.fresh.length && this.v.length) this.warmOne();
    this.apply(dt); this.r.render(this.scene, this.cam); this.pace(dt);
  }
  /** If the device cannot keep up, draw fewer pixels first. Sharpness goes down a little, motion stays smooth. */
  /** Keeps the scroll smooth: a slow device gets fewer pixels, and gets them back when it is quiet again. Every try that fails doubles the wait for the next one. */
  private pace(dt: number) {
    this.frames++; this.spent += dt; if (this.frames < 45) return; const ms = (this.spent / this.frames) * 1000; this.frames = this.spent = 0;
    if (ms > 23) { this.calmFor = 0; if (++this.slow >= 2 && this.dpr > this.least) { if (this.raised) this.patience = Math.min(400, this.patience * 2); this.raised = false; this.sharp(Math.max(this.least, this.dpr * 0.84)); this.slow = 0; } return; }
    this.slow = 0; if (this.dpr < this.most && ms < 18.5 && ++this.calmFor >= this.patience) { this.calmFor = 0; this.raised = true; this.sharp(Math.min(this.most, this.dpr / 0.84)); } else if (this.raised && this.calmFor > 6) this.raised = false;
  }
  private sharp(dpr: number) { this.dpr = dpr; this.r.setPixelRatio(dpr); this.r.setSize(this.w, this.h, false); }

  private apply(dt: number) {
    const v = this.track.at(this.s, this.v), b = this.birds.at(this.s, this.b), g = this.guides.at(this.s, this.g); if (!v.length) return; if (this.guides.empty) g.length = 0;
    if (this.blend > 0 && this.from) { const x = this.blend, e = x * x * x * (x * (x * 6 - 15) + 10), both = v[2] < 9 && this.from.v[2] < 9 && v[8] > 0.5 && this.from.v[8] > 0.5, long = Math.abs(v[2] - this.from.v[2]) > 14; this.from.v.forEach((o, i) => { v[i] = lerp(v[i], o, e); }); if (this.from.b.length === b.length) this.from.b.forEach((o, i) => { b[i] = lerp(b[i], o, e); }); if (g.length && this.from.g.length === g.length) this.from.g.forEach((o, i) => { g[i] = lerp(g[i], o, e); }); /* from room to room: step back out of the house, then in again */ if (both) { const w = 4 * e * (1 - e); v[2] += w * 8.5; v[9] *= 1 - w * 0.5; } /* over the sunflowers, not through them */ if (long) { const w = 4 * e * (1 - e); v[1] += w * 4.6; v[4] += w * 0.8; } }
    if (b.length && this.hello > 0) { const x = this.hello, e = x * x * (3 - 2 * x); HELLO.forEach((o, i) => { b[i] = lerp(b[i], o, e); }); const w = Math.sin(x * Math.PI); b[0] += w * 0.16; b[1] -= w * 0.2; b[2] = Math.max(3.9, b[2] - w * 4.5); b[5] += w * 26; }
    if (b.length && this.trick > 0) { const x = 1 - this.trick, e = x * x * (3 - 2 * x), w = Math.sin(x * Math.PI); b[5] += e * 360; b[6] = 0; b[7] = 1; b[1] += w * 0.07; b[2] *= 1 - w * 0.16; }
    if (this.call.t < 2.4) { const t = this.call.t, w = THREE.MathUtils.smoothstep(t, 0, 0.4) * (1 - THREE.MathUtils.smoothstep(t, 1.3, 2.4)), c = this.call.at; if (!g.length) g.push(c.x, c.y + 0.12, c.z + 0.25, 0, 0); g[0] = lerp(g[0], c.x, w); g[1] = lerp(g[1], c.y + 0.12, w); g[2] = lerp(g[2], c.z + 0.25, w); g[3] = Math.max(g[3], w); }
    const [px, py, pz, tx, ty, tz, fov, day, open, shift, porch, hours, lamps] = v, t = this.time, c = this.cam; env.uTime.value = t; setDay(day); this.sky.tick(t);
    /* camera, with a light answer to the pointer and a breath of hand-held movement */
    const p = new THREE.Vector3(px, py, pz), at = new THREE.Vector3(tx, ty, tz), dist = p.distanceTo(at), side = new THREE.Vector3().subVectors(at, p).cross(new THREE.Vector3(0, 1, 0)).normalize(), k = this.still ? 0 : Math.min(dist, 14) * 0.022;
    p.addScaledVector(side, this.mouse.x * k * 1.7 + Math.sin(t * 0.37) * k * 0.22); p.y += -this.mouse.y * k * 0.9 + Math.sin(t * 0.51 + 1) * k * 0.16; const floor = height(p.x, p.z) + 0.5; if (p.y < floor && p.z > 2) p.y = floor;
    c.position.copy(p); c.fov = fov; c.lookAt(at); const f = this.free, ox = (f.x + f.w / 2 - 0.5) * this.w, oy = (f.y + f.h / 2 - 0.5) * this.h; c.setViewOffset(this.w, this.h, -ox * shift, -oy * shift, this.w, this.h); c.updateMatrixWorld();
    /* phoenix */
    this.bird.group.visible = b.length > 0 && b[9] > 0.02 && b[1] < 1.6 && b[0] < 1.45 && b[0] > -1.6;
    if (this.bird.group.visible) {
      const [nx, ny, d, yaw, pitch, roll, glide, power, size] = b, tv = Math.tan((fov * D) / 2); this.bird.glide = clamp(glide + 0.5 * THREE.MathUtils.smoothstep(Math.sin(t * 0.33), 0.55, 0.95), 0, 1); this.bird.power = power; this.bird.tick(dt, this.still);
      const local = new THREE.Vector3(nx * d * tv * c.aspect + Math.sin(t * 0.43) * 0.05 * d * tv, (ny + (this.bird.bob * 3.2) / d) * d * tv + Math.sin(t * 0.61) * 0.02 * d, -d), q = new THREE.Quaternion().setFromEuler(new THREE.Euler((pitch + Math.sin(t * 0.61 + 1) * 2.5) * D, (yaw + Math.sin(t * 0.43) * 4) * D, (roll + Math.sin(t * 0.43 + 0.6) * 5) * D, "YXZ")), cy = Math.atan2(p.x - at.x, p.z - at.z);
      q.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cy)); this.m4.compose(local.applyMatrix4(c.matrixWorld), q, new THREE.Vector3().setScalar(size)); this.bird.place(this.m4); this.bird.ember.value = 0.03 + env.uNight.value * 0.34;
    }
    (this.sparks.points.material as THREE.ShaderMaterial).uniforms.uPx.value = (this.h * this.dpr) / (2 * Math.tan((fov * D) / 2)); this.sparks.tick(this.m4, dt, this.bird.group.visible ? 0.5 + env.uNight.value * 0.5 : 0);
    if (g.length) this.guide.tick(g, t, dt); else this.guide.group.visible = false;
    /* house */
    if (this.joy > 0) this.joy = Math.max(0, this.joy - dt * 0.08); this.house.update(day, clamp(open, 0, 1), hours, this.panes.now = lerp(Math.max(porch, Math.min(1, this.joy * 5)), this.panes.want, this.panes.own));
    LAMPS.forEach((r, i) => { const base = THREE.MathUtils.smoothstep(lamps - i, 0, 1), own = this.lit.get(r), want = (own === undefined ? base : own ? 1 : 0) + (this.hot === r ? 0.55 : 0); this.warmth[i] += (want - base - this.warmth[i]) * (this.still ? 1 : 1 - Math.exp(-dt * 8)); this.house.setLamp(r, clamp(base + this.warmth[i], 0, 1.5)); });
    if (open > 0.002) for (const q of this.stops) if (q.kind === "room" && isRoom(q.room)) { const x = (this.s - q.top) / q.height; if (x > -0.6 && x < 1.6 || !this.touched.has(q.room)) { this.house.play(q.room, clamp((x - 0.08) / 0.76, 0, 1), t); if (this.house.whole) this.touched.add(q.room); } }
    this.land.flowers.cull(c.position);
  }
  private touched = new Set<string>();
  snapshot() { this.apply(0); this.r.render(this.scene, this.cam); return this.r.domElement.toDataURL("image/webp", 0.86); }
  get stats() { return { dpr: this.dpr, tris: this.r.info.render.triangles, calls: this.r.info.render.calls, s: this.s, textures: this.r.info.memory.textures, ms: this.spent / Math.max(1, this.frames) * 1000 }; }
  dispose() { this.active = false; this.house.dispose(); this.sky.dispose(); this.scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); const x = m.material as THREE.Material | undefined; x?.dispose?.(); }); this.r.dispose(); }
}
