// Рождественская ярмарка вокруг ёлки: шесть киосков с товаром и старинная карусель с лошадками.
import * as THREE from 'three';
import * as L from './layout.js';
import { K, Uber, mtx, local, rbox, gable, snowRoof, cookieHeart, cookieStar, gingerMan, candyCane, bow, toyHouse, nutcracker, teddy, mug, cyl, ball, box, V } from './treeprops.js';

const { TREE, lerp } = L, TAU = Math.PI * 2, H = (c) => new THREE.Color(c);
// угол и радиус от ёлки, куда смотрит прилавок (x, z), товар, полосы навеса, цвет досок
const STALLS = [
  { a: 3.2, r: 11.9, n: [-0.86, 0.5], kind: 'wine', c: [0x8e1c22, 0xeadfc8], wood: 0x7a5236, sign: 0 },
  { a: 4.0, r: 11.8, n: [-0.5, 0.87], kind: 'ginger', c: [0x2c5a46, 0xeadfc8], wood: 0x8a5a38, sign: 1 },
  { a: 4.85, r: 12.0, n: [-0.76, 0.65], kind: 'candles', c: [0xb5832e, 0xf0e4cc], wood: 0x6e4a34, sign: 2 },
  { a: 5.87, r: 11.9, n: [-0.98, 0.2], kind: 'sweets', c: [0xa8424c, 0xf1e8da], wood: 0x86603e, sign: 3 },
  { a: 0.75, r: 12.0, n: [-0.99, -0.02], kind: 'balls', c: [0x2f4a6a, 0xe6ddcc], wood: 0x74503a, sign: 4 },
  { a: 1.52, r: 11.9, n: [-0.86, -0.5], kind: 'toys', c: [0x8e1c22, 0xe8d9ba], wood: 0x805636, sign: 5 },
].map((s) => ({ ...s, x: TREE.x + Math.cos(s.a) * s.r, z: TREE.z + Math.sin(s.a) * s.r, ry: Math.atan2(s.n[0], s.n[1]) }));
export const CAROUSEL = { x: -3.3, z: 6.25, r: 3.2, h: 6.1 }; // между фонарями кольца, не заходит на лёд пруда

const W = 3.3, D = 2.2, EAVE = 2.55, RIDGE = 1.05; // киоск
const SIGNS = ['Глинтвейн', 'Пряники', 'Свечи', 'Сладости', 'Игрушки', 'Подарки'];

function signTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d');
  SIGNS.forEach((t, i) => {
    const x = (i % 2) * 512, y = Math.floor(i / 2) * 170, bg = ['#4a1d18', '#22392f', '#3a2a1c', '#5a2230', '#1f3044', '#4a2a18'][i]; g.fillStyle = bg; g.fillRect(x, y, 512, 170); for (let k = 0; k < 26; k++) { g.fillStyle = `rgba(0,0,0,${0.04 + 0.05 * L.hash(i * 31 + k)})`; g.fillRect(x, y + L.hash(k + i * 7) * 170, 512, 2 + 4 * L.hash(k * 3)); }
    g.strokeStyle = '#d6a452'; g.lineWidth = 5; g.strokeRect(x + 14, y + 14, 484, 142); g.lineWidth = 1.6; g.strokeRect(x + 23, y + 23, 466, 124);
    g.fillStyle = '#f0d9a4'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `italic bold ${t.length > 8 ? 66 : 78}px Georgia, "Times New Roman", serif`; g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 6; g.fillText(t, x + 256, y + 82); g.shadowBlur = 0;
    for (const s of [-1, 1]) { g.save(); g.translate(x + 256 + s * 222, y + 85); g.rotate(Math.PI / 4); g.fillStyle = '#d6a452'; g.fillRect(-6, -6, 12, 12); g.restore(); }
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

// полосатый навес с фестонами: крепится к y=0,z=0, выносится вперёд на d и опускается на drop
function awning(w, d, drop, n, cols, nv = 3) {
  const P = [], C = [], tri = (a, b, c, col) => { P.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) C.push(col.r, col.g, col.b); }, A = [H(cols[0]), H(cols[1])];
  for (let i = 0; i < n; i++) { const x0 = (i / n - 0.5) * w, x1 = ((i + 1) / n - 0.5) * w, c = A[i % 2], q = (x, v) => [x, -drop * Math.pow(v, 0.8) - 0.05 * Math.sin(Math.PI * v), d * v]; for (let j = 0; j < nv; j++) { const a = q(x0, j / nv), b = q(x1, j / nv), e = q(x0, (j + 1) / nv), f = q(x1, (j + 1) / nv); tri(a, e, b, c); tri(b, e, f, c); }
    const xm = (x0 + x1) / 2, k = 5; let prev = [x0, -drop - 0.1, d + 0.01]; const top0 = [x0, -drop, d], top1 = [x1, -drop, d]; tri(top0, prev, top1, c); for (let s = 1; s <= k; s++) { const t = Math.PI * (1 - s / k), p = [xm + Math.cos(t) * (x1 - x0) / 2, -drop - 0.1 - Math.sin(t) * 0.11, d + 0.02]; tri(top1, prev, p, c); prev = p; } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.computeVertexNormals(); return g;
}

// B — общий сборщик с ёлкой, uber — его материал, proxies — невидимые силуэты для теней и карты снега
export function createFair(ctx, { lod, B, uber, proxies: PX, proxy }) {
  const { kit, townScene } = ctx, r = L.rng(515), root = new THREE.Group(); townScene.add(root);
  const { wood, rough, goods, metal, snow, glow, cloth } = K, signs = kit.mat({ map: signTexture(), roughness: 0.6, lamp: 1.5, grain: 0 }), SB = new kit.Builder();
  const bulbs = [], halos = [], balls = [], steam = [], sprigs = [];
  const BULB = [0xffa440, 0xffa440, 0xffb85c, 0xe8583c, 0xffa440, 0x7fbf8a]; const WHITE = 0xffffff;
  const wpos = (l, x, y, z) => V(x, y, z).applyMatrix4(l.P), bulb = (l, x, y, z, c, s = 0.055) => { const p = wpos(l, x, y, z); bulbs.push([p, c, s]); };
  const garland = (l, a, b, n, sag, cols = BULB) => { for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; bulb(l, lerp(a[0], b[0], t), lerp(a[1], b[1], t) - sag * 4 * t * (1 - t), lerp(a[2], b[2], t), cols[i % cols.length]); } };
  const fir = (l, x, y, z, dx, dy, dz, s) => sprigs.push(l.P.clone().multiply(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), V(dx, dy, dz).normalize()), V(s, s, s))));
  const shade = (c, k) => H(c).multiplyScalar(k);
  // ---------- товары ----------
  const flat = (l, x, y, z, c, s = 0.1) => l.add(goods, cyl(1, 1, 0.3, 7), { x, y, z, ry: r() * 3, sx: s, sy: 0.1, sz: s }, c);
  const crate = (l, x, y, z, w = 0.6, h = 0.32, d = 0.42, fill = null) => { for (const s of [-1, 1]) { l.add(wood, box(w, h, 0.04), { x, y: y + h / 2, z: z + s * d / 2 }, shade(0x9a7046, 0.8 + 0.3 * r())); l.add(wood, box(0.04, h, d), { x: x + s * w / 2, y: y + h / 2, z }, shade(0x8a6240, 0.8 + 0.3 * r())); } l.add(wood, box(w, 0.03, d), { x, y: y + h * 0.72, z }, 0x3a2618); fill?.(x, y + h * 0.78, z); };
  const barrel = (l, x, z, s = 1, y = 0) => { l.add(rough, cyl(0.27, 0.27, 0.4, 11), { x, y: y + 0.55 * s, z, s }, 0x74502f); l.add(rough, cyl(0.33, 0.27, 0.35, 11, true), { x, y: y + 0.18 * s, z, s, rx: 0 }, 0x7c5633); l.add(rough, cyl(0.27, 0.33, 0.35, 11, true), { x, y: y + 0.52 * s, z, s }, 0x7c5633); for (const q of [0.12, 0.36, 0.6]) l.add(metal, cyl(q === 0.36 ? 0.342 : 0.31, q === 0.36 ? 0.342 : 0.31, 0.045, 11, true), { x, y: y + q * s, z, s }, 0x5a5652); };
  const pot = (l, x, z, s) => { l.add(rough, cyl(0.2, 0.15, 0.3, 9), { x, y: 0.15 * s, z, s }, 0x8a4a30); for (let t = 0; t < 4; t++) for (let k = 0; k < 6 - t; k++) { const a = k / (6 - t) * TAU + t; fir(l, x, (0.42 + t * 0.25) * s, z, Math.cos(a), 0.05 + t * 0.2, Math.sin(a), (0.64 - t * 0.11) * s); } for (let k = 0; k < 3; k++) fir(l, x, 1.18 * s, z, 0.3 * Math.cos(k * 2.1), 1, 0.3 * Math.sin(k * 2.1), 0.46 * s); bulb(l, x, 1.7 * s, z, 0xffc070, 0.06); };
  const GOODS = {
    wine(l) {
      l.add(metal, cyl(0.36, 0.3, 0.42, 14), { x: -0.75, y: 1.3, z: 0.95 }, 0xb8653a); l.add(metal, cyl(0.385, 0.385, 0.04, 14), { x: -0.75, y: 1.51, z: 0.95 }, 0xd89058); l.add(goods, cyl(0.33, 0.33, 0.02, 14), { x: -0.75, y: 1.525, z: 0.95 }, 0x5a0f16); for (let i = 0; i < 4; i++) flat(l, -0.75 + Math.cos(i * 1.7) * 0.18, 1.545, 0.95 + Math.sin(i * 1.7) * 0.18, 0xd98a2a, 0.07); l.add(metal, cyl(0.015, 0.015, 0.6, 5), { x: -0.6, y: 1.75, z: 0.95, rz: -0.35 }, 0xd8b070);
      steam.push([wpos(l, -0.75, 1.55, 0.95), 1.0]); l.add(metal, ball(0.24, 12, 8), { x: 0.05, y: 1.2, z: 0.5, sy: 0.9 }, 0xb8653a); l.add(metal, cyl(0.03, 0.05, 0.3, 6), { x: 0.28, y: 1.28, z: 0.5, rz: -0.9 }, 0xb8653a);
      for (let i = 0; i < 9; i++) mug(l, { x: 0.35 + (i % 5) * 0.26, y: 1.09, z: 1.12 - Math.floor(i / 5) * 0.28, ry: r() * 6, s: 1.05 }, goods, [0x9a1f24, 0xe6dcc6, 0x2c5a46, 0x9a1f24][i % 4]); steam.push([wpos(l, 0.6, 1.3, 1.1), 0.5], [wpos(l, 1.2, 1.3, 1.0), 0.45]);
      for (let k = 0; k < 2; k++) for (let i = 0; i < 9; i++) { const c = [0x4a1a1e, 0x2f4a30, 0x5a3a1a][(i + k) % 3], x = -1.25 + i * 0.31; l.add(goods, cyl(0.075, 0.075, 0.26, 7), { x, y: 1.52 + k * 0.5, z: -0.86 }, c); l.add(goods, cyl(0.025, 0.06, 0.13, 6), { x, y: 1.71 + k * 0.5, z: -0.86 }, c); }
      barrel(l, 2.25, 0.9, 1.15); barrel(l, 2.6, 0.2, 1.0); mug(l, { x: 2.2, y: 0.86, z: 0.95, s: 1.1 }, goods, 0x9a1f24); mug(l, { x: 2.38, y: 0.86, z: 0.8, s: 1.1, ry: 2 }, goods, 0xe6dcc6); steam.push([wpos(l, 2.2, 1.08, 0.95), 0.4]);
    },
    ginger(l) {
      for (let i = 0; i < 6; i++) cookieHeart(l, { x: -1.3 + i * 0.52, y: 1.76 - (i % 2) * 0.1, z: 1.0, s: 0.36, ry: (r() - 0.5) * 0.5 }, goods);
      toyHouse(l, { x: -0.1, y: 1.09, z: 0.95, s: 0.62, ry: 0.2 }, goods, snow, glow, 0x8f5a30, 0xe9dcc8); for (let i = 0; i < 6; i++) gingerMan(l, { x: -1.25 + i * 0.5, y: 1.62, z: -0.82, s: 0.48 }, goods, [0xa8242a, 0x2f6a48][i % 2]); for (let i = 0; i < 5; i++) cookieStar(l, { x: -1.1 + i * 0.55, y: 2.12, z: -0.82, s: 0.36, rz: i }, goods, i % 2 ? 6 : 5);
      crate(l, -1.15, 1.09, 0.95, 0.62, 0.16, 0.5, (x, y, z) => { for (let i = 0; i < 10; i++) flat(l, x - 0.22 + (i % 4) * 0.15, y + 0.05 + 0.03 * r(), z - 0.15 + Math.floor(i / 4) * 0.15, [0x9a5a2c, 0xb87a40, 0x7a4220][i % 3], 0.085); }); crate(l, 1.05, 1.09, 0.95, 0.7, 0.16, 0.5, (x, y, z) => { for (let i = 0; i < 10; i++) flat(l, x - 0.26 + (i % 4) * 0.17, y + 0.05 + 0.03 * r(), z - 0.15 + Math.floor(i / 4) * 0.15, [0xe3cfa6, 0x9a5a2c, 0xa8242a][i % 3], 0.085); });
      pot(l, -2.15, 1.0, 1.05);
    },
    candles(l) {
      const star = (x, y, z, s, c) => { for (let i = 0; i < 14; i++) { const k = (i + 0.5) / 14, p = Math.acos(1 - 2 * k), q = i * 2.39996, d = V(Math.sin(p) * Math.cos(q), Math.cos(p), Math.sin(p) * Math.sin(q)); l.add(glow, new THREE.ConeGeometry(0.34, 1, 4).translate(0, 0.5, 0), new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d), V(s, s, s)), shade(c, 0.34 + 0.2 * r())); } const p = wpos(l, x, y, z); halos.push({ x: p.x, y: p.y, z: p.z, color: c, size: s * 3.4, i: 0.5 }); };
      star(-1.0, 1.82, 1.05, 0.26, 0xffb050); star(0.05, 1.88, 1.05, 0.21, 0xff7038); star(1.05, 1.8, 1.05, 0.26, 0xffcf80);
      for (let i = 0; i < 11; i++) { const x = -1.35 + i * 0.27, z = 0.85 + (i % 2) * 0.26, h = 0.14 + 0.24 * r(); l.add(goods, cyl(0.07, 0.075, 1, 8), { x, y: 1.09 + h / 2, z, sy: h, sx: 1, sz: 1 }, [0xe9dcc2, 0xa8322c, 0xd8b070, 0x41634e][i % 4]); l.add(glow, ball(0.025, 5, 4), { x, y: 1.13 + h, z, sy: 2.2 }, 0xffc060); const p = wpos(l, x, 1.15 + h, z); halos.push({ x: p.x, y: p.y, z: p.z, color: 0xffa848, size: 0.26, i: 0.55 }); }
      for (let i = 0; i < 6; i++) { const x = -1.2 + i * 0.48, y = 1.42 + (i % 2) * 0.5; l.add(glow, box(0.13, 0.2, 0.13), { x, y: y + 0.12, z: -0.82 }, shade(0xffa040, 0.6)); for (const s of [0, 0.24]) l.add(metal, box(0.18, 0.03, 0.18), { x, y: y + s, z: -0.82 }, 0x4a4038); l.add(metal, cyl(0.02, 0.11, 0.1, 4), { x, y: y + 0.3, z: -0.82, ry: 0.78 }, 0x4a4038); }
      pot(l, 2.15, 1.0, 1.15);
    },
    sweets(l) {
      for (let i = 0; i < 7; i++) candyCane(l, { x: -1.35 + i * 0.45, y: 1.86, z: 1.02, s: 0.42, ry: r() }, goods, i % 3 === 1 ? 0x2f6a48 : 0xa8242a);
      for (let i = 0; i < 9; i++) { const x = -1.3 + (i % 5) * 0.2, z = 0.85 + Math.floor(i / 5) * 0.22; l.add(goods, ball(0.09, 8, 6), { x, y: 1.18, z }, 0x9a1218); l.add(goods, cyl(0.012, 0.012, 0.2, 4), { x, y: 1.32, z }, 0xe0cfa8); }
      for (let i = 0; i < 5; i++) { const x = 0.15 + i * 0.3, c = [0xc9535c, 0xe3b45a, 0x6fa386, 0xe9dcc8, 0x8a4a78][i]; l.add(goods, cyl(0.12, 0.12, 0.26, 9), { x, y: 1.22, z: 0.95 }, c); l.add(metal, ball(0.12, 9, 5), { x, y: 1.36, z: 0.95, sy: 0.5 }, 0xd8a040); }
      for (let i = 0; i < 7; i++) { const x = -1.25 + i * 0.42; l.add(goods, cyl(0.14, 0.14, 0.05, 12), { x, y: 1.72, z: -0.82, rx: Math.PI / 2 }, [0xc9535c, 0xe9dcc8, 0xe3a04a][i % 3]); l.add(goods, cyl(0.08, 0.08, 0.06, 10), { x, y: 1.72, z: -0.81, rx: Math.PI / 2 }, [0xe9dcc8, 0xa8242a, 0xf0e4cc][i % 3]); l.add(goods, cyl(0.012, 0.012, 0.3, 4), { x, y: 1.5, z: -0.82 }, 0xe9dcc8); } crate(l, 2.1, 0, 0.8, 0.7, 0.5, 0.55);
    },
    balls(l) {
      const C = [0x9c1219, 0xd9952e, 0xe8c48c, 0xa9b9cc, 0x1e4a6a, 0xb04a20]; for (let i = 0; i < 9; i++) balls.push([wpos(l, -1.36 + i * 0.34, 1.92 - (i % 3) * 0.13, 1.02), 0.105, C[(i * 5) % 6], i % 5, r()]);
      for (const x of [-0.95, 0, 0.95]) crate(l, x, 1.09, 0.95, 0.72, 0.2, 0.5, (cx, y, z) => { for (let i = 0; i < 10; i++) balls.push([wpos(l, cx - 0.26 + (i % 5) * 0.13, y + 0.07 + (i % 2) * 0.03, z - 0.1 + Math.floor(i / 5) * 0.2), 0.075, C[Math.floor(r() * 6)], Math.floor(r() * 5), r()]); });
      for (let k = 0; k < 2; k++) for (let i = 0; i < 8; i++) balls.push([wpos(l, -1.2 + i * 0.34, 1.5 + k * 0.5, -0.8), 0.12, C[(i + k * 2) % 6], (i + k) % 5, r()]); pot(l, -2.1, 0.9, 1.1);
    },
    toys(l) {
      for (let i = 0; i < 5; i++) nutcracker(l, { x: -1.2 + i * 0.36, y: 1.4, z: -0.82, s: 0.26 }, goods, metal, [0x8a1e22, 0x27405f, 0x2c5a46][i % 3]); teddy(l, { x: -1.05, y: 1.09, z: 0.95, s: 0.55, ry: 0.2 }, goods, 0x8a5a34); teddy(l, { x: -0.5, y: 1.09, z: 0.9, s: 0.45, ry: -0.2 }, goods, 0xc7b294, 0x2c5a48);
      for (let i = 0; i < 5; i++) { const s = 0.34 - i * 0.048, x = 0.1 + i * 0.29 - i * i * 0.012, b = ball(1, 10, 7), m = l.at({ x, y: 1.09, z: 0.95, s }), c = [0x9c1c22, 0x1f4a6a, 0xb5832e, 0x2c5a46, 0x8a2c50][i]; m.add(goods, b, { y: 0.42, sx: 0.36, sy: 0.44, sz: 0.36 }, c); m.add(goods, b, { y: 0.94, s: 0.26 }, c); m.add(goods, b, { y: 0.95, z: 0.09, sx: 0.18, sy: 0.18, sz: 0.19 }, 0xe8c4a0); m.add(goods, b, { y: 0.66, z: 0.22, sx: 0.1, sy: 0.06, sz: 0.08 }, 0xe3b45a); m.add(goods, b, { y: 0.4, z: 0.3, s: 0.085 }, 0xe8d2a0); m.add(goods, b, { y: 0.12, sx: 0.31, sy: 0.12, sz: 0.31 }, 0x2a1c18); } // матрёшки
      for (let i = 0; i < 4; i++) { l.add(goods, cyl(0.14, 0.14, 0.16, 10), { x: 0.75 + (i % 2) * 0.36, y: 1.48 + Math.floor(i / 2) * 0.5, z: -0.8 }, [0x9c1c22, 0x27405f, 0xb5832e, 0x2c5a46][i]); l.add(goods, cyl(0.145, 0.145, 0.03, 10), { x: 0.75 + (i % 2) * 0.36, y: 1.57 + Math.floor(i / 2) * 0.5, z: -0.8 }, 0xe8dcc4); }
      for (let i = 0; i < 6; i++) cookieStar(l, { x: -1.25 + i * 0.5, y: 1.9, z: 1.02, s: 0.26, rz: i }, goods, 5); crate(l, 2.05, 0, 0.9, 0.75, 0.55, 0.6); teddy(l, { x: 2.05, y: 0.4, z: 0.9, s: 0.6 }, rough, 0x6b4630, 0xb0872c);
    },
  };

  // ---------- киоск ----------
  STALLS.forEach((s, si) => {
    const l = local(B, { x: s.x, y: L.groundHeight(s.x, s.z) - 0.02, z: s.z, ry: s.ry }), wc = () => shade(s.wood, 0.72 + 0.5 * r()), side = si % 2 === 0; // side — конёк вдоль прилавка
    l.add(rough, box(W + 0.35, 0.3, D + 0.6), { y: 0.0, z: 0.1 }, 0x4a3424);
    for (let i = 0; i < 9; i++) { const y = 0.3 + i * 0.265; l.add(wood, box(W, 0.255, 0.05), { y, z: -D / 2, rz: (r() - 0.5) * 0.006 }, wc()); for (const q of [-1, 1]) l.add(wood, box(0.05, 0.255, D), { x: q * W / 2, y }, wc()); }
    for (let i = 0; i < 11; i++) l.add(wood, box(0.285, 0.9, 0.05), { x: (i / 10 - 0.5) * (W - 0.28), y: 0.6, z: D / 2 + 0.02 + (i % 2) * 0.012 }, wc()); l.add(wood, box(W - 0.1, 0.9, 0.04), { y: 0.6, z: D / 2 - 0.04 }, 0x1e130c); l.add(wood, box(W + 0.2, 0.075, 0.72), { y: 1.05, z: D / 2 - 0.16 }, shade(s.wood, 1.35)); l.add(wood, box(W + 0.05, 0.09, 0.09), { y: 0.95, z: D / 2 + 0.07 }, 0x3c281a);
    for (const y of [1.36, 1.86]) l.add(wood, box(W - 0.1, 0.045, 0.34), { y, z: -0.84 }, shade(s.wood, 1.2));
    for (const x of [-1, 1]) { l.add(wood, box(0.13, 2.5, 0.13), { x: x * (W / 2 + 0.01), y: 1.35, z: D / 2 + 0.02 }, 0x4a3020); l.add(wood, box(0.09, 0.62, 0.09), { x: x * (W / 2 - 0.2), y: 2.28, z: D / 2 + 0.02, rz: x * -0.78 }, 0x4a3020); } l.add(wood, box(W + 0.1, 0.14, 0.12), { y: 2.52, z: D / 2 + 0.02 }, 0x4a3020);
    // крыша
    const rw = side ? D + 0.95 : W + 0.75, rd = side ? W + 0.6 : D + 0.9, k = l.at({ y: EAVE, ry: side ? Math.PI / 2 : 0 }), ang = Math.atan2(RIDGE, rw / 2), sl = Math.hypot(RIDGE, rw / 2);
    k.add(wood, gable(side ? D : W, RIDGE * (side ? D : W) / rw, side ? W : D), {}, shade(s.wood, 0.85)); for (const q of [-1, 1]) { k.add(wood, box(sl + 0.05, 0.07, rd), { x: q * rw / 4, y: RIDGE / 2 + 0.03, rz: -q * ang }, 0x4a3020); }
    k.add(snow, snowRoof(rw + 0.06, RIDGE + 0.04, rd + 0.04, 0.3, si * 1.7 + 1, 9), { y: 0.05 }, null);
    for (const q of [-1, 1]) for (let i = 0; i < 11; i++) { const h = 0.1 + 0.3 * r() * r() + 0.06 * Math.sin(i * 1.3 + si); k.add(snow, new THREE.ConeGeometry(0.03, 1, 5), { x: q * (rw / 2 + 0.05), y: -h / 2 + 0.02, z: (i / 10 - 0.5) * (rd - 0.15) + (r() - 0.5) * 0.12, rx: Math.PI, sy: h }, 0xa9c4e6); }
    // навес, вывеска, гирлянды
    l.add(cloth, awning(W + 0.3, 0.9, 0.3, 11, s.c), { y: 2.5, z: D / 2 + 0.05 }, null);
    const sy = side ? 3.06 : 2.94, sz = side ? D / 2 + 0.7 : D / 2 + 0.54; l.add(wood, rbox(1.72, 0.6, 0.09, 0.03), { y: sy, z: sz, rx: -0.12 }, 0x3a2618); { const pg = new THREE.PlaneGeometry(1.6, 0.5), uv = pg.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, (s.sign % 2 + 0.01 + uv.getX(i) * 0.98) / 2, 1 - (Math.floor(s.sign / 2) * 170 + 4 + (1 - uv.getY(i)) * 162) / 512); SB.add(signs, pg, l.P.clone().multiply(mtx({ y: sy + 0.005, z: sz + 0.052, rx: -0.12 })), WHITE); } l.add(snow, ball(0.5, 9, 5), { y: sy + 0.31, z: sz + 0.02, sx: 1.72, sy: 0.17, sz: 0.24 }, WHITE);
    const az = D / 2 + 0.98, ay = 2.1; for (let i = 0; i < 4; i++) { const x0 = (i / 4 - 0.5) * (W + 0.3); garland(l, [x0, ay + 0.06, az], [x0 + (W + 0.3) / 4, ay + 0.06, az], lod ? 4 : 3, 0.1); }
    for (let i = 0; i < (lod ? 20 : 12); i++) { const n = lod ? 19 : 11, x = (i / n - 0.5) * (W + 0.36); fir(l, x, 2.54 + 0.04 * Math.sin(i * 2.1), D / 2 + 0.13, (i % 2 ? 1 : -1) * 0.8, -0.1 + 0.4 * r(), 0.75, 0.34); if (i < 10) for (const q of [-1, 1]) fir(l, q * (W / 2 + 0.03), 0.5 + i * 0.2, D / 2 + 0.12, (r() - 0.5) * 1.6, -0.7, 0.7, 0.26); }
    // венок с бантом на задней стенке и поленница под ним
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; fir(l, Math.cos(a) * 0.36, 1.75 + Math.sin(a) * 0.36, -D / 2 - 0.09, -Math.sin(a) + 0.3 * Math.cos(a), Math.cos(a) + 0.3 * Math.sin(a), -0.35, 0.36); } bow(l, { y: 1.42, z: -D / 2 - 0.16, ry: Math.PI, s: 0.4 }, K.satin, 0x7c1019);
    for (let i = 0; i < 9; i++) l.add(rough, cyl(0.085, 0.085, 0.5, 6), { x: (i < 5 ? i - 2 : i - 6.5) * 0.18 + 1.0, y: 0.32 + (i < 5 ? 0 : 0.15), z: -D / 2 - 0.3, rx: Math.PI / 2 }, shade(0x8a6844, 0.7 + 0.5 * r()));
    // фонарь внутри, свет
    l.add(glow, box(0.14, 0.2, 0.14), { y: 2.26, z: 0.35 }, 0xffb050); l.add(metal, cyl(0.02, 0.14, 0.12, 4), { y: 2.42, z: 0.35, ry: 0.78 }, 0x4a4038); { const p = wpos(l, 0, 2.26, 0.35); halos.push({ x: p.x, y: p.y, z: p.z, color: 0xffa548, size: 1.5, i: 0.5 }); }
    const f = wpos(l, 0, 0, 1.6), c0 = wpos(l, 0, 0, 0); kit.addLight(f.x, f.z, 0xffb878, 0.78, 3.4); kit.addLight(c0.x, c0.z, 0xffbf80, 0.6, 1.7);
    GOODS[s.kind](l);
    // сугроб у стенок и тень-силуэт
    for (const [x, z, a, b] of [[-W / 2 - 0.1, -0.3, 0.45, 1.3], [W / 2 + 0.1, -0.3, 0.45, 1.3], [0, -D / 2 - 0.1, 1.9, 0.5]]) l.add(snow, ball(1, 10, 5), { x, y: -0.05, z, sx: a, sy: 0.42, sz: b }, WHITE);
    const pl = local(PX, { x: s.x, y: 0, z: s.z, ry: s.ry }); pl.add(proxy, box(W - 0.1, 2.5, D - 0.1), { y: 1.25 }); pl.at({ y: EAVE, ry: side ? Math.PI / 2 : 0 }).add(proxy, gable(rw, RIDGE + 0.12, rd), {});
  });

  // ---------- карусель ----------
  const cg = new THREE.Group(), gy = 0; cg.position.set(CAROUSEL.x, gy, CAROUSEL.z); root.add(cg);
  { const s = local(B, { x: CAROUSEL.x, y: gy, z: CAROUSEL.z }); s.add(rough, cyl(3.3, 3.45, 1.5, 36), { y: -0.55 }, 0x5a5552); for (const [R, h, y] of [[3.42, 0.16, 0.04], [3.7, 0.42, -0.42]]) s.add(snow, new THREE.TorusGeometry(R, h, 6, 36), { y, rx: Math.PI / 2, sz: 0.8 }, WHITE); const pl = local(PX, { x: CAROUSEL.x, y: gy, z: CAROUSEL.z }); pl.add(proxy, cyl(0.4, 3.0, 1.3, 16), { y: 4.75 }); pl.add(proxy, cyl(3.0, 3.0, 0.4, 20), { y: 0.25 }); pl.add(proxy, cyl(0.65, 0.65, 4, 8), { y: 2.2 });
    kit.addLight(CAROUSEL.x, CAROUSEL.z, 0xffba74, 0.66, 4.4); }
  const RB = new Uber(), c = local(RB, {}), red = 0x8e1a20, cream = 0xeadcc0, au = 0xd8a040, NS = 16;
  c.add(goods, cyl(2.95, 2.95, 0.12, 32), { y: 0.36 }, 0x573a26); c.add(metal, cyl(3.0, 3.0, 0.05, 32, true), { y: 0.41 }, au); for (let i = 0; i < 32; i++) { const a = (i + 0.5) / 32 * TAU; c.add(goods, box(0.57, 0.2, 0.03), { x: Math.sin(a) * 2.95, z: Math.cos(a) * 2.95, y: 0.26, ry: a }, i % 2 ? red : cream); }
  c.add(goods, cyl(0.6, 0.6, 3.5, 8), { y: 2.1, ry: Math.PI / 8 }, 0x9c8a6a); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, m = c.at({ x: Math.sin(a) * 0.565, z: Math.cos(a) * 0.565, ry: a }); m.add(metal, box(0.3, 1.5, 0.02), { y: 2.3 }, 0x7c8896); for (const q of [-1, 1]) { m.add(metal, box(0.035, 1.6, 0.045), { x: q * 0.17, y: 2.3 }, au); m.add(metal, box(0.37, 0.04, 0.045), { y: 2.3 + q * 0.8 }, au); } m.add(goods, box(0.36, 0.55, 0.03), { y: 0.95 }, i % 2 ? red : 0x2c5a56); m.add(metal, ball(0.07, 7, 5), { y: 0.95, z: 0.03, sz: 0.5 }, au); }
  c.add(metal, cyl(0.72, 0.6, 0.18, 16), { y: 3.72 }, au); c.add(goods, cyl(3.05, 3.05, 0.05, 32), { y: 3.86 }, 0x6b4a30); for (let i = 0; i < NS; i++) { const a = i / NS * TAU; c.add(metal, box(0.05, 0.07, 2.45), { x: Math.sin(a) * 1.8, z: Math.cos(a) * 1.8, y: 3.81, ry: a }, au); }
  { // шатёр: надутые сегменты, фестоны по краю
    const P = [], C = [], cc = [H(red), H(cream)], q = (a, v, bulge) => { const R = lerp(0.12, 3.12, v), y = 5.45 - 1.5 * Math.pow(v, 0.72) + bulge * 0.1 * Math.sin(Math.PI * v); return [Math.sin(a) * R, y, Math.cos(a) * R]; }, T3 = (a, b, d, col) => { P.push(...a, ...b, ...d); for (let i = 0; i < 3; i++) C.push(col.r, col.g, col.b); };
    for (let i = 0; i < NS; i++) { const a0 = i / NS * TAU, da = TAU / NS, col = cc[i % 2]; for (let h = 0; h < 2; h++) for (let j = 0; j < 4; j++) { const e = [q(a0 + da * h / 2, j / 4, h ? 1 : 0), q(a0 + da * (h + 1) / 2, j / 4, h ? 0 : 1), q(a0 + da * h / 2, (j + 1) / 4, h ? 1 : 0), q(a0 + da * (h + 1) / 2, (j + 1) / 4, h ? 0 : 1)]; T3(e[0], e[2], e[1], col); T3(e[1], e[2], e[3], col); }
      const col2 = cc[(i + 1) % 2], w = (t, y) => { const a = a0 + da * t; return [Math.sin(a) * 3.13, y, Math.cos(a) * 3.13]; }; let pr = w(0, 3.72); for (let s = 1; s <= 6; s++) { const t = s / 6, p = w(t, 3.72 - 0.17 * Math.sin(Math.PI * t)); T3(w((s - 1) / 6, 3.97), pr, p, col2); T3(w((s - 1) / 6, 3.97), p, w(t, 3.97), col2); pr = p; } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.computeVertexNormals(); RB.add(cloth, g, null, null); }
  c.add(metal, new THREE.TorusGeometry(3.14, 0.035, 5, 48), { y: 3.97, rx: Math.PI / 2 }, au); for (let i = 0; i < NS; i++) { const a = i / NS * TAU; c.add(metal, ball(0.075, 7, 5), { x: Math.sin(a) * 3.15, z: Math.cos(a) * 3.15, y: 3.86 }, au); }
  { // снег на шатре: неровная шапка
    const P = [], I = [], M = 40, K = 5; for (let k = 0; k <= K; k++) for (let j = 0; j < M; j++) { const a = j / M * TAU, edge = 0.74 + 0.10 * Math.sin(a * 3 + 1) + 0.07 * Math.sin(a * 7) + 0.05 * Math.sin(a * 13 + 2), v = 0.05 + (edge - 0.05) * k / K, R = lerp(0.12, 3.12, v), y = 5.45 - 1.5 * Math.pow(v, 0.72) + (k === K ? -0.02 : 0.17 * Math.sqrt(1 - (k / K) ** 2 * 0.7) + 0.08); P.push(Math.sin(a) * R, y, Math.cos(a) * R); } for (let k = 0; k < K; k++) for (let j = 0; j < M; j++) { const a = k * M + j, b = k * M + (j + 1) % M; I.push(a, a + M, b, b, a + M, b + M); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); RB.add(snow, g, null, WHITE); }
  c.add(metal, cyl(0.03, 0.05, 0.5, 6), { y: 5.65 }, au); c.add(metal, ball(0.13, 9, 7), { y: 5.62 }, au); c.add(metal, ball(0.075, 8, 6), { y: 5.92 }, au);
  const HN = 8, HR = 2.2; for (let i = 0; i < HN; i++) { const a = i / HN * TAU; c.add(metal, cyl(0.026, 0.026, 3.45, 6), { x: Math.sin(a) * HR, z: Math.cos(a) * HR, y: 2.1 }, 0xe0b050); }
  RB.build(cg, uber);

  // лошадка: морда к +X, шест проходит через седло
  const HB = new Uber(), h = local(HB, {}), hm = { r: 0.42, m: 0, l: 1.25, s: 0 }, body = 0xf0e8dc, hoof = 0x3a2a22, mane = 0xc89a5a, S1 = ball(1, 9, 6), S2 = ball(1, 6, 4);
  h.add(hm, S1, { y: 0, sx: 0.4, sy: 0.21, sz: 0.185 }, body); h.add(hm, S1, { x: 0.3, y: 0.05, sx: 0.2, sy: 0.235, sz: 0.18 }, body); h.add(hm, S1, { x: -0.29, y: 0.03, sx: 0.22, sy: 0.22, sz: 0.19 }, body);
  h.add(hm, cyl(0.085, 0.16, 0.5, 9), { x: 0.48, y: 0.3, rz: -0.5 }, body); h.add(hm, S1, { x: 0.68, y: 0.5, sx: 0.19, sy: 0.092, sz: 0.08, rz: -0.55 }, body); h.add(hm, S1, { x: 0.6, y: 0.55, s: 0.1 }, body); h.add(hm, S2, { x: 0.8, y: 0.42, s: 0.062 }, 0xd8c4b4); for (const q of [-1, 1]) { h.add(hm, new THREE.ConeGeometry(0.03, 0.11, 5), { x: 0.56, y: 0.68, z: q * 0.05 }, body); h.add(hm, S2, { x: 0.68, y: 0.56, z: q * 0.074, s: 0.017 }, 0x120c0a); }
  for (let i = 0; i < 6; i++) h.add(hm, S2, { x: 0.56 - i * 0.055, y: 0.62 - i * 0.085, rz: 0.6, sx: 0.045, sy: 0.1, sz: 0.045 }, mane); for (let i = 0; i < 4; i++) h.add(hm, S2, { x: -0.5 - i * 0.055, y: 0.08 - i * 0.085, rz: -0.35, sx: 0.055 - i * 0.006, sy: 0.1, sz: 0.05 }, mane);
  for (const [x, z, a, b] of [[0.32, 0.1, 1.15, -0.5], [0.3, -0.1, 0.75, -1.0], [-0.34, 0.1, -0.75, -0.35], [-0.36, -0.1, -0.35, -0.75]]) { const kx = x + Math.sin(a) * 0.27, ky = -0.1 - Math.cos(a) * 0.27, a2 = a + b; h.add(hm, cyl(0.07, 0.042, 0.3, 7), { x: (x + kx) / 2, y: (-0.1 + ky) / 2, z, rz: a }, body); h.add(hm, cyl(0.04, 0.03, 0.28, 6), { x: kx + Math.sin(a2) * 0.13, y: ky - Math.cos(a2) * 0.13, z, rz: a2 }, body); h.add(hm, cyl(0.035, 0.045, 0.07, 6), { x: kx + Math.sin(a2) * 0.28, y: ky - Math.cos(a2) * 0.28, z, rz: a2 }, hoof); }
  h.add(hm, S1, { x: -0.02, y: 0.055, sx: 0.25, sy: 0.185, sz: 0.2 }, 0xa01c24); h.add(hm, S1, { x: -0.02, y: 0.16, sx: 0.17, sy: 0.09, sz: 0.13 }, 0x5a2c1a); h.add(hm, S1, { x: -0.17, y: 0.22, sx: 0.04, sy: 0.075, sz: 0.1 }, au); h.add(hm, new THREE.TorusGeometry(0.2, 0.02, 4, 14), { x: 0.36, y: 0.1, ry: Math.PI / 2, rx: 0.25, sx: 0.95, sy: 1.12 }, au); h.add(hm, new THREE.TorusGeometry(0.082, 0.013, 4, 10), { x: 0.72, y: 0.48, ry: Math.PI / 2, rz: -0.5 }, 0xa01c24); h.add(hm, S2, { x: 0.63, y: 0.67, sx: 0.03, sy: 0.09, sz: 0.03 }, 0xa01c24);
  const horses = new THREE.InstancedMesh(HB.geometry(), uber, HN); horses.frustumCulled = false; horses.receiveShadow = true; const HC = [0xffffff, 0xd8c0a4, 0xffffff, 0xb0a8a8, 0xffffff, 0xa87c58, 0xffffff, 0xd0c8c0]; for (let i = 0; i < HN; i++) horses.setColorAt(i, H(HC[i])); cg.add(horses);

  // ---------- сборка ----------
  SB.build(root, { cast: false });
  // лампочки — плоские импостеры, вблизи круглые; ореолы — общий меш
  const bulbMesh = (list, parent) => { const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(2, 2), p = new Float32Array(list.length * 4), cl = new Float32Array(list.length * 3); g.index = q.index; g.setAttribute('position', q.attributes.position); list.forEach(([v, col, s], i) => { p.set([v.x, v.y, v.z, s], i * 4); const k = H(col); cl.set([k.r, k.g, k.b], i * 3); }); g.setAttribute('aP', new THREE.InstancedBufferAttribute(p, 4)); g.setAttribute('aC', new THREE.InstancedBufferAttribute(cl, 3)); g.instanceCount = list.length;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: 'attribute vec4 aP; attribute vec3 aC; varying vec2 vq; varying vec3 vc; void main(){ vq=position.xy; vc=aC; vec4 v=modelViewMatrix*vec4(aP.xyz,1.); v.xy+=position.xy*aP.w; gl_Position=projectionMatrix*v; }', fragmentShader: 'varying vec2 vq; varying vec3 vc; void main(){ float r=dot(vq,vq); if(r>1.) discard; float z=1.-r; gl_FragColor=vec4(mix(vc,vec3(1.,.86,.62),.5*z)*(1.+2.*z),1.); }' })); m.frustumCulled = false; parent.add(m); return m; };
  const hl = kit.makeHalos(halos); root.add(hl);
  { const list = [], hs = []; for (let i = 0; i < 48; i++) { const a = i / 48 * TAU, p = V(Math.sin(a) * 3.19, 3.98, Math.cos(a) * 3.19); list.push([p, 0xffb050, 0.05]); hs.push({ x: p.x, y: p.y, z: p.z, color: 0xffa040, size: 0.42, i: 0.42 }); } for (let i = 0; i < 8; i++) for (let k = 0; k < 4; k++) { const a = (i + 0.5) / 8 * TAU, R = 0.62 + k * 0.75, y = 3.74; const p = V(Math.sin(a) * R, y, Math.cos(a) * R); list.push([p, 0xffc070, 0.05]); hs.push({ x: p.x, y: p.y, z: p.z, color: 0xffa848, size: 0.7, i: 0.5 }); }
    bulbMesh(list, cg); const m = kit.makeHalos(hs); cg.add(m); }
  // пар над глинтвейном: клуб k рождается каждые P секунд, возраст — функция времени
  const PER = 3.2, NP = lod ? 11 : 7, puffs = []; steam.forEach(([p, s], j) => { for (let k = 0; k < NP; k++) puffs.push([p, s, k / NP + j * 0.137, r()]); });
  const sg = new THREE.InstancedBufferGeometry(), sq = new THREE.PlaneGeometry(2, 2), sa = new Float32Array(puffs.length * 4), sb = new Float32Array(puffs.length * 2); sg.index = sq.index; sg.setAttribute('position', sq.attributes.position); puffs.forEach(([p, s, ph, q], i) => { sa.set([p.x, p.y, p.z, s], i * 4); sb.set([ph, q], i * 2); }); sg.setAttribute('aP', new THREE.InstancedBufferAttribute(sa, 4)); sg.setAttribute('aF', new THREE.InstancedBufferAttribute(sb, 2)); sg.instanceCount = puffs.length;
  const sm = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 } }, transparent: true, depthWrite: false, vertexShader: 'attribute vec4 aP; attribute vec2 aF; uniform float uT; varying vec2 vq; varying float va,vs; void main(){ float a=fract(uT+aF.x); vq=position.xy; vs=aF.y*9.; float s=aP.w; va=smoothstep(0.,.15,a)*pow(1.-a,1.5)*.42; vec3 p=aP.xyz+vec3(sin(a*5.+aF.y*6.)*.12+a*.25,a*1.5,cos(a*4.+aF.y*9.)*.10)*s; vec4 v=modelViewMatrix*vec4(p,1.); v.xy+=position.xy*(.12+.42*a)*s; gl_Position=projectionMatrix*v; }',
    fragmentShader: 'varying vec2 vq; varying float va,vs; void main(){ float r=dot(vq,vq); if(r>1.) discard; float n=.6+.4*sin(vq.x*5.+vs)*sin(vq.y*4.+vs*1.7); gl_FragColor=vec4(vec3(.62,.50,.42),va*(1.-r)*(1.-r)*n*1.6); }' });
  const st = new THREE.Mesh(sg, sm); st.frustumCulled = false; st.renderOrder = 12; root.add(st);

  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), one = V(1.25, 1.25, 1.25), P0 = V(0, 0, 0), wrap = (x, p) => ((x % p) + p) % p;
  return {
    sprigs, balls, bulbs, obstacles: [...STALLS.map((s) => ({ x: s.x, z: s.z, r: 2.3 })), { x: CAROUSEL.x, z: CAROUSEL.z, r: 3.6 }],
    update(S) {
      cg.rotation.y = wrap(S.t * 0.5, TAU); sm.uniforms.uT.value = wrap(S.t, PER * 100) / PER;
      for (let i = 0; i < HN; i++) { const a = i / HN * TAU, up = Math.sin(S.t * 1.9 + i * Math.PI * 0.75); M.compose(P0.set(Math.sin(a) * HR, 1.42 + 0.24 * up, Math.cos(a) * HR), Q.setFromEuler(E.set(0, a, 0.07 * Math.cos(S.t * 1.9 + i * Math.PI * 0.75), 'YXZ')), one); horses.setMatrixAt(i, M); } horses.instanceMatrix.needsUpdate = true;
    },
  };
}
