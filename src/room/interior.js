// Тёмная уютная комната за камерой: видна в отражениях стекла и размытой при облёте. Свет запечён в цвета вершин, лампы — светящиеся.
import { THREE } from './common.js';
import { SILL_Y, rng } from '../layout.js';

export function createInterior({ kit, quality }) {
  const group = new THREE.Group(), r = rng(64), b = new kit.Builder(); const base = new THREE.MeshBasicMaterial({ vertexColors: true }), glow = kit.glow({ intensity: 1 });
  const lamps = [[-560, -560, 1400, 1, 0.42, 0.12, 5.2], [640, 330, 1180, 1, 0.62, 0.30, 4.6], [-820, -150, 1230, 1, 0.55, 0.25, 1.3], [-142, 40, 60, 1, 0.55, 0.24, 1.4]]; // очаг, торшер, ёлка, свеча
  const c = new THREE.Color(), lit = (R, G, B) => (x, y, z) => { let a = 0.030, d = 0.030, e = 0.045; for (const l of lamps) { const q = l[6] / (1 + ((x - l[0]) ** 2 + (y - l[1]) ** 2 + (z - l[2]) ** 2) / 34000); a += l[3] * q; d += l[4] * q; e += l[5] * q; } if (z < 520) { const w = 0.5 / (1 + (z / 260) ** 2) * (Math.abs(x) < 430 ? 1 : 0); a += 0.10 * w; d += 0.2 * w; e += 0.5 * w; } return c.setRGB(R * a, G * d, B * e); };
  const wall = (w, h, m, col, n = 16) => b.add(base, new THREE.PlaneGeometry(w, h, n, n), m, col);
  const WX = 1150, H0 = -820, H1 = 1250, Z1 = 1500, zf = 176, my = (H0 + H1) / 2, hh = H1 - H0;
  const paper = lit(0.085, 0.082, 0.066), plank = lit(0.12, 0.072, 0.045), ceil = lit(0.08, 0.072, 0.066), plaster = lit(0.13, 0.13, 0.135);
  // ниша окна: откосы, верх, стена вокруг
  wall(368, 520, { x: -421, y: 200, z: -8, ry: Math.PI / 2 }, plaster); wall(368, 520, { x: 421, y: 200, z: -8, ry: -Math.PI / 2 }, plaster); wall(846, 368, { y: 440, z: -8, rx: Math.PI / 2 }, plaster);
  wall(WX - 421, hh, { x: -(WX + 421) / 2, y: my, z: zf }, paper); wall(WX - 421, hh, { x: (WX + 421) / 2, y: my, z: zf }, paper); wall(846, H1 - 440, { y: (H1 + 440) / 2, z: zf }, paper); wall(846, SILL_Y - 20 - H0, { y: (SILL_Y - 20 + H0) / 2, z: zf - 24 }, paper);
  for (const s of [-1, 1]) wall(26, SILL_Y - H0, { x: s * 421, y: (SILL_Y + H0) / 2, z: zf - 12, ry: -s * Math.PI / 2 }, paper, 2);
  for (const s of [-1, 1]) b.box(base, 34, 560, 14, { x: s * 440, y: 196, z: zf + 4 }, plaster); b.box(base, 930, 34, 16, { y: 462, z: zf + 5 }, plaster);
  wall(Z1 - zf, hh, { x: -WX, y: my, z: (Z1 + zf) / 2, ry: Math.PI / 2 }, paper); wall(Z1 - zf, hh, { x: WX, y: my, z: (Z1 + zf) / 2, ry: -Math.PI / 2 }, paper); wall(WX * 2, hh, { y: my, z: Z1, ry: Math.PI }, paper, 24);
  wall(WX * 2, Z1 - zf + 60, { y: H0, z: (Z1 + zf) / 2 - 30, rx: -Math.PI / 2 }, plank, 24); wall(WX * 2, Z1 - zf, { y: H1, z: (Z1 + zf) / 2, rx: Math.PI / 2 }, ceil);
  // камин с полкой
  const stone = lit(0.26, 0.21, 0.18), wood = lit(0.085, 0.042, 0.022), dark = lit(0.05, 0.04, 0.04);
  b.box(base, 90, 420, 130, { x: -745, y: -610, z: 1435 }, stone); b.box(base, 90, 420, 130, { x: -375, y: -610, z: 1435 }, stone); b.box(base, 460, 120, 130, { x: -560, y: -400, z: 1435 }, stone); b.box(base, 540, 34, 170, { x: -560, y: -325, z: 1420 }, wood); b.box(base, 280, 330, 6, { x: -560, y: -655, z: 1490 }, dark);
  for (let i = 0; i < 7; i++) b.cone(glow, 26 + r() * 22, 120 + r() * 130, 7, { x: -650 + i * 30, y: -760 + r() * 20 + 60, z: 1440 }, new THREE.Color(1, 0.34 + r() * 0.16, 0.07).multiplyScalar(2.6)); b.box(glow, 240, 26, 50, { x: -560, y: -800, z: 1430 }, new THREE.Color(1, 0.28, 0.05).multiplyScalar(2.2));
  // торшер
  b.add(glow, new THREE.CylinderGeometry(70, 118, 150, 24, 1, true), { x: 640, y: 330, z: 1180 }, (x, y) => new THREE.Color(1, 0.52, 0.20).multiplyScalar(0.9 + 1.7 * Math.exp(-(((y - 310) / 60) ** 2)))); b.cyl(base, 6, 6, 1050, 8, { x: 640, y: -270, z: 1180 }, wood);
  // кресло, стеллаж с книгами, рамы на стене
  b.box(base, 330, 130, 300, { x: 420, y: -640, z: 1010, ry: 0.5 }, lit(0.085, 0.024, 0.022)); b.box(base, 330, 400, 90, { x: 480, y: -520, z: 1150, ry: 0.5 }, lit(0.085, 0.024, 0.022)); for (const s of [-1, 1]) b.box(base, 70, 210, 290, { x: 420 + s * 175 * Math.cos(0.5), y: -590, z: 1010 - s * 175 * Math.sin(0.5), ry: 0.5 }, lit(0.075, 0.022, 0.02));
  b.box(base, 520, 1100, 110, { x: 250, y: -230, z: 1480 }, wood); for (let s = 0; s < 5; s++) { let x = 10; while (x < 480) { const w = 16 + r() * 24, h = 110 + r() * 55; b.box(base, w - 2, h, 60, { x: x + w / 2, y: -700 + s * 205 + h / 2, z: 1408 }, lit(0.05 + r() * 0.08, 0.035 + r() * 0.05, 0.03 + r() * 0.04)); x += w; } }
  for (const [x, y, w, h] of [[-560, 60, 260, 190], [-820, 120, 130, 170], [-300, 110, 130, 170]]) { b.box(base, w, h, 14, { x, y, z: 1488 }, lit(0.45, 0.28, 0.10)); b.box(base, w - 34, h - 34, 6, { x, y, z: 1478 }, lit(0.20, 0.18, 0.15)); }
  // ёлка в углу с огоньками, гирлянда по полке и карнизу
  for (let i = 0; i < 5; i++) b.cone(base, 250 - i * 42, 300, 14, { x: -860, y: -560 + i * 165, z: 1260 }, lit(0.035, 0.11, 0.05)); const bulbs = []; for (let i = 0; i < Math.round(74 * Math.max(0.7, quality.detail)); i++) { const t = r(), a = r() * 6.28, R = 240 * (1 - t) + 12; bulbs.push([-860 + Math.cos(a) * R, -640 + t * 900, 1260 + Math.sin(a) * R, 8, [[1, 0.55, 0.2], [1, 0.62, 0.3], [1, 0.25, 0.1], [0.4, 0.75, 1]][i % 7 > 3 ? 0 : i % 4]]); }
  for (let i = 0; i <= 24; i++) { const t = i / 24; bulbs.push([-830 + t * 540, -300 - 46 * Math.abs(Math.sin(t * 9.42)), 1330, 7, [1, 0.62, 0.28]]); } for (let i = 0; i <= 46; i++) { const t = i / 46; bulbs.push([-1050 + t * 2100, 640 - 90 * Math.abs(Math.sin(t * 15.7)), 1470, 9, [1, 0.6, 0.27]]); }
  for (const [x, y, z, s, k] of bulbs) b.sphere(glow, s, { x, y, z }, new THREE.Color(...k).multiplyScalar(2.6), 6, 4);
  b.build(group, { cast: false, receive: false }); return { group };
}
