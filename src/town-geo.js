// Геометрия города: накопители с общим состоянием (матрица дома, «кривизна ручной работы», тень у стен) и набор примитивов.
// Атрибут ext = (u, v, вид материала, случайное число) — по нему единый материал рисует кирпич, доски, черепицу (см. town-mat.js).
import * as THREE from 'three';

// виды поверхности для единого материала
export const K = { PLAIN: 0, PLASTER: 1, BRICK: 2, STONE: 3, WOOD: 4, TILE: 5, IRON: 6, GOLD: 7, PLANK: 8, ICE: 9, FIR: 10 };

// ---------- цвет ----------
const _c = new THREE.Color(), cache = new Map();
export const rgb = (h) => { if (Array.isArray(h)) return h; let v = cache.get(h); if (!v) { _c.set(h); cache.set(h, v = [_c.r, _c.g, _c.b]); } return v; };
export const mul = (h, k) => rgb(h).map((x) => x * k);
export const mix = (a, b, t) => { a = rgb(a); b = rgb(b); return a.map((x, i) => x + (b[i] - x) * t); };

// ---------- шум ----------
const h2 = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
export function n2(x, y) { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return (h2(i, j) * (1 - u) + h2(i + 1, j) * u) * (1 - v) + (h2(i, j + 1) * (1 - u) + h2(i + 1, j + 1) * u) * v; }
export const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
export function tr(m) { if (!m || m.isMatrix4) return m || null; const { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1, sx = s, sy = s, sz = s } = m; return new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(sx, sy, sz)); }

const FACES = [
  ['+x', [1, 0, 0], [0, 0, -1], [0, 1, 0]], ['-x', [-1, 0, 0], [0, 0, 1], [0, 1, 0]], ['+y', [0, 1, 0], [1, 0, 0], [0, 0, -1]],
  ['-y', [0, -1, 0], [1, 0, 0], [0, 0, 1]], ['+z', [0, 0, 1], [1, 0, 0], [0, 1, 0]], ['-z', [0, 0, -1], [-1, 0, 0], [0, 1, 0]],
];
const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _nm = new THREE.Matrix3(), _nm2 = new THREE.Matrix3(), _tm = new THREE.Matrix4();

export class Geo {
  constructor(st) { this.st = st; this.p = []; this.n = []; this.c = []; this.e = []; this.i = []; this.k = 0; }
  get tris() { return this.i.length / 3; }
  // сырой меш: P — координаты, N — нормали (null — сгладить), UV — координаты узора, I — индексы; m — локальное размещение
  raw(P, N, UV, I, m, col, kind = 0) {
    const st = this.st, base = this.p.length / 3, nv = P.length / 3, rnd = h2(++this.k, 7.3); m = tr(m);
    if (!N) { N = new Float32Array(P.length); for (let t = 0; t < I.length; t += 3) { const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3; const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]; const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const q of [a, b, c]) { N[q] += x; N[q + 1] += y; N[q + 2] += z; } } }
    const L = st.S && m ? _tm.multiplyMatrices(st.S, m) : st.S || m; if (L) _nm.getNormalMatrix(L); if (st.M) _nm2.getNormalMatrix(st.M);
    const fn = typeof col === 'function', cc = fn ? null : rgb(col);
    for (let j = 0; j < nv; j++) {
      _v.set(P[j * 3], P[j * 3 + 1], P[j * 3 + 2]); _n.set(N[j * 3], N[j * 3 + 1], N[j * 3 + 2]); const lc = fn ? rgb(col(_v.x, _v.y, _v.z, j)) : cc;
      if (L) { _v.applyMatrix4(L); _n.applyMatrix3(_nm); } const ao = st.ao ? st.ao(_v.x, _v.y, _v.z) : 1;
      if (st.soft) { const r = Math.hypot(_v.x, _v.z) || 1; _n.normalize(); _n.x += st.soft * _v.x / r; _n.y += st.soft * 0.6; _n.z += st.soft * _v.z / r; } // мягкая светотень: нормали тянутся к общему объёму
      if (st.warp) st.warp(_v); if (st.M) { _v.applyMatrix4(st.M); _n.applyMatrix3(_nm2); } _n.normalize();
      this.p.push(_v.x, _v.y, _v.z); this.n.push(_n.x, _n.y, _n.z); this.c.push(lc[0] * ao, lc[1] * ao, lc[2] * ao); this.e.push(UV ? UV[j * 2] : 0, UV ? UV[j * 2 + 1] : 0, kind, rnd);
    }
    for (const q of I) this.i.push(base + q); return this;
  }
  // коробка; skip — строка с гранями, которых не видно ('-z' и т.п.)
  box(w, h, d, m, col, kind = 0, skip = '') {
    const H = [w / 2, h / 2, d / 2], P = [], N = [], UV = [], I = []; const off = kind === K.WOOD ? this.k * 1.37 : 0;
    for (const [id, n, u, v] of FACES) {
      if (skip.includes(id)) continue; const b = P.length / 3, hu = Math.abs(u[0]) * H[0] + Math.abs(u[1]) * H[1] + Math.abs(u[2]) * H[2], hv = Math.abs(v[0]) * H[0] + Math.abs(v[1]) * H[1] + Math.abs(v[2]) * H[2], sw = kind === K.WOOD && hv > hu;
      for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { for (let q = 0; q < 3; q++) P.push(n[q] * H[q] + u[q] * hu * a + v[q] * hv * c); N.push(...n); UV.push((sw ? c * hv : a * hu) + off, (sw ? a * hu : c * hv) + off); }
      I.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    return this.raw(P, N, UV, I, m, col, kind);
  }
  // сетка: f(i,j) -> [x,y,z,u?,v?]; нормаль = d/di × d/dj, сглаженная
  grid(ni, nj, f, m, col, kind = 0) {
    const P = [], UV = [], I = []; for (let i = 0; i <= ni; i++) for (let j = 0; j <= nj; j++) { const q = f(i, j); P.push(q[0], q[1], q[2]); UV.push(q[3] ?? q[0], q[4] ?? q[1]); }
    const w = nj + 1; for (let i = 0; i < ni; i++) for (let j = 0; j < nj; j++) { const a = i * w + j, b = a + w, c = b + 1, d = a + 1; I.push(a, b, c, a, c, d); }
    return this.raw(P, null, UV, I, m, col, kind);
  }
  // тело вращения вокруг Y: prof — [[r,y],...] снизу вверх; flat — гранёный профиль
  lathe(prof, seg, m, col, kind = 0, flat = false, a0 = 0) {
    const P = [], N = [], UV = [], I = []; const R = (f) => { for (let j = 0; j <= seg; j++) { const a = a0 + j / seg * Math.PI * 2; f(Math.sin(a), Math.cos(a), j); } };
    if (flat) for (let k = 0; k < prof.length - 1; k++) { const [r0, y0] = prof[k], [r1, y1] = prof[k + 1], l = Math.hypot(r1 - r0, y1 - y0) || 1, nr = (y1 - y0) / l, ny = -(r1 - r0) / l, b = P.length / 3; R((s, c, j) => { P.push(s * r0, y0, c * r0, s * r1, y1, c * r1); N.push(s * nr, ny, c * nr, s * nr, ny, c * nr); const u = j / seg * 6.283 * Math.max(r0, r1); UV.push(u, y0, u, y1); }); for (let j = 0; j < seg; j++) { const a = b + j * 2; I.push(a, a + 2, a + 3, a, a + 3, a + 1); } }
    else { prof.forEach(([r, y], k) => { const a = prof[Math.max(0, k - 1)], c = prof[Math.min(prof.length - 1, k + 1)], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, nr = (c[1] - a[1]) / l, ny = -(c[0] - a[0]) / l; R((s, co, j) => { P.push(s * r, y, co * r); N.push(s * nr, ny, co * nr); UV.push(j / seg * 6.283 * r, y); }); }); const w = seg + 1; for (let k = 0; k < prof.length - 1; k++) for (let j = 0; j < seg; j++) { const a = k * w + j, b = a + 1, c = a + w; I.push(a, b, c + 1, a, c + 1, c); } }
    return this.raw(P, N, UV, I, m, col, kind);
  }
  // гранёное тело вращения: каждая грань плоская (шатры, фонари)
  spike(r, h, m, col, kind = 0) { return this.raw([r, 0, 0, 0, 0, r, -r, 0, 0, 0, 0, -r, 0, h, 0], [1, 0, 0, 0, 0, 1, -1, 0, 0, 0, 0, -1, 0, -1, 0], null, h < 0 ? [0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0, 4] : [1, 0, 4, 2, 1, 4, 3, 2, 4, 0, 3, 4], m, col, kind); } // сосулька, остриё
  octa(r, m, col, kind = 0) { return this.raw([0, r, 0, r, 0, 0, 0, 0, r, -r, 0, 0, 0, 0, -r, 0, -r * 1.2, 0], [0, 1, 0, 1, 0, 0, 0, 0, 1, -1, 0, 0, 0, 0, -1, 0, -1, 0], null, [0, 2, 1, 0, 3, 2, 0, 4, 3, 0, 1, 4, 5, 1, 2, 5, 2, 3, 5, 3, 4, 5, 4, 1], m, col, kind); } // лампочка, ягода
  facet(prof, seg, m, col, kind = 0, a0 = 0) { const D = tr(m); for (let k = 0; k < seg; k++) { const a = a0 + k / seg * Math.PI * 2, b = a0 + (k + 1) / seg * Math.PI * 2; let v = 0; const vs = prof.map(([r, y], i) => (v += i ? Math.hypot(r - prof[i - 1][0], y - prof[i - 1][1]) : 0)); this.grid(1, prof.length - 1, (i, j) => { const [r, y] = prof[j], q = i ? b : a; return [Math.sin(q) * r, y, Math.cos(q) * r, (i ? 1 : -1) * r * Math.sin(Math.PI / seg), vs[j]]; }, D, col, kind); } return this; }
  cyl(r0, r1, h, seg, m, col, kind = 0, cap = true) { return this.lathe(cap ? [[r0, 0], [r1, h], [0.0001, h]] : [[r0, 0], [r1, h]], seg, m, col, kind, true); } // r0 — низ
  // многоугольник в плоскости XY (обход против часовой, нормаль +Z) с необязательной толщиной назад
  poly(pts, m, col, kind = 0, depth = 0) {
    const V = pts.map(([x, y]) => new THREE.Vector2(x, y)), tri = THREE.ShapeUtils.triangulateShape(V, []), P = [], N = [], UV = [], I = [];
    for (const [x, y] of pts) { P.push(x, y, 0); N.push(0, 0, 1); UV.push(x, y); } for (const t of tri) I.push(...t);
    if (depth) for (let k = 0; k < pts.length; k++) { const a = pts[k], b = pts[(k + 1) % pts.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (b[1] - a[1]) / l, ny = -(b[0] - a[0]) / l, q = P.length / 3; P.push(a[0], a[1], 0, a[0], a[1], -depth, b[0], b[1], -depth, b[0], b[1], 0); for (let s = 0; s < 4; s++) N.push(nx, ny, 0); UV.push(0, 0, 0, depth, l, depth, l, 0); I.push(q, q + 1, q + 2, q, q + 2, q + 3); }
    return this.raw(P, N, UV, I, m, col, kind);
  }
  // стены с мягко скруглёнными углами: прямоугольник w×d, пояса по высотам ys
  walls(w, d, ys, m, col, kind = 0, r = 0.14, seg = 2) {
    const o = [], X = w / 2 - r, Z = d / 2 - r; [[X, Z, 0], [X, -Z, 1], [-X, -Z, 2], [-X, Z, 3]].forEach(([x, z, q]) => { for (let k = 0; k <= seg; k++) { const a = (q * 90 + k / seg * 90) * Math.PI / 180, s = Math.sin(a), c = Math.cos(a); o.push([x + s * r, z + c * r, s, c]); } }); o.push(o[0]);
    const P = [], N = [], UV = [], I = [], n = o.length; let u = 0; o.forEach(([x, z, nx, nz], k) => { if (k) u += Math.hypot(x - o[k - 1][0], z - o[k - 1][1]); for (const y of ys) { P.push(x, y, z); N.push(nx, 0, nz); UV.push(u, y); } });
    const h = ys.length; for (let k = 0; k < n - 1; k++) for (let j = 0; j < h - 1; j++) { const a = k * h + j, b = a + h; I.push(a, b, b + 1, a, b + 1, a + 1); }
    return this.raw(P, N, UV, I, m, col, kind);
  }
  // подушка: верхняя часть эллипсоида с неровностями (снежные шапки, сугробы)
  pillow(rx, ry, rz, m, col, seg = 12, rings = 4, kind = 0, bump = 0.12, low = -0.25) {
    const sd = this.k * 3.1; return this.grid(rings, seg, (i, j) => { const a = j / seg * Math.PI * 2, f = Math.PI / 2 - (Math.PI / 2 - low) * (1 - i / rings), cr = Math.cos(f), k = 1 + (n2(Math.cos(a) * 1.3 + sd, Math.sin(a) * 1.3 + i * 0.7) - 0.5) * bump * 2 * (i < rings ? 1 : 0); return [Math.cos(a) * cr * rx * k, Math.sin(f) * ry * (0.9 + 0.1 * k), Math.sin(a) * cr * rz * k]; }, m, col, kind);
  }
  // ровный пласт снега со скруглёнными краями: w × d × h, лежит на y=0
  sheet(w, d, h, m, nx = 6, nz = 3) { const L = [[0, -0.12], [0, 0.35], [0.35, 0.86], [1, 1]], e = Math.min(h * 0.9, d * 0.3), sd = this.k * 1.3, ax = (i, n, W) => { const N = n + 6, s = i <= 3 ? -1 : i >= N - 3 ? 1 : 0, k = s < 0 ? i : N - i; return s ? [s * (W / 2 - L[k][0] * e), L[k][1]] : [((i - 3) / n * 2 - 1) * (W / 2 - e), 1]; }; return this.grid(nz + 6, nx + 6, (i, j) => { const [z, a] = ax(i, nz, d), [x, b] = ax(j, nx, w), q = Math.min(a, b) < 0 ? Math.min(a, b) : a * b; return [x + (q > 0 ? (n2(z * 1.1 + sd, x) - 0.5) * 0.05 : 0), h * q * (0.75 + 0.5 * n2(x * 0.7 + sd, z * 0.9)), z + (q >= 0 ? (n2(x * 0.9 + sd, 3) - 0.5) * 0.12 : 0)]; }, m, 0xffffff); }
  // пологий сугроб: сходит на нет к краям, поэтому сливается с землёй
  mound(rx, rz, h, m, seg = 12) { const sd = this.k * 2.3; return this.grid(4, seg, (i, j) => { const a = j % seg / seg * Math.PI * 2, r = [1.12, 0.82, 0.55, 0.26, 0][i], c = Math.cos(a), s = Math.sin(a), q = Math.max(0, 1 - r * r), k = 0.82 + 0.4 * n2(c * 1.2 + sd, s * 1.2 + sd); return [c * r * rx * k, i ? h * Math.pow(q, 1.5) * (0.8 + 0.4 * n2(c * r * 2 + sd, s * r * 2)) : -0.12, s * r * rz * k]; }, m, 0xffffff); }
  // снежный валик на подоконнике, перилах, вывеске: len × 2dp × h, лежит на y=0
  bar(len, dp, h, m) { const X = [-1, -0.84, 0, 0.84, 1], sd = this.k * 1.7; return this.grid(4, 2, (i, j) => { const e = i % 4 ? 1 : 0, g = h * (0.85 + 0.4 * n2(i * 1.3 + sd, sd)); return [X[i] * len / 2, j ? g * e * (j > 1 ? 1.15 : 0.9) : -0.01, [dp * (0.82 + 0.18 * e), dp * 0.62, -dp][j]]; }, m, 0xffffff); }
  // трубка вдоль ломаной; r — число или функция от доли длины
  tube(pts, r, sides, m, col, kind = 0) {
    const n = pts.length, T = new THREE.Vector3(), U = new THREE.Vector3(), W = new THREE.Vector3(); return this.grid(n - 1, sides, (i, j) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], p = pts[i]; T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); U.set(Math.abs(T.y) > 0.9 ? 1 : 0, Math.abs(T.y) > 0.9 ? 0 : 1, 0).cross(T).normalize(); W.crossVectors(T, U); const g = -j / sides * Math.PI * 2, q = typeof r === 'function' ? r(i / (n - 1)) : r, c = Math.cos(g) * q, s = Math.sin(g) * q; return [p[0] + U.x * c + W.x * s, p[1] + U.y * c + W.y * s, p[2] + U.z * c + W.z * s, i * 0.4, j / sides]; }, m, col, kind);
  }
  geometry(extra = true) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); if (extra) g.setAttribute('ext', new THREE.Float32BufferAttribute(this.e, 4)); g.setIndex(this.i); return g;
  }
}

// Стёкла окон и таблички: у каждого своя картинка атласа (r — фон, f — занавески/свечи поверх), яркость, мерцание, глубина комнаты
export class Panes {
  constructor(st) { this.st = st; this.p = []; this.n = []; this.uv = []; this.r = []; this.f = []; this.k = []; this.i = []; }
  add(pts, uvs, m, { r, f = [0, 0, 0, 0], bright = 1, fire = 0, depth = 1, gloss = 1 }) {
    const st = this.st, base = this.p.length / 3; m = tr(m); const L = st.S && m ? _tm.multiplyMatrices(st.S, m) : st.S || m; if (L) _nm.getNormalMatrix(L); if (st.M) _nm2.getNormalMatrix(st.M);
    pts.forEach(([x, y], j) => { _v.set(x, y, 0); _n.set(0, 0, 1); if (L) { _v.applyMatrix4(L); _n.applyMatrix3(_nm); } if (st.warp) st.warp(_v); if (st.M) { _v.applyMatrix4(st.M); _n.applyMatrix3(_nm2); } _n.normalize(); this.p.push(_v.x, _v.y, _v.z); this.n.push(_n.x, _n.y, _n.z); this.uv.push(uvs[j][0], uvs[j][1]); this.r.push(...r); this.f.push(...f); this.k.push(bright, fire, depth, gloss); });
    for (let j = 1; j < pts.length - 1; j++) this.i.push(base, base + j, base + j + 1);
  }
  rect(w, h, m, o) { this.add([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], [[0, 0], [1, 0], [1, 1], [0, 1]], m, o); }
  // выпуклый контур [[x,y]...] — uv по габаритам
  shape(pts, m, o) { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } this.add(pts, pts.map(([x, y]) => [(x - x0) / (x1 - x0), (y - y0) / (y1 - y0)]), m, o); }
  geometry() { const g = new THREE.BufferGeometry(), A = (k, a, n) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); A('position', this.p, 3); A('normal', this.n, 3); A('uv', this.uv, 2); A('aR', this.r, 4); A('aF', this.f, 4); A('aK', this.k, 4); g.setIndex(this.i); return g; }
}

// Набор накопителей с общим состоянием размещения; fine — мелкие детали, которые не отбрасывают теней
export class Kitset {
  constructor() { this.st = { M: null, warp: null, S: null, ao: null }; this.body = new Geo(this.st); this.fine = new Geo(this.st); this.snow = new Geo(this.st); this.win = new Panes(this.st); this.glow = new Geo(this.st); this.halos = []; this.smoke = []; this.lights = []; this.dials = []; this.dialHalos = []; this.detail = 1; }
  place(x, y, z, ry = 0, warp = null, ao = null) { this.st.M = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z); this.st.warp = warp; this.st.ao = ao; this.st.S = null; return this; }
  sub(m) { this.st.S = tr(m); return this; }
  world(x, y, z) { const v = new THREE.Vector3(x, y, z), st = this.st; if (st.S) v.applyMatrix4(st.S); if (st.warp) st.warp(v); if (st.M) v.applyMatrix4(st.M); return v; }
  halo(x, y, z, color, size, i) { const v = this.world(x, y, z); this.halos.push({ x: v.x, y: v.y, z: v.z, color, size, i }); }
}

// ---------- крыша с толстым снегом ----------
// Конёк вдоль Z, скаты по X. a — полуширина со свесом, b — полудлина со свесом, H — высота конька, hip — длина вальмы, T — толщина снега.
// Возвращает функцию высоты кровли hr(x,z) над линией карниза.
const LIPS = { 1: [[-40, 0.38], [-5], [28], [58], [90]], 0: [[-35, 0.3], [20], [65], [90]] };
export function roof(KS, { a, b, H, y = 0, x = 0, z = 0, ry = 0, hip = 0, T = 0.5, seed = 1, tile = 0x5a3a30, wood = 0x4a3222, trim = 0x6b4a30, over = 0.16, slide = 0, sag = 0.16, th = 0.16, hi = 1, nz = 7, ice = 1, ends = [1, 1], board = 0.3, detail = 1 }) {
  const saveS = KS.st.S; const R = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z); if (saveS) R.premultiply(saveS); KS.st.S = R;
  const hr = (px, pz, round = 0) => { let s = Math.abs(px) / a; if (round) s = Math.sqrt(s * s + round * round * Math.max(0, 1 - s)); let v = H * (1 - s) - 0.05 * H * Math.sin(Math.PI * Math.min(1, s)); if (hip) { const e = H * (b - Math.abs(pz)) / hip; v = round ? -Math.log(Math.exp(-v * 4) + Math.exp(-e * 4)) / 4 : Math.min(v, e); } return v - sag * Math.max(0, 1 - (pz / b) ** 2) * Math.max(0, 1 - s); };
  const { body, fine, snow } = KS, xs = hip ? [-1, -0.8, -0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6, 0.8, 1] : [-1, -0.55, 0, 0.55, 1], nzB = hip ? 10 : 4, sl = Math.hypot(a, H);
  // тело кровли: черепица сверху, доски снизу, ветровые доски по краю
  if (slide) body.grid(nzB, xs.length - 1, (i, j) => { const px = xs[j] * a, pz = (i / nzB * 2 - 1) * b; return [px, hr(px, pz), pz, pz, (1 - Math.abs(xs[j])) * sl]; }, null, tile, K.TILE);
  body.grid(nzB, xs.length - 1, (i, j) => { const px = -xs[j] * a, pz = (i / nzB * 2 - 1) * b; return [px, hr(px, pz) - th, pz, pz, px]; }, null, mul(wood, 0.55), K.WOOD);
  for (const s of [-1, 1]) { const q = nzB; body.grid(q, 1, (i, j) => { const pz = (i / q * 2 - 1) * b * s, e = s * (a + 0.02); return [e, hr(a, pz) + 0.02 - j * (th + 0.05), pz, pz, j * 0.2]; }, null, trim, K.WOOD); }
  if (!hip) for (const s of [-1, 1]) { if (!ends[s > 0 ? 1 : 0]) continue; const n = 8; for (const [dz, dir] of [[0.05, 1], [-0.03, -1]]) body.grid(n, 1, (i, j) => { const px = (i / n * 2 - 1) * a * s * dir; return [px, hr(px, b, 0.05) + 0.03 - (1 - j) * board, s * (b + dz), px, j * 0.25]; }, null, trim, K.WOOD); body.grid(n, 1, (i, j) => { const px = (i / n * 2 - 1) * a * s; return [px, hr(px, b, 0.05) + 0.03 - board, s * (b - 0.03 + (j) * 0.08), px, j]; }, null, trim, K.WOOD); }
  // снежный пласт: скруглённая губа по краям, волнистый свес, местами съехал и открыл черепицу
  const rl = Math.min(0.42, T * 0.85), lip = LIPS[hi].map(([d, inn]) => { const f = d * Math.PI / 180; return [inn !== undefined ? rl * inn : rl * (1 - Math.cos(f)), Math.sin(f)]; }), inner = hi ? [0.3, 0.65, 0.88, 1] : [0.45, 1];
  const nx = lip.length + inner.length - 1, ovX = (sd, pz) => { const n = n2(pz * 0.85 + seed * 7.7 + sd * 31, seed * 1.3), slip = slide ? sm(0.5, 0.78, n2(pz * 0.33 + seed * 3.1 + sd * 11, 4.4)) * slide * sm(b, b - 1.0, Math.abs(pz)) : 0; return over + (n - 0.5) * 0.26 - slip; }, ovZ = (sd, px) => over * 0.75 + (n2(px * 0.9 + seed * 5.1 + sd * 17, 9.1) - 0.5) * 0.16;
  const nodeX = (j, pz) => { const s = j <= nx ? -1 : 1, k = j <= nx ? j : 2 * nx - j, e = a + ovX(s, pz); if (k < lip.length) return [s * (e - lip[k][0]), lip[k][1]]; return [s * (e - rl) * (1 - inner[k - lip.length]), 1]; };
  const nIn = Math.max(2, Math.round(nz * detail)), nzT = 2 * lip.length - 2 + nIn; const nodeZ = (i) => { const s = i < lip.length ? -1 : i > nzT - lip.length ? 1 : 0, k = s < 0 ? i : nzT - i; if (s) return [s, lip[k][0], lip[k][1]]; const t = (i - lip.length + 1) / nIn; return [0, t, 1]; };
  snow.grid(nzT, 2 * nx, (i, j) => {
    const [zs, zi, hz] = nodeZ(i); const guess = zs ? zs * b : (zi * 2 - 1) * (b - rl); const [px, hx] = nodeX(j, guess); const ez = b + ovZ(zs, px), pz = zs ? zs * (ez - zi) : (zi * 2 - 1) * (b + over * 0.75 - rl);
    const s = Math.min(1, Math.abs(px) / a), t = T * (0.72 + 0.62 * n2(px * 0.55 + seed * 2.7, pz * 0.55 + seed) + 0.12 * s), hh = hx < 0 || hz < 0 ? Math.min(hx, hz) * 0.42 : hx * hz;
    return [px, hr(px, pz, 0.085) + t * hh + (hh > 0 ? 0.10 * T * Math.max(0, 1 - s * 5) : 0), pz];
  }, null, (px, py, pz) => { const k = 0.97 + 0.05 * n2(px + seed, pz); return [k, k, k]; });
  // сосульки по карнизам
  if (ice) for (const s of [-1, 1]) { const n = Math.round(b * 2 / 0.3 * detail * ice); for (let k = 0; k < n; k++) { const pz = (k + 0.5 + (h2(k, seed + s) - 0.5) * 0.8) / n * 2 * b * 0.97 - b * 0.97, g = n2(pz * 1.1 + seed * 9, s * 3 + 5), l = (0.12 + 0.95 * Math.pow(h2(k * 1.7, seed * 2.3 + s), 2.2)) * sm(0.3, 0.75, g) * 1.25; if (l < 0.12) continue; if (slide && ovX(s, pz) < 0) continue; fine.spike(0.05 + l * 0.035, -l, { x: s * (a + 0.05 + over * 0.35), y: hr(a, pz) - 0.04, z: pz }, 0xc4d2e2, K.ICE); } }
  KS.st.S = saveS; return hr;
}
