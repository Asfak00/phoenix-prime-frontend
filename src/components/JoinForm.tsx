"use client";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { checkField, checkForm, shown } from "@/forms/check";
import { dayParts, showDay, showTime, todayIn, zoneName } from "@/forms/time";
import { hasOptions, type Answers, type Field, type FormDef, type Kind, type OpenDay, type Value } from "@/forms/types";
import { stage } from "./Stage";
import "./form.css";

type Calls = { zone: string; days: OpenDay[] };
const FIRST = 6; /* so many days are shown before "More days" */

/** One question. The rules come from the dashboard, see forms/check.ts. */
function Question({ f, value, problem, set, leave, id }: { f: Field; value: Value | undefined; problem?: string; set: (v: Value) => void; leave: () => void; id: string }) {
  const help = f.help && f.type !== "note" ? `${id}-h` : "", bad = problem ? `${id}-e` : "", about = [help, bad].filter(Boolean).join(" ") || undefined, wide = f.wide || f.type === "long" || f.type === "note" ? " is-wide" : "";
  const star = !f.required && <span className="field-free"> (optional)</span>, foot = <>{help && <p className="field-help" id={help}>{f.help}</p>}{problem && <p className="field-error" id={bad}>{problem}</p>}</>, same = { id, name: f.id, "aria-invalid": problem ? true : undefined, "aria-describedby": about, "aria-required": f.required || undefined, onBlur: leave } as const;
  if (f.type === "note") return <div className={`field-note${wide}`}><h3>{f.label}</h3>{f.help && <p>{f.help}</p>}</div>;
  if (f.type === "agree") return <div className={`choice${wide}`}><label className="tick"><input {...same} type="checkbox" checked={value === true} onChange={(e) => set(e.target.checked)} /><span>{f.label}{star}</span></label>{foot}</div>;
  if (f.type === "radio" || f.type === "checks") {
    const many = f.type === "checks", list = Array.isArray(value) ? value : [];
    return <fieldset className={`choice${wide}`} aria-describedby={about} aria-invalid={problem ? true : undefined}><legend>{f.label}{star}</legend><div className="pills">{f.options.map((o, i) => <label key={o} className="pill"><input type={many ? "checkbox" : "radio"} name={`${id}-${f.id}`} id={i ? undefined : id} checked={many ? list.includes(o) : value === o} onChange={(e) => set(many ? (e.target.checked ? [...list, o] : list.filter((x) => x !== o)) : o)} /><span>{o}</span></label>)}</div>{foot}</fieldset>;
  }
  const v = typeof value === "string" ? value : "", on = (e: { target: { value: string } }) => set(e.target.value);
  return (
    <div className={`field${wide}`}><label htmlFor={id}>{f.label}{star}</label>
      {f.type === "long" ? <textarea {...same} rows={5} value={v} onChange={on} placeholder={f.placeholder || undefined} maxLength={f.maxLength ?? 4000} />
        : f.type === "select" ? <select {...same} value={v} onChange={on}><option value="">{f.placeholder || "Please choose"}</option>{f.options.map((o) => <option key={o}>{o}</option>)}</select>
        : <input {...same} value={v} onChange={on} placeholder={f.placeholder || undefined} type={f.type === "email" ? "email" : f.type === "phone" ? "tel" : f.type === "date" ? "date" : "text"} inputMode={f.type === "number" ? (f.whole ? "numeric" : "decimal") : f.type === "text" && (f.format === "digits" || f.format === "zip") ? "numeric" : undefined} maxLength={f.type === "text" ? f.maxLength ?? 300 : f.type === "date" ? undefined : 254} autoComplete={f.type === "email" ? "email" : f.type === "phone" ? "tel" : f.id === "name" ? "name" : f.format === "zip" ? "postal-code" : undefined} />}
      {foot}</div>
  );
}
/** First the day, then the time. */
function CallTimes({ calls, picked, pick, problem, id }: { calls: Calls; picked: string; pick: (t: string) => void; problem?: string; id: string }) {
  const [day, setDay] = useState(""), [all, setAll] = useState(false), { zone, days } = calls, open = days.find((d) => d.times.includes(picked)) ?? days.find((d) => d.day === day), list = all ? days : days.slice(0, FIRST);
  return (<>
    <fieldset className="choice is-wide" aria-describedby={problem ? `${id}-e` : undefined}><legend>Day</legend><div className="pills is-days">
      {list.map((d, i) => { const p = dayParts(d.times[0], zone); return <label key={d.day} className="pill is-day"><input type="radio" name={`${id}-day`} id={i ? undefined : id} checked={open?.day === d.day} onChange={() => { setDay(d.day); pick(""); }} /><span><b>{p.week}</b>{p.day}</span></label>; })}
      {!all && days.length > FIRST && <button type="button" className="more-days" onClick={() => setAll(true)}>More days</button>}
    </div></fieldset>
    {open && <fieldset className="choice is-wide" aria-describedby={problem ? `${id}-e` : undefined}><legend>Time <span className="field-free">({zoneName(zone)})</span></legend><div className="pills is-times">{open.times.map((t) => <label key={t} className="pill"><input type="radio" name={`${id}-time`} checked={picked === t} onChange={() => pick(t)} /><span>{showTime(t, zone)}</span></label>)}</div></fieldset>}
    {problem && <p className="field-error is-wide" id={`${id}-e`}>{problem}</p>}
  </>);
}

/** A form as it was built in the dashboard, with the call times on top. preview: inside the dashboard, where nothing is sent. */
export function JoinForm({ kind, def, mail = "", preview = false }: { kind: Kind; def: FormDef; mail?: string; preview?: boolean }) {
  const [a, setA] = useState<Answers>({}), [errors, setErrors] = useState<Record<string, string>>({}), [call, setCall] = useState(""), [calls, setCalls] = useState<Calls | null>(null), [lost, setLost] = useState(false), [state, setState] = useState<"idle" | "sending" | "sent">("idle"), [problem, setProblem] = useState(""), [got, setGot] = useState<{ call: string | null; phone: string }>({ call: null, phone: "" });
  const form = useRef<HTMLFormElement>(null), done = useRef<HTMLDivElement>(null), base = useId(), books = def.booking !== "off", id = (k: string) => `${base}-${k}`, today = () => todayIn(calls?.zone ?? "America/New_York");
  const load = useCallback(async () => { setLost(false); try { const r = await fetch("/api/calls", { cache: "no-store" }); if (!r.ok) throw new Error(String(r.status)); setCalls(await r.json()); } catch { setLost(true); } }, []);
  useEffect(() => { if (books) void load(); }, [books, load]);
  const mark = (k: string, m: string | null) => setErrors((e) => { if ((e[k] ?? null) === m) return e; const n = { ...e }; if (m) n[k] = m; else delete n[k]; return n; });
  const change = (f: Field, v: Value) => { setA((o) => ({ ...o, [f.id]: v })); if (errors[f.id]) mark(f.id, checkField(f, v, today()).problem); };
  /* leaving a filled field checks it at once; an empty one is only reminded of when the form is sent */
  const leave = (f: Field) => { const v = a[f.id]; if (typeof v === "string" && v.trim() && !hasOptions(f.type)) { const c = checkField(f, v, today()); mark(f.id, c.problem); if (!c.problem && f.type === "phone" && typeof c.value === "string") setA((o) => ({ ...o, [f.id]: c.value })); } };
  const first = (bad: Record<string, string>) => requestAnimationFrame(() => { const k = bad.call ? "call" : def.fields.find((f) => bad[f.id])?.id; if (k) document.getElementById(id(k))?.focus(); });
  const send = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault(); if (state === "sending") return; const website = String(new FormData(e.currentTarget).get("website") ?? ""), bad = checkForm(def, a, today()).errors; if (def.booking === "must" && !call && calls?.days.length) bad.call = "Please choose a time for your call";
    setErrors(bad); setProblem(""); if (Object.keys(bad).length) return first(bad); if (def.booking === "must" && !calls) { setProblem("The call times could not be loaded. Please try again."); return void load(); } if (preview) return setProblem("Everything is filled in correctly. This is a preview, so nothing was sent."); setState("sending");
    try {
      const r = await fetch(`/api/join/${kind}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ answers: a, call: call || null, website }) }), j = await r.json().catch(() => ({}));
      if (r.ok) { setGot({ call: j.call ?? null, phone: j.phone ?? "" }); setState("sent"); stage.world?.celebrate(); requestAnimationFrame(() => { done.current?.scrollIntoView({ block: "center" }); done.current?.focus({ preventScroll: true }); }); return; }
      setState("idle"); if (r.status === 422 && j.errors) { setErrors(j.errors); if (!def.fields.some((f) => j.errors[f.id]) && !j.errors.call) setProblem("The form has changed. Please load the page again."); return first(j.errors); }
      if (r.status === 409) { setCalls((c) => (c ? { ...c, days: j.days ?? [] } : c)); setCall(""); const m = { call: "This time has just been taken. Please choose another one." }; setErrors(m); return first(m); }
      setProblem(r.status === 429 ? "That was a lot of tries. Please wait ten minutes and try again." : r.status === 403 ? def.closedText : `The form could not be sent. Please try again${mail ? `, or write to ${mail}` : ""}.`);
    } catch { setState("idle"); setProblem(`The form could not be sent. Please check your connection and try again${mail ? `, or write to ${mail}` : ""}.`); }
  };
  if (state === "sent") return <div className="thanks" ref={done} tabIndex={-1} role="status"><h2>{got.call || !books ? def.thanksTitle : "Thank you. We have your request."}</h2>{got.call && calls && <p className="thanks-call">{showDay(got.call, calls.zone)} at {showTime(got.call, calls.zone)} <span>({zoneName(calls.zone)})</span></p>}<p>{got.call ? <>We will call you at {got.phone}. {def.thanksText}</> : books ? "We will call you to find a time." : def.thanksText}</p></div>;
  return (
    <form ref={form} className="form join-form" onSubmit={send} noValidate>
      {books && <div className="form-part"><h2>{def.callTitle}</h2>{def.callText && <p className="is-wide">{def.callText}</p>}
        {calls ? calls.days.length ? <CallTimes calls={calls} picked={call} pick={(t) => { setCall(t); if (t) mark("call", null); }} problem={errors.call} id={id("call")} /> : <p className="is-wide">There is no free time right now. Send the form and we will call you to find one.</p>
          : lost ? <p className="is-wide" role="alert">The call times could not be loaded. <button type="button" className="more-days" onClick={load}>Try again</button></p> : <p className="is-wide" role="status">Loading the free times…</p>}</div>}
      <div className="form-part">{def.fieldsTitle && <h2>{def.fieldsTitle}</h2>}
        {shown(def.fields, a).map((f) => <Question key={f.id} f={f} id={id(f.id)} value={a[f.id]} problem={errors[f.id]} set={(v) => change(f, v)} leave={() => leave(f)} />)}</div>
      <div className="trap" aria-hidden><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
      <div className="form-end">{call && calls && <p className="form-call">Your call: <b>{showDay(call, calls.zone)}, {showTime(call, calls.zone)}</b></p>}{problem && <p className="field-error" role="alert">{problem}</p>}
        <button className="btn btn-ember" disabled={state === "sending"}>{state === "sending" ? "Sending…" : def.button}</button>{def.privacy && <p className="form-note">{def.privacy}</p>}</div>
    </form>
  );
}
