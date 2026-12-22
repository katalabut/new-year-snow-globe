// Железная дорога: путь и насыпь, каменный виадук, гора с тоннелем, полустанок и паровоз с вагонами.
// Местные оси любой детали у пути: x — вперёд по ходу, y — вверх от головки рельса, z — вправо (наружу кольца).
// Поезд — один скелет: каждое колесо, тележка и тяга — отдельная «кость», матрицы которых — чистая функция времени.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const { PI, sin, cos, abs, min, max, floor, hypot, sqrt, exp, round } = Math;
const TAU = PI * 2;
const SPEED = 13, T_MID = 5.5, S_MID = 30.6; // в t=5.5 паровоз на середине моста (z≈22)
const BR = { s: 32, pitch: 5.6, n: 5, a: 2.15, w: 2.75, spring: -3.7, half: 15.3 }; // виадук: пять арок
const TUN = { s0: 285, s1: 320, a: 2.95, spring: 3.3 }; // порталы тоннеля
const TILE = 8; // метров камня в одном тайле текстуры
const STEEL = { r: 0.92, crank: 0.32, rod: 1.75, xF: -0.15, xR: -2.35 }; // ведущие колёса, кривошип, шатун
const TS = 1.15; // масштаб поезда относительно чертежа ниже
const CARS = [ // dx — центр относительно паровоза, a/b — опоры (тележки)
  { dx: 0, a: 3.0, b: -1.25 }, { dx: -7.3, a: 1.35, b: -1.35 }, { dx: -14.5, a: 2.75, b: -2.75 }, { dx: -23.7, a: 2.75, b: -2.75 }, { dx: -32.9, a: 2.75, b: -2.75 }];
const WR = 0.44; // радиус колёс тендера и вагонов
const SEM = { s: 50.5, v: 3.7, h: 7.4 };

// ---------- числовой шум для форм (не зависит от версии sin) ----------
const ih = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1440662683); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function n3(x, y, z) {
  const i = floor(x), j = floor(y), k = floor(z); let a = x - i, b = y - j, c = z - k; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); c = c * c * (3 - 2 * c);
  const l = (p, q, t) => p + (q - p) * t, e = (J, K) => l(ih(i, J, K), ih(i + 1, J, K), a);
  return l(l(e(j, k), e(j + 1, k), b), l(e(j, k + 1), e(j + 1, k + 1), b), c);
}
const fbm = (x, y, z) => n3(x, y, z) * 0.55 + n3(x * 2.1 + 5, y * 2.1, z * 2.1 + 9) * 0.29 + n3(x * 4.3, y * 4.3 + 3, z * 4.3) * 0.16;
const ridged = (x, y, z) => { const r = (v) => 1 - abs(v * 2 - 1); return r(n3(x, y, z)) * 0.6 + r(n3(x * 2.2 + 7, y * 2.2, z * 2.2)) * 0.28 + r(n3(x * 4.6, y * 4.6 + 2, z * 4.6)) * 0.12; };

// ---------- геометрия ----------
// Лист (nu+1)×(nv+1) точек. Нормаль = (по j) × (по i): профиль −z→верх→+z при росте x даёт нормаль наружу.
function sheet(nu, nv, fn, { flip = false, hard = false, keep = false } = {}) {
  const p = [], uv = [], idx = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const q = fn(i, j); p.push(q[0], q[1], q[2]); uv.push((q[3] ?? 0) / TILE, (q[4] ?? 0) / TILE); }
  const same = (a, b) => abs(p[a * 3] - p[b * 3]) + abs(p[a * 3 + 1] - p[b * 3 + 1]) + abs(p[a * 3 + 2] - p[b * 3 + 2]) < 1e-5, tri = (a, b, c) => { if (keep || !(same(a, b) || same(b, c) || same(a, c))) idx.push(a, b, c); };
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + 1, c = a + nv + 1, d = c + 1; if (flip) { tri(a, c, b); tri(b, c, d); } else { tri(a, b, c); tri(b, d, c); } }
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  if (hard) g = g.toNonIndexed(); g.computeVertexNormals(); return g;
}
// Протяжка профиля [[z,y],…] вдоль x
function loft(xs, prof, o = {}) {
  const P = xs.map((x, i) => prof(x, i)), acc = P[0].map(() => 0); for (let j = 1; j < acc.length; j++) acc[j] = acc[j - 1] + hypot(P[0][j][0] - P[0][j - 1][0], P[0][j][1] - P[0][j - 1][1]);
  return sheet(xs.length - 1, P[0].length - 1, (i, j) => [xs[i], P[i][j][1], P[i][j][0], xs[i], acc[j]], o);
}
const span = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
// Развёртка в метрах по нормали — кладка не тянется
function planarUV(g, ou = 0, ov = 0) {
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { const ax = abs(n.getX(i)), ay = abs(n.getY(i)), az = abs(n.getZ(i)); let u, v; if (ay > ax && ay > az) { u = p.getX(i); v = p.getZ(i); } else if (az > ax) { u = p.getX(i); v = p.getY(i); } else { u = p.getZ(i); v = p.getY(i); } uv[i * 2] = (u + ou) / TILE; uv[i * 2 + 1] = (v + ov) / TILE; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}
function ubox(w, h, d, { nx = 1, taper = 0, ou = 0, ov = 0 } = {}) { // taper — расширение книзу, м на сторону
  let g = new THREE.BoxGeometry(w, h, d, nx, 1, 1); if (taper) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) p.setXYZ(i, p.getX(i) * (1 + 2 * taper / w), p.getY(i), p.getZ(i) * (1 + 2 * taper / d)); g = g.toNonIndexed(); g.computeVertexNormals(); }
  return planarUV(g, ou, ov);
}
function wedge(r0, r1, a0, a1, z0, z1, cy = 0) { // клинчатый камень арки (угол от вертикали)
  const b = new THREE.BoxGeometry(1, 1, 1), p = b.attributes.position; for (let i = 0; i < p.count; i++) { const a = a0 + (a1 - a0) * (p.getX(i) + 0.5), r = r0 + (r1 - r0) * (p.getY(i) + 0.5); p.setXYZ(i, r * sin(a), cy + r * cos(a), z0 + (z1 - z0) * (p.getZ(i) + 0.5)); }
  const g = b.toNonIndexed(); g.computeVertexNormals(); return planarUV(g, r0 * a0 * 3.1, a1 * 5);
}
// Пухлая снежная «буханка»: длина w по x, высота h, ширина d
function loaf(w, h, d, seed = 1, nx = max(2, round(w / 0.7)), nz = 6) {
  return sheet(nx, nz, (i, j) => { const u = i / nx * 2 - 1, a = PI * j / nz, e = sqrt(max(0, 1 - abs(u) ** 6)), k = 0.8 + 0.45 * n3(i * 0.9 + seed * 7.3, j * 0.5, seed); const c = cos(a), s = sin(a); return [u * w / 2, h * k * s ** 0.7 * (0.25 + 0.75 * e) - (s < 0.01 ? h * 0.12 : 0), -Math.sign(c) * abs(c) ** 0.6 * d / 2 * (0.86 + 0.14 * e + 0.06 * (k - 1))]; });
}
const lathe = (pts, seg) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);

export function create(ctx) {
  const { kit, townScene, layout: L, quality, pipe } = ctx, D = quality.detail, low = D < 0.7;
  const LEN = L.TRACK_LEN, { clamp, smooth, lerp } = L, seg = (n) => max(5, round(n * (0.45 + 0.55 * D)));
  const mod = (s) => ((s % LEN) + LEN) % LEN;

  // ---------- таблица пути: точка и касательная по длине дуги ----------
  const M = 2688, TB = new Float64Array(M * 6);
  for (let i = 0; i < M; i++) { const p = L.TRACK.getPointAt(i / M), t = L.TRACK.getTangentAt(i / M), h = hypot(t.x, t.z); TB.set([p.x, p.y, p.z, t.x / h, t.y / h, t.z / h], i * 6); }
  function at(s, o = {}) {
    const k = mod(s) / LEN * M, i = floor(k) % M, f = k - floor(k), j = (i + 1) % M, q = (n) => TB[i * 6 + n] + (TB[j * 6 + n] - TB[i * 6 + n]) * f;
    o.x = q(0); o.y = q(1); o.z = q(2); const a = q(3), b = q(5), h = hypot(a, b); o.tx = a / h; o.ty = q(4); o.tz = b / h; return o;
  }
  const _a = {}, _b = {}, X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  // жёсткая постановка детали у пути: s — вдоль, v — вбок, y — от рельса; yaw — доворот
  function frame(s, v = 0, y = 0, yaw = 0, ground = false) {
    const o = at(s, _a), x = o.x - o.tz * v, z = o.z + o.tx * v; const m = new THREE.Matrix4().makeBasis(X.set(o.tx, 0, o.tz), UP, Z.set(-o.tz, 0, o.tx)).setPosition(x, ground ? L.groundHeight(x, z) + y : o.y + y, z);
    return yaw ? m.multiply(new THREE.Matrix4().makeRotationY(yaw)) : m;
  }
  const xz = (s, v) => { const o = at(s, _a); return [o.x - o.tz * v, o.z + o.tx * v]; };
  const place = (m, x, y, z, o = {}) => m.clone().multiply(kit.tr({ x, y, z, ...o }));
  function bend(g, s0) { // изгиб прямой заготовки по кривой пути
    const p = g.attributes.position, n = g.attributes.normal, o = _b;
    for (let i = 0; i < p.count; i++) { at(s0 + p.getX(i), o); const v = p.getZ(i), y = p.getY(i), a = n.getX(i), c = n.getZ(i); p.setXYZ(i, o.x - o.tz * v, o.y + y, o.z + o.tx * v); n.setXYZ(i, o.tx * a - o.tz * c, n.getY(i), o.tz * a + o.tx * c); }
    return g;
  }

  // ---------- материалы: свет окон и фары поезда ложится на камень, снег и рельсы ----------
  const TU = { uTr: { value: CARS.slice(1).map(() => new THREE.Vector4()) }, uTd: { value: CARS.slice(1).map(() => new THREE.Vector3(1, 0, 0)) }, uHp: { value: new THREE.Vector3() }, uHd: { value: new THREE.Vector3(1, 0, 0) } };
  function dress(m, kitOpts, { train = true, town = 0.16, rim = 0, color = '', normal = '', tag = '' } = {}) {
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, TU);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uTr[4]; uniform vec3 uTd[4]; uniform vec3 uHp, uHd;\n')
        .replace('#include <color_fragment>', `#include <color_fragment>\n${color}`)
        .replace('#include <normal_fragment_maps>', `${normal}\n#include <normal_fragment_maps>`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          { vec3 tl = vec3(0.);
            { vec3 g = normalize(vec3(3., 9., 2.) - vWPos); tl += vec3(1., .58, .27) * ${town.toFixed(3)} * (.18 + .82 * max(dot(kN, g), 0.)); } // общее зарево города
            ${train ? `for (int i = 0; i < 4; i++) { vec3 q = vWPos - uTr[i].xyz; q -= uTd[i] * clamp(dot(q, uTd[i]), -uTr[i].w, uTr[i].w); float d2 = dot(q, q); tl += vec3(1., .56, .22) * (i == 0 ? .5 : 1.25) * (.3 + .7 * max(dot(kN, -q) * inversesqrt(d2 + .01), 0.)) / (1. + d2 * .11) * smoothstep(110., 30., d2); }
            { vec3 q = vWPos - uHp; float l = length(q); q /= max(l, .01); tl += vec3(1., .74, .42) * 3.4 * smoothstep(.90, .992, dot(q, uHd)) * (.15 + .85 * max(dot(kN, -q), 0.)) / (1. + l * l * .016); }` : ''}
            reflectedLight.indirectDiffuse += tl * diffuseColor.rgb * (1. - metalnessFactor * .62);
            ${rim ? `{ vec3 V = normalize(uCamW - vWPos); float fr = pow(1. - max(dot(kN, V), 0.), 3.5); reflectedLight.indirectSpecular += (vec3(.16, .27, .56) * smoothstep(-.3, .7, kN.y) + tl * .5) * fr * ${rim.toFixed(2)}; }` : ''} }`);
    };
    kit.patch(m, kitOpts); const key = m.customProgramCacheKey; m.customProgramCacheKey = () => `rail:${train}:${town}:${tag}:${key.call(m)}`; return m;
  }
  const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
  const tex = stoneTextures(ctx);
  // скала: снег лежит по форме уступов, рельеф камня виден только там, где его сдуло
  const ROCK = `{ vec3 P = vWPos, a = dFdx(P), b = dFdy(P); vec3 g0 = inverseTransformDirection(normal, viewMatrix);
    float e = kn3(P*.4)*.3 + kn3(P*1.5)*.36 + kn3(P*4.3)*.34; kSnowAmt = smoothstep(.36, .50, g0.y + (e - .5) * .5);
    float ck = abs(kn3(P*vec3(.8,.45,.8)+3.) - .5), c2 = abs(kn3(P*vec3(2.3,1.3,2.3)) - .5); diffuseColor.rgb = mix(diffuseColor.rgb * (.5 + .95 * kn3(P*vec3(.7,1.1,.7)+7.)) * (.45 + .55 * smoothstep(0., .07, ck)) * (.7 + .3 * smoothstep(0., .1, c2)), vec3(.80, .86, .95), kSnowAmt); roughnessFactor = mix(roughnessFactor, .86, kSnowAmt);
    #define RK(q) (kn3((q)*vec3(.9,.7,.9))*.6 + abs(kn3((q)*vec3(2.3,1.3,2.3))-.5)*.5)
    float h0 = RK(P); vec2 dh = vec2(RK(P+a)-h0, RK(P+b)-h0) * mix(1.25, .12, kSnowAmt); vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), R1 = cross(sy, normal), R2 = cross(normal, sx); float dt = dot(sx, R1);
    normal = normalize(abs(dt) * normal - sign(dt) * (dh.x * R1 + dh.y * R2)); }`;
  const mt = {
    stone: dress(std({ map: tex.map, bumpMap: tex.bump, bumpScale: 0.09, roughness: 0.92 }), { snow: 0.95, grain: 0.1 }, { tag: 'stone' }),
    rock: dress(std({ roughness: 0.95 }), { snow: 0, grain: 0.1 }, { normal: ROCK, town: 0.2, tag: 'rock' }),
    snow: dress(std({ roughness: 0.86, color: new THREE.Color().setRGB(0.86, 0.9, 0.97) }), { isSnow: true, grain: 0.03 }, { town: 0.05, tag: 'snow' }),
    wood: dress(std({ roughness: 0.8 }), { snow: 0.9, grain: 0.18 }, { tag: 'wood' }),
    steel: dress(std({ roughness: 0.34, metalness: 0.85, envMap: kit.env, envMapIntensity: 1.3 }), { grain: 0.1 }, { tag: 'steel' }),
    paint: dress(std({ roughness: 0.3, metalness: 0.08, envMap: kit.env, envMapIntensity: 1.5 }), { snow: 0, grain: 0.06 }, { train: false, town: 0.42, rim: 1, tag: 'paint' }),
    brass: dress(std({ roughness: 0.26, metalness: 0.88, envMap: kit.env, envMapIntensity: 3.2 }), { grain: 0.08 }, { train: false, town: 0.62, rim: 1, tag: 'brass' }),
    tsnow: dress(std({ roughness: 0.86, color: new THREE.Color().setRGB(0.86, 0.9, 0.97) }), { isSnow: true, grain: 0.03 }, { train: false, town: 0.14, rim: 0.5, tag: 'tsnow' }),
    glow: kit.glow({ intensity: 2.6 }), pane: kit.glow({ intensity: 2.3, map: windowAtlas(ctx) }),
  };
  const halos = []; const addHalo = (m, x, y, z, color, size, i) => { const p = new THREE.Vector3(x, y, z).applyMatrix4(m); halos.push({ x: p.x, y: p.y, z: p.z, color, size, i }); return halos.length - 1; };
  const S = new kit.Builder(); // всё неподвижное
  const ground = (x, z) => L.groundHeight(x, z);
  const onBridge = (s) => s > BR.s - BR.half + 0.4 && s < BR.s + BR.half - 0.4, inTunnel = (s) => s > TUN.s0 && s < TUN.s1;
  const tunLight = (s) => inTunnel(s) ? 0.06 + 0.94 * exp(-min(s - TUN.s0, TUN.s1 - s) / 3.4) : 1; // сколько света доходит с улицы вглубь тоннеля

  track(); viaduct(); const mountain = buildMountain(); portals(); halt(); semaphoreMast();
  const fixed = S.build(townScene); // stone, snow, wood, steel, glow
  for (const m of fixed) { if (m.material === mt.steel || m.material === mt.snow) m.castShadow = false; if (m.material === mt.snow) m.userData.snowy = true; } // снег тень не бросает, но в карту высот попадает
  const ballast = buildBallast(); townScene.add(ballast, mountain); townScene.add(...buildFirs());

  // ================= путь =================
  function buildBallast() { // снежная насыпь: щебень между рельсами, отвалы от плуга по бокам
    const n = round(LEN / (low ? 1.8 : 1.25)), V = [-4.15, -3.6, -3.2, -2.75, -2.2, -1.6, -1.12, -0.9, -0.55, 0, 0.55, 0.9, 1.12, 1.6, 2.2, 2.75, 3.2, 3.6, 4.15], g = [], base = [0, 0, 0, 0, -0.24, -0.23, -0.25, -0.3, -0.26, -0.21];
    const geo = sheet(n, V.length - 1, (i, j) => {
      const s = (i % n) / n * LEN, o = at(s, _b), k = V.length - 1 - j, e = min(j, k), narrow = onBridge(s) || inTunnel(s) || onBridge(s + 0.8) || onBridge(s - 0.8); let v = V[j]; const x = () => o.x - o.tz * v, z = () => o.z + o.tx * v; let y;
      if (narrow && e < 4) { v = Math.sign(v) * (inTunnel(s) ? 2.8 + (3 - e) * 0.045 : 2.45 + (3 - e) * 0.02); y = o.y - 0.24; }
      else if (e >= 4) y = o.y + base[e] + (n3(x() * 0.8, 3, z() * 0.8) - 0.5) * 0.07 * (e === 4 ? 2 : 1);
      else { const G = ground(x(), z()), N = n3(x() * 0.45, 0, z() * 0.45) - 0.5; y = e === 3 ? o.y - 0.06 + N * 0.22 : e === 2 ? min(o.y - 0.08 + N * 0.26, G + 0.6) : e === 1 ? G + 0.16 + N * 0.12 : G - 0.4; }
      g.push(e >= 6 ? 0.75 : e === 5 ? 0.42 : 0, tunLight(s)); return [x(), y, z()];
    }, { keep: true });
    geo.setAttribute('aG', new THREE.Float32BufferAttribute(g, 2)); geo.deleteAttribute('uv');
    const m = std({ roughness: 0.88, vertexColors: false, color: new THREE.Color().setRGB(0.86, 0.9, 0.97) });
    dress(m, { isSnow: true, grain: 0.04 }, { town: 0, tag: 'ballast', color: 'float gv = vG.x * smoothstep(.30, .62, kn3(vWPos*.9)*.45 + kn3(vWPos*4.1)*.55); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.15,.125,.11) * (.5 + kn3(vWPos*11.)), gv) * vG.y;' });
    const prev = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { prev.call(m, s, r); s.vertexShader = 'attribute vec2 aG; varying vec2 vG;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vG = aG;'); s.fragmentShader = 'varying vec2 vG;\n' + s.fragmentShader; };
    const mesh = new THREE.Mesh(geo, m); mesh.receiveShadow = true; mesh.userData.snowy = true; return mesh;
  }
  function track() {
    const n = round(LEN / (low ? 1.2 : 0.86)), R = L.rng(5), g = new THREE.BoxGeometry(0.29, 0.16, 2.7).toNonIndexed(), c = new THREE.Color(); g.deleteAttribute('uv'); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(108).fill(1), 3));
    const ties = new THREE.InstancedMesh(g, mt.wood, n); // шпалы: разной посадки, часть под снегом
    for (let i = 0; i < n; i++) { ties.setMatrixAt(i, frame(i / n * LEN, (R() - 0.5) * 0.1, -0.235 - R() * R() * 0.07, (R() - 0.5) * 0.05)); ties.setColorAt(i, c.set(0x4a3426).multiplyScalar((0.75 + R() * 0.5) * tunLight(i / n * LEN))); }
    ties.receiveShadow = true; ties.computeBoundingSphere(); townScene.add(ties);
    const xs = span(0, LEN, round(LEN / (low ? 1.9 : 1.2)));
    for (const v of [-0.9, 0.9]) S.add(mt.steel, bend(loft(xs, () => [[v - 0.11, -0.17], [v - 0.045, -0.12], [v - 0.05, 0], [v + 0.05, 0], [v + 0.045, -0.12], [v + 0.11, -0.17]], { hard: true }), 0), null, (x, y, z) => 0xc9ccd2);
  }

  // ================= виадук =================
  function viaduct() {
    const { s, pitch, a, w, spring, half } = BR, K = (BR.n - 1) / 2, top = -0.42, xsAll = [];
    // щёки: нижний край повторяет арки
    for (let i = -K; i <= K; i++) { const c = i * pitch; if (i === -K) xsAll.push([-half, spring], [c - a - 0.001, spring]); for (const t of span(-1, 1, seg(16))) xsAll.push([c + sin(t * PI / 2) * a, spring + a * cos(t * PI / 2)]); xsAll.push([c + a + 0.001, spring], [i === K ? half : c + pitch - a - 0.001, spring]); }
    for (const q of [-1, 1]) S.add(mt.stone, bend(sheet(xsAll.length - 1, 1, (i, j) => { const [x, y0] = xsAll[i], y = j ? top : y0; return [x, y, q * w, x, y]; }, { flip: q > 0, hard: true }), s), null, 0xdcd6cc);
    // своды
    for (let i = -K; i <= K; i++) { const c = i * pitch, n = seg(14); S.add(mt.stone, bend(sheet(n, 2, (k, j) => { const t = PI * (k / n - 0.5); return [c + sin(t) * a, spring + cos(t) * a, (j - 1) * w, (j - 1) * w, t * a]; }, { flip: true }), s), null, 0x9a9186); }
    for (let i = -K; i <= K; i++) for (const q of [-1, 1]) { // клинчатые камни с замковым
      const m = 13, z0 = q * (w - 0.12), z1 = q * (w + 0.07); for (let k = 0; k < m; k++) { const g = 0.012, a0 = PI * (k / m - 0.5) + g, a1 = PI * ((k + 1) / m - 0.5) - g, key = k === (m - 1) / 2; const c = new THREE.Color(0xe9e2d6).multiplyScalar(0.8 + 0.32 * ih(i + 9, k, q + 3)); S.add(mt.stone, bend(wedge(a - 0.03, a + (key ? 0.72 : 0.5), a0, a1, min(z0, z1), max(z0, z1) + (key ? 0.05 : 0), spring).translate(i * pitch, 0, 0), s), null, c); }
    }
    // опоры: расширяются книзу, стоят на грунте оврага
    const pier = (x, len) => {
      const o = at(s + x, {}); let lo = 9; for (const v of [-3.3, 0, 3.3]) for (const d of [-1.5, 0, 1.5]) lo = min(lo, ground(o.x - o.tz * v + o.tx * d, o.z + o.tx * v + o.tz * d)); const bot = min(spring - 0.5, lo - o.y - 0.9), h = spring - bot, m = frame(s + x), t = h * 0.035;
      S.add(mt.stone, ubox(len, h, w * 2 - 0.1, { taper: t, ou: x * 3.7, ov: x }), place(m, 0, bot + h / 2, 0), 0xcfc8bd);
      S.add(mt.stone, ubox(len + 0.34, 0.3, w * 2 + 0.36, { ou: x }), place(m, 0, spring - 0.13, 0), 0xe6dfd3);
      if (h > 3.2) { const py = lo - o.y; S.add(mt.stone, ubox(len + 2 * t + 0.6, 1.5, w * 2 + 2 * t + 0.7, { ou: x * 2, taper: 0.08 }), place(m, 0, py + 0.15, 0), 0xb9b2a8); for (const q of [-1, 1]) S.add(mt.snow, loaf(len + 2 * t + 0.7, 0.42, 0.75, x + q + 20, 5), place(m, 0, py + 0.86, q * (w + t + 0.05)), 0xffffff); for (const q of [-1, 1]) S.add(mt.snow, loaf(w * 2 + 1, 0.4, 0.7, x + q + 40, 7), place(m, q * (len / 2 + t + 0.05), py + 0.86, 0, { ry: PI / 2 }), 0xffffff); }
      for (const q of [-1, 1]) { // пилястры и столбики парапета с фонарями
        S.add(mt.stone, ubox(0.95, top - spring + 0.1, 0.2, { ou: x * 5 }), place(m, 0, (top + spring) / 2, q * (w + 0.06)), 0xd8d1c6);
        S.add(mt.stone, ubox(0.95, 1.25, 0.66, { ou: x + q }), place(m, 0, 0.42, q * w), 0xd6cfc4); S.add(mt.stone, ubox(1.16, 0.17, 0.86), place(m, 0, 1.12, q * w), 0xeae3d8); S.add(mt.snow, loaf(1.24, 0.34, 0.94, x * 3 + q, 5, 7), place(m, 0, 1.2, q * w), 0xffffff);
        lantern(place(m, 0, 1.3, q * w), 1.25, 0.95);
      }
    };
    for (let i = -K; i < K; i++) pier((i + 0.5) * pitch, pitch - 2 * a);
    for (const q of [-1, 1]) pier(q * (K * pitch + a + 0.98), 1.96);
    for (const q of [-1, 1]) {
      const zz = q * (w + 0.09), nx = 40;
      S.add(mt.stone, bend(ubox(half * 2, 0.3, 0.42, { nx }).translate(0, -0.29, zz), s), null, 0xe4ddd1); // карниз
      for (let x = -half + 0.4; x < half; x += low ? 1.0 : 0.66) S.add(mt.stone, ubox(0.24, 0.24, 0.24, { ou: x * 9 }), place(frame(s + x), 0, -0.55, q * (w + 0.1)), 0xd9d2c6);
      S.add(mt.stone, bend(ubox(half * 2, 0.5, 0.36, { nx }).translate(0, 0.1, q * w), s), null, 0xc9c2b6); S.add(mt.stone, bend(ubox(half * 2, 0.12, 0.54, { nx }).translate(0, 0.4, q * w), s), null, 0xe6dfd3);
      for (let i = -K - 0.5; i < K + 0.5; i++) S.add(mt.snow, bend(loaf(pitch - 0.75, 0.3, 0.68, i * 2 + q * 5 + 30, seg(10), 7).translate((i + 0.5) * pitch, 0.44, q * w), s), null, 0xffffff);
      S.add(mt.snow, bend(loaf(half * 2, 0.1, 0.2, 77 + q, 44, 4).translate(0, -0.15, q * (w + 0.24)), s), null, 0xffffff);
      const R = L.rng(90 + q); for (let i = 0; i < 70 * D; i++) { const l = 0.18 + R() * R() * 0.85; S.cone(mt.snow, 0.04 + l * 0.05, l, 3, place(frame(s + (R() * 2 - 1) * half), 0, -0.44 - l / 2, q * (w + 0.26), { rz: PI }), 0xb9d4f2); }
    }
    for (let i = 0; i < 5; i++) kit.addLight(...xz(s + (i - 2) * pitch, 0), 0xffa24a, 0.62, 5.5);
    kit.addLight(...xz(s, -9), 0xff9a48, 0.3, 10); // отсвет в овраге
  }
  function lantern(m, h, k = 1, color = 0xffb45c, bright = 1) { // кованый фонарь на стойке высотой h
    const I = 0x1d1c20; S.cyl(mt.wood, 0.045 * k, 0.07 * k, h, 6, place(m, 0, h / 2, 0), I); S.cyl(mt.wood, 0.12 * k, 0.09 * k, 0.08, 6, place(m, 0, h, 0), I);
    S.cyl(mt.glow, 0.17 * k, 0.11 * k, 0.36 * k, 6, place(m, 0, h + 0.22 * k, 0), color); S.cone(mt.wood, 0.25 * k, 0.2 * k, 6, place(m, 0, h + 0.5 * k, 0), I); S.add(mt.snow, new THREE.SphereGeometry(0.21 * k, 7, 4, 0, TAU, 0, PI / 2), place(m, 0, h + 0.47 * k, 0, { sy: 0.95 }), 0xffffff);
    for (let i = 0; i < 3; i++) S.box(mt.wood, 0.025 * k, 0.38 * k, 0.36 * k, place(m, 0, h + 0.22 * k, 0, { ry: i * PI / 3 }), I);
    return addHalo(m, 0, h + 0.24 * k, 0, color, 1.25 * k, 0.75 * bright);
  }

  // ================= гора =================
  function buildMountain() {
    const s0 = TUN.s0 - 8, s1 = TUN.s1 + 8, mid = (TUN.s0 + TUN.s1) / 2, hole = 5.4; const lots = L.LOTS.filter((l) => hypot(l.x - L.TUNNEL.cx, l.z - L.TUNNEL.cz) < 34);
    // сетка: линии строго по порталам и по краям выемки
    const nA = round(9 * D + 3), nB = round(74 * D + 6), sl = [...span(s0, TUN.s0 + 0.15, nA), ...span(TUN.s0 + 0.15, TUN.s1 - 0.15, nB).slice(1), ...span(TUN.s1 - 0.15, s1, nA).slice(1)];
    const nC = round(21 * D + 3), nM = round(18 * D + 3), vl = [...span(-13.5, -hole, nC), ...span(-hole, hole, nM).slice(1), ...span(hole, 13.5, nC).slice(1)];
    const peak = (d, v, pd, pv, rd, rv, h, e, k) => { const a = Math.atan2(v - pv, d - pd), r = hypot((d - pd) / rd, (v - pv) / rv) * (0.8 + 0.42 * ridged(cos(a) * 1.5 + k, sin(a) * 1.5, k)); return h * max(0, 1 - r) ** e; };
    const P = [], T = {}, H = (s, v) => {
      const o = at(s, T), x = o.x - o.tz * v, z = o.z + o.tx * v, d = s - mid, g = ground(x, z), r = hypot(x, z);
      const a = peak(d, v, 2, -0.8, 19, 15.5, 29, 1.32, 1), b = peak(d, v, -9.5, 1.8, 12.5, 14, 19, 1.15, 4), c = peak(d, v, 11.5, 1.4, 12.5, 14, 17, 1.15, 8), e = 11 * (1 - smooth(5.4, 13.2, abs(v) + (n3(x * 0.3, 2, z * 0.3) - 0.5) * 3)) * (1 - smooth(16.8, 25, abs(d)));
      let h = max(a, b, c, e) + 0.18 * (a + b + c + e - max(a, b, c, e)); const m = smooth(0.5, 6, h);
      h += (ridged(x * 0.17 + 3, h * 0.04, z * 0.17) - 0.5) * 6 * m; const st = 4.6, w = n3(x * 0.12, 7, z * 0.12) * 2.2, f = h / st + w, tr = (floor(f) + smooth(0.5, 0.98, f - floor(f)) - w) * st; h = lerp(h, tr, 0.5 * m); // уступы: полка — обрыв
      if (abs(d) < 17.6 && abs(v) < 6) h = max(h, 10 + n3(x * 0.5, 1, z * 0.5) * 1.8);
      h *= 1 - 0.62 * smooth(17, 20, abs(d)) * (1 - smooth(6, 12, abs(v))); // борта выемки пониже портала
      for (const l of lots) h *= smooth(4.6, 9.5, hypot(x - l.x, z - l.z)); h *= smooth(65, 58.8, r);
      return { x, z, g, h: max(0, h) };
    };
    const nu = sl.length - 1, nv = vl.length - 1, col = [], c = new THREE.Color(), A = new THREE.Color(0xa2a4b2), B = new THREE.Color(0x74737f), W = new THREE.Color(0xada097);
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
      const q = H(sl[i], vl[j]), k = min(1, q.h / 4) * (abs(vl[j]) <= hole + 0.01 && (i <= nA + 1 || i >= nu - nA - 1) ? 0 : 1), y = q.g + q.h; const dx = (fbm(q.x * 0.33, y * 0.4, q.z * 0.33) - 0.5) * 3.4 * k, dz = (fbm(q.x * 0.33 + 40, y * 0.4, q.z * 0.33) - 0.5) * 3.4 * k;
      let X0 = q.x + dx, Z0 = q.z + dz; const lim = sqrt(max(1, 68.6 ** 2 - (y - 24) ** 2)), r = hypot(X0, Z0); if (r > lim) { X0 *= lim / r; Z0 *= lim / r; }
      P.push([X0, y - (q.h < 0.5 ? 0.45 : 0), Z0]); const band = n3(q.x * 0.08, y * 0.75 + fbm(q.x * 0.2, 0, q.z * 0.2) * 3, q.z * 0.08); c.copy(B).lerp(A, band).lerp(W, 0.55 * smooth(0.55, 0.8, n3(q.x * 0.21, y * 0.3, q.z * 0.21))); col.push(c.r, c.g, c.b);
    }
    let g = sheet(nu, nv, (i, j) => P[i * (nv + 1) + j], { keep: true }); // вырезаем выемки перед порталами
    const jA = nC, jB = nC + nM, iA = nA, iB = nu - nA, src = g.index.array, idx = []; for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { if (j >= jA && j < jB && (i < iA || i >= iB)) continue; const k = (i * nv + j) * 6; for (let t = 0; t < 6; t++) idx.push(src[k + t]); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); g.deleteAttribute('uv');
    // отвесные борта выемки
    const sk = []; for (const [j, fl] of [[jA, false], [jB, true]]) for (const [i0, i1] of [[0, iA], [iB, nu]]) sk.push(sheet(i1 - i0, 2, (i, t) => { const p = P[(i0 + i) * (nv + 1) + j]; const gy = ground(p[0], p[2]) - 0.6; return [p[0], lerp(p[1], min(gy, p[1]), t / 2), p[2]]; }, { flip: fl }));
    for (const [i, fl] of [[iA, true], [iB, false]]) sk.push(sheet(jB - jA, 1, (j, t) => { const p = P[i * (nv + 1) + jA + j]; return t ? p : [p[0], TB[1] + 5, p[2]]; }, { flip: fl })); // лоб над порталом
    for (const q of sk) { q.deleteAttribute('uv'); q.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(q.attributes.position.count * 3).fill(0.13), 3)); }
    g = mergeGeometries([g, ...sk], false); const mesh = new THREE.Mesh(g, mt.rock); mesh.castShadow = mesh.receiveShadow = true;
    // валуны под снегом у моста и выемок
    const Q = L.rng(31), rocks = [], stone = (s, v, r) => { const [x, z] = xz(s, v), y = ground(x, z), q = mergeVertices(new THREE.IcosahedronGeometry(1, 2).deleteAttribute('uv').deleteAttribute('normal')), p = q.attributes.position, k = Q() * 50; for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getY(i), d = p.getZ(i), e = 0.72 + 0.55 * n3(a * 1.3 + k, b * 1.3, d * 1.3); p.setXYZ(i, x + a * r * e * 1.2, y - r * 0.3 + b * r * e * 0.95, z + d * r * e); } q.computeVertexNormals(); q.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(p.count * 3).fill(0.42), 3)); rocks.push(q.toNonIndexed()); };
    for (const [s, v, r] of [[26, -4.6, 1.1], [27.6, -5.6, 0.7], [36.5, -4.9, 1.3], [38.2, -6.2, 0.8], [40.8, -4.4, 0.9], [22.5, -4.6, 0.8], [27, 4.8, 1.2], [38, 5, 1], [283, -5.2, 0.9], [322.5, -7.4, 1.2], [324.6, -6.4, 0.7], [52, -5.8, 0.9], [53.3, -6.6, 0.6], [66, -6.1, 0.8], [17, -5.6, 0.7]]) stone(s, v, r);
    g = mergeGeometries([g.toNonIndexed(), ...rocks], false); mesh.geometry = g;
    // обделка тоннеля: кладка уходит в темноту
    const n = round(30 * D + 6), xs = span(TUN.s0 - 0.4, TUN.s1 + 0.4, n), R = TUN.a, arc = span(0, PI, 12).map((t) => [-R * cos(t), TUN.spring + R * sin(t)]), prof = [[-R, -0.7], ...arc, [R, -0.7]];
    const li = bend(loft(xs, () => prof, { flip: true }), 0); const ca = li.attributes.position; const cc = new Float32Array(ca.count * 3); for (let i = 0; i <= n; i++) { const d = min(xs[i] - xs[0], xs[n] - xs[i]), b = 0.75 * exp(-d / 3.2) + 0.012; for (let j = 0; j < prof.length; j++) cc.set([b, b * 0.93, b * 0.85], (i * prof.length + j) * 3); }
    li.setAttribute('color', new THREE.BufferAttribute(cc, 3)); const lm = new THREE.Mesh(li, mt.stone); lm.receiveShadow = true; townScene.add(lm); mesh.userData.P = { P, nu, nv, sl, vl, iA, iB, jA, jB }; return mesh;
  }

  function buildFirs() { // ели: простые — на уступах горы, подробные — у моста и насыпи, рядом с камерой
    const { P, nu, nv, iA, iB, jA, jB } = mountain.userData.P, R = L.rng(77), far = [], near = [], ok = (x, y, z, h) => hypot(x, y + h - 24, z) < 67.2 && hypot(x, y + h * 0.4 - 24, z) < 66.5 && L.LOTS.every((l) => hypot(x - l.x, z - l.z) > 6.8);
    const want = round(74 * (0.4 + 0.6 * D)); for (let k = 0; k < 2600 && far.length < want; k++) {
      const i = 1 + floor(R() * (nu - 1)), j = 1 + floor(R() * (nv - 1)); if (j >= jA - 1 && j <= jB + 1 && (i < iA + 2 || i > iB - 2)) continue; const p = P[i * (nv + 1) + j], a = P[(i + 1) * (nv + 1) + j], b = P[i * (nv + 1) + min(nv, j + 1)], c = P[(i - 1) * (nv + 1) + j], d = P[i * (nv + 1) + j - 1];
      const sl = max(abs(a[1] - c[1]) / hypot(a[0] - c[0], a[2] - c[2]), abs(b[1] - d[1]) / hypot(b[0] - d[0], b[2] - d[2])); if (sl > 1.5 || p[1] > 22) continue; const h = (2.6 + R() * 2.9) * (1 - p[1] * 0.018); if (!ok(p[0], p[1], p[2], h) || far.some((q) => hypot(q.x - p[0], q.z - p[2]) < 1.5)) continue; far.push({ x: p[0], y: p[1] - 0.25, z: p[2], h });
    }
    for (const [s, v] of [[53.5, 6.2], [61.5, 5.6], [64, 7.4], [67.5, 5.4], [71, 6.8], [75, 5.6], [9, 6], [5.5, 7.6], [1, 6.2], [-4, 7.2], [-7, 5.6], [270, 6.2], [273, 7.8], [266, 7], [-3, -5.6], [49, 7.4], [69, -6.6]]) { const [x, z] = xz(s, v + (R() - 0.5)), y = ground(x, z) - 0.2, h = 3.2 + R() * 2.5; if (ok(x, y, z, h)) near.push({ x, y, z, h }); }
    const m = dress(std({ roughness: 0.9 }), { snow: 0.25, grain: 0.2 }, { town: 0.12, tag: 'fir' });
    return [[far, fir(low ? 6 : 7, 4, false)], [near, fir(low ? 7 : 9, low ? 5 : 7, true)]].map(([list, g]) => {
      const k = new THREE.InstancedMesh(g, m, list.length), c = new THREE.Color(); list.forEach((q, i) => { k.setMatrixAt(i, kit.tr({ x: q.x, y: q.y, z: q.z, ry: R() * TAU, rx: (R() - 0.5) * 0.08, rz: (R() - 0.5) * 0.08, sx: q.h * (0.9 + R() * 0.25), sy: q.h, sz: q.h })); k.setColorAt(i, c.setScalar(0.85 + R() * 0.25)); });
      k.receiveShadow = k.userData.snowy = true; k.castShadow = g.userData.fine; k.computeBoundingSphere(); return k;
    });
  }
  function fir(n, tiers, fine) { // высота 1; ярусы — звёзды из лап, на лапах лежат снежные подушки, снизу темнота
    const b = [], dark = new THREE.Color(0x0e2219), tip = new THREE.Color(0x2f6146), snow = new THREE.Color().setRGB(0.80, 0.86, 0.95), N = n * 2;
    const paint = (g, f) => { const p = g.attributes.position, c = new Float32Array(p.count * 3), q = new THREE.Color(); for (let i = 0; i < p.count; i++) { f(q, p.getX(i), p.getY(i), p.getZ(i)); c.set([q.r, q.g, q.b], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.deleteAttribute('uv'); b.push(g.index ? g.toNonIndexed() : g); };
    for (let t = 0; t < tiers; t++) {
      const k = t / (tiers - 1), y = 0.12 + 0.7 * k ** 0.88, r = 0.26 * (1 - k) ** 0.85 + 0.05, h = r * 0.8 + 0.06 + 0.06 * k, ang = (i) => -i / N * TAU + t * 1.3, rim = (i) => r * (i % 2 ? 0.52 : 1) * (0.8 + 0.4 * ih((i + N) % N >> 1, t, 5)), dip = (i) => y - (i % 2 ? -0.01 : 0.05 * (1 - 0.5 * k) + 0.025 * ih((i + N) % N >> 1, t, 9));
      const at_ = (i, u, up) => { const q = rim(i % N) * u; return [cos(ang(i)) * q, lerp(y + h, dip(i % N), u ** 0.8) + up, sin(ang(i)) * q]; };
      paint(sheet(N, 1, (i, j) => (j ? [0, y + h, 0] : at_(i, 1, 0)), { flip: true }), (c, x, _, z) => c.copy(dark).lerp(tip, min(1, hypot(x, z) / r)));
      paint(sheet(N, 1, (i, j) => (j ? at_(i, 1, 0) : [0, y + 0.07, 0]), { flip: true }), (c) => c.copy(dark).multiplyScalar(0.6));
      paint(sheet(N, fine ? 2 : 1, (i, j) => { const w = 0.72 + 0.34 * ih(i % N, t, 21), u = (fine ? [i % 2 ? 0.8 : 0.93, 0.55, 0][j] : [i % 2 ? 0.8 : 0.9, 0][j]) * (j ? 1 : min(1.04, w + 0.05)); return u ? at_(i, u, (fine ? [0.002, 0.03] : [0.012])[j]) : [0, y + h + 0.012, 0]; }, { flip: true }), (c, x, _, z) => c.copy(snow).multiplyScalar(0.82 + 0.18 * min(1, hypot(x, z) / r * 1.6)));
    }
    paint(new THREE.CylinderGeometry(0.018, 0.03, 0.2, 5).translate(0, 0.08, 0), (c) => c.set(0x3a271a)); const g = mergeGeometries(b, false); g.userData.fine = fine; return g;
  }

  // ================= порталы =================
  function portals() {
    for (const [s, dir] of [[TUN.s0, -1], [TUN.s1, 1]]) {
      const o = at(s, {}), m = new THREE.Matrix4().makeBasis(new THREE.Vector3(o.tz * dir, 0, -o.tx * dir), UP, new THREE.Vector3(o.tx * dir, 0, o.tz * dir)).setPosition(o.x, o.y, o.z), a = TUN.a, sp = TUN.spring, A = (g, x, y, z, c = 0xd8d1c6, q) => S.add(mt.stone, g, place(m, x, y, z, q), c), SN = (g, x, y, z, q) => S.add(mt.snow, g, place(m, x, y, z, q), 0xffffff);
      const sh = new THREE.Shape(); sh.moveTo(-5.7, -2); sh.lineTo(-a, -2); sh.lineTo(-a, sp); sh.absarc(0, sp, a, PI, 0, true); sh.lineTo(a, -2); sh.lineTo(5.7, -2); sh.lineTo(5.7, 7.1); sh.lineTo(3.8, 7.1); sh.lineTo(3.8, 8.1); sh.lineTo(-3.8, 8.1); sh.lineTo(-3.8, 7.1); sh.lineTo(-5.7, 7.1); sh.closePath();
      const g = new THREE.ExtrudeGeometry(sh, { depth: 1.3, bevelEnabled: false, curveSegments: seg(18) }); planarUV(g, dir * 2.3, 1.1); A(g, 0, 0, -1.3, 0xcac3b8);
      const n = 19; for (let k = 0; k < n; k++) { const key = k === (n - 1) / 2, a0 = PI * (k / n - 0.5) + 0.008, a1 = PI * ((k + 1) / n - 0.5) - 0.008; S.add(mt.stone, wedge(a - 0.05, a + (key ? 0.95 : k % 2 ? 0.74 : 0.6), a0, a1, -0.4, key ? 0.42 : 0.2, sp), m, new THREE.Color(0xeae3d7).multiplyScalar(0.78 + 0.34 * ih(k, 3, dir + 4))); }
      for (const q of [-1, 1]) {
        for (let k = 0; k < 8; k++) { const w = k % 2 ? 0.55 : 0.85; A(ubox(w, 0.56, 0.7, { ou: k * 3 }), q * (a - 0.05 + w / 2), -0.65 + k * 0.6, -0.12, new THREE.Color(0xe2dbcf).multiplyScalar(0.8 + 0.3 * ih(k, 7, q + 2))); }
        A(ubox(1.15, 9.7, 1.0, { taper: 0.22, ou: q * 3 }), q * 5.0, 2.65, 0.1, 0xc4bdb2); A(ubox(1.5, 0.24, 1.35), q * 5.0, 7.58, 0.1, 0xe8e1d5); SN(loaf(1.65, 0.62, 1.5, q + dir * 3 + 9, 6, 8), q * 5.0, 7.68, 0.1);
        // крылья: подпорные стенки выемки, спускаются от портала
        A(planarUV(sheet(8, 1, (i, j) => [0, j ? 5.6 - 5.4 * (i / 8) ** 0.8 : -2.2, i / 8 * 6.5], { flip: q < 0, hard: true })), q * 5.35, 0, 0, 0xb4ada2); A(planarUV(sheet(8, 1, (i, j) => [j * 0.6 * q, 5.6 - 5.4 * (i / 8) ** 0.8, i / 8 * 6.5], { flip: q < 0, hard: true })), q * 5.35, 0, 0, 0xd8d1c6);
        SN(sheet(12, 5, (i, j) => { const t = PI * j / 5, e = 0.7 + 0.5 * n3(i * 0.7, j, q * dir + 5); return [q * (0.3 - 0.52 * cos(t)), 5.6 - 5.4 * (i / 12) ** 0.8 + 0.42 * sin(t) * e - 0.05, i / 12 * 6.7]; }, { flip: q < 0 }), q * 5.35, 0, 0);
        const lm = place(m, q * 4.15, 3.7, 0.42); S.box(mt.wood, 0.07, 0.07, 0.5, place(lm, 0, 0.05, -0.2), 0x1d1c20); lantern(lm, 0.12, 1.15);
      }
      A(ubox(7.6, 0.3, 0.55, { nx: 2 }), 0, 6.92, 0.1, 0xe4ddd1); for (let k = 0; k < 13; k++) A(ubox(0.24, 0.24, 0.3, { ou: k }), (k - 6) * 0.6, 6.66, 0.1, 0xd2cbc0); A(ubox(7.8, 0.24, 1.7, { nx: 2 }), 0, 8.2, -0.6, 0xe8e1d5); SN(loaf(7.9, 0.8, 1.9, dir + 60, 16, 8), 0, 8.3, -0.62); SN(loaf(7.4, 0.16, 0.34, dir + 64, 14, 4), 0, 7.06, 0.26);
      const R = L.rng(300 + dir); for (let i = 0; i < 30 * D; i++) { const l = 0.2 + R() * R() * 0.9; S.cone(mt.snow, 0.045 + l * 0.05, l, 3, place(m, (R() * 2 - 1) * 3.7, 6.78 - l / 2, 0.33, { rz: PI }), 0xb9d4f2); }
      kit.addLight(o.x + o.tx * dir * 2.4, o.z + o.tz * dir * 2.4, 0xffa24a, 0.95, 5.5);
    }
  }

  // ================= полустанок, домик стрелочника, семафор =================
  function halt() {
    // платформа со стороны города
    const s = 113, w = 17, m = (x, y, z, q) => place(frame(s + x, 0, 0), 0, y, z, q);
    S.add(mt.stone, bend(ubox(w, 2.2, 2.9, { nx: 14 }).translate(0, -0.42, -3.35), s), null, 0xb9b2a7); S.add(mt.wood, bend(ubox(w + 0.2, 0.12, 0.42, { nx: 14 }).translate(0, 0.72, -2.02), s), null, 0x7a5638); S.add(mt.snow, bend(loaf(w + 0.1, 0.2, 2.75, 71, 24, 9).translate(0, 0.66, -3.55), s), null, 0xffffff);
    for (const x of [-6.6, 6.6]) { const h = m(x, 0.75, -4.3); lantern(h, 2.7, 1.05); const o = at(s + x, {}); kit.addLight(o.x + o.tz * 3.6, o.z - o.tx * 3.6, 0xffa850, 0.95, 6); }
    for (const x of [-3.6, 3.6]) { for (const q of [-0.7, 0.7]) S.box(mt.wood, 0.09, 0.5, 0.5, m(x + q, 1.0, -4.0), 0x1d1c20); for (let k = 0; k < 3; k++) S.box(mt.wood, 1.9, 0.05, 0.14, m(x, 1.24, -3.83 - k * 0.17), 0x6a3f22); for (let k = 0; k < 2; k++) S.box(mt.wood, 1.9, 0.14, 0.05, m(x, 1.45 + k * 0.2, -4.28), 0x6a3f22); S.add(mt.snow, loaf(1.8, 0.13, 0.5, x, 6, 5), m(x, 1.26, -4.0), 0xffffff); }
    const gifts = [[1.1, 0.5, 0xa3242c, 0xe8c878], [1.7, 0.36, 0x1f5a42, 0xe9dcc0], [1.42, 0.3, 0xe0d2b0, 0xa3242c]]; gifts.forEach(([x, k, a, r], i) => { const y = i === 2 ? 1.28 : 0.82; S.box(mt.wood, k, k * 0.8, k, m(x, y + k * 0.4, -3.3, { ry: x }), a); S.box(mt.wood, k * 1.03, k * 0.82, k * 0.18, m(x, y + k * 0.4, -3.3, { ry: x }), r); S.box(mt.wood, k * 0.18, k * 0.82, k * 1.03, m(x, y + k * 0.4, -3.3, { ry: x }), r); });
    for (const q of [-1, 1]) S.box(mt.wood, 0.1, 2.3, 0.1, m(q * 1.35, 1.8, -4.45), 0x3a2618); S.box(mt.wood, 3.2, 0.72, 0.1, m(0, 2.75, -4.45), 0x24503f); S.box(mt.wood, 3.3, 0.08, 0.16, m(0, 3.13, -4.45), 0xd9b45c); S.box(mt.wood, 3.3, 0.08, 0.16, m(0, 2.37, -4.45), 0xd9b45c); S.add(mt.snow, loaf(3.5, 0.26, 0.42, 91, 8, 6), m(0, 3.15, -4.45), 0xffffff);
    for (const q of [0, 1]) { const g = new THREE.PlaneGeometry(3.1, 0.62), uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setY(i, uv.getY(i) * 128 / 640); S.add(mt.pane, g, m(0, 2.75, -4.45 + (q ? -0.056 : 0.056), { ry: q * PI }), 0x6a6a6a); }
    // домик стрелочника за мостом
    const H = frame(58.5, 6.3, 0.9, PI, true), h = (x, y, z, q) => place(H, x, y, z, q), LOG = [0x7b5233, 0x6b4529, 0x855b39];
    S.add(mt.stone, ubox(3.7, 3.2, 3.1), h(0, -1.25, 0), 0xaaa398); for (let k = 0; k < 4; k++) S.add(mt.stone, ubox(1.2, 0.3, 0.42), h(-0.75, 0.02 - k * 0.28, 2.3 + k * 0.4), 0xb9b2a7); for (let k = 0; k < 8; k++) { const y = 0.5 + k * 0.27; for (const q of [-1, 1]) { S.cyl(mt.wood, 0.145, 0.145, 3.75, 7, h(0, y, q * 1.35, { rz: PI / 2 }), LOG[(k + (q > 0 ? 1 : 0)) % 3]); S.cyl(mt.wood, 0.145, 0.145, 3.1, 7, h(q * 1.65, y + 0.13, 0, { rx: PI / 2 }), LOG[(k * 2 + 1) % 3]); } }
    const gable = new THREE.Shape(); gable.moveTo(-1.5, 0); gable.lineTo(1.5, 0); gable.lineTo(0, 1.75); gable.closePath(); for (const q of [-1, 1]) S.add(mt.wood, new THREE.ExtrudeGeometry(gable, { depth: 0.1, bevelEnabled: false }), h(q * 1.6 - 0.05, 2.62, 0, { ry: PI / 2 }), 0x5f3d25);
    for (const q of [-1, 1]) { const an = 0.86; S.box(mt.wood, 4.5, 0.12, 2.75, h(0, 3.42, q * 0.98, { rx: q * an }), 0x4a2f1d); S.add(mt.snow, loaf(4.6, 0.52, 2.95, 12 + q, 10, 8), h(0, 3.46, q * 1.02, { rx: q * an }), 0xffffff); } S.add(mt.snow, loaf(4.55, 0.42, 1.2, 15, 9, 6), h(0, 4.28, 0), 0xffffff);
    S.box(mt.wood, 0.62, 2.0, 0.62, h(-0.95, 4.3, -0.55), 0x7a3b2a); S.add(mt.snow, loaf(0.8, 0.28, 0.8, 18, 4, 5), h(-0.95, 5.28, -0.55), 0xffffff);
    const win = (x, y, z, ry, c) => { const q = h(x, y, z, { ry }); S.box(mt.glow, 0.78, 0.86, 0.04, q, c); for (const e of [-1, 1]) { S.box(mt.wood, 0.1, 1.06, 0.12, place(q, e * 0.44, 0, 0.02), 0xe6d8bc); S.box(mt.wood, 0.98, 0.1, 0.12, place(q, 0, e * 0.48, 0.02), 0xe6d8bc); S.box(mt.wood, 0.36, 1.0, 0.06, place(q, e * 0.68, 0, 0.01), 0x2f6a55); } S.box(mt.wood, 0.05, 0.86, 0.07, place(q, 0, 0, 0.02), 0xe6d8bc); S.box(mt.wood, 0.78, 0.05, 0.07, place(q, 0, 0.1, 0.02), 0xe6d8bc); S.add(mt.snow, loaf(1.1, 0.14, 0.26, x + z, 5, 5), place(q, 0, -0.42, 0.1), 0xffffff); };
    win(0.75, 1.55, 1.5, 0, 0xffb75e); win(1.82, 1.6, 0, PI / 2, 0xffb75e); win(-1.82, 1.6, 0, -PI / 2, 0xffb75e); S.box(mt.wood, 0.85, 1.7, 0.1, h(-0.75, 1.2, 1.5), 0x7c2622); S.sphere(mt.steel, 0.05, h(-0.45, 1.2, 1.58), 0xe6bb5a, 6, 5); S.box(mt.wood, 1.2, 0.2, 0.8, h(-0.75, 0.25, 1.85), 0x8d867b);
    { const q = h(0.0, 1.9, 1.62); S.box(mt.wood, 0.05, 0.05, 0.3, place(q, 0, 0.36, -0.12), 0x1d1c20); lantern(q, 0.06, 0.8); addHalo(h(0.75, 1.55, 1.6), 0, 0, 0, 0xffa850, 1.6, 0.35); }
    { const [x, z] = xz(58.5, 4.2); kit.addLight(x, z, 0xffa450, 1.0, 5.5); }
    for (let k = 0; k < 9; k++) S.cyl(mt.wood, 0.13, 0.13, 0.9, 6, h(2.15 + (k % 2) * 0.05, 0.45 + floor(k / 3) * 0.24, -0.8 + (k % 3) * 0.27, { rz: PI / 2 }), LOG[k % 3]); S.add(mt.snow, loaf(1.0, 0.2, 0.95, 19, 4, 5), h(2.15, 1.05, -0.53), 0xffffff);
    { const q = frame(54.6, 2.4, -0.3); S.box(mt.wood, 0.5, 0.25, 0.4, q, 0x2a2628); S.box(mt.wood, 0.07, 1.3, 0.07, place(q, 0.12, 0.7, 0, { rz: -0.35 }), 0xc9c4ba); S.sphere(mt.wood, 0.13, place(q, 0.36, 1.32, 0), 0xa3242c, 8, 6); }
  }
  function semaphoreMast() {
    const m = frame(SEM.s, SEM.v, -0.8), h = SEM.h; S.cyl(mt.wood, 0.1, 0.17, h, 8, place(m, 0, h / 2, 0), 0xe5ddcd); for (let k = 0; k < 3; k++) S.cyl(mt.wood, 0.175 - k * 0.012, 0.18 - k * 0.012, 0.5, 8, place(m, 0, 0.9 + k * 1.1, 0), 0x9b2823);
    S.sphere(mt.steel, 0.17, place(m, 0, h + 0.15, 0), 0xe6bb5a, 8, 6); S.cone(mt.steel, 0.09, 0.5, 6, place(m, 0, h + 0.5, 0), 0xe6bb5a); S.add(mt.snow, loaf(0.5, 0.2, 0.5, 5, 4, 5), place(m, 0, h - 0.02, 0), 0xffffff);
    for (const q of [-1, 1]) S.box(mt.wood, 0.04, h - 1, 0.04, place(m, -0.28, h / 2 - 0.2, q * 0.17), 0x2a282c); for (let k = 0; k < 14; k++) S.box(mt.wood, 0.035, 0.035, 0.34, place(m, -0.28, 0.5 + k * 0.42, 0), 0x2a282c);
    S.box(mt.wood, 0.9, 0.06, 0.6, place(m, -0.2, h - 1.5, 0), 0x2a282c); S.add(mt.snow, loaf(0.9, 0.14, 0.6, 8, 4, 5), place(m, -0.2, h - 1.47, 0), 0xffffff); S.add(mt.stone, ubox(0.8, 0.8, 0.8, { taper: 0.1 }), place(m, 0, 0.05, 0), 0xb9b2a8);
  }

  // ================= поезд =================
  // кости: 0 паровоз, 1 передняя тележка, 2–3 ведущие оси, 4–5 бегунковые, 6–7 спарники, 8–9 шатуны, 10–11 ползуны, 12 тендер,
  // 13–14 тележки, 15–18 оси; дальше по 7 на вагон (кузов, 2 тележки, 4 оси); последняя — крыло семафора
  const NB = 19 + 21 + 1, bones = Array.from({ length: NB }, () => { const b = new THREE.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b; }), rig = bones.map(() => new kit.Builder()), SEMB = NB - 1;
  const haloTrain = []; // {car, x, y, z, i} — ореолы, едущие с поездом
  buildLoco(); buildTender(); for (let i = 0; i < 3; i++) buildWagon(i); buildArm();
  const skel = new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())), skins = [], bs = new THREE.Sphere(new THREE.Vector3(), 30);
  { const byMat = new Map(); rig.forEach((b, i) => { for (const [m, arr] of b.parts) for (const g of arr) { const n = g.attributes.position.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4); for (let k = 0; k < n; k++) { si[k * 4] = i; sw[k * 4] = 1; } g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); if (!byMat.has(m)) byMat.set(m, []); byMat.get(m).push(g); } });
    for (const [m, arr] of byMat) { const k = new THREE.SkinnedMesh(mergeGeometries(arr, false), m); k.bind(skel, new THREE.Matrix4()); k.receiveShadow = !m.isMeshBasicMaterial; k.castShadow = m === mt.paint; k.boundingSphere = bs; k.userData.noSnow = true; skins.push(k); townScene.add(k); } }

  function tire(b, r, w, z, n, lite) { // бандаж с гребнем; q — сторона гребня (внутрь)
    const q = -Math.sign(z), P = lite ? [[r * 0.84, -w / 2], [r, -w / 2], [r, w / 2], [r * 1.05, w / 2 + 0.03]] : [[r * 0.84, -w / 2], [r, -w / 2], [r, w / 2], [r * 1.05, w / 2 + 0.01], [r * 1.05, w / 2 + 0.05], [r * 0.84, w / 2 + 0.05], [r * 0.84, -w / 2]]; const g = sheet(n, P.length - 1, (i, j) => { const a = i / n * TAU; return [cos(a) * P[j][0], sin(a) * P[j][0], P[j][1] * q]; }, { flip: q > 0, hard: true }); b.add(mt.brass, g, { z }, 0x5d636c);
  }
  function wheel(b, r, z, spokes, color, n) {
    tire(b, r, 0.13, z, n, !spokes); if (!spokes) { const o = Math.sign(z); b.add(mt.paint, new THREE.CircleGeometry(r * 0.87, n), { z: z + o * 0.03, ry: o > 0 ? 0 : PI }, color); b.add(mt.paint, new THREE.ConeGeometry(r * 0.32, 0.14, 8, 1, true), { z: z + o * 0.09, rx: o * PI / 2 }, 0x2a2628); return; }
    b.cyl(mt.paint, r * 0.2, r * 0.2, 0.2, 10, { z, rx: PI / 2 }, color); b.cyl(mt.brass, r * 0.1, r * 0.1, 0.25, 8, { z, rx: PI / 2 }, 0xe0b050); for (let i = 0; i < spokes; i++) { const a = i / spokes * TAU, m = r * 0.52; b.box(mt.paint, r * 0.7, r * 0.075, 0.07, { x: cos(a) * m, y: sin(a) * m, z, rz: a }, color); }
  }
  function wreath(b, x, y, z, R, k, ry) { // венок: густая хвоя, ягоды-огоньки, бант
    const m = kit.tr({ x, y, z, ry }), n = seg(46), Q = L.rng(8); for (let i = 0; i < n; i++) { const a = i / n * TAU, j = (Q() - 0.5) * k * 1.2; b.cone(mt.paint, k * 0.62, k * 1.7, 4, place(m, cos(a) * (R + j), sin(a) * (R + j), (Q() - 0.3) * k * 0.7, { rz: a + (i % 2 ? 0.5 : 2.4), rx: (Q() - 0.5) * 1.1 }), new THREE.Color(0x2c6b41).multiplyScalar(0.7 + Q() * 0.8)); }
    b.add(mt.paint, new THREE.TorusGeometry(R, k * 0.5, 6, seg(20)), m, 0x1c4a2e); for (let i = 0; i < 9; i++) { const a = (i + 0.5) / 9 * TAU; b.sphere(i % 3 ? mt.glow : mt.paint, k * (i % 3 ? 0.2 : 0.34), place(m, cos(a) * R, sin(a) * R, k * 0.62), i % 3 ? 0xffb050 : 0xc0282c, 6, 5); }
    for (const q of [-1, 1]) { b.cone(mt.paint, k * 0.72, k * 1.5, 5, place(m, q * k * 0.8, -R, k * 0.75, { rz: q * PI / 2, sz: 0.5 }), 0xb3202a); b.box(mt.paint, k * 0.42, k * 1.7, 0.03, place(m, q * k * 0.42, -R - k * 0.95, k * 0.7, { rz: q * 0.32 }), 0xa31c26); } b.sphere(mt.paint, k * 0.36, place(m, 0, -R, k * 0.85), 0xc82832, 7, 5);
  }
  function buildLoco() {
    const b = rig[0], BLK = 0x1b1d22, GRN = 0x17483a, RED = 0xa52622, BR_ = 0xf0c060, G2 = 0x1f5c48, N = seg(26), y0 = 2.42;
    // котёл: сухая труба, топка-«вагонтоп», дымовая коробка
    cylX(b, mt.paint, 0.8, 0.8, 3.7, N, 1.05, y0, 0, GRN); cylX(b, mt.paint, 0.8, 0.98, 0.7, N, -0.95, y0 + 0.02, 0, GRN); cylX(b, mt.paint, 0.98, 0.98, 1.3, N, -1.9, y0 + 0.02, 0, GRN); cylX(b, mt.paint, 0.85, 0.85, 1.05, N, 3.42, y0, 0, BLK); cylX(b, mt.paint, 0.72, 0.87, 0.12, N, 4.0, y0, 0, 0x24262c); b.sphere(mt.paint, 0.74, { x: 4.02, y: y0, sx: 0.2 }, 0x202228, N, 10);
    for (const x of [-1.28, -0.55, 0.45, 1.55, 2.86]) cylX(b, mt.brass, x < -1 ? 1.0 : x < -0.6 ? 0.9 : 0.83, x < -1 ? 1.0 : x < -0.6 ? 0.9 : 0.83, 0.075, N, x, y0 + (x < -0.6 ? 0.02 : 0), 0, BR_); cylX(b, mt.brass, 0.885, 0.885, 0.07, N, 3.93, y0, 0, BR_);
    b.cyl(mt.brass, 0.13, 0.13, 0.08, 14, { x: 4.19, y: y0, rz: PI / 2 }, BR_); wreath(b, 4.12, y0, 0, 0.56, 0.17, PI / 2);
    // рама, площадки, буферный брус, скотосбрасыватель
    b.box(mt.paint, 7.6, 0.24, 1.1, { x: 0.1, y: 1.12 }, 0x241a1a); b.box(mt.paint, 1.9, 0.75, 1.15, { x: 3.2, y: 1.35 }, BLK); b.box(mt.paint, 1.6, 1.1, 1.2, { x: -1.6, y: 1.35 }, BLK);
    for (const q of [-1, 1]) { b.box(mt.paint, 5.2, 0.07, 0.62, { x: 0.75, y: 1.93, z: q * 1.14 }, 0x2a2420); b.box(mt.paint, 5.2, 0.16, 0.05, { x: 0.75, y: 1.87, z: q * 1.44 }, RED); b.box(mt.brass, 5.2, 0.035, 0.06, { x: 0.75, y: 1.965, z: q * 1.445 }, BR_); b.add(mt.tsnow, loaf(1.7, 0.1, 0.4, q + 3, 5, 4), { x: 0.9, y: 1.95, z: q * 1.24 }, 0xffffff);
      for (const x of [STEEL.xF, STEEL.xR]) { const g = sheet(9, 1, (i, j) => { const a = PI * (0.08 + 0.84 * i / 9); return [cos(a) * 1.06, sin(a) * 1.06, (j - 0.5) * 0.36]; }, { hard: true }); b.add(mt.paint, g, { x, y: STEEL.r, z: q * 0.95 }, G2); const f = sheet(9, 1, (i, j) => { const a = PI * (0.08 + 0.84 * i / 9), r = j ? 1.06 : 0.98; return [cos(a) * r, sin(a) * r, 0]; }, { flip: q > 0, hard: true }); b.add(mt.brass, f, { x, y: STEEL.r, z: q * 1.13 }, BR_); }
      // цилиндры с золотниковой коробкой
      cylX(b, mt.paint, 0.36, 0.36, 1.05, seg(18), 3.0, 0.98, q * 1.2, GRN); for (const x of [2.46, 3.54]) cylX(b, mt.brass, 0.385, 0.385, 0.09, seg(18), x, 0.98, q * 1.2, BR_); b.box(mt.paint, 0.95, 0.42, 0.5, { x: 3.0, y: 1.5, z: q * 1.14 }, GRN); b.box(mt.brass, 1.0, 0.05, 0.55, { x: 3.0, y: 1.72, z: q * 1.14 }, BR_); cylX(b, mt.brass, 0.08, 0.08, 0.12, 8, 3.64, 0.98, q * 1.2, 0x80868f);
      for (const e of [-1, 1]) b.box(mt.brass, 1.45, 0.06, 0.12, { x: 1.76, y: STEEL.r + e * 0.17, z: q * 1.15 }, 0x757b84); b.box(mt.paint, 0.14, 0.8, 0.5, { x: 1.06, y: 1.2, z: q * 1.05 }, BLK);
      cylX(b, mt.brass, 0.03, 0.03, 4.6, 6, 1.15, y0 + 0.62, q * 0.72, BR_); for (const x of [-0.9, 0.5, 1.9, 3.3]) b.cyl(mt.brass, 0.025, 0.025, 0.22, 5, { x, y: y0 + 0.55, z: q * 0.68, rx: q * 0.6 }, BR_); // поручень
      for (let k = 0; k < 7; k++) { const u = (k + 0.4) / 6.6, z = q * (0.06 + 1.22 * u), xb = 5.35 - 0.95 * u, h = 0.98, dx = xb - 4.32, l = hypot(h - 0.14, dx); b.box(mt.paint, 0.075, l, 0.085, { x: (xb + 4.32) / 2, y: (h + 0.14) / 2, z: q * (0.05 + 0.6 * u) * 0.5 + z * 0.5, rz: Math.atan2(dx, h - 0.14) }, k % 2 ? 0xb02a24 : 0xa52622); }
      b.box(mt.paint, 1.62, 0.12, 0.1, { x: 4.87, y: 0.16, z: q * 0.66, ry: q * 0.92 }, 0x8c1d1a);
      cylX(b, mt.brass, 0.1, 0.12, 0.24, 8, 4.5, 1.12, q * 0.85, 0x80868f);
      b.cyl(mt.glow, 0.08, 0.08, 0.03, 8, { x: 4.45, y: 1.5, z: q * 1.12, rz: PI / 2 }, 0xffc070); b.box(mt.paint, 0.16, 0.26, 0.2, { x: 4.36, y: 1.5, z: q * 1.12 }, BLK); }
    b.box(mt.paint, 0.26, 0.36, 2.75, { x: 4.28, y: 1.12 }, RED); b.box(mt.brass, 0.28, 0.04, 2.77, { x: 4.28, y: 1.32 }, BR_); b.add(mt.tsnow, loaf(0.34, 0.12, 2.6, 4, 3, 8), { x: 4.26, y: 1.33 }, 0xffffff); b.box(mt.paint, 1.15, 0.05, 2.2, { x: 3.7, y: 1.34 }, 0x2a2420);
    // труба «луковицей», песочница, сухопарник, колокол, свисток
    const cx = 3.35; b.add(mt.paint, lathe([[0.42, 3.1], [0.3, 3.24], [0.25, 3.45], [0.26, 3.78], [0.62, 4.5], [0.64, 4.62], [0.46, 4.9], [0.4, 4.9], [0.36, 4.6]], N), { x: cx }, BLK); b.add(mt.brass, new THREE.TorusGeometry(0.635, 0.035, 6, N), { x: cx, y: 4.56, rx: PI / 2 }, BR_); b.add(mt.brass, new THREE.TorusGeometry(0.44, 0.035, 6, N), { x: cx, y: 4.9, rx: PI / 2 }, BR_); b.add(mt.brass, new THREE.TorusGeometry(0.29, 0.03, 6, N), { x: cx, y: 3.75, rx: PI / 2 }, BR_);
    const dome = (x, r, h, m, c) => { b.add(m, lathe([[r * 1.25, 0], [r * 1.05, 0.1], [r, 0.2], [r, h * 0.55], [r * 0.86, h * 0.78], [r * 0.5, h * 0.95], [0, h]].map(([a, y]) => [a, y + y0 + 0.72]), N), { x }, c); b.add(mt.brass, new THREE.TorusGeometry(r * 1.04, 0.03, 5, N), { x, y: y0 + 0.92, rx: PI / 2 }, BR_); };
    dome(1.0, 0.36, 0.85, mt.paint, G2); dome(-0.75, 0.42, 1.12, mt.brass, 0xf2c264); b.cyl(mt.brass, 0.06, 0.06, 0.36, 8, { x: -1.42, y: y0 + 1.15 }, BR_); b.cyl(mt.brass, 0.095, 0.095, 0.18, 8, { x: -1.42, y: y0 + 1.36 }, BR_);
    b.add(mt.brass, lathe([[0.24, 0], [0.2, 0.07], [0.15, 0.22], [0.1, 0.32], [0, 0.35]], 14), { x: 2.1, y: y0 + 0.88 }, BR_); for (const q of [-1, 1]) b.box(mt.paint, 0.06, 0.55, 0.05, { x: 2.1, y: y0 + 1.02, z: q * 0.29 }, RED); b.box(mt.paint, 0.07, 0.06, 0.62, { x: 2.1, y: y0 + 1.3 }, RED);
    // фара
    b.box(mt.paint, 0.5, 0.07, 0.62, { x: 4.05, y: 3.26 }, BLK); b.box(mt.paint, 0.52, 0.56, 0.52, { x: 4.02, y: 3.56 }, 0x7d1e1c); b.add(mt.paint, lathe([[0.36, 0], [0.2, 0.16], [0.09, 0.2], [0.09, 0.34], [0, 0.34]], 10), { x: 4.02, y: 3.84 }, BLK); cylX(b, mt.brass, 0.25, 0.25, 0.12, 18, 4.31, 3.56, 0, BR_); cylX(b, mt.glow, 0.205, 0.205, 0.02, 16, 4.375, 3.56, 0, 0xfff0c8); b.add(mt.tsnow, loaf(0.62, 0.13, 0.66, 6, 4, 5), { x: 4.02, y: 3.83 }, 0xffffff);
    // будка
    const cb = 0x7d1e1c, wx = -3.15; b.box(mt.paint, 2.3, 0.14, 2.9, { x: wx, y: 1.62 }, 0x2a2420); b.box(mt.paint, 0.1, 2.35, 2.8, { x: -2.1, y: 2.85 }, cb); for (const q of [-1, 1]) {
      const z = q * 1.4; b.box(mt.paint, 2.1, 1.08, 0.09, { x: wx, y: 2.2, z }, cb); b.box(mt.paint, 2.1, 0.34, 0.09, { x: wx, y: 3.86, z }, cb); for (const x of [-4.13, -3.15, -2.17]) b.box(mt.paint, 0.16, 1.0, 0.09, { x, y: 3.2, z }, cb); for (const y of [1.74, 2.68]) b.box(mt.brass, 2.0, 0.035, 0.1, { x: wx, y, z: z + q * 0.01 }, BR_); for (const x of [-3.66, -2.66]) { b.box(mt.glow, 0.8, 0.98, 0.03, { x, y: 3.2, z: z - q * 0.06 }, 0xf08a3a); b.box(mt.brass, 0.03, 1.0, 0.06, { x, y: 3.2, z }, BR_); b.box(mt.brass, 0.84, 0.03, 0.06, { x, y: 3.36, z }, BR_); }
      b.box(mt.brass, 0.62, 0.36, 0.03, { x: wx, y: 2.22, z: z + q * 0.05 }, BR_); b.box(mt.paint, 0.54, 0.28, 0.035, { x: wx, y: 2.22, z: z + q * 0.055 }, 0x2a1414); haloTrain.push({ car: 0, x: wx, y: 3.2, z: q * 1.7, size: 1.7, i: 0.26, color: 0xff9040 }); }
    const RP = (h, w, e) => span(-1, 1, 10).map((t) => [t * w, 4.0 + e + h * (1 - t * t)]); b.add(mt.paint, loft([-4.65, -1.75], () => [[-1.6, 3.94], ...RP(0.42, 1.6, 0), [1.6, 3.94]]), null, 0x24262c); b.add(mt.paint, loft([-4.65, -1.75], () => [[-1.6, 3.94], ...RP(0.42, 1.6, -0.03), [1.6, 3.94]], { flip: true }), null, 0x3a2a20);
    roofSnow(b, -4.68, -1.72, 1.64, (z) => 4.0 + 0.42 * (1 - (z / 1.6) ** 2), 0.3, 3); for (const x of [-4.65, -1.75]) b.box(mt.brass, 0.05, 0.08, 3.1, { x, y: 4.0 }, BR_);
    haloTrain.push({ car: 0, x: 4.45, y: 3.56, z: 0, size: 2.2, i: 0.95, color: 0xffd9a0 }, { car: 0, x: 4.3, y: y0, z: 0, size: 1.0, i: 0.12, color: 0xffb060 }, { car: 0, x: -2.4, y: 0.6, z: 0, size: 1.5, i: 0.3, color: 0xff6a22 });
    b.box(mt.paint, 0.9, 0.14, 0.3, { x: -4.72, y: 1.0 }, 0x1d1b1f); b.box(mt.paint, 0.5, 0.05, 1.5, { x: -4.6, y: 1.72 }, 0x2a2420);
    // экипаж: колёса, спарники, шатуны
    const W = seg(26); for (const k of [2, 3]) { const w = rig[k]; for (const q of [-1, 1]) { wheel(w, STEEL.r, q * 0.78, 14, RED, W); const a = q > 0 ? 0 : PI / 2; w.box(mt.paint, 0.5, 0.26, 0.12, { x: cos(a) * 0.2, y: sin(a) * 0.2, z: q * 0.88, rz: a }, RED); w.cyl(mt.brass, 0.07, 0.07, 0.42, 8, { x: cos(a) * STEEL.crank, y: sin(a) * STEEL.crank, z: q * 1.06, rx: PI / 2 }, 0x99a0a8); w.add(mt.paint, wedge(STEEL.r * 0.52, STEEL.r * 0.83, -0.55, 0.55, -0.06, 0.06), { z: q * 0.8, rz: a + PI / 2 }, 0x8c1d1a); } w.cyl(mt.paint, 0.1, 0.1, 1.5, 8, { rx: PI / 2 }, BLK); }
    for (const k of [4, 5]) { for (const q of [-1, 1]) wheel(rig[k], 0.46, q * 0.78, 8, RED, seg(18)); rig[k].cyl(mt.paint, 0.06, 0.06, 1.5, 6, { rx: PI / 2 }, BLK); } rig[1].box(mt.paint, 1.9, 0.16, 1.1, { y: 0.52 }, 0x241a1a); for (const q of [-1, 1]) rig[1].box(mt.paint, 1.75, 0.14, 0.08, { y: 0.5, z: q * 0.92 }, 0x3a2422);
    [1, -1].forEach((q, i) => { const z = q * 1.02, l = STEEL.xF - STEEL.xR, c = 0x8b929b; const r = rig[6 + i]; r.box(mt.brass, l, 0.11, 0.07, { x: -l / 2, z }, c); for (const x of [0, -l]) r.cyl(mt.brass, 0.13, 0.13, 0.1, 12, { x, z, rx: PI / 2 }, c);
      const m = rig[8 + i], z2 = q * 1.16; m.box(mt.brass, STEEL.rod, 0.12, 0.06, { x: STEEL.rod / 2, z: z2 }, c); m.cyl(mt.brass, 0.15, 0.15, 0.1, 12, { z: z2, rx: PI / 2 }, BR_); m.cyl(mt.brass, 0.1, 0.1, 0.1, 10, { x: STEEL.rod, z: z2, rx: PI / 2 }, BR_);
      const h = rig[10 + i]; h.box(mt.brass, 0.3, 0.26, 0.16, { z: z2 }, 0x757b84); cylX(h, mt.brass, 0.045, 0.045, 1.25, 8, 0.72, 0, z2, 0xa9b0b8); });
  }
  function roofSnow(b, x0, x1, w, f, h, seed) { // шапка снега по форме крыши: пухлая, с неровным свесом
    const n = seg(max(6, (x1 - x0) * 2.2)), m = 12; b.add(mt.tsnow, loft(span(x0, x1, n), (x, i) => { const e = sqrt(max(0, 1 - (2 * i / n - 1) ** 8)), r = []; for (let j = 0; j <= m; j++) { const t = -1 + 2 * j / m, z = t * w * (0.985 + 0.03 * n3(i * 0.8, j, seed)), q = (1 - t ** 8) ** 0.5, k = 0.72 + 0.6 * n3(i * 0.55 + seed * 3, j * 0.45, seed + 2); r.push([z, f(z) + h * k * q * (0.2 + 0.8 * e) - (j === 0 || j === m ? 0.02 + 0.1 * n3(i * 0.9, j, seed + 4) : 0)]); } return r; }), null, 0xffffff);
  }
  function bogie(k, axles, r = WR) { // тележка с боковинами и рессорами
    const b = rig[k]; b.box(mt.paint, 0.4, 0.22, 1.5, { y: 0.62 }, 0x1d1b1f); for (const q of [-1, 1]) { b.box(mt.paint, 2.1, 0.13, 0.1, { y: 0.66, z: q * 0.95 }, 0x2a2628); b.box(mt.paint, 1.3, 0.1, 0.1, { y: 0.3, z: q * 0.95 }, 0x2a2628); for (const x of [-0.75, 0.75]) { b.box(mt.paint, 0.24, 0.3, 0.14, { x, y: r, z: q * 0.96 }, 0x343036); b.cyl(mt.brass, 0.06, 0.06, 0.05, 6, { x, y: r, z: q * 1.04, rx: PI / 2 }, 0xc89a48); } b.box(mt.paint, 0.5, 0.2, 0.09, { y: 0.48, z: q * 0.96 }, 0x4a2a24); }
    for (const a of axles) { for (const q of [-1, 1]) wheel(rig[a], r, q * 0.78, 0, 0x4a2422, seg(16)); rig[a].cyl(mt.paint, 0.05, 0.05, 1.5, 5, { rx: PI / 2 }, 0x1d1b1f); }
  }
  function buildTender() {
    const b = rig[12], G = 0x17483a, BR_ = 0xf0c060; b.box(mt.paint, 4.6, 0.22, 2.5, { y: 1.0 }, 0x7d1e1c); b.box(mt.paint, 4.4, 1.5, 2.7, { y: 1.86 }, G); for (const q of [-1, 1]) { b.box(mt.paint, 4.5, 0.4, 0.09, { y: 2.78, z: q * 1.42, rx: q * 0.28 }, G); b.box(mt.brass, 4.5, 0.045, 0.1, { y: 2.96, z: q * 1.47 }, BR_); for (const y of [1.24, 2.46]) b.box(mt.brass, 4.1, 0.03, 0.03, { y, z: q * 1.36 }, BR_); for (const x of [-2.05, 2.05]) b.box(mt.brass, 0.03, 1.25, 0.03, { x, y: 1.85, z: q * 1.36 }, BR_); b.add(mt.brass, star(0.42), { y: 1.85, z: q * 1.375, ry: q > 0 ? 0 : PI }, BR_); b.add(mt.tsnow, loaf(4.5, 0.13, 0.22, q + 5, 10, 5), { y: 2.97, z: q * 1.47 }, 0xffffff); }
    for (const x of [-2.22, 2.2]) b.box(mt.paint, 0.08, 0.45, 2.7, { x, y: 2.76 }, G); const R = L.rng(44); for (let i = 0; i < 70 * D; i++) { const x = (R() * 2 - 1) * 1.95, z = (R() * 2 - 1) * 1.15, k = 0.2 + R() * 0.24; b.add(mt.paint, new THREE.IcosahedronGeometry(k, 0), { x, y: 2.62 + 0.62 * (1 - (x / 2.3) ** 2) * (1 - (z / 1.5) ** 2) + R() * 0.12, z, rx: R() * 6, ry: R() * 6 }, new THREE.Color(0x1a1c22).multiplyScalar(0.6 + R() * 1.3)); }
    b.box(mt.paint, 4.0, 0.7, 2.4, { y: 2.6 }, 0x121318); b.add(mt.tsnow, loaf(1.7, 0.3, 1.4, 9, 6, 6), { x: -1.2, y: 3.02, z: 0.35, ry: 0.3 }, 0xffffff); b.add(mt.tsnow, loaf(0.9, 0.2, 0.9, 11, 4, 5), { x: 0.9, y: 3.1, z: -0.5, ry: 1 }, 0xffffff); b.box(mt.paint, 0.5, 0.12, 0.2, { x: 2.55, y: 0.95 }, 0x1d1b1f); b.box(mt.paint, 0.5, 0.12, 0.2, { x: -2.55, y: 0.95 }, 0x1d1b1f);
    bogie(13, [15, 16]); bogie(14, [17, 18]);
  }
  function star(r) { const s = new THREE.Shape(); for (let i = 0; i <= 10; i++) { const a = PI / 2 + i * PI / 5, q = i % 2 ? r * 0.42 : r; s[i ? 'lineTo' : 'moveTo'](cos(a) * q, sin(a) * q); } return new THREE.ShapeGeometry(s); }

  function buildWagon(w) {
    const k0 = 19 + w * 7, b = rig[k0], body = [0x8a1f28, 0x1d5846, 0x8a1f28][w], dark = [0x54121a, 0x103a2e, 0x54121a][w], CRM = 0xecdcb4, BR_ = 0xf0c060, H = 4.05, z0 = 1.42, Q = L.rng(60 + w);
    b.box(mt.paint, 8.7, 0.2, 2.6, { y: 1.06 }, 0x231d1f); b.box(mt.paint, H * 2, 1.05, z0 * 2, { y: 1.68 }, body); b.box(mt.paint, H * 2, 0.42, z0 * 2, { y: 3.5 }, body); b.box(mt.paint, H * 2 - 0.1, 1.2, 0.1, { y: 2.7 }, 0x3a1c12);
    for (const x of [-H + 0.05, H - 0.05]) b.box(mt.paint, 0.1, 1.2, z0 * 2, { x, y: 2.7 }, body);
    const n = 6, ww = 0.92, p = (H * 2 - 0.5) / n, cell = [];
    for (const q of [-1, 1]) {
      for (let i = 0; i <= n; i++) b.box(mt.paint, i % n ? p - ww : p - ww - 0.1, 1.24, 0.08, { x: -H + 0.25 + i * p + (i === 0 ? -0.02 : i === n ? 0.02 : 0), y: 2.7, z: q * (z0 - 0.04) }, CRM);
      for (let i = 0; i < n; i++) { const x = -H + 0.25 + (i + 0.5) * p; windowAt(b, x, 2.68, q * (z0 - 0.055), q, ww, 1.16, floor(Q() * 12)); b.box(mt.paint, 0.06, 0.8, 0.03, { x: x - p / 2, y: 1.64, z: q * (z0 + 0.01) }, dark); const pw = p - 0.24; for (const y of [1.36, 1.98]) b.box(mt.brass, pw, 0.028, 0.02, { x, y, z: q * (z0 + 0.012) }, BR_); for (const e of [-1, 1]) b.box(mt.brass, 0.028, 0.62, 0.02, { x: x + e * pw / 2, y: 1.67, z: q * (z0 + 0.012) }, BR_); }
      for (const y of [2.1, 3.32, 3.66]) b.box(mt.brass, H * 2, 0.045, 0.03, { y, z: q * (z0 + 0.012) }, BR_); b.box(mt.paint, H * 2, 0.07, 0.06, { y: 1.15, z: q * (z0 + 0.01) }, dark); for (const x of [-1.05, 1.05]) b.box(mt.paint, 0.9, 0.42, 0.4, { x, y: 0.78, z: q * 0.95 }, 0x1d1b1f);
      // еловая гирлянда с огоньками под свесом крыши
      const sw = 5; for (let i = 0; i < sw; i++) { const x0 = -H + i * H * 2 / sw, m = 6; b.add(mt.paint, sheet(low ? 5 : 7, 4, (u, j) => { const t = u / (low ? 5 : 7), a = j / 4 * TAU, r = 0.062 + 0.045 * ih(u, j % 4, i); return [x0 + t * H * 2 / sw, 3.62 - 1.36 * t * (1 - t) + sin(a) * r, q * (z0 + 0.09) + cos(a) * r]; }, { flip: true }), null, 0x255a38); for (let j = 0; j < m; j++) { const t = (j + 0.5) / m, x = x0 + t * H * 2 / sw, y = 3.62 - 0.34 * 4 * t * (1 - t); b.cone(mt.paint, 0.085, 0.36, 4, { x, y, z: q * (z0 + 0.09), rz: PI / 2 + (t - 0.5) * -1.2 + (Q() - 0.5) * 0.7, rx: Q() }, new THREE.Color(0x2c6b41).multiplyScalar(0.7 + Q() * 0.7)); if (j % 2) b.add(mt.glow, new THREE.OctahedronGeometry(0.048, 0), { x, y: y - 0.03, z: q * (z0 + 0.17) }, [0xffb040, 0xff6a3a, 0xffd890][j % 3]); } b.sphere(mt.paint, 0.095, { x: x0, y: 3.64, z: q * (z0 + 0.13) }, 0xc0282c, 5, 4); }
      for (const x of [-2.6, 0, 2.6]) haloTrain.push({ car: 2 + w, x, y: 2.65, z: q * 1.75, size: 1.9, i: 0.2, color: 0xffa04a });
    }
    // крыша с фонарём-надстройкой
    const e = 0.32, R1 = (z) => 3.72 + 0.34 * (1 - (abs(z) / 1.62) ** 2.2), xe = H + e; b.add(mt.paint, loft([-xe, xe], () => [[-1.62, 3.62], [-1.62, 3.72], ...span(-1.5, 1.5, 10).map((z) => [z, R1(z)]), [1.62, 3.72], [1.62, 3.62]]), null, 0x2b2c33); b.add(mt.paint, loft([-xe, xe], () => [[-1.62, 3.62], [1.62, 3.62]], { flip: true }), null, 0x3a2a20);
    for (const q of [-1, 1]) for (const [y0, y1, c] of [[3.6, 4.06, body]]) { const pr = span(-1, 1, 8).map((t) => [t * 1.62, R1(t * 1.62)]); b.add(mt.paint, sheet(8, 1, (i, j) => [q * xe, j ? pr[i][1] : 3.62, pr[i][0]], { flip: q < 0, hard: true }), null, c); }
    b.box(mt.paint, H * 2 - 1.2, 0.34, 1.35, { y: 4.14 }, body); for (const q of [-1, 1]) for (let i = 0; i < 9; i++) b.box(mt.glow, 0.46, 0.15, 0.02, { x: (i - 4) * 0.72, y: 4.17, z: q * 0.685 }, 0xc97a34); b.box(mt.paint, H * 2 - 1, 0.07, 1.6, { y: 4.33 }, 0x2b2c33);
    roofSnow(b, -H + 0.45, H - 0.45, 0.86, (z) => 4.36, 0.34, 10 + w); for (const q of [-1, 1]) { const g = loft(span(-xe - 0.03, xe + 0.03, seg(16)), (x, i) => span(0, 1, 6).map((t) => { const z = q > 0 ? 0.72 + t * 0.96 : -1.68 + t * 0.96, u = q > 0 ? 1 - t : t, k = 0.7 + 0.6 * n3(i * 0.6 + w * 9, t * 3, q + 5); return [z, R1(min(1.6, abs(z))) + 0.27 * k * (t === 0 || t === 1 ? (u < 0.5 ? -0.25 : 0.7) : 1)]; })); b.add(mt.tsnow, g, null, 0xffffff); }
    b.cyl(mt.paint, 0.07, 0.07, 0.6, 6, { x: 2.6, y: 4.55, z: 0.5 }, 0x1d1b1f); b.cone(mt.paint, 0.16, 0.12, 6, { x: 2.6, y: 4.9, z: 0.5 }, 0x1d1b1f);
    // тамбуры: перила, ступени, дверь, фонари
    for (const q of [-1, 1]) { b.box(mt.paint, 0.05, 1.9, 0.82, { x: q * (H + 0.02), y: 2.2 }, dark); b.box(mt.glow, 0.03, 0.62, 0.5, { x: q * (H + 0.05), y: 2.72 }, 0xe79a48); for (const z of [-1.3, 1.3]) { b.box(mt.brass, 0.045, 2.5, 0.045, { x: q * 4.32, y: 2.35, z }, 0xc89a48); b.box(mt.paint, 0.5, 0.05, 0.36, { x: q * 4.18, y: 0.68, z: z * 1.02 }, 0x2a2628); } for (const z of [-0.95, 0.95]) for (const y of [1.55, 1.95]) b.box(mt.brass, 0.035, 0.035, 0.7, { x: q * 4.32, y, z }, 0xc89a48); b.box(mt.paint, 0.36, 0.12, 0.18, { x: q * 4.5, y: 0.96 }, 0x1d1b1f); }
    if (w === 2) { wreath(b, -4.36, 2.75, 0, 0.5, 0.15, -PI / 2); for (const z of [-1.15, 1.15]) { b.cyl(mt.glow, 0.09, 0.09, 0.2, 8, { x: -4.4, y: 3.25, z }, 0xff4a2a); haloTrain.push({ car: 4, x: -4.5, y: 3.25, z, size: 0.9, i: 0.5, color: 0xff4020 }); } }
    bogie(k0 + 1, [k0 + 3, k0 + 4]); bogie(k0 + 2, [k0 + 5, k0 + 6]);
  }
  function windowAt(b, x, y, z, q, w, h, cell) { // окно с полуциркульным верхом: рисованный интерьер и рама
    const hw = w / 2 - 0.04, sp = h / 2 - 0.3, n = 8, pts = [[-hw, -h / 2], [hw, -h / 2]]; for (let i = 0; i <= n; i++) { const a = PI * i / n; pts.push([cos(a) * hw, sp + sin(a) * 0.3]); }
    const sh = new THREE.Shape(pts.map(([a, c]) => new THREE.Vector2(a, c))), g = new THREE.ShapeGeometry(sh), p = g.attributes.position, uv = g.attributes.uv, cx = cell % 6, cy = floor(cell / 6); for (let i = 0; i < p.count; i++) uv.setXY(i, (cx + 0.5 + p.getX(i) / w * 0.94) * 160 / 1024, 1 - (cy + 0.5 - p.getY(i) / h * 0.96) * 256 / 640);
    b.add(mt.pane, g, { x, y, z, ry: q > 0 ? 0 : PI }, 0xffffff); const cr = (x0, x1, a) => b.box(mt.paint, x1, a, 0.07, { x, y: x0, z: z + q * 0.03 }, 0x4a1a14);
    cr(y - h / 2 - 0.03, w + 0.08, 0.07); for (const e of [-1, 1]) b.box(mt.paint, 0.06, h - 0.3, 0.07, { x: x + e * (hw + 0.02), y: y - 0.15, z: z + q * 0.03 }, 0x4a1a14); for (let i = 0; i < 6; i++) { const a0 = PI * i / 6, a1 = PI * (i + 1) / 6, xa = cos(a0) * hw, xb = cos(a1) * hw, ya = sin(a0) * 0.3, yb = sin(a1) * 0.3; b.box(mt.paint, hypot(xb - xa, yb - ya) + 0.03, 0.06, 0.07, { x: x + (xa + xb) / 2, y: y + sp + (ya + yb) / 2 + 0.02, z: z + q * 0.03, rz: Math.atan2(ya - yb, xa - xb) }, 0x4a1a14); } b.box(mt.paint, w - 0.06, 0.035, 0.04, { x, y: y + sp - 0.02, z: z + q * 0.02 }, 0x4a1a14);
    b.add(mt.tsnow, loaf(w * 0.9, 0.07, 0.12, x + q, 4, 4), { x, y: y - h / 2 + 0.0, z: z + q * 0.08 }, 0xffffff);
  }
  function buildArm() { const b = rig[SEMB]; b.box(mt.paint, 0.07, 0.36, 1.9, { z: 1.05 }, 0xc02a26); b.box(mt.paint, 0.08, 0.36, 0.28, { z: 1.55 }, 0xf0e8d8); b.box(mt.paint, 0.07, 0.5, 0.3, { z: -0.3 }, 0x24262c); b.cyl(mt.brass, 0.09, 0.09, 0.2, 8, { rz: PI / 2 }, 0xe6bb5a); b.add(mt.tsnow, loaf(0.12, 0.1, 1.7, 2, 2, 6), { y: 0.17, z: 1.05 }, 0xffffff); }

  // ---------- ореолы: неподвижные + едущие с поездом ----------
  const semM = frame(SEM.s, SEM.v, -0.8 + SEM.h - 0.55), iGreen = addHalo(semM, 0.15, -0.1, -0.35, 0x58ffa8, 0.8, 0.6), iRed = addHalo(semM, 0.15, 0.3, -0.35, 0xff3a28, 0.8, 0.7), iTrain = halos.length; for (const h of haloTrain) halos.push({ x: 0, y: 0, z: 0, ...h });
  const halo = kit.makeHalos(halos), aP = halo.geometry.attributes.aP; aP.setUsage(THREE.DynamicDrawUsage); halo.material.uniforms.uFlicker.value = 0.04; halo.userData.noSnow = true; townScene.add(halo);

  // ================= луч фары =================
  const beam = (() => {
    const g = new THREE.PlaneGeometry(1, 2, 14, 2).translate(0.5, 0, 0), m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, ...kit.ADD, uniforms: { uA: { value: new THREE.Vector3() }, uD: { value: new THREE.Vector3() }, uC: { value: new THREE.Vector3() }, uTime: kit.U.uTime, uLen: { value: 17 }, uNoise: { value: null } },
      vertexShader: `uniform vec3 uA,uD,uC; uniform float uLen; varying vec2 q; varying float vK; varying vec3 w; void main(){ q=vec2(position.x,position.y); w=uA+uD*(position.x*uLen); vec3 v=normalize(uC-w); vec3 s=cross(uD,v); float l=length(s); s/=max(l,.001); vK=l; w+=s*position.y*(.24+position.x*2.7); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
      fragmentShader: `uniform sampler2D uNoise; uniform float uTime; varying vec2 q; varying float vK; varying vec3 w; void main(){ float r=abs(q.y), x=q.x; float a=exp(-r*r*4.5)*max(1.-r,0.)*pow(max(1.-x,0.),1.7)*(.35+.65/(1.+x*9.))*smoothstep(0.,.02,x); float n=texture2D(uNoise,w.xy*.09+w.zz*.07-uTime*.03).r; a*=.55+.9*n; gl_FragColor=vec4(vec3(1.,.76,.44)*a*.62*(.45+.55*vK),0.); }` });
    const k = new THREE.Mesh(g, m); k.frustumCulled = false; k.renderOrder = 18; k.userData.noSnow = true; townScene.add(k); return k;
  })();

  // ================= пар =================
  const CH = { dt: STEEL.r * TS * PI / 2 / SPEED, life: 4.2, per: low ? 1 : 2 }; // четыре выхлопа на оборот ведущих колёс
  const STM = (() => {
    const max_ = low ? 96 : 176, g = new THREE.InstancedBufferGeometry(), pl = new THREE.PlaneGeometry(2, 2); g.index = pl.index; g.setAttribute('position', pl.attributes.position); const A = new THREE.InstancedBufferAttribute(new Float32Array(max_ * 4), 4), B = new THREE.InstancedBufferAttribute(new Float32Array(max_ * 4), 4); A.setUsage(THREE.DynamicDrawUsage); B.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aA', A); g.setAttribute('aB', B);
    const N = 128, d = new Uint8Array(N * N * 4), vn = (x, y, p, s) => { const i = floor(x), j = floor(y); let a = x - i, b = y - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); const h = (I, J) => ih(I % p, J % p, s); return lerp(lerp(h(i, j), h(i + 1, j), a), lerp(h(i, j + 1), h(i + 1, j + 1), a), b); };
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let v = 0, a = 0.5; for (let o = 0; o < 4; o++) { const p = 5 * 2 ** o, q = vn(x / N * p, y / N * p, p, o + 3); v += a * (1 - abs(q * 2 - 1)) * 0.6 + a * q * 0.4; a *= 0.5; } const c = clamp(v * 1.12, 0, 1) * 255; d.set([c, c, c, 255], (y * N + x) * 4); }
    const nt = new THREE.DataTexture(d, N, N); nt.wrapS = nt.wrapT = THREE.RepeatWrapping; nt.minFilter = THREE.LinearMipmapLinearFilter; nt.magFilter = THREE.LinearFilter; nt.generateMipmaps = true; nt.needsUpdate = true; beam.material.uniforms.uNoise.value = nt;
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uNoise: { value: nt }, uLampMap: kit.U.uLampMap, uFwP: { value: pipe.fwP }, uFwC: { value: pipe.fwC }, uCamW: kit.U.uCamW, uFogD: kit.U.uFogD, uFogCol: kit.U.uFogCol, uHp: TU.uHp, uHd: TU.uHd },
      vertexShader: `attribute vec4 aA,aB; uniform sampler2D uLampMap; uniform vec4 uFwP[4]; uniform vec3 uFwC[4]; uniform vec3 uCamW,uHp,uHd; varying vec2 q; varying vec4 k; varying vec3 vL,vW,vU,vM; varying float vD;
        void main(){ q=position.xy; k=aB; vec3 P=aA.xyz; vec4 v=viewMatrix*vec4(P,1.); vD=-v.z; k.x*=smoothstep(.6,5.,vD); v.xy+=position.xy*aA.w; gl_Position=projectionMatrix*v;
          vU=(viewMatrix*vec4(0.,1.,0.,0.)).xyz; vM=(viewMatrix*vec4(normalize(vec3(-46.,88.,-40.)),0.)).xyz; vL=vec3(0.); for(int i=0;i<4;i++){ vec3 D=uFwP[i].xyz-P; vL+=uFwC[i]/(1.+dot(D,D)*.0024); }
          vec3 lm=textureLod(uLampMap,P.xz/144.+.5,0.).rgb; vW=vec3(1.,.60,.30)*aB.z+lm*.32*exp(-max(P.y-5.,0.)/6.); vec3 h=P-uHp; float l=length(h); vW+=vec3(1.,.72,.4)*1.6*smoothstep(.8,.99,dot(h/max(l,.01),uHd))/(1.+l*l*.03); }`,
      fragmentShader: `uniform sampler2D uNoise; uniform float uFogD; uniform vec3 uFogCol; varying vec2 q; varying vec4 k; varying vec3 vL,vW,vU,vM; varying float vD;
        void main(){ float r2=dot(q,q); if(r2>1.) discard; float c=cos(k.y*6.28), s=sin(k.y*6.28); vec2 u=mat2(c,-s,s,c)*q*(.17+.05*fract(k.y*7.))+vec2(k.y*3.7,k.y*9.1)+k.w*.012; float n=texture2D(uNoise,u).r*.68+texture2D(uNoise,u*2.7+.31).r*.32;
          float rr=sqrt(r2), d=1.-rr; float den=smoothstep(.02,.62,d*1.15+(n-.52)*1.25*smoothstep(0.,.35,d+.1)); float a=den*k.x; if(a<.004) discard;
          vec2 g=vec2(texture2D(uNoise,u+vec2(.02,0.)).r,texture2D(uNoise,u+vec2(0.,.02)).r)-texture2D(uNoise,u).r; g=mat2(c,s,-s,c)*g; vec3 N=normalize(vec3(q*1.05-g*3.2,sqrt(max(0.,1.-r2))*.75+.12));
          float up=dot(N,vU), mo=max(dot(N,vM)*.6+.4,0.); vec3 col=vec3(.115,.150,.235)*(.75+.35*up)+vec3(.36,.455,.66)*mo*mo*1.1+vW*smoothstep(.6,-.8,up)*.85+vW*.10+vL*(.5+.5*mo);
          col*=.72+.5*n; float f=(1.-exp(-vD*uFogD)); col=mix(col,uFogCol,f*.8); gl_FragColor=vec4(col,a); }` });
    const k = new THREE.Mesh(g, m); k.frustumCulled = false; k.renderOrder = 22; k.userData.noSnow = true; townScene.add(k); return { mesh: k, g, A, B, max: max_, list: [] };
  })();

  // ================= движение =================
  const sAt = (t) => S_MID + SPEED * (t - T_MID), LAP = LEN / SPEED;
  const O = Array.from({ length: 5 }, () => new THREE.Matrix4()), Tm = new THREE.Matrix4(), Rm = new THREE.Matrix4(), pa = {}, pb = {}, vv = new THREE.Vector3(), F = new THREE.Vector3(), U_ = new THREE.Vector3(), R_ = new THREE.Vector3();
  function pose(m, s, a, b, roll = 0, bob = 0) { // жёсткое тело на двух точках кривой
    at(s + a * TS, pa); at(s + b * TS, pb); F.set(pa.x - pb.x, pa.y - pb.y, pa.z - pb.z).normalize(); R_.crossVectors(F, UP).normalize(); U_.crossVectors(R_, F); if (roll) { U_.addScaledVector(R_, roll).normalize(); R_.crossVectors(F, U_).normalize(); }
    const c = (a + b) / 2 * TS; return m.makeBasis(F.clone().multiplyScalar(TS), U_.multiplyScalar(TS), R_.multiplyScalar(TS)).setPosition((pa.x + pb.x) / 2 - F.x * c, (pa.y + pb.y) / 2 - F.y * c + bob, (pa.z + pb.z) / 2 - F.z * c);
  }
  const axle = (k, base, x, r, s) => bones[k].matrixWorld.copy(base).multiply(Tm.makeTranslation(x, r, 0)).multiply(Rm.makeRotationZ(-((s / (r * TS)) % TAU)));
  const tmpB = new THREE.Matrix4(), base0 = new THREE.Matrix4();
  function update(st) {
    if (st.world !== 'town') return; // в мире обсерватории железной дороги не видно
    const t = st.t, s = sAt(t), C = STEEL;
    // паровоз: кузов чуть дышит, экипаж — строго по рельсам
    pose(base0, s, CARS[0].a, CARS[0].b); pose(O[0], s, CARS[0].a, CARS[0].b, 0.006 * sin(s * 1.1), 0.012 * sin(s * 2.17)); bones[0].matrixWorld.copy(O[0]);
    pose(bones[1].matrixWorld, s + 3 * TS, 0.65, -0.65); axle(2, base0, C.xF, C.r, s); axle(3, base0, C.xR, C.r, s); axle(4, bones[1].matrixWorld, 0.65, 0.46, s); axle(5, bones[1].matrixWorld, -0.65, 0.46, s);
    const ph = (s / (C.r * TS)) % TAU; for (let i = 0; i < 2; i++) { const a = (i ? PI / 2 : 0) - ph, px = C.xF + C.crank * cos(a), py = C.r + C.crank * sin(a), dy = C.r - py, cx = px + sqrt(C.rod * C.rod - dy * dy); bones[6 + i].matrixWorld.copy(base0).multiply(Tm.makeTranslation(px, py, 0)); bones[8 + i].matrixWorld.copy(bones[6 + i].matrixWorld).multiply(Rm.makeRotationZ(Math.atan2(dy, cx - px))); bones[10 + i].matrixWorld.copy(base0).multiply(Tm.makeTranslation(cx, C.r, 0)); }
    for (let c = 1; c < 5; c++) {
      const { dx, a, b } = CARS[c], sc = s + dx * TS, k = c === 1 ? 12 : 19 + (c - 2) * 7; pose(O[c], sc, a, b, 0.009 * sin(s * 0.62 + c * 1.9), 0.014 * sin(s * 1.31 + c * 2.3)); bones[k].matrixWorld.copy(O[c]);
      [a, b].forEach((x, i) => { const B = pose(bones[k + 1 + i].matrixWorld, sc + x * TS, 0.75, -0.75); axle(k + 3 + i * 2, B, 0.75, WR, s); axle(k + 4 + i * 2, B, -0.75, WR, s); });
      const V4 = TU.uTr.value[c - 1]; vv.set(0, 2.55, 0).applyMatrix4(O[c]); V4.set(vv.x, vv.y, vv.z, c === 1 ? 0.6 : 3.6 * TS); if (c === 1) { vv.set(3.6, 2.6, 0).applyMatrix4(O[c]); V4.set(vv.x, vv.y, vv.z, 0.8); } TU.uTd.value[c - 1].setFromMatrixColumn(O[c], 0);
    }
    TU.uHp.value.set(4.4, 3.56, 0).applyMatrix4(O[0]); TU.uHd.value.setFromMatrixColumn(O[0], 0); TU.uHd.value.y -= 0.09; TU.uHd.value.normalize();
    // семафор: открыт перед поездом, закрывается за хвостом
    const rel = mod(SEM.s - s + 70) - 70, open = rel > 0 ? 1 - smooth(120, 150, rel) : 1 - smooth(-44, -52, rel); bones[SEMB].matrixWorld.copy(semM).multiply(Tm.makeTranslation(0.16, 0, 0)).multiply(Rm.makeRotationX(PI + (0.82 * open))); halo.userData.setIntensity(iGreen, open > 0.5 ? 1 : 0); halo.userData.setIntensity(iRed, open > 0.5 ? 0 : 1);
    skel.update(); vv.set(0, 2, 0).applyMatrix4(O[2]); bs.center.copy(vv);
    haloTrain.forEach((h, i) => { vv.set(h.x, h.y, h.z).applyMatrix4(O[h.car]); aP.setXYZ(iTrain + i, vv.x, vv.y, vv.z); }); aP.needsUpdate = true;
    const bu = beam.material.uniforms; bu.uA.value.copy(TU.uHp.value); bu.uD.value.copy(TU.uHd.value); bu.uC.value.copy(st.cam.position);
    steam(t, st.cam.position);
  }

  // Клуб k родился в момент t_k там, где тогда была труба; дальше живёт сам по себе в мировых координатах.
  const pq = {};
  function steam(t, eye) {
    const l = STM.list; l.length = 0; const inT = (s) => { const m = mod(s); return m > TUN.s0 - 0.5 && m < TUN.s1 + 0.3; };
    const put = (x, y, z, r, a, seed, warm, age) => { if (a > 0.004 && l.length < STM.max) l.push([x, y, z, r, a, seed, warm, age, (x - eye.x) ** 2 + (y - eye.y) ** 2 + (z - eye.z) ** 2]); };
    const t0 = T_MID - S_MID / SPEED, k1 = floor((t - t0) / CH.dt), nK = floor(CH.life / CH.dt);
    for (let k = k1; k > k1 - nK; k--) { // выхлоп из трубы
      const tk = t0 + k * CH.dt, a = t - tk, sk = sAt(tk) + 3.35 * TS; if (inT(sk)) continue; const o = at(sk, pq), q = ((k % 4096) + 4096) % 4096;
      for (let j = 0; j < CH.per; j++) { const e = L.hash(q * 2 + j), f = L.hash(q * 3.7 + j * 11 + 0.5), g = L.hash(q * 5.3 + j * 7 + 0.9), run = SPEED / 3.2 * (1 - exp(-3.2 * a)), up = (2.5 + 1.3 * e) / 2.4 * (1 - exp(-2.4 * a)) + 0.24 * a, sd = (f - 0.5) * (0.3 + 1.5 * a), dr = (g - 0.5) * (0.3 + 1.2 * a);
        const r = 0.34 + (1.35 + 0.8 * f) * (1 - exp(-1.25 * a)) + 0.24 * a; put(o.x + o.tx * (run + dr) - o.tz * sd - 0.85 * a * a * 0.5 - 0.3 * a, o.y + 4.95 * TS + up + (g - 0.5) * 0.5 * a, o.z + o.tz * (run + dr) + o.tx * sd + 0.12 * a, r, (0.86 * exp(-a * 0.62) * (1 - smooth(CH.life * 0.55, CH.life, a))) * smooth(0, 0.05, a), e + j * 0.37, 0.42 * exp(-a * 4.5) + 0.07 * exp(-a * 0.9), a); }
    }
    { const T = 0.075, n = floor(0.95 / T), q0 = floor(t / T); for (let k = q0; k > q0 - n; k--) for (const q of [-1, 1]) { const tk = k * T, a = t - tk, sk = sAt(tk) + 3.5 * TS; if (inT(sk)) continue; const o = at(sk, pq), e = L.hash(((k % 4096) + 4096) % 4096 * 1.7 + q), v = q * (1.6 + 1.5 * (1 - exp(-3 * a)) * (0.7 + 0.6 * e)), run = 13 / 5 * (1 - exp(-5 * a)); put(o.x + o.tx * run - o.tz * v, o.y + 0.72 + 0.7 * a * a + 0.25 * e, o.z + o.tz * run + o.tx * v, 0.18 + 1.0 * (1 - exp(-2 * a)), 0.42 * (1 - a / 0.95) * (0.5 + 0.5 * e), e, 0.10, a); } }
    { const tw = t - 4.96, lap = floor(tw / LAP); for (const L0 of [lap, lap - 1]) { const T = 0.034, a0 = tw - L0 * LAP; if (a0 < 0 || a0 > 1.9) continue; const n = floor(min(a0, 0.78) / T); for (let k = 0; k <= n; k++) { const a = a0 - k * T; if (a > 1.1 || a < 0) continue; const o = at(sAt(t - a) - 1.42 * TS, pq), e = L.hash(k * 1.31 + 7), run = 13 / 4 * (1 - exp(-4 * a)); put(o.x + o.tx * run - (e - 0.5) * a, o.y + 3.95 * TS + 9 / 4.2 * (1 - exp(-4.2 * a)) + 0.3 * a, o.z + o.tz * run + (e - 0.5) * a, 0.09 + 0.85 * (1 - exp(-2.2 * a)), 0.72 * (1 - a / 1.1) ** 1.3, e, 0.05, a); } } }
    { const T = 0.42, n = low ? 7 : 13, q0 = floor(t / T); for (let k = q0; k > q0 - n; k--) { const a = t - k * T, e = L.hash(((k % 4096) + 4096) % 4096 * 2.3 + 3), u = a / (n * T); put(hutTop.x + (0.35 * a + 0.12 * a * a) * 0.5 + 0.25 * sin(k * 1.7) * a * 0.4, hutTop.y + 0.85 * a, hutTop.z - 0.14 * a + 0.2 * cos(k * 2.1) * a * 0.4, 0.2 + 0.26 * a, 0.36 * (1 - u) ** 1.4 * smooth(0, 0.3, a), e, 0.12 * exp(-a), a); } }
    l.sort((a, b) => b[8] - a[8]); const { A, B } = STM; for (let i = 0; i < l.length; i++) { const p = l[i]; A.array.set([p[0], p[1], p[2], p[3]], i * 4); B.array.set([p[4], p[5], p[6], p[7]], i * 4); } STM.g.instanceCount = l.length; A.needsUpdate = B.needsUpdate = true;
  }
  const hutTop = new THREE.Vector3(-0.95, 5.45, -0.55).applyMatrix4(frame(58.5, 6.3, 0.9, PI, true));

  // положение паровоза для звука и камеры: точка над серединой котла
  function trainPos(t, out = new THREE.Vector3()) { const o = at(sAt(t), {}); return out.set(o.x, o.y + 2.4, o.z); }
  const trainInTunnel = (t) => inTunnel(mod(sAt(t)));
  return { update, trainPos, trainInTunnel, trainSpeed: SPEED, trainLap: LAP, whistleAt: [4.96, 5.74], chuffDt: CH.dt };
}

const cylX = (b, m, r0, r1, len, n, x, y, z, c) => b.cyl(m, r0, r1, len, n, { x, y, z, rz: -PI / 2 }, c); // цилиндр вдоль x, r0 — передний

// ================= текстуры =================
function stoneTextures({ THREE: _T, layout: L, quality }) { // тёсаный камень 8×8 м: цвет и рельеф
  const N = quality.detail < 0.7 ? 512 : 1024, mk = () => { const c = document.createElement('canvas'); c.width = c.height = N; return c; }, a = mk(), b = mk(), A = a.getContext('2d'), B = b.getContext('2d'), R = L.rng(404), k = N / 1024;
  A.fillStyle = '#7d7973'; A.fillRect(0, 0, N, N); B.fillStyle = '#2a2a2a'; B.fillRect(0, 0, N, N); const rows = 16, pal = [[186, 182, 176], [168, 166, 165], [198, 190, 178], [156, 156, 160], [184, 172, 158], [174, 174, 176]];
  for (let r = 0; r < rows; r++) { const h = N / rows; let x = -R() * 90 * k; const x0 = x; while (x < N + x0 - 40 * k) { let w = (70 + R() * 95) * k; if (N + x0 - x - w < 60 * k) w = N + x0 - x; const c = pal[floor(R() * pal.length)], m = 0.86 + R() * 0.26, g = 2.4 * k, y = r * h, rad = 7 * k;
    for (const ox of [0, N]) { const X = x + ox, path = (q) => { q.beginPath(); q.roundRect(X + g, y + g, w - 2 * g, h - 2 * g, rad); }; path(A); const gr = A.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, `rgb(${c.map((v) => min(255, v * m * 1.12) | 0)})`); gr.addColorStop(1, `rgb(${c.map((v) => v * m * 0.88 | 0)})`); A.fillStyle = gr; A.fill();
      const bg = B.createLinearGradient(X, y, X + w, y + h), t = 150 + ((c[0] * 7 + c[2]) % 60); bg.addColorStop(0, `rgb(${t + 25},${t + 25},${t + 25})`); bg.addColorStop(1, `rgb(${t - 15},${t - 15},${t - 15})`); path(B); B.fillStyle = bg; B.fill(); } x += w; } }
  for (let i = 0; i < 9000; i++) { const x = R() * N, y = R() * N, s = (0.8 + R() * R() * 7) * k, d = R() < 0.55; A.fillStyle = d ? `rgba(30,26,24,${0.05 + R() * 0.16})` : `rgba(235,226,210,${0.04 + R() * 0.12})`; A.beginPath(); A.ellipse(x, y, s, s * (0.4 + R() * 0.6), R() * 3, 0, TAU); A.fill(); B.fillStyle = d ? `rgba(0,0,0,${0.10 + R() * 0.2})` : `rgba(255,255,255,${0.05 + R() * 0.12})`; B.beginPath(); B.ellipse(x, y, s, s * 0.7, 0, 0, TAU); B.fill(); }
  const fin = (c, srgb) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; }; return { map: fin(a, true), bump: fin(b, false) };
}
function windowAtlas({ layout: L }) { // 12 окон вагонов: тёплое купе, занавески, силуэты пассажиров
  const c = document.createElement('canvas'); c.width = 1024; c.height = 640; const g = c.getContext('2d'), R = L.rng(12); g.fillStyle = '#fff'; g.fillRect(0, 0, 1024, 640); g.fillStyle = '#12392d'; g.fillRect(0, 512, 1024, 128); g.strokeStyle = '#d9b45c'; g.lineWidth = 5; g.strokeRect(14, 524, 996, 104); g.fillStyle = '#f3d894'; g.font = 'bold 74px Georgia, "Times New Roman", serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('ЗИМНЯЯ СКАЗКА', 512, 579, 940);
  for (let i = 0; i < 12; i++) {
    const X = (i % 6) * 160, Y0 = floor(i / 6) * 256, W = 160, H = 256; g.save(); g.beginPath(); g.rect(X, Y0, W, H); g.clip(); g.translate(X, Y0);
    let q = g.createLinearGradient(0, 0, 0, H); q.addColorStop(0, '#f2a951'); q.addColorStop(0.35, '#ffc673'); q.addColorStop(0.75, '#d98a3c'); q.addColorStop(1, '#8a4a20'); g.fillStyle = q; g.fillRect(0, 0, W, H);
    g.fillStyle = '#7c3a1c'; g.globalAlpha = 0.5; g.fillRect(0, 150, W, 8); g.globalAlpha = 1; g.fillStyle = '#3a4468'; g.globalAlpha = 0.55; g.beginPath(); g.roundRect(44, 62, 72, 80, 12); g.fill(); g.globalAlpha = 1; g.strokeStyle = '#a86430'; g.lineWidth = 5; g.stroke(); // окно напротив
    const lx = 30 + R() * 100; q = g.createRadialGradient(lx, 36, 2, lx, 36, 110); q.addColorStop(0, 'rgba(255,246,214,1)'); q.addColorStop(0.18, 'rgba(255,226,160,.85)'); q.addColorStop(1, 'rgba(255,190,100,0)'); g.fillStyle = q; g.fillRect(0, 0, W, H);
    const dark = '#4a2012', fig = (x, k, hat) => { const y = 256, hy = y - 128 * k; g.shadowColor = 'rgba(90,36,14,.9)'; g.shadowBlur = 9; g.fillStyle = dark; g.beginPath(); g.moveTo(x - 46 * k, y + 5); g.quadraticCurveTo(x - 46 * k, y - 78 * k, x - 14 * k, y - 88 * k); g.lineTo(x + 14 * k, y - 88 * k); g.quadraticCurveTo(x + 46 * k, y - 78 * k, x + 46 * k, y + 5); g.fill(); g.beginPath(); g.ellipse(x, hy + 10 * k, 21 * k, 26 * k, 0, 0, TAU); g.fill();
      if (hat === 0) { g.fillStyle = '#6a1a18'; g.beginPath(); g.ellipse(x, hy - 4 * k, 23 * k, 18 * k, 0, PI, 0); g.fill(); g.fillStyle = '#c9a888'; g.beginPath(); g.arc(x, hy - 26 * k, 8 * k, 0, TAU); g.fill(); g.fillRect(x - 24 * k, hy - 8 * k, 48 * k, 8 * k); } else if (hat === 1) { g.fillRect(x - 32 * k, hy - 10 * k, 64 * k, 6 * k); g.fillRect(x - 19 * k, hy - 42 * k, 38 * k, 34 * k); } else if (hat === 2) { g.beginPath(); g.arc(x + 12 * k, hy - 20 * k, 12 * k, 0, TAU); g.fill(); } else if (hat === 3) { g.beginPath(); g.arc(x - 16 * k, hy - 12 * k, 9 * k, 0, TAU); g.arc(x + 16 * k, hy - 12 * k, 9 * k, 0, TAU); g.fill(); }
      q = g.createLinearGradient(x - 40 * k, 0, x + 40 * k, 0); q.addColorStop(lx < x ? 0 : 1, 'rgba(255,180,90,.45)'); q.addColorStop(0.5, 'rgba(255,180,90,0)'); g.shadowBlur = 0; g.fillStyle = q; g.beginPath(); g.ellipse(x, hy + 10 * k, 21 * k, 26 * k, 0, 0, TAU); g.fill(); };
    const kind = i % 6; if (kind === 0) { fig(56, 1.0, 1); fig(112, 0.9, 2); } else if (kind === 1) fig(84, 1.05, 0); else if (kind === 2) { fig(52, 0.95, 2); fig(110, 0.68, 0); } else if (kind === 3) { fig(94, 0.72, 3); g.strokeStyle = dark; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.moveTo(66, 208); g.quadraticCurveTo(46, 180, 52, 150); g.stroke(); } else if (kind === 4) { fig(80, 1.0, 1); } else { g.fillStyle = dark; g.fillRect(60, 196, 50, 60); g.fillStyle = '#ffe9b8'; g.beginPath(); g.moveTo(64, 196); g.lineTo(106, 196); g.lineTo(98, 160); g.lineTo(72, 160); g.fill(); }
    for (const s of [-1, 1]) { const x0 = s < 0 ? 0 : W; q = g.createLinearGradient(x0, 0, x0 - s * 40, 0); q.addColorStop(0, '#6e1518'); q.addColorStop(0.5, '#a8322a'); q.addColorStop(1, '#7c1c1c'); g.fillStyle = q; g.beginPath(); g.moveTo(x0, 0); g.lineTo(x0 - s * 60, 0); g.quadraticCurveTo(x0 - s * 46, 90, x0 - s * 17, 150); g.lineTo(x0 - s * 24, 256); g.lineTo(x0, 256); g.fill(); }
    q = g.createLinearGradient(0, 200, 0, 256); q.addColorStop(0, 'rgba(210,226,255,0)'); q.addColorStop(1, 'rgba(210,226,255,.42)'); g.fillStyle = q; g.fillRect(0, 200, W, 56); g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
