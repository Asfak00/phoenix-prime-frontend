/**
 * Says when each text of a scene is there. data-cue="from to" is measured along the scroll of its scene.
 * A plain number is a part of the scene: 0 where the scene fills the screen, 1 where it ends. A number with an s counts screens outside the scene:
 * "-0.3s 0.25s" is there from 0.3 screens before the scene fills the screen until 0.25 screens after it has ended.
 * data-cue="view" follows the screen instead: the text is there while it stands between the header and the lower edge.
 * data-one on a parent: only one of its texts at a time, the next one waits until the last one is gone.
 * data-drift="0.4": moves against the scroll by that part of the screen, so near things pass faster than far ones.
 *
 * Nobody scrolls at one speed. So a text that has begun to arrive always finishes and stays a moment, and a text that would be gone again
 * before it is complete does not begin.
 */
type Cue = { el: HTMLElement; one: Slot | null; a: number; b: number; on: boolean | null; since: number };
type Slot = { cue: Cue | null; free: number };
const STAY = 1500, STAY_ONE = 950, GAP = 240, ARRIVE = 480; // milliseconds

export class Cues {
  private list: Cue[] = []; private drift: { el: HTMLElement; k: number; top: number; long: number; was: number }[] = []; private views: { el: HTMLElement; on: boolean | null }[] = [];
  private slots = new WeakMap<Element, Slot>(); private y = 0; private t = 0; private speed = 0;
  constructor(private tell: (el: HTMLElement, on: boolean) => void, private calm: boolean) {}
  read(root: HTMLElement) {
    const vh = innerHeight, old = new Map(this.list.map((c) => [c.el, c])), seen = new Map(this.views.map((c) => [c.el, c.on])), spot = new Map<HTMLElement, { top: number; long: number }>();
    const of = (box: HTMLElement) => { let p = spot.get(box); if (!p) { const r = box.getBoundingClientRect(); spot.set(box, (p = { top: r.top + scrollY, long: Math.max(1, r.height - vh) })); } return p; };
    const at = (word: string, p: { top: number; long: number }) => { const n = parseFloat(word); return word.endsWith("s") ? p.top + (n > 0 ? p.long : 0) + n * vh : p.top + n * p.long; };
    this.list = []; this.views = [];
    for (const el of root.querySelectorAll<HTMLElement>("[data-cue]")) {
      const v = el.dataset.cue!; if (v === "view") { this.views.push({ el, on: seen.get(el) ?? null }); continue; } const box = el.closest<HTMLElement>(".scene"); if (!box) continue; const [from, to] = v.split(" "), p = of(box), was = old.get(el), group = el.closest("[data-one]"); let one: Slot | null = null; if (group) { one = this.slots.get(group) ?? { cue: null, free: 0 }; this.slots.set(group, one); }
      const c: Cue = { el, one, a: at(from, p), b: at(to, p), on: was?.on ?? null, since: was?.since ?? 0 }; if (one && c.on) one.cue = c; this.list.push(c);
    }
    this.drift = this.calm ? [] : [...root.querySelectorAll<HTMLElement>("[data-drift]")].flatMap((el) => { const box = el.closest<HTMLElement>(".scene"); return box ? [{ el, k: Number(el.dataset.drift), was: 9, ...of(box) }] : []; });
  }
  move(y: number) {
    const now = performance.now(), dt = Math.min(200, Math.max(1, now - this.t)), v = Math.max(-6, Math.min(6, (y - this.y) / dt)); this.speed += (v - this.speed) * Math.min(1, dt / 70); this.y = y; this.t = now;
    for (const c of this.list) {
      const on = y >= c.a && y <= c.b; if (on === c.on) continue; if (c.on === null || this.calm) { if (!on || !c.one || !c.one.cue || this.calm) this.set(c, on, now); continue; }
      if (!on) { if (now - c.since > (c.one ? STAY_ONE : STAY)) this.set(c, false, now); }
      else if ((!c.one || (!c.one.cue && now > c.one.free)) && Math.abs(this.speed) * ARRIVE < (this.speed > 0 ? c.b - y : y - c.a) + 1) this.set(c, true, now);
    }
    if (this.views.length) { const h = innerHeight; for (const c of this.views) { const r = c.el.getBoundingClientRect(), on = r.top < h * 0.94 && r.bottom > 92; if (on !== c.on) { c.on = on; this.mark(c.el, on); } } }
    for (const d of this.drift) { const p = Math.min(1.6, Math.max(-0.6, (y - d.top) / d.long)); if (Math.abs(p - d.was) > 0.0004) { d.was = p; d.el.style.transform = `translate3d(0, ${((0.5 - p) * d.k * innerHeight).toFixed(1)}px, 0)`; } }
  }
  private set(c: Cue, on: boolean, now: number) { c.on = on; if (on) c.since = now; if (c.one) { if (on) c.one.cue = c; else if (c.one.cue === c || c.one.cue?.el === c.el) { c.one.cue = null; c.one.free = now + GAP; } } this.mark(c.el, on); }
  private mark(el: HTMLElement, on: boolean) { el.classList.toggle("is-on", on); this.tell(el, on); }
  /** Tells the 3D world again what is there now, after it has taken over the photographs anew. */
  repeat() { for (const c of [...this.list, ...this.views]) if (c.on !== null) this.tell(c.el, c.on); }
}
