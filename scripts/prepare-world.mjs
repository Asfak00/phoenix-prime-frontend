/* Packs the 3D house for the web.  node scripts/prepare-world.mjs <bake folder> */
import { createHash } from "node:crypto"; import { copyFile, mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises"; import path from "node:path";
import { NodeIO } from "@gltf-transform/core"; import { ALL_EXTENSIONS, EXTMeshoptCompression } from "@gltf-transform/extensions"; import { dedup, prune, quantize, reorder, weld } from "@gltf-transform/functions"; import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer"; import { fixFlicker } from "./flicker.mjs";
const src = process.argv[2], out = path.resolve("public/world"); if (!src) throw new Error("Give the bake folder"); await mkdir(out, { recursive: true }); await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder, "meshopt.decoder": MeshoptDecoder }), doc = await io.read(path.join(src, "house-raw.glb"));
roundClock(doc); boardEdges(doc); seamBoard(doc); fixFlicker(doc);
/* Positions stay exact and nodes stay untouched, because moving parts turn around their own pivots. */
await doc.transform(weld(), dedup(), prune({ keepAttributes: true }), reorder({ encoder: MeshoptEncoder, target: "size" }), quantize({ pattern: /^(TEXCOORD_0|NORMAL)$/, quantizeTexcoord: 16, quantizeNormal: 8 }));
for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) { const a = p.getAttribute("POSITION"), v = a.getArray(); for (let i = 0; i < v.length; i++) v[i] = Math.round(v[i] * 8192) / 8192; }
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.write(path.join(out, "house.glb"), doc); await copyFile(path.join(src, "parts.json"), path.join(out, "parts.json")); console.log("house.glb", Math.round((await stat(path.join(out, "house.glb"))).size / 1024), "KB");
/* Browsers keep these files for a year. A new mark in the address makes them fetch a changed one. */
const h = createHash("sha256"); for (const f of (await readdir(out, { recursive: true })).sort()) if ((await stat(path.join(out, f))).isFile()) h.update(await readFile(path.join(out, f))); const mark = h.digest("hex").slice(0, 8); await writeFile("src/world/version.ts", `export const V = "${mark}";\n`); console.log("version", mark);

/* The clock face is drawn on a square. Cut it to a circle so its corners do not show behind the round frame. */
function roundClock(doc) {
  const p = doc.getRoot().listNodes().find((n) => n.getName() === "ground").getMesh().listPrimitives()[0], P = p.getAttribute("POSITION"), I = p.getIndices(), C = [-1.8, 1.78], R = 0.4, tri = [];
  for (let i = 0; i < I.getCount(); i += 3) { const id = [0, 1, 2].map((k) => I.getScalar(i + k)), t = id.map((k) => P.getElement(k, [])); if (t.every((q) => Math.abs(Math.abs(q[0] - C[0]) - R) < 2e-3 && Math.abs(Math.abs(q[1] - C[1]) - R) < 2e-3) && Math.abs(t[0][2] - t[1][2]) < 1e-3 && Math.abs(t[0][2] - t[2][2]) < 1e-3) tri.push({ i, id, t }); }
  if (tri.length !== 2) { console.log("clock face not found", tri.length); return; }
  const { id, t } = tri[0], sems = p.listSemantics(), was = P.getCount(), N = 64, at = [[C[0], C[1]], ...Array.from({ length: N }, (_, k) => [C[0] + R * Math.cos((k / N) * 2 * Math.PI), C[1] + R * Math.sin((k / N) * 2 * Math.PI)])];
  const d = (t[1][1] - t[2][1]) * (t[0][0] - t[2][0]) + (t[2][0] - t[1][0]) * (t[0][1] - t[2][1]), w = at.map(([x, y]) => { const a = ((t[1][1] - t[2][1]) * (x - t[2][0]) + (t[2][0] - t[1][0]) * (y - t[2][1])) / d, b = ((t[2][1] - t[0][1]) * (x - t[2][0]) + (t[0][0] - t[2][0]) * (y - t[2][1])) / d; return [a, b, 1 - a - b]; });
  for (const q of sems) { const A = p.getAttribute(q), k = A.getElementSize(), old = A.getArray(), arr = new old.constructor(old.length + at.length * k); arr.set(old); const e = id.map((x) => A.getElement(x, [])); w.forEach((m, j) => { for (let x = 0; x < k; x++) arr[(was + j) * k + x] = m[0] * e[0][x] + m[1] * e[1][x] + m[2] * e[2][x]; }); A.setArray(arr); }
  const skip = new Set(tri.map((q) => q.i)), ix = []; for (let i = 0; i < I.getCount(); i += 3) if (!skip.has(i)) ix.push(I.getScalar(i), I.getScalar(i + 1), I.getScalar(i + 2));
  const front = (t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[1][1] - t[0][1]) * (t[2][0] - t[0][0]) > 0; for (let k = 0; k < N; k++) { const a = was + 1 + k, b = was + 1 + ((k + 1) % N); ix.push(was, ...(front ? [a, b] : [b, a])); } I.setArray(new Uint32Array(ix)); console.log("clock face is round");
}

/* The underside of a wall board is thinner than one dot of the light picture, so it took colours from whatever lies next to it there. Let it use the colour of the board itself. */
function boardEdges(doc) {
  let n = 0;
  for (const name of ["exterior", "panelL", "panelR"]) {
    const p = doc.getRoot().listNodes().find((q) => q.getName() === name).getMesh().listPrimitives()[0], P = p.getAttribute("POSITION"), U = p.getAttribute("TEXCOORD_0"), I = p.getIndices(), face = new Map(), thin = [], key = (q) => q.map((x) => Math.round(x * 5000)).join();
    for (let i = 0; i < I.getCount(); i += 3) {
      const id = [0, 1, 2].map((k) => I.getScalar(i + k)), t = id.map((k) => P.getElement(k, [])), a = t[1].map((x, k) => x - t[0][k]), b = t[2].map((x, k) => x - t[0][k]), c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], L = Math.hypot(...c); if (L < 1e-9) continue; const ny = c[1] / L, span = [0, 2].map((k) => Math.max(...t.map((q) => q[k])) - Math.min(...t.map((q) => q[k])));
      if (ny < -0.9 && Math.min(...span) < 0.04 && Math.max(...span) > 0.12) thin.push({ id, t, long: span[0] > span[1] ? 0 : 2 }); else if (Math.abs(ny) < 0.35) { const u = id.map((k) => U.getElement(k, [])), m = [0, 1].map((x) => (u[0][x] + u[1][x] + u[2][x]) / 3); id.forEach((k, j) => { const c = key(t[j]); if (!face.has(c) || L > face.get(c)[2]) face.set(c, [u[j][0] * 0.6 + m[0] * 0.4, u[j][1] * 0.6 + m[1] * 0.4, L]); }); }
    }
    /* first the outer edge, which touches the board, then the inner edge takes the same colour */
    const near = new Map(); for (const { t, long } of thin) t.forEach((q) => { const f = face.get(key(q)); if (f) { const k = Math.round(q[1] * 200) + "|" + long; (near.get(k) ?? near.set(k, []).get(k)).push([q[long], f, q[long ? 0 : 2]]); } });
    for (const { id, t, long } of thin) id.forEach((k, j) => { const q = t[j], list = near.get(Math.round(q[1] * 200) + "|" + long)?.filter((w) => Math.abs(w[2] - q[long ? 0 : 2]) < 0.06); if (!list?.length) return; let best = list[0]; for (const w of list) if (Math.abs(w[0] - q[long]) < Math.abs(best[0] - q[long])) best = w; if (Math.abs(best[0] - q[long]) < 0.02) { U.setElement(k, best[1].slice(0, 2)); n++; } });
  }
  console.log("board undersides corrected:", n);
}
/* A trim board over the line where the two front walls meet: a copy of the one at the corner of the house, with the same light. */
function seamBoard(doc) {
  const p = doc.getRoot().listNodes().find((q) => q.getName() === "panelR").getMesh().listPrimitives()[0], P = p.getAttribute("POSITION"), I = p.getIndices(), keep = [];
  for (let i = 0; i < I.getCount(); i += 3) { const id = [0, 1, 2].map((k) => I.getScalar(i + k)), t = id.map((k) => P.getElement(k, [])); if (t.every((q) => q[0] > 7.055 && q[0] < 7.205 && q[2] > 0.06 && q[2] < 0.175) && !t.every((q) => q[2] < 0.1345 && q[0] > 7.19)) keep.push(id); }
  const tall = Math.max(...keep.flat().map((k) => P.getElement(k, [])[1])); if (keep.length < 4 || tall < 5) { console.log("corner board not found", keep.length, tall); return; }
  const used = [...new Set(keep.flat())], was = P.getCount(), map = new Map(used.map((k, j) => [k, was + j]));
  for (const q of p.listSemantics()) { const A = p.getAttribute(q), k = A.getElementSize(), old = A.getArray(), arr = new old.constructor(old.length + used.length * k); arr.set(old); used.forEach((v, j) => { const e = A.getElement(v, []); if (q === "POSITION") e[0] -= 7.13; for (let x = 0; x < k; x++) arr[(was + j) * k + x] = e[x]; }); A.setArray(arr); }
  const old = I.getArray(), ix = new Uint32Array(old.length + keep.length * 3); ix.set(old); keep.flat().forEach((k, j) => (ix[old.length + j] = map.get(k))); I.setArray(ix); console.log("seam board:", keep.length, "triangles,", tall.toFixed(2), "m high");
}
