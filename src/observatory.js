// Финал внутри шара: горная обсерватория в Троодосе, двое на смотровой площадке, приглашение, сложенное из звёзд.
// Всё — чистые функции S.t. Высоты: площадка с парой y≈20.8, плато обсерватории y=25, камера эпилога y≈19.5–24.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, hash, smooth, clamp, lerp } from './layout.js';
import { buildTerrain } from './terrain.js';
import { cameraAt, T } from './timeline.js';
import { ADD } from './kit.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2;
const DECK_Y = 20.5, PLAT_Y = 25; // смотровая площадка и плато
const DECK = { x: -2.6, z: 30.4, hx: 5.6, hz: 4.3, r: 2 }; // скруглённый прямоугольник площадки
const DOME = { x: 14, z: -17, y: 31, r: 10.5, w: 2.05 }, DOME2 = { x: -25, z: -13.5, y: 29.9, r: 5.9 };

// ---------- рельеф ----------
function noise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi, u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf), h = (a, b) => hash(a * 1.91 + b * 43.7 + 5.3);
  return lerp(lerp(h(xi, zi), h(xi + 1, zi), u), lerp(h(xi, zi + 1), h(xi + 1, zi + 1), u), v);
}
const ridged = (x, z) => { let s = 0, a = 0.55, f = 1; for (let i = 0; i < 4; i++) { s += a * (1 - Math.abs(noise(x * f + i * 7.7, z * f - i * 3.1) * 2 - 1)); a *= 0.5; f *= 2.07; } return s; };
const smax = (a, b, k) => { const h = clamp(0.5 + (a - b) / (2 * k)); return lerp(b, a, h) + k * h * (1 - h); };
function seg2(x, z, ax, az, bx, bz) { const dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)); return { d: Math.hypot(x - ax - dx * t, z - az - dz * t), t }; }
function polyline(points, n) { // сглаженная дорожка: ближайшая точка, высота, точка по доле длины
  const c = new THREE.CatmullRomCurve3(points.map((p) => V(p[0], p[2], p[1])), false, 'centripetal'), P = c.getSpacedPoints(n);
  return { c, P, near(x, z) { let bd = 1e9, bi = 0; for (let i = 0; i <= n; i++) { const d = (P[i].x - x) ** 2 + (P[i].z - z) ** 2; if (d < bd) { bd = d; bi = i; } } return { d: Math.sqrt(bd), y: P[bi].y, u: bi / n }; } };
}
const PATH_UP = polyline([[-0.9, 26.4, DECK_Y], [1.4, 18.5, 21.7], [-1.4, 11, 22.9], [1.2, 4, 24.2], [4.6, -3.2, PLAT_Y]], 60);
const STAIRS = { a: V(1.35, DECK_Y, 34.75), b: V(1.85, 19.2, 36.7), n: 5 }; // от площадки к тропе
const PATH_DN = polyline([[1.95, 36.9, 19.1], [1.6, 40.4, 17.4], [-1.4, 46, 14.6], [-7.5, 52, 10], [-5, 59, 4.6], [-1, 65.4, 1.6]], 70);
const ROAD = polyline([[-62, 18, 2], [-46, 13, 6], [-33, 10.5, 9.4], [-25.6, 8.6, 11.4], [-25.4, 5.4, 12.6], [-33, 3.2, 14.4], [-40.5, 0.6, 16.6], [-41, -3.2, 17.8], [-35, -4.6, 20], [-28.6, -4.2, 22.8], [-24, -3.4, 24.6], [-17, -2.6, PLAT_Y]], 150);
const PEAKS = [[-46, -36, 47, 32, 0.4], [-19, -57, 33, 25, 1.9], [46, -38, 45, 31, 2.7], [22, -58, 35, 24, 4.1], [-60, -6, 15, 18, 0], [-52, 36, 9, 20, 1], [50, 34, 8, 20, 2]]; // x, z, высота, радиус подошвы, поворот отрогов
const VILLAGE = { x: 45, z: -14, y: 8 };
export const deckDist = (x, z) => { const qx = Math.abs(x - DECK.x) - DECK.hx + DECK.r, qz = Math.abs(z - DECK.z) - DECK.hz + DECK.r; return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - DECK.r; };
function obsHeight(x, z) {
  const r = Math.hypot(x, z), rg = ridged(x * 0.045 + 3, z * 0.045 + 8);
  let h = 0.6 + (noise(x * 0.06, z * 0.06) - 0.5) * 2.6 + smooth(46, 64, r) * 1.2;
  const a = seg2(x, z, -3, 35.5, -1, -14).d, e = Math.hypot((x + 1) / 38, (z + 15) / 27);
  h += smax(18.2 * Math.exp(-((a / 17) ** 2)), 25.5 * Math.exp(-Math.pow(e, 2.7) * 1.05), 4); // хребет и массив
  for (const [px, pz, Hp, s, ph] of PEAKS) { const dx = x - px, dz = z - pz, d = Math.hypot(dx, dz) / s; if (d < 1.2) { const an = Math.atan2(dz, dx), sp = 0.5 + 0.5 * Math.cos(an * 5 + ph + 2.4 * noise(x * 0.07 + 5, z * 0.07)); h = smax(h, Hp * Math.pow(Math.max(0, 1 - d * (1.12 - 0.34 * sp)), 1.12) * (0.82 + 0.36 * (ridged(x * 0.075 + ph, z * 0.075) - 0.5)), 2.5); } }
  const E = Math.hypot((x + 1) / 35, (z + 15) / 14.5), flat = smooth(1.62, 1.0, E), dd = deckDist(x, z);
  h += (rg - 0.55) * 5 * (1 - flat) * smooth(0, 8, dd) * smooth(2, 12, h) + (noise(x * 0.31, z * 0.31) - 0.5) * 0.7;
  const v = Math.hypot(x - VILLAGE.x, z - VILLAGE.z); h = lerp(h, VILLAGE.y + (noise(x * 0.12, z * 0.12) - 0.5) * 4, smooth(16, 8, v));
  { const bk = smooth(-14, -34, z); h = lerp(h, 1.4, smooth(lerp(57, 61, bk), 65.4, r) * lerp(0.94, 0.45, bk)); }
  h = lerp(h, PLAT_Y, flat);
  if (a < 26) { const p = PATH_UP.near(x, z); h = lerp(h, p.y - 0.08 + smooth(0.6, 1.7, p.d) * 0.3, smooth(11, 2, p.d)); const q = PATH_DN.near(x, z); h = lerp(h, q.y - 0.12 + smooth(0.6, 1.6, q.d) * 0.3, smooth(4.5, 1.5, q.d) * smooth(0, 1.5, dd)); }
  if (x < -12) { const q = ROAD.near(x, z); h = lerp(h, q.y - 0.1 + smooth(1.6, 2.6, q.d) * 0.35, smooth(5.2, 1.9, q.d)); }
  if (z > 30) h = smax(h, 19.35 - 0.44 * Math.max(0, z - 34.7) - 0.95 * Math.max(0, Math.abs(x + 2.4) - 5.8) + (noise(x * 0.5, z * 0.5) - 0.5) * 0.5, 0.8); // сугроб у подножия стенки
  if (dd < 1) h = Math.min(h, lerp(DECK_Y - 0.4, h, smooth(0, 1, dd))); // под настилом земля ниже досок
  return h;
}

// ---------- кирпичики геометрии ----------
function grid(nu, nv, f, { closeU = false, normal = null, flip = false } = {}) { // f(u,v) -> Vector3
  const pos = [], nor = [], idx = [], W = nv + 1;
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const p = f(i / nu, j / nv); pos.push(p.x, p.y, p.z); if (normal) { const n = normal(p, i / nu, j / nv); nor.push(n.x, n.y, n.z); } }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * W + j, b = a + 1, c = a + W, d = c + 1; if (flip) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  if (normal) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); else g.computeVertexNormals();
  if (closeU && !normal) { const n = g.attributes.normal; for (let j = 0; j <= nv; j++) { const a = j, b = nu * W + j, v = V(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z); } }
  return g;
}
// тело из колец: rings=[{y,x,z,rx,rz,m}], m(a) — модуляция радиуса (складки ткани)
function loft(rings, seg = 16) {
  const f = (u, v) => { const k = v * (rings.length - 1), i = Math.min(rings.length - 2, Math.floor(k)), t = k - i, A = rings[i], B = rings[i + 1], a = u * TAU, g = (n, d = 0) => lerp(A[n] ?? d, B[n] ?? d, t), m = lerp(A.m ? A.m(a) : 1, B.m ? B.m(a) : 1, t); return V(g('x') + Math.cos(a) * g('rx') * m, g('y'), g('z') + Math.sin(a) * g('rz') * m); };
  return grid(seg, rings.length - 1, f, { closeU: true, flip: true });
}
// трубка вдоль ломаной-сплайна с переменным радиусом
function tube(points, radii, seg = 8, n = 0) {
  const c = new THREE.CatmullRomCurve3(points, false, 'centripetal'), N = n || (points.length - 1) * 4, fr = c.computeFrenetFrames(N, false), P = Array.from({ length: N + 1 }, (_, i) => c.getPoint(i / N));
  const rad = (v) => { const k = v * (radii.length - 1), i = Math.min(radii.length - 2, Math.floor(k)); return lerp(radii[i], radii[i + 1], k - i); };
  return grid(seg, N, (u, v) => { const i = Math.round(v * N), a = u * TAU, r = rad(v); return P[i].clone().addScaledVector(fr.normals[i], Math.cos(a) * r).addScaledVector(fr.binormals[i], Math.sin(a) * r); }, { closeU: true });
}
const ball = (rx, ry, rz, ws = 12, hs = 8) => new THREE.SphereGeometry(1, ws, hs).scale(rx, ry, rz);
const at = (g, x, y, z, rx = 0, ry = 0, rz = 0) => g.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), V(1, 1, 1)));
// камень: куб с общими вершинами и сглаженными нормалями — выглядит обкатанным всего за 12 граней
function stone(w, h, d, R, j = 0.12) {
  const p = [], q = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]; for (const a of q) p.push(a[0] * w / 2 * (1 - R() * j), a[1] * h / 2 * (1 - R() * j), a[2] * d / 2 * (1 - R() * j));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex([0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 3, 7, 6, 3, 6, 2, 1, 2, 6, 1, 6, 5, 0, 4, 7, 0, 7, 3]); g.computeVertexNormals(); return g;
}
const mix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t);

export function create(ctx) {
  const { kit, obsScene: scene, quality, config } = ctx, det = quality.detail, U = kit.U, R = rng(1907);
  const root = new THREE.Group(); scene.add(root);

  // ---------- карта высот для тёплого света: в ядре свет фонарей гаснет выше y=4, а здесь гора — считаем от поверхности ----------
  const HN = 160, hd = new Uint16Array(HN * HN * 4), one = THREE.DataUtils.toHalfFloat(1);
  for (let j = 0; j < HN; j++) for (let i = 0; i < HN; i++) { const x = ((i + 0.5) / HN - 0.5) * 144, z = ((j + 0.5) / HN - 0.5) * 144, k = (j * HN + i) * 4; hd[k] = THREE.DataUtils.toHalfFloat(Math.hypot(x, z) > 68 ? 0 : obsHeight(x, z)); hd[k + 3] = one; }
  const hTex = new THREE.DataTexture(hd, HN, HN, THREE.RGBAFormat, THREE.HalfFloatType); hTex.minFilter = hTex.magFilter = THREE.LinearFilter; hTex.needsUpdate = true; const uObsH = { value: hTex };
  // rock — скальный рельеф на крутизне (бамп по производным), снег ложится на полочки; leaf — хвоя-карточка с заданными нормалями
  const ROCK = `vec3 kN = inverseTransformDirection(normal, viewMatrix); float kSnowY = kN.y; { vec3 sx = dFdx(vWPos), sy = dFdy(vWPos); float rim = smoothstep(62.6, 63.7, length(vWPos.xz)), st = (1. - smoothstep(.62, .88, kN.y))*(1. - rim), fw = max(length(sx), length(sy)), w2 = smoothstep(.75, .2, fw), w3 = smoothstep(.30, .07, fw); vec3 q = vWPos + 1.9*kn3(vWPos*.23); float r1 = 1. - abs(kn3(q*vec3(.33,.52,.33))*2.-1.), r2 = kn3(q*vec3(1.05,1.55,1.05)+7.), r3 = kn3(vWPos*vec3(3.4,4.6,3.4));
    float hh = st*(r1*.7 + r2*.42*w2 + r3*.22*w3) + (1.-st)*(r2*.13*w2 + r3*.014*w3); vec3 g1 = cross(sy, kN), g2 = cross(kN, sx); float dt = dot(sx, g1), ad = max(abs(dt), 1e-9); kSnowY += st*((r1-.62)*.62 + (r2-.5)*.42*w2 + (r3-.5)*.30*w3) + rim; kN = normalize(kN - clamp(sign(dt)*(dFdx(hh)*g1 + dFdy(hh)*g2)/ad, -.9, .9)*.75*smoothstep(.9, .25, fw)); normal = normalize((viewMatrix*vec4(kN,0.)).xyz); diffuseColor.rgb *= mix(1., .45 + .5*(1.-r1) + .6*r2, st); }`;
  function mat({ rock = false, leaf = false, ...opts }) {
    const m = kit.mat(opts), prev = m.onBeforeCompile, key = m.customProgramCacheKey;
    m.onBeforeCompile = (s, r) => { prev.call(m, s, r); s.uniforms.uObsH = uObsH; if (rock) s.fragmentShader = s.fragmentShader.replace('vec3 kN = inverseTransformDirection(normal, viewMatrix);', ROCK).replace('0.72, kN.y +', '0.72, kSnowY +'); if (leaf) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')); s.fragmentShader = s.fragmentShader.replace('uniform sampler2D uLampMap;', 'uniform sampler2D uLampMap; uniform sampler2D uObsH;').replace('exp(-max(vWPos.y - 4.0, 0.0) / 6.5)', 'exp(-max(vWPos.y - texture2D(uObsH, luv).r - 2.2, 0.0) / 4.0)'); };
    m.customProgramCacheKey = () => `obs:${rock}:${leaf}:${key()}`; return m;
  }
  const M = {
    ground: mat({ snow: 1, roughness: 0.92, grain: 0.2, rock: true }), plain: mat({ snow: 0, roughness: 0.8, grain: 0.25, side: THREE.DoubleSide }), gen: mat({ snow: 1, roughness: 0.82, side: THREE.DoubleSide }), white: mat({ snow: 1, roughness: 0.55, grain: 0.05 }),
    snow: mat({ isSnow: true, vertexColors: true, color: 0xffffff }), metal: mat({ roughness: 0.36, metalness: 0.75, grain: 0.05 }), glow: kit.glow({ intensity: 1, side: THREE.DoubleSide }),
  };
  const B = new kit.Builder(), halos = [], lamp = (x, z, c, i, r) => kit.addLight(x, z, c, i, r, 'obs'), H = obsHeight, SNOW = new THREE.Color(0.86, 0.9, 0.97), hdr = (r, g, b) => new THREE.Color(r, g, b);

  // ---------- камера эпилога: по ней размечаем небо в долях экрана (nx, ny ∈ −1..1), D — глубина ----------
  const CAM = { p: V(), t: V(), f: V(), r: V(), u: V(), th: 0 }; CAM.th = Math.tan(cameraAt(25.2, CAM.p, CAM.t) * Math.PI / 360); CAM.f.subVectors(CAM.t, CAM.p).normalize(); CAM.r.crossVectors(CAM.f, V(0, 1, 0)).normalize(); CAM.u.crossVectors(CAM.r, CAM.f);
  const tanV = (asp) => Math.max(CAM.th, Math.min(CAM.th * 16 / 9 * 0.58 / asp, 0.95)); // как applyFov в ядре
  function place(nx, ny, asp, D, out = V()) { const th = tanV(asp); return out.copy(CAM.p).addScaledVector(CAM.f, D).addScaledVector(CAM.r, nx * th * asp * D).addScaledVector(CAM.u, ny * th * D); }

  // ---------- земля ----------
  const rockC = (x, z) => mix(0x565c6a, 0x8d8a88, noise(x * 0.35, z * 0.35)).multiplyScalar(0.8 + 0.4 * noise(x * 1.3, z * 1.3));
  const groundGeo = buildTerrain(obsHeight, { n: Math.round(134 * Math.sqrt(det)), color: rockC });
  { const n = groundGeo.attributes.position.count, c = new Float32Array(n * 3).fill(0.86); c.set(groundGeo.attributes.color.array); groundGeo.setAttribute('color', new THREE.BufferAttribute(c, 3)); } // юбка у стекла приходит без цвета — делаем её снежной
  const ground = new THREE.Mesh(groundGeo, M.ground); ground.receiveShadow = true; ground.userData.snowy = true; root.add(ground);

  const steep = (x, z) => Math.hypot(H(x + 0.8, z) - H(x - 0.8, z), H(x, z + 0.8) - H(x, z - 0.8)) / 1.6;
  building(); deck(); paths(); village(); forest(); rocks();
  // всё неподвижное — по одному мешу на материал
  for (const m of B.build(root)) { if (m.material === M.snow || m.material === M.metal || m.material === M.plain) { m.castShadow = false; m.userData.snowy = m.material !== M.metal; } if (m.material === M.glow || m.material.map) m.receiveShadow = false; }
  const dome = bigDome(), couple = people(), steam = makeSteam(), car = makeCar(), text = starText(), sky = skyLines();
  root.add(halosAt(halos));

  // ореолы ядра сдвигаются к камере и вблизи «уезжают» от лампы; сдвигаем строго вдоль луча
  function halosAt(list) { const h = kit.makeHalos(list); h.material.vertexShader = h.material.vertexShader.replace('v.xy+=position.xy*aP.w; v.z+=min(aP.w*.35, d*.3);', 'v.xyz*=1.-min(aP.w*.35,d*.3)/d; v.xy+=position.xy*aP.w;'); return h; }

  // ==================== здание ====================
  function building() {
    // план: длинная вогнутая капля, правый конец сливается с ротондой большого купола, левый — с малой башней
    const zc = (x) => -18.6 + 0.0062 * (x + 2) ** 2, dep = (x) => 5.6 * Math.sqrt(Math.max(0.0004, 1 - Math.abs((x + 1.5) / 30.5) ** 5));
    const circ = (x, D, r) => { const q = r * r - (x - D.x) ** 2; return q > 0 ? Math.sqrt(q) : -40; };
    const zf = (x) => smax(zc(x) + dep(x), DOME.z + circ(x, DOME, DOME.r + 0.4), 1.4), zb = (x) => -smax(-(zc(x) - dep(x)), -(DOME.z - circ(x, DOME, DOME.r + 0.4)), 1.4);
    const X0 = -31.6, X1 = 28.6, y0 = PLAT_Y - 0.6, yC = 29.4, nx = Math.round(86 * Math.sqrt(det));
    // крыша-крыло: свес, скруглённый нос, плавная корона
    const prof = [[-0.9, 29.35], [0.75, 29.4], [1.05, 29.62], [1.08, 29.95], [0.85, 30.22], [0.3, 30.38]];
    const sec = (x) => { const f = zf(x), b = zb(x), out = prof.map(([o, y]) => V(x, y, f + o)); for (let i = 1; i < 6; i++) { const t = i / 6; out.push(V(x, 30.4 + 0.5 * Math.sin(t * Math.PI), lerp(f, b, t))); } for (let i = prof.length - 1; i >= 0; i--) out.push(V(x, prof[i][1], b - prof[i][0])); return out; };
    const S = Array.from({ length: nx + 1 }, (_, i) => { const u = i / nx; return sec(lerp(X0, X1, u - Math.sin(u * TAU) * 0.055)); }), ns = S[0].length - 1;
    B.add(M.white, grid(nx, ns, (u, v) => S[Math.round(u * nx)][Math.round(v * ns)]), null, 0xdfe3ea);
    // снежное одеяло на крыше: волнистый край со свесом
    const bl = (x, e) => { const f = zf(x) + 0.62 + 0.32 * noise(x * 0.8, 3), b = zb(x) - 0.6; const p = [V(x, 30.32, f - 0.1), V(x, 30.5, f), V(x, 30.72, f - 0.16)]; for (let i = 1; i < 7; i++) { const t = i / 7; p.push(V(x, 30.74 + 0.55 * Math.sin(t * Math.PI) + 0.22 * noise(x * 0.35, t * 5), lerp(f, b, t))); } p.push(V(x, 30.5, b)); return p; };
    const SB = Array.from({ length: nx + 1 }, (_, i) => bl(lerp(X0 + 1, X1 - 1, i / nx)));
    B.add(M.snow, grid(nx, SB[0].length - 1, (u, v) => SB[Math.round(u * nx)][Math.round(v * (SB[0].length - 1))]), null, SNOW);
    // стены: стекло на фасаде, белые торцы и тыл
    const wall = (xa, xb, n, mt, c, back = false, y1 = yC) => B.add(mt, grid(n, 1, (u, v) => { const x = lerp(xa, xb, u); return V(x, lerp(y0, y1, v), back ? zb(x) + 0.25 : zf(x) - 0.25); }, { flip: back }), null, c);
    wall(X0 + 0.4, X1 - 0.4, 60, M.white, 0xb9bfca, true); wall(X0 + 0.4, -19.4, 14, M.white, 0xd4d9e2); wall(24.6, X1 - 0.4, 8, M.white, 0xd4d9e2);
    // торцы: без них сбоку видна пустая коробка
    for (const [x, s] of [[X0 + 0.4, S[0]], [X1 - 0.4, S[nx]]]) for (const flip of [false, true]) { B.add(M.white, grid(1, 1, (u, v) => V(x, lerp(y0, 30, v), lerp(zb(x) + 0.25, zf(x) - 0.25, u)), { flip }), null, 0xd4d9e2); const c = s.reduce((a, p) => a.add(p), V(0, 0, 0)).multiplyScalar(1 / s.length); B.add(M.white, grid(ns, 1, (u, v) => (v ? c.clone() : s[Math.round(u * ns)].clone()), { flip }), null, 0xdfe3ea); }
    // интерьер за стеклом — один рисованный холст
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 128; paintInterior(cv.getContext('2d')); const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8; tx.generateMipmaps = true; tx.minFilter = THREE.LinearMipmapLinearFilter;
    const G0 = -19.4, G1 = 24.6, fg = grid(90, 1, (u, v) => { const x = lerp(G0, G1, u); return V(x, lerp(PLAT_Y + 0.05, yC, v), zf(x) - 0.2); }); const uv = []; for (let i = 0; i <= 90; i++) for (let j = 0; j <= 1; j++) uv.push(i / 90, j); fg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    B.add(kit.glow({ intensity: 1.55, map: tx }), fg, null, 0xffffff);
    // импосты, ригель, цоколь: шаг по длине дуги, чтобы на ротонде стёкла были одинаковыми
    let acc = 0, px = G0, pz = zf(G0); const step = 1.55; const bar = (x, w, c) => { const z = zf(x), e = 0.05, ry = Math.atan2(-(zf(x + e) - zf(x - e)), 2 * e); B.box(M.white, w, yC - PLAT_Y + 0.1, 0.16, { x, y: (yC + PLAT_Y) / 2, z: z - 0.1, ry }, c); };
    bar(G0, 0.4, 0xe6e9ef); bar(G1, 0.4, 0xe6e9ef);
    for (let x = G0; x < G1; x += 0.05) { const z = zf(x); acc += Math.hypot(x - px, z - pz); px = x; pz = z; if (acc >= step) { acc = 0; bar(x, 0.1, 0x8f96a3); } }
    for (const [y, h] of [[PLAT_Y + 0.22, 0.44], [28.15, 0.09]]) B.add(M.white, grid(80, 1, (u, v) => { const x = lerp(G0, G1, u); return V(x, y + (v - 0.5) * h, zf(x) - 0.08); }), null, y > 27 ? 0x8f96a3 : 0xcfd4dd);
    // узкие окна в белой части
    for (let i = 0; i < 4; i++) { const x = -29 + i * 2.5, z = zf(x), ry = Math.atan2(-(zf(x + 0.1) - zf(x - 0.1)), 0.2); B.box(M.glow, 1.5, 0.42, 0.1, { x, y: 27.6, z: z - 0.24, ry }, hdr(2.1, 1.1, 0.42)); B.box(M.white, 1.7, 0.08, 0.24, { x, y: 27.34, z: z - 0.16, ry }, 0xe6e9ef); }
    // вход: портал, двери, козырёк, ступени
    const ex = 4.9, ez = zf(4.9); B.box(M.white, 3.2, 0.22, 2.4, { x: ex, y: 28.3, z: ez + 0.9 }, 0xe6e9ef); for (const s of [-1.5, 1.5]) B.box(M.white, 0.2, 3.3, 2.2, { x: ex + s, y: 26.6, z: ez + 0.8 }, 0xdfe3ea); B.box(M.glow, 2.6, 2.7, 0.08, { x: ex, y: 26.5, z: ez + 0.12 }, hdr(2.3, 1.35, 0.6)); B.box(M.gen, 0.08, 2.7, 0.14, { x: ex, y: 26.5, z: ez + 0.18 }, 0x3a2c22);
    B.box(M.snow, 3.3, 0.2, 2.5, { x: ex, y: 28.48, z: ez + 0.92 }, SNOW); for (let i = 0; i < 3; i++) B.box(M.gen, 3.6 + i * 0.3, 0.16, 0.6, { x: ex, y: 25.32 - i * 0.14, z: ez + 2.1 + i * 0.5 }, 0x9a938b);
    // барабан большого купола и рельс
    B.add(M.white, loft([{ y: 30.2, rx: 10.5, rz: 10.5 }, { y: 30.3, rx: 10.75, rz: 10.75 }, { y: 30.95, rx: 10.75, rz: 10.75 }, { y: 31.02, rx: 10.6, rz: 10.6 }, { y: 31.02, rx: 9.6, rz: 9.6 }], Math.round(60 * det) + 12), { x: DOME.x, z: DOME.z }, 0xc9ced8);
    // малая башня с закрытым куполом
    const D = DOME2, sg = Math.round(30 * det) + 14;
    B.add(M.white, loft([{ y: 24.4, rx: 5.5, rz: 5.5 }, { y: 29.2, rx: 5.5, rz: 5.5 }, { y: 29.35, rx: 5.95, rz: 5.95 }, { y: 29.85, rx: 5.95, rz: 5.95 }, { y: 29.9, rx: 5.5, rz: 5.5 }], sg), { x: D.x, z: D.z }, 0xd4d9e2);
    B.add(M.white, grid(sg, 12, (u, v) => { const a = u * TAU, p = v * Math.PI / 2; return V(Math.cos(a) * Math.cos(p) * D.r, Math.sin(p) * D.r, Math.sin(a) * Math.cos(p) * D.r); }, { normal: (p) => p.clone().normalize(), flip: true }), { x: D.x, y: D.y, z: D.z }, 0xe6eaf1);
    for (let k = 0; k < 14; k++) { const a = k / 14 * TAU; B.add(M.white, arc(D.r + 0.03, 0.09, 0, Math.PI / 2 - 0.1, 9), { x: D.x, y: D.y, z: D.z, ry: a }, 0xaab2c0); }
    for (const s of [-1, 1]) B.add(M.white, slab(D.r + 0.12, s * 0.62, 0.5, 0.05, 2.0, 12), { x: D.x, y: D.y, z: D.z, ry: 0.62 }, 0xf0f2f6);
    B.box(M.glow, 0.9, 1.7, 0.1, { x: D.x + 2.2, y: 26.1, z: D.z + 5.12, ry: 0.4 }, hdr(1.9, 0.95, 0.35)); halos.push({ x: D.x + 2.3, y: 26.6, z: D.z + 5.6, color: 0xffa04a, size: 2.4, i: 0.35 });
    // сосульки под свесом
    for (let i = 0; i < 90 * det; i++) { const x = lerp(X0 + 2, X1 - 2, R()), l = 0.15 + 0.5 * R() * R(); B.cone(M.white, 0.035 + l * 0.05, l, 4, { x, y: 29.42 - l / 2, z: zf(x) + 0.8 + R() * 0.12, rx: Math.PI }, 0xdfeaf8); }
    // тёплый свет от фасада на снег
    for (let x = -17; x <= 24; x += 5.2) lamp(x, zf(x) + 2.6, 0xffa652, 0.95, 7.5); lamp(ex, ez + 3, 0xffb566, 0.9, 6); lamp(-25, -5.5, 0xff9a48, 0.5, 5);
    for (let x = -14; x <= 22; x += 6) halos.push({ x, y: 27.4, z: zf(x) + 0.8, color: 0xffa04a, size: 5, i: 0.13 });
    building.zf = zf;
  }
  function paintInterior(g) { // комнаты: лекционный зал, глобусы и модели планет, книжные полки, лестница; тёплые лампы
    const W = 1024, HH = 128, r = rng(77); const v = g.createLinearGradient(0, 0, 0, HH); v.addColorStop(0, '#f2c98c'); v.addColorStop(0.4, '#dca05c'); v.addColorStop(1, '#7d4a26'); g.fillStyle = v; g.fillRect(0, 0, W, HH);
    let x = 0; while (x < W) { const w = 60 + r() * 110; g.fillStyle = `rgba(${r() < 0.5 ? '255,214,140' : '120,46,14'},${0.1 + r() * 0.25})`; g.fillRect(x, 0, w, HH); g.fillStyle = 'rgba(60,26,10,.55)'; g.fillRect(x - 2, 0, 4, HH); x += w; }
    for (let i = 0; i < 26; i++) { const lx = r() * W, ly = 14 + r() * 26, q = g.createRadialGradient(lx, ly, 0, lx, ly, 34); q.addColorStop(0, 'rgba(255,244,210,.95)'); q.addColorStop(0.16, 'rgba(255,220,150,.6)'); q.addColorStop(1, 'rgba(255,190,100,0)'); g.fillStyle = q; g.fillRect(lx - 34, ly - 34, 68, 68); g.strokeStyle = 'rgba(70,34,14,.7)'; g.beginPath(); g.moveTo(lx, 0); g.lineTo(lx, ly - 3); g.stroke(); }
    for (let i = 0; i < 9; i++) { const px = 40 + i * 112 + r() * 40, py = 40 + r() * 18, pr = 4 + r() * 8; g.fillStyle = ['#7c3a22', '#4a4f63', '#a8662c', '#5d3a52'][i % 4]; g.beginPath(); g.arc(px, py, pr, 0, 7); g.fill(); if (i % 3 === 0) { g.strokeStyle = 'rgba(80,40,20,.9)'; g.lineWidth = 2; g.beginPath(); g.ellipse(px, py, pr * 1.9, pr * 0.5, -0.3, 0, 7); g.stroke(); } g.lineWidth = 1; }
    g.fillStyle = 'rgba(48,22,10,.85)'; for (let i = 0; i < 34; i++) { const bx = r() * W, bw = 14 + r() * 40, bh = 14 + r() * 26; g.fillRect(bx, HH - bh, bw, bh); if (r() < 0.5) for (let k = 0; k < 6; k++) { g.fillStyle = ['#8e3b22', '#c68a40', '#4d3a55', '#e0b873'][Math.floor(r() * 4)]; g.fillRect(bx + 2 + k * bw / 7, HH - bh + 3, bw / 10, bh * 0.4); } g.fillStyle = 'rgba(48,22,10,.85)'; }
    // ёлочка в холле
    for (const tx of [610, 180]) { g.fillStyle = '#24341d'; for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(tx, 40 + k * 14); g.lineTo(tx - 9 - k * 5, 66 + k * 16); g.lineTo(tx + 9 + k * 5, 66 + k * 16); g.fill(); } for (let k = 0; k < 22; k++) { const ky = 52 + r() * 60; g.fillStyle = '#ffe2a0'; g.fillRect(tx + (r() - 0.5) * (ky - 40) * 0.6, ky, 2, 2); } }
  }
  function arc(rad, w, a0, a1, n) { return grid(1, n, (u, v) => { const a = lerp(a0, a1, v); return V((u - 0.5) * w, Math.sin(a) * rad, Math.cos(a) * rad); }, { normal: (p) => V(0, p.y, p.z).normalize() }); }
  // изогнутая балка/ставня вдоль щели: сечение w×t на радиусе rad
  function slab(rad, x, w, a0, a1, n, t = 0.16) {
    const p = [[-w / 2, -t], [-w / 2, t], [w / 2, t], [w / 2, -t], [-w / 2, -t]]; const parts = []; for (let k = 0; k < 4; k++) parts.push(grid(1, n, (u, v) => { const a = lerp(a0, a1, v), q = [lerp(p[k][0], p[k + 1][0], u), lerp(p[k][1], p[k + 1][1], u)], X = x + q[0], rr = Math.sqrt(Math.max(0.01, rad * rad - x * x)) + q[1]; return V(X, Math.sin(a) * rr, Math.cos(a) * rr); }).toNonIndexed());
    for (const a of [a0, a1]) { const g = new THREE.BoxGeometry(w, 2 * t, 0.08), rr = Math.sqrt(rad * rad - x * x); parts.push(at(g, x, Math.sin(a) * rr, Math.cos(a) * rr, Math.PI / 2 - a).toNonIndexed().deleteAttribute('uv')); }
    return mergeGeometries(parts);
  }

  // ==================== большой купол: щель, внутри — телескоп в красновато-янтарном свете ====================
  function bigDome() {
    const g = new THREE.Group(); g.position.set(DOME.x, DOME.y, DOME.z); root.add(g); const b = new kit.Builder(), r = DOME.r, w = DOME.w, a1 = 1.86, n = Math.round(26 * Math.sqrt(det));
    const shell = (rad, x0, x1, s0, s1, nx, na, out) => grid(nx, na, (u, v) => { const x = lerp(x0, x1, u), rh = Math.sqrt(Math.max(0, rad * rad - x * x)), a = lerp(s0, s1, v); return V(x, Math.sin(a) * rh, Math.cos(a) * rh); }, { normal: (p) => p.clone().normalize().multiplyScalar(out ? 1 : -1), flip: !out });
    const xs = (x0, x1) => [x0, x1]; const DW = 0xe9edf3;
    for (const [x0, x1] of [xs(w, r), xs(-r, -w)]) b.add(M.white, shell(r, x0, x1, 0, Math.PI, 12, n, true), null, DW); b.add(M.white, shell(r, -w, w, a1, Math.PI, 4, 10, true), null, DW);
    b.add(M.white, loft([{ y: -0.5, rx: r - 0.1, rz: r - 0.1 }, { y: 0.05, rx: r, rz: r }], 56), null, 0xb4bbc8);
    for (let k = 0; k < 20; k++) { const a = (k + 0.5) / 20 * TAU, s = Math.sin(a) * r; if (Math.abs(s) < w + 1.6 && Math.cos(a) > 0) continue; b.add(M.white, arc(r + 0.035, 0.13, 0.02, Math.PI / 2 - 0.12, 12), { ry: a }, 0xa7afbd); } // рёбра купола
    for (const y of [0.32, 0.62]) { const rr = r * Math.cos(y) + 0.035; b.add(M.white, grid(60, 1, (u, v) => { const a = lerp(-Math.PI * 1.5 + 0.28, Math.PI / 2 - 0.28, u), yy = Math.sin(y) * r + (v - 0.5) * 0.1; return V(Math.cos(a) * rr, yy, Math.sin(a) * rr); }, { flip: true }), null, 0xa7afbd); }
    for (const s of [-1, 1]) { b.add(M.white, slab(r + 0.1, s * (w + 0.14), 0.3, 0.02, a1 + 0.05, 20, 0.24), null, 0xf1f3f7); b.add(M.white, slab(r + 0.2, s * (w + 1.45), 2.0, 0.05, a1, 18, 0.1), null, 0xdde2ea); }
    b.add(M.white, slab(r + 0.1, 0, 2 * w + 0.5, a1, a1 + 0.12, 2, 0.24), null, 0xf1f3f7);
    // нутро: свет идёт снизу, к зениту темнеет
    const glowIn = (x, y, z) => { const h = clamp(y / r); return hdr(lerp(0.95, 0.16, h), lerp(0.23, 0.028, h), lerp(0.055, 0.012, h)); };
    for (const [x0, x1, s0] of [[w, r - 0.2, 0], [-r + 0.2, -w, 0], [-w, w, a1]]) b.add(M.glow, shell(r - 0.18, x0, x1, s0, Math.PI, 7, 18, false), null, glowIn); b.add(M.glow, new THREE.CircleGeometry(r - 0.3, 32).rotateX(-Math.PI / 2), { y: -0.35 }, hdr(0.5, 0.12, 0.03));
    // телескоп: ферменная труба, вилка, пьедестал; «освещение» запечено в цвет вершин
    const lit = (base, amb = 0.25) => { const c = new THREE.Color(base); return (g0) => { const g1 = g0.index ? g0.toNonIndexed() : g0; g1.computeVertexNormals(); const nn = g1.attributes.normal; let i = 0; return [g1, () => { const ny = nn.getY(i), nx = nn.getX(i), nz = nn.getZ(i); i++; const l = amb + 0.55 * Math.max(0, -ny) + 0.5 * Math.max(0, nx * 0.7 + nz * 0.4) + 0.12 * Math.max(0, ny); return hdr(c.r * l * 1.9, c.g * l * 0.62, c.b * l * 0.26); }]; }; };
    const put = (g0, base, amb) => { const [q, f] = lit(base, amb)(g0); b.add(M.glow, q, null, f); };
    const el = 0.86, tl = V(0, Math.sin(el), Math.cos(el)), tc = V(0, 2.1, 0.4), tilt = Math.PI / 2 - el; // ось трубы смотрит в щель
    const ring = (s, rr, h, c, seg = 20) => put(at(new THREE.CylinderGeometry(rr, rr, h, seg, 1, false), tc.x, tc.y + tl.y * s, tc.z + tl.z * s, tilt), c);
    ring(-2.1, 1.35, 1.9, 0xf2ead8); ring(-3.15, 1.1, 0.3, 0x6a5a50); ring(-0.95, 1.45, 0.4, 0x3a3230); ring(1.75, 1.3, 5.9, 0xb9ac98); ring(1.6, 1.4, 0.3, 0x6a5a50); ring(4.6, 1.42, 0.35, 0x8f8272); ring(4.83, 1.12, 0.12, 0x0c1016);
    for (const s of [-1, 1]) put(at(new THREE.BoxGeometry(0.5, 3.4, 1.2), s * 1.85, 1.0, 0.1, -0.1), 0xc9b8a4); put(at(new THREE.CylinderGeometry(1.7, 2.1, 1.1, 20), 0, -0.5, 0.1), 0x8f8074);
    b.build(g); g.children.forEach((m) => { m.receiveShadow = false; }); halos.push({ x: DOME.x - 1.6, y: DOME.y + 5, z: DOME.z + 8.5, color: 0xff5a20, size: 7, i: 0.16 });
    return { update(t) { g.rotation.y = -0.44 + 0.6 * Math.sin(0.085 * (T.total - t)); } }; // слева от камеры, к звёздам над парой
  }

  // ==================== смотровая площадка ====================
  function outline(n, d = 0) { // контур площадки, раздутый на d
    const out = [], { hx, hz, r } = DECK; const cs = [[hx - r, hz - r, 0], [-hx + r, hz - r, 1], [-hx + r, -hz + r, 2], [hx - r, -hz + r, 3]]; const L = [2 * (hx - r), 2 * (hz - r)], per = 2 * (L[0] + L[1]) + TAU * r; let pts = [];
    for (const [cx, cz, q] of cs) for (let k = 0; k <= 10; k++) { const a = (q + k / 10) * Math.PI / 2; pts.push([cx + Math.cos(a) * (r + d), cz + Math.sin(a) * (r + d), a]); } pts.push(pts[0]);
    const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); const T0 = cum[cum.length - 1];
    for (let i = 0; i < n; i++) { const s = i / n * T0; let k = 1; while (cum[k] < s) k++; const f = (s - cum[k - 1]) / Math.max(1e-6, cum[k] - cum[k - 1]); const x = lerp(pts[k - 1][0], pts[k][0], f), z = lerp(pts[k - 1][1], pts[k][1], f); out.push({ x: DECK.x + x, z: DECK.z + z, a: Math.atan2(z - clamp(z, -hz + r, hz - r), x - clamp(x, -hx + r, hx - r)) }); } return out;
  }
  function deck() {
    // настил из досок, припорошенный по краям
    const wood = M.plain, hz = DECK.hz; const nb = 34; for (let i = 0; i < nb; i++) { const z = DECK.z - hz + (i + 0.5) * 2 * hz / nb; let x0 = DECK.x, x1 = DECK.x; while (deckDist(x0, z) < -0.02) x0 -= 0.06; while (deckDist(x1, z) < -0.02) x1 += 0.06; B.box(wood, x1 - x0, 0.07, 2 * hz / nb - 0.025, { x: (x0 + x1) / 2, y: DECK_Y - 0.035 + (R() - 0.5) * 0.012, z }, ((c) => (px) => c.clone().lerp(SNOW, 0.75 * smooth(-1.9, -0.3, deckDist(px, z)) * (0.4 + 0.6 * noise(px * 2, z * 2))))(mix(0x6f4c30, 0x94693f, R()))); }
    // подпорная стенка сухой кладки
    const per = outline(400, 0), step = 0.0874; B.add(M.plain, grid(90, 1, (u, v) => { const p = per[Math.round(u * 90) / 90 * 400 % 400 | 0]; return V(p.x - Math.cos(p.a) * 0.06, DECK_Y - 0.1 - v * 3.4, p.z - Math.sin(p.a) * 0.06); }), null, 0x2b2623);
    for (let k = 0, y = DECK_Y - 0.12; y > DECK_Y - 3; k++) { const h = 0.27 + 0.2 * R(); y -= h; for (let q = R() * 5; q < 400;) { const w = 0.36 + 0.75 * R() * R() + 0.12 * R(), p = per[Math.floor(q + w / step / 2) % 400], ox = Math.cos(p.a), oz = Math.sin(p.a); q += w / step; if (p.z < DECK.z - 1 && k > 2 || y + h < H(p.x + ox * 0.6, p.z + oz * 0.6) - 0.1) continue; const cap = R() < 0.3; B.add(cap ? M.gen : M.plain, stone(w * 0.97, h * (0.9 + 0.12 * R()), 0.36 + (cap ? 0.16 : 0.12 * R()), R, 0.26), { x: p.x + ox * (cap ? 0.08 : 0.02), y: y + h / 2, z: p.z + oz * (cap ? 0.08 : 0.02), ry: -p.a + Math.PI / 2 + (R() - 0.5) * 0.14, rz: (R() - 0.5) * 0.08 }, mix(mix(0x77716c, 0xa3937c, R()), 0x565a62, R() * 0.6).multiplyScalar(0.62 + R() * 0.5)); } }
    // снежный валик по кромке (спереди ниже — чтобы были видны ноги пары)
    const N = 96, o = outline(N, 0.12); B.add(M.snow, grid(N, 6, (u, v) => { const p = o[Math.round(u * N) % N], front = smooth(1.5, 3.6, p.z - DECK.z), hh = lerp(0.34, 0.10, front) * (0.75 + 0.5 * noise(p.x * 1.4, p.z * 1.4)), ww = lerp(0.42, 0.3, front), gap = smooth(0.9, 1.5, Math.hypot(p.x - 1.35, p.z - 34.7)) * smooth(0.8, 1.4, Math.hypot(p.x + 0.9, p.z - 26.1)); const a = lerp(-0.35, 1.08, v) * Math.PI, c = Math.cos(a) * ww, s = Math.sin(a) * hh * (0.12 + 0.88 * gap); return V(p.x + Math.cos(p.a) * (c + 0.02), DECK_Y + s, p.z + Math.sin(p.a) * (c + 0.02)); }, { closeU: true, flip: true }), null, SNOW);
    // перила: стойки, тросы, деревянный поручень — по бокам и сзади, фронт открыт
    const P = outline(120, -0.22), ok = (p) => p.z < DECK.z + hz - 1.3 && Math.hypot(p.x + 0.9, p.z - 26.3) > 1.1; let run = [], runs = []; const st = P.findIndex((p) => !ok(p)); for (let i = 0; i <= 120; i++) { const p = P[(st + i) % 120]; if (ok(p)) run.push(p); else { if (run.length > 3) runs.push(run); run = []; } }
    for (const rn of runs) { const pts = (y) => rn.filter((_, i) => i % 2 === 0 || i === rn.length - 1).map((p) => V(p.x, DECK_Y + y, p.z)); B.add(wood, tube(pts(1.08), [0.045, 0.045], 6, rn.length), null, 0x6d4a2c); B.add(M.snow, tube(pts(1.135), [0.05, 0.05], 5, rn.length), null, SNOW); for (const y of [0.36, 0.7]) B.add(M.metal, tube(pts(y), [0.014, 0.014], 4, rn.length), null, 0x9aa3b2); rn.forEach((p, i) => { if (i % 7 === 0 || i === rn.length - 1) B.box(M.metal, 0.055, 1.1, 0.055, { x: p.x, y: DECK_Y + 0.54, z: p.z, ry: -p.a }, 0x4a5160); }); }
    bench(-5.95, 33.45, 0.14); telescope(-0.45, 32.7); littleTree(1.35, 31.2, 1.75);
    // фонари-«ветровки» на кромке: из-за них у пары тёплые спины
    for (const [x, z, s] of [[-4.72, 34.35, 1], [-1.75, 34.4, 1], [-7.75, 31.8, 1.1], [2.45, 33.1, 1.1]]) lantern(x, DECK_Y, z, s);
    lamp(-4.6, 34.7, 0xffa858, 1.0, 3.2); lamp(-1.7, 34.8, 0xffa858, 1.0, 3.2); lamp(-7.6, 32, 0xffa04c, 0.7, 3); lamp(2.3, 33.2, 0xffa04c, 0.7, 3);
  }
  function lantern(x, y, z, s = 1) {
    const f = 0x2c2622; B.box(M.metal, 0.2 * s, 0.03, 0.2 * s, { x, y: y + 0.03, z }, f); B.cone(M.metal, 0.16 * s, 0.1 * s, 4, { x, y: y + 0.38 * s, z, ry: Math.PI / 4 }, f); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) B.box(M.metal, 0.016, 0.3 * s, 0.016, { x: x + a * 0.085 * s, y: y + 0.18 * s, z: z + b * 0.085 * s }, f); B.add(M.metal, new THREE.TorusGeometry(0.05 * s, 0.008, 4, 10), { x, y: y + 0.47 * s, z }, f);
    B.cyl(M.gen, 0.04 * s, 0.045 * s, 0.13 * s, 8, { x, y: y + 0.1 * s, z }, 0xf0dfc0); B.sphere(M.glow, 0.035 * s, { x, y: y + 0.21 * s, z, sy: 1.7 }, hdr(6, 3.2, 1.1), 6, 6); B.cone(M.snow, 0.12 * s, 0.06 * s, 6, { x, y: y + 0.425 * s, z }, SNOW); halos.push({ x, y: y + 0.2 * s, z, color: 0xffa04a, size: 0.95 * s, i: 0.6 });
  }
  function bench(x, z, ry) { // лавка без спинки: плед, термос, две кружки
    const m = new THREE.Matrix4().compose(V(x, DECK_Y, z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), ry), V(1, 1, 1)), put = (mt, g, lx, ly, lz, c, e = {}) => B.add(mt, g, m.clone().multiply(kit.tr({ x: lx, y: ly, z: lz, ...e })), c), W = 2.1;
    for (let i = 0; i < 3; i++) put(M.plain, new THREE.BoxGeometry(W, 0.05, 0.14), 0, 0.46, (i - 1) * 0.155, mix(0x6b4426, 0x8a5a34, i / 2)); for (const s of [-1, 1]) { put(M.metal, new THREE.BoxGeometry(0.05, 0.44, 0.05), s * 0.8, 0.22, 0.17, 0x2c2622); put(M.metal, new THREE.BoxGeometry(0.05, 0.44, 0.05), s * 0.8, 0.22, -0.17, 0x2c2622); put(M.metal, new THREE.BoxGeometry(0.05, 0.05, 0.42), s * 0.8, 0.43, 0, 0x2c2622); }
    // плед в клетку: сложен на левом краю и свисает к камере
    const plaid = (u, v) => { const a = ((u * 4) % 1 + 1) % 1, b = ((v * 4.5) % 1 + 1) % 1; let c = mix(0xa8282a, 0x76151c, (a < 0.5) !== (b < 0.5) ? 1 : 0); if (a < 0.1 || b < 0.1) c = new THREE.Color(0xe9d9b8); else if (a > 0.45 && a < 0.55 || b > 0.45 && b < 0.55) c = new THREE.Color(0x21402f); return c; };
    const bl = grid(24, 22, (u, v) => { const X = -1.0 + u * 0.92, s = v * 1.05, w = 0.03 * Math.sin(u * 9) + 0.02 * Math.sin(u * 21); return s < 0.5 ? V(X, 0.505 + 0.012 * Math.sin(u * 14 + v * 9), -0.24 + s) : V(X + 0.02 * Math.sin(v * 8), 0.505 - (s - 0.5) * 0.98, 0.26 + 0.03 * Math.sin(Math.min(1, (s - 0.5) * 6) * 1.57) + w * (s - 0.5) * 2); }, {}); const nb = bl.toNonIndexed(), uvp = []; for (let i = 0; i < 24; i++) for (let j = 0; j < 22; j++) uvp.push([(i + 0.5) / 24, (j + 0.5) / 22]);
    let vi = 0; put(M.plain, nb, 0, 0, 0, () => { const q = uvp[Math.floor(vi++ / 6)]; return plaid(q[0], q[1]); });
    { const rl = grid(14, 20, (u, v) => { const a = u * TAU, q = 0.1 + 0.012 * Math.sin(a * 3 + v * 7); return V(-0.95 + Math.cos(a) * q * 1.1, 0.605 + Math.sin(a) * q * 0.9, -0.3 + v * 0.62); }, { flip: true }).toNonIndexed(); let vj = 0; put(M.plain, rl, 0, 0, 0, () => { const c = Math.floor(vj++ / 6); return plaid(Math.floor(c / 20) / 14, (c % 20) / 14); }); for (const e of [-0.3, 0.32]) put(M.plain, new THREE.CircleGeometry(0.1, 12), -0.95, 0.605, e, 0x5e1016, e < 0 ? { ry: Math.PI } : {}); }
    const steel = 0xb8c0cc; put(M.metal, new THREE.CylinderGeometry(0.06, 0.06, 0.3, 14), 0.18, 0.635, 0.02, 0x2f5a48); put(M.metal, new THREE.CylinderGeometry(0.052, 0.06, 0.05, 14), 0.18, 0.81, 0.02, steel); put(M.metal, new THREE.CylinderGeometry(0.045, 0.05, 0.08, 14), 0.18, 0.87, 0.02, steel); put(M.metal, new THREE.TorusGeometry(0.055, 0.01, 5, 10, Math.PI), 0.24, 0.65, 0.02, steel, { rz: -Math.PI / 2 });
    bench.src = []; for (const [mx, mz, c] of [[0.46, 0.1, 0xb5302c], [0.7, 0.0, 0xf0e6d2]]) { put(M.plain, new THREE.CylinderGeometry(0.058, 0.05, 0.115, 14, 1, true), mx, 0.545, mz, c); put(M.plain, new THREE.CircleGeometry(0.052, 12).rotateX(-Math.PI / 2), mx, 0.585, mz, 0x4a2412); put(M.plain, new THREE.TorusGeometry(0.035, 0.01, 5, 9, Math.PI), mx + 0.055, 0.545, mz, c, { rz: -Math.PI / 2 }); bench.src.push(V(mx, 0.62, mz).applyMatrix4(m)); }
  }
  function telescope(x, z) { // небольшой рефрактор на деревянной треноге
    const top = V(x, DECK_Y + 1.18, z); for (let k = 0; k < 3; k++) { const a = k / 3 * TAU + 0.5, f = V(x + Math.cos(a) * 0.52, DECK_Y, z + Math.sin(a) * 0.52); B.add(M.plain, tube([f, top.clone().add(V(Math.cos(a) * 0.05, 0, Math.sin(a) * 0.05))], [0.022, 0.034], 6, 1), null, 0x8a5a34); B.sphere(M.metal, 0.03, { x: f.x, y: f.y + 0.02, z: f.z }, 0xc79a4e, 6, 5); }
    B.cyl(M.metal, 0.07, 0.09, 0.14, 12, { x, y: DECK_Y + 1.2, z }, 0x3a3e48); B.sphere(M.metal, 0.085, { x, y: DECK_Y + 1.33, z }, 0xc79a4e, 10, 8);
    const d = V(0.42, 0.78, -0.62).normalize(), c0 = V(x, DECK_Y + 1.42, z), P = (s) => c0.clone().addScaledVector(d, s); const cyl = (a, b, r0, r1, mt, c) => B.add(mt, tube([P(a), P(b)], [r0, r1], 14, 1), null, c);
    cyl(-0.55, 0.55, 0.072, 0.072, M.white, 0xf2f0ea); cyl(0.5, 0.78, 0.092, 0.092, M.white, 0xf2f0ea); cyl(-0.72, -0.55, 0.045, 0.05, M.metal, 0xc79a4e); cyl(-0.86, -0.7, 0.026, 0.03, M.metal, 0x2c2622); for (const s of [-0.2, 0.2, 0.5]) cyl(s - 0.025, s + 0.025, 0.08, 0.08, M.metal, 0xc79a4e); B.add(M.metal, tube([P(-0.5).add(V(0, 0.12, 0)), P(-0.15).add(V(0, 0.12, 0))], [0.02, 0.02], 8, 1), null, 0x2c2622);
    B.add(M.metal, new THREE.CircleGeometry(0.09, 14), new THREE.Matrix4().compose(P(0.775), new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), d), V(1, 1, 1)), 0x223048);
  }

  // ==================== дорожки, лестница, низкие фонарики ====================
  function paths() {
    const boll = (x, z, i = 0.75) => { const y = H(x, z); B.cyl(M.gen, 0.07, 0.09, 0.72, 7, { x, y: y + 0.3, z }, 0x3a342f); B.cyl(M.glow, 0.075, 0.075, 0.16, 8, { x, y: y + 0.74, z }, hdr(4.2, 2.2, 0.8)); B.cyl(M.gen, 0.11, 0.11, 0.05, 8, { x, y: y + 0.85, z }, 0x3a342f); B.sphere(M.snow, 0.13, { x, y: y + 0.88, z, sy: 0.55 }, SNOW, 8, 5); halos.push({ x, y: y + 0.74, z, color: 0xffa850, size: 1.15, i: 0.5 }); lamp(x, z, 0xffa650, i, 3.4); };
    const along = (P, u0, u1, n, w) => { for (let k = 0; k < n; k++) { const u = lerp(u0, u1, k / (n - 1)), p = P.c.getPointAt(u), t = P.c.getTangentAt(u), s = k % 2 ? 1 : -1; boll(p.x - t.z * w * s, p.z + t.x * w * s); } };
    along(PATH_UP, 0.13, 0.97, 9, 1.35); along(PATH_DN, 0.13, 0.92, 9, 1.35); boll(0.35, 37.2, 0.9); boll(3.5, 37.3, 0.9); boll(-6.4, 36, 0.8);
    footprints(); heart(-4.5, 38, 1.4, 1.4); for (let k = 0; k < 7; k++) { const x = -15 + k * 3.1; if (Math.abs(x - 4.9) > 2.2) boll(x, building.zf(x) + 5.2, 0.5); }
    // каменная лестница от площадки к тропе: сплошные блоки до земли
    for (let k = 0; k < STAIRS.n; k++) { const t = (k + 0.5) / STAIRS.n, x = lerp(STAIRS.a.x, STAIRS.b.x, t), z = lerp(STAIRS.a.z, STAIRS.b.z, t), y = lerp(STAIRS.a.y, STAIRS.b.y, (k + 1) / (STAIRS.n + 1)), h = Math.max(0.3, y - H(x, z) + 0.35); B.add(M.gen, stone(2 + R() * 0.12, 0.2, 0.56, R, 0.05), { x, y: y - 0.1, z, ry: 0.25 + (R() - 0.5) * 0.05 }, mix(0x85807a, 0xb0a696, R())); B.add(M.plain, stone(1.86, h, 0.5, R, 0.04), { x, y: y - 0.16 - h / 2, z, ry: 0.25 }, mix(0x5e5a57, 0x857c70, R())); }
    // столбики вдоль серпантина
    for (let k = 4; k < 46; k++) { const u = k / 48, p = ROAD.c.getPointAt(u), t = ROAD.c.getTangentAt(u), x = p.x - t.z * 2.1, z = p.z + t.x * 2.1; if (Math.hypot(x, z) > 62) continue; const y = H(x, z); B.box(M.gen, 0.16, 0.9, 0.16, { x, y: y + 0.35, z }, 0x8c3a28); B.box(M.gen, 0.18, 0.14, 0.18, { x, y: y + 0.62, z }, 0xe8e2d4); }
    for (const u of [0.42, 0.6, 0.8, 0.95]) { const p = ROAD.c.getPointAt(u), t = ROAD.c.getTangentAt(u), x = p.x + t.z * 2.6, z = p.z - t.x * 2.6, y = H(x, z); B.cyl(M.gen, 0.06, 0.09, 4, 6, { x, y: y + 2, z }, 0x2c2a2c); B.box(M.gen, 0.9, 0.08, 0.2, { x: x + 0.35, y: y + 4, z }, 0x2c2a2c); B.box(M.glow, 0.5, 0.05, 0.16, { x: x + 0.5, y: y + 3.94, z }, hdr(4, 2.4, 1)); halos.push({ x: x + 0.5, y: y + 3.9, z, color: 0xffb060, size: 2, i: 0.55 }); lamp(x + 0.5, z, 0xffa650, 0.85, 5.5); }
  }

  // высота самой сетки земли (не функции): следы лежат точно на треугольниках
  function meshY(x, z) {
    const n = Math.round(134 * Math.sqrt(det)), rings = Math.round(n / 2), segs = Math.round(n * 1.9), r = Math.hypot(x, z) / 65.4 * rings, a = ((Math.atan2(z, x) / TAU * segs) % segs + segs) % segs, i = Math.max(1, Math.floor(r)), j = Math.floor(a), p = (k, q) => { const R0 = 65.4 * k / rings, an = q / segs * TAU, X = Math.cos(an) * R0, Z = Math.sin(an) * R0; return V(X, obsHeight(X, Z), Z); };
    const A = p(i, j), Bb = p(i, j + 1), D = p(i + 1, j), E = p(i + 1, j + 1), pl = (a0, b0, c0) => { const nn = b0.clone().sub(a0).cross(c0.clone().sub(a0)); if (nn.y < 0) nn.negate(); return [a0.y - ((x - a0.x) * nn.x + (z - a0.z) * nn.z) / nn.y, nn.normalize()]; }; const s1 = (D.x - Bb.x) * (z - Bb.z) - (D.z - Bb.z) * (x - Bb.x), s2 = (D.x - Bb.x) * (A.z - Bb.z) - (D.z - Bb.z) * (A.x - Bb.x); return s1 * s2 >= 0 ? pl(A, Bb, D) : pl(Bb, E, D);
  }
  function footprints() { // две цепочки рядом — вверх по тропе к лестнице
    const r = rng(62), sh = new THREE.Color(0.52, 0.58, 0.76), rim = new THREE.Color(0.93, 0.96, 1), q = new THREE.Quaternion(), up = V(0, 1, 0);
    for (const [side, len, sc] of [[-0.42, 0.64, 1], [0.38, 0.56, 0.84]]) for (let k = 0, L = PATH_DN.c.getLength(); k * len < 13; k++) { const u = (0.15 + k * len + r() * 0.06) / L, p = PATH_DN.c.getPointAt(u), t = PATH_DN.c.getTangentAt(u), o = side + (k % 2 ? 0.1 : -0.1) + (r() - 0.5) * 0.05, x = p.x - t.z * o, z = p.z + t.x * o, [y, n] = meshY(x, z); q.setFromUnitVectors(up, n);
      const M4 = (dy, sx, sz) => new THREE.Matrix4().compose(V(x, y + dy, z), q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(up, Math.atan2(t.x, t.z) + (r() - 0.5) * 0.2)), V(sx * sc, 1, sz * sc)); const foot = (w) => { const g = new THREE.CircleGeometry(1, 12).rotateX(-Math.PI / 2), a = g.attributes.position; for (let i = 0; i < a.count; i++) { const Z = a.getZ(i); a.setX(i, a.getX(i) * (1 - 0.22 * Z) * w); } return g; };
      B.add(M.snow, foot(1.25), M4(0.012, 0.085, 0.2), rim); B.add(M.snow, foot(1), M4(0.02, 0.078, 0.172), sh); }
  }
  function heart(cx, cz, w, d) { // сердце, протоптанное двумя парами ног перед террасой
    const r = rng(214), sh = new THREE.Color(0.50, 0.56, 0.75), rim = new THREE.Color(0.93, 0.96, 1), up = V(0, 1, 0), P = (a) => [cx + w * Math.pow(Math.sin(a), 3), cz - d * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 16];
    let a = 0.24, k = 0; while (a < TAU - 0.24) { const [x0, z0] = P(a), [x1, z1] = P(a + 0.01), l = Math.hypot(x1 - x0, z1 - z0) || 1e-3, tx = (x1 - x0) / l, tz = (z1 - z0) / l, o = (k++ % 2 ? 0.12 : -0.12) + (r() - 0.5) * 0.04, x = x0 - tz * o, z = z0 + tx * o, [y, n] = meshY(x, z), q = new THREE.Quaternion().setFromUnitVectors(up, n).multiply(new THREE.Quaternion().setFromAxisAngle(up, Math.atan2(tx, tz) + (r() - 0.5) * 0.3));
      for (const [g, dy, sx, sz, c] of [[1.25, 0.012, 0.1, 0.19, rim], [1, 0.02, 0.092, 0.17, sh]]) B.add(M.snow, new THREE.CircleGeometry(1, 10).rotateX(-Math.PI / 2), new THREE.Matrix4().compose(V(x, y + dy, z), q, V(sx * g, 1, sz * g)), c); a += Math.min(0.35, 0.01 * 0.36 / l); }
  }
  function littleTree(x, z, h) { // нарядная ёлочка в кадке: три яруса лап, тёплая гирлянда, звезда
    const r = rng(12), y0 = DECK_Y; B.cyl(M.plain, 0.2, 0.16, 0.3, 14, { x, y: y0 + 0.15, z }, 0x7a4a2a); for (const y of [0.07, 0.24]) B.cyl(M.metal, 0.2, 0.195, 0.025, 14, { x, y: y0 + y, z }, 0x8a6a3a); B.cyl(M.plain, 0.03, 0.045, 0.3, 6, { x, y: y0 + 0.4, z }, 0x4a3425);
    const n = Math.round(150 * det); for (let i = 0; i < n; i++) { const t = i / n, a = i * 2.39996, rr = (1 - t) * h * 0.3 * (0.8 + 0.3 * Math.sin(t * 26)) + 0.03, l = h * (0.17 - 0.09 * t), d = V(Math.cos(a), 0.25 + t * 0.8 - 0.25 * (1 - t), Math.sin(a)).normalize(), p = V(x + Math.cos(a) * rr * 0.62, y0 + 0.5 + t * h * 0.86, z + Math.sin(a) * rr * 0.62); B.add(M.gen, new THREE.ConeGeometry(l * 0.26, l * 1.15, 4, 1, true).translate(0, l * 0.4, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d)), { x: p.x, y: p.y, z: p.z }, mix(0x17301f, 0x2f5236, r())); }
    for (let i = 0; i < 34; i++) { const t = (i + 0.5) / 34, a = t * TAU * 4.5, rr = (1 - t) * h * 0.33 + 0.05; const c = [hdr(5, 2.7, 0.9), hdr(4.4, 1.3, 0.5), hdr(5, 3.4, 1.7)][i % 3]; const p = { x: x + Math.cos(a) * rr, y: y0 + 0.5 + t * h * 0.86, z: z + Math.sin(a) * rr }; B.sphere(M.glow, 0.022, p, c, 5, 4); if (i % 3 === 0) halos.push({ ...p, color: 0xffa850, size: 0.32, i: 0.45 }); }
    const st = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + Math.PI / 2, q = i % 2 ? 0.05 : 0.12; st[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } B.add(M.glow, new THREE.ExtrudeGeometry(st, { depth: 0.025, bevelEnabled: false }), { x, y: y0 + 0.5 + h * 0.9 + 0.1, z }, hdr(4.6, 3, 1.1)); halos.push({ x, y: y0 + 0.6 + h * 0.9, z, color: 0xffc060, size: 0.7, i: 0.5 }); lamp(x, z, 0xffa850, 0.8, 2.6);
  }

  // ==================== деревня далеко внизу ====================
  function village() {
    const r = rng(41), P = []; for (let i = 0; i < 400 && P.length < 22; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 13, x = VILLAGE.x + Math.cos(a) * d * 0.8, z = VILLAGE.z + Math.sin(a) * d * 1.15; if (Math.hypot(x, z) > 60 || P.some((p) => Math.hypot(p[0] - x, p[1] - z) < 2.5)) continue; P.push([x, z]); }
    P.forEach(([x, z], i) => { const y = H(x, z), s = 0.42 + r() * 0.16, ry = Math.atan2(-3 - x, 44 - z) + (r() - 0.5) * 1.2, w = 3.6 * s + r(), h = 2.6 * s + r() * 0.5, d = 3 * s; const m = kit.tr({ x, y, z, ry }), put = (mt, g, lx, ly, lz, c, e = {}) => B.add(mt, g, m.clone().multiply(kit.tr({ x: lx, y: ly, z: lz, ...e })), c);
      put(M.gen, new THREE.BoxGeometry(w, h + 4, d), 0, h / 2 - 2, 0, mix(0x9c8468, 0xcbb79a, r())); const rf = new THREE.CylinderGeometry(0.01, d * 0.78, h * 0.75, 4, 1).rotateY(Math.PI / 4).scale(w / d * 1.05, 1, 1); put(M.gen, rf, 0, h + h * 0.36, 0, 0x6b3a26);
      const c = hdr(2.6, 1.35, 0.48).multiplyScalar(0.7 + r() * 0.6); for (const k of [-0.25, 0.25]) if (r() < 0.85) put(M.glow, new THREE.BoxGeometry(w * 0.17, h * 0.3, 0.06), k * w, h * 0.5, d / 2, c); for (const k of [-0.25, 0.25]) if ((i * 7 + (k > 0 ? 3 : 0)) % 5) put(M.glow, new THREE.BoxGeometry(w * 0.17, h * 0.3, 0.06), k * w, h * 0.5, -d / 2, c); if (i % 2 === 0) { halos.push({ x, y: y + h * 0.6, z: z + 0.6, color: 0xffa24a, size: 1.7 + r(), i: 0.42 }); lamp(x, z + 1.6, 0xffa04a, 0.7, 4.2); } });
    // колокольня
    const cx = VILLAGE.x - 3, cz = VILLAGE.z + 3, cy = H(cx, cz); B.box(M.gen, 1.1, 4.4, 1.1, { x: cx, y: cy + 1.8, z: cz }, 0xcbb79a); B.cone(M.gen, 0.95, 1.5, 4, { x: cx, y: cy + 4.7, z: cz, ry: Math.PI / 4 }, 0x6b3a26); B.box(M.glow, 0.45, 0.8, 1.16, { x: cx, y: cy + 3.2, z: cz }, hdr(2.4, 1.2, 0.4));
  }

  // ==================== чёрные сосны: зонтичная крона ярусами-подушками, снег ложится на верх ====================
  // атлас: слева — подушка сбоку, справа — сверху, в углу — кусочек коры
  function pineTexture() {
    const W = 1024, Hh = 512, c = document.createElement('canvas'); c.width = W; c.height = Hh; const g = c.getContext('2d', { willReadFrequently: true }), r = rng(313); g.lineCap = 'round';
    const burst = (x, y, L, n, a0, a1, snow, lum) => { // пучок хвои; верхние иголки в снегу
      for (let i = 0; i < n; i++) { const a = lerp(a0, a1, r()), l = L * (0.65 + 0.45 * r()), up = clamp(-Math.sin(a)), k = lum * (0.6 + 0.6 * r()), w = up > 0.25 && r() < snow * (0.35 + 0.65 * up); g.strokeStyle = w ? `rgb(${190 + r() * 45 | 0},${205 + r() * 38 | 0},${232 + r() * 20 | 0})` : `rgb(${30 * k + 8 | 0},${58 * k + 12 | 0},${40 * k + 12 | 0})`; g.lineWidth = w ? 3.4 : 2.3; const s = w ? 0.25 : 0; g.beginPath(); g.moveTo(x + Math.cos(a) * l * s, y + Math.sin(a) * l * s); g.quadraticCurveTo(x + Math.cos(a) * l * 0.6, y + Math.sin(a) * l * 0.6 - 2, x + Math.cos(a + (r() - 0.5) * 0.2) * l, y + Math.sin(a) * l); g.stroke(); } };
    const puff = (x, y, rx, ry, a) => { g.save(); g.translate(x, y); g.scale(1, ry / rx); const q = g.createRadialGradient(0, -rx * 0.25, 0, 0, 0, rx); q.addColorStop(0, `rgba(236,242,252,${a})`); q.addColorStop(0.7, `rgba(205,219,242,${a * 0.95})`); q.addColorStop(1, 'rgba(180,200,232,0)'); g.fillStyle = q; g.beginPath(); g.arc(0, 0, rx, 0, 7); g.fill(); g.restore(); };
    // --- сбоку: рисуем в 512×318, растягиваем на всю ячейку
    g.save(); g.scale(1, 512 / 318); g.beginPath(); g.rect(0, 0, 510, 318); g.clip(); g.strokeStyle = '#2c211a';
    for (let i = 0; i < 11; i++) { const a = -Math.PI * (0.06 + 0.88 * i / 10), L = 200; g.lineWidth = 6; g.beginPath(); g.moveTo(256, 268); g.quadraticCurveTo(256 + Math.cos(a) * L * 0.6, 262 + Math.sin(a) * 50, 256 + Math.cos(a) * L, 250 + Math.sin(a) * L * 0.62); g.stroke(); }
    const pts = []; for (let k = 0; k < 4; k++) for (let i = 0; i < 13 - k; i++) { const u = (i + 0.5 * (k % 2) + 0.3 * r()) / (12.5 - k) * 2 - 1, h = 1 - k * 0.27; pts.push([256 + u * 214 * (1 - k * 0.09), 262 - Math.sqrt(Math.max(0, 1 - u * u)) * 176 * h - r() * 10, k, u]); }
    pts.sort((a, b) => b[2] - a[2] || r() - 0.5); for (const [x, y, k, u] of pts) { burst(x, y, 44, 62, -Math.PI * 1.02 + u * 0.4, 0.06 + u * 0.4, 0.42 - k * 0.1, 1.15 - k * 0.2); if (k < 3) puff(x + (r() - 0.5) * 10, y - 9, 21 + r() * 11, 9 + r() * 4, 0.92 - k * 0.16); burst(x, y - 3, 30, 14, -Math.PI * 0.85, -Math.PI * 0.15, 0.2, 0.95); }
    g.restore();
    // --- сверху: снежные лапы кругом
    g.save(); g.beginPath(); g.rect(514, 0, 510, 512); g.clip(); for (let i = 0; i < 78; i++) { const a = i * 2.39996, d = Math.sqrt((78 - i) / 78) * 206, x = 768 + Math.cos(a) * d, y = 256 + Math.sin(a) * d; burst(x, y, 42, 60, 0, TAU, 0, 1); puff(x, y, 26 + r() * 10, 22 + r() * 8, 0.9); burst(x, y, 24, 12, 0, TAU, 0, 1); } g.restore();
    g.fillStyle = '#8a7360'; g.fillRect(970, 458, 54, 54); for (let i = 0; i < 60; i++) { g.fillStyle = r() < 0.5 ? 'rgba(50,36,28,.4)' : 'rgba(190,165,140,.3)'; g.fillRect(970 + r() * 50, 458 + r() * 40, 3, 14); }
    // в прозрачных местах — цвет хвои, иначе мипы дают чёрную кайму
    const d = g.getImageData(0, 0, W, Hh).data, o = new Uint8Array(W * Hh * 4); for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) { const a = ((Hh - 1 - y) * W + x) * 4, b = (y * W + x) * 4, al = d[a + 3]; if (al < 8) { o[b] = 58; o[b + 1] = 74; o[b + 2] = 74; } else { o[b] = d[a]; o[b + 1] = d[a + 1]; o[b + 2] = d[a + 2]; } o[b + 3] = al; }
    const t = new THREE.DataTexture(o, W, Hh, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t;
  }
  function pineGeo(seed, h, pads, side, lean) {
    const r = rng(seed), pos = [], nor = [], uv = [], col = [], tri = (P, N, T, c) => { for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(P[k].x, P[k].y, P[k].z); nor.push(N[k].x, N[k].y, N[k].z); uv.push(T[k][0], T[k][1]); col.push(c, c, c); } };
    const bark = (g) => { const q = g.toNonIndexed(), p = q.attributes.position, n = q.attributes.normal; for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); uv.push(0.975 + 0.012 * Math.sin(i), 0.05); const k = 0.45 + 0.35 * hash(i % 97 + seed); col.push(k, k, k); } };
    const ax = (t) => V(lean * h * t * t + Math.sin(t * 5 + seed) * 0.14, h * t, Math.sin(t * 4 + seed * 2) * 0.18); bark(tube([V(0, -0.9, 0), ax(0.3), ax(0.6), ax(0.96)], [0.3, 0.2, 0.14, 0.05].map((x) => x * h / 8), 7, 7));
    for (let k = 0; k < pads; k++) {
      const last = k === pads - 1, t = last ? 0.95 : 0.42 + 0.5 * k / (pads - 1), a = k * 2.4 + r() * 0.8, out = last ? 0 : 0.3 * h * (1.2 - 0.8 * (t - 0.42) / 0.5) * (0.75 + 0.45 * r()), c = ax(t).add(V(Math.cos(a) * out, 0.02 * h + out * 0.16, Math.sin(a) * out)), w = h * (0.135 + 0.075 * r()) * (last ? 1.35 : 1), hh = w * 0.52, cc = 0.82 + 0.3 * r();
      if (out > 0) bark(tube([ax(t - 0.06), ax(t - 0.02).lerp(c, 0.55).add(V(0, -0.15, 0)), c.clone().add(V(0, -hh * 0.35, 0))], [0.085, 0.055, 0.03].map((x) => x * h / 8), 5, 3));
      for (let i = 0; i < side; i++) { const q = (i + r() * 0.5) / side * Math.PI, dx = Math.cos(q), dz = Math.sin(q), y0 = -hh * 0.52 + (r() - 0.5) * 0.1 * w, tl = (r() - 0.5) * 0.24, P = [[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([u, v]) => V(c.x + dx * u * w - dz * tl * v * hh, c.y + y0 + v * hh * 1.5 + u * tl * w * 0.4, c.z + dz * u * w + dx * tl * v * hh)), N = P.map((p, n) => V((p.x - c.x) / w * 0.75, n > 1 ? 1 : 0.35, (p.z - c.z) / w * 0.75).normalize()), fl = r() < 0.5; tri(P, N, fl ? [[0.004, 0.004], [0.494, 0.004], [0.494, 0.994], [0.004, 0.994]] : [[0.494, 0.004], [0.004, 0.004], [0.004, 0.994], [0.494, 0.994]], cc * (0.9 + 0.2 * r())); }
      { const q = r() * TAU, s = w * 0.9, C = V(c.x, c.y + hh * 0.55, c.z), n = 7; for (let i = 0; i < n; i++) { const P = [C], N = [V(0, 1, 0)], T = [[0.752, 0.5]]; for (const m of [i, i + 0.5, i + 1]) { const a = m / n * TAU; P.push(V(c.x + Math.cos(a) * s, c.y - hh * 0.12, c.z + Math.sin(a) * s)); N.push(V(Math.cos(a) * 0.6, 0.8, Math.sin(a) * 0.6)); T.push([0.752 + Math.cos(a + q) * 0.225, 0.5 + Math.sin(a + q) * 0.45]); } tri(P, N, T, cc); } }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g;
  }
  function forest() {
    const m = mat({ leaf: true, snow: 0, roughness: 0.95, grain: 0.15, side: THREE.DoubleSide, map: pineTexture(), alphaTest: 0.32, alphaToCoverage: true }), r = rng(5), spots = [], near = [];
    const free = (x, z, d) => Math.hypot(x, z) < 61 && deckDist(x, z) > 3.4 && PATH_UP.near(x, z).d > 3.2 && PATH_DN.near(x, z).d > 3.4 && (x > -14 || ROAD.near(x, z).d > 3.2) && Math.hypot((x + 1) / 37, (z + 15) / 16.5) > 1 && Math.hypot(x - VILLAGE.x, z - VILLAGE.z) > 9 && !(z > 33 && x > -17 && x < 11) && !spots.concat(near).some((p) => Math.hypot(p[0] - x, p[1] - z) < d);
    // именные деревья — рамка кадра
    for (const p of [[12.4, 29.6, 1.1, 0.4], [16.5, 23.5, 0.95, 2.2], [-17.6, 30.6, 1.1, 3.6], [-21.5, 24, 0.95, 1.2], [27.5, 8.5, 0.95, 4.4], [-11.6, 15.5, 0.62, 0.2], [12.8, 12.5, 0.72, 5.1]]) near.push(p);
    const groves = [[-22, 18, 9], [18, 14, 10], [-12, 36, 7], [30, 6, 9], [-48, -14, 8], [36, 16, 10], [-30, 26, 12], [22, 36, 12], [0, -36, 26], [-34, -30, 14], [28, -34, 12]], want = Math.round(46 * det);
    for (let i = 0; i < 3000 && spots.length < want; i++) { const g = groves[Math.floor(r() * groves.length)], a = r() * TAU, d = Math.sqrt(r()) * g[2], x = g[0] + Math.cos(a) * d, z = g[1] + Math.sin(a) * d; if (free(x, z, 2.4) && H(x, z) > 2 && H(x, z) < 30 && steep(x, z) < 1.15) spots.push([x, z, 0.55 + r() * 0.5, r() * TAU]); }
    const mk = (geo, list) => { const im = new THREE.InstancedMesh(geo, m, list.length), o = new THREE.Object3D(), c = new THREE.Color(); list.forEach(([x, z, s, ry], i) => { o.position.set(x, H(x, z) - 0.15, z); o.rotation.set((hash(i + 3) - 0.5) * 0.08, ry, (hash(i + 9) - 0.5) * 0.08); o.scale.set(s, s * (0.9 + 0.25 * hash(i * 3.3)), s); o.updateMatrix(); im.setMatrixAt(i, o.matrix); const k = 0.8 + 0.4 * hash(i * 1.7); im.setColorAt(i, c.setRGB(k, k * (0.95 + 0.1 * hash(i)), k * 0.95)); }); im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); root.add(im); return im; };
    mk(pineGeo(11, 8.6, 11, 6, 0.05), near); mk(pineGeo(23, 7.6, 7, 4, 0.07), spots); return { near, spots };
  }
  function rocks() {
    const g = new THREE.IcosahedronGeometry(1, det < 0.7 ? 1 : 2); g.deleteAttribute('uv'); g.deleteAttribute('normal'); const g2 = mergeVertices(g, 1e-3), p = g2.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.62 + 0.75 * noise(x * 1.5 + 9 + y, z * 1.5 + 4 - y * 0.7); p.setXYZ(i, x * k, Math.max(-0.4, y * k * 0.85), z * k); } g2.computeVertexNormals();
    const r = rng(99), L = [[-9.6, 35.4, 0.8], [-10.4, 34.2, 0.5], [4.6, 34.6, 0.75], [5.3, 35.6, 0.45], [-9.4, 24.4, 1.3]]; for (let i = 0; i < 4000 && L.length < 34 * det; i++) { const x = (r() - 0.5) * 104, z = (r() - 0.5) * 104; if (Math.hypot(x, z) > 60 || deckDist(x, z) < 2.5 || z > 33 && x > -12 && x < 7 || PATH_UP.near(x, z).d < 3 || PATH_DN.near(x, z).d < 2.4 || ROAD.near(x, z).d < 3 || Math.hypot((x + 1) / 36, (z + 15) / (z > -15 ? 24 : 14.5)) < 1.02 || Math.hypot(x - VILLAGE.x, z - VILLAGE.z) < 11 || steep(x, z) > 0.75) continue; L.push([x, z, 0.6 + r() * r() * 1.7]); }
    const m = mat({ snow: 1, roughness: 0.9, grain: 0.3, rock: true, vertexColors: false, color: 0x6c6964 }), im = new THREE.InstancedMesh(g2, m, L.length), o = new THREE.Object3D(); L.forEach(([x, z, s], i) => { o.position.set(x, H(x, z) - s * 0.2, z); o.rotation.set((hash(i) - 0.5) * 0.5, hash(i + 5) * 6, (hash(i + 11) - 0.5) * 0.5); o.scale.set(s * (0.9 + 0.6 * hash(i + 1)), s * (0.8 + 0.4 * hash(i + 2)), s); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }); im.receiveShadow = true; im.userData.snowy = true; im.computeBoundingSphere(); root.add(im);
  }

  // ==================== двое ====================
  // Локально: спиной к камере (+Z), лицом к небу (−Z). Кости — жёсткие: корпус, голова, рука, концы шарфа.
  function people() {
    const parts = [], bones = [], J = {}; const bone = (n, parent, p) => { const b = new THREE.Bone(); b.position.copy(p); (parent || null)?.add(b); J[n] = b; bones.push(b); b.userData.i = bones.length - 1; return b; };
    const base = new THREE.Group(); base.position.set(-3.25, DECK_Y, 33.2); base.rotation.y = -0.16; root.add(base);
    const he = bone('he', null, V(0.36, 0, 0)), she = bone('she', null, V(-0.36, 0, 0.02)); base.add(he, she); 
    bone('heHead', he, V(0, 1.56, 0)); bone('heArm', he, V(0.22, 1.43, 0)); bone('heTail', he, V(0.02, 1.5, 0.1)); bone('sheHead', she, V(0, 1.43, 0)); bone('sheTail', she, V(-0.03, 1.38, 0.1));
    const add = (g, b, c) => { const q = g.index ? g.toNonIndexed() : g, n = q.attributes.position.count; if (q.attributes.uv) q.deleteAttribute('uv'); const col = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), cc = new THREE.Color(), p = q.attributes.position; for (let i = 0; i < n; i++) { cc.set(typeof c === 'function' ? c(p.getX(i), p.getY(i), p.getZ(i)) : c); col.set([cc.r, cc.g, cc.b], i * 3); si[i * 4] = J[b].userData.i; sw[i * 4] = 1; } q.setAttribute('color', new THREE.BufferAttribute(col, 3)); q.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); q.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); parts.push(q); };
    const sg = Math.round(18 * det) + 8, folds = (k, a0, n = 7) => (a) => 1 + k * Math.sin(a * n + a0) * 0.5 + k * 0.5 * Math.sin(a * 3 + a0 * 2);
    const knit = (c, f = 60) => { const A = new THREE.Color(c); return (x, y, z) => A.clone().multiplyScalar(0.82 + 0.3 * (0.5 + 0.5 * Math.sin(Math.atan2(z, x) * 26)) * (0.7 + 0.3 * Math.sin(y * f))); };
    // --- он: верблюжье пальто, тёмная шапка, бордовый шарф; правой рукой показывает на звёзды
    { const X = 0.36, coat = new THREE.Color(0x39404f), cf = (x, y, z) => coat.clone().multiplyScalar(0.86 + 0.22 * noise(x * 9, y * 5) - (Math.abs(x - X) < 0.012 && z > 0.08 && y < 0.98 ? 0.45 : 0));
      for (const s of [-1, 1]) { add(at(loft([{ y: 0, rx: 0.075, rz: 0.08 }, { y: 0.09, rx: 0.07, rz: 0.075 }, { y: 0.24, rx: 0.075, rz: 0.08 }, { y: 0.27, rx: 0.07, rz: 0.07 }], 10), X + s * 0.105, 0, 0), 'he', 0x2a1c14); add(at(ball(0.075, 0.055, 0.15, 10, 6), X + s * 0.105, 0.05, -0.06), 'he', 0x2a1c14); add(at(loft([{ y: 0.24, rx: 0.075, rz: 0.08 }, { y: 0.7, rx: 0.095, rz: 0.1 }], 10), X + s * 0.1, 0, 0), 'he', 0x23262f); }
      add(at(loft([{ y: 0.58, rx: 0.2, rz: 0.13 }, { y: 0.56, rx: 0.285, rz: 0.205, m: folds(0.1, 1) }, { y: 0.66, rx: 0.28, rz: 0.2, m: folds(0.08, 1) }, { y: 0.85, rx: 0.255, rz: 0.18, m: folds(0.04, 1) }, { y: 1.02, rx: 0.236, rz: 0.166 }, { y: 1.2, rx: 0.25, rz: 0.17 }, { y: 1.34, rx: 0.262, rz: 0.168 }, { y: 1.43, rx: 0.238, rz: 0.148 }, { y: 1.495, rx: 0.15, rz: 0.115 }, { y: 1.53, rx: 0.085, rz: 0.085 }], sg), X, 0, 0), 'he', cf);
      add(at(new THREE.BoxGeometry(0.2, 0.035, 0.02), X, 1.03, 0.165), 'he', 0x2c323e); for (const s of [-1, 1]) add(at(ball(0.013, 0.013, 0.008, 6, 4), X + s * 0.07, 1.03, 0.18), 'he', 0x2a1c14);
      add(at(loft([{ y: 1.47, rx: 0.13, rz: 0.115 }, { y: 1.5, rx: 0.155, rz: 0.14 }, { y: 1.55, rx: 0.135, rz: 0.128 }, { y: 1.585, rx: 0.12, rz: 0.115 }, { y: 1.6, rx: 0.08, rz: 0.08 }], sg), X, 0, 0.005), 'he', knit(0xa87a34));
      add(at(loft([{ y: 1.52, x: 0.0, z: 0.12, rx: 0.058, rz: 0.02 }, { y: 1.4, x: 0.006, z: 0.178, rx: 0.062, rz: 0.018 }, { y: 1.22, x: 0.012, z: 0.196, rx: 0.066, rz: 0.017 }, { y: 1.02, x: 0.02, z: 0.2, rx: 0.07, rz: 0.017 }, { y: 0.985, x: 0.02, z: 0.2, rx: 0.075, rz: 0.012 }], 10), X, 0, 0), 'heTail', (x, y) => (Math.abs((y - 1.06) % 0.09) < 0.02 && y < 1.2 ? new THREE.Color(0x5a4326) : new THREE.Color(0xa87a34)));
      // голова, волосы, шапка
      add(at(ball(0.088, 0.118, 0.1, 14, 10), X, 1.685, -0.008), 'heHead', 0xc98f6e); add(at(ball(0.094, 0.075, 0.1, 14, 8), X, 1.67, 0.012), 'heHead', 0x2e2019); for (const s of [-1, 1]) add(at(ball(0.014, 0.028, 0.018, 6, 5), X + s * 0.09, 1.675, 0), 'heHead', 0xb97d5e);
      add(at(loft([{ y: 1.7, rx: 0.103, rz: 0.113 }, { y: 1.715, rx: 0.112, rz: 0.122 }, { y: 1.755, rx: 0.111, rz: 0.121 }, { y: 1.768, rx: 0.103, rz: 0.113 }, { y: 1.81, rx: 0.094, rz: 0.104 }, { y: 1.842, rx: 0.066, rz: 0.074 }, { y: 1.855, rx: 0.004, rz: 0.004 }], sg), X, 0, 0.004), 'heHead', knit(0x4a4f58, 40));
      // рука на звёзды
      add(tube([V(X + 0.17, 1.41, 0.01), V(X + 0.27, 1.45, -0.03), V(X + 0.41, 1.62, -0.13), V(X + 0.52, 1.83, -0.26)], [0.088, 0.078, 0.062, 0.052], 12, 9), 'heArm', cf); add(tube([V(X + 0.507, 1.805, -0.245), V(X + 0.53, 1.85, -0.272)], [0.058, 0.056], 12, 1), 'heArm', 0x2c323e); add(at(ball(0.04, 0.05, 0.034, 10, 7), X + 0.55, 1.892, -0.3, -0.5, 0, -0.35), 'heArm', 0x4a3222); add(tube([V(X + 0.555, 1.905, -0.305), V(X + 0.6, 1.99, -0.36)], [0.017, 0.012], 7, 2), 'heArm', 0x4a3222); add(tube([V(X + 0.535, 1.885, -0.3), V(X + 0.505, 1.93, -0.32)], [0.016, 0.012], 6, 2), 'heArm', 0x4a3222);
      // левая рука — к её руке
      add(tube([V(X - 0.17, 1.4, 0), V(X - 0.27, 1.3, 0.01), V(X - 0.315, 1.08, 0), V(X - 0.335, 0.9, -0.02)], [0.085, 0.076, 0.06, 0.05], 12, 9), 'he', cf); add(tube([V(X - 0.333, 0.915, -0.02), V(X - 0.337, 0.87, -0.022)], [0.056, 0.054], 12, 1), 'he', 0x2c323e); add(at(ball(0.036, 0.052, 0.038, 10, 7), X - 0.345, 0.832, -0.028, 0, 0, 0.2), 'he', 0x4a3222); }
    // --- она: кремовое пальто с поясом, красная шапка с помпоном, длинные волосы
    { const X = -0.36, coat = new THREE.Color(0xd9c7ab), cf = (x, y, z) => coat.clone().multiplyScalar(0.86 + 0.2 * noise(x * 9 + 4, y * 5)), hair = (x, y, z) => mix(0x3a2214, 0x7a4c2a, 0.5 + 0.5 * Math.sin((x - X) * 150 + Math.sin(y * 14) * 1.4)).multiplyScalar(0.75 + 0.4 * noise(x * 30, y * 6));
      for (const s of [-1, 1]) { add(at(loft([{ y: 0, rx: 0.062, rz: 0.07 }, { y: 0.1, rx: 0.056, rz: 0.062 }, { y: 0.33, rx: 0.065, rz: 0.069 }, { y: 0.335, rx: 0.076, rz: 0.08 }, { y: 0.4, rx: 0.078, rz: 0.082 }, { y: 0.42, rx: 0.05, rz: 0.05 }], 10), X + s * 0.085, 0, 0), 'she', (x, y) => (y > 0.332 ? 0xe9e2d4 : 0x5a3420)); add(at(ball(0.062, 0.05, 0.125, 10, 6), X + s * 0.085, 0.045, -0.05), 'she', 0x5a3420); add(at(loft([{ y: 0.36, rx: 0.05, rz: 0.055 }, { y: 0.66, rx: 0.075, rz: 0.08 }], 10), X + s * 0.08, 0, 0), 'she', 0x2b2830); }
      add(at(loft([{ y: 0.56, rx: 0.2, rz: 0.14 }, { y: 0.54, rx: 0.305, rz: 0.24, m: folds(0.16, 0.4, 8) }, { y: 0.66, rx: 0.28, rz: 0.215, m: folds(0.13, 0.4, 8) }, { y: 0.82, rx: 0.235, rz: 0.178, m: folds(0.07, 0.4, 8) }, { y: 0.965, rx: 0.186, rz: 0.142 }, { y: 1.08, rx: 0.196, rz: 0.146 }, { y: 1.21, rx: 0.215, rz: 0.152 }, { y: 1.3, rx: 0.202, rz: 0.136 }, { y: 1.365, rx: 0.13, rz: 0.105 }, { y: 1.4, rx: 0.075, rz: 0.075 }], sg), X, 0, 0), 'she', cf);
      add(at(loft([{ y: 0.945, rx: 0.186, rz: 0.144 }, { y: 0.95, rx: 0.199, rz: 0.156 }, { y: 0.995, rx: 0.199, rz: 0.155 }, { y: 1.0, rx: 0.186, rz: 0.143 }], sg), X, 0, 0), 'she', 0x8a6a48); add(at(tube([V(0, 0, 0), V(-0.03, -0.09, 0.02), V(-0.02, -0.2, 0.035)], [0.022, 0.024, 0.02], 6, 5), X - 0.02, 0.97, 0.155), 'she', 0x8a6a48); add(at(tube([V(0, 0, 0), V(0.04, -0.07, 0.02), V(0.05, -0.16, 0.035)], [0.022, 0.024, 0.02], 6, 5), X - 0.02, 0.97, 0.155), 'she', 0x8a6a48);
      add(at(loft([{ y: 1.33, rx: 0.13, rz: 0.118 }, { y: 1.37, rx: 0.168, rz: 0.156 }, { y: 1.42, rx: 0.155, rz: 0.148 }, { y: 1.465, rx: 0.13, rz: 0.13 }, { y: 1.49, rx: 0.08, rz: 0.08 }], sg), X, 0, 0.005), 'she', knit(0xb12a2a)); add(at(loft([{ y: 1.38, x: -0.05, z: 0.13, rx: 0.052, rz: 0.02 }, { y: 1.24, x: -0.09, z: 0.176, rx: 0.056, rz: 0.018 }, { y: 1.06, x: -0.11, z: 0.18, rx: 0.06, rz: 0.017 }, { y: 0.9, x: -0.12, z: 0.205, rx: 0.064, rz: 0.017 }, { y: 0.87, x: -0.12, z: 0.205, rx: 0.068, rz: 0.012 }], 10), X, 0, 0), 'sheTail', (x, y) => (Math.abs((y - 0.94) % 0.08) < 0.018 && y < 1.08 ? new THREE.Color(0xf0e6d2) : new THREE.Color(0xb12a2a)));
      add(at(ball(0.082, 0.11, 0.095, 14, 10), X, 1.555, -0.012), 'sheHead', 0xd9a484);
      add(at(loft([{ y: 1.6, rx: 0.096, rz: 0.1 }, { y: 1.52, rx: 0.103, rz: 0.098, z: 0.012 }, { y: 1.44, rx: 0.108, rz: 0.075, z: 0.05 }, { y: 1.34, rx: 0.112, rz: 0.05, z: 0.118 }, { y: 1.22, rx: 0.106, rz: 0.042, z: 0.158, m: (a) => 1 + 0.07 * Math.sin(a * 9) }, { y: 1.12, rx: 0.086, rz: 0.032, z: 0.16, m: (a) => 1 + 0.14 * Math.sin(a * 9) }, { y: 1.05, rx: 0.045, rz: 0.018, z: 0.158 }, { y: 1.03, rx: 0.004, rz: 0.004, z: 0.156 }].reverse(), sg + 4), X + 0.012, 0, 0.012), 'sheHead', hair);
      add(at(loft([{ y: 1.565, rx: 0.1, rz: 0.108 }, { y: 1.58, rx: 0.11, rz: 0.118 }, { y: 1.625, rx: 0.109, rz: 0.117 }, { y: 1.64, rx: 0.1, rz: 0.108 }, { y: 1.69, rx: 0.09, rz: 0.098 }, { y: 1.725, rx: 0.062, rz: 0.068 }, { y: 1.738, rx: 0.004, rz: 0.004 }], sg), X, 0, 0.004), 'sheHead', knit(0xb12a2a, 40)); { const p = new THREE.IcosahedronGeometry(0.05, 2); const q = p.attributes.position; for (let i = 0; i < q.count; i++) { const k = 0.85 + 0.35 * hash(Math.round(q.getX(i) * 900) + Math.round(q.getY(i) * 900) * 3 + Math.round(q.getZ(i) * 900) * 7); q.setXYZ(i, q.getX(i) * k, q.getY(i) * k, q.getZ(i) * k); } p.computeVertexNormals(); add(at(p, X, 1.77, 0.01), 'sheHead', 0xf3ead8); }
      // правая рука держит его руку, левая прижата к груди
      add(tube([V(X + 0.145, 1.27, 0), V(X + 0.235, 1.18, 0.01), V(X + 0.29, 1.0, 0), V(X + 0.335, 0.875, -0.012)], [0.074, 0.066, 0.052, 0.044], 12, 9), 'she', cf); add(tube([V(X + 0.33, 0.888, -0.012), V(X + 0.342, 0.855, -0.014)], [0.05, 0.05], 10, 1), 'she', 0xf3ead8); add(at(ball(0.034, 0.048, 0.036, 10, 7), X + 0.36, 0.818, -0.012, 0, 0, -0.35), 'she', 0xb12a2a);
      add(tube([V(X - 0.145, 1.27, 0), V(X - 0.25, 1.14, 0.03), V(X - 0.245, 1.0, -0.03), V(X - 0.13, 1.05, -0.17)], [0.074, 0.068, 0.056, 0.046], 12, 9), 'she', cf); add(at(ball(0.036, 0.045, 0.035, 8, 6), X - 0.09, 1.09, -0.19), 'she', 0xb12a2a); }
    const geo = mergeGeometries(parts), m = mat({ snow: 0, roughness: 0.92, grain: 0.18, lamp: 1.25 }); const mesh = new THREE.SkinnedMesh(geo, m); mesh.castShadow = mesh.receiveShadow = true; mesh.userData.noSnow = true; mesh.frustumCulled = false; base.add(mesh); base.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(bones)); 
    const w = (t, f, p) => Math.sin(t * f + p);
    return { base, update(t) { // дыхание, лёгкое переминание, рука плавно ведёт по небу
      J.he.rotation.set(-0.012 + 0.006 * w(t, 0.9, 0), 0, 0.012 * w(t, 0.55, 1)); J.she.rotation.set(-0.01 + 0.006 * w(t, 1.05, 2), 0, -0.022 + 0.012 * w(t, 0.55, 0.4));
      J.heHead.rotation.set(0.3 + 0.03 * w(t, 0.5, 2), -0.2 + 0.07 * w(t, 0.32, 0.5), 0.03); J.sheHead.rotation.set(0.33 + 0.03 * w(t, 0.45, 0), -0.16 + 0.12 * w(t, 0.27, 1.7), -0.17 + 0.02 * w(t, 0.6, 1));
      J.heArm.rotation.set(0.035 * w(t, 0.62, 0.2), 0.1 * w(t, 0.31, 0.6), 0.05 * w(t, 0.47, 1.2)); J.heTail.rotation.set(-0.06 - 0.045 * w(t, 1.7, 0) - 0.015 * w(t, 3.9, 1), 0, 0.03 * w(t, 1.2, 1)); J.sheTail.rotation.set(-0.06 - 0.045 * w(t, 1.6, 2) - 0.015 * w(t, 4.3, 0), 0, 0.04 * w(t, 1.1, 0));
    } };
  }

  // ==================== пар: кружки, термос, дыхание ====================
  function makeSteam() {
    const src = [...bench.src.map((p) => [p, 1.15, 0.052, 0.5, 9]), [V(-3.62, DECK_Y + 1.6, 32.95), 0.9, 0.05, 0.42, 5], [V(-2.92, DECK_Y + 1.72, 32.85), 0.9, 0.05, 0.42, 5]], a = [], b = []; src.forEach(([p, h, s, i, n], k) => { for (let j = 0; j < n; j++) { a.push(p.x, p.y, p.z, h); b.push(j / n + k * 0.137, s, i, k > 1 ? 1 : 0); } });
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(2, 2); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('aA', new THREE.InstancedBufferAttribute(new Float32Array(a), 4)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(new Float32Array(b), 4));
    const m = new THREE.ShaderMaterial({ uniforms: { uTime: U.uTime }, transparent: true, depthWrite: false, ...ADD, vertexShader: `attribute vec4 aA,aB; uniform float uTime; varying vec2 q; varying float v; void main(){ float L=aB.w>.5?3.4:2.6; float c=uTime/L+aB.x; float a=fract(c), n=floor(c); if(aB.w>.5) a=clamp(a*2.2-aB.x*.35,0.,1.); vec3 p=aA.xyz; p.y+=aA.w*a*(.6+.4*a); p.z-=aB.w*a*.5; float s1=sin(n*12.9+aB.x*78.)*3.; p.x+=(sin(a*5.+s1)+.5*sin(a*11.+s1*2.))*.075*a+.05*a; v=smoothstep(0.,.14,a)*pow(1.-a,1.5)*aB.z; q=position.xy; vec4 e=modelViewMatrix*vec4(p,1.); e.xy+=position.xy*(aB.y+.17*a); gl_Position=projectionMatrix*e; }`,
      fragmentShader: `varying vec2 q; varying float v; void main(){ float r=dot(q,q); if(r>1.) discard; float a=(1.-r); gl_FragColor=vec4(vec3(1.,.86,.72)*a*a*v*.42,0.); }` });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 18; root.add(mesh);
  }

  // ==================== машинка на серпантине ====================
  function makeCar() {
    const g = new THREE.Group(); g.userData.noSnow = true; root.add(g); const b = new kit.Builder(), body = M.gen, red = 0x9a2f28, cr = 0xe9dfca; // лицом к +Z
    b.add(body, loft([{ y: 0.28, rx: 0.7, rz: 1.55 }, { y: 0.42, rx: 0.8, rz: 1.72 }, { y: 0.72, rx: 0.8, rz: 1.7 }, { y: 0.9, rx: 0.74, rz: 1.5 }, { y: 0.95, rx: 0.3, rz: 0.8 }], 20), null, red); b.add(body, loft([{ y: 0.88, rx: 0.7, rz: 1.02, z: -0.2 }, { y: 1.3, rx: 0.6, rz: 0.8, z: -0.24 }, { y: 1.4, rx: 0.5, rz: 0.68, z: -0.24 }, { y: 1.43, rx: 0.05, rz: 0.1, z: -0.24 }], 18), null, (x, y) => (y > 1.26 ? cr : 0x2a3340));
    for (const [x, z] of [[-0.72, 1.0], [0.72, 1.0], [-0.72, -1.05], [0.72, -1.05]]) { b.cyl(body, 0.31, 0.31, 0.2, 12, { x, y: 0.31, z, rz: Math.PI / 2 }, 0x15161a); b.cyl(body, 0.14, 0.14, 0.22, 8, { x, y: 0.31, z, rz: Math.PI / 2 }, cr); }
    for (let i = 0; i < 4; i++) b.cone(body, 0.36 - i * 0.07, 0.72, 8, { y: 1.68, z: 0.35 - i * 0.42, rx: -Math.PI / 2 }, i % 2 ? 0x3f6a45 : 0x355c3c); // ёлка на крыше
    for (const x of [-0.48, 0.48]) { b.sphere(M.glow, 0.13, { x, y: 0.66, z: 1.56 }, hdr(6, 4.6, 2.6), 8, 6); b.sphere(M.glow, 0.08, { x, y: 0.7, z: -1.58 }, hdr(2.6, 0.18, 0.08), 6, 5); } b.build(g);
    const h = halosAt([{ x: -0.48, y: 0.66, z: 1.75, color: 0xffd9a0, size: 1.7, i: 0.9 }, { x: 0.48, y: 0.66, z: 1.75, color: 0xffd9a0, size: 1.7, i: 0.9 }, { x: 0, y: 0.7, z: -1.75, color: 0xff3a1a, size: 0.9, i: 0.35 }, { x: 0, y: 0.35, z: 4.2, color: 0xffc070, size: 3.4, i: 0.4 }]); g.add(h);
    const p = V(), t2 = V(), L = 58; // весь подъём — 58 с; в t≈21–27 машина на витке, видном из кадра
    return { update(t) { const u = (((t + 5.5) / L) % 1 + 1) % 1; ROAD.c.getPointAt(u, p); ROAD.c.getTangentAt(u, t2); g.position.copy(p); g.position.y += 0.02; g.rotation.set(0, Math.atan2(t2.x, t2.z), 0); g.rotateX(-Math.asin(clamp(t2.y, -1, 1))); g.visible = u > 0.02 && u < 0.985; } };
  }

  // ==================== приглашение из звёзд ====================
  function starText() {
    const lines0 = (config.invite?.stars?.length ? config.invite.stars : ['Приглашаю тебя', 'на свидание', 'под звёздами']).map(String), FONT = 'Georgia, "Times New Roman", serif', EM = 96, LH = 1.3;
    const mc = document.createElement('canvas').getContext('2d'); mc.font = `${EM}px ${FONT}`; const width = (s) => mc.measureText(s).width / EM + s.length * 0.012;
    const wrap = (k) => { const w = lines0.join(' ').split(/\s+/), W = w.map(width), n = w.length; if (k > n) return null; let best = null; const go = (i, left, acc) => { if (left === 1) { const l = [...acc, w.slice(i).join(' ')], m = Math.max(...l.map(width)); if (!best || m < best.m) best = { l, m }; return; } for (let j = i + 1; j <= n - left + 1; j++) go(j, left - 1, [...acc, w.slice(i, j).join(' ')]); }; if (n > 14) return null; go(0, k, []); return best.l; };
    const M0 = { w: Math.max(...lines0.map(width)), h: (lines0.length - 1) * LH + 0.95 };
    // подбираем раскладку строк, дающую самый крупный кегль в отведённом окне
    function layout(asp) {
      const narrow = asp < 1, D = narrow ? 58 : 70, th = tanV(asp), box = narrow ? { x: 0, y0: 0.13, y1: 0.78, w: 0.86 } : { x: 0, y0: 0.215, y1: 0.84, w: Math.min(0.62, 1.12 / asp) }, W = 2 * box.w * th * asp * D, Hh = (box.y1 - box.y0) * th * D; let best = { l: lines0, f: Math.min(W / M0.w, Hh / M0.h) };
      if (narrow) for (let k = 2; k <= 6; k++) { const l = wrap(k); if (!l) continue; const f = Math.min(W / Math.max(...l.map(width)), Hh / ((l.length - 1) * LH + 0.95)); if (f > best.f * 1.1) best = { l, f }; }
      const h = ((best.l.length - 1) * LH + 0.95) * best.f / (th * D); const yc = narrow ? box.y0 + h / 2 + (box.y1 - box.y0 - h) * 0.35 : (box.y0 + box.y1) / 2; return { ...best, D, asp, box, yc, h };
    }
    const cap = Math.round(6400 * det), geo = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(2, 2); geo.index = q.index; geo.setAttribute('position', q.attributes.position); const aS = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3), aE = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), aR = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); geo.setAttribute('aS', aS); geo.setAttribute('aE', aE); geo.setAttribute('aR', aR);
    const u = { uTime: U.uTime, uT: { value: 0 }, uFade: { value: 1 }, uPx: { value: 0.001 }, uK: { value: 1 }, uO: { value: V() }, uR: { value: CAM.r }, uU: { value: CAM.u } };
    const m = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, ...ADD, vertexShader: `attribute vec3 aS; attribute vec4 aE,aR; uniform vec3 uO,uR,uU; uniform float uT,uTime,uPx,uK; varying vec2 q; varying vec3 c; varying float vk;
      void main(){ float k=clamp((uT-aR.x)/1.25,0.,1.), e=k*k*(3.-2.*k), e2=1.-pow(1.-k,2.6); vec3 E=uO+(uR*aE.x+uU*aE.y)*uK; vec3 p=vec3(mix(aS.x,E.x,e),mix(aS.y,E.y,e2),mix(aS.z,E.z,e));
        float w=(1.-e)*k*4.*(.35+.65*aR.y); float an=(1.-e)*(1.4+aR.y); vec2 d=vec2(cos(an+aR.y*40.),sin(an+aR.y*40.)); p.xz+=d*w*1.7; p.y+=sin(aR.y*50.+k*7.)*w*.5;
        float tw=1.+.32*sin(uTime*(1.3+2.6*aR.y)+aR.y*90.)*step(.0,k); float land=(uT-aR.x)-1.2; float fl=1.+1.1*step(0.,land)*exp(-land*4.5);
        vk=aR.z; float s=aE.w*(aR.z>.5?3.4:1.)*mix(.75,1.,e); vec4 v=modelViewMatrix*vec4(p,1.); float px=-v.z*uPx, s2=max(s,px*1.15); c=mix(vec3(1.,.93,.80),vec3(1.,.72,.36),aR.w)*tw*fl*smoothstep(0.,.10,k)*mix(.7,1.,e)*(s*s)/(s2*s2); q=position.xy; v.xy+=position.xy*s2; gl_Position=projectionMatrix*v; if(k<=0.) gl_Position=vec4(2.,2.,2.,1.); }`,
      fragmentShader: `varying vec2 q; varying vec3 c; varying float vk; uniform float uFade; void main(){ float r=dot(q,q); if(r>1.) discard; float a; if(vk>.5){ a=exp(-r*70.)*1.6+exp(-r*12.)*.16*(1.-r); vec2 b=abs(q); a+=(exp(-b.x*34.)*exp(-b.y*5.)+exp(-b.y*34.)*exp(-b.x*5.))*.55*(1.-r); } else { a=(1.-r); a=a*a*.9; } gl_FragColor=vec4(c*a*uFade*2.05,0.); }` });
    const mesh = new THREE.Mesh(geo, m); mesh.frustumCulled = false; mesh.renderOrder = 22; root.add(mesh);
    // мягкое сияние под буквами: держит читаемость поверх Млечного Пути
    const gc = document.createElement('canvas'), tx = new THREE.CanvasTexture(gc); tx.minFilter = THREE.LinearFilter; tx.generateMipmaps = false; const gu = { t: { value: tx }, uT: u.uT, uFade: u.uFade };
    const gm = new THREE.ShaderMaterial({ uniforms: gu, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `varying vec2 u; uniform sampler2D t; uniform float uT,uFade; void main(){ vec4 x=texture2D(t,u); float k=smoothstep(0.,.9,uT-1.15-u.x*.75)*uFade; gl_FragColor=vec4((vec3(1.,.70,.36)*x.r*.23+vec3(1.,.62,.30)*x.g*.05)*k,(x.g*.40+x.r*.24)*k); }` });
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), gm); glow.frustumCulled = false; glow.renderOrder = 21; root.add(glow); const cache = {}; let cur = 0;
    function build(asp) {
      const L = layout(asp), key = L.l.join('|'), W = Math.max(...L.l.map(width)), PAD = 0.7, TW = W + 2 * PAD, TH = (L.l.length - 1) * LH + 1 + 2 * PAD;
      if (!cache[key]) {
        const px = 72, cw = Math.ceil(TW * px), ch = Math.ceil(TH * px), c = document.createElement('canvas'); c.width = cw; c.height = ch; const g = c.getContext('2d', { willReadFrequently: true });
        const draw = (g2, k, dx = 0) => { g2.font = `${px * k}px ${FONT}`; g2.textBaseline = 'alphabetic'; g2.textAlign = 'center'; g2.lineJoin = 'round'; L.l.forEach((s, i) => { const x = cw * k / 2 + dx, y = (PAD + 0.76 + i * LH) * px * k; g2.lineWidth = px * k * 0.022; g2.strokeText(s, x, y); g2.fillText(s, x, y); }); };
        g.fillStyle = g.strokeStyle = '#fff'; draw(g, 1); const d = g.getImageData(0, 0, cw, ch).data, on = (x, y) => x >= 0 && y >= 0 && x < cw && y < ch && d[((y | 0) * cw + (x | 0)) * 4 + 3] > 110;
        // звёзды: сперва по контуру букв, затем по заливке; равномерно, без слипания
        const r = rng(424), pts = [], cell = 2, grid2 = new Map(), far = (x, y, md) => { const i = Math.floor(x / cell), j = Math.floor(y / cell), n = Math.ceil(md / cell); for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) { const p = grid2.get((i + a) * 4096 + j + b); if (p && (p[0] - x) ** 2 + (p[1] - y) ** 2 < md * md) return false; } return true; }, put = (x, y, e) => { grid2.set(Math.floor(x / cell) * 4096 + Math.floor(y / cell), [x, y]); pts.push([x, y, e]); };
        const sp = px * (det < 0.7 ? 0.034 : 0.028); const edge = [], fill = []; for (let y = 1; y < ch - 1; y++) for (let x = 1; x < cw - 1; x++) if (on(x, y)) (on(x - 1, y) && on(x + 1, y) && on(x, y - 1) && on(x, y + 1) ? fill : edge).push([x + 0.5, y + 0.5]);
        const shuf = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }; for (const [x, y] of shuf(edge)) if (pts.length < cap && far(x, y, sp * (0.9 + 0.9 * r()))) put(x, y, 1); for (const [x, y] of shuf(fill)) if (pts.length < cap && far(x, y, sp * 1.25)) put(x, y, 0);
        // холст сияния: R — узкий ореол, G — широкий; тень вместо filter (работает и в Safari)
        const k = Math.min(1, 1000 / cw), o = document.createElement('canvas'); o.width = Math.ceil(cw * k); o.height = Math.ceil(ch * k); const g2 = o.getContext('2d'); g2.fillStyle = '#000'; g2.fillRect(0, 0, o.width, o.height); g2.globalCompositeOperation = 'lighter'; for (const [col, b, n] of [['#f00', 0.03, 2], ['#0f0', 0.42, 2]]) for (let i = 0; i < n; i++) { g2.save(); g2.shadowColor = col; g2.shadowBlur = b * px * k * 2; g2.shadowOffsetX = o.width * 2; g2.fillStyle = g2.strokeStyle = '#000'; draw(g2, k, -o.width * 2); g2.restore(); }
        cache[key] = { cw, ch, px, pts, cv: o };
      }
      const C = cache[key], r = rng(8128), n = C.pts.length, order = C.cw; place(0, L.yc, asp, L.D, u.uO.value); u.uK.value = L.f;
      C.pts.forEach(([x, y, e], i) => { const X = (x - C.cw / 2) / C.px, Y = -(y - C.ch / 2) / C.px, big = r() < 0.022, a = r() * TAU, d = 12 + Math.sqrt(r()) * 34, sx = Math.cos(a) * d, sz = -8 + Math.sin(a) * d * 0.75; aS.setXYZ(i, sx, Math.max(6, obsHeight(sx, sz)) + r() * 3, sz); aE.setXYZW(i, X, Y, 0, (big ? 0.36 : 0.105 + 0.2 * Math.pow(r(), 2.2) + (e ? 0 : 0.03))); aR.setXYZW(i, 0.05 + 0.62 * (x / order) + 0.12 * r(), r(), big ? 1 : 0, r() < 0.55 ? r() * 0.45 : 0.45 + 0.55 * r()); });
      geo.instanceCount = n; aS.needsUpdate = aE.needsUpdate = aR.needsUpdate = true; gc.width = C.cv.width; gc.height = C.cv.height; gc.getContext('2d').drawImage(C.cv, 0, 0); tx.dispose(); tx.needsUpdate = true;
      glow.matrixAutoUpdate = false; glow.matrix.makeBasis(CAM.r.clone().multiplyScalar(TW * L.f), CAM.u.clone().multiplyScalar(TH * L.f), CAM.f.clone().negate()).setPosition(u.uO.value.clone().addScaledVector(CAM.f, 0.4)); glow.matrixWorldNeedsUpdate = true; text.L = L;
    }
    const text = { L: null, update(t, fade, asp, px) { if (Math.abs(asp - cur) > 0.004) { cur = asp; build(asp); } u.uT.value = t - T.text; u.uFade.value = fade; u.uPx.value = px; mesh.visible = glow.visible = fade > 0.003 && t > T.text; }, get cur() { return cur; } };
    return text;
  }

  // ==================== созвездия и падающие звёзды: один меш отрезков ====================
  function skyLines() {
    // рисунки созвездий: точки [x,y,яркость] и рёбра
    const DIP = { p: [[-1.5, 0.35, 1], [-0.95, 0.5, 0.9], [-0.5, 0.32, 0.9], [0, 0.12, 0.7], [0.1, -0.38, 0.9], [0.78, -0.48, 1], [0.86, 0.12, 1.1]], e: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 3]] }, CAS = { p: [[-1, 0.35, 0.9], [-0.5, -0.3, 1.1], [0, 0.12, 1], [0.45, -0.42, 1.1], [1, 0.2, 0.8]], e: [[0, 1], [1, 2], [2, 3], [3, 4]] }, ORI = { p: [[-0.55, 0.95, 1.2], [0.45, 0.85, 0.9], [-0.2, 0.05, 0.9], [0, 0.0, 1], [0.2, -0.06, 0.9], [-0.42, -0.85, 0.9], [0.6, -0.95, 1.25], [0, 1.3, 0.6]], e: [[0, 2], [1, 4], [2, 3], [3, 4], [2, 5], [4, 6], [0, 7], [1, 7]] }, LYR = { p: [[0, 0.7, 1.3], [0.28, 0.32, 0.6], [-0.1, 0.22, 0.7], [0.35, -0.5, 0.8], [0.02, -0.62, 0.8]], e: [[0, 1], [0, 2], [1, 2], [1, 3], [2, 4], [3, 4]] };
    const cap = 80, NM = 3, g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(2, 2); g.index = q.index; g.setAttribute('position', q.attributes.position); const mk = (n) => new THREE.InstancedBufferAttribute(new Float32Array(cap * n), n), aA = mk(3), aB = mk(3), aC = mk(4); aA.setUsage(THREE.DynamicDrawUsage); aB.setUsage(THREE.DynamicDrawUsage); aC.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aA', aA); g.setAttribute('aB', aB); g.setAttribute('aC', aC);
    const u = { uTime: U.uTime, uT: { value: 0 }, uFade: { value: 1 }, uPx: { value: 0.001 } };
    const m = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, ...ADD, vertexShader: `attribute vec3 aA,aB; attribute vec4 aC; uniform float uT,uTime,uPx,uFade; varying vec2 q; varying vec2 k; varying float b;
      void main(){ q=position.xy; k=vec2(aC.x,0.); vec4 A=modelViewMatrix*vec4(aA,1.), B=modelViewMatrix*vec4(aB,1.); vec4 v;
        if(aC.x<.5){ float gr=clamp((uT-aC.z)/.45,0.,1.); vec2 d=normalize(B.xy/-B.z-A.xy/-A.z+vec2(1e-6)); vec4 E=mix(A,B,gr); v=mix(A,E,q.x*.5+.5); float w=max(aC.w,1.0*uPx*-v.z); v.xy+=vec2(-d.y,d.x)*q.y*w; b=aC.y*uFade*step(.001,gr)*min(1.,aC.w/w*1.4); }
        else if(aC.x<1.5){ float on=smoothstep(0.,.35,uT-aC.z); float tw=1.+.25*sin(uTime*(1.1+fract(aC.z*7.3)*2.)+aC.z*40.); v=A; v.xy+=q*aC.w*(.6+.4*on); b=aC.y*on*tw*uFade; }
        else { vec2 d=normalize(B.xy/-B.z-A.xy/-A.z+vec2(1e-6)); v=mix(A,B,q.x*.5+.5); float w=max(aC.w,1.6*uPx*-v.z); v.xy+=vec2(-d.y,d.x)*q.y*w+d*step(0.,q.x)*w; k.y=length(B.xyz-A.xyz)/w; b=aC.y; }
        gl_Position=projectionMatrix*v; if(b<=0.) gl_Position=vec4(2.,2.,2.,1.); }`,
      fragmentShader: `varying vec2 q; varying vec2 k; varying float b; void main(){ vec3 c; float a; if(k.x<.5){ a=(1.-q.y*q.y)*(.55+.45*smoothstep(1.,.75,abs(q.x))); c=vec3(1.,.80,.50); } else if(k.x<1.5){ float r=dot(q,q); if(r>1.) discard; vec2 p=abs(q); a=exp(-r*60.)*1.8+exp(-r*9.)*.13*(1.-r)+(exp(-p.x*38.)*exp(-p.y*5.)+exp(-p.y*38.)*exp(-p.x*5.))*.5*(1.-r); c=vec3(1.,.90,.72); }
        else { float x=clamp(q.x*.5+.5,0.,1.); float y=max(0.,1.-abs(q.y)); a=pow(x,2.6)*pow(y,mix(3.,1.2,x))*.8; float h=(1.-x)*k.y*.5; a+=exp(-(h*h+q.y*q.y)*3.2)*2.2; c=mix(vec3(.55,.70,1.),vec3(1.,.95,.85),x); } gl_FragColor=vec4(c*a*b,0.); }` });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 21; root.add(mesh); let cur = 0, base = 0;
    function build(asp) { // [фигура, x, y (доли экрана), размер (доля высоты), наклон, задержка]
      const nar = asp < 1, set = nar ? [[CAS, -0.42, 0.86, 0.085, 0.25, 2.3], [LYR, 0.62, 0.88, 0.07, -0.2, 2.6]] : [[DIP, -0.7, 0.62, 0.17, 0.22, 2.1], [CAS, 0.68, 0.66, 0.15, -0.18, 2.35], [ORI, -0.8, 0.12, 0.12, 0.2, 2.6], [LYR, 0.86, 0.22, 0.11, 0.1, 2.75]]; let i = NM; const D = nar ? 58 : 70, th = tanV(asp);
      for (const [f, cx, cy, s, rot, dl] of set) { const W = f.p.map(([x, y]) => { const X = (x * Math.cos(rot) - y * Math.sin(rot)) * s, Y = (x * Math.sin(rot) + y * Math.cos(rot)) * s, d = place(cx + X / asp, cy + Y, asp, 1).sub(CAM.p); let L = D; const c = CAM.p.clone().sub(V(0, 24, 0)), len = d.length(); d.normalize(); const bb = c.dot(d), cc = c.lengthSq() - 66 * 66; L = Math.min(L * len, -bb + Math.sqrt(Math.max(0, bb * bb - cc))); return CAM.p.clone().addScaledVector(d, L); });
        const pull = (a, b, k) => a.clone().lerp(b, clamp(k / a.distanceTo(b), 0, 0.4)); f.e.forEach(([a, b], n) => { const A = pull(W[a], W[b], 0.7), Bq = pull(W[b], W[a], 0.7); aA.setXYZ(i, A.x, A.y, A.z); aB.setXYZ(i, Bq.x, Bq.y, Bq.z); aC.setXYZW(i, 0, 0.34, dl + n * 0.09, 0.055); i++; }); f.p.forEach((p, n) => { aA.setXYZ(i, W[n].x, W[n].y, W[n].z); aB.setXYZ(i, W[n].x, W[n].y, W[n].z); aC.setXYZW(i, 1, 1.25 * p[2], dl + n * 0.07, 1.25 * (0.7 + 0.4 * p[2])); i++; }); }
      base = i; g.instanceCount = i;
    }
    // падающие звёзды сюжета + редкие, псевдослучайные — в свободном режиме. [t0, x0,y0, x1,y1 (экран), длительность]
    const MET = [[21.15, -0.1, 0.93, -0.62, 0.52, 0.85], [24.55, 0.5, 0.44, 0.97, 0.04, 0.8], [26.15, -0.55, 0.96, -0.95, 0.6, 0.7]], METN = [[20.95, 0.5, 0.92, -0.75, 0.3, 0.9], [24.55, 0.42, 0.99, -0.12, 0.81, 0.7], [1e6, 0, 0, 0, 0, 1]], a = V(), b = V();
    function meteor(i, t, asp) {
      let q = (asp < 1 ? METN : MET)[i]; if (t > 30) { const P = 13 + i * 5.7, n = Math.floor((t + i * 4.1) / P), h = (k) => hash(n * 3.7 + i * 17.3 + k); const x = lerp(-0.7, 0.7, h(1)), s = x > 0 ? 1 : -1; q = [n * P - i * 4.1 + 1 + h(2) * (P - 3), x, 0.85 + 0.12 * h(3), x + s * (0.3 + 0.3 * h(4)), 0.35 + 0.2 * h(5), 0.75]; }
      const k = (t - q[0]) / q[5]; if (k <= 0 || k >= 1.35) { aC.setXYZW(i, 2, 0, 0, 0); return; } const nar = asp < 1 ? 0.85 : 1, hd = smooth(0, 1, Math.min(1, k)) * 0.6 + Math.min(1, k) * 0.4, tl = Math.max(0, k - 0.42) * 0.95, P = (f, o) => place(lerp(q[1], q[3], f) * nar, lerp(q[2], q[4], f), asp, 60, o); P(Math.min(tl, hd - 0.01), a); P(hd, b); aA.setXYZ(i, a.x, a.y, a.z); aB.setXYZ(i, b.x, b.y, b.z); aC.setXYZW(i, 2, 1.5 * smooth(0, 0.12, k) * (1 - smooth(0.75, 1.35, k)), 0, 0.14);
    }
    return { update(t, fade, asp, px) { if (Math.abs(asp - cur) > 0.004) { cur = asp; build(asp); } for (let i = 0; i < NM; i++) meteor(i, t, asp); aA.needsUpdate = aB.needsUpdate = aC.needsUpdate = true; u.uT.value = t - T.text; u.uFade.value = fade; u.uPx.value = px; } };
  }

  // ==================== кадр ====================
  let freeAt = null, hold = 6, dofOff = false;
  return {
    get textLayout() { return text.L; }, couple,
    update(S) {
      // звёзды держатся весь эпилог и режим 'end'; в свободном режиме гаснут через ~6 с
      if (S.mode !== 'free') { freeAt = null; hold = 6; } else if (S.world !== 'obs') { freeAt = null; hold = 14; } else if (freeAt === null) freeAt = S.t; const fade = S.mode === 'free' ? 1 - smooth(hold, hold + 3, S.t - freeAt) : 1;
      // весь финальный кадр резкий: и пара в 12 м, и звёзды в 70 м (размытие здесь всё равно < 1 px — переключение не видно)
      if (S.world === 'obs' && S.inside > 0.999) { S.noDof = true; dofOff = true; } else if (dofOff) { S.noDof = false; dofOff = false; }
      if (S.world !== 'obs') return; const t = S.t, asp = S.cam.aspect, px = 2 * Math.tan(S.cam.fov * Math.PI / 360) / Math.max(1, ctx.pipe.size[1]);
      dome.update(t); couple.update(t); car.update(t); text.update(t, fade, asp, px); sky.update(t, fade, asp, px);
    },
  };
}
