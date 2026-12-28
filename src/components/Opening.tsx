"use client";
import gsap from "gsap";
import { useEffect, useRef } from "react";
import { stage } from "./Stage";

const KEY = "phoenix-opening";
/**
 * The logo on a first visit. Its round picture turns into the live 3D scene, the phoenix flies out, and the circle grows into the website.
 * A tiny script decides before the first paint, so the page never flashes. The logo moves with CSS at once; the rest starts when the 3D world is ready.
 */
export function Opening({ hours, skip }: { hours: number; skip: string }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = document.documentElement, el = box.current, view = document.querySelector<HTMLElement>(".stage"); if (!el || !view || !root.classList.contains("opening-on")) return;
    clearTimeout((window as unknown as { [KEY]?: number })[KEY]); (window as unknown as Record<string, boolean>)[`${KEY}-on`] = true; /* from here on, a click makes the opening fast instead of ending it at once */ let raf = 0, tl: gsap.core.Timeline | null = null, hurry = false; const picture = el.querySelector<HTMLElement>(".opening-picture")!, ring = el.querySelector<HTMLElement>(".opening-ring")!;
    const clear = () => { root.classList.remove("opening-on", "opening-out"); view.style.clipPath = ""; stage.world?.release(); stage.lenis?.start(); }, stop = () => { cancelAnimationFrame(raf); tl?.kill(); quit(); }, end = () => { stop(); clear(); };
    const go = () => {
      picture.style.animation = ring.style.animation = "none";
      const r = picture.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, R = r.width / 2 - 1.5, all = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, view.clientHeight - y)) + 4, hole = { r: R }, cut = () => { view.style.clipPath = `circle(${hole.r}px at ${x}px ${y}px)`; };
      cut(); stage.world?.hold();
      tl = gsap.timeline({ onComplete: end }).to(picture, { opacity: 0, duration: 0.6, ease: "power1.inOut" }, 0).add(() => stage.world?.release(), 0.4)
        .to(hole, { r: all, duration: 1.3, ease: "power3.inOut", onUpdate: cut }, 0.75).to(ring, { scale: 2.6, rotate: 24, duration: 1.0, ease: "power3.in" }, 0.75).to(ring, { opacity: 0, duration: 0.45, ease: "power1.in" }, 1.1).to(el.querySelector("button"), { opacity: 0, duration: 0.2 }, 0.75).add(() => root.classList.add("opening-out"), 1.4);
      if (hurry) tl.timeScale(3);
    };
    const wait = () => { stage.lenis?.stop(); const t = performance.now(), ready = root.classList.contains("world-ready") || root.classList.contains("no-world"); if (hurry || (ready && t > 1550) || t > 5500) go(); else raf = requestAnimationFrame(wait); };
    const fast = () => { hurry = true; tl?.timeScale(3); }, keys = ["pointerdown", "click", "wheel", "keydown", "touchmove"] as const; keys.forEach((k) => addEventListener(k, fast, { passive: true })); const quit = () => keys.forEach((k) => removeEventListener(k, fast));
    wait(); return () => { stop(); if (root.classList.contains("opening-on")) (window as unknown as { [KEY]: number })[KEY] = window.setTimeout(clear, 1500); };
  }, []);
  const now = `try{var t=+localStorage.getItem("${KEY}"),n=Date.now(),d=document.documentElement;if(!(n-t<${Math.round(hours * 36e5)})&&!matchMedia("(prefers-reduced-motion: reduce)").matches){localStorage.setItem("${KEY}",n);d.classList.add("opening-on");var q=function(){if(!window["${KEY}-on"])d.classList.remove("opening-on")};window["${KEY}"]=setTimeout(q,9000);["pointerdown","click","wheel","keydown","touchmove"].forEach(function(k){addEventListener(k,q,{passive:true,once:true})})}}catch(e){}`;
  return (<>
    <script dangerouslySetInnerHTML={{ __html: now }} />
    <div className="opening" ref={box}><div className="opening-logo" aria-hidden><div className="opening-ring" /><div className="opening-picture" /></div><button type="button">{skip}</button></div>
  </>);
}
