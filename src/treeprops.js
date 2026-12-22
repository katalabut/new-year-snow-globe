// Маленькие вещи для ёлки и ярмарки и общий для них «универсальный» материал: шероховатость, металл, доля света фонарей и снег
// лежат в атрибуте вершины aM, поэтому сотни разных предметов рисуются одним вызовом.
import * as THREE from 'three';

// виды поверхностей: r — шероховатость, m — металл, l — множитель тёплого света, s — снег (0..1 шапка, 2 — сам снег, 3 — светится, 4 — светится после волны), two — двусторонний
export const K = {
  wood: { r: 0.82, m: 0, l: 1.2, s: 0 }, rough: { r: 0.85, m: 0, l: 1, s: 0.95 }, goods: { r: 0.5, m: 0, l: 1.55, s: 0 }, metal: { r: 0.3, m: 0.85, l: 0.55, s: 0 }, cloth: { r: 0.9, m: 0, l: 1.15, s: 0.12, two: true },
  toy: { r: 0.62, m: 0, l: 1, s: 0 }, toySnow: { r: 0.8, m: 0, l: 1, s: 0.85 }, satin: { r: 0.48, m: 0.12, l: 1, s: 0, two: true }, bark: { r: 0.95, m: 0, l: 1, s: 0.3 },
  snow: { r: 0.88, m: 0, l: 1, s: 2 }, glow: { r: 1, m: 0, l: 0, s: 3 }, pane: { r: 1, m: 0, l: 0, s: 4 },
};
// копит примитивы и отдаёт один индексированный меш; API add — как у kit.Builder, цвет null = взять из геометрии
export class Uber {
  constructor() { this.P = []; this.N = []; this.C = []; this.M = []; this.I = []; }
  add(k, geo, m, color = 0xffffff) {
    const mx = m ? (m.isMatrix4 ? m : mtx(m)) : new THREE.Matrix4(), nm = new THREE.Matrix3().getNormalMatrix(mx), g = geo; if (!g.attributes.normal) g.computeVertexNormals();
    const p = g.attributes.position, n = g.attributes.normal, gc = color === null ? g.attributes.color : null, c = new THREE.Color(color ?? 0xffffff), v = new THREE.Vector3(), ix = g.index ? g.index.array : null, ni = ix ? ix.length : p.count, flip = mx.determinant() < 0;
    for (const side of k.two ? [1, -1] : [1]) {
      const b = this.P.length / 3; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(mx); this.P.push(v.x, v.y, v.z); v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize().multiplyScalar(side); this.N.push(v.x, v.y, v.z); if (gc) this.C.push(gc.getX(i), gc.getY(i), gc.getZ(i)); else this.C.push(c.r, c.g, c.b); this.M.push(k.r, k.m, k.l, k.s); }
      for (let i = 0; i < ni; i += 3) { const a = b + (ix ? ix[i] : i), d = b + (ix ? ix[i + 1] : i + 1), e = b + (ix ? ix[i + 2] : i + 2); if ((side < 0) !== flip) this.I.push(a, e, d); else this.I.push(a, d, e); }
    }
    return this;
  }
  geometry() { const g = new THREE.BufferGeometry(), F = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n); g.setAttribute('position', F(this.P, 3)); g.setAttribute('normal', F(this.N, 3)); g.setAttribute('color', F(this.C, 3)); g.setAttribute('aM', F(this.M, 4)); g.setIndex(this.I); this.P = this.N = this.C = this.M = this.I = []; return g; }
  build(parent, mat) { const m = new THREE.Mesh(this.geometry(), mat); m.receiveShadow = true; parent.add(m); return m; }
}
// GLSL — функции treeGlow/tOn из tree.js, U — их униформы
export function uberMaterial(kit, U, GLSL, y0, y1) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aM; varying vec4 vM;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvM = aM;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vM; ${GLSL}`).replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nroughnessFactor = vM.x; metalnessFactor = vM.y;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\nif (vM.w > 2.5) { totalEmissiveRadiance += vColor.rgb * 2.2 * (vM.w > 3.5 ? 0.03 + min(tOn(clamp((vWPos.y - ${y0.toFixed(2)}) / ${(y1 - y0).toFixed(2)}, 0., 1.)), 1.3) : 1.0); diffuseColor.rgb *= 0.15; }`)
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\nradiance *= 1.0 + 3.4 * metalnessFactor;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\nreflectedLight.indirectDiffuse += treeGlow(vWPos) * mix(0.9, 0.48, kSnowAmt) * diffuseColor.rgb * (1.0 - metalnessFactor * 0.5);
        if (vM.y > 0.5) { vec3 Rm = inverseTransformDirection(reflect(-geometryViewDir, normal), viewMatrix); vec3 lm = texture2D(uLampMap, vWPos.xz / 144.0 + 0.5).rgb * exp(-max(vWPos.y - 4.0, 0.0) / 6.5) + treeGlow(vWPos) * 0.5; // блик от прилавков и огоньков на металле
          float bn = smoothstep(0.35, 0.95, 0.5 + 0.5 * sin(Rm.x * 5.0 + Rm.z * 4.0 + 1.0)) * smoothstep(-0.5, 0.1, Rm.y) * smoothstep(0.95, 0.3, Rm.y); reflectedLight.indirectSpecular += diffuseColor.rgb * lm * (bn * 1.9 + 0.12); }`);
  };
  kit.patch(m, { snow: 0.95, grain: 0.17 }); const patched = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => { patched.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('kSnowAmt = 0.950 *', 'kSnowAmt = vM.w > 2.5 ? 0.0 : vM.w > 1.5 ? 1.0 : vM.w *').replace('uLampGain * 1.000', 'uLampGain * vM.z').replace('diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.84,0.89,0.97), kSnowAmt)', 'diffuseColor.rgb = mix(diffuseColor.rgb, vM.w > 1.5 ? vColor.rgb * vec3(0.87,0.92,0.99) : vec3(0.84,0.89,0.97), kSnowAmt)'); };
  m.customProgramCacheKey = () => 'tree:uber'; return m;
}

const V = (x, y, z) => new THREE.Vector3(x, y, z);
// матрица из {x,y,z,rx,ry,rz,s,sx,sy,sz}; mul — вложение в родительскую
export function mtx({ x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1, sx = s, sy = s, sz = s } = {}) { return new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), V(sx, sy, sz)); }
// обёртка над Builder: все примитивы — в локальных координатах предмета
export function local(B, parent) { const P = parent.isMatrix4 ? parent : mtx(parent); return { add: (mt, g, m, c) => B.add(mt, g, P.clone().multiply(m?.isMatrix4 ? m : mtx(m)), c), at: (m) => local(B, P.clone().multiply(mtx(m))), P }; }

const cache = new Map(); const memo = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
const cyl = (a, b, h, n, open = false) => memo(`c${a},${b},${h},${n},${open}`, () => new THREE.CylinderGeometry(a, b, h, n, 1, open));
const ball = (r, a = 9, b = 6) => memo(`s${r},${a},${b}`, () => new THREE.SphereGeometry(r, a, b));
const box = (w, h, d) => memo(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));

// коробка со скруглёнными рёбрами (108 треугольников)
export function rbox(w, h, d, r = 0.06) {
  const g = new THREE.BoxGeometry(1, 1, 1, 3, 3, 3), p = g.attributes.position, n = g.attributes.normal, H = [w / 2, h / 2, d / 2], a = V(0, 0, 0), i0 = V(0, 0, 0);
  for (let i = 0; i < p.count; i++) { const q = [p.getX(i), p.getY(i), p.getZ(i)].map((v, k) => Math.sign(v) * (Math.abs(v) > 0.4 ? H[k] : H[k] - r)); a.set(...q); i0.set(...q.map((v, k) => Math.max(-H[k] + r, Math.min(H[k] - r, v)))); const e = a.clone().sub(i0); if (e.lengthSq() > 1e-9) { e.normalize(); a.copy(i0).addScaledVector(e, r); n.setXYZ(i, e.x, e.y, e.z); } p.setXYZ(i, a.x, a.y, a.z); }
  return g;
}
// двускатная призма: конёк вдоль Z
export function gable(w, h, d) { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }); g.translate(0, 0, -d / 2); return g; }
// снежная перина на двух скатах: толщина плавно сходит к краям и переваливается через них; конёк вдоль Z
export function snowRoof(w, h, d, t, seed = 1, nz = 8) {
  const nx = 12, P = [], I = [], C = [], ease = (k) => Math.sign(k) * (1 - Math.pow(1 - Math.abs(k), 1.7)); // сгущение к краям
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const a = ease(i / nx * 2 - 1), b = ease(j / nz * 2 - 1), A = Math.abs(a), rim = Math.sqrt(Math.max(0, 1 - Math.pow(A, 7))) * Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(b), 9)));
    const n = Math.sin(a * 2.7 + seed) * Math.sin(b * 2.3 + seed * 2) * 0.3 + Math.sin(b * 5.1 + a * 3.1 + seed) * 0.12, roof = h * (1 - Math.sqrt(A * A + 0.012)), sagg = A > 0.8 ? (A - 0.8) * 0.22 * (1 + n) : 0;
    P.push(a * (w / 2 + 0.07 + 0.05 * n), roof + t * rim * (1 + n) - sagg - (rim < 0.02 ? 0.05 : 0), b * (d / 2 + 0.05)); const q = 0.62 + 0.38 * Math.min(1, rim * 1.15) * (1 + n * 0.35), e = Math.min(1, q); C.push(e * e, e * (0.35 + 0.65 * e), 0.25 + 0.75 * e);
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, e = c + 1; I.push(a, c, b, b, c, e); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
const heartShape = (s = 1) => { const h = new THREE.Shape(); h.moveTo(0, -0.5 * s); h.bezierCurveTo(-0.62 * s, -0.08 * s, -0.55 * s, 0.5 * s, -0.24 * s, 0.46 * s); h.bezierCurveTo(-0.08 * s, 0.44 * s, 0, 0.32 * s, 0, 0.24 * s); h.bezierCurveTo(0, 0.32 * s, 0.08 * s, 0.44 * s, 0.24 * s, 0.46 * s); h.bezierCurveTo(0.55 * s, 0.5 * s, 0.62 * s, -0.08 * s, 0, -0.5 * s); return h; };
const starShape = (n, a, b) => { const h = new THREE.Shape(); for (let i = 0; i <= n * 2; i++) { const t = i / (n * 2) * Math.PI * 2, r = i % 2 ? b : a; i ? h.lineTo(Math.sin(t) * r, Math.cos(t) * r) : h.moveTo(Math.sin(t) * r, Math.cos(t) * r); } return h; };
const extr = (sh, d, bev, seg = 5) => { const g = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 1, curveSegments: seg }); g.translate(0, 0, -d / 2); return g; };
// глазурь — тонкая трубка по контуру
const icing = (sh, k, r = 0.026, n = 22) => { const pts = sh.getSpacedPoints(n).slice(0, -1).map((p) => V(p.x * k, p.y * k, 0)); return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), n, r, 3, true); };

const DOUGH = 0x8a5630, ICE = 0xf1e6d6;
export function cookieHeart(L, m, mat) { const l = L.at(m); l.add(mat, memo('ch', () => extr(heartShape(), 0.07, 0.035)), {}, DOUGH); l.add(mat, memo('chi', () => icing(heartShape(), 0.86, 0.03, 18)), { z: 0.07 }, ICE); l.add(mat, ball(0.07, 6, 4), { z: 0.06, y: 0.06 }, 0xa8242a); }
export function cookieStar(L, m, mat, n = 5) { const l = L.at(m); l.add(mat, memo('cs' + n, () => extr(starShape(n, 0.5, n > 5 ? 0.34 : 0.25), 0.07, 0.035)), {}, 0xa8652f); l.add(mat, memo('csi' + n, () => icing(starShape(n, 0.5, n > 5 ? 0.34 : 0.25), 0.8, 0.026, n * 2)), { z: 0.07 }, ICE); }
export function gingerMan(L, m, mat, scarf = 0xa8242a) { // рост ≈1
  const l = L.at(m), b = ball(1, 8, 4), d = 0.085; l.add(mat, b, { y: 0.33, sx: 0.2, sy: 0.2, sz: d }, DOUGH); l.add(mat, b, { y: -0.02, sx: 0.2, sy: 0.27, sz: d }, DOUGH);
  for (const s of [-1, 1]) { l.add(mat, b, { x: s * 0.24, y: 0.08, rz: s * 1.15, sx: 0.085, sy: 0.2, sz: d }, DOUGH); l.add(mat, b, { x: s * 0.13, y: -0.32, rz: s * 0.28, sx: 0.1, sy: 0.23, sz: d }, DOUGH); l.add(mat, ball(0.024, 4, 3), { x: s * 0.07, y: 0.37, z: d }, ICE); l.add(mat, box(0.13, 0.022, 0.02), { x: s * 0.33, y: 0.045, z: d * 0.8, rz: s * -0.45 }, ICE); l.add(mat, box(0.14, 0.022, 0.02), { x: s * 0.165, y: -0.46, z: d * 0.7, rz: s * 0.28 }, ICE); }
  l.add(mat, memo('smile', () => new THREE.TorusGeometry(0.075, 0.014, 3, 5, 2)), { y: 0.31, z: d, rz: Math.PI + 0.57 }, ICE); for (const y of [0.07, -0.05]) l.add(mat, ball(0.028, 4, 3), { y, z: d }, ICE); l.add(mat, memo('scarf', () => new THREE.TorusGeometry(0.13, 0.035, 4, 8)), { y: 0.17, rx: Math.PI / 2, sz: 1 }, scarf);
}
export function candyCane(L, m, mat, c = 0xa8242a) { const l = L.at(m), N = 11; const at = (i) => { const t = i / N; return t < 0.62 ? V(0, -0.5 + t / 0.62 * 0.72, 0) : V(0.17 - Math.cos((t - 0.62) / 0.38 * 3.5) * 0.17, 0.22 + Math.sin((t - 0.62) / 0.38 * 3.5) * 0.17, 0); }; for (let i = 0; i < N; i++) { const a = at(i), b = at(i + 1), d = b.clone().sub(a); l.add(mat, cyl(0.048, 0.048, 1, 5, i > 0 && i < N - 1), { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, rz: Math.atan2(-d.x, d.y), sy: d.length() * 1.12, sx: 1, sz: 1 }, i % 2 ? c : 0xf2ebe2); } }
// бант из атласной ленты: две петли, два хвоста, узел (материал — двусторонний)
const strip = (pts, w) => { const P = [], I = [], n = pts.length; pts.forEach((p, i) => { const k = w * (p[3] ?? 1); P.push(p[0], p[1], p[2] - k / 2, p[0], p[1], p[2] + k / 2); if (i < n - 1) { const a = i * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g; };
const loop = () => memo('loop', () => strip(Array.from({ length: 11 }, (_, i) => { const t = i / 10 * Math.PI * 2; return [0.92 * (1 - Math.cos(t)) / 2 * 1.05, 0.40 * Math.sin(t) * (0.45 + 0.55 * (1 - Math.cos(t)) / 2) + 0.24 * (1 - Math.cos(t)) / 2, 0.05 * Math.sin(t * 2), 0.6 + 0.4 * (1 - Math.cos(t)) / 2]; }), 0.42));
const tail = () => memo('tail', () => strip([[0, 0, 0, 0.6], [0.14, -0.28, 0.06], [0.2, -0.55, -0.02], [0.36, -0.85, 0.08, 1.1]], 0.3));
export function bow(L, m, mat, c) { const l = L.at(m), d = new THREE.Color(c).multiplyScalar(0.8); for (const s of [-1, 1]) { l.add(mat, loop(), { ry: s > 0 ? 0.15 : Math.PI - 0.15, x: s * 0.04 }, c); l.add(mat, tail(), { ry: s > 0 ? 0.5 : Math.PI - 0.5, z: 0.05 }, d); } l.add(mat, ball(0.13, 7, 5), { y: 0.02, sz: 1.3 }, c); }
export function gift(L, m, mat, metal, w, h, d, c, rc) { const l = L.at(m), y = h / 2; l.add(mat, rbox(w, h, d, Math.min(w, h) * 0.07), { y }, c); const t = Math.min(w, d) * 0.15, e = 0.02; l.add(metal, box(1, 1, 1), { y, sx: t, sy: h + e * 2, sz: d + e * 2 }, rc); l.add(metal, box(1, 1, 1), { y, sx: w + e * 2, sy: h + e * 2, sz: t }, rc); bow(l, { y: h + 0.05, s: Math.min(w, d) * 0.42, rx: -1.15, ry: 0.5 }, metal, rc); }
// светящийся домик-игрушка (высота ≈1.2)
export function toyHouse(L, m, mat, snow, glow, wall, roof) {
  const l = L.at(m); l.add(mat, box(0.72, 0.6, 0.6), { y: 0.3 }, wall); l.add(mat, memo('tg', () => gable(0.72, 0.42, 0.6)), { y: 0.6 }, wall); for (const s of [-1, 1]) l.add(mat, box(0.62, 0.05, 0.78), { x: s * 0.24, y: 0.8, rz: -s * 0.86 }, roof);
  l.add(snow, memo('ts', () => snowRoof(0.9, 0.52, 0.76, 0.1, 2, 3)), { y: 0.58 }, null); l.add(mat, box(0.12, 0.3, 0.12), { x: 0.2, y: 1.0, z: -0.1 }, 0x7a3a28); l.add(snow, ball(0.09, 6, 4), { x: 0.2, y: 1.16, z: -0.1, sy: 0.6 });
  const w = 0xffb050; for (const z of [0.305, -0.305]) { for (const x of [-0.2, 0.2]) l.add(glow, box(0.15, 0.2, 0.012), { x, y: 0.34, z }, w); l.add(glow, box(0.14, 0.14, 0.012), { y: 0.73, z }, w); l.add(mat, box(0.72, 0.035, 0.03), { y: 0.6, z }, ICE); } for (const x of [0.365, -0.365]) for (const z of [-0.14, 0.14]) l.add(glow, box(0.012, 0.2, 0.14), { x, y: 0.34, z }, w);
}
export function nutcracker(L, m, mat, metal, coat = 0x8a1e22) { // рост ≈2.2
  const l = L.at(m), K = 0x17161a, W = 0xe9e0d2, F = 0xd9a07c; l.add(mat, cyl(0.42, 0.46, 0.16, 12), { y: 0.08 }, 0x5a2f1a);
  for (const s of [-1, 1]) { l.add(mat, cyl(0.12, 0.14, 0.36, 8), { x: s * 0.16, y: 0.33 }, K); l.add(mat, cyl(0.11, 0.11, 0.34, 8), { x: s * 0.16, y: 0.66 }, W); l.add(mat, cyl(0.085, 0.08, 0.62, 7), { x: s * 0.38, y: 1.12, rz: s * 0.1 }, coat); l.add(mat, ball(0.09, 7, 5), { x: s * 0.42, y: 0.78 }, F); l.add(metal, ball(0.13, 8, 4), { x: s * 0.33, y: 1.42, sy: 0.5 }, 0xd8a040); }
  l.add(mat, cyl(0.3, 0.25, 0.62, 12), { y: 1.13 }, coat); l.add(mat, cyl(0.275, 0.275, 0.1, 12), { y: 0.86 }, K); l.add(metal, box(0.13, 0.11, 0.04), { y: 0.86, z: 0.27 }, 0xd8a040); for (const y of [1.02, 1.17, 1.32]) for (const s of [-1, 1]) l.add(metal, ball(0.032, 5, 4), { x: s * 0.1, y, z: 0.28 }, 0xd8a040); l.add(mat, box(0.07, 0.6, 0.03), { y: 1.15, z: 0.27 }, W);
  l.add(mat, cyl(0.2, 0.2, 0.34, 11), { y: 1.62 }, F); l.add(mat, ball(0.17, 8, 5), { y: 1.5, z: 0.09, sy: 0.9 }, W); l.add(mat, box(0.2, 0.05, 0.05), { y: 1.62, z: 0.2 }, W); l.add(mat, ball(0.045, 6, 4), { y: 1.67, z: 0.21 }, 0xb8684c); for (const s of [-1, 1]) l.add(mat, ball(0.026, 5, 4), { x: s * 0.075, y: 1.73, z: 0.185 }, K);
  l.add(mat, cyl(0.27, 0.215, 0.44, 12), { y: 2.0 }, K); l.add(metal, cyl(0.225, 0.225, 0.06, 12), { y: 1.81 }, 0xd8a040); l.add(metal, ball(0.07, 7, 5), { y: 2.0, z: 0.24 }, 0xd8a040); l.add(mat, ball(0.09, 7, 5), { y: 2.3, sy: 1.6 }, W);
}
export function teddy(L, m, mat, c = 0x8a5a34, sc = 0x8a1e22) { const l = L.at(m), b = ball(1, 8, 6); l.add(mat, b, { y: 0.36, sx: 0.32, sy: 0.36, sz: 0.28 }, c); l.add(mat, b, { y: 0.86, s: 0.26 }, c); l.add(mat, b, { y: 0.8, z: 0.22, sx: 0.12, sy: 0.1, sz: 0.1 }, 0xc9a274); l.add(mat, b, { y: 0.83, z: 0.31, s: 0.035 }, 0x1c1412); for (const s of [-1, 1]) { l.add(mat, b, { x: s * 0.19, y: 1.06, s: 0.09 }, c); l.add(mat, b, { x: s * 0.1, y: 0.92, z: 0.22, s: 0.03 }, 0x1c1412); l.add(mat, b, { x: s * 0.32, y: 0.5, z: 0.1, sx: 0.1, sy: 0.22, sz: 0.1, rz: s * 0.7 }, c); l.add(mat, b, { x: s * 0.2, y: 0.12, z: 0.26, sx: 0.12, sy: 0.12, sz: 0.22 }, c); } l.add(mat, memo('tsc', () => new THREE.TorusGeometry(0.2, 0.06, 5, 12)), { y: 0.65, rx: Math.PI / 2 }, sc); }
export function mug(L, m, mat, c, wine = 0x4a0d12) { const l = L.at(m); l.add(mat, cyl(0.1, 0.085, 0.2, 9), { y: 0.1 }, c); l.add(mat, cyl(0.082, 0.082, 0.012, 9), { y: 0.2 }, wine); l.add(mat, memo('mh', () => new THREE.TorusGeometry(0.055, 0.016, 4, 8)), { x: 0.11, y: 0.1 }, c); }
export { cyl, ball, box, V };
