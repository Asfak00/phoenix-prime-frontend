/** Values that follow the scroll. Between keys they move on one smooth curve that never overshoots and never stops dead. */
export type Key = { s: number; v: number[] };
export class Track {
  private m: number[][] = [];
  constructor(private k: Key[]) {
    k.sort((a, b) => a.s - b.s); const n = k.length, dim = k[0]?.v.length ?? 0;
    const d = Array.from({ length: Math.max(0, n - 1) }, (_, i) => k[i].v.map((x, j) => (k[i + 1].v[j] - x) / Math.max(1, k[i + 1].s - k[i].s)));
    this.m = k.map((_, i) => Array.from({ length: dim }, (_, j) => { const a = d[i - 1]?.[j] ?? 0, b = d[i]?.[j] ?? 0; if (i === 0 || i === n - 1 || a * b <= 0) return 0; const h0 = k[i].s - k[i - 1].s, h1 = k[i + 1].s - k[i].s, w1 = 2 * h1 + h0, w2 = h1 + 2 * h0; return (w1 + w2) / (w1 / a + w2 / b); }));
  }
  get empty() { return !this.k.length; }
  at(s: number, out: number[]) {
    const k = this.k, n = k.length; if (!n) return out; if (s <= k[0].s) return copy(k[0].v, out); if (s >= k[n - 1].s) return copy(k[n - 1].v, out);
    let lo = 0, hi = n - 1; while (hi - lo > 1) { const c = (lo + hi) >> 1; if (k[c].s <= s) lo = c; else hi = c; }
    const a = k[lo], b = k[hi], h = Math.max(1, b.s - a.s), t = (s - a.s) / h, t2 = t * t, t3 = t2 * t, A = 2 * t3 - 3 * t2 + 1, B = t3 - 2 * t2 + t, C = -2 * t3 + 3 * t2, E = t3 - t2;
    for (let j = 0; j < a.v.length; j++) out[j] = A * a.v[j] + B * h * this.m[lo][j] + C * b.v[j] + E * h * this.m[hi][j];
    return out;
  }
}
const copy = (a: number[], o: number[]) => { for (let i = 0; i < a.length; i++) o[i] = a[i]; return o; };
