import "server-only";
/** Slows down robots: at most n tries in some minutes from one address. Kept in memory, a restart forgets it. */
const seen = new Map<string, number[]>();
export function tooMany(what: string, who: string, n: number, minutes: number) {
  const now = Date.now(), from = now - minutes * 6e4, key = `${what}:${who}`, list = (seen.get(key) ?? []).filter((t) => t > from); if (seen.size > 5000) for (const [k, v] of seen) if (v[v.length - 1] < now - 36e5) seen.delete(k);
  if (list.length >= n) { seen.set(key, list); return true; } list.push(now); seen.set(key, list); return false;
}
/** The last address in the list was written by our own proxy, the ones before it can be invented by the visitor. */
export const addressOf = (h: Headers) => h.get("x-forwarded-for")?.split(",").pop()?.trim() || "unknown";
