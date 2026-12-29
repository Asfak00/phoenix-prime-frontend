"use client";
import gsap from "gsap";
import { useEffect, useRef } from "react";
import { stage } from "./Stage";

const KEY = "phoenix-opening";
/**
 * The opening of a first visit. The logo drops in as a heavy coin. When the 3D world is ready the coin jumps, falls and hits the ground, and from
 * that spot the paper opens onto the field, where the story in world/story.ts runs: flowers, home, people, phoenix. Then the first page takes over.
 * A tiny script decides before the first paint, so the page never flashes. The coin moves with CSS at once; the rest starts when the world is ready.
 */
export function Opening({ hours, skip }: { hours: number; skip: string }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = document.documentElement, el = box.current, view = document.querySelector<HTMLElement>(".stage"); if (!el || !view || !root.classList.contains("opening-on")) return;
    clearTimeout((window as unknown as { [KEY]?: number })[KEY]); (window as unknown as Record<string, boolean>)[`${KEY}-on`] = true; /* from here on, a click makes the opening fast instead of ending it at once */
    let raf = 0, tl: gsap.core.Timeline | null = null, hurry = false, held = false, over = false; const jump = el.querySelector<HTMLElement>(".opening-jump")!, coin = el.querySelector<HTMLElement>(".opening-coin")!, shade = el.querySelector<HTMLElement>(".opening-shade")!, button = el.querySelector("button")!;
    const clear = () => { root.classList.remove("opening-on", "opening-play", "opening-seen", "opening-open", "opening-out"); view.style.clipPath = ""; stage.world?.release(); stage.lenis?.start(); }, stop = () => { over = true; cancelAnimationFrame(raf); tl?.kill(); quit(); }, end = () => { stop(); clear(); };
    const go = () => {
      const w = stage.world, flat = !w || root.classList.contains("no-world"), size = jump.getBoundingClientRect(), x = innerWidth / 2, y = view.clientHeight * 0.7, all = Math.hypot(x, y) + 6, hole = { r: 0 }, cut = () => { view.style.clipPath = `circle(${hole.r}px at ${x}px ${y}px)`; }, down = y - (size.top + size.height / 2), small = Math.min(0.3, 120 / size.width);
      root.classList.add("opening-play"); cut();
      /* a throw: up with a turn, a short rest in the air, down like a stone */
      tl = gsap.timeline().to(jump, { scaleY: 0.86, scaleX: 1.07, y: 14, duration: 0.2, ease: "power2.out" }, 0).to(jump, { scaleX: 0.62, scaleY: 0.62, y: -size.height * 0.42, duration: 0.42, ease: "power2.out" }, 0.2).to(jump, { scaleX: small, scaleY: small, y: down, duration: 0.4, ease: "power2.in" }, 0.62).to(coin, { rotateY: "+=1080", rotateX: 18, duration: 0.82, ease: "power1.inOut" }, 0.2).to(shade, { scale: 0.35, opacity: 0, duration: 0.42 }, 0.2)
        .add(() => { if (!flat) { w.begin(); if (hurry) w.hurry(); } root.classList.add("opening-seen"); }, 1.02).set(jump, { opacity: 0 }, 1.04).to(hole, { r: all, duration: 0.85, ease: "power2.inOut", onUpdate: cut }, 1.02);
      if (flat) tl.add(() => root.classList.add("opening-out"), 1.5).add(end, 2.1);
      else tl.add(() => { view.style.clipPath = ""; root.classList.add("opening-open"); const watch = () => { if (over) return; const t = w.storyTime; if (t > 6 && !root.classList.contains("opening-out")) { w.titles(); root.classList.add("opening-out"); } if (w.over) end(); else raf = requestAnimationFrame(watch); }; watch(); }, 1.9);
      if (hurry) tl.timeScale(3);
    };
    const wait = () => {
      stage.lenis?.stop(); const t = performance.now(), w = stage.world, flat = root.classList.contains("no-world"), ready = root.classList.contains("world-ready"); if (w && ready && !held) { held = true; w.hold(); }
      if (flat ? t > 1500 : held && (w!.set || t > 6500) && (t > 1650 || hurry) || t > 12000) go(); else raf = requestAnimationFrame(wait);
    };
    const fast = () => { hurry = true; tl?.timeScale(3); stage.world?.hurry(); }, keys = ["pointerdown", "click", "wheel", "keydown", "touchmove"] as const; keys.forEach((k) => addEventListener(k, fast, { passive: true })); const quit = () => keys.forEach((k) => removeEventListener(k, fast)); button.addEventListener("click", fast);
    wait(); return () => { stop(); if (root.classList.contains("opening-on")) (window as unknown as { [KEY]: number })[KEY] = window.setTimeout(clear, 1500); };
  }, []);
  const now = `try{var t=+localStorage.getItem("${KEY}"),n=Date.now(),d=document.documentElement;if(!(n-t<${Math.round(hours * 36e5)})&&!matchMedia("(prefers-reduced-motion: reduce)").matches){localStorage.setItem("${KEY}",n);d.classList.add("opening-on");var q=function(){if(!window["${KEY}-on"])d.classList.remove("opening-on")};window["${KEY}"]=setTimeout(q,9000);["pointerdown","click","wheel","keydown","touchmove"].forEach(function(k){addEventListener(k,q,{passive:true,once:true})})}}catch(e){}`;
  return (<>
    <script dangerouslySetInnerHTML={{ __html: now }} />
    <div className="opening" ref={box}><div className="opening-logo" aria-hidden><i className="opening-shade" /><div className="opening-jump"><div className="opening-fall"><div className="opening-coin"><i /><i /><b /><i /></div></div></div></div><button type="button">{skip}</button></div>
  </>);
}
