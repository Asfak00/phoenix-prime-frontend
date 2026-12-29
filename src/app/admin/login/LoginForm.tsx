"use client";
import { useActionState } from "react";
import { login } from "../actions";
export function LoginForm() {
  const [problem, act, busy] = useActionState(login, "");
  return <form action={act}><label className="a-label">Password<input className="a-in" type="password" name="password" autoComplete="current-password" required autoFocus aria-describedby="login-problem" /></label><p className="a-bad" id="login-problem" role="alert">{problem}</p><button className="a-btn is-main" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button></form>;
}
