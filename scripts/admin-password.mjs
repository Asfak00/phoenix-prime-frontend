/* Sets the password of the dashboard and signs everybody out: npm run admin:password */
import { randomBytes, scryptSync } from "node:crypto";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { DatabaseSync } from "node:sqlite";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const ask = (q) => new Promise((ok) => { const r = createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY }); r.on("close", () => ok(null)); r.question(q, (a) => { ok(a); r.close(); if (process.stdin.isTTY) process.stdout.write("\n"); }); if (process.stdin.isTTY) r._writeToOutput = (s) => { if (s.includes(q)) process.stdout.write(q); }; });
const stop = (m) => { console.error(m); process.exit(1); };
let one;
if (process.stdin.isTTY) { one = await ask("New password for the dashboard (12 characters or more, it stays hidden): "); if ((await ask("The same again: ")) !== one) stop("The two were not the same. Nothing was changed."); }
else { let all = ""; for await (const c of process.stdin) all += c; one = all.replace(/\r?\n$/, ""); }
if (!one || one.length < 12) stop("The password needs at least 12 characters. Nothing was changed.");
const dir = process.env.DATA_DIR || "data"; mkdirSync(dir, { recursive: true }); const db = new DatabaseSync(join(dir, "phoenix.db"), { timeout: 5000 }), salt = randomBytes(16), key = scryptSync(one.normalize("NFKC"), salt, 64, { N: 65536, r: 8, p: 1, maxmem: 128 * 1024 * 1024 });
db.exec("CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT; CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, ends INTEGER NOT NULL) STRICT; DELETE FROM sessions;");
db.prepare("INSERT INTO settings (key, value) VALUES ('password', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value").run(`${salt.toString("hex")}:${key.toString("hex")}`); db.close(); console.log("The password is set. Open /admin on the website to sign in.");
