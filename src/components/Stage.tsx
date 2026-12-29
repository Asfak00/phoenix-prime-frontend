"use client";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Free, Hit, Stop, World } from "@/world/world";
import { V } from "@/world/version";
import { Cues } from "./cues";
import { touch } from "./touch";

gsap.registerPlugin(ScrollTrigger);
/** Other parts of the page talk to the 3D world and the scroll through these. */
export const stage: { world: World | null; lenis: Lenis | null; onScroll: Set<(y: number) => void> } = { world: null, lenis: null, onScroll: new Set() };
/** Near places are reached by scrolling. For far ones the page changes at once and the camera flies there, so nobody waits through the whole story. */
export function goTo(y: number) {
  const { lenis, world } = stage, far = Math.abs(y - scrollY) > innerHeight * 3; if (!lenis) return window.scrollTo({ top: y });
  if (!far) return lenis.scrollTo(y, { duration: 1.4, force: true }); lenis.scrollTo(y, { immediate: true, force: true }); ScrollTrigger.update(); if (world?.ready) { world.fly(); world.scroll(y, true); }
}
export function goToRoom(room: string) {
  const s = [...document.querySelectorAll<HTMLElement>("[data-room]")].find((e) => e.dataset.room === room); if (!s) return false;
  goTo(s.getBoundingClientRect().top + scrollY + s.offsetHeight * 0.4); return true;
}
/** Text and controls keep their own clicks. Everything else belongs to the 3D scene. */
const OWN = "a, button, input, textarea, label, h1, h2, h3, p, .form, .head, .foot, .day, .opening";

const wide = () => innerWidth >= 860;
/** Where the subject may stand when text is beside it (large screens, phones on their side) or below it (phones). */
function freeArea(w: number, h: number): Free { return wide() || w / h > 1.3 ? { x: 0.38, y: 0, w: 0.62, h: 1 } : { x: 0, y: 0.07, w: 1, h: 0.5 }; }

export function Stage() {
  const canvas = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null), tag = useRef<HTMLDivElement>(null), path = usePathname(), measure = useRef<((animate: boolean) => void) | null>(null), [still, setStill] = useState("");

  useEffect(() => {
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches, el = canvas.current!, wrap = box.current!; let stops: Stop[] = [], dead = false, last = 0, flat = false, shown = ""; const html = document.documentElement; html.classList.add("js"); const cues = new Cues((e, on) => { if (e.dataset.ink !== undefined) stage.world?.ink.show(e, on); else if (e.dataset.veil) stage.world?.veil.set(e, on ? Number(e.dataset.veil) : 0, !!e.dataset.low); }, calm);
    /* No 3D on this device: a still picture of the same view for every stop. */
    const noWorld = () => { flat = true; html.classList.remove("world-ready", "ink-on"); html.classList.add("no-world"); read(false); };
    const lenis = calm ? null : new Lenis({ lerp: 0.105, wheelMultiplier: 0.95, autoRaf: false }); stage.lenis = lenis; lenis?.on("scroll", ScrollTrigger.update); gsap.ticker.lagSmoothing(0);
    const size = () => { const w = wrap.clientWidth, h = wrap.clientHeight; stage.world?.resize(w, h, freeArea(w, h)); };
    const read = (animate: boolean) => {
      const main = document.getElementById("main")!; stops = [...main.querySelectorAll<HTMLElement>("[data-stop]")].map((e) => { const r = e.getBoundingClientRect(); return { kind: e.dataset.stop!, room: e.dataset.room, time: e.dataset.time, shapes: e.dataset.shapes?.split(" "), top: r.top + scrollY, height: r.height }; }); cues.read(main); cues.move(scrollY); const w = stage.world;
      if (w && stops.length) { w.setStops(stops, innerHeight, animate); if (animate) w.scroll(scrollY, true); if (w.ready && !calm) letters(w); }
    };
    /* The titles become part of the 3D scene. On the first load they are taken over without a jump. */
    let first = true; const letters = (w: World) => { w.ink.sync([...document.getElementById("main")!.querySelectorAll<HTMLElement>("[data-ink]")]); const opening = html.classList.contains("opening-on") && !html.classList.contains("opening-out"); if (first && opening) w.ink.wait = true; if (first && !opening) for (const e of document.querySelectorAll<HTMLElement>("[data-ink].is-on")) w.ink.show(e, true, e.dataset.ink !== "photo"); first = false; cues.repeat(); };
    measure.current = read;
    /* The mouse: what is under it gets a name and a hand, and answers a click. */
    let mx = 0, my = 0, mine = false, moved = 0; const word = (h: Hit | null) => { if (!h || !("room" in h)) return ""; const d = document.querySelector<HTMLElement>(`[data-room="${h.room}"]`)?.dataset; return (h.kind === "room" ? d?.label : h.kind === "light" ? d?.light : d?.play) ?? ""; };
    const look = () => {
      const w = stage.world, el = tag.current; if (!w || !el) return; if (++moved % 3) return; const h = mine && w.active && !w.flying ? w.pick((mx / innerWidth) * 2 - 1, (my / wrap.clientHeight) * 2 - 1) : null, on = !!h && h.kind !== "sky" && h.kind !== "field" && !(calm && h.kind !== "room"), t = on ? word(h) : ""; w.hover(h);
      document.documentElement.classList.toggle("hot", on); if (t) { if (el.textContent !== t) el.textContent = t; const r = el.offsetWidth, left = mx + 22 + r > innerWidth - 10 ? mx - r - 16 : mx + 22; el.style.transform = `translate(${left}px, ${Math.min(my + 20, innerHeight - 60)}px)`; } el.classList.toggle("is-on", !!t);
    };
    const tap = (e: MouseEvent) => {
      const a = (e.target as Element).closest<HTMLAnchorElement>("a[href*='#']"); if (a && a.pathname === location.pathname && goToRoom(a.hash.slice(1))) { e.preventDefault(); history.replaceState(history.state, "", a.hash); return; }
      const own = (e.target as Element).closest<HTMLElement>("[data-ink]"), w = stage.world;
      /* titles and photographs are part of the scene: a click runs through them as a wave */
      if (own && w?.active && !calm && !String(getSelection())) { if (w.ink.hit(own, e.clientX, e.clientY)) { w.ripple(e.clientX, e.clientY, 0.8); w.spark(e.clientX, e.clientY, 26); } return; }
      if (!stage.world?.active || (e.target as Element).closest(OWN) || String(getSelection())) return; const h = stage.world.tap((e.clientX / innerWidth) * 2 - 1, (e.clientY / wrap.clientHeight) * 2 - 1); if (h) stage.world.ripple(e.clientX, e.clientY, h.kind === "sky" || h.kind === "field" ? 0.8 : 1); if (h?.kind === "room") goToRoom(h.room);
    };
    const main = document.getElementById("main")!; main.addEventListener("click", tap); const hashed = () => { goToRoom(location.hash.slice(1)); }; addEventListener("hashchange", hashed); const gone = () => { mine = false; stage.world?.ink.point(null); }; document.documentElement.addEventListener("pointerleave", gone);
    const frame = (time: number) => {
      const dt = last ? time - last : 0.016; last = time; lenis?.raf(time * 1000); const y = scrollY, vh = innerHeight, w = stage.world; cues.move(y);
      stage.onScroll.forEach((f) => f(y)); if (flat) { const m = y + vh / 2, now = stops.find((q) => q.top <= m && q.top + q.height > m), k = now ? now.room ?? now.kind : shown; if (k !== shown) setStill((shown = k)); return; } if (!w) return; w.scroll(y); w.tick(dt); look();
    };
    gsap.ticker.add(frame);
    const still1 = touch(calm, () => stage.world); let t = 0; const again = () => { clearTimeout(t); t = window.setTimeout(() => { size(); read(false); }, 120); }; const ro = new ResizeObserver(again); ro.observe(document.getElementById("main")!); ro.observe(wrap); document.fonts?.ready.then(again);
    const point = (e: PointerEvent) => { if (e.pointerType !== "mouse") { mine = false; stage.world?.ink.point(null); return; } mx = e.clientX; my = e.clientY; mine = !(e.target as Element).closest?.(OWN); stage.world?.ink.point(e.clientX, e.clientY); stage.world?.point((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1, mine); }; addEventListener("pointermove", point, { passive: true });
    /* Words first. The 3D world is fetched only after the page can already be read. */
    const start = async () => {
      if (dead) return; const lite = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData; if (lite) return noWorld();
      try {
        const { World } = await import("@/world/world"); if (dead) return; const nav = navigator as { deviceMemory?: number }, small = !wide() || matchMedia("(pointer: coarse)").matches || (nav.deviceMemory ?? 8) <= 4, w = new World(el, small, calm); stage.world = w; if (process.env.NODE_ENV !== "production") (window as unknown as { world: World }).world = w;
        size(); read(false); w.scroll(scrollY, true); w.onReady = () => { if (!calm) letters(w); requestAnimationFrame(() => requestAnimationFrame(() => { html.classList.add("world-ready"); setTimeout(() => { if (!dead && !calm && stage.world) html.classList.add("ink-on"); }, html.classList.contains("opening-on") ? 0 : 950); })); }; await w.load(); if (dead) w.dispose();
      } catch (e) { console.warn("3D is not available here, showing pictures instead.", e); stage.world = null; noWorld(); }
    };
    const hasIdle = typeof requestIdleCallback === "function", id: number = hasIdle ? requestIdleCallback(start, { timeout: 900 }) : Number(setTimeout(start, 300));
    el.addEventListener("webglcontextlost", (e) => { e.preventDefault(); noWorld(); });
    return () => { dead = true; still1(); if (hasIdle) cancelIdleCallback(id); else clearTimeout(id); clearTimeout(t); gsap.ticker.remove(frame); ro.disconnect(); removeEventListener("pointermove", point); main.removeEventListener("click", tap); removeEventListener("hashchange", hashed); document.documentElement.removeEventListener("pointerleave", gone); lenis?.destroy(); stage.lenis = null; stage.world?.dispose(); stage.world = null; html.classList.remove("world-ready", "ink-on"); };
  }, []);

  /* A new page: the camera flies to its first view instead of cutting. */
  const first = useRef(true);
  useEffect(() => {
    if (!first.current) stage.lenis?.scrollTo(0, { immediate: true, force: true }); const go = requestAnimationFrame(() => { stage.lenis?.resize(); measure.current?.(!first.current); first.current = false; if (location.hash) goToRoom(location.hash.slice(1)); }); return () => cancelAnimationFrame(go);
  }, [path]);

  return (<>
    <div className="stage" ref={box} aria-hidden>
      {path === "/" && <picture className="poster"><source media="(max-width: 859px) and (min-aspect-ratio: 3/4)" srcSet={`/world/poster-square.webp?v=${V}`} /><source media="(max-width: 859px)" srcSet={`/world/poster-tall.webp?v=${V}`} /><img src={`/world/poster-wide.webp?v=${V}`} alt="" fetchPriority="high" decoding="async" /></picture>}
      {still && still !== "hero" && <picture className="poster"><source media="(max-width: 859px)" srcSet={`/world/still/${still}-tall.webp?v=${V}`} /><img key={still} src={`/world/still/${still}-wide.webp?v=${V}`} alt="" decoding="async" /></picture>}
      <canvas ref={canvas} />
    </div>
    <div className="tag" ref={tag} aria-hidden />
  </>);
}
