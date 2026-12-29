import * as THREE from "three";
import { height } from "./env";
import { Track, type Key } from "./track";

/**
 * The opening, once a day: the logo falls like a seed, the field springs up around it, a home builds itself, the people who live and
 * care there appear, and the phoenix rises and leads the camera to the first page. Times are in seconds.
 */
export const LAND = new THREE.Vector3(0, 0, 9), LENGTH = 7.2, TITLES = 6.05;
/** the people: how far to the side, how far in front of the house, which way they look, and when they appear */
export const FOLK = { maya: [-0.3, 11.3, 4, 3.0], rose: [0.42, 11.45, -4, 3.16], sam: [-1.75, 11.15, 12, 3.32], leo: [-1.02, 11.75, 10, 3.42], walter: [1.2, 11.2, -12, 3.54] } as const;
const step = THREE.MathUtils.smoothstep, clamp = THREE.MathUtils.clamp;
/** heavy things touch the ground at these moments, and the camera feels it: time, strength */
const HITS = [[0.02, 1], [0.62, 0.35], [0.95, 0.5], [1.9, 0.35], [2.3, 0.45], [2.72, 0.6], [4.35, 0.7]];

export class Story {
  t = 0; rate = 1; private cam: Track; private birds: Track; private v: number[] = []; private b: number[] = []; private said = new Set<number>();
  constructor(tall: boolean, F: number, private say: (name: "seed" | "folk" | "bird", at: THREE.Vector3) => void) {
    const K: Key[] = [], B: Key[] = [], z = tall ? 9 : 0, y = tall ? 1.4 : 0;
    /* position, target, view angle, time of day, window light, focus distance, tilt */
    const cam = (t: number, px: number, py: number, pz: number, tx: number, ty: number, tz: number, day: number, porch: number, focus: number, roll = 0, fov = F) => K.push({ s: t * 1000, v: [px, height(px, pz + z) + py + y * 0.4, pz + z, tx, ty, tz, fov, day, 0, 0, porch, 6, 0, focus, 0.55, roll, 0] });
    cam(0, -5.6, 2.3, 24.5, -0.3, 1.5, 6, 1.2, 0, 17, -3, F + 6); cam(0.9, -5.2, 2.9, 25.5, 0, 3.2, 0, 1.23, 0, 24, -2, F + 4); cam(2.2, 2.6, 3.4, 27, 0, 4.5, 0, 1.28, 0, 26, 1.5, F + 1); cam(2.9, 2.4, 2.5, 23.6, -0.1, 3.0, 5, 1.31, 1, 15, 1); cam(4.1, 0.8, 1.8, tall ? 14.5 : 18.4, -0.2, 1.75, 9, 1.33, 1, 7.2, 0); cam(5.0, 0.2, 3.2, 26, 0, 5.7, 0, 1.35, 0.9, 14, -2, F + 3); cam(6.2, 0.3, 6.2, 46, 0, 9, 0, 1.38, 0.6, 12, -1, F + 3);
    /* screen x, screen y, distance, heading, pitch, roll, glide, power, size, how visible */
    const bird = (t: number, ...v: number[]) => B.push({ s: t * 1000, v }); bird(0, 0.24, 0.3, 24, -30, -50, 0, 0, 1.2, 1, 0); bird(4.2, 0.26, 0.24, 21, -30, -62, 0, 0, 1.3, 1, 0); bird(4.4, 0.24, 0.42, 19, -36, -60, 6, 0, 1.4, 1.2, 1); bird(5.0, -0.12, 0.5, 11, -58, -34, 26, 0.1, 1.3, 1.1, 1); bird(5.7, -0.3, 0.18, 6.4, -86, -18, -12, 0.35, 1, 1, 1);
    this.cam = new Track(K); this.birds = new Track(B);
  }
  get done() { return this.t >= LENGTH; }
  /** Mixes the opening into the view of the page: all of it at first, nothing at the end. */
  play(dt: number, v: number[], b: number[]) {
    this.t = Math.min(LENGTH, this.t + dt * this.rate); const t = this.t, sv = this.cam.at(t * 1000, this.v), sb = this.birds.at(t * 1000, this.b), e = step(t, 5.1, LENGTH), q = step(t, 5.2, LENGTH - 0.1);
    /* sunrise at the end of the night and sunrise at the start of the page look the same, but have other numbers */
    const day = v[7] < 0.6 ? v[7] + 1.4 - 0.036 : v[7]; for (let i = 0; i < v.length; i++) v[i] = i === 7 ? THREE.MathUtils.lerp(sv[7], day, e) : THREE.MathUtils.lerp(sv[i], v[i], e); if (e > 0.98 && day > 1.36) v[7] = day - 1.364; if (b.length) for (let i = 0; i < b.length; i++) b[i] = THREE.MathUtils.lerp(sb[i], b[i], q); else b.push(...sb); if (!b.length) return;
    const once = (k: number, at: number, f: () => void) => { if (t >= at && !this.said.has(k)) { this.said.add(k); f(); } }; once(0, 0.02, () => this.say("seed", LAND.clone().setY(height(0, LAND.z) + 0.15))); Object.values(FOLK).forEach(([x, z, , at], i) => once(1 + i, at + 0.04, () => this.say("folk", new THREE.Vector3(x, height(x, z) + 0.2, z)))); once(9, 4.3, () => this.say("bird", new THREE.Vector3(3.4, 8.6, -1.2)));
  }
  get built() { return clamp((this.t - 0.4) / 2.5, 0, 1); }
  /** How far the ring of growing flowers has run. */
  get grown() { return this.t * 23 - 1; }
  /** The ground shakes a little when something heavy lands. */
  shake(at: THREE.Vector3) { let k = 0; for (const [h, p] of HITS) { const x = this.t - h; if (x > 0 && x < 1) k += p * Math.exp(-x * 7) * Math.sin(x * 46); } at.y += k * 0.11; at.x += k * 0.045; }
}
