// Улица: дороги и тропинки, фонари, гирлянды, заборчики, ёлки и заснеженные деревья, скамейки, бочки, дрова, указатели, почтовый ящик.
import * as THREE from 'three';
import { K, mul, n2, sm } from './town-geo.js';
import { ARROW, SIGN } from './town-tex.js';
import { garland } from './town-house.js';
import { LAMPS, LOTS, SQUARE, TOWER, TUNNEL, PHOTO_SLOTS, POND, BRIDGE, rng, groundHeight, nearestTrack, riverDist, pondDist } from './layout.js';
import { cameraAt } from './timeline.js';

const PI = Math.PI, IRON = 0x24211f, OAK = 0x5a3a26, FIR = 0x2f5a34, RED = 0xb02a20;

// ---------- дороги: pts — ось, w — полуширина, k — насколько расчищено ----------
export const ROADS = [
  { pts: [[-9, 4.5], [-13, 0], [-20, -3.2], [-26, -4.5], [-29.5, -7.5]], w: 1.5, k: 0.62 }, // к западным домам
  { pts: [[-22, -3.8], [-26, -11], [-24.5, -18], [-19, -23.5], [-12, -27.8], [-3, -27.8], [6, -28.5], [16, -27], [23, -27], [28.5, -20], [30.5, -12], [30.5, -2], [30, 8], [27.5, 16.5], [20, 26.5], [14, 29.2], [6, 29.5], [1, 28.5]], w: 1.7, k: 0.66 }, // кольцевая улица
  { pts: [[3.5, -17], [6, -23], [9.6, -30.5]], w: 2.4, k: 0.85 }, // к башне
  { pts: [[17, -3.6], [24, -3.8], [31, -4]], w: 1.3, k: 0.7 }, // переулок между лавками
  { pts: [[2.5, 11], [2.5, 19], [1.5, 28.5]], w: 1.6, k: 0.72 }, // на юг
  { pts: [[1.5, 20], [-3, 18.5], [-6.5, 16]], w: 1.2, k: 0.5 }, // к катку
  { pts: [[14, 29.2], [18, 31.5], [18.6, 34]], w: 1.6, k: 0.75 }, // к вокзалу
  { pts: [[16, 8.5], [21.5, 17.5], [28.5, 14.5]], w: 1.5, k: 0.66 }, // к церкви
  { pts: [[-9, 3], [-8, 6.5]], w: 1.4, k: 0.55 },
];
const segD = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };
// расстояние до края расчищенного (меньше нуля — на дороге)
export function roadEdge(x, z) { let d = Math.hypot(x - SQUARE.x, z - SQUARE.z) - SQUARE.r - 0.6; for (const r of ROADS) for (let i = 0; i < r.pts.length - 1; i++) d = Math.min(d, segD(x, z, r.pts[i], r.pts[i + 1]) - r.w); return d; }
// двери -> улица, прогулочные следы в снегу, санный след
export const TRAILS = [[[-31.5, -16], [-27, -14]], [[-19, -26], [-20, -23]], [[-10, -30], [-9.5, -28]], [[24, -29.5], [22, -27]], [[25, -19], [28, -18.5]], [[31, 7], [30, 6]], [[35, -13.5], [30.5, -12]], [[20, 21], [22, 23.4]], [[10.5, 20.5], [10, 25], [9, 29]], [[28, 29.5], [22, 27]], [[5.3, 32.5], [5, 29.5]], [[-3, 25], [-14, 28.6], [-24, 27.8], [-30, 24]], [[-24, -4], [-25, 2], [-29, 6], [-33, 9.5]], [[-37, 3], [-33, 0.5], [-28, -3]], [[-14, 4], [-22, 2], [-27, -2]], [[40, -6], [37, -9], [31, -11]], [[41.5, 2], [36, 1.5], [30.6, 1]], [[34, 24], [38, 27], [41, 22], [39, 13]], [[-2, 44], [-8, 39], [-14, 33], [-13, 28.5]], [[13, 41], [8, 41.5], [2, 40], [2, 30]], [[-16, -40], [-13, -39], [-6.5, -39], [2, -40]]];
export const SLED = [[[-26, 1], [-20, 0.2], [-13.5, 2.4], [-9.5, 6]], [[-10, 30.5], [-4, 33], [3, 32.4], [12, 33.5]], [[36, 24.5], [31, 23], [27, 19.5]], [[-3, -23], [-9, -21], [-16, -15.5], [-17.5, -8], [-14, -2]]];

// ---------- фонарь ----------
export function lamp(KS, l, i) {
  const { body, fine, snow, glow } = KS, y = groundHeight(l.x, l.z), dt = KS.detail > 0.7 ? 7 : 5, onSq = i < 7; KS.place(l.x, y, l.z, (i * 2.39) % PI);
  body.lathe([[0.36, -0.4], [0.36, 0.14], [0.27, 0.2], [0.25, 0.52], [0.15, 0.66], [0.11, 0.8]], dt, null, IRON, K.IRON, true); body.lathe([[0.095, 0.75], [0.06, 3.95]], dt, null, IRON, K.IRON); for (const [yy, r] of [[1.15, 0.13], [2.7, 0.105], [3.92, 0.12]]) body.lathe([[0.06, yy - 0.06], [r, yy], [0.06, yy + 0.06]], dt, null, IRON, K.IRON);
  for (const q of [-1, 1]) body.tube([[0, 3.35, 0], [q * 0.26, 3.46, 0], [q * 0.40, 3.68, 0], [q * 0.30, 3.88, 0], [q * 0.20, 3.78, 0]], 0.028, 3, null, IRON, K.IRON); body.box(1.0, 0.045, 0.045, { y: 3.7 }, IRON, K.IRON); for (const q of [-1, 1]) body.pillow(0.055, 0.055, 0.055, { x: q * 0.52, y: 3.7 }, IRON, 6, 3, K.IRON, 0, -1.4);
  body.lathe([[0.0001, 4.0], [0.2, 4.08], [0.2, 4.16]], 6, null, IRON, K.IRON, true); glow.facet([[0.17, 4.16], [0.29, 4.82]], 6, null, [0.62, 0.30, 0.085]); glow.lathe([[0.03, 4.18], [0.075, 4.38], [0.02, 4.62]], 5, null, [1, 0.72, 0.36]);
  for (let k = 0; k < 6; k++) { const a = k / 6 * PI * 2; fine.tube([[Math.sin(a) * 0.185, 4.14, Math.cos(a) * 0.185], [Math.sin(a) * 0.305, 4.84, Math.cos(a) * 0.305]], 0.018, 3, null, IRON, K.IRON); } body.facet([[0.40, 4.82], [0.34, 4.92], [0.13, 5.14], [0.05, 5.26]], 6, null, IRON, K.IRON); body.lathe([[0.05, 5.24], [0.075, 5.32], [0.0001, 5.46]], 6, null, IRON, K.IRON); snow.lathe([[0.33, 4.87], [0.385, 4.92], [0.35, 5.02], [0.21, 5.14], [0.0001, 5.2]], 8, null, 0xffffff); snow.pillow(0.52, 0.2, 0.5, { y: 0.0 }, 0xffffff, 10, 3, 0, 0.2);
  if (onSq || i % 3 === 0) { const H = Array.from({ length: 15 }, (_, k) => { const t = k / 14, a = t * PI * 6; return [Math.sin(a) * 0.12, 0.95 + t * 2.3, Math.cos(a) * 0.12]; }); fine.tube(H, 0.07, 3, null, FIR, K.FIR); for (const q of [-1, 1]) { body.box(0.34, 0.2, 0.07, { x: q * 0.17, y: 3.18, z: 0.15, rz: q * 0.4 }, RED, 0, '-z'); body.box(0.1, 0.42, 0.05, { x: q * 0.1, y: 2.92, z: 0.15, rz: q * 0.25 }, mul(RED, 0.8)); } }
  KS.halo(0, 4.5, 0, 0xffa04a, 1.45, 0.72); KS.halo(0, 4.5, 0, 0xff9038, 3.6, 0.10);
}

// ---------- ель: ярусы с рваным краем, на каждом — своя снежная лапа ----------
export function pine(KS, x, z, h, seed, tone = 1) {
  const { body, snow } = KS, y = groundHeight(x, z), R0 = h * 0.31, hq = KS.detail > 0.7, N = h > 6.5 ? 7 : h > 4.2 ? 6 : 4, B = (h > 5 ? 7 : 6) - (hq ? 0 : 1), seg = B * 2, col = mul([0.044, 0.125, 0.074], tone); KS.place(x, y, z, seed * 2.4); KS.st.soft = 0.55; KS.st.warp = (v) => { const k = Math.max(0, v.y / h); v.x += Math.sin(seed * 5.1) * 0.05 * h * k * k; v.z += Math.cos(seed * 3.7) * 0.05 * h * k * k; };
  body.cyl(h * 0.028, h * 0.015, h * 0.3, 6, { y: -0.3 }, 0x4a3020, K.WOOD, false);
  for (let t = 0; t < N; t++) { // ярус — зонтик из лап: гребни чётные, провалы между ними нечётные
    const u = t / N, r = R0 * Math.pow(1 - u, 0.82) + 0.10, y0 = h * (0.09 + 0.80 * Math.pow(u, 0.95)), hT = h * 0.25 * (1 - u * 0.3), sd = seed * 9 + t * 3.3, tip = (j) => 0.86 + 0.34 * n2((j % seg) * 1.7 + sd, sd), an = (j) => -(j / seg * PI * 2 + t * 1.31 + (j % 2 ? 0 : (n2((j % seg) * 2.9, sd) - 0.5) * 0.22)), V = (j) => j % 2;
    const surf = (j, k) => { const e = tip(j), v = V(j), rr = r * (v ? 0.62 : e) * (1 - k); return [rr + 0.02, y0 + hT * Math.pow(k, 0.92) + r * (v ? -0.05 * Math.sin(PI * Math.min(1, k * 1.2)) - 0.02 : 0.10 * Math.sin(PI * k) - 0.17 * e * (1 - k) ** 2)]; }, P = (j, rr, yy) => [Math.sin(an(j)) * rr, yy, Math.cos(an(j)) * rr];
    body.grid(2, seg, (i, j) => { const [a, b] = surf(j, [0, 0.42, 1][i]); return P(j, a, b); }, null, (vx, vy, vz, id) => mul(col, id <= seg ? (id % 2 ? 0.8 : 1.9) : id % 2 ? 0.45 : 1), K.FIR);
    if (t < 2) body.grid(1, seg, (i, j) => { const q = seg - j, [a, b] = surf(q, 0); return i ? P(q, 0.05, b + hT * 0.35) : P(q, a, b); }, null, mul(col, 0.3), K.FIR);
    // на каждой лапе — своя капля снега: острая к кончику, пухлая посередине
    const th = 0.045 + h * 0.012, da = PI / B; for (let q = 0; q < B; q++) { const j = q * 2, load = 0.7 + 0.5 * n2(q * 1.9 + sd * 1.7, sd + 4), ks = [0.015, 0.17, 0.52, 0.96], wd = [0.30, 0.74, 0.68, 0.9], up = [0.45, 1.25, 1.5, 0.7]; snow.grid(3, 2, (i, s) => { const c = s - 1, [ra, ya] = surf(j, ks[i]), [rb, yb] = surf(j + 1, ks[i]), w = wd[i] * load * Math.abs(c), rr = ra + (rb - ra) * w, a = an(j) - c * da * wd[i] * load; return [Math.sin(a) * rr, ya + (yb - ya) * w + (c ? -0.015 : up[i] * th * (0.8 + 0.5 * load)) + (i ? 0 : -0.02), Math.cos(a) * rr]; }, null, 0xffffff); }
  }
  snow.pillow(0.07 + h * 0.008, 0.26, 0.07 + h * 0.008, { y: h * 0.985 }, 0xffffff, 6, 2); snow.pillow(R0 * 0.55, 0.26, R0 * 0.55, { y: 0 }, 0xffffff, 8, 1); KS.st.warp = null; KS.st.soft = 0;
}

// ---------- голое дерево в инее: ветки со снегом сверху ----------
export function bareTree(KS, x, z, h, seed, lights = false) {
  const { body, fine, snow } = KS, R = rng(5000 + seed * 97); KS.place(x, groundHeight(x, z), z, seed); const BARK = 0x4c3f38, deep = KS.detail > 0.7 ? 3 : 2;
  const go = (p, a, tilt, len, r, d) => {
    const n = d > 1 ? 2 : 3, P = [p]; let q = [...p]; for (let i = 1; i <= n; i++) { const tt = tilt + (R() - 0.5) * 0.4 - 0.05 * i, aa = a + (R() - 0.5) * 0.45; q = [q[0] + Math.sin(tt) * Math.cos(aa) * len / n, q[1] + Math.cos(tt) * len / n, q[2] + Math.sin(tt) * Math.sin(aa) * len / n]; P.push(q); }
    (d > 1 ? fine : body).tube(P, (t) => r * (1 - 0.45 * t), d === 1 ? 4 : d ? 3 : 6, null, BARK, K.WOOD); if (d && d < deep) snow.tube(P.map(([X, Y, Z], i) => [X, Y + r * (1 - 0.45 * i / n) * 0.62 + 0.012, Z]), (t) => (r * (1 - 0.45 * t) * 0.78 + 0.012) * Math.min(1, 0.3 + 3 * t, 0.25 + 3 * (1 - t)), 4, null, 0xffffff);
    if (lights && d === 1) garland(KS, P[1], P[n], 0.02, 0.3, { r: 0.045, halo: 0.3, i: 0.42 }); if (d >= deep) return; const m = [5, 4, 2][d]; for (let i = 0; i < m; i++) { const at = d ? 0.35 + 0.65 * (i + 1) / m : 0.55 + 0.45 * (i + 1) / m, f = at * n, i0 = Math.min(n - 1, Math.floor(f)), g = f - i0, A = P[i0], B = P[i0 + 1]; go([0, 1, 2].map((q) => A[q] + (B[q] - A[q]) * g), a + (d ? (i % 2 ? 1 : -1) * (0.5 + R() * 0.5) : i / m * PI * 2 + R() * 0.8), i === m - 1 ? tilt * 0.8 + 0.1 : Math.min(1.15, tilt * 0.7 + 0.35 + R() * 0.35), len * (d ? 0.50 + R() * 0.16 : 0.72 + R() * 0.25), r * (d ? 0.46 : 0.5), d + 1); }
  };
  go([0, -0.2, 0], 0, 0.05, h * 0.42, h * 0.026, 0); snow.pillow(0.5, 0.25, 0.5, null, 0xffffff, 9, 2);
}

// ---------- штакетник вдоль ломаной в координатах мира ----------
export function fence(KS, pts, col = 0xd8d0c0) {
  const { body, fine, snow } = KS; for (let s = 0; s < pts.length - 1; s++) { const [ax, az] = pts[s], [bx, bz] = pts[s + 1], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 1.5)), ry = -Math.atan2(bz - az, bx - ax);
    for (let i = 0; i < n; i++) { const t0 = i / n, x0 = ax + (bx - ax) * t0, z0 = az + (bz - az) * t0, x1 = ax + (bx - ax) * (t0 + 1 / n), z1 = az + (bz - az) * (t0 + 1 / n), l = L / n, ga = groundHeight(x0, z0), gb = groundHeight(x1, z1), g = (ga + gb) / 2, rz = Math.atan2(gb - ga, l); KS.place((x0 + x1) / 2, g, (z0 + z1) / 2, ry); KS.st.S = new THREE.Matrix4().makeRotationZ(rz);
      body.box(0.13, 1.35, 0.13, { x: -l / 2, y: 0.45 }, col, K.WOOD, '-y'); snow.pillow(0.12, 0.13, 0.12, { x: -l / 2, y: 1.13 }, 0xffffff, 6, 2); for (const y of [0.4, 0.82]) body.box(l, 0.07, 0.05, { y }, col, K.WOOD); const m = Math.round(l / 0.27); for (let k = 1; k < m; k++) { const x = (k / m - 0.5) * l, h = 0.98 + 0.05 * Math.sin(k * 5 + i * 3); fine.box(0.12, h, 0.03, { x, y: h / 2 - 0.05, z: 0.04, rz: 0.03 * Math.sin(k * 7 + i) }, mul(col, 0.88 + 0.2 * n2(k * 3.1, i)), K.WOOD, '-y+y'); } snow.pillow(l / 2, 0.12, 0.08, { y: 0.92, z: 0.03 }, 0xffffff, 8, 1, 0, 0.5, 0); }
  } KS.st.S = null;
}

function bench(KS, x, z, ry) { const { body, snow } = KS; KS.place(x, groundHeight(x, z) + 0.02, z, ry); for (const q of [-1, 1]) { body.tube([[q * 0.85, 0, 0.25], [q * 0.85, 0.42, 0.22], [q * 0.85, 0.46, -0.2], [q * 0.85, 1.0, -0.36]], 0.04, 4, null, IRON, K.IRON); body.box(0.07, 0.45, 0.07, { x: q * 0.85, y: 0.2, z: -0.2 }, IRON, K.IRON); } for (let i = 0; i < 4; i++) body.box(2.0, 0.05, 0.11, { y: 0.48, z: 0.24 - i * 0.135 }, 0x7a4a2c, K.WOOD); for (let i = 0; i < 3; i++) body.box(2.0, 0.12, 0.04, { y: 0.64 + i * 0.16, z: -0.25 - i * 0.05, rx: -0.3 }, 0x7a4a2c, K.WOOD); snow.pillow(0.98, 0.18, 0.27, { y: 0.5, z: 0.03 }, 0xffffff, 12, 3, 0, 0.15, -0.1); snow.pillow(1.0, 0.10, 0.07, { y: 1.02, z: -0.36 }, 0xffffff, 10, 2, 0, 0.3, 0); }
function barrel(KS, x, z, s = 1) { const { body, snow } = KS; KS.place(x, groundHeight(x, z), z, x * 3); const p = [[0.27, -0.1], [0.34, 0.25], [0.36, 0.5], [0.34, 0.75], [0.28, 1.0], [0.0001, 1.0]].map(([r, y]) => [r * s, y * s]); body.lathe(p, 11, null, 0x7c5030, K.PLANK); for (const y of [0.22, 0.78]) body.lathe([[0.345 * s, (y - 0.04) * s], [0.355 * s, (y + 0.04) * s]], 11, null, IRON, K.IRON, true); snow.pillow(0.32 * s, 0.24 * s, 0.32 * s, { y: 0.98 * s }, 0xffffff, 10, 3, 0, 0.1, -0.1); }
function crate(KS, x, z, ry, s = 0.8, fill = 0) { const { body, snow } = KS; KS.place(x, groundHeight(x, z), z, ry); body.box(s, s * 0.8, s, { y: s * 0.38 }, 0x8a6038, K.PLANK, '-y'); for (const y of [0.1, 0.7]) body.box(s * 1.05, s * 0.09, s * 1.05, { y: y * s }, 0x9a6c42, K.WOOD); if (fill) for (let i = 0; i < 9; i++) body.pillow(0.13, 0.13, 0.13, { x: (i % 3 - 1) * s * 0.28, y: s * 0.8, z: (Math.floor(i / 3) - 1) * s * 0.28 }, fill, 7, 3, 0, 0, -0.4); else snow.pillow(s * 0.54, 0.2, s * 0.54, { y: s * 0.78 }, 0xffffff, 10, 3, 0, 0.15, -0.1); }
function woodpile(KS, x, z, ry, n = 7, m = 4) { const { body, snow } = KS; KS.place(x, groundHeight(x, z), z, ry); const r = 0.13; for (let j = 0; j < m; j++) for (let i = 0; i < n - (j % 2); i++) { const px = (i - (n - 1) / 2 + (j % 2) / 2) * r * 2.05, py = r + j * r * 1.78; body.lathe([[r, -0.5], [r, 0.49], [r * 0.97, 0.5], [0.0001, 0.5]], 6, { x: px, y: py, rx: PI / 2, ry: 0 }, (a, b) => (Math.abs(b) > 0.49 ? 0xd2a468 : 0x5a4030)); } snow.pillow(n * r * 1.08, 0.3, 0.6, { y: m * r * 1.72 }, 0xffffff, 14, 3, 0, 0.18, -0.1); for (const q of [-1, 1]) body.box(0.1, 1.2, 0.1, { x: q * (n * r + 0.1), y: 0.5 }, OAK, K.WOOD); }
function signpost(KS, x, z, list) { const { body, snow, win } = KS; KS.place(x, groundHeight(x, z), z, 0); body.box(0.16, 3.1, 0.16, { y: 1.35 }, OAK, K.WOOD); snow.pillow(0.17, 0.2, 0.17, { y: 2.88 }, 0xffffff, 8, 3); list.forEach(([i, ry], k) => { KS.st.S = new THREE.Matrix4().makeRotationY(ry).setPosition(0, 2.55 - k * 0.42, 0); const p = [[-0.15, -0.17], [1.25, -0.17], [1.5, 0], [1.25, 0.17], [-0.15, 0.17]]; for (const f of [0, PI]) { const q = f ? p.map(([a, b]) => [-a, b]).reverse() : p; body.poly(q, { z: f ? -0.12 : 0.12, ry: f }, 0x6b4226, K.WOOD, f ? 0 : 0.24); } for (const f of [0, PI]) win.rect(1.24, 0.31, { x: 0.62, z: f ? -0.13 : 0.13, ry: f }, { r: ARROW(i), bright: 0.34, depth: 0, gloss: 0 }); snow.pillow(0.72, 0.1, 0.08, { x: 0.6, y: 0.16, z: 0.1 }, 0xffffff, 9, 2, 0, 0.2, 0); }); KS.st.S = null; }
function postbox(KS, x, z, ry) { const { body, snow, win } = KS; KS.place(x, groundHeight(x, z), z, ry); body.cyl(0.1, 0.08, 0.9, 8, null, IRON, K.IRON); body.box(0.72, 0.78, 0.5, { y: 1.25 }, 0xa82c20, K.PLAIN); body.grid(6, 1, (i, j) => { const a = PI * i / 6; return [Math.cos(a) * 0.38, 1.64 + Math.sin(a) * 0.17, (j ? -1 : 1) * 0.27]; }, null, 0xa82c20); body.box(0.44, 0.05, 0.04, { y: 1.5, z: 0.26 }, 0x1a0f0c); win.rect(0.62, 0.17, { y: 1.22, z: 0.262 }, { r: SIGN(5), bright: 0.5, depth: 0, gloss: 0 }); snow.pillow(0.44, 0.24, 0.34, { y: 1.74 }, 0xffffff, 12, 3, 0, 0.12, -0.2); }
function sleigh(KS, x, z, ry) { const { body, snow } = KS; KS.place(x, groundHeight(x, z) + 0.05, z, ry); for (const q of [-0.3, 0.3]) { body.tube([[-0.75, 0.06, q], [0.5, 0.05, q], [0.82, 0.16, q], [0.92, 0.42, q], [0.80, 0.5, q]], 0.03, 4, null, IRON, K.IRON); for (const u of [-0.45, 0.35]) body.box(0.05, 0.3, 0.05, { x: u, y: 0.2, z: q }, 0x8a2c20, K.WOOD); } for (let i = 0; i < 4; i++) body.box(1.35, 0.045, 0.14, { x: -0.05, y: 0.37, z: -0.27 + i * 0.18 }, 0xa8452e, K.WOOD); snow.pillow(0.5, 0.12, 0.3, { x: -0.1, y: 0.39 }, 0xffffff, 9, 2); }

// ---------- можно ли поставить дерево высотой h: дома, рельсы, вода, дороги, полёт камеры, видимость фото и башни ----------
const cam = [], sight = []; { const p = new THREE.Vector3(), q = new THREE.Vector3(); for (let t = 3.9; t <= 13.05; t += 0.1) { cameraAt(t, p, q); cam.push(p.toArray()); } const see = (t0, t1, x, y, z, r) => { for (let t = t0; t <= t1; t += 0.12) { cameraAt(t, p, q); sight.push([p.x, p.y, p.z, x, y, z, r]); } }; for (const s of PHOTO_SLOTS) if (s.kind !== 'frame') for (const o of [-0.45, 0, 0.45]) see(s.t0, s.t1, s.pos.x + s.n.z * s.maxW * o, s.pos.y - s.maxH * 0.42, s.pos.z - s.n.x * s.maxW * o, 1.2); see(4.6, 6.1, BRIDGE.cx, 6, BRIDGE.cz, 2.5); see(4.9, 6, BRIDGE.cx, 5, 14, 2); see(4.9, 7, POND.x, 0, POND.z, 3); see(6.4, 8.6, TOWER.x, 14, TOWER.z, 3); see(6, 8.4, 3, 3, -3, 3); }
export function treeOK(x, z, h, r) {
  const R = Math.hypot(x, z); if (R > 62.5 - r * 0.5) return false; if (nearestTrack(x, z).d < 3.4 + r) return false; if (riverDist(x, z) < 5.5 + r * 0.4) return false; if (pondDist(x, z) < 1.28 + r * 0.05) return false; if (roadEdge(x, z) < 0.6 + r) return false; if (((x - TUNNEL.cx) / TUNNEL.rx) ** 2 + ((z - TUNNEL.cz) / TUNNEL.rz) ** 2 < 1.12) return false; if (Math.hypot(x - TOWER.x, z - TOWER.z) < 9.5 + r) return false;
  for (const l of LOTS) if (Math.hypot(x - l.x, z - l.z) < Math.max(l.w, l.d) * 0.62 + 0.6 + r) return false; for (const l of LAMPS) if (Math.hypot(x - l.x, z - l.z) < 1.2 + r) return false;
  for (const l of LOTS) if (l.type === 'shop' || l.type === 'church' || l.type === 'station') for (const d of [5, 9, 13]) if (Math.hypot(x - l.x - Math.sin(l.ry) * d, z - l.z - Math.cos(l.ry) * d) < 4.5 + r) return false;
  for (const p of PHOTO_SLOTS) { if (p.kind === 'frame') continue; const dx = x - p.pos.x, dz = z - p.pos.z, u = Math.abs(dx * p.n.z - dz * p.n.x), w = Math.abs(dx * p.n.x + dz * p.n.z); if (u < p.maxW / 2 + r + 0.6 && w < r + 1.4) return false; }
  for (const c of cam) { const d = Math.hypot(c[0] - x, c[2] - z), dy = Math.max(0, c[1] - h); if (Math.hypot(Math.max(0, d - r * 0.6), dy) < 5) return false; }
  for (const [ax, ay, az, bx, by, bz, m] of sight) { const dx = bx - ax, dz = bz - az, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); if (t < 0.98 && Math.hypot(x - ax - dx * t, z - az - dz * t) < r + m * t && h > ay + (by - ay) * t - 0.8) return false; } return true;
}

export function props(KS) {
  const dt = KS.detail, W = (l, x, z) => { const c = Math.cos(l.ry), s = Math.sin(l.ry); return [l.x + x * c + z * s, l.z - x * s + z * c]; };
  LAMPS.forEach((l, i) => lamp(KS, l, i));
  // лес: сначала полоска ёлочек за рельсами у стекла (восток и север), затем крупные ели по дальнему краю, мелкие у переднего
  const R = rng(20271), put = []; let tries = 0; const want = Math.round(32 * (0.35 + 0.65 * dt)); while (put.length < want && tries++ < 5000) { const rim = put.length < want * 0.3, a = rim ? -PI * 0.52 + R() * PI * 0.78 : R() * PI * 2, rr = rim ? 58.6 + R() * 2.6 : 26 + Math.sqrt(R()) * 37, x = Math.cos(a) * rr, z = Math.sin(a) * rr, front = sm(18, 42, z), h = rim ? 2.8 + 1.9 * R() : (4.2 + 6.4 * Math.pow(R(), 0.8)) * (1 - 0.52 * front) * (rr < 45 ? 0.72 : 1), r = h * 0.29; if (rr < 44 && R() < 0.45) continue; if (put.some((p) => Math.hypot(p[0] - x, p[1] - z) < (p[2] + r) * 0.82)) continue; if (!treeOK(x, z, h, r)) continue; put.push([x, z, r]); pine(KS, x, z, h, tries % 97 + 1, 0.8 + R() * 0.5); }
  let bt = 0; tries = 0; const spots = []; while (bt < Math.round(6 * dt) && tries++ < 3000) { const a = R() * PI * 2, rr = 21 + R() * 38, x = Math.cos(a) * rr, z = Math.sin(a) * rr, h = 5.2 + R() * 2.6; if (put.some((p) => Math.hypot(p[0] - x, p[1] - z) < p[2] + 2.4) || spots.some((p) => Math.hypot(p[0] - x, p[1] - z) < 9) || !treeOK(x, z, h, 1.9)) continue; spots.push([x, z]); bareTree(KS, x, z, h, bt + 1, bt < 3); bt++; }
  // ворота, заборы у домиков
  const yard = (i, x0, x1, zf, col, gap = 0) => { const l = LOTS[i], zb = -l.d * 0.1, g = 0.95; const a = [W(l, x0, zb), W(l, x0, zf), W(l, gap - g, zf)], b = [W(l, gap + g, zf), W(l, x1, zf), W(l, x1, zb)]; fence(KS, a, col); fence(KS, b, col); };
  yard(16, -5.2, 5, 5.4, 0xd8d0c0); yard(18, -5, 5.2, 5.6, 0xcfc4ae); yard(20, -4.6, 4.8, 5.2, 0x9a6a44); yard(11, -5.2, 5.0, 5.4, 0xdcd4c4); yard(14, -4.8, 4.8, 5.2, 0xd2c8b4); yard(17, -5.2, 4.6, 5.6, 0xe0d8c8);
  // площадь: скамейки между фонарями, бочки и ящики у лавок
  for (const a of [0.75, 1.55, 2.35, 3.15, 4.0, 4.88]) { const x = SQUARE.x + Math.cos(a) * 14.9, z = SQUARE.z + Math.sin(a) * 14.9; bench(KS, x, z, Math.atan2(SQUARE.x - x, SQUARE.z - z)); }
  const near = (i, x, z) => W(LOTS[i], x, LOTS[i].d / 2 + z); for (const [i, x, z, f] of [[0, 3.4, 0.7, 0xc9862f], [1, -3.4, 0.8, 0x9a5a2a], [2, 3.2, 0.7, 0], [4, -3.3, 0.8, 0xa8452e]]) { const p = near(i, x, z); crate(KS, p[0], p[1], LOTS[i].ry + 0.3, 0.8, f); const q = near(i, x + (x > 0 ? 0.75 : -0.75), z + 0.25); barrel(KS, q[0], q[1], 0.95); } for (const [x, z] of [[18.6, -6.2], [16.2, -25.2], [31.8, 3.4], [15.6, 33.2], [-29.6, -13.8]]) barrel(KS, x, z, 1);
  { const p = W(LOTS[11], 4.2, -1.6); woodpile(KS, p[0], p[1], LOTS[11].ry + PI / 2); } { const p = W(LOTS[20], -3.75, -0.6); woodpile(KS, p[0], p[1], LOTS[20].ry + PI / 2); } { const p = W(LOTS[10], 4.4, 0.4); woodpile(KS, p[0], p[1], LOTS[10].ry + PI / 2, 8, 5); }
  signpost(KS, -8.8, 8.8, [[0, PI * 0.93], [1, -1.0], [2, 0.6]]); signpost(KS, 18.8, 28.2, [[1, -1.35], [2, 1.75]]); postbox(KS, 18.9, -3.0, -PI / 2 - 0.2); sleigh(KS, -28.2, -11.4, 0.7); sleigh(KS, 25.4, 20.6, 1.2);
  // гирлянды через улицы: мировые координаты
  KS.place(0, 0, 0); const g = (x, z, y) => [x, groundHeight(x, z) + y, z], ring = [1.95, 2.75, 3.55, 4.45, 5.3].map((a) => g(SQUARE.x + Math.cos(a) * 14.3, SQUARE.z + Math.sin(a) * 14.3, 4.0)); for (let i = 0; i < ring.length - 1; i++) garland(KS, ring[i], ring[i + 1], 0.75, 0.85);
  for (const [a, b, s] of [[g(27.9, -1, 6.6), g(31.6, -5.8, 6.0), 0.7], [g(26.8, -9, 6.4), g(31.6, -2.4, 5.8), 0.8], [g(28, 2.5, 6.6), g(33, 5.4, 5.2), 0.6], [g(-5.2, -31, 6.2), g(-8.0, -31, 6.4), 0.4], [g(-24, -17, 4.0), g(-15, -26, 4.0), 0.9], [g(-24, -4, 4.0), g(-30.6, -8.8, 5.6), 0.7], [g(2, 29, 4), g(15, 30, 4), 0.9], [g(2.2, -31, 6.2), g(5.5, -30, 4), 0.3]]) garland(KS, a, b, s, 0.8);
  // сугробы вдоль расчищенного, отвалы у площади
  for (let i = 0, k = 0; i < 900 && k < Math.round(64 * dt); i++) { const a = R() * PI * 2, rr = 10 + R() * 46, x = Math.cos(a) * rr, z = Math.sin(a) * rr, e = roadEdge(x, z); if (e < 0.5 || e > 1.9 || nearestTrack(x, z).d < 4 || pondDist(x, z) < 1.3 || riverDist(x, z) < 7) continue; if (LOTS.some((l) => Math.hypot(x - l.x, z - l.z) < l.w * 0.72 + 0.6) || LAMPS.some((l) => Math.hypot(x - l.x, z - l.z) < 1) || Math.hypot(x - TOWER.x, z - TOWER.z) < 10) continue; k++; KS.place(x, groundHeight(x, z) - 0.05, z, R() * 6); const s = 0.6 + R() * 0.9; KS.snow.mound(s * 1.9, s * 1.25, s * 0.62, null, 11); }
  return { trees: put.length, bare: bt };
}
