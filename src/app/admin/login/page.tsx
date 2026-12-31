import Image from "next/image";
import { redirect } from "next/navigation";
import { hasPassword, isAdmin } from "@/server/auth";
import { LoginForm } from "./LoginForm";
export const metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";
export default async function Login() {
  if (await isAdmin()) redirect("/admin");
  return <main className="a-login"><Image src="/brand/mark.webp" alt="" width={72} height={72} /><h1>Dashboard</h1>{(await hasPassword()) ? <LoginForm /> : <p>There is no password yet. Run <code>npm run admin:password</code> in the folder of the website, then load this page again.</p>}</main>;
}
