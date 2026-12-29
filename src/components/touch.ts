import gsap from "gsap";
import type { World } from "@/world/world";

/**
 * Everything on the page that can be pressed is a solid thing on springs: it leans toward the pointer, comes nearer, and gives way when it is pressed.
 * tilt: degrees. pull: how far it follows the pointer, in pixels. lift: how far it comes out of the page.
 */
type Feel = { tilt: number; pull: number; lift: number };
const FEEL: [string, Feel][] = [
  [".btn", { tilt: 15, pull: 9, lift: 26 }], [".foot-logo", { tilt: 20, pull: 6, lift: 40 }], [".brand", { tilt: 13, pull: 5, lift: 14 }], [".field", { tilt: 2.4, pull: 0, lift: 12 }],
  [".play, .day-link, .foot-mail, .quick a, .foot nav a, .contact-info a", { tilt: 11, pull: 5, lift: 24 }],
];
const ALL = FEEL.map((f) => f[0]).join(", ");
type Body = { el: HTMLElement; f: Feel; on: boolean; down: boolean; x: number; y: number; /** place and speed of: lean x, lean y, follow x, follow y, lift */ p: number[]; v: number[]; coin: HTMLElement | null; a: number; va: number };

/** world: the 3D world, when there is one. Presses throw sparks into it, and a service shows its window. */
export function touch(calm: boolean, world: () => World | null) {
  if (calm) return () => {}; const live = new Map<HTMLElement, Body>(); let awake = false, last = 0, over: Body | null = null, shown: string | null = null;
  const body = (el: HTMLElement) => { let b = live.get(el); if (!b) { const f = FEEL.find((q) => el.matches(q[0]))![1]; b = { el, f, on: false, down: false, x: 0, y: 0, p: [0, 0, 0, 0, 0], v: [0, 0, 0, 0, 0], coin: el.matches(".foot-logo") ? el : el.matches(".brand") ? el.querySelector("img") : null, a: 0, va: 0 }; live.set(el, b); el.classList.add("lean"); } if (!awake) { awake = true; last = 0; gsap.ticker.add(tick); } return b; };
  const tick = (time: number) => {
    const all = Math.min(0.04, last ? time - last : 0.016), n = Math.ceil(all / 0.008); last = time;
    for (const b of [...live.values()]) {
      const { p, v, f } = b, dt = all / n, near = b.on ? 1 : 0, to = [-b.y * f.tilt * near, b.x * f.tilt * near, b.x * f.pull * near, b.y * f.pull * near, (b.down ? -0.9 : near) * f.lift]; let busy = b.on || b.down ? 1 : 0;
      for (let k = 0; k < n; k++) { for (let i = 0; i < 5; i++) { v[i] += ((to[i] - p[i]) * 190 - v[i] * 11.5) * dt; p[i] += v[i] * dt; busy = Math.max(busy, Math.abs(v[i]) * 0.2, Math.abs(p[i] - to[i]) * 4); } if (b.coin) { /* the coin turns until its swing is used up, and then falls back to its face */ if (Math.abs(b.va) > 260) b.va *= Math.exp(-dt * 1.25); else { const face = Math.round(b.a / 360) * 360; b.va += ((face - b.a) * 34 - b.va * 6.5) * dt; } b.a += b.va * dt; busy = Math.max(busy, Math.abs(b.va) * 0.02, Math.abs(b.a - Math.round(b.a / 360) * 360) * 0.2); } }
      const s = b.el.style; if (busy < 0.12) { live.delete(b.el); b.el.classList.remove("lean"); for (const k of ["--rx", "--ry", "--tx", "--ty", "--tz", "--on"]) s.removeProperty(k); b.coin?.style.removeProperty("--spin"); continue; }
      s.setProperty("--rx", `${p[0].toFixed(2)}deg`); s.setProperty("--ry", `${p[1].toFixed(2)}deg`); s.setProperty("--tx", `${p[2].toFixed(2)}px`); s.setProperty("--ty", `${p[3].toFixed(2)}px`); s.setProperty("--tz", `${p[4].toFixed(2)}px`); s.setProperty("--on", Math.max(0, Math.min(1, p[4] / f.lift)).toFixed(3)); b.coin?.style.setProperty("--spin", `${b.a.toFixed(1)}deg`);
    }
    if (!live.size) { awake = false; gsap.ticker.remove(tick); }
  };
  const place = (b: Body, e: PointerEvent) => { const r = b.el.getBoundingClientRect(); b.x = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1)); b.y = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1)); b.el.style.setProperty("--mx", `${((b.x + 1) * 50).toFixed(1)}%`); b.el.style.setProperty("--my", `${((b.y + 1) * 50).toFixed(1)}%`); };
  const at = (e: Event) => (e.target as Element | null)?.closest?.<HTMLElement>(ALL) ?? null, leave = () => { if (over) { over.on = over.down = false; over = null; } };
  const move = (e: PointerEvent) => { if (e.pointerType !== "mouse") return; const el = at(e); if (over && over.el !== el) leave(); if (!el) return; const b = body(el); if (!b.on) { b.on = true; if (b.coin) b.va += 420; } over = b; place(b, e); };
  const down = (e: PointerEvent) => { const el = at(e); if (!el || el.matches(".field")) return; const b = body(el); b.down = true; place(b, e); b.v[0] -= b.y * 240; b.v[1] += b.x * 240; if (b.coin) b.va += 1500; world()?.spark(e.clientX, e.clientY, el.matches(".btn") ? 34 : 16); if (el.matches(".btn")) world()?.ripple(e.clientX, e.clientY, 0.7); };
  const up = () => { for (const b of live.values()) if (b.down) { b.down = false; b.v[4] += 340; } }, out = () => leave();
  const show = (e: Event) => { const k = (e.target as Element | null)?.closest?.<HTMLElement>("[data-show]")?.dataset.show ?? null; if (k !== shown) { shown = k; world()?.show(k); } }, hide = () => { if (shown) { shown = null; world()?.show(null); } };
  addEventListener("pointermove", move, { passive: true }); addEventListener("pointerdown", down, { passive: true }); addEventListener("pointerup", up); addEventListener("pointercancel", up); document.documentElement.addEventListener("pointerleave", out); addEventListener("pointerover", show); addEventListener("focusin", show); addEventListener("focusout", hide);
  return () => { gsap.ticker.remove(tick); removeEventListener("pointermove", move); removeEventListener("pointerdown", down); removeEventListener("pointerup", up); removeEventListener("pointercancel", up); document.documentElement.removeEventListener("pointerleave", out); removeEventListener("pointerover", show); removeEventListener("focusin", show); removeEventListener("focusout", hide); };
}
