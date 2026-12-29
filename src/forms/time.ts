import type { OpenDay, Plan } from "./types";
/** Everything about call times. A time is always kept as a moment in UTC and shown in the time zone of the office. */
const MIN = 60_000, DAY = 86_400_000, made = new Map<string, Intl.DateTimeFormat>();
const fmt = (zone: string, o: Intl.DateTimeFormatOptions) => { const k = zone + JSON.stringify(o); let f = made.get(k); if (!f) made.set(k, (f = new Intl.DateTimeFormat("en-US", { timeZone: zone, ...o }))); return f; };
/** The clock on the wall in a zone, written as if it were UTC. */
const wall = (t: number, zone: string) => { const p = Object.fromEntries(fmt(zone, { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(t).map((x) => [x.type, x.value])); return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second); };
/** "2027-01-04" and minutes after midnight in a zone, as a moment. Null: that time does not exist, because the clocks go forward. */
function moment(day: string, minutes: number, zone: string) { const want = Date.parse(`${day}T00:00:00Z`) + minutes * MIN; let t = want - (wall(want, zone) - want); t += want - wall(t, zone); return wall(t, zone) === want ? t : null; }
const minutes = (c: string) => +c.slice(0, 2) * 60 + +c.slice(3);

export const todayIn = (zone: string, now = Date.now()) => new Date(wall(now, zone)).toISOString().slice(0, 10);
/** Every time that can still be booked. taken: the calls that are already in the calendar. */
export function openDays(plan: Plan, taken: { at: string; mins: number }[], now = Date.now()): OpenDay[] {
  const first = Date.parse(`${todayIn(plan.zone, now)}T00:00:00Z`), busy = taken.map((c) => [Date.parse(c.at), Date.parse(c.at) + c.mins * MIN]), soon = now + plan.notice * 60 * MIN, days: OpenDay[] = [];
  for (let i = 0; i <= plan.ahead; i++) {
    const date = new Date(first + i * DAY), day = date.toISOString().slice(0, 10); if (plan.off.includes(day)) continue; const times: string[] = [];
    for (const r of [...plan.week[date.getUTCDay()]].sort((a, b) => a.from.localeCompare(b.from))) for (let m = minutes(r.from); m + plan.length <= minutes(r.to); m += plan.length) {
      const t = moment(day, m, plan.zone); if (t === null || t < soon) continue; const end = t + plan.length * MIN; if (!busy.some(([a, b]) => t < b && end > a)) times.push(new Date(t).toISOString());
    }
    if (times.length) days.push({ day, times });
  }
  return days;
}
export const showTime = (iso: string, zone: string) => fmt(zone, { hour: "numeric", minute: "2-digit" }).format(Date.parse(iso));
export const showDay = (iso: string, zone: string) => fmt(zone, { weekday: "long", month: "long", day: "numeric" }).format(Date.parse(iso));
export const showShort = (iso: string, zone: string) => fmt(zone, { weekday: "short", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }).format(Date.parse(iso));
/** The parts of a day button. */
export const dayParts = (iso: string, zone: string) => ({ week: fmt(zone, { weekday: "short" }).format(Date.parse(iso)), day: fmt(zone, { month: "short", day: "numeric" }).format(Date.parse(iso)) });
/** "Eastern Time" */
export const zoneName = (zone: string) => fmt(zone, { timeZoneName: "longGeneric" }).formatToParts(0).find((p) => p.type === "timeZoneName")?.value ?? zone;
