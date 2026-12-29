"use client";
import { useRef, useState } from "react";
import type { SiteContent } from "@/content/types";
import { stage } from "./Stage";

const API = process.env.NEXT_PUBLIC_CONTACT_API_URL;
type Name = "name" | "email" | "phone" | "message";

/** Sends to your REST API when NEXT_PUBLIC_CONTACT_API_URL is set. Without it, the visitor's own email app opens with the message ready. */
export function ContactForm({ text, mailTo, subject }: { text: SiteContent["contact"]["form"]; mailTo: string; subject: string }) {
  const [state, setState] = useState<"idle" | "sending" | "sent" | "mail">("idle"), [errors, setErrors] = useState<Partial<Record<Name, string>>>({}), [problem, setProblem] = useState(""), form = useRef<HTMLFormElement>(null), done = useRef<HTMLDivElement>(null);
  const finish = (s: "sent" | "mail") => { setState(s); if (s === "sent") stage.world?.celebrate(); requestAnimationFrame(() => done.current?.focus()); };
  const send = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault(); if (state === "sending") return; const raw = Object.fromEntries(new FormData(e.currentTarget)) as Record<Name | "website", string>, v = Object.fromEntries((["name", "email", "phone", "message"] as Name[]).map((k) => [k, (raw[k] ?? "").trim()])) as Record<Name, string>, bad: Partial<Record<Name, string>> = {};
    if (!v.name) bad.name = text.needName; if (v.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) bad.email = text.badEmail; else if (!v.email && !v.phone) bad.email = text.needReply; if (!v.message) bad.message = text.needMessage;
    setErrors(bad); setProblem(""); const first = Object.keys(bad)[0]; if (first) { form.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus(); return; }
    if (raw.website) return finish("sent"); /* hidden field, only robots fill it */
    if (!API) { location.href = `mailto:${mailTo}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(`${v.message}\n\n${[v.name, v.email, v.phone].filter(Boolean).join("\n")}`)}`; return finish("mail"); }
    setState("sending");
    try { const r = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(v) }); if (!r.ok) throw new Error(String(r.status)); finish("sent"); } catch { setProblem(text.failed); setState("idle"); }
  };
  if (state === "sent" || state === "mail") return <div className="thanks" ref={done} tabIndex={-1} role="status"><h2>{state === "sent" ? text.thanksTitle : text.mailTitle}</h2><p>{state === "sent" ? text.thanksText : <>{text.mailText} <a href={`mailto:${mailTo}`}>{mailTo}</a>.</>}</p></div>;
  const field = (name: Name, type = "text", auto = "") => { const p = { id: `f-${name}`, name, "aria-invalid": errors[name] ? true : undefined, "aria-describedby": errors[name] ? `e-${name}` : undefined } as const; return <div className={`field field-${name}`} data-cue="view"><label htmlFor={p.id}>{text[name]}</label>{name === "message" ? <textarea {...p} rows={5} maxLength={4000} required /> : <input {...p} type={type} autoComplete={auto} maxLength={200} required={name === "name"} />}{errors[name] && <p className="field-error" id={`e-${name}`}>{errors[name]}</p>}</div>; };
  return (
    <form ref={form} className="form" onSubmit={send} noValidate>
      <h2 data-cue="view">{text.title}</h2>
      {field("name", "text", "name")}{field("email", "email", "email")}{field("phone", "tel", "tel")}{field("message")}
      <div className="trap" aria-hidden><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
      {problem && <p className="field-error" role="alert">{problem}</p>}
      <button className="btn btn-ember" data-cue="view" disabled={state === "sending"}>{state === "sending" ? text.sending : text.button}</button>
      {text.privacy && <p className="form-note" data-cue="view">{text.privacy}</p>}
    </form>
  );
}
