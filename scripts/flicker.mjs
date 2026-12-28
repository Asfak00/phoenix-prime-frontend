/* Surfaces lying exactly on top of each other flicker in 3D. This finds them, and lifts the smaller part by about a millimetre. */
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const NAMES = ["upper", "ground", "exterior", "panelL", "panelR"], GAP = 7e-4;

function parts(P, I) { /* which vertices belong to one solid piece */
  const n = P.getCount(), up = Int32Array.from({ length: n }, (_, i) => i), root = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, seen = new Map();
  for (let i = 0; i < n; i++) { const k = P.getElement(i, []).map((x) => Math.round(x * 2e4)).join(); if (seen.has(k)) up[root(i)] = root(seen.get(k)); else seen.set(k, i); }
  for (let i = 0; i < I.getCount(); i += 3) { const a = root(I.getScalar(i)); up[root(I.getScalar(i + 1))] = a; up[root(I.getScalar(i + 2))] = a; } return root;
}
function pairs(P, I, root) {
  const planes = new Map(), out = [];
  for (let i = 0; i < I.getCount(); i += 3) {
    const id = [I.getScalar(i), I.getScalar(i + 1), I.getScalar(i + 2)], t = id.map((x) => P.getElement(x, [])), c = cross(sub(t[1], t[0]), sub(t[2], t[0])), a = Math.hypot(...c) / 2; if (a < 1e-4) continue; const N = c.map((x) => x / a / 2); if (N[1] < -0.5 || N[2] < -0.5) continue;
    const d = dot(N, t[0]), f = { t, a, N, d, part: root(id[0]) }; for (const o of [0, 0.5]) { const k = `${N.map((x) => Math.round(x * 100)).join()}|${Math.floor(d / (GAP * 2) + o)}|${o}`; (planes.get(k) ?? planes.set(k, []).get(k)).push(f); }
  }
  for (const list of planes.values()) {
    if (list.length < 2) continue; const ax = list[0].N.map(Math.abs), k = ax.indexOf(Math.max(...ax)), [u, w] = [0, 1, 2].filter((x) => x !== k);
    const inside = (q, t) => { let s = 0; for (let i = 0; i < 3; i++) { const a = t[i], b = t[(i + 1) % 3], c = (b[u] - a[u]) * (q[w] - a[w]) - (b[w] - a[w]) * (q[u] - a[u]); if (Math.abs(c) < 1e-9) return false; const g = Math.sign(c); if (s && g !== s) return false; s = g; } return true; };
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { const [A, B] = list[i].a >= list[j].a ? [list[i], list[j]] : [list[j], list[i]]; if (A.part === B.part || Math.abs(A.d - B.d) > GAP * 0.6) continue; const c = [0, 1, 2].map((x) => (B.t[0][x] + B.t[1][x] + B.t[2][x]) / 3); if ([c, ...B.t.map((q) => q.map((x, m) => x * 0.8 + c[m] * 0.2))].some((q) => inside(q, A.t))) out.push([A, B]); }
  }
  return out;
}
const STEP = GAP * 1.7, MOST = STEP * 1.05; /* no part ever moves more than one step in a direction, so nothing is pushed through its neighbour */
export function fixFlicker(doc, tell = false) {
  for (const node of doc.getRoot().listNodes()) {
    if (!NAMES.includes(node.getName())) continue; const p = node.getMesh().listPrimitives()[0], P = p.getAttribute("POSITION"), I = p.getIndices(), root = parts(P, I), size = new Map(), moved = new Map(); let list = pairs(P, I, root); const first = list.length;
    for (let i = 0; i < I.getCount(); i += 3) { const t = [0, 1, 2].map((k) => P.getElement(I.getScalar(i + k), [])), k = root(I.getScalar(i)); size.set(k, (size.get(k) ?? 0) + Math.hypot(...cross(sub(t[1], t[0]), sub(t[2], t[0])))); }
    const room = (f) => { const m = moved.get(f.part) ?? [0, 0, 0]; return f.N.every((n, x) => Math.abs(m[x] + n * STEP) <= MOST); };
    for (let pass = 0; pass < 6 && list.length; pass++) {
      const move = new Map();
      for (const [A, B] of list) { const order = size.get(A.part) < size.get(B.part) || (size.get(A.part) === size.get(B.part) && A.part < B.part) ? [A, B] : [B, A], one = order.find(room); if (!one) continue; const m = move.get(one.part) ?? [0, 0, 0]; for (let x = 0; x < 3; x++) { const v = one.N[x] * STEP; if (Math.abs(v) > Math.abs(m[x])) m[x] = v; } move.set(one.part, m); }
      if (!move.size) break; for (const [k, m] of move) moved.set(k, (moved.get(k) ?? [0, 0, 0]).map((v, x) => v + m[x]));
      for (let i = 0; i < P.getCount(); i++) { const m = move.get(root(i)); if (m) P.setElement(i, P.getElement(i, []).map((x, k) => x + m[k])); } list = pairs(P, I, root);
    }
    const most = Math.max(0, ...[...moved.values()].map((m) => Math.hypot(...m))) * 1000; console.log(`${node.getName()}: ${first} flickering pairs, ${list.length} left, ${moved.size} parts moved, at most ${most.toFixed(1)} mm`);
    if (tell) for (const [A, B] of list) console.log("   left:", [0, 1, 2].map((x) => ((B.t[0][x] + B.t[1][x] + B.t[2][x]) / 3).toFixed(3)).join(" "), "normal", B.N.map((n) => n.toFixed(1)).join(" "), `${(B.a * 1e4).toFixed(1)} cm2`);
  }
}
