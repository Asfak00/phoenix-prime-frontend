"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Service } from "@/content/types";
import { goToRoom, stage } from "./Stage";
import { Words } from "./Words";

const toHours = (t: string) => { const m = /^(\d{1,2}):(\d{2})$/.exec(t); return m ? +m[1] + +m[2] / 60 : 12; };
const mood = (h: number) => (h < 8 ? "dawn" : h < 16 ? "day" : h < 19 ? "gold" : "night");
const clock = (h: number) => { const m = Math.round((h * 60) / 5) * 5, H = Math.floor(m / 60) % 24, M = m % 60; return `${H % 12 || 12}:${String(M).padStart(2, "0")} ${H < 12 ? "am" : "pm"}`; };
/* The day drawn as an arc. The sun is the scroll spy: it rises, crosses and sets, then the moon takes over. */
const ARC = { w: 320, h: 78, r: 400 };
const arcAt = (u: number) => { const a = (u - 0.5) * 0.76; return { x: ARC.w / 2 + Math.sin(a) * ARC.r, y: 14 + ARC.r - Math.cos(a) * ARC.r }; };

export function DayWalk({ title, services, button, light = "", short = false, heading = "p" }: { title: string; services: Service[]; button: string; light?: string; short?: boolean; heading?: "p" | "h2" }) {
  const root = useRef<HTMLElement>(null), list = useRef<HTMLOListElement>(null), sun = useRef<SVGGElement>(null), time = useRef<HTMLSpanElement>(null), done = useRef<SVGPathElement>(null), [on, setOn] = useState(0), hours = services.map((s) => toHours(s.time)), n = services.length, Title = heading;
  const path = Array.from({ length: 41 }, (_, i) => { const p = arcAt(i / 40); return `${i ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`; }).join(""), spot = (i: number) => (n < 2 ? 0.5 : 0.05 + (i / (n - 1)) * 0.9);

  useEffect(() => {
    const el = root.current!; let now = -1, since = 0; const steps = [...el.querySelectorAll<HTMLElement>(".walk-step")];
    const move = (y: number) => {
      const top = el.getBoundingClientRect().top + y, x = (y - top - (steps[0]?.offsetTop ?? 0)) / Math.max(1, steps[0]?.offsetHeight ?? 1); if (x < -1.5 || x > n + 1) return;
      const i = Math.min(n - 1, Math.max(0, Math.floor(x + 0.02))), f = Math.min(1, Math.max(0, x - i)), next = Math.min(n - 1, i + 1), t = f < 0.7 ? 0 : (f - 0.7) / 0.3, e = t * t * (3 - 2 * t), u = spot(i) + (spot(next) - spot(i)) * e, h = hours[i] + (hours[next] - hours[i]) * e, p = arcAt(u);
      sun.current?.setAttribute("transform", `translate(${p.x.toFixed(2)} ${p.y.toFixed(2)})`); sun.current?.classList.toggle("is-moon", h > 19); done.current?.style.setProperty("stroke-dashoffset", String(1 - u)); if (time.current) time.current.textContent = clock(h);
      /* A text that has begun to arrive is shown to the end, even when the visitor runs through the rooms. */ if (i !== now && performance.now() - since > 700) { since = performance.now(); now = i; setOn(i); }
    };
    stage.onScroll.add(move); move(scrollY); return () => { stage.onScroll.delete(move); };
  }, [n]); // eslint-disable-line react-hooks/exhaustive-deps

  const jump = (i: number) => goToRoom(services[i].room);
  return (
    <section className={`scene walk${short ? " is-short" : ""}`} ref={root} data-mood={mood(hours[on] ?? 12)} aria-label={title}>
      <div className="hold walk-in">
        <i className="shade is-room" data-veil="0.84" data-low="1" data-cue="-0.3s 0.15s" aria-hidden />
        <Title className="sr">{title}</Title>
        <ol className="walk-list" data-cue="-0.25s 0.15s">
          {services.map((s, i) => <li key={s.id} id={`service-${i + 1}`} className={i === on ? "is-on" : undefined}><h3><Words text={s.title} /></h3><p><Words text={s.text} from={3} /></p>{s.points.length > 0 && <ul className="walk-points">{s.points.map((x) => <li key={x}>{x}</li>)}</ul>}{s.play && <button type="button" className="play" onClick={() => stage.world?.play(s.room)}><i aria-hidden />{s.play}</button>}</li>)}
        </ol>
        <div className="day" data-cue="-0.2s 0.15s">
          <span className="day-time" ref={time} aria-hidden>{clock(hours[0] ?? 7)}</span>
          <div className="arc">
            <svg viewBox={`0 0 ${ARC.w} ${ARC.h}`} aria-hidden><path d={path} className="arc-path" pathLength={1} /><path d={path} className="arc-done" pathLength={1} ref={done} /><g ref={sun} className="arc-sun"><circle r="11" /><circle r="10" cx="5" cy="-4" className="arc-shade" /></g></svg>
            {services.map((s, i) => { const p = arcAt(spot(i)); return <button key={s.id} type="button" data-show={s.room} onClick={() => jump(i)} aria-current={i === on ? "true" : undefined} style={{ left: `${(p.x / ARC.w) * 100}%`, top: `${(p.y / ARC.h) * 100}%` }}><span className="sr">{s.title}</span><span className="arc-tip" aria-hidden>{s.title}</span></button>; })}
          </div>
          {button && <Link className="day-link" href={short ? "/contact" : "/services"}>{button}</Link>}
        </div>
      </div>
      <div className="walk-steps" aria-hidden>{services.map((s) => <div key={s.id} className="walk-step" data-stop="room" data-room={s.room} data-time={s.time} data-label={s.title} data-play={s.play} data-light={light} />)}</div>
    </section>
  );
}
