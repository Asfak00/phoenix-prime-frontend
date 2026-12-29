import { z } from "zod";
/** The shape of the two forms and of the call times. The dashboard writes it, the website and the server read it. Used in the browser and on the server. */
export const KINDS = ["nurse", "patient"] as const;
export type Kind = (typeof KINDS)[number];
export const isKind = (v: string): v is Kind => (KINDS as readonly string[]).includes(v);

export const TYPES = ["text", "long", "email", "phone", "number", "date", "select", "radio", "checks", "agree", "note"] as const;
export type FieldType = (typeof TYPES)[number];
/** Fields with a list of answers to choose from. */
export const hasOptions = (t: FieldType) => t === "select" || t === "radio" || t === "checks";
/** Fields other fields may depend on ("show only when"). */
export const canSteer = (t: FieldType) => hasOptions(t) || t === "agree";
export const YES = "Yes";

const line = (max: number) => z.string().trim().max(max, `At most ${max} characters`), need = (max: number, what: string) => line(max).min(1, `${what} is empty`);
const num = z.number().finite().nullable().default(null), count = z.number().int("Use a whole number").min(0, "Use 0 or more").max(4000, "At most 4000").nullable().default(null);

export const fieldSchema = z.object({
  id: z.string().regex(/^[a-z][a-z0-9_]{0,39}$/), type: z.enum(TYPES), label: need(300, "The question"), help: line(500).default(""), placeholder: line(200).default(""),
  required: z.boolean().default(false), wide: z.boolean().default(false), options: z.array(need(200, "An answer")).max(60, "At most 60 answers").default([]),
  /** Text rules */ minLength: count, maxLength: count, format: z.enum(["any", "letters", "digits", "zip", "code"]).default("any"),
  /** Number rules */ min: num, max: num, whole: z.boolean().default(true),
  /** How many boxes may be ticked */ minPick: count, maxPick: count,
  /** Date rules */ when: z.enum(["any", "past", "future"]).default("any"), minAge: z.number().int("Use a whole number").min(0).max(120, "At most 120").nullable().default(null),
  /** Phone: only numbers from the US and Canada, or any country */ us: z.boolean().default(true),
  /** Own words for the two kinds of mistakes. Empty: the standard sentence. */ needText: line(300).default(""), badText: line(300).default(""),
  showIf: z.object({ field: z.string(), is: z.string() }).nullable().default(null),
});
export type Field = z.infer<typeof fieldSchema>;

export const formSchema = z.object({
  on: z.boolean(), link: need(40, "The button on the website"), title: need(120, "The page title"), text: line(800),
  booking: z.enum(["must", "offer", "off"]), callTitle: need(120, "The title above the call times"), callText: line(500), fieldsTitle: line(120),
  button: need(60, "The send button"), privacy: line(800), thanksTitle: need(200, "The thank you title"), thanksText: line(800), closedText: need(500, "The text for a closed form"),
  fields: z.array(fieldSchema).min(1, "Add at least one field").max(60, "At most 60 fields"),
}).superRefine((f, ctx) => {
  const seen = new Map<string, Field>(); const say = (i: number, key: string, message: string) => ctx.addIssue({ code: "custom", path: ["fields", i, key], message });
  f.fields.forEach((q, i) => {
    if (seen.has(q.id)) say(i, "id", "Two fields have the same key");
    if (hasOptions(q.type)) { if (q.options.length < (q.type === "checks" ? 1 : 2)) say(i, "options", q.type === "checks" ? "Add at least one answer" : "Add at least two answers"); if (new Set(q.options).size !== q.options.length) say(i, "options", "Two answers are the same"); }
    for (const [a, b, key] of [[q.minLength, q.maxLength, "maxLength"], [q.min, q.max, "max"], [q.minPick, q.maxPick, "maxPick"]] as const) if (a !== null && b !== null && a > b) say(i, key, "The highest is lower than the lowest");
    if (q.type === "checks" && q.minPick !== null && q.minPick > q.options.length) say(i, "minPick", "There are not that many answers");
    if (q.showIf) { const p = seen.get(q.showIf.field); if (!p || !canSteer(p.type)) say(i, "showIf", "Choose a question with answers that stands above this one"); else if (p.type !== "agree" && !p.options.includes(q.showIf.is)) say(i, "showIf", `“${p.label}” no longer has the answer “${q.showIf.is}”`); }
    seen.set(q.id, q);
  });
  if (f.booking !== "off" && !f.fields.some((q) => q.type === "phone" && q.required && !q.showIf)) ctx.addIssue({ code: "custom", path: ["booking"], message: "To book calls, the form needs a phone field that is required and always shown" });
});
export type FormDef = z.infer<typeof formSchema>;

const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a time like 09:00");
export const dayKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((v) => !Number.isNaN(Date.parse(`${v}T00:00:00Z`)), "This date does not exist");
export const ZONES = ["America/New_York", "America/Chicago", "America/Denver", "America/Phoenix", "America/Los_Angeles", "America/Anchorage", "Pacific/Honolulu"] as const;
export const planSchema = z.object({
  zone: z.enum(ZONES), /** Minutes of one call */ length: z.number().int().min(10, "At least 10 minutes").max(180, "At most 180 minutes"),
  /** Hours between now and the first time on offer */ notice: z.number().min(0).max(336, "At most 336 hours"), /** How many days ahead can be booked */ ahead: z.number().int().min(1).max(120, "At most 120 days"),
  /** Sunday first. Each day has any number of times "from – to". */
  week: z.array(z.array(z.object({ from: clock, to: clock })).max(6)).length(7), off: z.array(dayKey).max(200),
}).superRefine((p, ctx) => p.week.forEach((d, i) => { const s = [...d].sort((a, b) => a.from.localeCompare(b.from)); if (s.some((r) => r.from >= r.to)) ctx.addIssue({ code: "custom", path: ["week", i], message: "The end must be later than the start" }); else if (s.some((r, k) => k > 0 && r.from < s[k - 1].to)) ctx.addIssue({ code: "custom", path: ["week", i], message: "These times overlap" }); }));
export type Plan = z.infer<typeof planSchema>;

export const STATUS = { new: "New", called: "Called", missed: "No answer", cancelled: "Cancelled" } as const;
export type Status = keyof typeof STATUS;
export type Value = string | string[] | boolean;
export type Answers = Record<string, Value>;
/** One answer as it is kept: with the question as it was asked, so old requests stay readable after the form has changed. */
export type Kept = { id: string; label: string; type: FieldType; value: string | string[] };
export type OpenDay = { day: string; times: string[] };
