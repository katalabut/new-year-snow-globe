// Главная ёлка: ярусы веток-«лап» (карточки с хвоей), снежные подушки, игрушки, гирлянда-спираль со световой волной, звезда,
// подарки и оградка. Ярмарка и карусель — в fair.js.
import * as THREE from 'three';
import * as L from './layout.js';
import { T, cameraAt } from './timeline.js';
import { ADD } from './kit.js';
import { createFair } from './fair.js';
import { K, Uber, uberMaterial, local, gift, cookieHeart, cookieStar, gingerMan, candyCane, bow, toyHouse, nutcracker, teddy, cyl, ball, box } from './treeprops.js';

const { TREE, clamp, lerp, smooth } = L;
const TAU = Math.PI * 2, WAVE = T.treeFull - T.treeOn;
const Y0 = 2.2, Y1 = 23.6, R0 = 6.95, R1 = 0.5, POW = 0.93, GLOW_H = 26; // образующая кроны
const surfR = (y) => lerp(R0, R1, Math.pow(clamp((y - Y0) / (Y1 - Y0)), POW));
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------- атлас хвои: слева большая лапа, справа две отдельные веточки ----------
function needleTexture(size) {
  const N = 1024, k = size / N, cv = document.createElement('canvas'); cv.width = cv.height = size; const g = cv.getContext('2d', { willReadFrequently: true }); g.scale(k, k); g.lineCap = 'round';
  const r = L.rng(5), rgb = (a, b, t, m) => `rgb(${a.map((v, i) => Math.round(clamp((lerp(v, b[i], t)) * m, 0, 255))).join(',')})`;
  const DEEP = [14, 38, 28], MID = [40, 84, 50], TIP = [104, 146, 84], FROST = [170, 198, 192];
  // веточка: стебель и щётка иголок
  function twig(x, y, a, len, nl, tone, step = 4.4) {
    const n = Math.max(3, Math.round(len / step)), bend = (r() - 0.5) * 0.35; let px = x, py = y;
    for (let i = 0; i <= n; i++) {
      const t = i / n, aa = a + bend * t; px += Math.cos(aa) * len / n; py += Math.sin(aa) * len / n; const l = nl * (0.72 + 0.4 * Math.sin(Math.PI * Math.min(1, t * 0.8 + 0.18))) * (0.8 + r() * 0.4);
      for (const s of [-1, 1]) for (let q = 0; q < 2; q++) {
        const na = aa + s * (0.42 + 0.62 * r()) * (1 - 0.45 * t), m = 0.6 + 0.7 * r(), c = r() < 0.06 * tone ? FROST : null; g.lineWidth = 1.3 + r() * 1.1;
        g.strokeStyle = c ? rgb(FROST, FROST, 0, tone * m) : rgb(t < 0.5 ? DEEP : MID, t < 0.5 ? MID : TIP, t < 0.5 ? t * 1.6 : (t - 0.5) * 1.3, tone * m);
        g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(na) * l, py + Math.sin(na) * l); g.stroke();
      }
    }
    g.strokeStyle = rgb([70, 50, 34], [70, 50, 34], 0, tone); g.lineWidth = 2.4; g.beginPath(); g.moveTo(x, y); g.lineTo(px, py); g.stroke();
  }
  // лапа: 0..640 по x, корень вверху (v=0), кончик внизу (v=1)
  for (const pass of [0, 1]) {
    const tone = pass ? 1 : 0.42, M = 15;
    for (let i = 0; i < M; i++) for (const s of [-1, 1]) {
      const t = (i + (pass ? 0.5 : 0) + (r() - 0.5) * 0.4) / M, y = 14 + t * 900, env = Math.sin(Math.PI * Math.pow(clamp(t * 0.93 + 0.05), 0.62)) * (0.82 + 0.3 * r()), len = (60 + 235 * env) * (pass ? 1 : 0.8), a = Math.PI / 2 - s * (1.0 - 0.35 * t + (r() - 0.5) * 0.2);
      twig(320, y, a, len, 17, tone);
      const kids = Math.round(len / 66); for (let q = 1; q <= kids; q++) { const u = q / (kids + 0.7), bx = 320 + Math.cos(a) * len * u, by = y + Math.sin(a) * len * u; if (by > 1000) continue; twig(bx, by, a + (q % 2 ? 1 : -1) * (0.55 + r() * 0.2), len * 0.36 * (1.1 - u * 0.6), 15, tone * 0.95); }
    }
  }
  twig(320, 0, Math.PI / 2, 1000, 18, 1);
  // отдельные веточки: 644..1024
  for (const [cy, sc] of [[0, 1], [512, 0.85]]) for (const pass of [0, 1]) {
    const tone = pass ? 1.05 : 0.45; for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const t = (i + 0.5 + pass * 0.4 + (r() - 0.5) * 0.3) / 5; twig(834, cy + 10 + t * 400, Math.PI / 2 - s * (0.78 - t * 0.3), (pass ? 1 : 0.7) * (62 + 88 * Math.sin(Math.PI * Math.min(1, t + 0.22))) * sc, 25, tone, 6); }
    twig(834, cy + 6, Math.PI / 2, 470, 30, tone, 6);
  }
  // пустые места заливаем средним цветом хвои, иначе мипмапы темнеют по краям
  const d = g.getImageData(0, 0, size, size).data, o = new Uint8Array(d.length);
  for (let i = 0; i < d.length; i += 4) { const a = d[i + 3], w = a / 255; o[i] = lerp(44, d[i], w); o[i + 1] = lerp(78, d[i + 1], w); o[i + 2] = lerp(54, d[i + 2], w); o[i + 3] = a; }
  const t = new THREE.DataTexture(o, size, size, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t;
}

// ---------- геометрия лапы: длина 1 вдоль +Z ----------
const axisY = (u) => -0.21 * u * (1 - u) * (1.25 - 0.5 * u) + 0.03 * u * u * u; // прогиб под снегом, кончик приподнят
const sag = (x) => -0.62 * x * x;
function boughGeometry(seed, lod) {
  const r = L.rng(seed), P = [], Nn = [], U = [], C = [], I = [];
  const nrm = (x, u, up = 0.62) => v3(x * 2.4, up, 0.5 + 0.25 * u).normalize();
  function strip(nu, xs, fn, uv, shade) {
    const b = P.length / 3, w = xs.length;
    for (let i = 0; i <= nu; i++) for (let j = 0; j < w; j++) { const u = i / nu, p = fn(u, xs[j]), n = nrm(p.x, p.z); P.push(p.x, p.y, p.z); Nn.push(n.x, n.y, n.z); U.push(...uv(u, j / (w - 1))); const c = shade(u, xs[j]); C.push(c, c, c); }
    for (let i = 0; i < nu; i++) for (let j = 0; j < w - 1; j++) { const a = b + i * w + j; I.push(a, a + 1, a + w, a + 1, a + w + 1, a + w); }
  }
  const big = (u, v) => [v * 0.625, u], ao = (u) => 0.12 + 0.88 * smooth(0.05, 0.85, u);
  // основное полотно
  strip(lod ? 6 : 4, [-0.32, 0, 0.32], (u, x) => v3(x, axisY(u) + sag(x), 0.03 + u * 0.97), big, (u) => ao(u));
  // два наклонных полотна: объём и просветы
  for (const s of [-1, 1]) { const c = Math.cos(0.62 * s), n = Math.sin(0.62 * s); strip(lod ? 5 : 3, [-0.24, 0.24], (u, x) => v3(x * c, axisY(u * 0.9 + 0.04) + x * n - 0.015 - 0.05 * u, 0.02 + u * 0.93), big, (u) => ao(u) * 0.82); }
  // веточки: по краям, на конце и свисающие снизу
  const sprig = (o, dir, len, wd, roll, sh) => {
    const z = dir.clone().normalize(), x = v3(0, 1, 0).cross(z).normalize().applyAxisAngle(z, roll), row = r() < 0.5 ? 0 : 0.5, bend = v3(0, r() * 0.1 - 0.02, 0);
    strip(2, [-0.5, 0.5], (u, q) => o.clone().addScaledVector(z, len * u).addScaledVector(x, wd * q).addScaledVector(bend, len * u * u * 2), (u, v) => [0.632 + v * 0.36, row + 0.01 + u * 0.46], () => sh);
  };
  const m = lod ? 9 : 5;
  for (let i = 0; i < m; i++) { const u = 0.32 + 0.62 * i / (m - 1), s = i % 2 ? 1 : -1, x = s * 0.2 * (1.15 - u) * (0.9 + 0.5 * r()); sprig(v3(x, axisY(u) + sag(x) + 0.01, u), v3(s * (0.5 + 0.3 * r()), 0.05 + 0.3 * r(), 0.8), 0.2 + 0.06 * r(), 0.15, (r() - 0.5) * 2.2, 0.75 + 0.35 * u); }
  for (let i = 0; i < (lod ? 5 : 3); i++) { const u = 0.35 + 0.13 * i; sprig(v3((r() - 0.5) * 0.16, axisY(u) - 0.01, u), v3((r() - 0.5) * 0.5, -0.75, 0.55), 0.17, 0.13, (r() - 0.5) * 2, 0.42 + 0.2 * u); }
  sprig(v3(0, axisY(0.88), 0.88), v3(0, 0.22, 1), 0.2, 0.14, 0.5, 1.12); sprig(v3(0, axisY(0.84), 0.84), v3(0.15, 0.1, 1), 0.2, 0.14, -0.9, 1.1);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return g;
}

// отдельная веточка для гирлянд: два скрещённых листа, длина 1 вдоль +Z
function sprigGeometry() {
  const P = [], N = [], U = [], C = [], I = []; for (const [a, row] of [[0.35, 0], [-0.75, 0.5]]) { const b = P.length / 3, c = Math.cos(a), s = Math.sin(a); for (const z of [0, 1]) for (const x of [-0.42, 0.42]) { P.push(x * c, x * s - 0.12 * z, z); const n = v3(x, 0.7, 0.5).normalize(); N.push(n.x, n.y, n.z); U.push(0.632 + (x / 0.84 + 0.5) * 0.36, row + 0.01 + z * 0.46); const k = 0.55 + 0.45 * z; C.push(k, k, k); } I.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
  const g = new THREE.BufferGeometry(); for (const [k, v, n] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2], ['color', C, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, n)); g.setIndex(I); return g;
}

// ---------- снег на лапе: пухлые «пальцы» вдоль веточек. Поле высот задаёт и сетку, и альфу, и рельеф нормалей ----------
function snowField(seed) {
  const r = L.rng(seed), caps = []; const cap = (x0, u0, x1, u1, w) => caps.push([x0, u0, x1, u1, w, r() * 20]);
  cap(0, 0.2, 0.012, 0.94, 0.05); cap(-0.01, 0.45, 0.005, 0.8, 0.066);
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { const u = 0.2 + i * 0.075 + (r() - 0.5) * 0.04, l = (0.24 * Math.sin(Math.PI * Math.pow(clamp(u * 0.95), 0.75)) + 0.03) * (0.55 + 0.5 * r()); if (r() < 0.14) continue; cap(s * 0.02, u, s * l, u + l * (0.62 + 0.3 * r()), 0.024 + 0.016 * r()); }
  return (x, u) => { let h = 0; for (const [ax, au, bx, bu, w, ph] of caps) { const dx = bx - ax, du = bu - au, t = clamp(((x - ax) * dx + (u - au) * du) / (dx * dx + du * du)), d = Math.hypot(x - ax - dx * t, u - au - du * t), ww = w * (0.8 + 0.32 * Math.sin(t * 9 + ph) + 0.16 * Math.sin(t * 23 + ph * 2)) * (1 - 0.3 * t); if (d < ww) { const q = ww * Math.sqrt(1 - (d / ww) ** 2); h = Math.max(h, q) + Math.min(h, q) * 0.12; } } return h; };
}
function snowTexture(field) { // rgb — затенение и рельеф, a — покрытие
  const W = 256, H = 512, o = new Uint8Array(W * H * 4); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = ((i + 0.5) / W - 0.5) * 0.64, u = (j + 0.5) / H, h = field(x, u), c = 255 * Math.min(1, 0.5 + h * 8.5), q = (j * W + i) * 4; o[q] = c; o[q + 1] = c; o[q + 2] = Math.min(255, c * 1.02 + 4); o[q + 3] = 255 * clamp(h / 0.012); }
  const t = new THREE.DataTexture(o, W, H, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t;
}
function snowGeometry(field, lod) {
  const nx = lod ? 6 : 5, nu = lod ? 8 : 6, P = [], T2 = [], I = []; const soft = (x, u) => { let h = 0; for (const [a, b, w] of [[0, 0, 2], [0.02, 0, 1], [-0.02, 0, 1], [0, 0.03, 1], [0, -0.03, 1]]) h += field(x + a, u + b) * w; return h / 6; };
  for (let j = 0; j <= nu; j++) for (let i = 0; i <= nx; i++) { const x = (i / nx - 0.5) * 0.56, u = 0.13 + 0.86 * j / nu; P.push(x, axisY(u) + sag(x) + 0.012 + soft(x, u) * 1.45, 0.03 + u * 0.97); T2.push(x / 0.64 + 0.5, u); }
  for (let j = 0; j < nu; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; I.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T2, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}

// ---------- лапы: ярусы, между ними — короткие тёмные подсады ----------
function growBoughs(detail) {
  const r = L.rng(71), out = [], tiers = 19;
  for (let i = 0; i < tiers; i++) for (const pass of [0, 1]) {
    const f = (i + pass * 0.5) / (tiers - 1); if (f > 1.001) continue; if (pass && detail < 0.7 && i % 2) continue;
    const yb = lerp(3.25, 23.1, Math.pow(f, 0.93)), n = Math.round(lerp(17, 6, Math.pow(f, 0.8))), tierR = 1 + (r() - 0.5) * 0.09;
    for (let k = 0; k < n; k++) {
      const th = (k + pass * 0.5 + (r() - 0.5) * 0.55) / n * TAU + i * 2.399, yt = yb + lerp(-1.15, 0.42, f) + (r() - 0.5) * 0.5, reach = surfR(yt) * (pass ? 0.78 : 1) * tierR * (1 + (r() - 0.5) * 0.2), len = Math.hypot(reach, yt - yb);
      out.push({ y: yb, th, len, pitch: Math.atan2(yt - yb, reach), roll: (r() - 0.5) * 0.4, wx: lerp(0.98, 1.65, f) * (0.88 + 0.24 * r()), f, pass, k: r(), snow: r() });
    }
  }
  for (let k = 0; k < 5; k++) out.push({ y: 23.05, th: k / 5 * TAU + 0.4, len: 1.0, pitch: 0.95 + 0.25 * (k % 2), roll: 0, wx: 1.1, f: 1, pass: 0, k: r(), snow: 0 }); // верхушечный побег
  const q = new THREE.Quaternion(), e = new THREE.Euler(); for (const b of out) b.m = new THREE.Matrix4().compose(v3(TREE.x, b.y, TREE.z), q.setFromEuler(e.set(-b.pitch, b.th, b.roll, 'YXZ')), v3(b.len * b.wx * (b.k < 0.5 ? -1 : 1), b.len, b.len));
  return out;
}

export function create(ctx) {
  const { kit, townScene, quality } = ctx, detail = quality.detail, lod = detail > 0.7 ? 1 : 0, root = new THREE.Group(); townScene.add(root);
  const U = { uGlowMap: { value: null }, uAge: { value: -1 } }; // uAge — секунд с начала световой волны; огонёк с порогом s вспыхивает в момент s·WAVE
  const GLSL = `uniform sampler2D uGlowMap; uniform float uAge;
    float tOn(float s){ float a=uAge-s*${WAVE.toFixed(3)}; return a<=0.?0.:smoothstep(0.,.14,a)*(1.+1.1*exp(-a*4.5)); }
    vec3 treeGlow(vec3 w){ vec3 p=w-vec3(${TREE.x.toFixed(1)},0.,${TREE.z.toFixed(1)}); float r=length(p.xz), R=mix(${R0},${R1},pow(clamp((p.y-${Y0})/${(Y1 - Y0).toFixed(3)},0.,1.),${POW})), dr=R-r;
      vec4 g=texture2D(uGlowMap, vec2(atan(p.x,p.z)/6.2831853+.5, p.y/${GLOW_H.toFixed(1)})); return g.rgb*tOn(g.a)*exp(-max(dr,0.)*.42-max(-dr,0.)*1.1); }`;
  // свой материал ёлки = kit.patch + пятна света от горящих огоньков
  const treeMat = (key, params, kitOpts, glow = 1, edit = null) => {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.85, vertexColors: true, ...params });
    m.onBeforeCompile = (s) => { Object.assign(s.uniforms, U); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${GLSL}`).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\nvec3 tGlow = treeGlow(vWPos); reflectedLight.indirectDiffuse += tGlow * ${glow.toFixed(2)} * diffuseColor.rgb * (1.0 - metalnessFactor * 0.55);`); edit?.(s); };
    kit.patch(m, kitOpts); m.customProgramCacheKey = () => `tree:${key}:${lod}`; return m;
  };

  // край карточек — через покрытие MSAA; мипмапы «съедают» тонкие иголки, поэтому альфа усиливается с расстоянием
  const CUT = { side: THREE.DoubleSide, alphaTest: 0.5, alphaToCoverage: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendEquationAlpha: THREE.MaxEquation };
  const cutout = (size, boost) => `{ vec2 tx=vMapUv*${size}.; vec2 dx=dFdx(tx), dy=dFdy(tx); float lodA=max(0.,.5*log2(max(dot(dx,dx),dot(dy,dy)))); float a=diffuseColor.a*(1.+lodA*${boost}); a=clamp((a-.46)/max(fwidth(a),1e-4)+.5,0.,1.); if(a<.04) discard; diffuseColor.a=a; }`;

  // ---------- хвоя ----------
  const boughs = growBoughs(detail), tex = needleTexture(lod ? 1024 : 512);
  const needles = treeMat('needles', { map: tex, roughness: 0.92, ...CUT }, { snow: 0 }, 1.7, (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
      .replace('#include <alphatest_fragment>', cutout(lod ? 1024 : 512, 0.24));
  });
  const col = new THREE.Color();
  const instance = (geo, mat, list, colorOf) => { const m = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((b, i) => { m.setMatrixAt(i, b.m); if (colorOf) m.setColorAt(i, colorOf(b, i)); }); m.receiveShadow = true; m.castShadow = false; m.frustumCulled = false; root.add(m); return m; };
  // лапы рисуем от ближних к дальним: закрытая хвоя отсекается по глубине. На стыках карточек порядок виден, поэтому в сюжете
  // сектор взгляда считаем от камеры сюжета (функция S.t), а живую камеру берём только в свободном режиме
  const sorters = [], live = new THREE.Vector3(-20, 0, 0), eye = new THREE.Vector3(), aim = new THREE.Vector3();
  const nearFirst = (m) => {
    const M = m.instanceMatrix.array.slice(), C = m.instanceColor?.array.slice(), n = m.count, ids = Array.from({ length: n }, (_, i) => i), key = new Float32Array(n); let was = -1;
    m.onBeforeRender = (_r, _s, cam) => live.setFromMatrixPosition(cam.matrixWorld);
    sorters.push((sec) => {
      if (sec === was) return; was = sec;
      const dx = Math.sin(sec / 16 * TAU), dz = Math.cos(sec / 16 * TAU); for (let i = 0; i < n; i++) { const o = i * 16; key[i] = -(M[o + 12] + M[o + 8] * 0.55) * dx - (M[o + 14] + M[o + 10] * 0.55) * dz; }
      ids.sort((a, b) => key[a] - key[b] || a - b); ids.forEach((q, i) => { m.instanceMatrix.array.set(M.subarray(q * 16, q * 16 + 16), i * 16); if (C) m.instanceColor.array.set(C.subarray(q * 3, q * 3 + 3), i * 3); });
      m.instanceMatrix.needsUpdate = true; if (C) m.instanceColor.needsUpdate = true;
    });
  };
  nearFirst(instance(boughGeometry(31, lod), needles, boughs, (b) => col.setHSL(lerp(0.36, 0.42, b.k), 0.16, 0.5).multiplyScalar((b.pass ? 0.95 : 1.55) * (0.85 + 0.35 * b.k))));

  // ---------- снег на лапах ----------
  const field = snowField(3), snowTex = snowTexture(field);
  const snowCap = treeMat('snowcap', { color: new THREE.Color(0.86, 0.91, 1), vertexColors: false, map: snowTex, bumpMap: snowTex, bumpScale: 1.6, ...CUT, side: THREE.FrontSide }, { isSnow: true, grain: 0.08 }, 0.5, (s) => { s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>', cutout(256, 0.1)); });
  { const s = boughs.filter((b) => !(b.pass && b.f > 0.4) && b.snow > 0.08 + 0.12 * b.f); nearFirst(instance(snowGeometry(field, lod), snowCap, s)); }

  // ---------- ствол и тёмная сердцевина (глубина между лапами) ----------
  const uber = uberMaterial(kit, U, GLSL, Y0, Y1), B = new Uber(), proxies = new kit.Builder(), proxy = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide });
  B.add(K.bark, new THREE.CylinderGeometry(0.1, 0.62, 22.5, 9), { x: TREE.x, y: 11.1, z: TREE.z }, 0x3a281c); B.add(K.metal, new THREE.CylinderGeometry(0.05, 0.26, 0.9, 10), { x: TREE.x, y: 24.0, z: TREE.z }, 0xd8a040); B.add(K.metal, ball(0.2, 10, 7), { x: TREE.x, y: 24.3, z: TREE.z }, 0xd8a040);
  { const pts = []; for (let i = 0; i <= 12; i++) { const y = lerp(3.0, 22.6, i / 12); pts.push(new THREE.Vector2(surfR(y) * 0.36, y)); } B.add(K.toy, new THREE.LatheGeometry(pts, 9), { x: TREE.x, z: TREE.z }, 0x0b1712); }
  // невидимый силуэт: отбрасывает тень и попадает в карту высот для снега
  { const pts = []; for (let i = 0; i < 9; i++) { const y = lerp(2.6, 21.6, i / 8); pts.push(new THREE.Vector2(surfR(y) * 0.93, y - 0.3), new THREE.Vector2(surfR(y) * 0.55, y + 1.1)); } pts.push(new THREE.Vector2(0.02, 24.4));
    proxies.add(proxy, new THREE.LatheGeometry(pts, 16), { x: TREE.x, z: TREE.z }); }

  // ---------- гирлянда: два встречных витка-спирали ----------
  const STARTS = 2, TURNS = 5, LY0 = 2.0, LY1 = 23.9, NL = lod ? 450 : 340;
  const onSpiral = (p, j) => { const y = lerp(LY0, LY1, p), a = TAU * (TURNS * p + j / STARTS) + 0.7, R = surfR(y); return v3(Math.sin(a) * R, y, Math.cos(a) * R); };
  // точки, к которым можно прицепить огонёк
  const cand = []; for (const b of boughs) for (const u of [0.58, 0.68, 0.78, 0.88, 0.98]) for (const x of [-1, 0, 1]) { const q = x * 0.17 * (1.25 - u), p = v3(q, axisY(u) + sag(q) + (b.pass ? 0.02 : 0.05), u).applyMatrix4(b.m); p.x -= TREE.x; p.z -= TREE.z; cand.push({ p, used: 0 }); }
  const lights = [], lr = L.rng(404), PAL = [[0xffa440, 0.52], [0xffbe6a, 0.23], [0xff6a2c, 0.08], [0xe04838, 0.06], [0x6fbf88, 0.04], [0x7fb4f0, 0.04], [0xf08aa4, 0.03]];
  const pick = (x) => { for (const [c, w] of PAL) { if ((x -= w) < 0) return c; } return PAL[0][0]; };
  { let len = 0, prev = onSpiral(0, 0); const steps = 4000, acc = [0]; for (let i = 1; i <= steps; i++) { const q = onSpiral(i / steps, 0); len += q.distanceTo(prev); acc.push(len); prev = q; }
    const per = NL / STARTS; for (let j = 0; j < STARTS; j++) { let k = 0; for (let i = 0; i < per; i++) { const want = (i + 0.5) / per * len; while (acc[k] < want) k++; const p = k / steps, q = onSpiral(p, j); let best = null, bd = 1e9; for (const c of cand) { const d = (c.p.x - q.x) ** 2 + (c.p.z - q.z) ** 2 + 1.7 * (c.p.y - q.y) ** 2 + c.used * 6; if (d < bd) { bd = d; best = c; } }
      best.used++; const o = best.p.clone().lerp(q, 0.5), rad = Math.hypot(o.x, o.z) || 1; o.x += o.x / rad * 0.1; o.z += o.z / rad * 0.1; o.y += 0.08; lights.push({ p: o, s: p, c: new THREE.Color(pick(lr())), ph: lr() * 40, k: 0.8 + lr() * 0.4 }); } } }
  const nTree = lights.length, fair = createFair(ctx, { lod, B, uber, proxies, proxy });
  // пятна света на хвое: цилиндрическая карта (угол, высота); альфа — момент зажигания
  { const W = lod ? 384 : 256, H = lod ? 256 : 192, f = new Float32Array(W * H * 5), out = new Uint16Array(W * H * 4), hf = THREE.DataUtils.toHalfFloat;
    for (const l of lights) { const y0 = l.p.y, rr = Math.max(0.5, Math.hypot(l.p.x, l.p.z)), a = Math.atan2(l.p.x, l.p.z) / TAU + 0.5, D = 2.6, j0 = Math.max(0, Math.floor((y0 - D) / GLOW_H * H)), j1 = Math.min(H - 1, Math.ceil((y0 + D) / GLOW_H * H)), iw = Math.min(W / 2, Math.ceil(D / (rr * TAU) * W)), ic = Math.round(a * W);
      for (let j = j0; j <= j1; j++) for (let i = ic - iw; i < ic + iw; i++) { const da = ((i + 0.5) / W - a) * TAU, dx = 2 * Math.sin(clamp(da, -Math.PI, Math.PI) / 2) * rr, dy = (j + 0.5) / H * GLOW_H - y0, d2 = dx * dx + dy * dy, w = (1 / (1 + d2 / 0.13) ** 1.6 + 0.09 / (1 + d2 / 1.4) ** 2) * l.k; const o = (j * W + ((i % W) + W) % W) * 5; f[o] += l.c.r * w; f[o + 1] += l.c.g * w; f[o + 2] += l.c.b * w; f[o + 3] += w; f[o + 4] += w * l.s; } }
    for (let i = 0; i < W * H; i++) { for (let c = 0; c < 3; c++) out[i * 4 + c] = hf(Math.min(8, f[i * 5 + c])); out[i * 4 + 3] = hf(f[i * 5 + 3] > 1e-5 ? f[i * 5 + 4] / f[i * 5 + 3] : clamp((Math.floor(i / W) / H * GLOW_H - LY0) / (LY1 - LY0))); }
    const t = new THREE.DataTexture(out, W, H, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true; U.uGlowMap.value = t; }

  // лампочки, ореолы и искры волны — экранные квадраты, вся жизнь в шейдере
  const quadMesh = (n, attrs, opts) => { const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(2, 2); g.index = q.index; g.setAttribute('position', q.attributes.position); for (const [k, [a, s]] of Object.entries(attrs)) g.setAttribute(k, new THREE.InstancedBufferAttribute(a, s)); g.instanceCount = n;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...opts, uniforms: { ...U, uTime: kit.U.uTime, ...(opts.uniforms || {}) } })); m.frustumCulled = false; m.position.set(TREE.x, 0, TREE.z); root.add(m); return m; };

  for (const [p, c, size] of fair.bulbs) lights.push({ p: v3(p.x - TREE.x, p.y, p.z - TREE.z), s: -1, c: new THREE.Color(c), ph: lr() * 40, k: 1, size }); // порог −1: горят всегда
  const lp = new Float32Array(lights.length * 4), lc = new Float32Array(lights.length * 4), lf = new Float32Array(lights.length * 2); lights.forEach((l, i) => { lp.set([l.p.x, l.p.y, l.p.z, l.size || lerp(0.115, 0.08, l.s) * (0.9 + 0.2 * l.k)], i * 4); lc.set([l.c.r, l.c.g, l.c.b, l.s], i * 4); lf.set([l.ph, l.k], i * 2); });
  const LV = `attribute vec4 aP,aC; attribute vec2 aF; varying vec2 vq; varying vec3 vc; varying float vOn; uniform float uTime; ${GLSL}
    float lamp(){ float t=uTime; float f=1.+.10*sin(t*(3.1+fract(aF.x)*3.)+aF.x)*sin(t*7.3+aF.x*3.)-.45*pow(max(0.,sin(t*(.6+.5*fract(aF.x*1.7))+aF.x*2.)),40.); return tOn(aC.w)*f*aF.y; }`;
  quadMesh(lights.length, { aP: [lp, 4], aC: [lc, 4], aF: [lf, 2] }, {
    vertexShader: `${LV} void main(){ vq=position.xy; vc=aC.rgb; vOn=lamp(); vec4 v=modelViewMatrix*vec4(aP.xyz,1.); v.xy+=position.xy*aP.w; gl_Position=projectionMatrix*v; }`,
    fragmentShader: `varying vec2 vq; varying vec3 vc; varying float vOn; void main(){ float r=dot(vq,vq); if(r>1.) discard; float z=sqrt(1.-r); vec3 n=vec3(vq,z); vec3 c=vc*.05*(.3+.7*z)+vec3(.20,.26,.38)*pow(max(dot(n,vec3(-.38,.57,.73)),0.),30.);
      c+=mix(vc,vec3(1.,.82,.54),.42*z*z)*(1.+1.9*z*z)*min(vOn,1.9); gl_FragColor=vec4(c,1.); }`,
  });
  const soft = 'float r=dot(vq,vq); if(r>1.) discard; float a=1.-r;';
  const halos = quadMesh(lights.length, { aP: [lp, 4], aC: [lc, 4], aF: [lf, 2] }, {
    transparent: true, depthWrite: false, ...ADD,
    vertexShader: `${LV} void main(){ vq=position.xy; vOn=lamp(); vc=aC.rgb; float s=aP.w*(5.4+2.*max(0.,vOn-1.)); vec4 v=modelViewMatrix*vec4(aP.xyz,1.); v.xy+=position.xy*s; v.z+=min(.3,-v.z*.3); gl_Position=vOn<.01?vec4(2.,2.,2.,1.):projectionMatrix*v; }`,
    fragmentShader: `varying vec2 vq; varying vec3 vc; varying float vOn; void main(){ ${soft} gl_FragColor=vec4(vc*vOn*(a*a*a*.13+.42*exp(-r*20.)*a),0.); }`,
  }); halos.renderOrder = 20;
  { const n = lod ? 260 : 150, a = new Float32Array(n * 4), b = new Float32Array(n * 4), r = L.rng(88); for (let i = 0; i < n; i++) { const s = (i + r()) / n, p = onSpiral(s, i % 2), d = Math.hypot(p.x, p.z) || 1; a.set([p.x * 1.02, p.y + 0.1, p.z * 1.02, s], i * 4); const sp = 0.6 + r() * 1.7; b.set([p.x / d * sp + (r() - 0.5) * 1.6, 0.6 + r() * 2.2, p.z / d * sp + (r() - 0.5) * 1.6, 0.5 + r() * 0.9], i * 4); }
    const m = quadMesh(n, { aP: [a, 4], aV: [b, 4] }, { transparent: true, depthWrite: false, ...ADD,
      vertexShader: `attribute vec4 aP,aV; varying vec2 vq; varying float vOn; uniform float uTime; ${GLSL} void main(){ vq=position.xy; float t=uAge-aP.w*${WAVE.toFixed(3)}, k=t/aV.w; vOn=(1.-k)*(.65+.35*sin(uTime*31.+aP.w*900.)); vec3 p=aP.xyz+aV.xyz*(1.-exp(-t*2.6))/2.6+vec3(0.,-1.1*t*t,0.); vec4 v=modelViewMatrix*vec4(p,1.); v.xy+=position.xy*(.05+.11*(1.-k)); gl_Position=(t<0.||k>1.)?vec4(2.,2.,2.,1.):projectionMatrix*v; }`,
      fragmentShader: `varying vec2 vq; varying float vOn; void main(){ ${soft} gl_FragColor=vec4(vec3(1.,.78,.42)*vOn*(a*a*.5+2.2*exp(-r*14.)*a),0.); }` }); m.renderOrder = 21; }

  // ---------- звезда ----------
  const star = new THREE.Group(); star.position.set(TREE.x, 25.15, TREE.z); root.add(star);
  const starMat = kit.mat({ color: 0xe0a040, metalness: 0.85, roughness: 0.26, vertexColors: false, envMap: kit.env, envMapIntensity: 1.6, flatShading: true, emissive: new THREE.Color(1, 0.62, 0.24), emissiveIntensity: 0 });
  { const P = [], pt = (k, r) => { const a = k * Math.PI / 5; return [Math.sin(a) * r, Math.cos(a) * r, 0]; }; for (let k = 0; k < 10; k++) { const a = pt(k, k % 2 ? 0.5 : 1.25), b = pt(k + 1, k % 2 ? 1.25 : 0.5); P.push(...a, 0, 0, 0.36, ...b, ...b, 0, 0, -0.36, ...a); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, starMat); star.add(m); }
  const rays = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { uK: { value: 0 }, uTw: { value: 0 } }, transparent: true, depthWrite: false, ...ADD,
    vertexShader: `varying vec2 vq; void main(){ vq=position.xy; vec4 v=modelViewMatrix*vec4(0.,0.,0.,1.); v.xy+=position.xy*5.2; v.z+=.6; gl_Position=projectionMatrix*v; }`,
    fragmentShader: `varying vec2 vq; uniform float uK,uTw; float ray(vec2 p,float w,float l){ return exp(-p.y*p.y/(w*w*(.15+1.-min(abs(p.x)/l,1.))))*pow(max(0.,1.-abs(p.x)/l),2.4); }
      void main(){ float r=length(vq); if(r>1.) discard; vec2 d=vec2(vq.x+vq.y,vq.y-vq.x)*.7071; float e=1.-r; float c=.42*exp(-r*r*34.)+.13*e*e*e+.34*(ray(vq,.013,.95)+ray(vq.yx,.013,.95+.04*uTw))+.16*(ray(d,.010,.5)+ray(d.yx,.010,.5)); gl_FragColor=vec4(mix(vec3(1.,.62,.26),vec3(1.,.86,.62),exp(-r*r*60.))*c*uK,0.); }` }));
  rays.frustumCulled = false; rays.renderOrder = 22; rays.position.copy(star.position); root.add(rays);

  decorate(ctx, { B, boughs, quadMesh, GLSL, lod, extra: fair.balls });
  B.build(root, uber); proxies.build(root).forEach((m) => { m.castShadow = true; });
  { const g = sprigGeometry(), list = fair.sprigs.map((m) => ({ m })); instance(g, needles, list, (_, i) => col.setHSL(0.37, 0.18, 0.5).multiplyScalar(1.2 + 0.5 * L.hash(i))); } // еловые гирлянды киосков

  return {
    update(S) {
      const lit = S.treeLit, late = Math.max(0, S.t - T.treeFull); root.visible = S.world === 'town';
      U.uAge.value = lit <= 0 ? -1 : lit < 1 ? lit * WAVE : WAVE + late;
      const k = lit < 1 ? smooth(0.955, 1, lit) : 1, boom = lit < 1 ? 0 : Math.exp(-late * 1.7) * smooth(0, 0.08, late + 0.03), br = 1 + 0.07 * Math.sin(S.t * 2.3) + 0.04 * Math.sin(S.t * 5.9);
      starMat.emissiveIntensity = k * (0.5 + 0.4 * boom) * br; star.rotation.y = -Math.PI / 2 + (S.t - 8.3) * 0.4; rays.material.uniforms.uK.value = k * (0.62 + 0.75 * boom) * br; rays.material.uniforms.uTw.value = Math.sin(S.t * 3.1);
      if (S.world !== 'town') return; fair.update(S);
      const c = S.mode === 'free' || S.mode === 'end' ? live : (cameraAt(S.t, eye, aim), eye), sec = Math.round(Math.atan2(c.x - TREE.x, c.z - TREE.z) / TAU * 16 + 16) % 16; for (const f of sorters) f(sec);
    },
    obstacles: fair.obstacles,
  };
}

// ---------- игрушки, бусы, лента, пряники, домики, подарки, оградка ----------
function decorate(ctx, { B, boughs, quadMesh, GLSL, lod, extra }) {
  const { kit } = ctx, r = L.rng(2026), at = (b, u, x = 0, lift = 0) => v3(x, axisY(u) + sag(x) + lift, u).applyMatrix4(b.m), out = (p) => { const d = Math.hypot(p.x - TREE.x, p.z - TREE.z) || 1; return v3((p.x - TREE.x) / d, 0, (p.z - TREE.z) / d); };
  const { toy, toySnow, satin, snow, pane, metal: gold } = K;
  const free = [], ok = (p, d) => { for (const [q, e] of free) if (p.distanceTo(q) < d + e) return false; free.push([p, d]); return true; };
  const tips = boughs.filter((b) => !b.pass && b.f < 0.97).map((b) => [r(), b]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);

  // крупные игрушки вешаем первыми, шарами заполняем остальное
  const hang = (n, y0, y1, d, fn) => { let k = 0; for (const b of tips) { if (k >= n) break; const p = at(b, 0.9 + 0.08 * r(), (r() - 0.5) * 0.06); if (p.y < y0 || p.y > y1) continue; const o = out(p); p.addScaledVector(o, 0.12); p.y -= d * 0.75; if (!ok(p, d)) continue; fn(p, Math.atan2(o.x, o.z), k++); } };
  const WL = [0xc98f52, 0xa8483a, 0x6f8a78, 0xd8b27a, 0x7a5a86, 0xb4703c];
  hang(lod ? 13 : 8, 3.2, 17, 0.78, (p, a, k) => toyHouse(local(B, { x: p.x, y: p.y - 0.42, z: p.z, ry: a, s: lerp(1.0, 0.66, (p.y - 3) / 14) }), {}, toy, snow, pane, WL[k % 6], [0x5a2a22, 0x35423a, 0x4a3226][k % 3]));
  hang(lod ? 16 : 9, 2.4, 19, 0.6, (p, a, k) => gingerMan(local(B, { x: p.x, y: p.y, z: p.z, ry: a, rz: (r() - 0.5) * 0.3, s: lerp(1.25, 0.8, p.y / 20) }), {}, toy, [0xa8242a, 0x2f6a48, 0xc89030][k % 3]));
  hang(lod ? 14 : 8, 2.4, 20, 0.5, (p, a) => cookieHeart(local(B, { x: p.x, y: p.y, z: p.z, ry: a, rz: (r() - 0.5) * 0.3, s: lerp(1.0, 0.7, p.y / 20) }), {}, toy));
  hang(lod ? 12 : 7, 4, 21, 0.45, (p, a, k) => cookieStar(local(B, { x: p.x, y: p.y, z: p.z, ry: a, rz: r(), s: lerp(1.0, 0.65, p.y / 20) }), {}, toy, k % 2 ? 6 : 5));
  hang(lod ? 20 : 11, 2.4, 21, 0.4, (p, a) => candyCane(local(B, { x: p.x, y: p.y, z: p.z, ry: a + r() * 0.8, rz: 0.12, s: lerp(1.15, 0.75, p.y / 20) }), {}, toy));
  hang(lod ? 12 : 7, 3, 21, 0.45, (p, a) => bow(local(B, { x: p.x, y: p.y + 0.45, z: p.z, ry: a, s: lerp(0.95, 0.6, p.y / 20) }), {}, satin, 0x7c1019));

  // лента — широкий бархат с золотым кантом, свисает волнами
  { const P = [], N = [], C = [], I = [], n = lod ? 420 : 260, wd = [-1, -0.82, 0.82, 1], red = new THREE.Color(0x6a0d15), au = new THREE.Color(0xc89038);
    for (let i = 0; i <= n; i++) { const p = i / n, y = lerp(3.0, 22.6, p), a = -TAU * 3.6 * p + 1.2, sw = Math.sin(a * 6 + 1), R = surfR(y) - 0.08 + 0.2 * sw, yy = y - 0.34 * Math.abs(Math.sin(a * 4.5)), w = lerp(0.17, 0.09, p), tw = 0.5 * Math.cos(a * 6 + 1); wd.forEach((q, j) => { P.push(TREE.x + Math.sin(a) * (R - q * w * 0.32), yy + q * w, TREE.z + Math.cos(a) * (R - q * w * 0.32)); const m = v3(Math.sin(a + tw), 0.3 + q * 0.12, Math.cos(a + tw)).normalize(); N.push(m.x, m.y, m.z); const c = j === 0 || j === 3 ? au : red; C.push(c.r, c.g, c.b); }); }
    for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { const a = i * 4 + j; I.push(a, a + 1, a + 4, a + 1, a + 5, a + 4); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); B.add(satin, g, null, null); }

  // шары и бусины — импостеры: идеальная сфера на двух треугольниках, отражения считаем в шейдере
  const bs = []; const TINT = [[0x9c1219, 0.3], [0xd9952e, 0.26], [0xe8c48c, 0.12], [0xb04a20, 0.1], [0xa9b9cc, 0.1], [0x5c0f22, 0.07], [0x1e4a6a, 0.05]], tint = (x) => { for (const [c, w] of TINT) if ((x -= w) < 0) return c; return TINT[0][0]; };
  const want = lod ? 210 : 130; for (let q = 0; q < 3 && bs.length < want; q++) for (const b of tips) { if (bs.length >= want) break; const rad = lerp(0.37, 0.16, b.f) * (0.72 + 0.5 * r()), p = at(b, q ? 0.62 + 0.25 * r() : 0.92 + 0.08 * r(), (r() - 0.5) * (q ? 0.24 : 0.05)), o = out(p); p.addScaledVector(o, 0.06); p.y -= rad * 1.15; if (ok(p, rad * 0.95)) bs.push([p, rad, tint(r()), Math.floor(r() * 5), r()]); }
  { const turns = 4, n = lod ? 820 : 480; let acc = 0, prev = null; const path = (p) => { const y = lerp(2.9, 22.4, p), a = -TAU * turns * p + 4.4, R = surfR(y) + 0.07; return v3(TREE.x + Math.sin(a) * R, y - 0.34 * Math.abs(Math.sin(a * 4)), TREE.z + Math.cos(a) * R); }; const L0 = []; for (let i = 0; i <= 3000; i++) { const p = path(i / 3000); if (prev) acc += p.distanceTo(prev); L0.push(acc); prev = p; } let k = 0; for (let i = 0; i < n; i++) { while (L0[k] < (i + 0.5) / n * acc) k++; const big = i % 6 === 0; bs.push([path(k / 3000), big ? 0.095 : 0.066, big ? 0x9c1219 : 0xdca24a, 0, 0.5]); } }
  bs.push(...extra); const treeN = bs.length - extra.length; // шары с прилавков: порог −1 — горят всегда
  const a = new Float32Array(bs.length * 4), c = new Float32Array(bs.length * 4), f = new Float32Array(bs.length * 2), cc = new THREE.Color(); bs.forEach(([p, rad, t, kind, h], i) => { a.set([p.x - TREE.x, p.y, p.z - TREE.z, rad], i * 4); cc.set(t); c.set([cc.r, cc.g, cc.b, kind], i * 4); f.set([h, i < treeN ? clamp((p.y - 2) / 21.9) : -1], i * 2); });
  quadMesh(bs.length, { aP: [a, 4], aC: [c, 4], aF: [f, 2] }, {
    alphaToCoverage: true, uniforms: { uFwP: { value: ctx.pipe.fwP }, uFwC: { value: ctx.pipe.fwC }, uFogD: kit.U.uFogD, uFogCol: kit.U.uFogCol },
    vertexShader: `attribute vec4 aP,aC; attribute vec2 aF; varying vec2 vq; varying vec3 vc,vw; varying vec4 vk; void main(){ vq=vec2(position.x,position.y*1.16+.16)*1.04; vc=aC.rgb; vk=vec4(aC.w,aF,aP.w); vec4 w=modelMatrix*vec4(aP.xyz,1.); vw=w.xyz; vec4 v=viewMatrix*w; v.xy+=vq*aP.w; v.z+=aP.w*.6; gl_Position=projectionMatrix*v; }`,
    fragmentShader: `varying vec2 vq; varying vec3 vc,vw; varying vec4 vk; uniform vec4 uFwP[4]; uniform vec3 uFwC[4]; uniform float uFogD; uniform vec3 uFogCol; ${GLSL} float uW,uH;
      vec3 sky(vec3 d,float b){ vec3 c=mix(vec3(.10,.14,.27),vec3(.02,.035,.10),smoothstep(0.,.8,d.y)); c=mix(vec3(.26,.25,.31)+vec3(.42,.25,.12)*uW*smoothstep(0.,-.5,d.y),c,smoothstep(-.34-b,.04+b,d.y)); float a=atan(d.z,d.x)+uH; float w=sin(a*5.+2.6*sin(a*2.+uH)); c+=vec3(1.5,.72,.24)*smoothstep(.45,.95,w)*smoothstep(.07+.06*w,.0,abs(d.y+.02+.05*sin(a*3.)))*(1.-b); return c; }
      void main(){ float r2=dot(vq,vq), e=length(vq), px=fwidth(e), al=clamp((1.-e)/px+.5,0.,1.); bool cap=e>1.-px*.5 && abs(vq.x)<.24 && vq.y>.9 && vq.y<1.24 && vk.w>.12; if(al<.04&&!cap) discard;
        vec3 n=vec3(vq,sqrt(max(0.,1.-r2))), base=vc; float metal=.85, rough=0.; if(cap){ n=normalize(vec3(vq.x*3.5,.2,.7)); base=vec3(.72,.47,.16); al=1.; }
        vec3 N=normalize((vec4(n,0.)*viewMatrix).xyz), V=normalize(cameraPosition-vw), R=reflect(-V,N); float h=vk.y*6.28, on=tOn(vk.z); uW=min(on,1.); uH=h; float an=atan(N.x,N.z)+h;
        if(!cap){ if(vk.x>3.5){ float s=smoothstep(.0,.12,sin(an*5.+N.y*4.)); base=mix(base,vec3(.80,.55,.20),s); } else if(vk.x>2.5){ float s=smoothstep(.09,.05,abs(N.y-.16*asin(sin(an*7.))/1.57)); s=max(s,smoothstep(.04,.02,abs(abs(N.y)-.42))); base=mix(base,vec3(.86,.62,.26),s); } else if(vk.x>1.5){ float s=smoothstep(.1,.5,N.y+.12*sin(an*6.)); base=mix(base,vec3(.78,.84,.95),s*.85); rough=s; metal=mix(metal,.2,s); } }
        float F=.06+.94*pow(1.-max(dot(N,V),0.),5.); vec3 tn=normalize(vec3(vw.x-${TREE.x.toFixed(1)},.1,vw.z-(${TREE.z.toFixed(1)}))); float open=smoothstep(-.7,.5,dot(R,tn));
        vec3 g=treeGlow(vw), env=sky(R,rough)*open, near=vec3(0.);
        for(int i=0;i<5;i++){ float fi=float(i); vec3 d=normalize(vec3(sin(h*3.+fi*2.3),.9*sin(h*7.+fi*1.9),cos(h*3.+fi*2.3))+tn*.45); float k=max(dot(R,d),0.); near+=mix(vec3(1.,.55,.18),vec3(1.,.72,.40),fract(fi*.37+h))*(pow(k,320.)*5.+pow(k,26.)*.22)*(1.-rough*.8); } near*=on;
        float moon=pow(max(dot(R,normalize(vec3(-.46,.88,-.40))),0.),180.)*1.4*(1.-rough); vec3 dif=base*(vec3(.10,.14,.25)*(.5+.5*N.y)+vec3(.12,.07,.035)*(.5-.3*N.y)+g*.55+vec3(.30,.15,.06)*on*(.6-.4*dot(N,tn)));
        vec3 col=dif*(1.-metal*.62)+(env+near)*(base*metal*2.0+vec3(F*.7))+moon*(base*.5+.5);
        for(int i=0;i<4;i++){ vec3 D=uFwP[i].xyz-vw; vec3 l=normalize(D); col+=uFwC[i]*(base*(.18*max(dot(N,l),0.)+.04)+(base+.3)*pow(max(dot(R,l),0.),60.)*.9)/(1.+dot(D,D)*.0006); }
        float f=1.-exp(-length(cameraPosition-vw)*uFogD); col=mix(min(col,vec3(5.)),uFogCol,f*mix(1.,.35,smoothstep(0.,45.,vw.y))); gl_FragColor=vec4(col,al); }`,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendEquationAlpha: THREE.MaxEquation,
  });

  // ---------- под ёлкой: сугроб-подушка, подарки, игрушки ----------
  const pal = [0x8e1a20, 0x1f4a38, 0xd9c7a8, 0x27405f, 0xb07a2c, 0x6b1f33, 0x7c8f9c, 0x9c4a24], rib = [0xd9a440, 0xe6d8bc, 0xa81f28, 0xc7ccd2];
  { const g = new THREE.CircleGeometry(7.0, lod ? 36 : 24, 0, TAU), p = g.attributes.position; g.dispose?.(); const P = [], I = [], M = lod ? 40 : 26, K = 6; for (let k = 0; k <= K; k++) for (let j = 0; j < M; j++) { const q = k / K, t = j / M * TAU, R = q * 6.9 * (1 + 0.03 * Math.sin(t * 5)); P.push(TREE.x + Math.cos(t) * R, L.groundHeight(TREE.x, TREE.z) + (k === K ? -0.12 : 0.34 * Math.pow(1 - q * q, 0.7) + 0.05 * Math.sin(t * 7 + q * 9)), TREE.z + Math.sin(t) * R); } for (let k = 0; k < K; k++) for (let j = 0; j < M; j++) { const a0 = k * M + j, b0 = k * M + (j + 1) % M; I.push(a0, b0, a0 + M, b0, b0 + M, a0 + M); } const s = new THREE.BufferGeometry(); s.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); s.setIndex(I); s.computeVertexNormals(); B.add(snow, s, null, 0xffffff); }
  const put = (ang, rad) => ({ x: TREE.x + Math.cos(ang) * rad, z: TREE.z + Math.sin(ang) * rad, y: 0.2 });
  const n = lod ? 27 : 16; for (let i = 0; i < n; i++) { const ang = i / n * TAU + (r() - 0.5) * 0.2, rad = 4.4 + 1.7 * r(), w = 0.75 + 0.75 * r(), d = 0.75 + 0.6 * r(), h = 0.5 + 0.75 * r(), m = { ...put(ang, rad), ry: r() * 3, y: 0.12 }; gift(local(B, m), {}, toySnow, satin, w, h, d, pal[Math.floor(r() * 8)], rib[Math.floor(r() * 4)]); if (r() < 0.45) gift(local(B, { ...m, y: 0.12 + h, ry: r() * 3 }), {}, toySnow, satin, w * 0.6, h * 0.6, d * 0.6, pal[Math.floor(r() * 8)], rib[Math.floor(r() * 4)]); }
  const face = (ang) => Math.PI / 2 - ang; for (const [ang, rad, s, c, sc] of [[2.62, 6.2, 1.25, 0x8a5a34, 0x8a1e22], [3.55, 6.1, 1.0, 0xc7b294, 0x2c5a48], [0.9, 6.1, 1.2, 0x6b4630, 0xb0872c]]) teddy(local(B, { ...put(ang, rad), ry: face(ang), s }), {}, toySnow, c, sc);
  for (const ang of [2.83, 3.13]) nutcracker(local(B, { ...put(ang, 7.75), y: 0.0, ry: face(2.98) }), {}, toySnow, gold, ang < 3 ? 0x8a1e22 : 0x1f3f5c);

  // оградка: штакетник со снегом, ворота между щелкунчиками
  const FR = 7.55, NP = lod ? 84 : 56, wood = 0x8a5f3c; for (let i = 0; i < NP; i++) { const ang = (i + 0.5) / NP * TAU; if (Math.abs(ang - 2.98) < 0.17) continue; const l = local(B, { ...put(ang, FR), y: 0, ry: face(ang) }), tall = i % 7 === 3; l.add(toySnow, box(0.2, 0.78, 0.07), { y: 0.42 + (r() - 0.5) * 0.05, rz: (r() - 0.5) * 0.05 }, new THREE.Color(wood).multiplyScalar(0.8 + 0.4 * r())); l.add(toySnow, memoCone(), { y: 0.88, sx: 0.14, sy: 0.16, sz: 0.06, ry: Math.PI / 4 }, wood); for (const y of [0.28, 0.62]) l.add(toySnow, box(TAU * FR / NP * 1.05, 0.08, 0.06), { y, z: -0.06 }, 0x74502f); l.add(snow, ball(0.5, 6, 4), { y: 0.68, z: -0.06, sx: TAU * FR / NP * 1.1, sy: 0.14, sz: 0.17 }, 0xffffff); if (tall) { l.add(toySnow, cyl(0.075, 0.09, 1.35, 7), { y: 0.66 }, 0x3a2a20); l.add(snow, ball(0.13, 7, 5), { y: 1.36, sy: 0.6 }, 0xffffff); } }
}
const memoCone = () => (memoCone.g ||= new THREE.ConeGeometry(0.75, 1, 4));
