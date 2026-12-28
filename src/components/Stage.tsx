"use client";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import Lenis from "lenis";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Free, Hit, Stop, World } from "@/world/world";
import { V } from "@/world/version";
import { reveals } from "./reveals";

gsap.registerPlugin(ScrollTrigger, SplitText);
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
const OWN = "a, button, input, textarea, label, h1, h2, h3, p, .slab, .walk-sheet, .head, .contact-sheet, .claim, .duo, .why, .team, .reviews, .intro, .foot, .opening";

const wide = () => innerWidth >= 860;
/** Must match --head, --sheet-w and --sheet-h in globals.css */
function freeArea(w: number, h: number): Free { if (wide()) { const s = Math.min(640, Math.max(420, w * 0.4)); return { x: s / w, y: 68 / h, w: 1 - s / w, h: 1 - 68 / h }; } const top = 60 / h, sheet = (innerHeight * 0.47) / h; return { x: 0, y: top, w: 1, h: 1 - top - sheet }; }

export function Stage() {
  const canvas = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null), tag = useRef<HTMLDivElement>(null), path = usePathname(), measure = useRef<((animate: boolean) => void) | null>(null), [still, setStill] = useState("");

  useEffect(() => {
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches, el = canvas.current!, wrap = box.current!; let stops: Stop[] = [], dead = false, last = 0, flat = false, shown = "";
    /* No 3D on this device: a still picture of the same view for every stop. */
    const noWorld = () => { flat = true; document.documentElement.classList.remove("world-ready"); document.documentElement.classList.add("no-world"); read(false); };
    const lenis = calm ? null : new Lenis({ lerp: 0.105, wheelMultiplier: 0.95, autoRaf: false }); stage.lenis = lenis; lenis?.on("scroll", ScrollTrigger.update); gsap.ticker.lagSmoothing(0);
    const size = () => { const w = wrap.clientWidth, h = wrap.clientHeight; stage.world?.resize(w, h, freeArea(w, h)); };
    const read = (animate: boolean) => { stops = [...document.querySelectorAll<HTMLElement>("[data-stop]")].map((e) => { const r = e.getBoundingClientRect(); const title = e.querySelector("h1, h2")?.getBoundingClientRect(), slab = e.querySelector(".slab")?.getBoundingClientRect(), gap: [number, number] | undefined = !wide() && title && slab ? [(title.bottom - r.top) / innerHeight, (slab.top - r.top) / innerHeight] : undefined; return { kind: e.dataset.stop!, room: e.dataset.room, time: e.dataset.time, top: r.top + scrollY, height: r.height, gap }; }); if (stage.world && stops.length) { stage.world.setStops(stops, innerHeight, animate); if (animate) stage.world.scroll(scrollY, true); } };
    measure.current = read;
    /* The mouse: what is under it gets a name and a hand, and answers a click. */
    let mx = 0, my = 0, mine = false, moved = 0; const word = (h: Hit | null) => { if (!h || !("room" in h)) return ""; const d = document.querySelector<HTMLElement>(`[data-room="${h.room}"]`)?.dataset; return (h.kind === "room" ? d?.label : h.kind === "light" ? d?.light : d?.play) ?? ""; };
    const look = () => {
      const w = stage.world, el = tag.current; if (!w || !el) return; if (++moved % 3) return; const h = mine && w.active && !w.flying ? w.pick((mx / innerWidth) * 2 - 1, (my / wrap.clientHeight) * 2 - 1) : null, on = !!h && h.kind !== "sky" && h.kind !== "field" && !(calm && h.kind !== "room"), t = on ? word(h) : ""; w.hover(h);
      document.documentElement.classList.toggle("hot", on); if (t) { if (el.textContent !== t) el.textContent = t; const r = el.offsetWidth, left = mx + 22 + r > innerWidth - 10 ? mx - r - 16 : mx + 22; el.style.transform = `translate(${left}px, ${Math.min(my + 20, innerHeight - 60)}px)`; } el.classList.toggle("is-on", !!t);
    };
    const tap = (e: MouseEvent) => {
      const a = (e.target as Element).closest<HTMLAnchorElement>("a[href*='#']"); if (a && a.pathname === location.pathname && goToRoom(a.hash.slice(1))) { e.preventDefault(); history.replaceState(history.state, "", a.hash); return; }
      if (!stage.world?.active || (e.target as Element).closest(OWN) || String(getSelection())) return; const h = stage.world.tap((e.clientX / innerWidth) * 2 - 1, (e.clientY / wrap.clientHeight) * 2 - 1); if (h?.kind === "room") goToRoom(h.room);
    };
    const main = document.getElementById("main")!; main.addEventListener("click", tap); const hashed = () => { goToRoom(location.hash.slice(1)); }; addEventListener("hashchange", hashed); const gone = () => { mine = false; }; document.documentElement.addEventListener("pointerleave", gone);
    const frame = (time: number) => {
      const dt = last ? time - last : 0.016; last = time; lenis?.raf(time * 1000); const y = scrollY, vh = innerHeight, seen = stops.some((s) => s.top < y + vh + 2 && s.top + s.height > y - 2), w = stage.world;
      stage.onScroll.forEach((f) => f(y)); if (flat) { const m = y + vh / 2, now = stops.find((q) => q.top <= m && q.top + q.height > m), k = now ? now.room ?? now.kind : shown; if (k !== shown) setStill((shown = k)); wrap.style.visibility = seen ? "visible" : "hidden"; return; } if (!w) return; if (w.active !== seen) { w.active = seen; wrap.style.visibility = seen ? "visible" : "hidden"; } w.scroll(y); w.tick(dt); look();
    };
    gsap.ticker.add(frame);
    let t = 0; const again = () => { clearTimeout(t); t = window.setTimeout(() => { size(); read(false); }, 120); }; const ro = new ResizeObserver(again); ro.observe(document.getElementById("main")!); ro.observe(wrap); document.fonts?.ready.then(again);
    const point = (e: PointerEvent) => { if (e.pointerType !== "mouse") { mine = false; return; } mx = e.clientX; my = e.clientY; mine = !(e.target as Element).closest?.(OWN); stage.world?.point((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1); }; addEventListener("pointermove", point, { passive: true });
    /* Words first. The 3D world is fetched only after the page can already be read. */
    const start = async () => {
      if (dead) return; const lite = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData; if (lite) return noWorld();
      try {
        const { World } = await import("@/world/world"); if (dead) return; const nav = navigator as { deviceMemory?: number }, small = !wide() || matchMedia("(pointer: coarse)").matches || (nav.deviceMemory ?? 8) <= 4, w = new World(el, small, calm); stage.world = w; if (process.env.NODE_ENV !== "production") (window as unknown as { world: World }).world = w;
        size(); read(false); w.scroll(scrollY, true); w.onReady = () => { requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.classList.add("world-ready"))); }; await w.load(); if (dead) w.dispose();
      } catch (e) { console.warn("3D is not available here, showing pictures instead.", e); stage.world = null; noWorld(); }
    };
    const hasIdle = typeof requestIdleCallback === "function", id: number = hasIdle ? requestIdleCallback(start, { timeout: 900 }) : Number(setTimeout(start, 300));
    el.addEventListener("webglcontextlost", (e) => { e.preventDefault(); noWorld(); });
    return () => { dead = true; if (hasIdle) cancelIdleCallback(id); else clearTimeout(id); clearTimeout(t); gsap.ticker.remove(frame); ro.disconnect(); removeEventListener("pointermove", point); main.removeEventListener("click", tap); removeEventListener("hashchange", hashed); document.documentElement.removeEventListener("pointerleave", gone); lenis?.destroy(); stage.lenis = null; stage.world?.dispose(); stage.world = null; document.documentElement.classList.remove("world-ready"); };
  }, []);

  /* A new page: the camera flies to its first view instead of cutting. */
  const first = useRef(true);
  useEffect(() => {
    if (!first.current) stage.lenis?.scrollTo(0, { immediate: true, force: true }); const go = requestAnimationFrame(() => { stage.lenis?.resize(); measure.current?.(!first.current); first.current = false; if (location.hash) goToRoom(location.hash.slice(1)); }); const stop = reveals(document.getElementById("main")!); return () => { cancelAnimationFrame(go); stop(); };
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
