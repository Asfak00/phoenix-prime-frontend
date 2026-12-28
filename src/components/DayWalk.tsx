"use client";
import gsap from "gsap";
import { SplitText } from "gsap/SplitText";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Service } from "@/content/types";
import { goToRoom, stage } from "./Stage";

const toHours = (t: string) => { const m = /^(\d{1,2}):(\d{2})$/.exec(t); return m ? +m[1] + +m[2] / 60 : 12; };
const mood = (h: number) => (h < 8 ? "dawn" : h < 16 ? "day" : h < 19 ? "gold" : "night");
const clock = (h: number) => { const m = Math.round((h * 60) / 5) * 5, H = Math.floor(m / 60) % 24, M = m % 60; return `${H % 12 || 12}:${String(M).padStart(2, "0")} ${H < 12 ? "am" : "pm"}`; };
/* The day drawn as an arc. The sun is the scroll spy: it rises, crosses and sets, then the moon takes over. */
const ARC = { w: 320, h: 92, r: 330 };
const arcAt = (u: number) => { const a = (u - 0.5) * 0.92; return { x: ARC.w / 2 + Math.sin(a) * ARC.r, y: 14 + ARC.r - Math.cos(a) * ARC.r }; };

export function DayWalk({ title, services, button, light = "", short = false, heading = "p" }: { title: string; services: Service[]; button: string; light?: string; short?: boolean; heading?: "p" | "h2" }) {
  const root = useRef<HTMLElement>(null), list = useRef<HTMLOListElement>(null), sun = useRef<SVGGElement>(null), time = useRef<HTMLSpanElement>(null), done = useRef<SVGPathElement>(null), [on, setOn] = useState(0), hours = services.map((s) => toHours(s.time)), n = services.length, Title = heading;
  const path = Array.from({ length: 41 }, (_, i) => { const p = arcAt(i / 40); return `${i ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`; }).join(""), spot = (i: number) => (n < 2 ? 0.5 : 0.05 + (i / (n - 1)) * 0.9);

  useEffect(() => {
    const el = root.current!; let now = -1; const steps = [...el.querySelectorAll<HTMLElement>(".walk-step")];
    const move = (y: number) => {
      const top = el.getBoundingClientRect().top + y, x = (y - top - (steps[0]?.offsetTop ?? 0)) / Math.max(1, steps[0]?.offsetHeight ?? 1); if (x < -1.5 || x > n + 1) return;
      const i = Math.min(n - 1, Math.max(0, Math.floor(x + 0.02))), f = Math.min(1, Math.max(0, x - i)), next = Math.min(n - 1, i + 1), t = f < 0.7 ? 0 : (f - 0.7) / 0.3, e = t * t * (3 - 2 * t), u = spot(i) + (spot(next) - spot(i)) * e, h = hours[i] + (hours[next] - hours[i]) * e, p = arcAt(u);
      sun.current?.setAttribute("transform", `translate(${p.x.toFixed(2)} ${p.y.toFixed(2)})`); sun.current?.classList.toggle("is-moon", h > 19); done.current?.style.setProperty("stroke-dashoffset", String(1 - u)); if (time.current) time.current.textContent = clock(h);
      if (i !== now) { now = i; setOn(i); }
    };
    stage.onScroll.add(move); move(scrollY); return () => { stage.onScroll.delete(move); };
  }, [n]); // eslint-disable-line react-hooks/exhaustive-deps

  /* Text change: old lines leave upward, new ones rise. */
  const was = useRef(0);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return; const li = list.current?.children; if (!li) return; const old = li[was.current] as HTMLElement | undefined, cur = li[on] as HTMLElement; const back = on < was.current; if (old === cur) return; was.current = on;
    const ctx = gsap.context(() => { if (old) gsap.fromTo(old, { autoAlpha: 1, y: 0 }, { autoAlpha: 0, y: back ? 26 : -26, duration: 0.28, ease: "power2.in" }); const s = SplitText.create(cur.querySelectorAll("h3, p, .walk-points li"), { type: "lines", mask: "lines" }); gsap.set(cur, { autoAlpha: 1, y: 0 }); gsap.from(s.lines, { yPercent: back ? -105 : 105, duration: 0.95, ease: "expo.out", stagger: 0.045, delay: old ? 0.2 : 0, onComplete: () => s.revert() }); });
    return () => ctx.revert();
  }, [on]);

  const jump = (i: number) => goToRoom(services[i].room);
  return (
    <section className={`walk${short ? " is-short" : ""}`} ref={root} data-mood={mood(hours[on] ?? 12)} aria-label={title}>
      <div className="walk-sheet">
        <div className="walk-day">
          <Title className="walk-title">{title}</Title>
          <span className="walk-time" ref={time} aria-hidden>{clock(hours[0] ?? 7)}</span>
          <div className="arc">
            <svg viewBox={`0 0 ${ARC.w} ${ARC.h}`} aria-hidden><path d={path} className="arc-path" pathLength={1} /><path d={path} className="arc-done" pathLength={1} ref={done} /><g ref={sun} className="arc-sun"><circle r="13" /><circle r="11" cx="6" cy="-4" className="arc-shade" /></g></svg>
            {services.map((s, i) => { const p = arcAt(spot(i)); return <button key={s.id} type="button" onClick={() => jump(i)} aria-current={i === on ? "true" : undefined} style={{ left: `${(p.x / ARC.w) * 100}%`, top: `${(p.y / ARC.h) * 100}%` }}><span className="sr">{s.title}</span><span className="arc-tip" aria-hidden>{s.title}</span></button>; })}
          </div>
        </div>
        <ol className="walk-list" ref={list}>
          {services.map((s, i) => <li key={s.id} id={`service-${i + 1}`} className={i === on ? "is-on" : undefined}><h3>{s.title}</h3><p>{s.text}</p>{s.points.length > 0 && <ul className="walk-points">{s.points.map((x) => <li key={x}>{x}</li>)}</ul>}{s.play && <button type="button" className="play" onClick={() => stage.world?.play(s.room)}><i aria-hidden />{s.play}</button>}</li>)}
        </ol>
        {button && <Link className="btn btn-ink" href={short ? "/contact" : "/services"}>{button}</Link>}
      </div>
      <div className="walk-steps" aria-hidden>{services.map((s) => <div key={s.id} className="walk-step" data-stop="room" data-room={s.room} data-time={s.time} data-label={s.title} data-play={s.play} data-light={light} />)}</div>
    </section>
  );
}
