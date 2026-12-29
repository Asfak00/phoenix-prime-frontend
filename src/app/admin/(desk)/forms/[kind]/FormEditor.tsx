"use client";
import { useState } from "react";
import { JoinForm } from "@/components/JoinForm";
import { canSteer, fieldSchema, hasOptions, TYPES, YES, type Field, type FieldType, type FormDef, type Kind } from "@/forms/types";
import { storeForm } from "../../../actions";
import { Bad, useDraft } from "../../SaveBar";

const NAMES: Record<FieldType, string> = { text: "Short text", long: "Long text", email: "Email", phone: "Phone number", number: "Number", date: "Date", select: "Dropdown list", radio: "Buttons, one answer", checks: "Buttons, several answers", agree: "Tick box", note: "Heading and text, no answer" };
const FORMATS = { any: "Anything", letters: "Letters only", digits: "Numbers only", code: "Letters and numbers only", zip: "US ZIP code" }, WHEN = { any: "Any date", past: "Only in the past", future: "Only today or later" };
const fresh = (type: FieldType): Field => fieldSchema.parse({ id: `f${Math.random().toString(36).slice(2, 10)}`, type, label: type === "agree" ? "I agree" : type === "note" ? "New heading" : "New question", options: hasOptions(type) ? ["First answer", "Second answer"] : [] });

/** Everything about one field. Only the rules that fit its type are shown. */
function FieldEditor({ f, i, before, set, errors }: { f: Field; i: number; before: Field[]; set: (x: Partial<Field>) => void; errors: Record<string, string> }) {
  const bad = (k: string) => errors[`fields.${i}.${k}`] ?? Object.entries(errors).find(([p]) => p.startsWith(`fields.${i}.${k}.`))?.[1], steer = before.filter((q) => canSteer(q.type)), parent = steer.find((q) => q.id === f.showIf?.field), asks = f.type !== "note";
  const text = (k: "label" | "help" | "placeholder" | "needText" | "badText", label: string, help = "") => <label className="a-label">{label}<input className="a-in" value={f[k]} onChange={(e) => set({ [k]: e.target.value })} />{help && <span className="a-help">{help}</span>}<Bad m={bad(k)} /></label>;
  const num = (k: "minLength" | "maxLength" | "min" | "max" | "minPick" | "maxPick" | "minAge", label: string) => <label className="a-label">{label}<input className="a-in" type="number" value={f[k] ?? ""} placeholder="No limit" step={k === "min" || k === "max" ? "any" : 1} onChange={(e) => set({ [k]: e.target.value === "" ? null : e.target.valueAsNumber })} /><Bad m={bad(k)} /></label>;
  const tick = (k: "required" | "wide" | "whole" | "us", label: string) => <label className="a-tick"><input type="checkbox" checked={f[k]} onChange={(e) => set({ [k]: e.target.checked })} />{label}</label>;
  const list = <T extends string>(label: string, now: T, all: Record<T, string>, on: (v: T) => void) => <label className="a-label">{label}<select className="a-in" value={now} onChange={(e) => on(e.target.value as T)}>{(Object.keys(all) as T[]).map((k) => <option key={k} value={k}>{all[k]}</option>)}</select></label>;
  return (
    <div className="a-field-body">
      <div className="a-grid">{text("label", f.type === "note" ? "Heading" : "Question")}{list("Type", f.type, NAMES, (type) => set({ type, options: hasOptions(type) && !f.options.length ? ["First answer", "Second answer"] : f.options, format: "any" }))}</div>
      {text("help", f.type === "note" ? "Text below the heading" : "Help text", asks ? "Small text below the question. Can stay empty." : "")}
      {hasOptions(f.type) && <label className="a-label">Answers, one on each line<textarea className="a-in" rows={Math.max(4, f.options.length + 1)} value={f.options.join("\n")} onChange={(e) => set({ options: e.target.value.split("\n") })} onBlur={() => set({ options: f.options.map((o) => o.trim()).filter(Boolean) })} /><Bad m={bad("options")} /></label>}
      {["text", "long", "email", "phone", "number", "select"].includes(f.type) && text("placeholder", f.type === "select" ? "Text before a choice is made" : "Example inside the empty field")}
      {asks && <div className="a-ticks">{tick("required", "Must be answered")}{!["note", "long"].includes(f.type) && tick("wide", "Full width")}{f.type === "number" && tick("whole", "Whole numbers only")}{f.type === "phone" && tick("us", "US and Canada numbers only")}</div>}
      {f.type === "text" && list("Allowed", f.format, FORMATS, (format) => set({ format }))}{f.type === "date" && <div className="a-grid">{list("Allowed", f.when, WHEN, (when) => set({ when }))}{num("minAge", "Lowest age (for a date of birth)")}</div>}
      {(f.type === "text" || f.type === "long") && <div className="a-grid">{num("minLength", "Fewest characters")}{num("maxLength", "Most characters")}</div>}{f.type === "number" && <div className="a-grid">{num("min", "Lowest number")}{num("max", "Highest number")}</div>}{f.type === "checks" && <div className="a-grid">{num("minPick", "Fewest answers")}{num("maxPick", "Most answers")}</div>}
      {asks && <div className="a-grid">{text("needText", "Message when it is empty", "Empty: the standard message.")}{!["agree", "select", "radio"].includes(f.type) && text("badText", "Message when it is not valid", "Empty: the standard message.")}</div>}
      <div className="a-grid"><label className="a-label">Show this field<select className="a-in" value={f.showIf?.field ?? ""} onChange={(e) => { const q = steer.find((x) => x.id === e.target.value); set({ showIf: q ? { field: q.id, is: q.type === "agree" ? YES : q.options[0] ?? "" } : null }); }}><option value="">Always</option>{f.showIf && !parent && <option value={f.showIf.field}>Only with a question that is gone</option>}{steer.map((q) => <option key={q.id} value={q.id}>Only when “{q.label}” is…</option>)}</select><Bad m={bad("showIf")} /></label>
        {f.showIf && parent && parent.type !== "agree" && <label className="a-label">this answer<select className="a-in" value={f.showIf.is} onChange={(e) => set({ showIf: { field: parent.id, is: e.target.value } })}>{!parent.options.includes(f.showIf.is) && <option>{f.showIf.is}</option>}{parent.options.map((o) => <option key={o}>{o}</option>)}</select></label>}</div>
    </div>
  );
}

export function FormEditor({ kind, start }: { kind: Kind; start: FormDef }) {
  const { draft: d, setDraft, errors, bar } = useDraft(start, (v: FormDef) => storeForm(kind, v)), [open, setOpen] = useState(""), [type, setType] = useState<FieldType>("text"), set = (x: Partial<FormDef>) => setDraft((o) => ({ ...o, ...x })), fields = (make: (f: Field[]) => Field[]) => setDraft((o) => ({ ...o, fields: make(o.fields) }));
  const text = (k: "link" | "title" | "text" | "callTitle" | "callText" | "fieldsTitle" | "button" | "privacy" | "thanksTitle" | "thanksText" | "closedText", label: string, long = false) => <label className="a-label">{label}{long ? <textarea className="a-in" rows={3} value={d[k]} onChange={(e) => set({ [k]: e.target.value })} /> : <input className="a-in" value={d[k]} onChange={(e) => set({ [k]: e.target.value })} />}<Bad m={errors[k]} /></label>;
  const move = (i: number, by: number) => fields((l) => { const n = [...l], [x] = n.splice(i, 1); n.splice(i + by, 0, x); return n; }), add = () => { const f = fresh(type); fields((l) => [...l, f]); setOpen(f.id); requestAnimationFrame(() => document.getElementById(`edit-${f.id}`)?.scrollIntoView({ block: "center" })); };
  return (<>
    <h1>{kind === "nurse" ? "Nurse form" : "Patient form"}</h1><p className="a-lead">Page: <a href={`/join/${kind}`} target="_blank">/join/{kind}</a></p>
    <div className="a-edit"><div>
      <section><h2>Booking</h2><label className="a-tick"><input type="checkbox" checked={d.on} onChange={(e) => set({ on: e.target.checked })} />This form is open, and its button is on the website</label>
        <label className="a-label">Call times<select className="a-in" value={d.booking} onChange={(e) => set({ booking: e.target.value as FormDef["booking"] })}><option value="must">A call must be booked to send the form</option><option value="offer">A call can be booked, but does not have to be</option><option value="off">No call times in this form</option></select><Bad m={errors.booking} /></label></section>
      <section><h2>Fields</h2><Bad m={errors.fields} />
        <ol className="a-fields">{d.fields.map((f, i) => { const on = open === f.id, wrong = Object.keys(errors).some((k) => k.startsWith(`fields.${i}.`)); return (
          <li key={f.id} id={`edit-${f.id}`} className={wrong ? "is-wrong" : undefined}><div className="a-field-head"><button type="button" className="a-field-open" aria-expanded={on} onClick={() => setOpen(on ? "" : f.id)}><b>{f.label || "Without a name"}</b><span>{NAMES[f.type]}{f.required && f.type !== "note" ? ", must be answered" : ""}{f.showIf ? ", only sometimes shown" : ""}{wrong ? ". Needs a correction" : ""}</span></button>
            <button type="button" className="a-mini" disabled={!i} onClick={() => move(i, -1)} aria-label={`Move “${f.label}” up`}>↑</button><button type="button" className="a-mini" disabled={i === d.fields.length - 1} onClick={() => move(i, 1)} aria-label={`Move “${f.label}” down`}>↓</button><button type="button" className="a-link" onClick={() => fields((l) => l.filter((x) => x.id !== f.id))} aria-label={`Remove “${f.label}”`}>Remove</button></div>
            {on && <FieldEditor f={f} i={i} before={d.fields.slice(0, i)} errors={errors} set={(x) => fields((l) => l.map((q) => (q.id === f.id ? { ...q, ...x } : q)))} />}</li>); })}</ol>
        <div className="a-row"><select className="a-in" aria-label="Type of the new field" value={type} onChange={(e) => setType(e.target.value as FieldType)}>{TYPES.map((t) => <option key={t} value={t}>{NAMES[t]}</option>)}</select><button type="button" className="a-btn" onClick={add}>Add field</button></div></section>
      <section><h2>Texts</h2><div className="a-grid">{text("link", "Button on the website")}{text("title", "Page title")}</div>{text("text", "Text below the title", true)}{d.booking !== "off" && <>{text("callTitle", "Title above the call times")}{text("callText", "Text above the call times", true)}</>}{text("fieldsTitle", "Title above the questions")}{text("button", "Send button")}{text("privacy", "Small text below the send button", true)}{text("thanksTitle", "Title after sending")}{text("thanksText", "Text after sending", true)}{text("closedText", "Text while the form is closed", true)}</section>
    </div><aside aria-label="Preview"><h2>Preview</h2><p className="a-help">Try it out. Nothing is sent from here.</p><div className="a-preview"><JoinForm kind={kind} def={d} preview /></div></aside></div>{bar}
  </>);
}
