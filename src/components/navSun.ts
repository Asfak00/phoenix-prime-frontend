import gsap from "gsap";

/**
 * The marker of the menu: the small sun of the logo, with real weight. It lies on the letters of the page you are on and presses them down.
 * It jumps in an arc to the word you point at, lands, bounces and rolls to rest, and the letters give way like the keys of a piano.
 * Everything is a small simulation (gravity, bounce, springs that pull on their neighbours). It sleeps as soon as nothing moves any more.
 */
type Key = { el: HTMLElement; x: number; top: number; y: number; v: number; near: number; lit: number };
type Spot = { el: HTMLElement; keys: Key[]; from: number; to: number; mid: number; solid: boolean };
type Bit = { x: number; y: number; vx: number; vy: number; t: number; life: number; r: number };
const LATIN = /^[\u0000-\u024F\u1E00-\u1EFF\u2000-\u206F\u20A0-\u20CF\u2122]*$/;
/** The pieces of a menu word that can move: letters, or whole words for scripts that join their letters. */
export const pieces = (t: string) => (LATIN.test(t) ? [...t] : t.split(/(\s+)/)).filter(Boolean);

export class NavSun {
  private spots: Spot[] = []; private bits: Bit[] = []; private ctx: CanvasRenderingContext2D; private w = 1; private h = 1; private k = 1; private dpr = 1;
  private x = 0; private y = -40; private vx = 0; private vy = 0; private ground = false; private squash = 0; private sv = 0; private turn = 0; private at: Spot | null = null; private next: Spot | null = null; private home: Spot | null = null;
  private awake = false; private rest = 0; private born = false; private px = -1e4; private push = 0; private wasY = 0; private late = 0; private strong = false; private last = 0;
  constructor(private box: HTMLElement, private canvas: HTMLCanvasElement, private calm: boolean) { this.ctx = canvas.getContext("2d")!; this.wasY = scrollY; }

  /** Reads where every word and letter stands. Called when the size, the font or the menu changes. */
  measure() {
    const r = this.canvas.getBoundingClientRect(); if (!r.width) return; this.w = r.width; this.h = r.height; this.dpr = Math.min(2, devicePixelRatio || 1); const W = Math.round(this.w * this.dpr), H = Math.round(this.h * this.dpr); if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H; }
    const pen = document.createElement("canvas").getContext("2d")!, was = this.at?.el, wasHome = this.home?.el, old = new Map(this.spots.flatMap((s) => s.keys.map((k) => [k.el, k] as const)));
    this.spots = [...this.box.querySelectorAll<HTMLElement>("[data-spot]")].filter((e) => e.offsetWidth).map((el) => {
      const solid = el.dataset.spot === "solid", keys: Key[] = [];
      if (solid) { const b = el.getBoundingClientRect(), o = old.get(el); keys.push({ el, x: b.left - r.left + b.width / 2, top: b.top - r.top - (o?.y ?? 0), y: o?.y ?? 0, v: 0, near: 0, lit: 0 }); return { el, keys, from: b.left - r.left + 16, to: b.right - r.left - 16, mid: b.left - r.left + b.width / 2, solid }; }
      const css = getComputedStyle(el); pen.font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`; const m = pen.measureText("H"), up = m.fontBoundingBoxAscent, tall = up + m.fontBoundingBoxDescent, base = el.getBoundingClientRect();
      for (const e of el.querySelectorAll<HTMLElement>(".key")) { const o = old.get(e), g = pen.measureText(e.textContent!.trim() || "x"), left = base.left - r.left + e.offsetLeft, line = base.top - r.top + e.offsetTop + (e.offsetHeight - tall) / 2 + up; keys.push({ el: e, x: left + e.offsetWidth / 2, top: line - g.actualBoundingBoxAscent, y: o?.y ?? 0, v: o?.v ?? 0, near: 0, lit: o?.lit ?? 0 }); }
      const a = keys[0], z = keys[keys.length - 1]; return { el, keys, from: a?.x ?? 0, to: z?.x ?? 0, mid: a ? (a.x + z.x) / 2 : 0, solid };
    }).filter((s) => s.keys.length);
    this.k = this.spots[0] && !this.spots[0].solid ? Math.min(2.1, Math.max(1, parseFloat(getComputedStyle(this.spots[0].el).fontSize) / 17)) : 1;
    this.at = this.spots.find((s) => s.el === was) ?? null; this.home = this.spots.find((s) => s.el === wasHome) ?? null; if (this.at && this.ground) { this.x = Math.min(this.at.to, Math.max(this.at.from, this.at.mid)); this.y = this.floor(this.at, this.x) - this.size; } this.wake();
  }
  private get size() { return 6.6 * this.k; }
  /** The height of the letters under the sun. It rolls over them, a tall letter is a small hill. */
  private floor(s: Spot, x: number) { if (s.solid) return s.keys[0].top + s.keys[0].y; let sum = 0, all = 1e-6; for (const k of s.keys) { const d = (k.x - x) / (5.5 * this.k), w = Math.exp(-d * d); sum += w * (k.top + k.y); all += w; } return sum / all; }

  /** The word of the page that is open. */
  setHome(el: HTMLElement | null) { this.home = this.spots.find((s) => s.el === el) ?? null; this.go(el); }
  /** Jump to a word. Without a word: back home. */
  go(el: HTMLElement | null, strong = false) {
    const s = this.spots.find((q) => q.el === el) ?? this.home; if (!s) { this.at = null; this.draw(); return; } this.strong = strong; if (this.calm) { this.born = true; this.at = s; this.x = s.mid; this.ground = true; this.settle(); return; }
    if (!this.born) { this.at = s; this.next = null; return; } if (s === this.at && !strong) { this.next = null; return; } this.next = s; this.wake();
  }
  /** Falls from above onto its word. */
  drop() { if (this.born || this.calm || !this.at) return; this.born = true; this.x = this.at.mid - 34 * this.k; this.y = -30 * this.k; this.vx = 70 * this.k; this.vy = 60; this.ground = false; this.wake(); }
  again() { this.born = false; this.y = -60; }
  pointer(x: number | null) { const r = x === null ? 0 : this.canvas.getBoundingClientRect().left; this.px = x === null ? -1e4 : x - r; this.wake(); }
  scroll(y: number) { const d = y - this.wasY; this.wasY = y; if (this.calm || !this.born || Math.abs(d) < 2) return; this.push += Math.max(-1, Math.min(1, d / 60)) * 0.5; if (Math.abs(this.push) > 0.05) this.wake(); }

  private leap(s: Spot) {
    const g = 1150 * this.k, land = this.floor(s, s.mid) - this.size, top = Math.max(this.size * 1.3, Math.min(this.y, land) - (this.strong ? 30 : 17) * this.k - Math.min(12, Math.abs(s.mid - this.x) * 0.03) * this.k), up = Math.max(6, this.y - top), down = Math.max(6, land - top), t = Math.sqrt((2 * up) / g) + Math.sqrt((2 * down) / g);
    this.kick(this.at, this.x, 95); this.vy = -Math.sqrt(2 * g * up); this.vx = (s.mid - this.x) / t; this.ground = false; this.sv = -9; this.at = s; this.next = null; this.spray(5, 0.5);
  }
  private kick(s: Spot | null, x: number, v: number) { if (!s) return; for (const k of s.keys) { const d = s.solid ? 0 : (k.x - x) / (13 * this.k); k.v += v * Math.exp(-d * d) * (s.solid ? 0.55 : 1); } }
  private spray(n: number, force: number) { for (let i = 0; i < n && this.bits.length < 90; i++) { const a = -Math.PI * (0.08 + Math.random() * 0.84), f = (40 + Math.random() * 130) * force * this.k; this.bits.push({ x: this.x, y: this.y + this.size * 0.7, vx: Math.cos(a) * f + this.vx * 0.15, vy: Math.sin(a) * f, t: 0, life: 0.35 + Math.random() * 0.55, r: (0.7 + Math.random() * 1.2) * this.k }); } }
  private wake() { this.rest = 0; if (this.awake || !this.spots.length) return; this.awake = true; this.last = 0; gsap.ticker.add(this.tick); }
  private sleep() { this.awake = false; gsap.ticker.remove(this.tick); }
  private tick = (time: number) => {
    const dt = Math.min(0.034, this.last ? time - this.last : 0.016); this.last = time; const n = Math.max(1, Math.ceil(dt / 0.006)); let busy = 0; for (let i = 0; i < n; i++) busy = this.step(dt / n); this.show(); this.draw();
    this.rest = busy > 0.6 || this.bits.length || this.next || (!this.born && this.px > -1e3) ? 0 : this.rest + dt; if (this.rest > 0.35) this.sleep();
  };
  /** One small step of the simulation. */
  private step(dt: number) {
    const g = 1150 * this.k, R = this.size, s = this.at; let busy = 0; this.push *= Math.exp(-dt * 6);
    if (this.next && this.born) { if (this.ground) this.leap(this.next); else if (this.next !== s) { /* in the air: it steers, but only as far as the time until the landing allows */ const land = this.floor(this.next, this.next.mid) - R, left = (this.vy + Math.sqrt(Math.max(0, this.vy * this.vy + 2 * g * Math.max(0, land - this.y)))) / g; if (left > 0.1) { this.vx = (this.next.mid - this.x) / left; this.at = this.next; this.next = null; } } else this.next = null; }
    if (s && this.born) {
      if (!this.ground) {
        this.vy += g * dt; this.x += this.vx * dt; this.y += this.vy * dt; this.turn += (this.vx / R) * dt; busy = 9; const f = this.floor(s, this.x) - R; if (Math.random() < dt * 60) this.bits.push({ x: this.x, y: this.y, vx: this.vx * 0.12 + (Math.random() - 0.5) * 20, vy: this.vy * 0.1 + (Math.random() - 0.5) * 20, t: 0, life: 0.25 + Math.random() * 0.35, r: (0.6 + Math.random() * 1.1) * this.k });
        if (this.y > f && this.vy > 0) { const hit = this.vy; this.y = f; this.kick(s, this.x, Math.min(230, hit * 0.62)); this.sv += Math.min(16, hit / 21); if (hit > 70 * this.k) this.spray(Math.min(14, Math.round(hit / 22)), Math.min(1.2, hit / 260)); this.vy = -hit * 0.4; this.vx *= 0.5; if (hit < 62 * this.k) { this.ground = true; this.vy = 0; } }
      } else {
        const to = s.mid + this.push * 26 * this.k, f = this.floor(s, this.x) - R, slope = (this.floor(s, this.x + 2) - this.floor(s, this.x - 2)) / 4; this.vx += ((to - this.x) * 60 - this.vx * 7.5 - slope * -260) * dt; this.x = Math.min(s.to + 4, Math.max(s.from - 4, this.x + this.vx * dt)); this.turn += (this.vx / R) * dt; this.y += (f - this.y) * Math.min(1, dt * 60); busy = Math.max(busy, Math.abs(this.vx) * 0.3);
      }
    }
    this.sv += (-this.squash * 420 - this.sv * 17) * dt; this.squash = Math.max(-0.42, Math.min(0.42, this.squash + this.sv * dt)); busy = Math.max(busy, Math.abs(this.sv) * 0.5);
    for (const q of this.spots) for (let i = 0; i < q.keys.length; i++) {
      const k = q.keys[i], here = q === s && this.ground && this.born, d = (k.x - this.x) / (q.solid ? 60 : 11 * this.k), weight = here ? (q.solid ? 1.5 : 4.6) * this.k * Math.exp(-d * d) : 0, m = (k.x - this.px) / (15 * this.k), lift = q.solid ? 0 : -2.6 * this.k * Math.exp(-m * m) * (Math.abs(this.px) < 9e3 ? 1 : 0), a = q.keys[i - 1]?.y ?? k.y, b = q.keys[i + 1]?.y ?? k.y;
      k.v += ((weight + lift - k.y) * 330 + (a + b - 2 * k.y) * 420 - k.v * 13) * dt; k.y += k.v * dt; busy = Math.max(busy, Math.abs(k.v) * 0.14); const t = this.born && q === s ? 0.42 + 0.58 * Math.exp(-d * d * 0.35) : 0; k.lit += (t - k.lit) * Math.min(1, dt * 9); busy = Math.max(busy, Math.abs(t - k.lit) > 0.02 ? 1 : 0);
    }
    for (const b of this.bits) { b.t += dt; b.vy += 240 * this.k * dt; b.vx *= 1 - dt * 1.6; b.vy *= 1 - dt * 1.2; b.x += b.vx * dt; b.y += b.vy * dt; } this.bits = this.bits.filter((b) => b.t < b.life); return busy;
  }
  /** For visitors who ask for less motion: the sun simply lies on the word. */
  private settle() { for (const q of this.spots) for (const k of q.keys) { const d = (k.x - this.x) / (11 * this.k); k.y = q === this.at && !q.solid ? 4.6 * this.k * Math.exp(-d * d) : 0; k.lit = q === this.at ? 1 : 0; } if (this.at) this.y = this.floor(this.at, this.x) - this.size; this.show(); this.draw(); }
  private show() { for (const q of this.spots) for (let i = 0; i < q.keys.length; i++) { const k = q.keys[i]; if (q.solid) { k.el.style.translate = `0 ${k.y.toFixed(2)}px`; continue; } const lean = ((q.keys[i + 1]?.y ?? k.y) - (q.keys[i - 1]?.y ?? k.y)) * 2.2; k.el.style.transform = `translate3d(0, ${k.y.toFixed(2)}px, 0) rotate(${(lean / this.k).toFixed(2)}deg)`; k.el.style.setProperty("--lit", `${(k.lit * 100).toFixed(0)}%`); } }
  private draw() {
    const c = this.ctx, R = this.size; c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); c.clearRect(0, 0, this.w, this.h); c.globalCompositeOperation = "lighter";
    for (const b of this.bits) { const t = b.t / b.life; c.fillStyle = `rgba(255, ${Math.round(205 - t * 130)}, ${Math.round(90 - t * 70)}, ${(1 - t) * 0.95})`; c.beginPath(); c.arc(b.x, b.y, b.r * (1 - t * 0.5), 0, 7); c.fill(); }
    if (!this.at || !this.born) return; const speed = Math.hypot(this.vx, this.vy), air = this.ground ? 0 : Math.min(0.26, speed / 1500), a = this.ground ? 0 : Math.atan2(this.vy, this.vx), sx = 1 + air + this.squash * (this.ground || air < 0.02 ? 1 : 0.3), sy = 1 - air * 0.8 - this.squash;
    const glow = c.createRadialGradient(this.x, this.y, 0, this.x, this.y, R * 4.2); glow.addColorStop(0, "rgba(255,170,60,.62)"); glow.addColorStop(0.3, "rgba(255,130,40,.24)"); glow.addColorStop(1, "rgba(255,110,30,0)"); c.fillStyle = glow; c.beginPath(); c.arc(this.x, this.y, R * 4.2, 0, 7); c.fill(); c.globalCompositeOperation = "source-over";
    c.save(); c.translate(this.x, this.y + (this.ground ? R * this.squash : 0)); c.rotate(a); c.scale(sx, sy); c.rotate(-a); const body = c.createRadialGradient(-R * 0.3, -R * 0.38, R * 0.08, 0, 0, R * 1.02); body.addColorStop(0, "#fffbe4"); body.addColorStop(0.4, "#ffd75a"); body.addColorStop(0.82, "#ff9d2e"); body.addColorStop(1, "#e9691a"); c.fillStyle = body; c.beginPath(); c.arc(0, 0, R, 0, 7); c.fill();
    /* two soft flames on the ball, so one can see it roll */ c.rotate(this.turn); c.fillStyle = "rgba(233,96,24,.5)"; for (const q of [0, 2.3, 4.2]) { c.beginPath(); c.ellipse(Math.cos(q) * R * 0.55, Math.sin(q) * R * 0.55, R * 0.27, R * 0.13, q + 1.5, 0, 7); c.fill(); } c.restore();
  }
  dispose() { this.sleep(); for (const q of this.spots) for (const k of q.keys) { k.el.style.transform = ""; k.el.style.translate = ""; k.el.style.removeProperty("--lit"); } }
}
