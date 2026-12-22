// Часовая башня: каменный цоколь с порталом, кирпичный ствол, ярус с четырьмя циферблатами, звонница, шатёр со звездой.
import * as THREE from 'three';
import { K, mul, n2 } from './town-geo.js';
import { LANCET, WARM, BLANK } from './town-tex.js';
import { TOWER, groundHeight } from './layout.js';
import { wallM, shapeWindow, arch, sconce, wreath, bulb } from './town-house.js';

const PI = Math.PI, T = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z), RY = (a) => new THREE.Matrix4().makeRotationY(a);
export const DIAL_R = 3.72, BELL_Y = 40.35;

// снежный валик на квадратном карнизе: hi — полуширина у стены, ho — по краю
function ledge(KS, hi, ho, y, T0 = 0.42, seed = 1, n = 9) {
  const pr = [[1.0, -0.06], [1.05, 0.10], [1.0, 0.42], [0.82, 0.72], [0.45, 0.88], [-0.05, 1.1]];
  for (let k = 0; k < 4; k++) { KS.st.S = RY(k * PI / 2); KS.snow.grid(n, pr.length - 1, (i, j) => { const u = i / n * 2 - 1, [q, h] = pr[j], z = hi + (ho - hi) * q, nn = n2(u * 3.1 + seed * 5 + k * 9, j * 0.35 + seed), e = 0.72 + 0.6 * nn; return [u * (z + (j < 2 ? 0.02 : 0)), y + h * T0 * e, z + (j < 3 ? (nn - 0.5) * 0.12 : 0)]; }, null, 0xffffff); } KS.st.S = null;
}
const slab = (KS, h, y, t, col, kind = K.STONE) => { KS.st.S = null; KS.body.box(h * 2, t, h * 2, { y: y + t / 2 }, col, kind); };

export function tower(KS) {
  const { body, snow, glow } = KS, ST = 0xc9bca6, SD = 0xa89c8a, BR = 0xb87d62, IRON = 0x2a2522, GOLD = 0xffcf70; KS.place(TOWER.x, groundHeight(TOWER.x, TOWER.z), TOWER.z, TOWER.ry);
  // цоколь
  body.walls(11.8, 11.8, [-1.6, 0.4, 0.9], null, mul(SD, 0.8), K.STONE, 0.2); slab(KS, 5.75, 0.85, 0.18, SD); body.walls(10.9, 10.9, [0.9, 3, 6.5, 8.5], null, SD, K.STONE, 0.18);
  for (const x of [-1, 1]) for (const z of [-1, 1]) { body.box(1.7, 7.6, 1.7, { x: x * 4.85, y: 4.4, z: z * 4.85 }, mul(ST, 0.92), K.STONE); body.box(2.0, 0.24, 2.0, { x: x * 4.85, y: 7.6, z: z * 4.85 }, ST, K.STONE); }
  slab(KS, 5.6, 8.4, 0.26, ST); slab(KS, 5.82, 8.66, 0.24, ST); slab(KS, 5.68, 8.9, 0.22, mul(ST, 0.9)); ledge(KS, 4.8, 5.78, 9.1, 0.42, 3);
  // портал с колоннами
  const F = wallM(0, 10.9, 10.9); shapeWindow(KS, F, 0, 2.55, arch(2.5, 4.1, 12), { r: BLANK, bright: 0, trim: ST, t: 0.2, z: 0.02, gloss: 0 }); KS.st.S = F; body.poly(arch(2.2, 3.8, 12), { y: 2.5, z: 0.07 }, 0x6a3420, K.PLANK); body.box(0.06, 3.7, 0.05, { y: 2.4, z: 0.1 }, 0x24140e); for (const y of [1.3, 3.0]) for (const q of [-1, 1]) body.box(0.85, 0.08, 0.05, { x: q * 0.6, y, z: 0.11 }, IRON, K.IRON); wreath(KS, -0.56, 2.3, 0.2, 0.34); wreath(KS, 0.56, 2.3, 0.2, 0.34);
  for (const q of [-1, 1]) { body.cyl(0.26, 0.21, 3.7, 10, { x: q * 1.75, y: 0.75, z: 0.45 }, ST, K.STONE); body.box(0.66, 0.24, 0.66, { x: q * 1.75, y: 0.8, z: 0.45 }, ST, K.STONE); body.box(0.62, 0.24, 0.62, { x: q * 1.75, y: 4.5, z: 0.45 }, ST, K.STONE); sconce(KS, q * 2.65, 3.0, 0.04, 1.6); }
  body.box(4.5, 0.3, 1.05, { y: 4.78, z: 0.46 }, ST, K.STONE); body.poly([[-2.35, 0], [2.35, 0], [0, 1.15]], { y: 4.92, z: 0.92 }, ST, K.STONE, 0.95); snow.tube([[-2.45, 4.98, 0.5], [-1.2, 5.6, 0.5], [0, 6.2, 0.5], [1.2, 5.6, 0.5], [2.45, 4.98, 0.5]], (t) => 0.24 + 0.16 * Math.sin(PI * t), 7, { sz: 1.5, z: -0.2 }, 0xffffff); body.box(5.2, 0.4, 1.6, { y: 0.55, z: 0.8 }, SD, K.STONE); body.box(6.2, 0.4, 2.5, { y: 0.2, z: 1.2 }, SD, K.STONE); body.box(7.2, 0.6, 3.4, { y: -0.25, z: 1.6 }, SD, K.STONE); for (const q of [-1, 1]) snow.pillow(0.8, 0.5, 1.5, { x: q * 3.1, y: 0.2, z: 1.7 }, 0xffffff, 10, 3);
  for (const k of [1, 2, 3]) for (const x of [-2.1, 0, 2.1]) shapeWindow(KS, wallM(k, 10.9, 10.9), x, 4.5, arch(0.9, 2.9), { r: LANCET, bright: 0.8, depth: 0, trim: ST, t: 0.12, z: 0.04, cross: [1, 3] });
  // кирпичный ствол; лицевая грань плоская — здесь висит фото
  KS.st.S = null; body.walls(9.7, 9.7, [8.9, 10.5, 14, 18, 22, 24.4], null, BR, K.BRICK, 0.1); for (let i = 0; i < 26; i++) { const y = 9.55 + i * 0.57, L = i % 2 ? 0.95 : 0.62; for (let k = 0; k < 4; k++) { KS.st.S = RY(k * PI / 2); const w2 = i % 2 ? 0.95 : 0.62; body.box(w2, 0.5, 0.1, { x: 4.9 - w2 / 2, y, z: 4.86 }, mul(ST, 0.86 + 0.2 * n2(i, k)), K.PLAIN, '-z-y'); body.box(L === 0.95 ? 0.62 : 0.95, 0.5, 0.1, { x: -4.9 + (L === 0.95 ? 0.31 : 0.475), y, z: 4.86 }, mul(ST, 0.86 + 0.2 * n2(i, k + 5)), K.PLAIN, '-z-y'); } }
  for (const k of [1, 2, 3]) for (const [y, h] of [[13.2, 3.2], [19.6, 3.2]]) { const M = wallM(k, 9.7, 9.7); shapeWindow(KS, M, 0, y, arch(1.15, h), { r: WARM, bright: 0.85, depth: 0, trim: ST, t: 0.15, z: 0.04, cross: [1, 4] }); KS.st.S = M; body.box(1.8, 0.2, 0.45, { y: y - h / 2 - 0.15, z: 0.2 }, ST, K.STONE, '-z'); snow.pillow(0.85, 0.2, 0.26, { y: y - h / 2 - 0.05, z: 0.24 }, 0xffffff, 9, 2, 0, 0.1, 0); }
  // карниз под часами: зубцы, полки, снег
  slab(KS, 5.0, 24.2, 0.22, ST); slab(KS, 4.92, 24.4, 0.5, mul(ST, 0.6)); for (let k = 0; k < 4; k++) { KS.st.S = RY(k * PI / 2); for (let i = 0; i < 13; i++) { body.box(0.36, 0.42, 0.55, { x: (i / 12 - 0.5) * 9.9, y: 24.62, z: 5.12 }, ST, K.PLAIN, '-z+y'); body.box(0.36, 0.2, 0.3, { x: (i / 12 - 0.5) * 9.9, y: 24.36, z: 5.05 }, mul(ST, 0.9), K.PLAIN, '-z+y'); } } KS.st.S = null; slab(KS, 5.55, 24.84, 0.24, ST); slab(KS, 5.75, 25.08, 0.2, ST); ledge(KS, 4.95, 5.72, 25.26, 0.36, 7);
  // ярус часов
  KS.st.S = null; body.walls(10, 10, [25.2, 27, 30.5, 34, 35.8], null, ST, K.STONE, 0.12);
  for (let k = 0; k < 4; k++) {
    const M = wallM(k, 10, 10), S = M.clone().multiply(T(0, TOWER.clockY, 0.14)); KS.dials.push({ S, M: KS.st.M.clone(), r: DIAL_R, tower: true }); KS.st.S = M.clone().multiply(T(0, TOWER.clockY, 0)).multiply(new THREE.Matrix4().makeRotationX(PI / 2));
    body.lathe([[DIAL_R + 0.15, 0.2], [DIAL_R + 0.11, 0.36], [DIAL_R + 0.02, 0.36], [DIAL_R - 0.05, 0.24], [DIAL_R - 0.05, 0.1]], 40, null, GOLD, K.GOLD); body.lathe([[DIAL_R + 0.74, 0.0], [DIAL_R + 0.70, 0.30], [DIAL_R + 0.58, 0.40], [DIAL_R + 0.44, 0.34], [DIAL_R + 0.34, 0.46], [DIAL_R + 0.16, 0.44], [DIAL_R + 0.13, 0.2]], 40, null, mul(ST, 1.04), K.PLAIN);
    KS.st.S = M; for (const x of [-1, 1]) { body.box(0.95, 10.2, 0.26, { x: x * 4.6, y: 30.4, z: 0.12 }, mul(ST, 1.02), K.STONE, '-z'); for (const y of [26.6, 34.4]) { body.lathe([[0.50, 0], [0.46, 0.14], [0.36, 0.14], [0.30, 0]], 16, { x: x * 3.74, y, z: 0.02, rx: PI / 2 }, GOLD, K.GOLD); body.pillow(0.17, 0.17, 0.12, { x: x * 3.74, y, z: 0.03, rx: PI / 2 }, GOLD, 8, 3, K.GOLD, 0, 0); } }
    // снег лежит на верхней дуге обода и нижней полке
    snow.tube(Array.from({ length: 15 }, (_, i) => { const a = PI * (0.17 + 0.66 * i / 14); return [Math.cos(a) * (DIAL_R + 0.62), TOWER.clockY + Math.sin(a) * (DIAL_R + 0.66), 0.26]; }), (t) => 0.05 + 0.20 * Math.pow(Math.sin(PI * t), 0.8), 6, null, 0xffffff); KS.st.S = S; KS.dialHalos.push([KS.world(0, 0, 1.0), KS.world(0, 0, 2).sub(KS.world(0, 0, 1))]);
  }
  // верхний карниз, угловые пинакли
  KS.st.S = null; slab(KS, 5.2, 35.5, 0.22, ST); slab(KS, 5.05, 35.7, 0.35, mul(ST, 0.7)); for (let k = 0; k < 4; k++) { KS.st.S = RY(k * PI / 2); for (let i = 0; i < 19; i++) body.box(0.26, 0.28, 0.3, { x: (i / 18 - 0.5) * 10.2, y: 35.84, z: 5.3 }, ST, K.PLAIN, '-z+y'); } KS.st.S = null; slab(KS, 5.6, 35.98, 0.22, ST); slab(KS, 5.8, 36.18, 0.2, ST); ledge(KS, 3.7, 5.76, 36.36, 0.42, 11);
  for (const x of [-1, 1]) for (const z of [-1, 1]) { const m = { x: x * 4.75, z: z * 4.75 }; body.box(1.05, 1.0, 1.05, { ...m, y: 36.8 }, ST, K.STONE); body.box(1.25, 0.16, 1.25, { ...m, y: 37.3 }, ST, K.STONE); body.facet([[0.78, 0], [0.42, 0.5], [0.12, 1.75]], 4, { ...m, y: 37.38 }, 0x47605e, K.TILE, PI / 4); snow.lathe([[0.66, -0.04], [0.74, 0.08], [0.52, 0.36], [0.24, 0.7], [0.1, 1.05]], 9, { ...m, y: 37.38 }, 0xffffff); body.pillow(0.17, 0.17, 0.17, { ...m, y: 39.2 }, GOLD, 8, 5, K.GOLD, 0, -1.4); }
  // звонница: четыре пилона и арки
  const hb = 3.35, yb = 36.3, yt = 40.9, pw = 1.15; slab(KS, hb + 0.1, 36.25, 0.35, ST); for (const x of [-1, 1]) for (const z of [-1, 1]) { body.box(pw, yt - yb, pw, { x: x * (hb - pw / 2), y: (yt + yb) / 2, z: z * (hb - pw / 2) }, ST, K.STONE); body.box(pw + 0.2, 0.18, pw + 0.2, { x: x * (hb - pw / 2), y: 39.05, z: z * (hb - pw / 2) }, mul(ST, 1.05), K.STONE); }
  const op = hb - pw; for (let k = 0; k < 4; k++) { KS.st.S = RY(k * PI / 2); const N = 12, cy = 39.05; const cur = (i) => { const a = PI * (1 - i / N); return [Math.cos(a) * op, cy + Math.sin(a) * 1.35]; };
    body.grid(N, 1, (i, j) => { const [x, y] = cur(i); return [x, j ? yt : y, hb, x, j ? yt : y]; }, null, ST, K.STONE); body.grid(N, 1, (i, j) => { const [x, y] = cur(N - i); return [x, j ? yt : y, hb - pw, x, j ? yt : y]; }, null, mul(ST, 0.8), K.STONE); body.grid(N, 1, (i, j) => { const [x, y] = cur(i); return [x, y, hb - (j ? 0 : pw)]; }, null, mul(ST, 0.9), K.STONE); body.tube(Array.from({ length: N + 1 }, (_, i) => { const [x, y] = cur(i); return [x * 1.05, y + 0.08, hb + 0.04]; }), 0.1, 5, null, mul(ST, 1.08));
    for (let i = 0; i < 7; i++) body.lathe([[0.13, 0], [0.06, 0.15], [0.13, 0.35], [0.06, 0.6], [0.1, 0.7]], 6, { x: (i / 6 - 0.5) * op * 1.8, y: 36.6, z: hb - 0.35 }, ST); body.box(op * 2, 0.14, 0.34, { y: 37.36, z: hb - 0.35 }, ST); snow.pillow(op, 0.24, 0.26, { y: 37.42, z: hb - 0.35 }, 0xffffff, 12, 2, 0, 0.1, 0); }
  KS.st.S = null; body.box(hb * 2, 0.14, hb * 2, { y: yt - 0.05 }, 0x6a4a34, K.PLANK); body.box(5.2, 0.34, 0.34, { y: BELL_Y + 0.12 }, 0x5a3a24, K.WOOD); KS.halo(0, 38.4, 0, 0xff9c44, 3.6, 0.30);
  // шатёр: четыре вогнутые грани, люкарны, снег пластами
  slab(KS, 3.6, 40.8, 0.2, ST); slab(KS, 3.95, 40.98, 0.22, ST); const q2 = Math.SQRT2, pr = [[4.55, 0], [4.2, 0.12], [3.1, 1.0], [2.1, 2.25], [1.15, 3.9], [0.16, 5.6]], ya = 41.16; body.facet(pr.map(([r, y]) => [r * q2, y]), 4, { y: ya }, 0x3f5c5a, K.TILE, PI / 4); body.facet([[3.4 * q2, 0.0], [4.55 * q2, 0]].reverse(), 4, { y: ya - 0.02 }, 0x4a3426, K.PLANK, PI / 4);
  const at = (y) => { for (let e = 0; e < pr.length - 1; e++) if (y <= pr[e + 1][1]) return pr[e][0] + (pr[e + 1][0] - pr[e][0]) * (y - pr[e][1]) / (pr[e + 1][1] - pr[e][1]); return 0.16; };
  for (let k = 0; k < 4; k++) { KS.st.S = RY(k * PI / 2).multiply(T(0, ya, 0));
    // губа снега скруглена и волнится, верхний край рваный и сходит на нет
    snow.grid(12, 10, (i, j) => { const u = i / 12 * 2 - 1, wv = 0.75 + 0.6 * n2(u * 4.1 + k * 5.7, 1.9), top = 1.9 + 1.5 * n2(u * 2.2 + k * 7.3, 3.1) - 0.5 * Math.abs(u); if (j < 4) { const [dy, dr] = [[-0.05, 0.02], [0.02, 0.24], [0.20, 0.33], [0.40, 0.22]][j], r = pr[0][0] + dr * wv; return [u * r, dy * wv + (j ? 0.03 : 0), r]; }
      const t = (j - 3) / 7, y = 0.10 + (top - 0.10) * Math.pow(t, 1.15), r = at(y), th = (0.40 + 0.2 * n2(u * 3 + k, y * 2)) * Math.sqrt(Math.max(0, 1 - t ** 4)); return [u * r, y + th * 0.75, r + th * 0.55 - (j === 10 ? 0.05 : 0)]; }, null, 0xffffff);
    KS.st.S = RY(k * PI / 2 + PI / 4).multiply(T(0, ya, 0)); snow.tube([0.5, 1.4, 2.6, 3.9, 5.0].map((y) => [0, y + 0.1, at(y) * q2 + 0.02]), (t) => 0.17 * (1 - t * 0.75), 5, null, 0xffffff);
    const M = RY(k * PI / 2).multiply(T(0, ya + 1.25, 2.95)); KS.st.S = M; body.box(1.0, 1.1, 1.3, { y: 0.35, z: -0.55 }, ST, K.PLAIN, '-z-y'); body.poly([[-0.68, 0], [0.68, 0], [0, 0.85]], { y: 0.88, z: 0.16 }, ST, 0, 1.4); snow.tube([[-0.74, 0.92, -0.3], [-0.36, 1.44, -0.3], [0, 1.86, -0.3], [0.36, 1.44, -0.3], [0.74, 0.92, -0.3]], 0.17, 6, { sz: 2.2, z: 0.25 }, 0xffffff); shapeWindow(KS, M, 0, 0.42, arch(0.56, 0.86, 6), { r: WARM, bright: 0.9, depth: 0, trim: mul(ST, 1.1), t: 0.06, z: 0.12, cross: [1, 1] }); }
  // звезда
  KS.st.S = null; body.lathe([[0.2, 0], [0.09, 0.2], [0.24, 0.42], [0.07, 0.62], [0.05, 0.8]], 8, { y: ya + 5.5 }, GOLD, K.GOLD); const sy = ya + 6.95, P = [], N = 10; const S5 = []; for (let i = 0; i < N; i++) { const a = i / N * PI * 2, r = i % 2 ? 0.36 : 0.86; S5.push([Math.sin(a) * r, Math.cos(a) * r]); }
  for (const f of [1, -1]) for (let i = 0; i < N; i++) { const a = S5[i], b = S5[(i + 1) % N], A = f > 0 ? b : a, B = f > 0 ? a : b; P.length = 0; P.push(0, 0, 0.26 * f, A[0], A[1], 0, B[0], B[1], 0); const c = i % 2 ? [0.95, 0.52, 0.14] : [0.52, 0.25, 0.05]; glow.raw([...P], [0, 0, f, 0, 0, f, 0, 0, f], null, [0, 1, 2], { y: sy }, c); }
  KS.starPos = KS.world(0, sy, 0); { const p = KS.world(0, 0, 8.4); KS.lights.push([p.x, p.z, 1.1, 5]); } for (const [k, d] of [[1, 7.5], [3, 7.5], [2, 7.5]]) { KS.st.S = RY(k * PI / 2); const p = KS.world(0, 0, d); KS.lights.push([p.x, p.z, 0.6, 4.5]); } KS.st.S = null;
  // огоньки по краю шатра
  for (let k = 0; k < 4; k++) { KS.st.S = RY(k * PI / 2); for (let i = 0; i < 11; i++) bulb(KS, ((i + 0.5) / 11 - 0.5) * 8.6, 41.0, 4.42, 0xffbe62, 0.075, 0.4, 0.42); }
  KS.st.S = null;
}

// колокол и стрелки — отдельные подвижные сетки
export function bellGeometry(Geo) { const g = new Geo({}); g.lathe([[1.22, -2.35], [1.28, -2.3], [1.12, -2.0], [0.92, -1.5], [0.78, -0.9], [0.66, -0.45], [0.42, -0.2], [0.16, -0.12], [0.12, 0.1]], 28, null, 0xc88a3c); g.lathe([[0.12, -0.2], [0.55, -0.32], [0.70, -0.9], [0.84, -1.5], [1.02, -2.0], [1.22, -2.35]].map(([r, y]) => [r, y]), 24, null, 0x6a4018); for (const [r, y] of [[1.16, -2.1], [0.83, -1.12], [0.72, -0.62]]) g.lathe([[r, y - 0.05], [r + 0.05, y], [r, y + 0.05]], 28, null, 0xe0a850); return g.geometry(false); }
export function clapperGeometry(Geo) { const g = new Geo({}); g.cyl(0.05, 0.05, 1.9, 6, { y: -2.1 }, 0x3a2c22); g.pillow(0.2, 0.26, 0.2, { y: -2.25 }, 0x3a2c22, 10, 6, 0, 0, -1.5); return g.geometry(false); }

// кованые стрелки: единичный радиус циферблата, смотрят вверх
export function handGeometry(Geo, hour) {
  const g = new Geo({}), COL = 0x15100d, d = 0.028; const z = hour ? 0.055 : 0.095; const sym = (h) => [...h, ...h.slice().reverse().filter(([x]) => x > 1e-6).map(([x, y]) => [-x, y])];
  const part = (h) => g.poly(sym(h), { z }, COL, 0, d);
  if (hour) { part([[0.030, -0.13], [0.024, 0.0], [0.022, 0.26]]); part([[0.0221, 0.25], [0.085, 0.36], [0.075, 0.43], [0.030, 0.49], [0.018, 0.56], [0.0000001, 0.64]]); g.lathe([[0.0001, 0.05], [0.062, 0.05], [0.062, 0]], 18, { y: 0, z: z - 0.02, rx: PI / 2 }, COL); }
  else { part([[0.036, -0.24], [0.020, -0.12], [0.016, 0.0], [0.013, 0.60]]); part([[0.0131, 0.59], [0.040, 0.68], [0.034, 0.73], [0.012, 0.78], [0.0000001, 0.93]]); g.lathe([[0.05, 0], [0.05, 0.04], [0.0001, 0.05]], 18, { y: -0.2, z: z - 0.03, rx: PI / 2 }, COL); g.lathe([[0.045, 0], [0.045, 0.045], [0.0001, 0.055]], 16, { z: z - 0.01, rx: PI / 2 }, 0xd9a441); }
  return g.geometry(false);
}
