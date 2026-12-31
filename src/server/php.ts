import "server-only";
import { cookies } from "next/headers";
export const COOKIE = "phoenix_admin";
export const API = process.env.PHP_API_URL || "http://127.0.0.1:8000";
export async function php<T>(fn: string, body: object = {}): Promise<T> {
  const token = (await cookies()).get(COOKIE)?.value ?? "";
  const r = await fetch(`${API}/internal/${fn}`, { method: "POST", cache: "no-store", headers: { "Content-Type": "application/json", "X-Admin-Token": token }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`PHP ${fn}: ${r.status}`);
  return (await r.json()).data as T;
}
