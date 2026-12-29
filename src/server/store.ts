import "server-only";
import { randomUUID } from "node:crypto";
import { FORMS, PLAN } from "@/forms/defaults";
import { openDays } from "@/forms/time";
import { formSchema, KINDS, planSchema, STATUS, type FormDef, type Kept, type Kind, type Plan, type Status } from "@/forms/types";
import { db, hasDb } from "./db";

export type Request = { id: string; kind: Kind; created: string; name: string; phone: string; answers: Kept[]; callAt: string | null; callMins: number | null; status: Status; note: string };
type Row = { id: string; kind: Kind; created: string; name: string; phone: string; answers: string; call_at: string | null; call_mins: number | null; status: Status; note: string };
const row = (r: unknown): Request => { const { call_at, call_mins, answers, ...x } = r as Row; return { ...x, answers: JSON.parse(answers), callAt: call_at, callMins: call_mins }; };

function setting<T>(key: string, read: (v: unknown) => T, standard: T): T {
  if (!hasDb()) return standard; const r = db().prepare("SELECT value FROM settings WHERE key = ?").get(key) as { value: string } | undefined; if (!r) return standard;
  try { return read(JSON.parse(r.value)); } catch (e) { console.error(`Setting "${key}" could not be read, using the standard one.`, (e as Error).message); return standard; }
}
const put = (key: string, value: unknown) => db().prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value").run(key, JSON.stringify(value));
export const getForm = (kind: Kind): FormDef => setting(`form:${kind}`, (v) => formSchema.parse(v), FORMS[kind]);
export const saveForm = (kind: Kind, def: FormDef) => { put(`form:${kind}`, def); };
export const getPlan = (): Plan => setting("plan", (v) => planSchema.parse(v), PLAN);
export const savePlan = (plan: Plan) => { put("plan", plan); };
/** The buttons on the website: one for each form that is open. */
export type Join = { kind: Kind; label: string; books: boolean };
export const getJoins = (): Join[] => KINDS.map((kind) => ({ kind, f: getForm(kind) })).filter((x) => x.f.on).map(({ kind, f }) => ({ kind, label: f.link, books: f.booking !== "off" }));

/** The times that are still free. */
export function freeDays(now = Date.now()) {
  const taken = hasDb() ? (db().prepare("SELECT call_at AS at, call_mins AS mins FROM requests WHERE call_at > ? AND status <> 'cancelled'").all(new Date(now - 864e5).toISOString()) as { at: string; mins: number }[]) : []; return openDays(getPlan(), taken, now);
}
/** Keeps a request. "taken": somebody else was faster, or the time is no longer on offer. */
export function addRequest(kind: Kind, answers: Kept[], callAt: string | null): Request | "taken" {
  const d = db(), name = String(answers.find((a) => a.id === "name")?.value ?? answers.find((a) => a.type === "text")?.value ?? "No name"), phone = String(answers.find((a) => a.type === "phone")?.value ?? ""), r: Request = { id: randomUUID(), kind, created: new Date().toISOString(), name, phone, answers, callAt, callMins: callAt ? getPlan().length : null, status: "new", note: "" };
  d.exec("BEGIN IMMEDIATE");
  try {
    if (callAt && !freeDays().some((x) => x.times.includes(callAt))) { d.exec("ROLLBACK"); return "taken"; }
    d.prepare("INSERT INTO requests (id, kind, created, name, phone, answers, call_at, call_mins) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").run(r.id, kind, r.created, name, phone, JSON.stringify(answers), callAt, r.callMins); d.exec("COMMIT"); return r;
  } catch (e) { if (d.isTransaction) d.exec("ROLLBACK"); throw e; }
}
export const PAGE = 40;
export function listRequests({ kind, status, page = 1 }: { kind?: Kind; status?: Status; page?: number }) {
  const where = [kind && "kind = ?", status && "status = ?"].filter(Boolean).join(" AND ") || "1 = 1", args = [kind, status].filter((x): x is Kind & Status => !!x), d = db();
  return { total: (d.prepare(`SELECT count(*) AS n FROM requests WHERE ${where}`).get(...args) as { n: number }).n, rows: d.prepare(`SELECT * FROM requests WHERE ${where} ORDER BY created DESC LIMIT ? OFFSET ?`).all(...args, PAGE, (page - 1) * PAGE).map(row) };
}
/** Calls that are still to come, and calls whose time has come but that nobody has marked yet. */
export const nextCalls = () => db().prepare("SELECT * FROM requests WHERE status = 'new' AND call_at IS NOT NULL ORDER BY call_at LIMIT 100").all().map(row);
export const allRequests = (kind: Kind) => db().prepare("SELECT * FROM requests WHERE kind = ? ORDER BY created DESC").all(kind).map(row);
export const getRequest = (id: string) => { const r = db().prepare("SELECT * FROM requests WHERE id = ?").get(id); return r ? row(r) : null; };
/** False: the call cannot come back, because its time has been given to somebody else. */
export function updateRequest(id: string, status: Status, note: string) {
  const d = db(), r = getRequest(id); if (!r || !(status in STATUS)) return false; d.exec("BEGIN IMMEDIATE");
  try {
    if (r.status === "cancelled" && status !== "cancelled" && r.callAt) { const from = Date.parse(r.callAt), to = from + (r.callMins ?? 0) * 6e4, other = d.prepare("SELECT call_at AS at, call_mins AS mins FROM requests WHERE id <> ? AND call_at IS NOT NULL AND status <> 'cancelled'").all(id) as { at: string; mins: number }[]; if (other.some((o) => Date.parse(o.at) < to && Date.parse(o.at) + o.mins * 6e4 > from)) { d.exec("ROLLBACK"); return false; } }
    d.prepare("UPDATE requests SET status = ?, note = ? WHERE id = ?").run(status, note, id); d.exec("COMMIT"); return true;
  } catch (e) { if (d.isTransaction) d.exec("ROLLBACK"); throw e; }
}
export const deleteRequest = (id: string) => { db().prepare("DELETE FROM requests WHERE id = ?").run(id); };
