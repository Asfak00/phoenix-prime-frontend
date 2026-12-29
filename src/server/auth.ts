import "server-only";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db, hasDb } from "./db";
/** The login of the dashboard: one password, set with "npm run admin:password". Only its scrypt hash and hashes of the session keys are kept. */
const COOKIE = "phoenix_admin", DAYS = 7, hash = (t: string) => createHash("sha256").update(t).digest("hex");
const saved = () => (hasDb() ? (db().prepare("SELECT value FROM settings WHERE key = 'password'").get() as { value: string } | undefined)?.value : undefined);
export const hasPassword = () => !!saved();
export async function signIn(password: string) {
  const s = saved(); if (!s) return false; const [salt, want] = s.split(":").map((x) => Buffer.from(x, "hex")), got = await new Promise<Buffer>((ok, no) => scrypt(password.normalize("NFKC"), salt, 64, { N: 65536, r: 8, p: 1, maxmem: 128 * 1024 * 1024 }, (e, k) => (e ? no(e) : ok(k)))); if (got.length !== want.length || !timingSafeEqual(got, want)) return false;
  const token = randomBytes(32).toString("base64url"), ends = Date.now() + DAYS * 864e5; db().prepare("DELETE FROM sessions WHERE ends < ?").run(Date.now()); db().prepare("INSERT INTO sessions (token, ends) VALUES (?, ?)").run(hash(token), ends);
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "strict", secure: !!process.env.NEXT_PUBLIC_SITE_URL?.startsWith("https://"), path: "/admin", maxAge: DAYS * 86400 }); return true;
}
export async function signOut() { const c = await cookies(), t = c.get(COOKIE)?.value; if (t) db().prepare("DELETE FROM sessions WHERE token = ?").run(hash(t)); c.set(COOKIE, "", { path: "/admin", maxAge: 0 }); }
export async function isAdmin() { const t = (await cookies()).get(COOKIE)?.value; return !!t && hasDb() && !!db().prepare("SELECT 1 FROM sessions WHERE token = ? AND ends > ?").get(hash(t), Date.now()); }
/** Every page and every action of the dashboard begins with this. */
export async function mustBeAdmin() { if (!(await isAdmin())) redirect("/admin/login"); }
