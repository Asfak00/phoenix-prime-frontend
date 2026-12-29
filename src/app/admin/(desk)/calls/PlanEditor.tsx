"use client";
import { useState } from "react";
import { zoneName } from "@/forms/time";
import { ZONES, type Plan } from "@/forms/types";
import { storePlan } from "../../actions";
import { Bad, useDraft } from "../SaveBar";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"], ORDER = [1, 2, 3, 4, 5, 6, 0];
export function PlanEditor({ start }: { start: Plan }) {
  const { draft: p, setDraft, errors, bar } = useDraft(start, storePlan), [off, setOff] = useState(""), set = (x: Partial<Plan>) => setDraft((o) => ({ ...o, ...x })), day = (i: number, d: Plan["week"][number]) => set({ week: p.week.map((w, k) => (k === i ? d : w)) });
  const number = (key: "length" | "notice" | "ahead", label: string, help: string) => <label className="a-label">{label}<input className="a-in" type="number" min={0} value={Number.isNaN(p[key]) ? "" : p[key]} onChange={(e) => set({ [key]: e.target.valueAsNumber })} /><span className="a-help">{help}</span><Bad m={errors[key]} /></label>;
  return (<>
    <h1>Call times</h1><p className="a-lead">Visitors can only book the times you open here. One call at a time, for both forms together.</p>
    <section><h2>Weekly hours</h2><ul className="a-week">{ORDER.map((i) => <li key={i}><b>{DAYS[i]}</b><div>{!p.week[i].length && <span className="a-help">No calls</span>}{p.week[i].map((r, k) => <span className="a-range" key={k}><input className="a-in" type="time" step={300} aria-label={`${DAYS[i]} from`} value={r.from} onChange={(e) => day(i, p.week[i].map((x, q) => (q === k ? { ...x, from: e.target.value } : x)))} /> to <input className="a-in" type="time" step={300} aria-label={`${DAYS[i]} until`} value={r.to} onChange={(e) => day(i, p.week[i].map((x, q) => (q === k ? { ...x, to: e.target.value } : x)))} /><button type="button" className="a-link" onClick={() => day(i, p.week[i].filter((_, q) => q !== k))}>Remove</button></span>)}<Bad m={errors[`week.${i}`] ?? Object.entries(errors).find(([k]) => k.startsWith(`week.${i}.`))?.[1]} /></div><button type="button" className="a-link" onClick={() => day(i, [...p.week[i], p.week[i].length ? { from: p.week[i].at(-1)!.to, to: "18:00" } : { from: "09:00", to: "17:00" }])}>Add hours</button></li>)}</ul></section>
    <section><h2>Rules</h2><div className="a-grid">
      <label className="a-label">Time zone<select className="a-in" value={p.zone} onChange={(e) => set({ zone: e.target.value as Plan["zone"] })}>{ZONES.map((z) => <option key={z} value={z}>{zoneName(z)} ({z.split("/")[1].replace("_", " ")})</option>)}</select></label>
      {number("length", "Length of a call (minutes)", "Calls that are already booked keep their length.")}{number("notice", "Earliest call (hours from now)", "So nobody books a call for the next minute.")}{number("ahead", "Days open for booking", "How far ahead a call can be booked.")}</div></section>
    <section><h2>Days off</h2><p>No calls on these dates, for example public holidays.</p><div className="a-row"><input className="a-in" type="date" aria-label="Date" value={off} onChange={(e) => setOff(e.target.value)} /><button type="button" className="a-btn" disabled={!off || p.off.includes(off)} onClick={() => { set({ off: [...p.off, off].sort() }); setOff(""); }}>Add this day</button></div>
      <ul className="a-off">{p.off.map((d) => <li key={d}>{new Intl.DateTimeFormat("en-US", { dateStyle: "full", timeZone: "UTC" }).format(Date.parse(`${d}T00:00:00Z`))} <button type="button" className="a-link" onClick={() => set({ off: p.off.filter((x) => x !== d) })}>Remove</button></li>)}</ul></section>{bar}
  </>);
}
