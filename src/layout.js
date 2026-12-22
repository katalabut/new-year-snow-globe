// Единая система координат: 1 юнит = 1 метр игрушечного города = 1 мм комнаты.
// Начало координат — центр заснеженного диска города внутри шара. +Y вверх, +Z к зрителю (в комнату), -Z к окну.
import * as THREE from 'three';

const V2 = (x, z) => new THREE.Vector2(x, z);
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

export const GLOBE = { cx: 0, cy: 24, cz: 0, ro: 75, ri: 70 };
export const GROUND_R = 65.4; // радиус диска города на уровне y=0
export const COLLAR_Y = -5; // верх деревянного основания (ниже — стекло спрятано в дереве)
export const SILL_Y = -62; // верхняя плоскость подоконника
export const SILL = { x0: -420, x1: 420, zBack: -178, zFront: 175 };
export const WINDOW_Z = -190;

// ---------- вспомогательные ----------
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;
export function hash(n) { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123; return s - Math.floor(s); }
export function rng(seed = 1) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const h = (a, b) => hash(a * 1.37 + b * 57.13);
  return lerp(lerp(h(xi, zi), h(xi + 1, zi), u), lerp(h(xi, zi + 1), h(xi + 1, zi + 1), u), v);
}

// ---------- железная дорога: замкнутая кривая ----------
// Поезд едет по возрастанию u; на мосту он движется в сторону +Z (к входящей камере, фарой вперёд).
export const TRACK = new THREE.CatmullRomCurve3([
  V3(-47.5, 1.4, -8), V3(-45.5, 4.2, 6), V3(-44, 6.2, 17), V3(-42, 6.4, 29), V3(-36, 5.6, 41), V3(-24, 3.6, 50.5), V3(-7, 1.8, 54.5),
  V3(12, 1.2, 54), V3(30, 1.1, 46.5), V3(44, 1.1, 33.5), V3(52.5, 1.1, 16), V3(54.5, 1.1, -3), V3(49.5, 1.1, -22), V3(38, 1.1, -38),
  V3(21, 1.1, -49), V3(2, 1.1, -53.5), V3(-17, 1.1, -51), V3(-34, 1.1, -40.5), V3(-44.5, 1.1, -25),
], true, 'centripetal');
TRACK.arcLengthDivisions = 1200;
export const TRACK_LEN = TRACK.getLength();
const TRACK_PTS = Array.from({ length: 480 }, (_, i) => TRACK.getPointAt(i / 480));
export function nearestTrack(x, z) { // {d — расстояние в плане, y — высота головки рельса, u}
  let bd = 1e9, bi = 0;
  for (let i = 0; i < 480; i++) { const p = TRACK_PTS[i]; const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; bi = i; } }
  return { d: Math.sqrt(bd), y: TRACK_PTS[bi].y, u: bi / 480 };
}
export const BRIDGE = { z0: 11, z1: 35, cx: -43, cz: 23 }; // участок пути над оврагом (z0..z1), настил на y≈6
export const TUNNEL = { cx: -34, cz: -38, rx: 19, rz: 17, h: 27, u0z: -22 }; // гора над путём в дальнем левом углу

// ---------- вода ----------
export const POND = { x: -18, z: 14.5, rx: 13, rz: 10, y: -0.5 }; // лёд
export const RIVER = [V2(-28, 17.5), V2(-35, 21), V2(-43, 23), V2(-52, 27), V2(-66, 33)];
function segD(x, z, a, b) { const dx = b.x - a.x, dz = b.y - a.y; const t = clamp(((x - a.x) * dx + (z - a.y) * dz) / (dx * dx + dz * dz)); return Math.hypot(x - a.x - dx * t, z - a.y - dz * t); }
export function riverDist(x, z) { let d = 1e9; for (let i = 0; i < RIVER.length - 1; i++) d = Math.min(d, segD(x, z, RIVER[i], RIVER[i + 1])); return d; }
export function pondDist(x, z) { return Math.hypot((x - POND.x) / POND.rx, (z - POND.z) / POND.rz); } // <1 — внутри пруда

// ---------- площадь, ёлка, башня ----------
export const TREE = { x: 3, z: -3, h: 24, r: 7.2 }; // h — без звезды; звезда до y≈27
export const SQUARE = { x: 3, z: -3, r: 14.5 }; // мощёная площадь без домов
export const TOWER = { x: 13, z: -38, w: 10, clockY: 30.5, top: 47, ry: Math.atan2(2 - 13, -17 + 38) }; // ry: лицевой циферблат смотрит на финальную точку пролёта

// ---------- рельеф ----------
export function groundHeight(x, z) {
  const r = Math.hypot(x, z);
  let h = (vnoise(x * 0.07 + 9, z * 0.07 + 3) - 0.5) * 1.5 + (vnoise(x * 0.23, z * 0.23 + 40) - 0.5) * 0.35;
  h *= smooth(13, 24, Math.hypot(x - SQUARE.x, z - SQUARE.z)); // площадь ровная
  h *= smooth(8, 14, Math.hypot(x - TOWER.x, z - TOWER.z));
  h += smooth(50, 65, r) * 1.2; // к стеклу лёгкие сугробы
  const t = nearestTrack(x, z);
  const inBridge = x < -30 ? smooth(BRIDGE.z0 - 3, BRIDGE.z0 + 1, z) * (1 - smooth(BRIDGE.z1 - 1, BRIDGE.z1 + 3, z)) : 0;
  h = lerp(h, t.y - 0.55, smooth(6.5, 2.4, t.d) * (1 - inBridge));
  const rd = riverDist(x, z);
  h -= smooth(9, 2.8, rd) * lerp(1.2, 5.4, smooth(-27, -40, x));
  const pd = pondDist(x, z);
  h = lerp(POND.y - 0.35, h, smooth(0.98, 1.22, pd));
  return h;
}

// ---------- дома ----------
// type: 'house' (фахверк/оштукатуренный), 'shop' (витрина на площадь), 'church', 'station', 'mill', 'cottage'
// [x, z, ширина, глубина, высота стен, поворот фасада (рад: 0 — фасад смотрит в +Z), тип]
export const LOTS = [
  // восточная сторона площади — видна за ёлкой
  [23, -9, 8, 7, 7.5, -Math.PI / 2, 'shop'], [24, 1.5, 8, 7.5, 9, -Math.PI / 2, 'shop'], [22.5, 12, 7.5, 7, 7, -2.0, 'shop'],
  [28, -21, 8, 7, 8, -1.1, 'house'],
  // север, у башни
  [-1.5, -33, 7.5, 7, 7.5, 0.1, 'shop'], [-11.5, -34, 8, 7, 8.5, 0.3, 'house'], [25.5, -33, 7, 7, 8, -0.6, 'house'],
  [-22, -29, 7.5, 7, 7, 0.75, 'house'], [4, -44.5, 7, 6, 7, 0, 'cottage'], [-9, -44.5, 6.5, 6, 5.5, 0.2, 'cottage'],
  // запад
  [-34, -9.5, 7.5, 7, 7.5, 1.35, 'house'], [-31.5, -19, 7, 6.5, 6.5, 1.05, 'cottage'],
  // восток, второй ряд
  [35, -4, 7, 7, 7, -1.5, 'house'], [36.5, 7, 7, 7, 6.5, -1.6, 'cottage'], [38.5, -14.5, 6.5, 6.5, 6.5, -1.3, 'cottage'],
  [34, 18, 9, 8, 9, -2.3, 'church'],
  // юг: низкие, ближе к входящей камере
  [22, 24, 7, 6.5, 6, -2.5, 'cottage'], [10, 24, 7, 6.5, 6.5, 2.95, 'house'], [30, 32, 7, 6.5, 6, -2.4, 'cottage'],
  [19, 37.5, 9, 6, 5.5, 3.0, 'station'], [6, 36, 6, 6, 5, 2.9, 'cottage'], [44, 2, 5.5, 5.5, 5, -1.55, 'cottage'],
].map(([x, z, w, d, h, ry, type], i) => ({ x, z, w, d, h, ry, type, i }));

// ---------- фонари (светят в lampMap; геометрию столбов строит town.js) ----------
export const LAMPS = [
  // кольцо площади
  ...[0.35, 1.15, 1.95, 2.75, 3.55, 4.45, 5.3].map((a) => [SQUARE.x + Math.cos(a) * 14.3, SQUARE.z + Math.sin(a) * 14.3]),
  // вокруг пруда
  [-31.5, 9], [-27, 25.5], [-15, 26.8], [-4, 21], [-6.5, 7.5],
  // улицы
  [-24, -4], [-24, -17], [-15, -26], [5.5, -30], [20, -28], [30, -14], [30, 8], [27, 18], [15, 30], [2, 29], [25, 38], [13, 41], [40, -6], [-37, 3],
].map(([x, z]) => ({ x, z, h: 5.2 }));

// ---------- места для семейных фото ----------
// pos — центр баннера; n — куда смотрит (в плане); maxW/maxH — предел размера, баннер подстраивается под пропорции снимка
// t0..t1 — когда баннер в кадре; unfurl — момент, когда полотно разворачивается
const N = (x, z) => new THREE.Vector3(x, 0, z).normalize();
export const PHOTO_SLOTS = [
  { id: 'frame', kind: 'frame', pos: V3(172, SILL_Y, -38), n: N(-0.36, 0.93), maxW: 96, maxH: 82, t0: 0, t1: 3 }, // рамка на подоконнике (комната!)
  { id: 'bridge', kind: 'gate', pos: V3(-46, 19, 23), n: N(0.95, 0.33), maxW: 17, maxH: 11.5, t0: 4.8, t1: 6.2, unfurl: 4.4 },
  { id: 'pond', kind: 'posts', pos: V3(-28.5, 8.9, -3.2), n: N(0.42, 0.9), maxW: 10, maxH: 9, t0: 5.7, t1: 7.2, unfurl: 5.15 },
  { id: 'squareL', kind: 'mast', pos: V3(14.6, 9.6, 9.5), n: N(-0.93, -0.12), maxW: 9.5, maxH: 11, t0: 7, t1: 8.6, unfurl: 6.7 },
  { id: 'squareR', kind: 'mast', pos: V3(17, 9.6, -17), n: N(-0.95, 0.3), maxW: 9.5, maxH: 11, t0: 7.4, t1: 9, unfurl: 7.2 },
  { id: 'tower', kind: 'tower', pos: V3(TOWER.x + Math.sin(TOWER.ry) * 5.6, 17, TOWER.z + Math.cos(TOWER.ry) * 5.6), n: N(Math.sin(TOWER.ry), Math.cos(TOWER.ry)), maxW: 8.6, maxH: 13, t0: 8.4, t1: 10.6, unfurl: 8.0 },
  { id: 'sky', kind: 'balloons', pos: V3(-17, 41, -20), n: N(0.12, 1), maxW: 25, maxH: 17, t0: 10.8, t1: 13, unfurl: 10.6 }, // большой семейный портрет между двумя воздушными шарами
];

// ---------- предметы комнаты ----------
export const CANDLE = { x: -142, z: 42, r: 17, topY: 18, flameY: 27 }; // восковой столбик на блюдце; flameY — низ пламени
export const FLAME = V3(CANDLE.x, CANDLE.flameY + 9, CANDLE.z); // центр пламени
export const TANGERINES = [[112, 92, 24], [160, 74, 22]]; // x, z, радиус
export const TWIG = { x: 205, z: 60 }; // еловая веточка, ложится за мандаринами вправо/вглубь
export const PLATE = { y: -36, w: 88, h: 22 }; // латунная табличка на передней (+Z) стороне основания
export const BASE = { rTop: 74, rBottom: 87 }; // верхнее кольцо обхватывает стекло на y=COLLAR_Y (там радиус шара ≈69)
