// Позы и движение: чистые функции времени. Координаты позы — в «корне» фигурки (рост 1.75, лицом к +Z, левая сторона +X).
import { M34, mul, trs, apply, limb, strand, B } from './rig.js';
import { P, HORSE, DOG, CAT } from './figures.js';
import { clamp, smooth, lerp } from '../layout.js';
import { ground as groundHeight } from './ground.js';

export const TAU = Math.PI * 2;
export const frac = (x) => x - Math.floor(x);
export const angLerp = (a, b, k) => a + (((b - a + Math.PI) % TAU + TAU) % TAU - Math.PI) * k;
const sin = Math.sin, cos = Math.cos;

// ---------- замкнутые пути: равномерно по длине дуги, высота земли посчитана заранее ----------
export function closedPath(pts, { y = null, M = 0, tension = 0.5 } = {}) {
  const n = pts.length, raw = [], S = 24, at = (i) => pts[((i % n) + n) % n];
  for (let i = 0; i < n; i++) { const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2); for (let j = 0; j < S; j++) { const t = j / S, t2 = t * t, t3 = t2 * t; const f = (k) => { const m0 = (c[k] - a[k]) * tension, m1 = (d[k] - b[k]) * tension; return (2 * t3 - 3 * t2 + 1) * b[k] + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * c[k] + (t3 - t2) * m1; }; raw.push([f(0), f(1)]); } }
  return resample(raw, y, M);
}
export function curvePath(fn, o = {}) { const raw = []; for (let i = 0; i < 480; i++) raw.push(fn(i / 480 * TAU)); return resample(raw, o.y ?? null, o.M || 0); }
function resample(raw, y, M) {
  const N = raw.length, len = [0]; for (let i = 1; i <= N; i++) { const a = raw[i - 1], b = raw[i % N]; len.push(len[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const L = len[N]; M = M || Math.max(48, Math.min(360, Math.round(L / 0.22))); const X = new Float64Array(M), Z = new Float64Array(M), Y = new Float64Array(M), H = new Float64Array(M), K = new Float64Array(M); let j = 0;
  for (let i = 0; i < M; i++) { const s = i / M * L; while (len[j + 1] < s) j++; const k = (s - len[j]) / (len[j + 1] - len[j] || 1), a = raw[j], b = raw[(j + 1) % N]; X[i] = lerp(a[0], b[0], k); Z[i] = lerp(a[1], b[1], k); Y[i] = y === null ? groundHeight(X[i], Z[i]) : y; }
  const w = (i) => (i % M + M) % M, ds = L / M; for (let i = 0; i < M; i++) H[i] = Math.atan2(X[w(i + 1)] - X[w(i - 1)], Z[w(i + 1)] - Z[w(i - 1)]);
  const raw2 = new Float64Array(M); for (let i = 0; i < M; i++) { let d = H[w(i + 1)] - H[w(i - 1)]; d = ((d + Math.PI) % TAU + TAU) % TAU - Math.PI; raw2[i] = d / (2 * ds); } // кривизна; + — поворот влево (к +X фигурки)
  const R = Math.max(1, Math.round(0.7 / ds)); for (let i = 0; i < M; i++) { let a = 0, b = 0; for (let q = -R; q <= R; q++) { const v = 1 + R - Math.abs(q); a += raw2[w(i + q)] * v; b += v; } K[i] = a / b; }
  return { L, M, X, Y, Z, H, K };
}
// точка пути: s — метры, lat — смещение вбок (влево по ходу)
export function onPath(p, s, lat = 0, out = {}) {
  const f = frac(s / p.L) * p.M, i = Math.floor(f) % p.M, j = (i + 1) % p.M, k = f - Math.floor(f); const h = angLerp(p.H[i], p.H[j], k);
  out.x = lerp(p.X[i], p.X[j], k) + cos(h) * lat; out.z = lerp(p.Z[i], p.Z[j], k) - sin(h) * lat; out.y = lerp(p.Y[i], p.Y[j], k); out.yaw = h; out.k = lerp(p.K[i], p.K[j], k); return out;
}
// периодическая сглаженная таблица поз: keys [[u, ...значения]]
export function cyc(keys, u, o) {
  const n = keys.length; let i = n - 1; for (let q = 0; q < n; q++) if (u >= keys[q][0]) i = q; if (u < keys[0][0]) u += 1; const a = keys[i], b = keys[(i + 1) % n], z = keys[(i + n - 1) % n], c = keys[(i + 2) % n];
  const w = (x, r) => frac(x - r + 1e-9) || 1e-9, h = w(b[0], a[0]), h0 = w(a[0], z[0]), h1 = w(c[0], b[0]), t = clamp((u - a[0]) / h), t2 = t * t, t3 = t2 * t;
  for (let k = 1; k < a.length; k++) { const m0 = (b[k] - z[k]) / (h + h0) * h, m1 = (c[k] - a[k]) / (h1 + h) * h; o[k - 1] = (2 * t3 - 3 * t2 + 1) * a[k] + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * b[k] + (t3 - t2) * m1; } return o;
}

// ---------- человек ----------
const mPel = M34(), mCh = M34(), mHd = M34(), mL = M34(), m1 = M34(), m2 = M34(), v = [0, 0, 0], sh = [0, 0, 0], e = [0, 0, 0], tgt = [0, 0, 0];
export class Human {
  constructor(rig, row, { s = 1, head = 1, girth = 1 } = {}) { this.rig = rig; this.row = row; this.s = s; this.headS = head; this.girth = girth; this.root = M34(); this.wL = [0, 0, 0]; this.wR = [0, 0, 0]; this.p = {}; this.reset(); }
  reset() {
    const p = this.p; p.hip = [0, 0, 0]; p.pel = [0, 0, 0]; p.ch = [0, 0, 0]; p.hd = [0, 0, 0];
    p.hL = [0.045, -0.475, 0.05]; p.hR = [-0.045, -0.475, 0.05]; p.absL = p.absR = false; p.poL = [0.45, -0.5, -0.8]; p.poR = [-0.45, -0.5, -0.8]; // кисти — смещение от плеча (или точка корня при abs*)
    p.fL = [0.092, 0.09, 0.0, 0.12, 0]; p.fR = [-0.092, 0.09, 0.0, -0.12, 0]; p.knee = [0.12, 0, 1]; // стопы: x, y щиколотки, z, разворот, наклон
    p.t1 = [0, -1, -0.12]; p.t2 = [0, -1, -0.02]; return p;
  }
  // поднятые руки, взгляд вверх: k 0..1
  cheer(k, t, ph = 0, one = 0) {
    if (k <= 0) return; const p = this.p, w = t * 6.2 + ph * 9, b = sin(Math.PI * clamp(k)) * 0.22;
    if (p.absL && one !== 1) p.hL = [p.hL[0] - P.sho[0], p.hL[1] - P.sho[1], p.hL[2]]; if (p.absR && one !== 2) p.hR = [p.hR[0] + P.sho[0], p.hR[1] - P.sho[1], p.hR[2]];
    if (one !== 1) { p.absL = false; const x = 0.17 + 0.07 * sin(w), y = 0.42 + 0.03 * sin(w * 2), z = 0.10; for (const [i, q] of [[0, x + b], [1, y], [2, z]]) p.hL[i] = lerp(p.hL[i], q, k); p.poL = [0.9, -0.3 + 0.2 * k, -0.35]; }
    if (one !== 2) { p.absR = false; const x = -0.17 + 0.07 * sin(w + 0.7), y = 0.42 + 0.03 * sin(w * 2 + 1), z = 0.10; for (const [i, q] of [[0, x - b], [1, y], [2, z]]) p.hR[i] = lerp(p.hR[i], q, k); p.poR = [-0.9, -0.3 + 0.2 * k, -0.35]; }
    p.hd[0] = lerp(p.hd[0], -0.42, k); p.ch[0] = lerp(p.ch[0], -0.10, k); p.hip[1] += k * 0.02 * Math.max(0, sin(w * 0.5));
  }
  // постановка в мир: roll — наклон в поворот (к +X), pitch — вперёд
  solve(x, y, z, yaw, roll = 0, pitch = 0, shadow = 0.34) {
    const { rig, row, root, s, p } = this, g = this.girth; trs(root, x, y, z, pitch, yaw, -roll, s); rig.info(row, x, y, z, shadow * s);
    trs(mPel, p.hip[0], P.hip[1] + p.hip[1], p.hip[2], p.pel[0], p.pel[1], p.pel[2]); trs(mL, 0, P.chest - P.hip[1], 0, p.ch[0], p.ch[1], p.ch[2]); mul(mCh, mPel, mL);
    trs(mL, 0, P.neck - P.chest, 0, p.hd[0], p.hd[1], p.hd[2], this.headS); mul(mHd, mCh, mL); rig.put(row, B.head, root, mHd, 0, P.neck, 0);
    for (const q of [1, -1]) { // руки
      const h = q > 0 ? p.hL : p.hR, abs = q > 0 ? p.absL : p.absR, pole = q > 0 ? p.poL : p.poR; apply(sh, mCh, q * P.sho[0] * (0.5 + 0.5 * g), P.sho[1] - P.chest, 0); tgt[0] = abs ? h[0] : sh[0] + h[0]; tgt[1] = abs ? h[1] : sh[1] + h[1]; tgt[2] = abs ? h[2] : sh[2] + h[2];
      limb(m1, m2, e, sh, tgt, P.upper, P.fore, pole, -1); const b = q > 0 ? B.armL : B.armR; apply(q > 0 ? this.wL : this.wR, root, e[0], e[1], e[2]); rig.put(row, b, root, m1, q * P.sho[0], P.sho[1], 0); rig.put(row, b + 1, root, m2, q * P.sho[0], P.elbow, 0);
    }
    for (const q of [1, -1]) { // ноги
      const f = q > 0 ? p.fL : p.fR; apply(sh, mPel, q * P.hip[0], 0, 0); tgt[0] = f[0]; tgt[1] = f[1]; tgt[2] = f[2]; v[0] = q * p.knee[0] + sin(f[3]) * 0.4; v[1] = p.knee[1]; v[2] = p.knee[2];
      limb(m1, m2, e, sh, tgt, P.thigh, P.shin, v, 1); const b = q > 0 ? B.thighL : B.thighR; rig.put(row, b, root, m1, q * P.hip[0], P.hip[1], 0); rig.put(row, b + 1, root, m2, q * P.hip[0], P.knee, 0); trs(mL, e[0], e[1], e[2], f[4], f[3], 0); rig.put(row, b + 2, root, mL, q * P.hip[0], P.ankle, 0);
    }
    apply(sh, mCh, P.tail[0], P.tail[1] - P.chest, P.tail[2]); strand(m1, sh, p.t1); rig.put(row, B.tail1, root, m1, ...P.tail); const d = p.t1, l = Math.hypot(d[0], d[1], d[2]) || 1, q = (P.tail[1] - P.tail2) / l; sh[0] += d[0] * q; sh[1] += d[1] * q; sh[2] += d[2] * q; strand(m2, sh, p.t2); rig.put(row, B.tail2, root, m2, P.tail[0], P.tail2, P.tail[2]);
    if (g !== 1) for (const m of [mPel, mCh]) for (const i of [0, 2, 4, 6, 8, 10]) m[i] *= g;
    rig.put(row, B.pelvis, root, mPel, 0, P.hip[1], 0); rig.put(row, B.chest, root, mCh, 0, P.chest, 0);
  }
}

// ---------- походка: стопа в опоре неподвижна относительно земли (d — пройденные метры) ----------
const STR = 1.12, ST = 0.6;
function step(f, u, side, A) {
  f[0] = side * 0.082; f[3] = side * 0.13;
  if (u < ST) { const k = u / ST; f[2] = A * (1 - 2 * k); const h = smooth(0.62, 1, k); f[1] = 0.09 + 0.055 * h; f[4] = 0.55 * h - 0.28 * (1 - smooth(0, 0.16, k)); }
  else { const k = (u - ST) / (1 - ST), e = k * k * (3 - 2 * k); f[2] = -A + 2 * A * e; f[1] = 0.09 + 0.055 * (1 - k) + 0.055 * sin(Math.PI * k); f[4] = lerp(0.55, -0.28, smooth(0, 0.9, k)); }
}
export function walk(h, d, amp = 1) { // amp — размах (0 — стоит)
  const p = h.p, S = STR * h.s * h.stride0, ph = d / S, A = ST * STR * h.stride0 / 2 * amp, c = cos(TAU * ph), sn = sin(TAU * ph); step(p.fL, frac(ph), 1, A); step(p.fR, frac(ph + 0.5), -1, A);
  p.hip[0] += 0.022 * sn * amp; p.hip[1] += -0.024 * amp - 0.014 * cos(2 * TAU * ph) * amp; p.pel[1] -= 0.10 * c * amp; p.ch[1] += 0.17 * c * amp; p.pel[2] += 0.03 * sn * amp; p.hd[1] -= 0.06 * c * amp; p.ch[0] += 0.05 * amp;
  p.hL[2] += -0.20 * c * amp; p.hR[2] += 0.20 * c * amp; p.hL[1] += 0.03 * amp * (1 - c); p.hR[1] += 0.03 * amp * (1 + c);
  const f = 0.10 * sin(TAU * ph * 2); p.t1[2] = -0.12 - 0.12 * amp + f * 0.3 * amp; p.t2[2] = -0.06 - 0.2 * amp + f * amp; p.t2[0] = 0.08 * sn * amp;
}
Human.prototype.stride0 = 1;
export function idle(h, t, ph = 0) { const p = h.p, a = t * 0.55 + ph * 7, b = t * 1.5 + ph * 5; p.hip[0] += 0.022 * sin(a); p.pel[2] += -0.035 * sin(a); p.ch[2] += 0.04 * sin(a); p.ch[0] += 0.012 * sin(b); p.hd[1] += 0.28 * sin(a * 0.7 + ph * 3) * smooth(-0.4, 0.5, sin(a * 0.31 + ph)); p.hd[2] += 0.05 * sin(a * 0.9); p.hip[1] -= 0.008; p.hL[2] += 0.02 * sin(b); p.hR[2] += 0.02 * sin(b + 1); p.t2[0] = 0.06 * sin(b * 0.8); }

// ---------- конёк: толчок одной ногой, скольжение на другой ----------
const PUSH = [[0.00, 0.080, 0.090, 0.12, 0.02, 0], [0.26, 0.070, 0.090, 0.05, 0.02, 0], [0.46, 0.120, 0.090, -0.04, 0.25, 0], [0.62, 0.360, 0.100, -0.30, 0.62, 0.16], [0.73, 0.350, 0.215, -0.42, 0.55, 0.62], [0.87, 0.150, 0.215, -0.20, 0.20, 0.42]];
const fo = [0, 0, 0, 0, 0];
export function skate(h, t, { f = 0.62, ph = 0, a = 1, arms = 'swing', v = 2.6 } = {}) {
  const p = h.p, u = f * t + ph, gl = clamp(a), sn = sin(TAU * u), c = cos(TAU * u);
  for (const q of [1, -1]) { const g = q > 0 ? p.fL : p.fR; cyc(PUSH, frac(u + (q > 0 ? 0 : 0.5)), fo); g[0] = q * lerp(0.088, fo[0], gl); g[1] = lerp(0.09, fo[1], gl); g[2] = lerp(q * 0.07, fo[2], gl); g[3] = q * lerp(0.05, fo[3], gl); g[4] = fo[4] * gl; }
  p.hip[0] += 0.062 * sn * gl; p.hip[1] += -0.062 - 0.02 * cos(2 * TAU * u) * gl; p.hip[2] -= 0.05; p.pel[0] += 0.16; p.pel[2] -= 0.05 * sn * gl; p.pel[1] += 0.13 * sn * gl; p.ch[0] += 0.20; p.ch[1] -= 0.20 * sn * gl; p.ch[2] += 0.10 * sn * gl; p.hd[0] -= 0.27; p.hd[1] += 0.06 * sn; p.knee[0] = 0.10;
  if (arms === 'swing') { p.hL = [0.13 + 0.05 * gl, -0.38, 0.08 + 0.26 * sn * gl]; p.hR = [-0.13 - 0.05 * gl, -0.38, 0.08 - 0.26 * sn * gl]; }
  else if (arms === 'back') { p.absL = p.absR = true; p.hL = [0.05, 0.93, -0.235]; p.hR = [-0.05, 0.95, -0.245]; p.poL = [1, -0.1, -0.35]; p.poR = [-1, -0.1, -0.35]; }
  else if (arms === 'wide') { const w = sin(t * 2.6 + ph * 5); p.hL = [0.40, -0.12 + 0.09 * w, 0.12]; p.hR = [-0.40, -0.12 - 0.09 * w, 0.14]; p.poL = [0.1, -1, -0.4]; p.poR = [-0.1, -1, -0.4]; }
  scarfFly(h, t, v, ph);
}
export function scarfFly(h, t, v, ph) { const p = h.p, k = clamp(v / 3), w = t * 7.3 + ph * 11; p.t1 = [0.10 * sin(w), -0.55 + 0.10 * sin(w * 0.8), -0.2 - 1.05 * k]; p.t2 = [0.30 * sin(w - 1.1), -0.28 + 0.22 * sin(w * 0.8 - 1.2), -0.15 - 1.0 * k]; }
export const leanOf = (v, k, boost = 1.55) => clamp(Math.atan(v * v * k / 9.8) * boost, -0.42, 0.42);

// ---------- четвероногие ----------
const quadLeg = (rig, row, b, root, body, sho, foot, l1, l2, knee, pole, sg) => { apply(sh, body, sho[0], sho[1], sho[2]); limb(m1, m2, e, sh, foot, l1, l2, pole, sg); rig.put(row, b, root, m1, sho[0], sho[1], sho[2]); rig.put(row, b + 1, root, m2, sho[0], knee, sho[2]); };
const mB = M34(), mN = M34(), mR = M34();
// шаг/рысь: d — путь, S — длина цикла, st — доля опоры, off — фазы ног [ЛП, ПП, ЛЗ, ПЗ]
export function quadruped(rig, row, q, { x, y, z, yaw, pitch = 0, roll = 0, s = 1, d, S, st, off, lift, bob, t, neckP = 0, headP = 0, headY = 0, tail = [0, -1, -0.4], tail2 = [0, -1, 0], shadow = 0.8 }) {
  trs(mR, x, y, z, pitch, yaw, -roll, s); rig.info(row, x, y, z, shadow * s); const ph = d / (S * s), A = st * S / 2, c2 = cos(2 * TAU * ph);
  trs(mB, 0.012 * sin(TAU * ph), bob * c2, 0, 0.022 * cos(2 * TAU * ph + 1), 0, 0.02 * sin(TAU * ph)); rig.put(row, 0, mR, mB, 0, 0, 0); rig.put(row, 1, mR, mB, 0, 0, 0);
  const n = q.neck; trs(mL, n[0], n[1], n[2], neckP + bob * 1.6 * cos(2 * TAU * ph + 0.6), headY * 0.5, 0); mul(mN, mB, mL); rig.put(row, 9, mR, mN, n[0], n[1], n[2]);
  trs(mL, q.head[0] - n[0], q.head[1] - n[1], q.head[2] - n[2], headP - bob * 1.2 * cos(2 * TAU * ph + 0.9), headY * 0.6, 0); mul(mHd, mN, mL); rig.put(row, 2, mR, mHd, ...q.head);
  const legs = [[3, 1, q.sho, 0], [5, -1, q.sho, 1], [7, 1, q.hip, 2], [10, -1, q.hip, 3]];
  for (const [b, side, o, i] of legs) { const u = frac(ph + off[i]), hind = i > 1; let fz, fy = q.sho[1] - q.l1 - q.l2 + 0.004; if (u < st) fz = A * (1 - 2 * u / st); else { const k = (u - st) / (1 - st), w = k * k * (3 - 2 * k); fz = -A + 2 * A * w; fy += lift * sin(Math.PI * k); } tgt[0] = side * o[0]; tgt[1] = fy; tgt[2] = o[2] + fz; quadLeg(rig, row, b, mR, mB, [side * o[0], o[1], o[2]], tgt, q.l1, q.l2, q.knee, hind ? [0, 0, -1] : [0, 0, 1], hind ? -1 : 1); }
  apply(sh, mB, ...q.tail); strand(m1, sh, tail); rig.put(row, 13, mR, m1, ...q.tail); const l = Math.hypot(...tail) || 1, seg = Math.hypot(q.tail2[0] - q.tail[0], q.tail2[1] - q.tail[1], q.tail2[2] - q.tail[2]); for (let i = 0; i < 3; i++) sh[i] += tail[i] / l * seg; strand(m2, sh, tail2); rig.put(row, 14, mR, m2, ...q.tail2);
}
export { HORSE, DOG, CAT, mR as quadRoot };
