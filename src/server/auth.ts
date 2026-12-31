import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE, php } from "./php";
export const hasPassword = () => php<boolean>("hasPassword");
export async function signIn(password: string) {
  const token = await php<string | null>("login", { password }); if (!token) return false;
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "strict", secure: !!process.env.NEXT_PUBLIC_SITE_URL?.startsWith("https://"), path: "/admin", maxAge: 7 * 86400 }); return true;
}
export async function signOut() { await php("logout").catch(() => {}); (await cookies()).set(COOKIE, "", { path: "/admin", maxAge: 0 }); }
export async function isAdmin() { if (!(await cookies()).get(COOKIE)?.value) return false; try { return await php<boolean>("me"); } catch { return false; } }
export async function mustBeAdmin() { if (!(await isAdmin())) redirect("/admin/login"); }
