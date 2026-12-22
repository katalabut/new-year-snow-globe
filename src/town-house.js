// Дома: каждый собирается из общего словаря (стены, фахверк, окна, двери, крыша с пластом снега, слуховые окна, трубы), но по своему описанию.
import * as THREE from 'three';
import { K, tr, mul, mix, n2, sm, roof } from './town-geo.js';
import { BG, FG, SHOP, SIGN, ROSE, LANCET, BLANK, WARM } from './town-tex.js';
import { rng, groundHeight } from './layout.js';

const T = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z), RY = (a) => new THREE.Matrix4().makeRotationY(a), PI = Math.PI;
const WARM_L = 0xffa04a, OAK = 0x5a3a26, WHITE = 0xe8dfcc, STEP = 0x8c8680, IRON = 0x2a2624, GOLD = 0xd9a441, FIR = 0x2f5a34, REDC = 0xb02a20;

// матрица стены: k = 0 фасад(+Z), 1 право(+X), 2 зад, 3 лево; дальше x вдоль стены, y вверх, z наружу
export const wallM = (k, w, d, off = 0) => RY(k * PI / 2).multiply(T(0, 0, (k % 2 ? w : d) / 2 + off));

export function bulb(KS, x, y, z, col = 0xffc268, r = 0.055, halo = 0.34, i = 0.5) {
  KS.glow.octa(r, { x, y, z }, col); if (halo) KS.halo(x, y, z, col, halo, i);
}
// провисающая гирлянда между точками текущей системы координат
export function garland(KS, A, B, sag, step = 0.75, o = {}) {
  const L = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]), n = Math.max(3, Math.round(L / step)), P = (t) => [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t - sag * 4 * t * (1 - t), A[2] + (B[2] - A[2]) * t]; const seg = Math.max(4, Math.round(L / 1.6));
  KS.fine.tube(Array.from({ length: seg + 1 }, (_, i) => P(i / seg)), 0.022, 3, null, 0x1c1a18); for (let i = 0; i < n; i++) { const p = P((i + 0.5) / n); bulb(KS, p[0], p[1] - 0.09, p[2], o.cols ? o.cols[i % o.cols.length] : 0xffbe62, o.r ?? 0.062, o.halo ?? 0.42, o.i ?? 0.5); }
}

const circle = (r, n, a0 = 0) => Array.from({ length: n }, (_, i) => { const a = a0 + i / n * PI * 2; return [Math.cos(a) * r, Math.sin(a) * r]; });
export const arch = (w, h, n = 8) => { const r = w / 2, p = [[-r, -h / 2], [r, -h / 2]]; for (let i = 0; i <= n; i++) { const a = i / n * PI; p.push([Math.cos(a) * r, h / 2 - r + Math.sin(a) * r * 1.12]); } return p; };
export const loop3 = (p, z) => [...p, p[0], p[1]].map(([x, y]) => [x, y, z]);

export function windowAt(KS, M, x, y, w, h, o) {
  const { fine: body, snow, win } = KS, c = o.trim ?? WHITE, f = o.f ?? 0.09, rich = o.rich ?? 1; KS.st.S = M.clone().multiply(T(x, y, 0));
  win.rect(w, h, { z: 0.032 }, { r: o.r ?? BG(o.bg ?? 4), f: o.fg >= 0 ? FG(o.fg) : undefined, bright: o.bright ?? 1, fire: o.fire ?? 0, depth: o.depth ?? 1 });
  body.box(w + 2 * f, f, 0.13, { y: h / 2 + f / 2, z: 0.065 }, c, K.WOOD, rich ? '-z+y-x+x-y' : '-z'); body.box(f, h, 0.13, { x: -w / 2 - f / 2, z: 0.065 }, c, K.WOOD, '-z-y+y+x'); body.box(f, h, 0.13, { x: w / 2 + f / 2, z: 0.065 }, c, K.WOOD, '-z-y+y-x');
  const nx = o.nx ?? 1, ny = o.ny ?? 2; for (let i = 1; i <= nx; i++) body.box(0.05, h, 0.05, { x: (i / (nx + 1) - 0.5) * w, z: 0.055 }, c, 0, '-z-y+y-x+x'); for (let i = 1; i <= ny; i++) body.box(w, 0.045, 0.045, { y: (i / (ny + 1) - 0.5) * h + (ny > 1 ? 0.06 : 0), z: 0.05 }, c, 0, '-z-x+x-y+y');
  body.box(w + 0.36, 0.09, 0.27, { y: -h / 2 - 0.05, z: 0.13 }, c, K.WOOD, rich ? '-z+y' : '-z');
  if (rich) { snow.bar(w + 0.34, 0.12, 0.09, { y: -h / 2 - 0.006, z: 0.15 }); body.box(w + 0.34, 0.1, 0.2, { y: h / 2 + f + 0.05, z: 0.1 }, c, K.WOOD, rich > 1 ? '-z+y' : '-z'); if (rich > 1) snow.bar(w + 0.36, 0.1, 0.09, { y: h / 2 + f + 0.10, z: 0.11 }); }
  if (o.shutter) for (const s of [-1, 1]) { const sw = w * 0.46; body.box(sw, h + 0.06, 0.06, { x: s * (w / 2 + f + sw / 2 + 0.02), z: 0.10, ry: -s * 0.22 }, o.shutter, K.PLANK, '-z-y'); }
  if (o.box) { body.box(w + 0.2, 0.24, 0.26, { y: -h / 2 - 0.24, z: 0.2 }, OAK, K.WOOD, '-z'); body.pillow((w + 0.24) / 2, 0.26, 0.24, { y: -h / 2 - 0.13, z: 0.22 }, FIR, 7, 2, K.FIR, 0.5); snow.bar(w - 0.1, 0.1, 0.07, { y: -h / 2 + 0.07, z: 0.22 }); for (let i = 0; i < 4; i++) body.octa(0.055, { x: (i / 3 - 0.5) * w, y: -h / 2 - 0.1 + (i % 2) * 0.1, z: 0.43 }, REDC); }
}

// окно свободной формы (арка, круг) с рамой по контуру
export function shapeWindow(KS, M, x, y, pts, o) {
  const { fine: body, win } = KS; KS.st.S = M.clone().multiply(T(x, y, 0)); win.shape(pts, { z: o.z ?? 0.03 }, { r: o.r, f: o.f, bright: o.bright ?? 1, fire: o.fire ?? 0, depth: o.depth ?? 0.3, gloss: o.gloss ?? 1 }); body.tube(loop3(pts, 0.07), o.t ?? 0.08, 4, null, o.trim ?? WHITE, o.kind ?? 0);
  let hx = 0, hy = 0; for (const [a, b] of pts) { hx = Math.max(hx, Math.abs(a)); hy = Math.max(hy, Math.abs(b)); } if (o.cross) { for (let i = 1; i <= o.cross[0]; i++) body.box(0.05, hy * 1.9, 0.05, { x: (i / (o.cross[0] + 1) - 0.5) * 2 * hx, z: 0.05 }, o.trim ?? WHITE, 0, '-z'); for (let i = 1; i <= o.cross[1]; i++) body.box(hx * 1.98, 0.05, 0.05, { y: -hy + i / (o.cross[1] + 1) * 1.8 * hy, z: 0.05 }, o.trim ?? WHITE, 0, '-z'); }
}

export function wreath(KS, x, y, z, r) {
  const { fine: body, snow } = KS, S = KS.st.S; body.tube(Array.from({ length: 11 }, (_, i) => { const a = i / 10 * PI * 2; return [x + Math.cos(a) * r, y + Math.sin(a) * r, z]; }), r * 0.34, 4, null, FIR, K.FIR); snow.tube(Array.from({ length: 6 }, (_, i) => { const a = PI * (0.18 + 0.64 * i / 5); return [x + Math.cos(a) * r, y + Math.sin(a) * r + r * 0.2, z + r * 0.1]; }), (t) => r * 0.2 * Math.sin(PI * (0.1 + 0.8 * t)), 3, null, 0xffffff);
  for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2 + 0.5; body.octa(r * 0.13, { x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, z: z + r * 0.3 }, i % 2 ? REDC : GOLD, i % 2 ? 0 : K.GOLD); } for (const s of [-1, 1]) { body.box(r * 0.62, r * 0.36, r * 0.12, { x: x + s * r * 0.32, y: y - r * 0.92, z: z + r * 0.34, rz: s * 0.45 }, REDC); body.box(r * 0.2, r * 0.75, r * 0.08, { x: x + s * r * 0.22, y: y - r * 1.4, z: z + r * 0.3, rz: s * 0.3 }, mul(REDC, 0.8)); } KS.st.S = S;
}

// настенный фонарик
export function sconce(KS, x, y, z, s = 1) {
  const { fine: body, glow, snow } = KS; body.box(0.05 * s, 0.05 * s, 0.3 * s, { x, y: y + 0.26 * s, z: z + 0.15 * s }, IRON, K.IRON); body.lathe([[0.13 * s, 0], [0.02 * s, 0.13 * s]], 4, { x, y: y + 0.12 * s, z: z + 0.28 * s, ry: PI / 4 }, IRON, K.IRON, true); body.box(0.17 * s, 0.03 * s, 0.17 * s, { x, y: y - 0.16 * s, z: z + 0.28 * s }, IRON, K.IRON); snow.pillow(0.13 * s, 0.09 * s, 0.13 * s, { x, y: y + 0.18 * s, z: z + 0.28 * s }, 0xffffff, 6, 2);
  glow.lathe([[0.06 * s, -0.15 * s], [0.10 * s, 0.11 * s]], 4, { x, y, z: z + 0.28 * s, ry: PI / 4 }, 0xffb95c, 0, true); KS.halo(x, y, z + 0.32 * s, 0xffa74e, 0.85 * s, 0.75);
}

export function doorAt(KS, M, x, o = {}) {
  const { body, snow, win } = KS, w = o.w ?? 1.15, h = o.h ?? 2.25, c = o.trim ?? WHITE, y0 = o.y ?? 0.36; KS.st.S = M.clone().multiply(T(x, y0, 0));
  body.box(w, h, 0.1, { y: h / 2, z: 0.05 }, o.door ?? 0x7a2a20, K.PLANK, '-z'); for (const s of [-1, 1]) body.box(0.14, h + 0.1, 0.18, { x: s * (w / 2 + 0.07), y: h / 2, z: 0.09 }, c, K.WOOD, '-z'); body.box(w + 0.5, 0.16, 0.26, { y: h + 0.1, z: 0.13 }, c, K.WOOD, '-z');
  win.rect(w * 0.62, 0.42, { y: h - 0.34, z: 0.115 }, { r: WARM, bright: 0.95, depth: 0, gloss: 1 }); body.box(0.04, 0.42, 0.03, { y: h - 0.34, z: 0.12 }, c, 0, '-z'); body.pillow(0.05, 0.05, 0.05, { x: w * 0.36, y: h * 0.45, z: 0.14 }, GOLD, 6, 3, K.GOLD, 0, -1); if (o.wreath !== false) wreath(KS, 0, h * 0.52, 0.17, 0.29);
  const sw = w + 1.0; body.box(sw, 0.5, 1.0, { y: -0.27, z: 0.5 }, STEP, K.STONE, '-z-y'); body.box(sw + 0.3, 0.5, 1.45, { y: -0.45, z: 0.72 }, STEP, K.STONE, '-z-y'); for (const s of [-1, 1]) snow.pillow(0.34, 0.26, 0.62, { x: s * (sw / 2 - 0.04), y: -0.08, z: 0.62 }, 0xffffff, 9, 3);
  if (o.porch === 'gable') { for (const s of [-1, 1]) { body.box(0.12, h + 0.35, 0.12, { x: s * (w / 2 + 0.42), y: h / 2 + 0.1, z: 1.0 }, o.wood ?? OAK, K.WOOD); body.box(0.08, 0.6, 0.08, { x: s * (w / 2 + 0.24), y: h + 0.02, z: 1.0, rz: s * 0.8 }, o.wood ?? OAK, K.WOOD); } body.box(w + 1.1, 0.12, 0.12, { y: h + 0.3, z: 1.0 }, o.wood ?? OAK, K.WOOD); body.poly([[-w / 2 - 0.45, 0], [w / 2 + 0.45, 0], [0, 0.72]], { y: h + 0.34, z: 1.02 }, o.gab ?? 0xd8c4a0, K.PLANK); roof(KS, { a: w / 2 + 0.72, b: 0.78, H: 0.92, y: h + 0.32, z: 0.55, T: 0.24, seed: x + 3.3, hi: 0, nz: 2, ice: 0.8, th: 0.08, sag: 0.03, board: 0.16, trim: c }); }
  else if (o.porch === 'slab') { body.box(w + 1.1, 0.1, 1.0, { y: h + 0.34, z: 0.5, rx: 0.16 }, o.wood ?? OAK, K.WOOD, '-z'); snow.sheet(w + 1.24, 1.14, 0.30, { y: h + 0.38, z: 0.54, rx: 0.16 }, 2, 1); for (const s of [-1, 1]) body.box(0.08, 0.9, 0.08, { x: s * (w / 2 + 0.36), y: h, z: 0.42, rx: 0.85 }, o.wood ?? OAK, K.WOOD); }
  sconce(KS, w / 2 + 0.42, h * 0.78, 0.02, 1); const p = KS.world(w / 2 + 0.3, 0, 1.0); KS.lights.push([p.x, p.z, 0.55, 3.4]);
}

export function chimney(KS, x, z, yb, yt, o = {}) {
  const { body, snow } = KS, w = o.w ?? 0.85, d = o.d ?? 0.7; KS.st.S = null; body.box(w, yt - yb, d, { x, y: (yt + yb) / 2, z }, o.col ?? 0x9a5a44, K.BRICK, '-y'); body.box(w + 0.2, 0.16, d + 0.2, { x, y: yt - 0.24, z }, mul(o.col ?? 0x9a5a44, 0.85), K.BRICK); body.box(w + 0.12, 0.12, d + 0.12, { x, y: yt, z }, mul(o.col ?? 0x9a5a44, 0.8), K.BRICK);
  for (const s of [-1, 1]) body.cyl(0.13, 0.10, 0.42, 6, { x: x + s * w * 0.24, y: yt + 0.05, z }, 0xa8623e); snow.grid(1, 16, (i, j) => { const a = j / 16 * PI * 2, c = Math.cos(a), s = Math.sin(a), q = 1 / Math.max(Math.abs(c), Math.abs(s)), k = i ? 0.32 : 0.60; return [x + c * q * (w + 0.16) * k * 0.95, yt + (i ? 0.28 : 0.04) + 0.05 * n2(j * 0.8, x * 3), z + s * q * (d + 0.16) * k * 0.95]; }, null, 0xffffff);
  if (o.smoke !== false) { const p = KS.world(x, yt + 0.5, z); KS.smoke.push({ x: p.x, y: p.y, z: p.z, k: o.smoke ?? 1 }); }
}

// сугроб, наметённый к стенам; у дверей расчищено
export function drift(KS, l, w, d, gaps = [], hgt = 0.5) {
  const pts = [], R = 0.5, n = 28, per = 2 * (w + d); for (let i = 0; i <= n; i++) { let u = (i % n) / n * per, x, z, nx = 0, nz = 0; if (u < w) { x = -w / 2 + u; z = d / 2; nz = 1; } else if ((u -= w) < d) { x = w / 2; z = d / 2 - u; nx = 1; } else if ((u -= d) < w) { x = w / 2 - u; z = -d / 2; nz = -1; } else { u -= w; x = -w / 2; z = -d / 2 + u; nx = -1; } const c = Math.max(0, 1 - Math.min(Math.abs(Math.abs(x) - w / 2) + Math.abs(Math.abs(z) - d / 2), 1)); if (c > 0.05) { nx = nx * (1 - c * 0.3) + Math.sign(x) * c * 0.7; nz = nz * (1 - c * 0.3) + Math.sign(z) * c * 0.7; const q = Math.hypot(nx, nz); nx /= q; nz /= q; } pts.push([x, z, nx, nz]); }
  const M = new THREE.Matrix4().makeRotationY(l.ry).setPosition(l.x, 0, l.z), v = new THREE.Vector3(), prof = [[-0.12, 1.1], [0.25, 0.92], [0.72, 0.36], [1.32, -0.16]]; const sv = KS.st; const old = [sv.M, sv.S, sv.warp]; sv.M = null; sv.S = null; sv.warp = null;
  KS.snow.grid(n, 3, (i, j) => { const [x, z, nx, nz] = pts[i], [o, h] = prof[3 - j], s = 0.75 + 0.7 * n2(i % n * 0.55 + l.i * 9, l.i); let g = 1; for (const [gx, gz, gr] of gaps) g = Math.min(g, sm(gr * 0.6, gr * 1.25, Math.hypot(x - gx, z - gz))); v.set(x + nx * o * s, 0, z + nz * o * s).applyMatrix4(M); return [v.x, groundHeight(v.x, v.z) + (g > 0.02 ? h * hgt * s * g : -0.3) - 0.02, v.z]; }, null, 0xf6f8ff); [sv.M, sv.S, sv.warp] = old;
}

const beam = (KS, x0, y0, x1, y1, t, col, z = 0.05) => { const L = Math.hypot(x1 - x0, y1 - y0); KS.fine.box(L, t, 0.1, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z, rz: Math.atan2(y1 - y0, x1 - x0) }, col, K.WOOD, '-z-x+x'); };

// ---------- дом ----------
export function house(KS, l, s) {
  const { body, snow } = KS, R = rng(900 + l.i * 77), y0 = groundHeight(l.x, l.z) + 0.02, sd = l.i * 13.7, { w, d } = l, h = s.h ?? l.h, floors = h > 8.6 ? 3 : h >= 5.4 ? 2 : 1, dt = KS.detail;
  // кривизна ручной работы: завал, разворот верха, волна по высоте. Смещение стен линейно, иначе плоские окна утонут в стене
  const c1 = Math.sin(sd), c2 = Math.cos(sd * 1.7), c3 = Math.sin(sd * 2.9) * 0.014, warp = (v) => { const k = v.y / h, x = v.x, z = v.z; v.x += k * (x * 0.014 + 0.15 * c1 + c3 * z); v.z += k * (0.12 * c2 - c3 * x); v.y += (0.08 * Math.sin(x * 0.55 + sd) + 0.06 * Math.sin(z * 0.7 + sd)) * Math.min(1, Math.max(0, k) * 1.5); };
  KS.place(l.x, y0, l.z, l.ry, warp, (x, y) => (0.5 + 0.5 * sm(-0.3, 1.5, y)) * (y < h + 0.05 ? 0.66 + 0.34 * sm(h + 0.1, h - 1.2, y) : 1));
  const f1 = h / floors * (floors === 3 ? 1.08 : 1), jt = floors > 1 ? s.jetty ?? 0 : 0, W2 = w + jt * 2, D2 = d + jt * 2, wood = s.wood ?? OAK, trim = s.trim ?? WHITE;
  // цоколь, стены
  body.walls(w + 0.24, d + 0.24, [-1.4, 0.1, 0.42], null, s.base ?? 0x8f8880, K.STONE, 0.12, dt > 0.7 ? 2 : 1); body.walls(w, d, [0.3, 1.5, floors > 1 ? f1 : h - 1.1, floors > 1 ? f1 + 0.05 : h + 0.02], null, s.w1[0], s.w1[1]); if (floors > 1) { body.walls(W2, D2, [f1, f1 + 0.5, h - 1.1, h + 0.02], null, s.w2[0], s.w2[1]); if (jt) { body.box(W2, 0.02, D2, { y: f1 }, mul(wood, 0.6), K.WOOD, '+y'); } }
  // крыша
  const ax = s.axis ?? 0, hw = (ax ? D2 : W2) / 2, hb = (ax ? W2 : D2) / 2, ov = s.over ?? 0.55, a = hw + ov, b = hb + (s.hip ? ov : s.fo ?? 0.45), H = a * Math.tan((s.pitch ?? 49) * PI / 180), rise = H * (1 - hw / a) - 0.05 * H * Math.sin(PI * hw / a), ry0 = h - rise + 0.16;
  const hr = roof(KS, { a, b, H, y: ry0, ry: ax ? PI / 2 : 0, hip: s.hip ?? 0, T: s.T ?? 0.62, seed: l.i + 1.5, tile: s.tile ?? 0x6a4238, trim: s.board ?? wood, slide: s.slide ?? 0, sag: s.sag ?? 0.2, nz: Math.round(b * 1.6), detail: dt, ice: s.ice ?? 1 });
  // фронтоны
  if (!s.hip) for (const k of ax ? [1, 3] : [0, 2]) {
    const M = wallM(k, W2, D2); KS.st.S = M; const top = [], n = 8; for (let i = 0; i <= n; i++) { const x = hw - i / n * 2 * hw; top.push([x, ry0 + hr(x, hb) - 0.1]); } const [gc, gk] = s.gable ?? s.w2 ?? s.w1; body.poly([[-hw, h - 0.02], [hw, h - 0.02], ...top], { z: 0.0 }, gc, gk);
    if (s.timber) { beam(KS, -hw, h + 0.06, hw, h + 0.06, 0.26, wood, 0.06); const yy = h + H * 0.36, xx = hw * 0.62; beam(KS, -xx, yy, xx, yy, 0.17, wood); for (const q of [-1, 1]) { beam(KS, q * 0.62, h, q * 0.62, yy + (H * 0.22), 0.15, wood, 0.045); beam(KS, q * hw * 0.86, h + 0.1, q * 0.7, yy - 0.05, 0.14, wood, 0.04); } }
    windowAt(KS, M, 0, h + H * 0.2 + 0.1, 0.85, 0.95, { bg: 6, fg: [1, 3, 7, 2][l.i % 4], bright: 0.95, trim, nx: 1, ny: 1 }); if (k === 0 && s.oculus) shapeWindow(KS, M, 0, h + H * 0.58, circle(0.3, 12), { r: WARM, bright: 0.8, trim, t: 0.06, cross: [1, 1] });
  }
  const mainW = [];
  for (let k = 0; k < 4; k++) {
    const L0 = k % 2 ? d : w, L2 = k % 2 ? D2 : W2, front = k === 0;
    for (let f = 0; f < floors; f++) {
      const ya = f ? f1 * f + (f > 1 ? (h - f1) / 2 - f1 + 0 : 0) : 0.42, yb = f === floors - 1 ? h : f ? f1 + (h - f1) / 2 : f1, L = f ? L2 : L0, M = wallM(k, f ? W2 : w, f ? D2 : d), dead = front && !f, up = f > 0, y1 = f === 2 ? f1 + (h - f1) / 2 : ya;
      const ww = s.ww ?? (up ? 0.98 : 1.05), wh = Math.min(s.wh ?? (up ? 1.3 : 1.4), yb - y1 - 1.25), cy = y1 + (up ? 0.95 : 0.85) + wh / 2, n = Math.max(1, Math.round((L - 1) / (s.pitchW ?? 2.25))), step = (L - 0.9) / n, xs = Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * step);
      if (s.timber && (up || s.timber > 1)) { // фахверк: стойки, обвязка, раскосы
        KS.st.S = M; const t = 0.2; beam(KS, -L / 2, y1 + 0.1, L / 2, y1 + 0.1, 0.24, wood, 0.06); beam(KS, -L / 2, yb - 0.12, L / 2, yb - 0.12, 0.22, wood, 0.06); for (const q of [-1, 1]) beam(KS, q * (L / 2 - 0.1), y1, q * (L / 2 - 0.1), yb, 0.24, wood, 0.055);
        const ym = cy - wh / 2 - 0.14; beam(KS, -L / 2, ym, L / 2, ym, 0.15, wood, 0.042); xs.forEach((x, i) => { for (const q of [-1, 1]) beam(KS, x + q * (ww / 2 + 0.2), y1, x + q * (ww / 2 + 0.2), yb, 0.15, wood, 0.048); if (s.pat === 'x') { beam(KS, x - ww / 2 - 0.1, y1 + 0.15, x + ww / 2 + 0.1, ym, 0.12, wood, 0.036); beam(KS, x - ww / 2 - 0.1, ym, x + ww / 2 + 0.1, y1 + 0.15, 0.12, wood, 0.034); } }); const e0 = -L / 2 + 0.2, e1 = xs[0] - ww / 2 - 0.25; if (e1 - e0 > 0.3) for (const q of [-1, 1]) { beam(KS, q * e0, ym + 0.05, q * e1, yb - 0.2, 0.13, wood, 0.038); if (s.pat === 'k') beam(KS, q * e1, y1 + 0.2, q * e0, ym - 0.02, 0.12, wood, 0.036); } for (let i = 0; i < n - 1; i++) { const p = xs[i] + ww / 2 + 0.27, q = xs[i + 1] - ww / 2 - 0.27; if (q - p > 0.35) beam(KS, i % 2 ? p : q, ym + 0.05, i % 2 ? q : p, yb - 0.22, 0.13, wood, 0.036); }
      } else if (up) { KS.st.S = M; body.box(L + 0.12, 0.2, 0.16, { y: f1 * f + 0.02, z: 0.06 }, s.belt ?? trim, K.WOOD, '-z'); }
      if (front && !f && s.shop !== undefined) continue;
      if (jt && f === 1 && front) { KS.st.S = M; for (let i = 0; i < 9; i++) body.box(0.16, 0.2, jt + 0.22, { x: (i / 8 - 0.5) * (L - 0.4), y: f1 - 0.1, z: -jt / 2 + 0.06 }, wood, K.WOOD, '-z+y'); }
      const doorX = s.doorX ?? 0; xs.forEach((x, i) => {
        if (dead && Math.abs(x - doorX) < 1.35) return; if (s.bay && front && f === 1 && Math.abs(x) < 1.3) return; if (s.balcony && front && f === 1 && Math.abs(x) < step * 0.6) return;
        const dark = R() < 0.16, fire = R() < 0.3, bg = dark ? 5 : fire ? 0 : 1 + Math.floor(R() * 4) + (R() < 0.2 ? 3 : 0), fg = R() < 0.86 ? Math.floor(R() * 8) : -1; if (!dark) mainW.push([k, x, f]);
        windowAt(KS, M, x, cy, ww, wh, { bg: bg > 7 ? 4 : bg, fg, bright: dark ? 0.32 : 0.78 + R() * 0.42, fire: fire ? 1 : dark ? 0.5 : 0.12, trim, shutter: s.shutter && k !== 2 && step > ww * 1.95 + 0.2 ? s.shutter : null, box: (s.box ?? 0) > R() && (front || (f && k !== 2 && R() < 0.4)), nx: s.nx ?? 1, ny: s.ny ?? 2, rich: front ? 2 : k !== 2 && dt > 0.7 ? 1 : 0 });
      });
    }
  }
  // вход, эркер, балкон
  const M0 = wallM(0, w, d); if (s.shop !== undefined) shopFront(KS, l, s, M0, f1); else { doorAt(KS, M0, s.doorX ?? 0, { trim, door: s.door, porch: s.porch, wood }); if (floors > 1 && !s.jetty) { KS.st.S = M0; } }
  if (s.bay) bay(KS, wallM(0, W2, D2), s.bayX ?? 0, f1 + 0.25, Math.min(2.5, h - f1 - 0.5), s, l); if (s.balcony) balcony(KS, wallM(0, W2, D2), f1, s);
  // слуховые окна
  if (s.dormer) for (const k of ax ? [0, 2] : [1, 3]) { const n = s.dormer; for (let i = 0; i < n; i++) dormer(KS, wallM(k, W2, D2), (i - (n - 1) / 2) * hb * 0.95, ry0, hr, hw, H, s, l.i * 3 + i + k, trim, dt); }
  // трубы
  (s.chim ?? [[0.5, 0.3]]).forEach(([cx, cz], i) => { const px = cx * W2 / 2, pz = cz * D2 / 2, rh = ry0 + hr(ax ? pz : px, ax ? px : pz); chimney(KS, px, pz, rh - 1.2, Math.max(rh + 1.3, ry0 + H + 0.75), { col: s.chc, smoke: s.smoke === false ? false : i ? 0.7 : 1 }); });
  // огоньки по карнизу
  if (s.lights) { KS.st.S = null; if (ax || s.hip) { KS.st.S = wallM(0, W2, D2, ov + 0.12); const e = b - 0.1; for (let i = 0; i < 2; i++) garland(KS, [i ? 0 : -e, ry0 - 0.12, 0], [i ? e : 0, ry0 - 0.12, 0], 0.16, 0.62, { halo: 0.36 }); } else { KS.st.S = wallM(0, W2, D2, (s.fo ?? 0.45) + 0.17); const N = 5; for (const q of [-1, 1]) for (let i = 0; i < N; i++) { const xa = q * a * (1 - i / N), xb = q * a * (1 - (i + 1) / N); garland(KS, [xa, ry0 + hr(xa, b) - 0.32, 0], [xb, ry0 + hr(xb, b) - 0.32, 0], 0.06, 0.6, { halo: 0.36 }); } } }
  // пятна тёплого света от окон на снегу
  const seen = {}; for (const [k, x, f] of mainW) { const key = k + ':' + Math.round(x); if (seen[key]) continue; seen[key] = 1; KS.st.S = wallM(k, w, d); const p = KS.world(x, 0, f ? 2.2 : 1.7); KS.lights.push([p.x, p.z, f ? 0.16 : 0.30, 2.6]); }
  drift(KS, l, w, d, s.shop !== undefined ? [[-1.8, d / 2, 2], [0, d / 2, 2], [1.8, d / 2, 2]] : [[s.doorX ?? 0, d / 2, 1.5]]);
}

function dormer(KS, M, x, ry0, hr, hw, H, s, seed, trim, dt) {
  const { body } = KS, w = 1.55, wallH = 1.35, inset = 0.75, yb = ry0 + hr(hw - inset, 0), S = M.clone().multiply(T(x, yb - 0.25, -inset)); KS.st.S = S; const [c, kd] = s.w2 ?? s.w1; body.box(w, wallH + 0.25, 2.2, { y: wallH / 2 + 0.1, z: -1.1 }, c, kd, '-z-y'); body.poly([[-w / 2, 0], [w / 2, 0], [0, 0.82]], { y: wallH + 0.2 }, c, kd);
  roof(KS, { a: w / 2 + 0.28, b: 1.35, H: 1.12, y: wallH - 0.02, z: -1.05, T: 0.34, seed, hi: 0, nz: 3, ends: [0, 1], trim: s.board ?? s.wood ?? OAK, tile: s.tile ?? 0x6a4238, th: 0.1, sag: 0.02, board: 0.18, ice: 0.8, detail: dt }); windowAt(KS, S, 0, wallH * 0.52 + 0.1, 0.82, 0.95, { bg: 6, fg: [0, 3, 1, 7][seed % 4], bright: 0.98, trim, nx: 1, ny: 1 });
}

function bay(KS, M, x, y, h, s, l) { // эркер: гранёный выступ с тремя окнами и своей снежной шапкой
  const { body, snow } = KS, w = 2.3, dp = 0.8, S = M.clone().multiply(T(x, y, 0)); KS.st.S = S; const trim = s.trim ?? WHITE, o = [[-w / 2, 0], [-w / 2 + 0.55, dp], [w / 2 - 0.55, dp], [w / 2, 0]], [c, kd] = s.w2 ?? s.w1;
  for (let i = 0; i < 3; i++) { const [xa, za] = o[i], [xb, zb] = o[i + 1], L = Math.hypot(xb - xa, zb - za), Q = S.clone().multiply(T((xa + xb) / 2, 0, (za + zb) / 2)).multiply(RY(Math.atan2(-(zb - za), xb - xa))); KS.st.S = Q; body.box(L, 0.75, 0.06, { y: 0.37 }, s.wood ?? OAK, K.PLANK); body.box(L, 0.35, 0.06, { y: h - 0.18 }, c, kd); for (const q of [-1, 1]) body.box(0.12, h, 0.14, { x: q * (L / 2 - 0.05), y: h / 2 }, trim, K.WOOD); windowAt(KS, Q, 0, 0.78 + (h - 1.2) / 2, L - 0.3, h - 1.2, { bg: [1, 2, 3][i], fg: i === 1 ? 3 : -1, bright: 1.1, trim, nx: i === 1 ? 2 : 0, ny: 2, rich: 0, f: 0.05 }); }
  KS.st.S = S; const ring = (k, yy) => [[-w / 2 - k, yy, -0.05], [-w / 2 - k, yy, 0.05], [-w / 2 + 0.5 - k * 0.4, yy, dp + k], [w / 2 - 0.5 + k * 0.4, yy, dp + k], [w / 2 + k, yy, 0.05], [w / 2 + k, yy, -0.05]]; const lv = [ring(-0.1, 0.02), ring(-0.55, -0.45), ring(-0.95, -0.75).map(([a, b]) => [a * 0.25, b, 0.05])]; body.grid(2, 5, (i, j) => lv[i][j], null, s.wood ?? OAK, K.PLANK);
  const up = [ring(0.16, h - 0.02), ring(0.2, h + 0.08), ring(-0.35, h + 0.62).map(([a, b, z]) => [a, b, z * 0.35])]; body.grid(2, 5, (i, j) => up[i][5 - j], null, trim, K.WOOD); snow.pillow(w / 2 + 0.24, 0.62, dp + 0.34, { y: h + 0.14, z: 0.0 }, 0xffffff, 16, 4, 0, 0.12, -0.18); KS.st.S = M; const p = KS.world(x, 0, 2.2); KS.lights.push([p.x, p.z, 0.3, 3]);
}

function balcony(KS, M, y, s) {
  const { body, snow } = KS, w = 3.2, dp = 1.05, wood = s.wood ?? OAK; KS.st.S = M; body.box(w, 0.14, dp, { y: y + 0.12, z: dp / 2 }, wood, K.WOOD, '-z'); for (const q of [-1, 1]) { body.box(0.14, 0.9, 0.14, { x: q * w * 0.38, y: y - 0.28, z: 0.36, rx: 0.8 }, wood, K.WOOD); body.box(0.1, 1.0, 0.1, { x: q * (w / 2 - 0.05), y: y + 0.66, z: dp - 0.06 }, wood, K.WOOD); body.box(0.08, 0.09, dp, { x: q * (w / 2 - 0.05), y: y + 1.12, z: dp / 2 }, wood, K.WOOD); } body.box(w, 0.1, 0.12, { y: y + 1.12, z: dp - 0.06 }, wood, K.WOOD); for (let i = 0; i < 15; i++) body.box(0.12, 0.82, 0.05, { x: (i / 14 - 0.5) * (w - 0.24), y: y + 0.66, z: dp - 0.06 }, i % 2 ? s.trim ?? WHITE : wood, K.WOOD);
  snow.pillow(w / 2 + 0.05, 0.16, 0.13, { y: y + 1.15, z: dp - 0.05 }, 0xffffff, 12, 2, 0, 0.2, 0); body.tube(Array.from({ length: 13 }, (_, i) => [(i / 12 - 0.5) * w, y + 1.0 - 0.22 * Math.abs(Math.sin(i / 12 * PI * 3)), dp + 0.04]), 0.09, 5, null, FIR, K.FIR); for (let i = 0; i < 9; i++) bulb(KS, (i / 8 - 0.5) * w * 0.96, y + 0.93 - 0.2 * Math.abs(Math.sin(i / 8 * PI * 3)), dp + 0.14, i % 3 ? 0xffbe62 : 0xff7a4a, 0.055, 0.34);
  windowAt(KS, M, 0, y + 1.25, 1.35, 2.0, { bg: 2, fg: 0, bright: 1.1, trim: s.trim, nx: 1, ny: 3, rich: 0 }); KS.st.S = M; const p = KS.world(0, 0, 2.6); KS.lights.push([p.x, p.z, 0.3, 3]);
}

function shopFront(KS, l, s, M, f1) {
  const { body, snow, win } = KS, w = l.w, c = s.front ?? 0x4a2418, trim = s.trim ?? WHITE, ww = (w - 2.5) / 2, wh = 1.95; KS.st.S = M;
  body.box(w - 0.1, f1 - 0.5, 0.12, { y: (f1 - 0.5) / 2 + 0.4, z: 0.04 }, c, K.PLANK, '-z'); doorAt(KS, M, 0, { trim, door: s.door ?? mul(c, 1.3), h: 2.2, w: 1.1 });
  for (const q of [-1, 1]) {
    const x = q * (0.95 + ww / 2); KS.st.S = M.clone().multiply(T(x, 0, 0.1)); win.rect(ww, wh, { y: 0.95 + wh / 2, z: 0.03 }, { r: SHOP(s.shop), bright: 1.12, depth: 0.5, fire: 0.05 }); for (const e of [-1, 1]) body.box(0.1, wh + 0.15, 0.2, { x: e * (ww / 2 + 0.05), y: 0.95 + wh / 2, z: 0.1 }, trim, K.WOOD, '-z'); body.box(ww + 0.2, 0.1, 0.2, { y: 0.98 + wh, z: 0.1 }, trim, K.WOOD, '-z'); body.box(ww + 0.35, 0.12, 0.34, { y: 0.9, z: 0.14 }, trim, K.WOOD, '-z'); body.box(ww * 0.92, 0.36, 0.05, { y: 0.62, z: 0.04 }, mul(c, 1.35), K.WOOD, '-z');
    for (let i = 1; i < 3; i++) body.box(0.045, wh, 0.06, { x: (i / 3 - 0.5) * ww, y: 0.95 + wh / 2, z: 0.06 }, trim, 0, '-z'); body.box(ww, 0.045, 0.06, { y: 0.95 + wh * 0.76, z: 0.06 }, trim, 0, '-z'); snow.bar(ww + 0.34, 0.12, 0.1, { y: 0.96, z: 0.2 });
    // полосатая маркиза с фестонами
    const n = 7, aw = ww + 0.5, prof = [[3.0, 0.02], [2.86, 0.55], [2.62, 1.02], [2.36, 1.32]]; for (let i = 0; i < n; i++) { const xa = (i / n - 0.5) * aw, xb = ((i + 1) / n - 0.5) * aw, col = s.awn[i % 2]; for (const back of [0, 1]) body.grid(4, 1, (a, b) => { const xx = (back ? 1 - b : b) ? xb : xa; if (a < 4) return [xx, prof[a][0] - back * 0.02, prof[a][1]]; return [xx + ((back ? 1 - b : b) ? -1 : 1) * 0.06, 2.12, 1.36]; }, null, back ? mul(col, 0.5) : col); }
    snow.grid(5, 12, (a, b) => { const t = a / 5, xx = (b / 12 - 0.5) * (aw + 0.1), e = Math.min(1, Math.min(t, 1 - t) * 5) * Math.min(1, Math.min(b, 12 - b) * 0.8), k = t * (1.15 + 0.75 * n2(b * 0.7 + l.i * 5 + q, 3)), i = Math.min(2, Math.floor(k)), u = k - i; return [xx, prof[i][0] + (prof[i + 1][0] - prof[i][0]) * u + 0.20 * Math.sqrt(e) * (0.7 + 0.6 * n2(xx * 1.3 + l.i * 7, t * 2)) - 0.01, prof[i][1] + (prof[i + 1][1] - prof[i][1]) * u]; }, null, 0xffffff);
    KS.st.S = M; const p = KS.world(x, 0, 2.0); KS.lights.push([p.x, p.z, 0.8, 3.6]);
  }
  // вывеска над маркизами, подсвеченная рожками
  const sy = Math.min(f1 + 0.02, 3.62), sw = Math.min(5.2, w - 1.4), Q = M.clone().multiply(T(0, sy, 0.2)); KS.st.S = Q; body.box(sw + 0.2, 0.92, 0.18, { z: 0 }, mul(c, 0.8), K.WOOD, '-z'); win.rect(sw, 0.76, { z: 0.1 }, { r: SIGN(s.sign), bright: 0.62, depth: 0, gloss: 0 }); snow.pillow(sw / 2 + 0.16, 0.2, 0.17, { y: 0.44, z: 0.02 }, 0xffffff, 14, 2, 0, 0.2, 0);
  for (const q of [-0.62, 0, 0.62]) { body.tube([[q * sw / 2, 0.44, 0.05], [q * sw / 2, 0.72, 0.22], [q * sw / 2, 0.68, 0.44], [q * sw / 2, 0.52, 0.50]], 0.022, 4, null, IRON, K.IRON); body.lathe([[0.13, 0], [0.03, 0.13]], 7, { x: q * sw / 2, y: 0.42, z: 0.5 }, IRON, K.IRON); KS.glow.lathe([[0.0001, -0.03], [0.09, 0.01]], 6, { x: q * sw / 2, y: 0.42, z: 0.5 }, 0xffc46c); KS.halo(q * sw / 2, 0.36, 0.5, 0xffa850, 0.55, 0.45); }
  // кованый кронштейн с фигурной вывеской
  const hx = (s.signX ?? 1) * (w / 2 - 0.35); KS.st.S = M.clone().multiply(T(hx, f1 + 0.55, 0)); body.tube([[0, 0.3, 0], [0, 0.42, 0.7], [0, 0.34, 1.35]], 0.03, 4, null, IRON, K.IRON); body.tube([[0, -0.15, 0], [0, 0.18, 0.42], [0, 0.36, 0.8]], 0.022, 4, null, IRON, K.IRON); for (const z of [0.65, 1.2]) body.box(0.02, 0.34, 0.02, { y: 0.2, z }, IRON, K.IRON);
  KS.st.S = M.clone().multiply(T(hx, f1 + 0.22, 0.92)).multiply(RY(PI / 2)); const rim = (p, t = 0.035) => body.tube(loop3(p, 0), t, 4, null, GOLD, K.GOLD), plate = (p, col) => { body.poly(p, { z: 0.03 }, col); body.poly(p, { z: -0.03, ry: PI }, col); rim(p); };
  if (s.sign === 0) plate(Array.from({ length: 10 }, (_, i) => { const a = i / 10 * PI * 2 + PI / 2, r = i % 2 ? 0.2 : 0.44; return [Math.cos(a) * r, Math.sin(a) * r]; }), 0xb8392a); else if (s.sign === 1) body.tube(Array.from({ length: 25 }, (_, i) => { const t = i / 24 * PI * 2; return [0.36 * Math.sin(t) * (1 + 0.25 * Math.cos(2 * t)) + 0.0, 0.3 * Math.cos(t) - 0.16 * Math.cos(2 * t) + 0.0, 0.05 * Math.sin(3 * t)]; }), 0.07, 6, null, 0xc98a3a, 0); else if (s.sign === 2) plate([[-0.46, -0.24], [0, -0.32], [0.46, -0.24], [0.46, 0.22], [0, 0.14], [-0.46, 0.22]], 0xd9c8a0); else plate([[0, -0.42], [0.3, -0.12], [0.42, 0.12], [0.3, 0.32], [0.12, 0.3], [0, 0.14], [-0.12, 0.3], [-0.3, 0.32], [-0.42, 0.12], [-0.3, -0.12]], 0x8a2438);
  snow.pillow(0.05, 0.05, 0.62, { x: 0, y: 0.22 + 0.0, ry: PI / 2 }, 0xffffff, 6, 2, 0, 0.1, 0);
  // еловая гирлянда с огоньками под карнизом первого этажа
  KS.st.S = M; const gx = (i) => (i / 24 - 0.5) * (w - 0.1), gy = (i) => f1 - 0.18 - (Math.abs(gx(i)) < sw / 2 + 0.3 ? 0 : 0.16 * Math.abs(Math.sin(i / 24 * PI * 6))); for (const q of [-1, 1]) { const P = []; for (let i = 0; i <= 5; i++) P.push([q * (sw / 2 + 0.15 + i / 5 * (w / 2 - sw / 2 - 0.1)), f1 + 0.35 - 0.3 * Math.sin(i / 5 * PI), 0.22]); body.tube(P, 0.1, 5, null, FIR, K.FIR); for (let i = 0; i < 4; i++) bulb(KS, P[i + 1][0], P[i + 1][1] - 0.04, 0.34, 0xffbe62); }
}

// ---------- церковь: каменный неф, башенка со шпилем, роза ----------
export function church(KS, l) {
  const { body, snow } = KS, y0 = groundHeight(l.x, l.z), { w, d, h } = l, ST = 0xb9ae9c, dt = KS.detail; KS.place(l.x, y0, l.z, l.ry, null, (x, y) => 0.55 + 0.45 * sm(-0.3, 1.8, y)); const W = w - 2, D = d + 1;
  body.walls(W + 0.4, D + 0.4, [-1.5, 0.2, 0.7], null, mul(ST, 0.8), K.STONE); body.walls(W, D, [0.6, 2, h - 1, h], null, ST, K.STONE); body.box(W + 0.3, 0.25, D + 0.2, { y: h - 0.1 }, mul(ST, 1.05), K.STONE, '-y');
  const a = W / 2 + 0.5, H = a * 1.5, hr = roof(KS, { a, b: D / 2 + 0.35, H, y: h - H * 0.5 / a * 0.9 + 0.1, T: 0.55, seed: 41, tile: 0x4d4a52, trim: mul(ST, 0.9), nz: 9, slide: 0.7, sag: 0.05, detail: dt }), ry0 = h - H * 0.5 / a * 0.9 + 0.1;
  for (const k of [0, 2]) { KS.st.S = wallM(k, W, D); const top = []; for (let i = 0; i <= 8; i++) { const x = W / 2 - i / 8 * W; top.push([x, ry0 + hr(x, D / 2) - 0.08]); } body.poly([[-W / 2, h - 0.02], [W / 2, h - 0.02], ...top], null, ST, K.STONE); }
  for (const k of [1, 3]) for (let i = 0; i < 4; i++) { const M = wallM(k, W, D), x = (i - 1.5) * D * 0.235; shapeWindow(KS, M, x, 4.3, arch(0.95, 4.2), { r: LANCET, bright: 0.95, depth: 0, trim: mul(ST, 1.12), t: 0.12, z: 0.04, cross: [1, 4] }); if (i < 3) { KS.st.S = M; const bx = x + D * 0.117; body.box(0.6, 6.2, 0.75, { x: bx, y: 3.0, z: 0.34 }, mul(ST, 0.92), K.STONE, '-z-y'); body.box(0.7, 0.2, 1.0, { x: bx, y: 6.1, z: 0.3, rx: 0.7 }, mul(ST, 0.8), K.STONE); snow.pillow(0.4, 0.3, 0.55, { x: bx, y: 6.2, z: 0.36, rx: 0.5 }, 0xffffff, 8, 3); body.box(0.75, 0.9, 1.1, { x: bx, y: 0.4, z: 0.45 }, mul(ST, 0.85), K.STONE, '-z-y'); } }
  for (const k of [1, 3]) { KS.st.S = wallM(k, W, D); for (const x of [-2.6, 0, 2.6]) { const p = KS.world(x, 0, 2.2); KS.lights.push([p.x, p.z, 0.34, 3]); } }
  shapeWindow(KS, wallM(2, W, D), 0, h + 1.75, circle(1.12, 20), { r: ROSE, bright: 1.0, depth: 0, trim: mul(ST, 1.12), t: 0.14, z: 0.05 }); KS.st.S = wallM(2, W, D); { const p = KS.world(0, 0, 2); KS.lights.push([p.x, p.z, 0.4, 3.2]); }
  // апсида
  for (let i = 0; i < 5; i++) { const an = PI + (i - 2) * PI / 5, S = T(0, 0, -D / 2).multiply(RY(an)).multiply(T(0, 0, 1.9)); KS.st.S = S; body.box(1.26, 5, 0.3, { y: 2.0, z: -0.1 }, mul(ST, 0.96), K.STONE, '-z-y'); shapeWindow(KS, S, 0, 2.6, arch(0.55, 1.9), { r: LANCET, bright: 0.85, depth: 0, trim: mul(ST, 1.1), t: 0.08, z: 0.09 }); } KS.st.S = null; body.lathe([[2.2, 4.4], [2.25, 4.6], [0.2, 6.3]], 10, { z: -D / 2 }, 0x4d4a52, K.TILE); snow.lathe([[2.22, 4.5], [2.42, 4.62], [2.36, 4.92], [1.7, 5.45], [0.7, 6.25], [0.0001, 6.6]], 14, { z: -D / 2 }, 0xffffff);
  // западная башня
  const tw = 3.7, tz = D / 2 + 0.7, th = h + 6.2; KS.st.S = T(0, 0, tz); body.walls(tw + 0.5, tw + 0.5, [-1.5, 0.3, 1.0], null, mul(ST, 0.82), K.STONE); body.walls(tw, tw, [0.9, 2.5, th - 1.5, th], null, ST, K.STONE); for (const y of [h - 1.2, h + 2.4, th]) { body.box(tw + 0.45, 0.22, tw + 0.45, { y }, mul(ST, 1.08), K.STONE); body.box(tw + 0.25, 0.16, tw + 0.25, { y: y - 0.18 }, mul(ST, 0.9), K.STONE, '+y'); }
  const TM = (k) => T(0, 0, tz).multiply(RY(k * PI / 2)).multiply(T(0, 0, tw / 2)); shapeWindow(KS, TM(0), 0, h - 3.1 + 0.1, circle(1.18, 24), { r: ROSE, bright: 1.15, depth: 0, trim: mul(ST, 1.15), t: 0.17, z: 0.05 }); KS.st.S = TM(0); KS.halo(0, h - 3, 0.4, 0xffa850, 2.6, 0.16);
  for (let k = 0; k < 4; k++) { shapeWindow(KS, TM(k), 0, h + 4.4, arch(1.35, 2.7), { r: WARM, bright: 0.62, depth: 0, trim: mul(ST, 1.12), t: 0.12, z: 0.03 }); KS.st.S = TM(k); for (let i = 0; i < 6; i++) body.box(1.35, 0.1, 0.14, { y: h + 3.3 + i * 0.36, z: 0.09, rx: 0.6 }, 0x4a4038, K.WOOD); shapeWindow(KS, TM(k), 0, h + 0.75, circle(0.56, 14), { r: ROSE, bright: 0.85, depth: 0, trim: mul(ST, 1.1), t: 0.1, z: 0.03 }); }
  // портал
  shapeWindow(KS, TM(0), 0, 1.75, arch(1.7, 3.0), { r: BLANK, bright: 0.0, trim: mul(ST, 1.15), t: 0.2, z: 0.02, gloss: 0 }); KS.st.S = TM(0); body.poly(arch(1.46, 2.75), { y: 1.7, z: 0.06 }, 0x6b3a22, K.PLANK); body.box(0.05, 2.6, 0.04, { y: 1.6, z: 0.08 }, 0x2a1a12); for (const y of [0.9, 2.1]) for (const q of [-1, 1]) body.box(0.5, 0.06, 0.04, { x: q * 0.42, y, z: 0.09 }, IRON, K.IRON); wreath(KS, -0.38, 1.95, 0.16, 0.24); wreath(KS, 0.38, 1.95, 0.16, 0.24); for (const q of [-1, 1]) sconce(KS, q * 1.25, 2.2, 0.05, 1.2); body.box(3.6, 0.5, 1.3, { y: 0.0, z: 0.6 }, STEP, K.STONE); body.box(4.2, 0.5, 2.0, { y: -0.22, z: 0.9 }, STEP, K.STONE); { const p = KS.world(0, 0, 2.4); KS.lights.push([p.x, p.z, 0.9, 4]); }
  // шпиль со снегом в складках
  const sp = [[tw / 2 * 1.5, 0], [tw / 2 * 1.32, 0.25], [1.75, 1.0], [1.22, 2.6], [0.68, 5.4], [0.12, 8.6]]; KS.st.S = T(0, th + 0.1, tz); body.lathe(sp, 8, { ry: PI / 8 }, 0x4a5a5a, K.TILE, true); for (let i = 0; i < 8; i++) { const an = i * PI / 4, wd = 0.75 + 0.5 * n2(i * 3.7, 2); snow.grid(6, 3, (p, q) => { const t = p / 6 * (0.42 + 0.35 * n2(i * 5.1, 7)), yy = t * 8.6; let r = 0; for (let e = 0; e < sp.length - 1; e++) if (yy >= sp[e][1] && yy <= sp[e + 1][1]) r = sp[e][0] + (sp[e + 1][0] - sp[e][0]) * (yy - sp[e][1]) / (sp[e + 1][1] - sp[e][1]); r = r * 0.93 + 0.16 * (1 - p / 6) + 0.02; const da = (q / 3 - 0.5) * 0.72 * wd * (1 - p / 6 * 0.75), bulge = q === 1 || q === 2 ? 0.10 * (1 - p / 6) : -0.04; return [Math.sin(an + da) * (r + bulge), yy + 0.02, Math.cos(an + da) * (r + bulge)]; }, null, 0xffffff); }
  snow.lathe([[1.5 * tw / 2, -0.05], [1.62 * tw / 2, 0.1], [1.5 * tw / 2, 0.38], [1.0, 1.0]], 12, null, 0xffffff); body.cyl(0.04, 0.04, 1.6, 5, { y: 8.5 }, GOLD, K.GOLD); body.pillow(0.16, 0.16, 0.16, { y: 8.75 }, GOLD, 8, 5, K.GOLD, 0, -1.5); body.box(0.66, 0.1, 0.08, { y: 9.72 }, GOLD, K.GOLD); body.box(0.1, 0.95, 0.08, { y: 9.7 }, GOLD, K.GOLD);
  KS.st.S = null; drift(KS, l, W, D, [], 0.6);
}

// ---------- вокзальчик ----------
export function station(KS, l) {
  const { body, snow, win } = KS, y0 = groundHeight(l.x, l.z) + 0.05, { w, d, h } = l, dt = KS.detail, BR = 0xa87a64, CR = 0xe4d4b4, GR = 0x2f5548; KS.place(l.x, y0, l.z, l.ry, null, (x, y) => (0.55 + 0.45 * sm(-0.2, 1.5, y)) * (y < h ? 0.7 + 0.3 * sm(h, h - 1.2, y) : 1));
  body.box(w + 4, 0.7, d + 5.4, { y: -0.12 }, 0x9a928a, K.STONE, '-y'); body.walls(w, d, [0.2, 1.4, h - 1.1, h], null, BR, K.BRICK); body.box(w + 0.16, 0.18, d + 0.16, { y: 1.25 }, CR, K.STONE); body.box(w + 0.24, 0.3, d + 0.24, { y: h - 0.1 }, CR, K.STONE);
  for (const x of [-1, 1]) for (const z of [-1, 1]) body.box(0.5, h, 0.5, { x: x * (w / 2 - 0.12), y: h / 2 + 0.1, z: z * (d / 2 - 0.12) }, CR, K.STONE);
  const a = d / 2 + 0.7, H = 2.9; roof(KS, { a, b: w / 2 + 0.7, H, y: h - 0.35, ry: PI / 2, hip: 2.4, T: 0.6, seed: 55, tile: 0x54433e, trim: GR, nz: 9, detail: dt, sag: 0.1 });
  for (const k of [0, 2]) { // навесы на столбиках с двух сторон: к площади и к путям
    const M = wallM(k, w, d); KS.st.S = M; const cw = w + 1.6, cd = 2.3; body.box(cw, 0.12, cd, { y: 3.35, z: cd / 2 - 0.05, rx: 0.12 }, GR, K.PLANK, '-z'); body.box(cw + 0.05, 0.28, 0.06, { y: 3.1, z: cd - 0.02 }, CR, K.WOOD); for (let i = 0; i < 22; i++) body.poly([[-0.17, 0], [0, -0.2], [0.17, 0]], { x: (i / 21 - 0.5) * (cw - 0.4), y: 2.97, z: cd + 0.02 }, CR); snow.sheet(cw + 0.2, cd + 0.24, 0.40, { y: 3.40, z: cd / 2 + 0.04, rx: 0.12 }, 12, 2);
    for (let i = 0; i < 5; i++) { const x = (i / 4 - 0.5) * (cw - 0.6); body.cyl(0.11, 0.07, 2.9, 7, { x, y: 0.2, z: cd - 0.25 }, GR, K.IRON); body.cyl(0.17, 0.13, 0.35, 7, { x, y: 0.2, z: cd - 0.25 }, GR, K.IRON); for (const q of [-1, 1]) body.tube([[x, 2.5, cd - 0.25], [x + q * 0.2, 2.86, cd - 0.25], [x + q * 0.52, 3.04, cd - 0.25]], 0.03, 4, null, GR, K.IRON); }
    for (const x of [-3.1, 3.1]) windowAt(KS, M, x, 1.95, 1.5, 1.7, { bg: x < 0 ? 4 : 1, fg: x < 0 ? -1 : 7, bright: 1.05, trim: CR, nx: 2, ny: 2 }); for (const x of [-1.35, 1.35]) windowAt(KS, M, x, 2.05, 0.8, 1.5, { bg: 3, fg: 0, bright: 0.95, trim: CR, rich: 0 }); doorAt(KS, M, 0, { trim: CR, door: GR, y: 0.28, wreath: true });
    KS.st.S = M; for (const x of [-3, 3]) { sconce(KS, x * 0.62, 2.75, cd - 0.7, 0.9); const p = KS.world(x, 0, 2.2); KS.lights.push([p.x, p.z, 0.7, 4]); }
    // слуховой фронтон с часами и вывеска
    const S = M.clone().multiply(T(0, h - 0.2, -0.1)); KS.st.S = S; body.box(3.4, 0.9, 0.35, { y: 0.35 }, BR, K.BRICK, '-z'); body.poly([[-1.7, 0], [1.7, 0], [1.2, 0.55], [0.65, 0.75], [0.5, 1.35], [0, 1.6], [-0.5, 1.35], [-0.65, 0.75], [-1.2, 0.55]], { y: 0.78, z: 0.18 }, BR, K.BRICK, 0.35); KS.st.S = M.clone().multiply(T(0, 3.92, cd + 0.02)); body.box(4.0, 0.98, 0.12, { z: -0.07 }, GR, K.PLANK); win.rect(3.8, 0.84, { z: 0 }, { r: SIGN(4), bright: 0.5, depth: 0, gloss: 0 }); snow.pillow(2.05, 0.2, 0.16, { y: 0.48, z: -0.07 }, 0xffffff, 12, 2, 0, 0.2, 0); KS.st.S = S; KS.dials.push({ S: S.clone().multiply(T(0, 1.42, 0.22)), M: KS.st.M.clone(), r: 0.5 }); body.tube(circle(0.54, 16).concat([[0.54, 0]]).map(([x, y]) => [x, y + 1.42, 0.22]), 0.06, 4, null, CR); snow.tube([[-1.75, 0.82, 0], [-1.25, 1.36, 0], [-0.7, 1.58, 0], [-0.5, 2.16, 0], [0, 2.44, 0], [0.5, 2.16, 0], [0.7, 1.58, 0], [1.25, 1.36, 0], [1.75, 0.82, 0]], 0.19, 6, null, 0xffffff);
  }
  for (const k of [1, 3]) for (const x of [-1.4, 1.4]) windowAt(KS, wallM(k, w, d), x, 2.1, 1.0, 1.6, { bg: 7, fg: 5, bright: 0.9, trim: CR }); chimney(KS, 2.4, 0.4, h + 0.6, h + 3.5, { col: 0x94675a });
}
