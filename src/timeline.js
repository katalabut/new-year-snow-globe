// Сюжет: 0–15 с — прогулка по городу, 15–27 с — приглашение. Всё — чистые функции времени t.
import * as THREE from 'three';
import { clamp, smooth, lerp } from './layout.js';

export const T = { story: 15, total: 27, cross: 4.1, treeOn: 6.8, treeFull: 8.5, midnight: 10, exit: 12.6, shake: 13.05, swap: 15.9, enter2: 19.6, text: 20.4, ticket: 23.4, tear: 25.2 }; // tear — когда корешок билета отрывается сам (только ?demo и покадровая съёмка)

// Натуральный кубический сплайн по времени (C2): один непрерывный полёт без рывков.
function spline(ts, ys) {
  const n = ts.length, a = new Float64Array(n), b = new Float64Array(n), c = new Float64Array(n), d = new Float64Array(n), m = new Float64Array(n);
  for (let i = 1; i < n - 1; i++) { a[i] = ts[i] - ts[i - 1]; b[i] = 2 * (ts[i + 1] - ts[i - 1]); c[i] = ts[i + 1] - ts[i]; d[i] = 6 * ((ys[i + 1] - ys[i]) / c[i] - (ys[i] - ys[i - 1]) / a[i]); }
  // на концах — нулевая скорость
  const h0 = ts[1] - ts[0], hn = ts[n - 1] - ts[n - 2];
  b[0] = 2 * h0; c[0] = h0; d[0] = 6 * ((ys[1] - ys[0]) / h0);
  a[n - 1] = hn; b[n - 1] = 2 * hn; d[n - 1] = 6 * (-(ys[n - 1] - ys[n - 2]) / hn);
  for (let i = 1; i < n; i++) { const w = a[i] / b[i - 1]; b[i] -= w * c[i - 1]; d[i] -= w * d[i - 1]; }
  m[n - 1] = d[n - 1] / b[n - 1]; for (let i = n - 2; i >= 0; i--) m[i] = (d[i] - c[i] * m[i + 1]) / b[i];
  return (t) => {
    if (t <= ts[0]) return ys[0]; if (t >= ts[n - 1]) return ys[n - 1];
    let i = 0; while (t > ts[i + 1]) i++;
    const h = ts[i + 1] - ts[i], A = (ts[i + 1] - t) / h, B = (t - ts[i]) / h;
    return A * ys[i] + B * ys[i + 1] + ((A * A * A - A) * m[i] + (B * B * B - B) * m[i + 1]) * h * h / 6;
  };
}

//  t      позиция            цель               fov
export const CAM = [
  [0.0, [-208, 6, 292], [-60, 3, 10], 38],
  [1.4, [-130, 9, 284], [-20, 4, 0], 38],
  [2.6, [-42, 16, 226], [0, 6, 0], 37],
  [3.5, [8, 27, 142], [2, 16, 0], 40],
  [4.1, [18, 28, 80], [-8, 13, 6], 46],
  [5.0, [7, 16.5, 53], [-38, 11, 26], 54],
  [5.8, [-8, 11, 39.5], [-36, 9, 13], 55],
  [6.6, [-18, 8.2, 28], [-14, 6.5, -6], 55],
  [7.4, [-20.8, 7.8, 9.5], [2.5, 12.2, -5.5], 58],
  [8.2, [-18.6, 11, -7.5], [7.5, 16, -9], 57],
  [9.0, [-12, 17, -15], [11, 21, -31], 58],
  [10.0, [-1, 25, -14.5], [12.6, 27, -37.5], 54],
  [10.6, [0.6, 31, -7.5], [8, 33.5, -36], 54],
  [11.4, [-1, 36, 14], [0.5, 37.5, -26], 58],
  [12.1, [-2, 38.8, 42], [-1, 35, -20], 58],
  [12.8, [-2, 40, 86], [0, 24, -8], 50],
  [13.5, [0, 36, 190], [0, 6, 0], 41],
  [14.2, [6, 30, 285], [8, 11.5, 0], 41],
  [15.0, [9, 26, 326], [18, 13, 0], 42],
  [16.5, [8, 26, 312], [12, 14, 0], 41],
  [18.2, [-2, 27, 176], [0, 25, 0], 40],
  [19.6, [-7, 29, 76], [1, 30, -10], 48],
  [20.8, [-7, 24, 53], [1, 34, -22], 56],
  [22.4, [-5.5, 20.5, 47], [1, 37, -26], 58],
  [27.0, [-2, 19.5, 44], [1.5, 37.5, -26], 58],
];
const ts = CAM.map((k) => k[0]);
const sp = [0, 1, 2].map((i) => spline(ts, CAM.map((k) => k[1][i])));
const st = [0, 1, 2].map((i) => spline(ts, CAM.map((k) => k[2][i])));
const sf = spline(ts, CAM.map((k) => k[3]));
export function cameraAt(t, pos, target) { pos.set(sp[0](t), sp[1](t), sp[2](t)); target.set(st[0](t), st[1](t), st[2](t)); return sf(t); }

export const treeLit = (t) => clamp((t - T.treeOn) / (T.treeFull - T.treeOn)); // огни ёлки: 0 — темно, 1 — горит до звезды
export function clockMinutes(t) { // минуты относительно полуночи: стрелки сходятся на 12 ровно в t=10
  if (t < 5) return -9; if (t < T.midnight) return -9 * (1 - clamp((t - 5) / (T.midnight - 5))) ** 1.15; return (t - T.midnight) / 60;
}

// Толчок рукой: затухающее покачивание шара. Возвращает сдвиг и углы для списка моментов встряхивания.
export function jolt(t, shakes, out) {
  out.x = out.y = out.z = out.rx = out.ry = out.rz = 0;
  for (const s of shakes) {
    const a = t - s.t; if (a <= 0 || a > 2.2) continue;
    const env = smooth(0, 0.09, a) * Math.exp(-a * 3.4) * s.k, w = 2 * Math.PI;
    out.x += env * 15 * Math.sin(w * 3.1 * a + 0.2); out.y += env * 7 * Math.abs(Math.sin(w * 2.3 * a)); out.z += env * 5 * Math.sin(w * 2.2 * a + 1.1) - env * 5 * Math.sin(1.1);
    out.rz += env * -0.15 * Math.sin(w * 3.1 * a - 0.35); out.rx += env * 0.06 * Math.sin(w * 2.6 * a); out.ry += env * 0.12 * Math.sin(w * 1.7 * a);
  }
  return out;
}
export function shakeEnergy(t, shakes) { let e = 0; for (const s of shakes) { const a = t - s.t; if (a > 0) e = Math.max(e, s.k * smooth(0, 0.35, a) * Math.exp(-Math.max(0, a - 1.2) / 1.55)); } return Math.min(1.2, e); }
export function milkAt(t, shakes) { let e = 0; for (const s of shakes) { const a = t - s.t; if (a > 0) e = Math.max(e, s.k * (0.62 * smooth(0.1, 1.2, a) + 0.38 * smooth(1.7, 2.7, a)) * (1 - smooth(3.3, 6.8, a))); } return Math.min(1, e); }
