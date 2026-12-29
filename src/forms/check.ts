import { YES, type Answers, type Field, type FormDef, type Kept } from "./types";
/** The rules of a form. The same code runs while someone fills it in and again on the server, so both always agree. */
const text = (v: unknown) => (typeof v === "string" ? v.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim() : "");
const EMAIL = /^[^\s@,;<>()"]+@[^\s@,;<>()"]+\.[A-Za-z]{2,}$/;
const FORMAT = { any: null, letters: [/^[\p{L}\p{M}][\p{L}\p{M}\s.'’-]*$/u, "Please use letters only"], digits: [/^\d+$/, "Please use numbers only"], zip: [/^\d{5}(-\d{4})?$/, "Please enter a ZIP code like 08904"], code: [/^[A-Za-z0-9-]+$/, "Please use letters and numbers only"] } as const;

/** Which fields are there right now. A field that hangs on another one is only there when that one is there too. */
export function shown(fields: Field[], a: Answers) {
  const there = new Set<string>();
  return fields.filter((f) => { const s = f.showIf; if (s) { if (!there.has(s.field)) return false; const v = a[s.field]; if (!(v === true ? s.is === YES : Array.isArray(v) ? v.includes(s.is) : v === s.is)) return false; } there.add(f.id); return true; });
}
/** "2325550100" and "+1 (232) 555-0100" become (232) 555-0100. Null: not a phone number. */
export function phone(v: string, us: boolean) {
  if (!/^\+?[\d\s().-]+$/.test(v)) return null; const d = v.replace(/\D/g, ""), n = d.length === 11 && d[0] === "1" ? d.slice(1) : d, abroad = v.startsWith("+") && d[0] !== "1";
  if (!abroad && /^[2-9]\d{2}[2-9]\d{6}$/.test(n)) return `(${n.slice(0, 3)}) ${n.slice(3, 6)}-${n.slice(6)}`; return !us && d.length >= 7 && d.length <= 15 ? (v.startsWith("+") ? `+${d}` : d) : null;
}
const age = (day: string, today: string) => Number(today.slice(0, 4)) - Number(day.slice(0, 4)) - (today.slice(5) < day.slice(5) ? 1 : 0);

/** One field. value: the answer, cleaned. problem: what to tell the visitor, or null. */
export function checkField(f: Field, raw: unknown, today: string): { value: string | string[]; problem: string | null } {
  const need = (standard: string) => f.needText || standard, bad = (standard: string) => f.badText || standard, many = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
  if (f.type === "note") return { value: "", problem: null };
  if (f.type === "agree") return raw === true ? { value: YES, problem: null } : { value: "", problem: f.required ? need("Please tick this box to go on") : null };
  if (f.type === "checks") {
    const v = Array.isArray(raw) ? f.options.filter((o) => raw.includes(o)) : []; if (!v.length) return { value: v, problem: f.required ? need("Please choose at least one") : null };
    if (f.minPick && v.length < f.minPick) return { value: v, problem: bad(`Please choose at least ${f.minPick}`) }; if (f.maxPick && v.length > f.maxPick) return { value: v, problem: bad(`Please choose at most ${f.maxPick}`) }; return { value: v, problem: null };
  }
  const v = text(raw).slice(0, 5000); if (!v) return { value: "", problem: f.required ? need(f.type === "select" || f.type === "radio" ? "Please choose one" : "Please fill this in") : null };
  if (f.type === "select" || f.type === "radio") return f.options.includes(v) ? { value: v, problem: null } : { value: "", problem: need("Please choose one") };
  if (f.type === "email") return { value: v, problem: v.length <= 254 && EMAIL.test(v) ? null : bad("Please check the email address") };
  if (f.type === "phone") { const p = phone(v, f.us); return { value: p ?? v, problem: p ? null : bad(f.us ? "Please enter a 10 digit phone number" : "Please check the phone number") }; }
  if (f.type === "number") {
    const n = Number(v); if (!/^-?\d+(\.\d+)?$/.test(v) || !Number.isFinite(n)) return { value: v, problem: bad("Please enter a number") }; if (f.whole && !Number.isInteger(n)) return { value: v, problem: bad("Please enter a whole number") };
    if (f.min !== null && n < f.min) return { value: v, problem: bad(`Please enter ${f.min} or more`) }; if (f.max !== null && n > f.max) return { value: v, problem: bad(`Please enter ${f.max} or less`) }; return { value: String(n), problem: null };
  }
  if (f.type === "date") {
    const d = new Date(`${v}T00:00:00Z`); if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v || v < "1900" || v > "2200") return { value: v, problem: bad("Please enter a full date") };
    if (f.when === "past" && v > today) return { value: v, problem: bad("This date is in the future") }; if (f.when === "future" && v < today) return { value: v, problem: bad("This date has passed") }; if (f.minAge !== null && age(v, today) < f.minAge) return { value: v, problem: bad(`You need to be at least ${f.minAge} years old`) }; return { value: v, problem: null };
  }
  const most = f.maxLength ?? (f.type === "long" ? 4000 : 300), rule = FORMAT[f.type === "text" ? f.format : "any"];
  if (f.minLength && v.length < f.minLength) return { value: v, problem: bad(`Please write at least ${many(f.minLength, "character")}`) }; if (v.length > most) return { value: v, problem: bad(`Please write at most ${many(most, "character")}`) };
  return { value: v, problem: rule && !rule[0].test(v) ? bad(rule[1]) : null };
}
/** The whole form. today: the date at the office, like 2027-01-04. */
export function checkForm(def: FormDef, a: Answers, today: string) {
  const errors: Record<string, string> = {}, kept: Kept[] = [];
  for (const f of shown(def.fields, a)) { const { value, problem } = checkField(f, a[f.id], today); if (problem) errors[f.id] = problem; else if (value.length) kept.push({ id: f.id, label: f.label, type: f.type, value }); }
  return { errors, kept };
}
