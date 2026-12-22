// Семейные фото: гобелены над городом, портрет между воздушными шарами, рамка на подоконнике.
// Снимок выводится через обратную тональную кривую — на экране он такой же, как в альбоме, а ткань вокруг живёт в свете сцены.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PHOTO_SLOTS, GLOBE, SILL_Y, FLAME, TANGERINES, CANDLE, BASE, TWIG, clamp, smooth, lerp, rng, groundHeight } from './layout.js';
import { cameraAt } from './timeline.js';
import { detectQuality } from './quality.js';
import { paintPlaceholders, paintTrim } from './photo-art.js';
import { initPicker } from './photo-picker.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V3(0, 1, 0), f4 = (x) => Number(x).toFixed(5);
const params = () => new URLSearchParams(location.search);

// ---------- загрузка снимков ----------
function toTexture(canvas) {
  const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
function decode(src) { return new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => no(new Error('снимок не читается')); im.src = src; }); }
async function toPhoto(p, max) { // <img> уже учитывает EXIF-поворот; рисуем в canvas нужного размера
  const im = await decode(p.src), w = im.naturalWidth, h = im.naturalHeight, k = Math.min(1, max / Math.max(w, h)), c = document.createElement('canvas');
  c.width = Math.max(2, Math.round(w * k)); c.height = Math.max(2, Math.round(h * k)); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height);
  return { texture: toTexture(c), aspect: c.width / c.height, caption: (p.caption || '').trim(), placeholder: false, name: p.name || '', src: p.src };
}
export async function loadPhotos(list, config) {
  const max = detectQuality(params()).name === 'low' ? 1024 : 1400, out = [];
  for (const p of (list || []).slice(0, PHOTO_SLOTS.length)) try { out.push(await toPhoto(p, max)); } catch { /* битый снимок пропускаем: остальные важнее */ }
  if (out.length) return out;
  return paintPlaceholders(max >= 1400 ? 1 : 0.8).map((c) => ({ texture: toTexture(c), aspect: c.width / c.height, caption: '', placeholder: true }));
}

// ---------- кто на каком баннере ----------
// Первое фото — рамка и небо (с седьмого снимка небо получает своё). Середина — по кругу; порядок чуть меняем,
// если горизонтальный снимок попадает на узкое полотно, а вертикальный — на широкое; соседи всегда разные.
function assign(photos) {
  const n = photos.length, sky = n >= 7 ? 6 : 0; if (n === 1) return Array(7).fill(0);
  const pool = []; for (let i = 0; pool.length < 5; i++) { const k = n > 5 ? 1 + i : (i + 1) % n; pool.push(k); }
  let best = null, bs = -1e9; const used = Array(5).fill(false), cur = [];
  const fit = (slot, a) => { const s = slot.maxW / slot.maxH; return Math.sqrt(a > s ? s / a : a / s); };
  (function go(d) {
    if (d === 5) { let s = 0; for (let i = 0; i < 5; i++) { s += fit(PHOTO_SLOTS[i + 1], photos[cur[i]].aspect) - (cur[i] === pool[i] ? 0 : 0.035); if (i && cur[i] === cur[i - 1]) s -= 3; } if (cur[0] === 0) s -= 1.5; if (cur[4] === sky) s -= 1.5; if (s > bs) { bs = s; best = cur.slice(); } return; }
    for (let i = 0; i < 5; i++) if (!used[i]) { used[i] = true; cur.push(pool[i]); go(d + 1); cur.pop(); used[i] = false; }
  })(0);
  return [0, ...best, sky];
}
// Пропорции кадра на полотне: режем не больше 10%, сверху — четверть лишнего (лица обычно выше середины)
function cropTo(a, s) {
  const K = 0.9, b = a > s ? Math.max(s, a * K) : Math.min(s, a / K); // b — пропорции видимой части
  return b < a ? { a: b, sx: b / a, sy: 1, ox: (1 - b / a) / 2, oy: 0 } : { a: b, sx: 1, sy: a / b, ox: 0, oy: (1 - a / b) * 0.75 };
}

// ---------- обратная тональная кривая (AgX из pipeline.js) ----------
const m3 = (a) => new THREE.Matrix3().fromArray(a);
const AI = m3([0.856627153315983, 0.137318972929847, 0.11189821299995, 0.0951212405381588, 0.761241990602591, 0.0767994186031903, 0.0482516061458583, 0.101439036467562, 0.811302368396859]);
const AO = m3([1.1271005818144368, -0.1413297634984383, -0.14132976349843826, -0.11060664309660323, 1.157823702216272, -0.11060664309660294, -0.016493938717834573, -0.016493938717834257, 1.2519364065950405]);
const S2R = m3([0.6274, 0.0691, 0.0164, 0.3293, 0.9195, 0.0880, 0.0433, 0.0113, 0.8956]), R2S = m3([1.6605, -0.1246, -0.0182, -0.5876, 1.1329, -0.1006, -0.0728, -0.0083, 1.1187]);
const glm = (m) => `mat3(${m.elements.map(f4).join(',')})`;
function invCurve() { // 1D: обращение полинома контраста
  const N = 512, d = new Uint16Array(N * 4), poly = (v) => 15.5 * v ** 6 - 40.14 * v ** 5 + 31.96 * v ** 4 - 6.868 * v ** 3 + 0.4298 * v * v + 0.1191 * v - 0.00232;
  for (let i = 0; i < N; i++) { let a = 0, b = 1; for (let k = 0; k < 30; k++) { const m = (a + b) / 2; if (poly(m) < i / (N - 1)) a = m; else b = m; } d[i * 4] = THREE.DataUtils.toHalfFloat(a); d[i * 4 + 3] = 15360; }
  const t = new THREE.DataTexture(d, N, 1, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
const TONE = /* glsl */`
  uniform sampler2D uInv; uniform float uExpo;
  float inv1(float y){ return texture2D(uInv, vec2((clamp(y,0.,1.)*511.+.5)/512., .5)).r; }
  vec3 unTone(vec3 d){ // d — желаемый линейный цвет на экране, результат — HDR для кадра
    vec3 v=pow(max(${glm(R2S.clone().invert())}*d,0.),vec3(1./2.2)); v=${glm(AO.clone().invert())}*v; float l=dot(v,vec3(.2126,.7152,.0722));
    v=pow(max(l+(v-l)/1.42,0.),vec3(1./1.38)); v=exp2(vec3(inv1(v.r),inv1(v.g),inv1(v.b))*16.5-12.47393);
    return max(${glm(AI.clone().multiply(S2R).invert())}*v,0.)/uExpo; }`;

// ---------- ткань: колыхание и раскатывание в вершинном шейдере ----------
const CLOTH_V = /* glsl */`
  uniform vec4 uDim; uniform vec4 uPh; uniform vec2 uRoll; varying vec3 vCl; // uDim: ширина, высота с бахромой, амплитуда, радиус рулона; uRoll: раскатано, порыв
  float sway(vec2 p, out vec2 g){ // смещение вдоль нормали и его градиент
    float H=uDim.y, W=uDim.x, v=clamp(-p.y/H,0.,1.2), a=uDim.z*(1.+uRoll.y); float e=a*v*sqrt(v+.02), de=a*1.5*sqrt(v+.02);
    float kx=3.6/W, ky=3.1/H; float A=p.x*kx-p.y*ky*.8-uPh.x, B=p.x*kx*1.9+p.y*ky*1.6-uPh.y, C=-p.x*kx*.8-p.y*ky*2.4-uPh.z;
    float w=.62*sin(A)+.26*sin(B)+.30*sin(C)*uRoll.y; float pl=6.2832*2.5/W, pa=.0045*W*(.35+.65*v);
    g=vec2(e*(.62*kx*cos(A)+.26*1.9*kx*cos(B)-.24*kx*cos(C)*uRoll.y)-pa*pl*sin(p.x*pl), -w*de/H+e*(-.62*.8*ky*cos(A)+.26*1.6*ky*cos(B)-.72*ky*cos(C)*uRoll.y));
    return e*w+pa*cos(p.x*pl); }
  vec3 clothPos(vec2 p, out vec3 n){
    float s=-p.y-uRoll.x; vec2 g;
    if(s<=0.){ float z=sway(p,g); n=normalize(vec3(-g.x,-g.y,1.)); vCl=vec3(p.x,-p.y,1.); return vec3(p,z); }
    float z=sway(vec2(p.x,-uRoll.x),g); float left=max(.001,uDim.y-uRoll.x); float R=uDim.w*sqrt(left/uDim.y)+.06; float a=s/R; float r=R*(1.-.45*s/uDim.y);
    n=vec3(0.,sin(a),cos(a)); vCl=vec3(p.x,-p.y,0.); return vec3(p.x,-uRoll.x-r*sin(a),z+R-r*cos(a)); }`;

const CLOTH_F = /* glsl */`
  varying vec3 vCl; uniform sampler2D uPhoto,uTrim,uCap; uniform vec4 uRect,uCrop,uB,uCapR; uniform vec3 uVelvet,uFw; uniform vec2 uGain; uniform float uFr;
  float kPhoto=0., kGold=0.; vec2 gX, gY; // производные берём один раз, до ветвлений: внутри if они не определены, и кадр переставал повторяться точь-в-точь
  vec3 thr(vec3 c){ vec3 h=unTone(c); return h*smoothstep(.35,1.6,max(h.r,max(h.g,h.b))); }
  vec3 picBloom(vec2 uv, float g){ float L=log2(float(textureSize(uPhoto,0).x)); return thr(textureLod(uPhoto,uv,L-4.5).rgb*g)*.08+thr(textureLod(uPhoto,uv,L-2.6).rgb*g)*.12; } // сколько добавит свечение от светлых мест снимка
  float h11(float x){ return fract(sin(x*91.17)*4375.5); }
  void clothColor(inout vec3 alb){ // uRect: центр и полуразмеры снимка (м); uB: полуширина, высота полотна без бахромы, кайма, период узора
    vec2 p=vCl.xy; gX=dFdx(p); gY=dFdy(p); float px=max(length(gX),length(gY));
    if(p.y>uB.y){ // бахрома: кручёные золотые нити неровной длины
      float n=p.x/uFr*9., id=floor(n), f=fract(n)-.5, t=(p.y-uB.y)/uFr; if(t>.80+.2*h11(id)) discard;
      float th=mix(.75, .5+.5*cos(f*6.2832), smoothstep(.12,.04,px/uFr)); alb=vec3(.66,.40,.13)*th*(1.05-.5*t)*(.85+.3*h11(id+7.)); kGold=.5; return; }
    vec4 d=vec4(p.x+uB.x,uB.x-p.x,p.y,uB.y-p.y); float side=min(d.x,d.y), m=min(side,min(d.z,d.w));
    vec3 tr=uVelvet;
    if(m<uB.z){ float al=side<=min(d.z,d.w)?p.y-uB.y*.5:p.x; vec2 uv=vec2(al/uB.w+.5,1.-m/uB.z); tr=textureGrad(uTrim,uv,vec2(px/uB.w,0.),vec2(0.,px/uB.z)).rgb; }
    kGold=smoothstep(.10,.30,tr.g); alb=tr;
    if(vCl.z<.999) { kGold*=.6; return; }
    vec2 q=(p-uRect.xy)/uRect.zw; vec2 e=(abs(q)-1.)*uRect.zw; float o=max(e.x,e.y);
    vec2 c=(p-uCapR.xy)/uCapR.zw; if(uCapR.w>0. && abs(c.x)<1. && abs(c.y)<1.){ vec2 dc=vec2(.5/uCapR.z,.0625/uCapR.w); float k=textureGrad(uCap,vec2(.5+.5*c.x*(gl_FrontFacing?1.:-1.), mix(uCrop.z,uCrop.w,.5+.5*c.y)),gX*dc,gY*dc).r; alb=mix(alb,vec3(.80,.52,.20)*(.55+.45*k),smoothstep(.12,.5,k)); kGold=max(kGold,smoothstep(.2,.6,k)*.7); }
    alb*=mix(.45,1.,smoothstep(0.,uB.z*.16,max(o,0.))); // тень у края снимка
    kPhoto=1.-smoothstep(-px*.7,px*.7,o); }`;

function makeClothMaterial(kit, uniforms) {
  const m = kit.mat({ vertexColors: false, side: THREE.DoubleSide, roughness: 0.82, grain: 0, envMapIntensity: 0.9 }); const base = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    base.call(m, s, r); Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('void main() {', `${CLOTH_V}\nvoid main() {`).replace('#include <beginnormal_vertex>', 'vec3 clN; vec3 clP=clothPos(position.xy,clN); vec3 objectNormal=clN;').replace('#include <begin_vertex>', 'vec3 transformed=clP;');
    s.fragmentShader = s.fragmentShader.replace('void main() {', `${TONE}\n${CLOTH_F}\nvoid main() {`)
      .replace('#include <color_fragment>', '#include <color_fragment>\nclothColor(diffuseColor.rgb);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(roughness,.42,kGold);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=.62*kGold;')
      .replace('#include <opaque_fragment>', `{
        vec3 V=normalize(vViewPosition); float nv=abs(dot(normal,V)); vec3 up=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);
        vec2 q=(vCl.xy-uRect.xy)/uRect.zw; float spot=mix(1.,.62,smoothstep(.2,1.5,length(q*vec2(.8,.72)+vec2(0.,.12))));
        vec3 Lf=normalize(V*.4+up+vec3(-.5,0.,0.)); float fold=clamp(1.+2.1*(dot(normal,Lf)-dot(normalize(vNormal0),Lf)),.74,1.12);
        // софит над полотном: тёплый бархат, живое золото
        outgoingLight+=diffuseColor.rgb*vec3(1.,.70,.42)*uGain.y*spot*fold*(.55+.45*nv)+uVelvet*vec3(1.,.6,.4)*.35*pow(1.-nv,3.);
        if(kPhoto>.001){
          vec2 t=vec2(.5+.5*q.x*(gl_FrontFacing?1.:-1.),.5+.5*q.y); vec2 uv=vec2(uCrop.x*.5+t.x*(1.-uCrop.x),1.-(uCrop.y*.25+t.y*(1.-uCrop.y)));
          vec2 du=.5*(1.-uCrop.xy)/uRect.zw; vec3 c=textureGrad(uPhoto,uv,gX*du,gY*du).rgb; float weave=.99+.018*(sin(vCl.x*70.)*sin(vCl.y*70.))*smoothstep(.03,.008,length(gX));
          vec3 disp=c*vec3(1.,.98,.94)*uGain.x*mix(1.03,.80,smoothstep(.35,1.55,length(q*vec2(.9,1.)+vec2(0.,.25))))*fold*weave; // ровный тёплый свет галереи
          vec3 h=unTone(disp), hb=picBloom(uv,uGain.x); h=max(h-hb,h*.4); outgoingLight=mix(outgoingLight,h+c*uFw,kPhoto); }
      }
      #include <opaque_fragment>`)
      .replace('varying vec3 vCl;', 'varying vec3 vCl; varying vec3 vNormal0;');
    s.vertexShader = s.vertexShader.replace('varying vec3 vCl;', 'varying vec3 vCl; varying vec3 vNormal0;').replace('#include <project_vertex>', '#include <project_vertex>\nvNormal0=normalize(normalMatrix*vec3(0.,0.,1.));');
  };
  m.customProgramCacheKey = () => 'photo-cloth'; return m;
}
function makeClothDepth(uniforms) {
  const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, uniforms); s.vertexShader = s.vertexShader.replace('void main() {', `${CLOTH_V}\nvoid main() {`).replace('#include <begin_vertex>', 'vec3 clN; vec3 transformed=clothPos(position.xy,clN);'); };
  m.customProgramCacheKey = () => 'photo-cloth-depth'; return m;
}

// ---------- резьба и снасти ----------
// Точёный столб: профиль [высота 0..1, радиус]; twist закручивает полосы, relief — рельеф витков
function turned(profile, h, { cols = 24, twist = 0, relief = 0, bands = 0 } = {}) {
  const pos = [], idx = [], rows = profile.length; const R = (i, j) => { const p = profile[i], ph = j / cols * Math.PI * 2; return p[1] * (1 + relief * Math.cos(ph * bands) * (p[2] ?? 1)); };
  for (let i = 0; i < rows; i++) for (let j = 0; j <= cols; j++) { const y = profile[i][0] * h, a = j / cols * Math.PI * 2 + y * twist, r = R(i, j); pos.push(Math.cos(a) * r, y, Math.sin(a) * r); }
  for (let i = 0; i < rows - 1; i++) for (let j = 0; j < cols; j++) { const a = i * (cols + 1) + j, b = a + 1, c = a + cols + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// Те же витки, но выбранные столбцы (для чётких полос краски)
function stripes(profile, h, { cols = 24, twist = 0, pick }) {
  const g = turned(profile, h, { cols, twist }), rows = profile.length, src = g.index.array, out = []; for (let i = 0; i < rows - 1; i++) for (let j = 0; j < cols; j++) if (pick(j)) for (let k = 0; k < 6; k++) out.push(src[(i * cols + j) * 6 + k]); g.setIndex(out); return g;
}
const straight = (n, r0, r1) => Array.from({ length: n + 1 }, (_, i) => [i / n, lerp(r0, r1, i / n)]);
function starGeo(R, r, d, n = 5) { // объёмная звезда
  const pos = []; const P = (i) => { const a = i / (2 * n) * Math.PI * 2 + Math.PI / 2, q = i % 2 ? r : R; return [Math.cos(a) * q, Math.sin(a) * q, 0]; };
  for (let i = 0; i < 2 * n; i++) { const a = P(i), b = P(i + 1); pos.push(...a, ...b, 0, 0, d, ...b, ...a, 0, 0, -d); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
}
const sag = (a, b, s, n) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, p = a.clone().lerp(b, t); p.y -= s * 4 * t * (1 - t); return p; });
function tube(pts, r, seg = 5) { return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), Math.max(2, (pts.length - 1) * 2), r, seg, false); }
function sprigGeo() { // веточка: стебель и мягкие иглы; нормали «наружу» — снег ложится сверху
  const r = rng(77), pos = [], nor = [], col = []; const N = 20;
  for (let i = 0; i < N; i++) {
    const y = 0.04 + 0.92 * i / N, a = i * 2.39996, L = 0.36 * (1.05 - 0.55 * y) * (0.85 + 0.3 * r()), out = V3(Math.cos(a), 0.62 + 0.5 * y, Math.sin(a)).normalize(), side = V3(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(0.052);
    const b = V3(0, y, 0), t = b.clone().addScaledVector(out, L); for (const p of [b.clone().add(side), b.clone().sub(side), t]) { pos.push(p.x, p.y, p.z); nor.push(out.x, out.y * 0.6 + 0.2, out.z); }
    const k = 0.7 + 0.5 * r(); for (const m of [0.6, 0.6, 1.25]) col.push(k * m, k * m, k * m);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g;
}

export function create(ctx) {
  const { kit, townScene, roomScene, quality } = ctx, D = quality.detail, low = D < 0.7;
  const inv = invCurve(), trims = [paintTrim('burgundy'), paintTrim('green')].map((c) => { const t = toTexture(c); t.wrapS = THREE.RepeatWrapping; return t; }), VELVET = [new THREE.Color(0x4a0d14), new THREE.Color(0x10301f)];
  const shared = { uInv: { value: inv }, uExpo: { value: 1.12 }, uFw: { value: new THREE.Color(0, 0, 0) } };

  // ---------- материалы: общие для всех построек ----------
  const wood = kit.mat({ roughness: 0.72, snow: 1, grain: 0.3 }), paint = kit.mat({ roughness: 0.5, snow: 0.9, grain: 0.16 }), gold = kit.mat({ roughness: 0.34, metalness: 0.85, snow: 0.7, grain: 0.05, envMapIntensity: 1.6 }), bulbs = kit.glow({ intensity: 3.4 });
  const fir = kit.mat({ roughness: 0.85, snow: 0.42, grain: 0.1, side: THREE.DoubleSide });
  { const b = fir.onBeforeCompile, nb = THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'); fir.onBeforeCompile = (s, r) => { b.call(fir, s, r); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', nb); }; fir.customProgramCacheKey = () => 'photo-fir'; }
  for (const m of [wood, paint, fir]) warmSelf(m, m === fir ? 0.30 : 0.26); // отсвет собственных гирлянд
  const sprig = sprigGeo();
  function warmSelf(m, k) { const b = m.onBeforeCompile, key = m.customProgramCacheKey(); m.onBeforeCompile = (s, r) => { b.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `outgoingLight+=diffuseColor.rgb*vec3(1.,.66,.36)*${f4(k)}*(.45+.55*max(0.,dot(normal,normalize(vViewPosition))));\n#include <opaque_fragment>`); }; m.customProgramCacheKey = () => `${key}:self${k}`; }

  // Набор декора одной группы (город или шары): веточки, лампочки, дерево, золото
  function kitbag() {
    const B = new kit.Builder(), sprigs = [], halos = []; let seed = 1;
    const bag = {
      B,
      garland(pts, { per = 14, size = 0.66, bulbsEvery = 1.05, deco = true } = {}) { // еловая гирлянда по ломаной
        const c = new THREE.CatmullRomCurve3(pts), len = c.getLength(), n = Math.max(4, Math.round(len * per * (low ? 0.6 : 1))), r = rng(100 + seed++), T = V3(), P = V3();
        for (let i = 0; i <= n; i++) { const u = i / n; c.getPointAt(u, P); c.getTangentAt(u, T); const a = i * 2.39996 + r(), e1 = V3().crossVectors(T, Math.abs(T.y) > 0.9 ? V3(1, 0, 0) : UP).normalize(), e2 = V3().crossVectors(T, e1); const o = e1.multiplyScalar(Math.cos(a)).addScaledVector(e2, Math.sin(a)); sprigs.push({ p: P.clone(), d: o.multiplyScalar(0.8).addScaledVector(T, (i % 2 ? 1 : -1) * 0.75).normalize(), s: size * (0.8 + 0.45 * r()), a: r() * 6.28, k: r() }); }
        const m = Math.max(2, Math.round(len / bulbsEvery)); for (let i = 0; i <= m; i++) { const u = clamp((i + (r() - 0.5) * 0.4) / m), p = c.getPointAt(u); const a = r() * 6.28; p.x += Math.cos(a) * size * 0.42; p.z += Math.sin(a) * size * 0.42; p.y -= size * (0.15 + 0.3 * r()); bag.bulb(p, 0.1); }
        if (deco) for (let i = 0; i < len / 1.5; i++) { const p = c.getPointAt(r()), q = r(), a = r() * 6.28; p.x += Math.cos(a) * size * 0.5; p.z += Math.sin(a) * size * 0.5; p.y -= size * 0.3 * r(); if (q < 0.45) B.sphere(gold, 0.15 + 0.06 * r(), p, 0xdcb468, 9, 6); else if (q < 0.75) B.sphere(paint, 0.14 + 0.05 * r(), p, 0x8c1a20, 9, 6); else for (let j = 0; j < 3; j++) B.sphere(paint, 0.075, { x: p.x + (r() - 0.5) * 0.2, y: p.y + (r() - 0.5) * 0.2, z: p.z + (r() - 0.5) * 0.2 }, 0xa81c1e, 6, 4); }
      },
      bulb(p, r = 0.1, c = 0xffb45a, h = 1) { B.sphere(bulbs, r, p, c, 6, 4); halos.push({ x: p.x, y: p.y, z: p.z, size: r * 8.5, color: 0xffa040, i: 0.42 * h }); },
      rope(pts, r = 0.05, c = 0xb08a52) { B.add(wood, tube(pts, r, 5), null, c); },
      lantern(p, s = 1) { // кованый фонарик на крючке: p — точка подвеса
        const { x, y, z } = p, k = 0x2a1c14; B.cyl(paint, 0.02 * s, 0.02 * s, 0.35 * s, 4, { x, y: y - 0.17 * s, z }, k); B.cone(paint, 0.36 * s, 0.3 * s, 6, { x, y: y - 0.48 * s, z }, k); B.cyl(paint, 0.3 * s, 0.26 * s, 0.08 * s, 6, { x, y: y - 1.2 * s, z }, k); B.cyl(bulbs, 0.2 * s, 0.17 * s, 0.5 * s, 6, { x, y: y - 0.9 * s, z }, 0xc97a30);
        for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; B.cyl(paint, 0.022 * s, 0.022 * s, 0.56 * s, 4, { x: x + Math.cos(a) * 0.25 * s, y: y - 0.9 * s, z: z + Math.sin(a) * 0.25 * s }, k); } halos.push({ x, y: y - 0.9 * s, z, size: 1.9 * s, color: 0xffa040, i: 0.85 });
      },
      finial(p, s = 1, ry = 0) { const { x, y, z } = p; B.sphere(gold, 0.3 * s, { x, y, z }, 0xdcb468, 14, 10); B.cone(gold, 0.13 * s, 0.7 * s, 10, { x, y: y + 0.5 * s, z }, 0xdcb468); B.add(gold, starGeo(0.72 * s, 0.3 * s, 0.2 * s), { x, y: y + 1.3 * s, z, ry }, 0xe8c070); halos.push({ x, y: y + 1.3 * s, z, size: 2 * s, color: 0xffb050, i: 0.3 }); },
      bow(p, s, ry) { // алый бант с лентами
        const m = kit.tr({ x: p.x, y: p.y, z: p.z, ry }), add = (g, o, c = 0x9a1a22) => B.add(paint, g, m.clone().multiply(kit.tr(o)), c);
        for (const k of [-1, 1]) { add(new THREE.TorusGeometry(0.2 * s, 0.08 * s, 6, 14), { x: k * 0.24 * s, y: 0.05 * s, rz: k * 0.5, sx: 1.3, sz: 1.7 }); add(new THREE.BoxGeometry(0.17 * s, 0.85 * s, 0.03 * s), { x: k * 0.17 * s, y: -0.45 * s, rz: k * 0.28, rx: 0.1 }); } add(new THREE.SphereGeometry(0.12 * s, 10, 8), { z: 0.05 * s }, 0xb02228);
      },
      tassel(p, s = 1) { const { x, y, z } = p; B.sphere(gold, 0.13 * s, { x, y, z }, 0xdcb468, 10, 8); B.cyl(gold, 0.1 * s, 0.19 * s, 0.6 * s, 10, { x, y: y - 0.4 * s, z }, 0xcfa65c); },
      snow(p, r, sy = 0.45) { B.sphere(wood, r, { x: p.x, y: p.y, z: p.z, sy }, 0xe6edf8, 14, 9); },
      build(parent) {
        const out = B.build(parent); out.forEach((m) => { m.receiveShadow = false; m.castShadow = m.material === wood; });
        if (sprigs.length) { sprigs.sort((a, b) => (a.p.x * 97.31 % 1) - (b.p.x * 97.31 % 1)); /* вперемешку: издалека хватает каждой четвёртой веточки */ const im = new THREE.InstancedMesh(sprig, fir, sprigs.length), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), M = new THREE.Matrix4(), c = new THREE.Color(); sprigs.forEach((s, i) => { q.setFromUnitVectors(UP, s.d); q2.setFromAxisAngle(UP, s.a); im.setMatrixAt(i, M.compose(s.p, q.multiply(q2), V3(s.s, s.s, s.s))); im.setColorAt(i, c.setRGB(lerp(0.05, 0.10, s.k), lerp(0.15, 0.25, s.k), lerp(0.075, 0.10, s.k))); }); im.castShadow = false; im.computeBoundingSphere(); parent.add(im); out.push(im); }
        if (halos.length) { const h = kit.makeHalos(halos); parent.add(h); out.push(h); } return out;
      },
    };
    return bag;
  }

  // ---------- полотно ----------
  // размеры: внешние пределы слота, внутри — бахрома, кайма, строка подписи
  function clothSize(slot, ph) {
    const K = Math.min(slot.maxW, slot.maxH), b = K * 0.052 + 0.22, fr = b * 0.72, cap = ph.caption ? K * 0.082 : 0, aw = slot.maxW - 2 * b, ah = slot.maxH - 2 * b - cap - fr, crop = cropTo(ph.aspect, aw / ah);
    let w = aw, h = w / crop.a; if (h > ah) { h = ah; w = h * crop.a; } return { b, fr, cap, crop, w, h, W: w + 2 * b, H: h + 2 * b + cap };
  }
  const capCanvas = document.createElement('canvas'); capCanvas.width = 1024; capCanvas.height = 512; const capTex = new THREE.CanvasTexture(capCanvas); capTex.anisotropy = 8;
  function writeCaption(i, text, aspect) { // строка вышивки в атласе: белое по чёрному, со стежками
    const g = capCanvas.getContext('2d'), h = 64, y = i * h; g.fillStyle = '#000'; g.fillRect(0, y, 1024, h); if (!text) return; g.save(); g.beginPath(); g.rect(0, y, 1024, h); g.clip(); const kx = 1024 / (aspect * h); // строка сплющена под ширину полотна
    let fs = 46; g.font = `italic ${fs}px Georgia, "Times New Roman", serif`; const w = g.measureText(text).width, mw = 1024 / kx - 24; if (w > mw) { fs *= mw / w; g.font = `italic ${fs}px Georgia, "Times New Roman", serif`; }
    g.translate(512, y + h / 2); g.scale(kx, 1); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.strokeStyle = '#777'; g.lineWidth = 3.4; g.strokeText(text, 0, 1); g.fillStyle = '#fff'; g.fillText(text, 0, 1); g.globalCompositeOperation = 'multiply'; g.strokeStyle = 'rgba(90,90,90,.55)'; g.lineWidth = 0.9; g.beginPath(); for (let x = -mw / 2 - 40; x < mw / 2 + 40; x += 3) { g.moveTo(x, 34); g.lineTo(x + 18, -34); } g.stroke(); g.restore();
  }
  function makeCloth(slot, i, ph, variant) {
    const z = clothSize(slot, ph), full = z.H + z.fr, nx = low ? 16 : 22, ny = low ? 40 : 52; const geo = new THREE.PlaneGeometry(z.W, full, nx, ny); geo.translate(0, -full / 2, 0); geo.computeBoundingSphere(); geo.boundingSphere.radius += 2;
    const per = z.b * 4, u = {
      ...shared, uDim: { value: new THREE.Vector4(z.W, full, slot.kind === 'tower' ? 0.09 : 0.016 * full + 0.05, clamp(full * 0.045, 0.3, 0.7)) }, uPh: { value: new THREE.Vector4() }, uRoll: { value: new THREE.Vector2(0.2, 0) },
      uPhoto: { value: ph.texture }, uTrim: { value: trims[variant] }, uCap: { value: capTex }, uRect: { value: new THREE.Vector4(0, z.b + z.h / 2, z.w / 2, z.h / 2) }, uCrop: { value: new THREE.Vector4(1 - z.crop.sx, 1 - z.crop.sy, 1 - i / 8 - 1 / 512, 1 - (i + 1) / 8 + 1 / 512) },
      uB: { value: new THREE.Vector4(z.W / 2, z.H, z.b, per) }, uCapR: { value: new THREE.Vector4(0, z.b + z.h + z.cap * 0.56, z.w / 2, z.cap * 0.5) }, uVelvet: { value: VELVET[variant] }, uGain: { value: new THREE.Vector2(0.74, 1.0) }, uFr: { value: z.fr },
    };
    writeCaption(i, ph.caption, z.cap ? z.w / z.cap : 10);
    const mesh = new THREE.Mesh(geo, makeClothMaterial(kit, u)); mesh.castShadow = slot.kind !== 'balloons' && slot.kind !== 'tower'; mesh.customDepthMaterial = makeClothDepth(u); mesh.userData.noSnow = true; mesh.onBeforeRender = () => glowFw(); mesh.receiveShadow = false;
    const unf = slot.unfurl + (slot.kind === 'tower' ? -0.45 : 0), seed = i * 2.17;
    return { mesh, z, full, update(S) {
      const a = S.t - unf, k = clamp(a / 0.7), e = k * k * (3 - 2 * k) * 0.55 + (1 - (1 - k) ** 3) * 0.45, t = S.time, P = Math.PI * 2, w = (f, p) => ((t * f + p) % P + P) % P;
      u.uRoll.value.set(lerp(Math.min(0.5, full * 0.06), full + 0.01, k >= 1 ? 1 : e), a > 0 ? 2.6 * smooth(0.3, 0.75, a) * Math.exp(-Math.max(0, a - 0.7) * 2.6) : 0); u.uPh.value.set(w(1.15, seed), w(1.9, seed * 1.7), w(5.2, seed), 0);
    } };
  }

  // ---------- постройки вокруг полотен ----------
  const ground = (x, z) => groundHeight(x, z);
  const BUILD = {
    // две резные мачты по концам моста, между ними канат, перекладина и полотно
    gate(bag, slot, c, F) {
      const { B } = bag, W = c.z.W, top = F.top, ends = [[13, 1], [-12.6, -1]], tips = [];
      for (const [s, k] of ends) {
        const p = F.at(s, 0, 0), y0 = ground(p.x, p.z) - 0.6, H = top + 3.4 - y0; tips.push(V3(p.x, y0 + H - 0.6, p.z));
        const prof = [[0, 0.95], [0.02, 0.95], [0.03, 0.72], [0.05, 0.72], [0.06, 0.86], [0.075, 0.62], [0.12, 0.55], [0.2, 0.52], [0.3, 0.5], [0.31, 0.64], [0.33, 0.64], [0.34, 0.48], [0.5, 0.44], [0.6, 0.42], [0.61, 0.56], [0.63, 0.56], [0.64, 0.41], [0.8, 0.37], [0.9, 0.34], [0.91, 0.5], [0.935, 0.55], [0.95, 0.34], [1, 0.24]].map(([a, r]) => [a, r]);
        B.add(wood, turned(prof, H, { cols: 16 }), { x: p.x, y: y0, z: p.z }, 0x8d6a4c);
        for (const [a, b, r] of [[0.075, 0.3, 0.6], [0.34, 0.6, 0.5], [0.64, 0.9, 0.42]]) B.add(paint, stripes(straight(10, r, r * 0.86), H * (b - a), { cols: 18, twist: 0.42, pick: (j) => j % 6 < 2 }), { x: p.x, y: y0 + H * a, z: p.z }, 0x8a1f24);
        bag.finial(V3(p.x, y0 + H + 0.2, p.z), 1.15, F.ry); bag.snow(V3(p.x, y0 + 0.2, p.z), 1.5, 1.0);
        // гирлянда спиралью и фонарь на кованом кронштейне
        const sp = []; for (let i = 0; i <= 26; i++) { const t = i / 26, a = t * 11 * k; sp.push(V3(p.x + Math.cos(a) * 0.66, y0 + 3 + t * (H - 5), p.z + Math.sin(a) * 0.66)); } bag.garland(sp, { per: 5, size: 0.5, bulbsEvery: 1.7, deco: false });
        const q = F.at(s - k * 1.5, 0, 0.5), ly = top - 3.4; B.add(paint, tube([V3(p.x, ly - 0.7, p.z), F.at(s - k * 0.8, 0, 0.3).setY(ly - 0.1), V3(q.x, ly + 0.1, q.z)], 0.06, 5), null, 0x2a1c14); bag.lantern(V3(q.x, ly + 0.1, q.z), 1.5);
      }
      const L = F.at(W / 2 + 0.5, 0.25, 0), R = F.at(-W / 2 - 0.5, 0.25, 0); B.add(wood, new THREE.CylinderGeometry(0.2, 0.2, W + 1.6, 10), F.m({ y: 0.25, rz: Math.PI / 2 }), 0x80604a); for (const s of [1, -1]) { B.add(gold, new THREE.SphereGeometry(0.32, 12, 9), F.m({ x: s * (W / 2 + 0.85), y: 0.25 }), 0xdcb468); bag.tassel(F.at(s * (W / 2 + 0.55), -0.25, 0.1), 1.6); }
      bag.garland(sag(tips[0], L, 1.1, 8), { size: 0.7 }); bag.garland(sag(tips[1], R, 1.1, 8), { size: 0.7 }); bag.garland([L.clone(), F.at(W / 4, 0.42, 0.25), F.at(0, 0.5, 0.3), F.at(-W / 4, 0.42, 0.25), R.clone()], { size: 0.76, per: 15 }); bag.bow(F.at(0, 0.45, 0.7), 1.9, F.ry);
    },
    // два бревенчатых столба с еловыми лапами
    posts(bag, slot, c, F) {
      const { B } = bag, W = c.z.W;
      for (const s of [1, -1]) {
        const p = F.at(s * (W / 2 + 0.62), 0, -0.05), y0 = ground(p.x, p.z) - 0.5, H = F.top + 1.1 - y0; B.add(wood, turned([[0, 0.5], [0.1, 0.44], [0.3, 0.42], [0.5, 0.4], [0.7, 0.4], [0.9, 0.37], [0.97, 0.38], [0.985, 0.3], [1, 0.02]], H, { cols: 14, relief: 0.05, bands: 5, twist: 0.03 }), { x: p.x, y: y0, z: p.z }, 0x86644a);
        for (const y of [0.28, 0.62]) B.cyl(paint, 0.47, 0.47, 0.28, 14, { x: p.x, y: y0 + H * y, z: p.z }, 0x40302a); bag.snow(V3(p.x, y0 + H - 0.05, p.z), 0.58, 0.62); bag.snow(V3(p.x, y0 + 0.6, p.z), 1.2, 0.5);
        for (let i = 0; i < 3; i++) { const a = F.at(s * (W / 2 + 0.62), 0.5 - i * 0.45, 0.45); bag.garland([a, F.at(s * (W / 2 + 0.95 + i * 0.12), -0.5 - i * 0.7, 0.62), F.at(s * (W / 2 + 0.8 + i * 0.3), -1.6 - i * 0.9, 0.55)], { size: 0.75, per: 9, bulbsEvery: 1.8, deco: i === 1 }); } bag.bow(F.at(s * (W / 2 + 0.66), 0.35, 0.95), 1.35, F.ry);
        bag.lantern(F.at(s * (W / 2 + 1.75), -1.0, 0.3), 1.25); B.add(paint, tube([F.at(s * (W / 2 + 0.6), -1.5, 0.1), F.at(s * (W / 2 + 1.2), -0.95, 0.2), F.at(s * (W / 2 + 1.75), -1.0, 0.3)], 0.055, 5), null, 0x2a1c14);
      }
      B.add(wood, turned(straight(8, 0.2, 0.18), W + 2.4, { cols: 10, relief: 0.06, bands: 4 }), F.m({ x: W / 2 + 1.2, y: 0.24, rz: Math.PI / 2 }), 0x8f6c4e); B.add(wood, new THREE.BoxGeometry(W + 2.6, 0.12, 0.5), F.m({ y: 0.47 }), 0xdfe7f4);
      bag.garland(sag(F.at(W / 2 + 0.4, 0.5, 0.35), F.at(-W / 2 - 0.4, 0.5, 0.35), 0.28, 8), { size: 0.72, per: 15 });
    },
    // высокая мачта с перекладиной: a — полосатая, b — резная
    mast(bag, slot, c, F, i) {
      const { B } = bag, W = c.z.W, p = F.at(0, 0, -0.95), y0 = ground(p.x, p.z) - 0.4, H = F.top + 2.3 - y0, alt = i % 2;
      const prof = [[0, 0.85], [0.03, 0.85], [0.04, 0.6], [0.07, 0.66], [0.09, 0.42], [0.3, 0.38], [0.6, 0.34], [0.93, 0.3], [0.94, 0.46], [0.965, 0.46], [0.975, 0.28], [1, 0.22]];
      if (alt) B.add(wood, turned(prof.map(([a, r]) => [a, r, a > 0.09 && a < 0.93 ? 1 : 0]).flatMap((q, j, A) => j < A.length - 1 && q[0] >= 0.09 && q[0] < 0.93 ? Array.from({ length: 6 }, (_, k) => [lerp(q[0], A[j + 1][0], k / 6), lerp(q[1], A[j + 1][1], k / 6), 1]) : [q]), H, { cols: 20, relief: 0.12, bands: 4, twist: 0.7 }), { x: p.x, y: y0, z: p.z }, 0x8d6a4c);
      else { B.add(wood, turned(prof, H, { cols: 16 }), { x: p.x, y: y0, z: p.z }, 0x6e523c); for (const k of [0, 1]) B.add(paint, stripes(straight(16, 0.44, 0.34), H * 0.84, { cols: 24, twist: 0.55, pick: (j) => (j % 8 < 4) === !k }), { x: p.x, y: y0 + H * 0.09, z: p.z }, k ? 0xe2d4b8 : 0x7f1c22); }
      bag.finial(V3(p.x, y0 + H + 0.2, p.z), 1.05, F.ry); bag.snow(V3(p.x, y0 + 0.65, p.z), 1.5, 0.42);
      B.add(wood, turned([[0, 0.02], [0.012, 0.2], [0.03, 0.12], [0.05, 0.2], [0.2, 0.17], [0.47, 0.21], [0.53, 0.21], [0.8, 0.17], [0.95, 0.2], [0.97, 0.12], [0.988, 0.2], [1, 0.02]], W + 1.9, { cols: 12 }), F.m({ x: W / 2 + 0.95, y: 0.24, z: -0.02, rz: Math.PI / 2 }), 0x8f6c4e); B.add(wood, new THREE.CylinderGeometry(0.16, 0.16, 1.1, 10), F.m({ y: 0.24, z: -0.5, rx: Math.PI / 2 }), 0x80604a);
      for (const s of [1, -1]) { B.add(wood, tube([F.at(0, -2.4, -0.95), F.at(s * W * 0.17, -0.9, -0.85), F.at(s * W * 0.36, 0.12, -0.12)], 0.12, 6), null, 0x80604a); bag.rope([V3(p.x, y0 + H * 0.965, p.z), F.at(s * (W / 2 + 0.4), 0.45, 0)], 0.045); bag.tassel(F.at(s * (W / 2 + 0.62), 0, 0.02), 1.5); bag.lantern(F.at(s * (W / 2 + 0.78), -0.75, 0), 1.0); }
      bag.garland(sag(F.at(W / 2 + 0.3, 0.42, 0.28), F.at(-W / 2 - 0.3, 0.42, 0.28), 0.22, 8), { size: 0.7, per: 15 }); bag.bow(F.at(0, 0.3, 0.8), 1.6, F.ry);
    },
    // длинное полотно на башне: кованые кронштейны у стены
    tower(bag, slot, c, F) {
      const { B } = bag, W = c.z.W; B.add(wood, new THREE.CylinderGeometry(0.17, 0.17, W + 1.0, 10), F.m({ y: 0.22, rz: Math.PI / 2 }), 0x80604a);
      for (const s of [1, -1]) { B.add(gold, new THREE.SphereGeometry(0.27, 12, 9), F.m({ x: s * (W / 2 + 0.55), y: 0.22 }), 0xdcb468); B.add(paint, tube([F.at(s * W * 0.32, 1.1, -0.75), F.at(s * W * 0.32, 1.0, -0.3), F.at(s * W * 0.32, 0.35, 0)], 0.07, 5), null, 0x2a1c14); bag.tassel(F.at(s * (W / 2 + 0.35), -0.2, 0.08), 1.4); }
      bag.garland(sag(F.at(W / 2 + 0.3, 0.42, 0.25), F.at(-W / 2 - 0.3, 0.42, 0.25), 0.2, 8), { size: 0.66, per: 15 }); bag.bow(F.at(0, 0.3, 0.72), 1.5, F.ry);
    },
  };

  const skyY = (t) => -40 * (1 - smooth(9.9, 11.55, t)); // портрет всплывает из-за крыш, пока камера отходит от часов
  function buildSky(slot, i, ph) {
    const g = new THREE.Group(), c = makeCloth(slot, i, ph, 0), W = c.z.W, H = c.z.H, top = c.full / 2, bag = kitbag(), { B } = bag; g.position.copy(slot.pos); g.rotation.y = Math.atan2(slot.n.x, slot.n.z); c.mesh.position.y = top; g.add(c.mesh); g.userData.noSnow = true;
    const X = W / 2 + 3.3, R = 5.3, HB = 12.6, yM = top + 2.6, parts = [];
    B.add(wood, turned([[0, 0.02], [0.01, 0.26], [0.03, 0.15], [0.05, 0.24], [0.5, 0.28], [0.95, 0.24], [0.97, 0.15], [0.99, 0.26], [1, 0.02]], 2 * X + 2.4, { cols: 12 }), { x: X + 1.2, y: top + 0.3, rz: Math.PI / 2 }, 0x8f6c4e);
    const prof = new THREE.CatmullRomCurve3([[1.15, 0], [1.75, 0.8], [2.9, 2.6], [4.35, 5.0], [5.2, 7.2], [5.25, 9.0], [4.4, 11.0], [2.7, 12.25], [1.1, 12.58], [0.02, 12.6]].map(([r, y]) => V3(r, y, 0))), rows = Math.round(26 * D), gores = 16, per = low ? 4 : 5, cols = gores * per;
    [-1, 1].forEach((s, k) => {
      const pos = [], uv = [], idx = []; for (let a = 0; a <= rows; a++) { const p = prof.getPointAt(a / rows); for (let b = 0; b <= cols; b++) { const f = b / per, w = Math.abs(Math.sin(f * Math.PI)), th = b / cols * Math.PI * 2, r = p.x * (0.965 + 0.045 * w); pos.push(s * X + Math.sin(th) * r, yM + p.y, Math.cos(th) * r); uv.push(f, p.y / HB + k * 2); } }
      for (let a = 0; a < rows; a++) for (let b = 0; b < cols; b++) { const o = a * (cols + 1) + b, q = o + cols + 1; idx.push(o, o + 1, q, o + 1, q + 1, q); } const e = new THREE.BufferGeometry(); e.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); e.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); e.setIndex(idx); e.computeVertexNormals(); parts.push(e);
      // корзина, горелка, стропы
      const yb = yM - 5.2, x = s * X; const wk = (px, py, pz) => { const n = Math.floor(py * 7) + Math.floor((px + pz) * 5); return n % 2 ? 0x86643c : 0xb8905c; };
      B.add(wood, turned([[0, 0.86], [0.04, 0.98], [0.3, 1.1], [0.62, 1.16], [0.9, 1.2], [0.93, 1.32], [1, 1.32]], 1.7, { cols: 20 }), { x, y: yb, z: 0 }, wk); B.cyl(wood, 0.9, 0.9, 0.1, 20, { x, y: yb + 0.05 }, 0x4a2e1a); B.cyl(wood, 1.12, 1.12, 0.06, 18, { x, y: yb + 1.35 }, 0x2c1a0e); B.add(paint, new THREE.TorusGeometry(1.24, 0.14, 7, 26), { x, y: yb + 1.7, rx: Math.PI / 2 }, 0x7f1c22);
      B.add(gold, new THREE.TorusGeometry(1.15, 0.07, 6, 28), { x, y: yM, rx: Math.PI / 2 }, 0xdcb468); for (let j = 0; j < 8; j++) { const a = j / 8 * Math.PI * 2 + 0.2, c0 = Math.cos(a), s0 = Math.sin(a); bag.rope([V3(x + c0 * 1.2, yb + 1.7, s0 * 1.2), V3(x + c0 * 1.15, yM, s0 * 1.15)], 0.035, 0x8d6a3c); if (j % 2) { B.sphere(wood, 0.24, { x: x + c0 * 1.36, y: yb + 0.75, z: s0 * 1.36, sy: 1.3 }, 0xb59a6a, 9, 7); } }
      B.cyl(gold, 0.26, 0.34, 0.5, 12, { x, y: yb + 2.9 }, 0xb07a30); B.cone(bulbs, 0.3, 1.5, 10, { x, y: yb + 4.0 }, 0xffa040); B.cone(bulbs, 0.16, 0.9, 8, { x, y: yb + 3.7 }, 0xffe0a0); bag.bulb(V3(x, yb + 3.9, 0), 0.12, 0xffd080, 3.2);
      const gx = []; for (let j = 0; j <= 20; j++) { const a = j / 20 * Math.PI * 2; gx.push(V3(x + Math.cos(a) * 1.36, yb + 1.5 - 0.3 * Math.abs(Math.sin(a * 2.5)), Math.sin(a) * 1.36)); } bag.garland(gx, { size: 0.45, per: 8, bulbsEvery: 1.1, deco: false });
      bag.rope([V3(x, yM, 0.3), V3(s * (W / 2 + 0.2), top + 0.4, 0)], 0.06); bag.rope(sag(V3(x - s * 1.1, yb + 0.2, 0), V3(s * (W / 2 - 0.2), top - H + 0.2, 0.05), 0.5, 6), 0.05); bag.tassel(V3(s * (W / 2 + 0.6), top - 0.1, 0.1), 2.0); bag.lantern(V3(s * (X + 1.0), top + 0.15, 0), 1.5);
    });
    bag.garland(sag(V3(W / 2 + 0.4, top + 0.55, 0.35), V3(-W / 2 - 0.4, top + 0.55, 0.35), 0.5, 10), { size: 1.0, per: 12, bulbsEvery: 1.0 }); bag.bow(V3(0, top + 0.35, 1.1), 2.6, 0);
    const skirt = []; for (const s of [-1, 1]) skirt.push(sag(V3(s * W / 2, top - H * 0.02, 0.2), V3(s * W / 2, top - H, 0.2), 0, 6)); // лампочки по бокам полотна
    for (const l of skirt) for (let j = 0; j < 14; j++) bag.bulb(new THREE.CatmullRomCurve3(l).getPointAt(j / 13), 0.11, 0xffb45a, 0.8);
    const flame = { value: 1 }, env = kit.mat({ vertexColors: false, roughness: 0.62, snow: 0.35, grain: 0.06 }), b0 = env.onBeforeCompile;
    env.onBeforeCompile = (s, r) => {
      b0.call(env, s, r); s.uniforms.uFlm = flame; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG=uv;').replace('void main() {', '#ifndef USE_UV\n#endif\nvoid main() {');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec2 vG; uniform float uFlm;
        vec3 envelope(vec2 g, out float seam){ float k=step(1.5,g.y), h=g.y-k*2., f=fract(g.x), id=floor(g.x); vec3 A=mix(vec3(.27,.035,.045),vec3(.04,.12,.075),k), C=vec3(.80,.66,.44), G=vec3(.62,.36,.09);
          float fw=fwidth(g.x); vec3 c=mix(A,C,smoothstep(-fw,fw,abs(mod(g.x,2.)-1.)-.5)); // полосы по два клина
          float zig=abs(f-.5)*.10; float b1=smoothstep(.004,.0,abs(h-.43-zig)-.010), b2=smoothstep(.004,.0,abs(h-.67+zig)-.010); vec3 band=mix(A*.8,G,smoothstep(.02,.0,abs(length(vec2((f-.5)*1.5,(h-.55)*7.))-.30)-.07)); float in_=smoothstep(-.004,.004,h-.43-zig)*smoothstep(-.004,.004,.67-zig-h); c=mix(c,band,in_);
          vec2 q=vec2((f-.5)*1.5,(h-.55)*7.); float an=atan(q.y,q.x); float star=smoothstep(.03,.0,length(q)-.20*(.55+.45*abs(cos(an*4.)))); c=mix(c,C,star*in_); c=mix(c,G,max(b1,b2)); c=mix(c,G,smoothstep(.93,.95,h)); c=mix(c,A,smoothstep(.06,.045,h));
          seam=smoothstep(.0,.07,min(f,1.-f)); return c; }`)
        .replace('#include <color_fragment>', '#include <color_fragment>\nfloat eSeam; vec3 eCol=envelope(vG,eSeam); diffuseColor.rgb=eCol*mix(.7,1.,eSeam);')
        .replace('#include <opaque_fragment>', `{ float h=fract(vG.y*.5)*2.; float nv=max(dot(normal,normalize(vViewPosition)),0.); float heat=(.16+1.05*exp(-h*3.1)+.28*exp(-pow((h-.62)*3.2,2.)))*uFlm; // горелка светит сквозь шёлк
          outgoingLight+=pow(eCol,vec3(.92))*vec3(1.,.60,.27)*heat*(.30+.70*nv)*mix(.45,1.,eSeam)*1.25*(1.-kSnowAmt*.8); }\n#include <opaque_fragment>`);
    };
    env.customProgramCacheKey = () => 'photo-balloon'; const em = new THREE.Mesh(mergeGeometries(parts), env); g.add(em); bag.build(g); g.traverse((o) => { o.castShadow = false; });
    return { group: g, cloth: c, flame, view: { target: V3(), normal: V3(), H } };
  }

  // ---------- рамка на подоконнике: стоит на стопке книг, чтобы её не закрывали ветка и основание шара ----------
  const FRAME = { x: 204, z: -34, y: SILL_Y + 41, n: V3(-0.52, 0, 0.85).normalize() };
  const frameU = { uFk: { value: 1 }, uSph: { value: [[0, GLOBE.cy, 0, GLOBE.ro + 1], ...TANGERINES.slice(0, 2).map(([x, z, r]) => [x, SILL_Y + r * 0.92, z, r * 1.08])].map((a) => new THREE.Vector4(...a)) }, uCyl: { value: [[0, 0, BASE.rBottom + 0.6, -46], [0, 0, BASE.rTop + 9, -18], [0, 0, BASE.rTop + 1.6, -3.5], [CANDLE.x, CANDLE.z, CANDLE.r + 6, 46], [TWIG.x, TWIG.z - 4, 62, SILL_Y + 34]].map((a) => new THREE.Vector4(...a)) } };
  // Рамка стоит дальше шара и по-честному ушла бы в сильное размытие. «Диоптрия»: пишем глубину ближе к плоскости фокуса, лица остаются узнаваемыми.
  const DIOPTRE_V = 'uniform float uFk; varying vec2 vZW; varying vec3 vWp;', DIOPTRE_F = `uniform float uFk; uniform vec4 uSph[3], uCyl[5]; varying vec2 vZW; varying vec3 vWp;
    float dioptre(){ if(uFk>.999) return gl_FragCoord.z; vec3 rd=normalize(vWp-cameraPosition); // луч задевает шар, свечу, мандарин или ветку — честная глубина
      for(int i=0;i<3;i++){ vec3 q=cameraPosition-uSph[i].xyz; float b=dot(q,rd), c=dot(q,q)-uSph[i].w*uSph[i].w; if(b<0. && b*b>c) return gl_FragCoord.z; }
      for(int i=0;i<5;i++){ vec2 p=cameraPosition.xz-uCyl[i].xy; float a=dot(rd.xz,rd.xz), h=dot(p,rd.xz), k=h*h-a*(dot(p,p)-uCyl[i].z*uCyl[i].z); if(h<0. && k>0.){ k=sqrt(k); if(cameraPosition.y+rd.y*min((-h-k)/a,(-h+k)/a)<uCyl[i].w || cameraPosition.y+rd.y*(-h+k)/a<uCyl[i].w) return gl_FragCoord.z; } }
      return vZW.x/vZW.y*.5+.5; }`;
  const dioptreEnd = 'vWp=(modelMatrix*vec4(transformed,1.)).xyz; { vec4 z=projectionMatrix*vec4(mvPosition.xyz*uFk,1.); vZW=z.zw; }';
  function buildBooks(parent) { // три старые книги корешками к зрителю
    const B = new kit.Builder(), cover = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 }), foil = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.85 }), g = new THREE.Group(); let y = -41;
    for (const [w, d, h, c, ry, dx] of [[106, 74, 15, 0x5a2320, 0.05, 1], [98, 70, 12.5, 0x24402f, -0.07, -3], [102, 66, 13.5, 0x2a3350, 0.03, 2]]) {
      const M = (o) => new THREE.Matrix4().makeTranslation(dx, y + h / 2, -4).multiply(new THREE.Matrix4().makeRotationY(ry)).multiply(kit.tr(o)), z0 = d / 2;
      B.box(cover, w - 4, h - 3, d - 4, M({ z: -1 }), 0xd9c8a4); for (let i = 1; i < 6; i++) B.box(cover, w - 3.6, 0.25, d - 3.6, M({ y: -h / 2 + 1.5 + (h - 3) * i / 6, z: -1 }), 0xb59f78); for (const s of [-1, 1]) B.box(cover, w, 1.5, d, M({ y: s * (h / 2 - 0.75), z: -1 }), c);
const X = new THREE.Matrix4().makeBasis(V3(0, 0, 1), V3(1, 0, 0), V3(0, 1, 0)), spine = (r, len, x, mt, col) => B.add(mt, new THREE.CylinderGeometry(r, r, len, 20, 1, false, 0, Math.PI), M({ x, z: z0 - 3 }).multiply(X), col); // ось цилиндра вдоль книги, выпуклостью к зрителю
      spine(h / 2, w, 0, cover, c); for (const x of [-0.42, -0.36, -0.2, 0.2, 0.36, 0.42]) spine(h / 2 + 0.25, Math.abs(x) === 0.36 ? 1 : 2.2, x * w, foil, 0xc99a4a); spine(h / 2 + 0.2, w * 0.2, 0, foil, 0xb98a40);
      y += h;
    }
    B.build(g); g.rotation.x = 0.1; g.children.forEach((m) => { m.castShadow = m.receiveShadow = true; }); parent.add(g);
  }
  function buildFrame(slot, ph) {
    const g = new THREE.Group(); const fw = 8.2, mt = 4.2, crop = cropTo(ph.aspect, (slot.maxW - 2 * (fw + mt)) / (slot.maxH - 2 * (fw + mt))); let w = slot.maxW - 2 * (fw + mt), h = w / crop.a; const mh = slot.maxH - 2 * (fw + mt); if (h > mh) { h = mh; w = h * crop.a; }
    const ow = w + 2 * mt, oh = h + 2 * mt, B = new kit.Builder(), U = { ...shared, ...frameU };
    const std = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.08 }), gilt = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.8 });
    for (const [m, k] of [[std, 0.10], [gilt, 0.16]]) { m.onBeforeCompile = (s) => { Object.assign(s.uniforms, U, { uWarm: { value: k } }); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${DIOPTRE_V}`).replace('#include <project_vertex>', `#include <project_vertex>\n${dioptreEnd}`); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uWarm;\n${DIOPTRE_F}`).replace('#include <opaque_fragment>', `gl_FragDepth=dioptre(); { vec3 L=normalize((viewMatrix*vec4(-.75,.45,.5,0.)).xyz); outgoingLight+=diffuseColor.rgb*vec3(1.,.62,.32)*uWarm*(.25+1.6*max(dot(normal,L),0.)); }\n#include <opaque_fragment>`); }; m.customProgramCacheKey = () => 'photo-frame'; }
    // резной багет: профиль протянут по четырём сторонам с усом, по валику бежит виноградная волна
    const prof = [[0, 0, 0], [0, 2.2, 0], [0.8, 2.9, 0], [1.6, 2.4, 0], [2.0, 3.2, 1], [3.2, 4.6, 1], [4.6, 5.0, 1], [5.8, 4.4, 1], [6.4, 3.1, 0], [7.2, 3.4, 0], [8.2, 2.2, 0], [8.2, -1.6, 0]], S0 = Math.round(64 * D);
    const side = (len, rot, dist) => { const pos = [], idx = [], P = prof.length; for (let i = 0; i <= S0; i++) { const s = i / S0 * 2 - 1; for (let j = 0; j < P; j++) { const [o, z, cv] = prof[j], al = s * (len / 2 + o), wv = cv ? Math.sin(al * 0.62) * Math.cos((o - 4) * 0.9 + al * 0.31) * 0.95 + Math.sin(al * 1.24 + o) * 0.35 : 0; pos.push(al, dist + o, z + wv); } } for (let i = 0; i < S0; i++) for (let j = 0; j < P - 1; j++) { const a = i * P + j, b = a + P; idx.push(a, b, a + 1, a + 1, b, b + 1); } const e = new THREE.BufferGeometry(); e.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); e.setIndex(idx); e.computeVertexNormals(); return e.applyMatrix4(new THREE.Matrix4().makeRotationZ(rot)); };
    const cy = oh / 2 + fw, M = (o) => kit.tr({ ...o, y: (o.y || 0) + cy }), wd = 0x6a3c1e;
    for (const [l, r, d] of [[ow, 0, oh / 2], [ow, Math.PI, oh / 2], [oh, Math.PI / 2, ow / 2], [oh, -Math.PI / 2, ow / 2]]) { B.add(std, side(l, r, d), M({}), wd); }
    // золотая филёнка у паспарту и розетки на углах
    for (const s of [-1, 1]) { B.add(gilt, new THREE.CylinderGeometry(0.75, 0.75, ow + 0.6, 8), M({ y: s * (oh / 2 + 0.35), z: 2.4, rz: Math.PI / 2 }), 0xd9a441); B.add(gilt, new THREE.CylinderGeometry(0.75, 0.75, oh + 0.6, 8), M({ x: s * (ow / 2 + 0.35), z: 2.4 }), 0xd9a441);
      for (const q of [-1, 1]) { const x = s * (ow / 2 + 4.2), y = q * (oh / 2 + 4.2); B.add(std, new THREE.SphereGeometry(4.6, 18, 10), M({ x, y, z: 3, sz: 0.62 }), wd); for (let j = 0; j < 8; j++) { const a = j / 8 * Math.PI * 2; B.add(gilt, new THREE.SphereGeometry(1.25, 10, 7), M({ x: x + Math.cos(a) * 2.5, y: y + Math.sin(a) * 2.5, z: 5.3, sz: 0.6 }), 0xc98f3a); } B.add(gilt, new THREE.SphereGeometry(1.3, 12, 8), M({ x, y, z: 6 }), 0xe2b45a); } }
    B.box(std, ow + 6, oh + 6, 1.6, M({ z: -0.8 }), 0x3a2212); B.box(std, 13, cy * 1.32, 1.6, { y: cy * 0.62, z: -cy * 0.31 - 1, rx: 0.42 }, 0x4a2c16); // задник и подножка
    // еловая лапка с бантом на верхнем углу
    { const r = rng(9), c = V3(-ow / 2 - 3, oh / 2 + 3, 6.4); for (let b = 0; b < 5; b++) { const a = -0.35 + b * 0.42 + (b > 2 ? 0.9 : 0), len = 15 + 6 * r(), dir = V3(Math.cos(a), -Math.sin(a) * 0.9, 0.16 * r()); for (let j = 0; j < 40 * D; j++) { const t = 0.05 + 0.95 * j / (40 * D), p = c.clone().addScaledVector(dir, len * t), aa = j * 2.4, n = V3(-dir.y, dir.x, 0).multiplyScalar(Math.cos(aa)).add(V3(0, 0, Math.abs(Math.sin(aa)) * 0.9)).addScaledVector(dir, 0.75).normalize(), q = new THREE.Quaternion().setFromUnitVectors(UP, n), L = 4.4 * (1.1 - 0.5 * t); B.add(std, new THREE.ConeGeometry(0.2, L, 3), M({}).multiply(new THREE.Matrix4().compose(p.addScaledVector(n, L / 2), q, V3(1, 1, 1))), j % 3 ? 0x2c5a34 : 0x3f7444); } }
      for (const [x, y, s] of [[3, -1.5, 1.5], [6.2, 0.6, 1.3], [4.4, -4.6, 1.4]]) B.add(std, new THREE.SphereGeometry(s, 14, 10), M({ x: c.x + x, y: c.y + y, z: 9 }), 0xb3202a);
      for (const k of [-1, 1]) { B.add(std, new THREE.TorusGeometry(2.9, 1.15, 8, 18), M({ x: c.x - 0.5 + k * 3.2, y: c.y + 1.2, z: 9, rz: k * 0.5, sx: 1.35, sz: 1.5 }), 0x9a1a22); B.add(std, new THREE.BoxGeometry(2.4, 12, 0.5), M({ x: c.x - 0.5 + k * 2.6, y: c.y - 6.5, z: 8.4, rz: k * 0.3 }), 0x8a161e); } B.add(std, new THREE.SphereGeometry(1.8, 12, 9), M({ x: c.x - 0.5, y: c.y + 1, z: 10 }), 0xb02228); }
    B.build(g); g.children.forEach((m) => { m.castShadow = true; m.receiveShadow = true; });
    // паспарту + снимок + стекло с бликом
    const pic = new THREE.ShaderMaterial({ uniforms: { ...U, uPhoto: { value: ph.texture }, uCrop: { value: new THREE.Vector4(1 - crop.sx, 1 - crop.sy, 0, 0) }, uHalf: { value: new THREE.Vector4(ow / 2, oh / 2, w / 2, h / 2) }, uCandle: { value: FLAME }, uFl: { value: 1 } },
      vertexShader: `${DIOPTRE_V} varying vec2 vP; varying vec3 vN; void main(){ vP=position.xy; vN=normalize((modelMatrix*vec4(0.,0.,1.,0.)).xyz); vec3 transformed=position; vec4 mvPosition=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mvPosition; ${dioptreEnd} }`,
      fragmentShader: `${DIOPTRE_F} ${TONE} varying vec2 vP; varying vec3 vN; uniform sampler2D uPhoto; uniform vec4 uCrop,uHalf; uniform vec3 uCandle; uniform float uFl;
        void main(){ vec2 q=vP/uHalf.zw; vec2 e=(abs(q)-1.)*uHalf.zw; float o=max(e.x,e.y), fw=max(fwidth(vP.x),fwidth(vP.y)); vec3 L=uCandle-vWp; float warm=.80+.20*uFl*max(dot(normalize(L),vN),0.);
          vec2 t=q*.5+.5; vec2 uv=vec2(uCrop.x*.5+t.x*(1.-uCrop.x),1.-(uCrop.y*.25+(1.-t.y)*(1.-uCrop.y))); vec3 c=texture2D(uPhoto,uv).rgb*vec3(1.,.975,.93)*.62;
          vec3 mat=vec3(.60,.50,.37)*(.62+.25*smoothstep(-uHalf.x,uHalf.x,-vP.x)); float edge=min(uHalf.x-abs(vP.x),uHalf.y-abs(vP.y)); mat*=mix(.35,1.,smoothstep(0.,2.2,edge)); mat=mix(mat,vec3(.55,.33,.12),smoothstep(fw,0.,abs(o-.75)-.22)); // тень багета, золотая линейка, скос
          vec3 d=mix(c,mat*.8,smoothstep(-fw*.6,fw*.6,o)); d*=mix(.84,1.,smoothstep(1.7,.2,length(q))); vec3 h=unTone(d*warm);
          vec3 V=normalize(vWp-cameraPosition), R=reflect(V,vN); float F=.04+.5*pow(1.-max(dot(-V,vN),0.),5.); // стекло: мягкий отсвет свечи и окна
          float cd=max(dot(R,normalize(L)),0.); h+=F*uFl*vec3(1.,.55,.22)*(5.*pow(cd,220.)+.9*pow(cd,14.)); float st=vP.x*.8+vP.y*.55+R.x*30.; h+=vec3(1.,.72,.45)*.022*smoothstep(9.,0.,abs(st+16.)-5.)+vec3(1.,.72,.45)*.012*smoothstep(4.,0.,abs(st+31.)-1.5);
          gl_FragDepth=dioptre(); gl_FragColor=vec4(h,1.); }` });
    const pm = new THREE.Mesh(new THREE.PlaneGeometry(ow, oh), pic); pm.position.set(0, cy, 1.2); g.add(pm);
    buildBooks(g); g.position.set(FRAME.x, FRAME.y, FRAME.z); g.rotation.set(-0.1, Math.atan2(FRAME.n.x, FRAME.n.z), 0, 'YXZ'); g.updateMatrixWorld(true);
    return { group: g, pic, h: h + 2 * mt, center: pm.localToWorld(V3()) };
  }

  // ---------- сборка всего набора (и пересборка, когда выбрали новые фото) ----------
  let far = null, town = null, sky = null, frame = null, cloths = [], set = [], slotPhoto = [];
  const trash = (o) => { o.traverse((m) => { if (m.geometry && m.geometry !== sprig) m.geometry.dispose(); if (m.isInstancedMesh) m.dispose(); if (m.customDepthMaterial) m.customDepthMaterial.dispose(); if (m.material?.isShaderMaterial) m.material.dispose(); }); o.removeFromParent(); };
  function rebuild(list) {
    for (const o of [town, sky?.group, frame?.group]) if (o) trash(o);
    set = list; slotPhoto = assign(set); cloths = []; town = new THREE.Group(); const bag = kitbag();
    PHOTO_SLOTS.forEach((slot, i) => {
      const ph = set[slotPhoto[i]]; if (slot.kind === 'frame') { frame = buildFrame(slot, ph); roomScene.add(frame.group); return; } if (slot.kind === 'balloons') { sky = buildSky(slot, i, ph); townScene.add(sky.group); return; }
      const c = makeCloth(slot, i, ph, i % 2 ? 0 : 1), ry = Math.atan2(slot.n.x, slot.n.z), top = slot.pos.y + c.full / 2, m = kit.tr({ x: slot.pos.x, y: top, z: slot.pos.z, ry }); c.mesh.applyMatrix4(m); town.add(c.mesh); cloths.push({ ...c, slot });
      const F = { top, ry, at: (x, y, z) => V3(x, y, z).applyMatrix4(m), m: (o) => m.clone().multiply(kit.tr(o)) }; BUILD[slot.kind](bag, slot, c, F, i);
    });
    capTex.needsUpdate = true; bag.build(town); townScene.add(town); town.updateMatrixWorld(true); far = null;
  }
  function detail(on) { // снаружи шара город размером с ладонь: мелочь и тени полотен не нужны
    if (far === !on) return; far = !on; town.traverse((o) => { if (o.isInstancedMesh && o.material === fir) o.count = on ? o.instanceMatrix.count : Math.ceil(o.instanceMatrix.count / 4); else if (o.material === paint) o.visible = on; }); for (const c of cloths) c.mesh.castShadow = on && c.slot.kind !== 'tower';
  }
  rebuild(ctx.photos);
  // тёплые пятна под баннерами (карта света печётся один раз)
  for (const s of PHOTO_SLOTS) if (!['frame', 'balloons'].includes(s.kind)) kit.addLight(s.pos.x + s.n.x * 3, s.pos.z + s.n.z * 3, 0xffb060, s.kind === 'gate' ? 0.35 : 0.5, 7);

  // ---------- кадр ----------
  const v = V3(), camV = V3();
  function dioptreK(S) { // во сколько раз «приблизить» глубину рамки; когда её заслоняют другие предметы — честная глубина
    if (!(S.camDist > 78)) return 1; const d = camV.copy(S.cam.position).distanceTo(frame.center), f = Math.max(30, S.camDist - lerp(6, 40, smooth(150, 290, S.camDist))); /* как в main.js */ if (d <= f) return 1;
    const want = 1 / (1 / f - 0.22 * (1 / f - 1 / d)); return want / d;
  }
  let cur = null; const glowFw = () => { const f = cur?.fw?.sum; if (f) shared.uFw.value.setRGB(f.r * 0.03, f.g * 0.03, f.b * 0.03); }; // сумма залпов готова только к моменту отрисовки
  function update(S) {
    cur = S; shared.uExpo.value = lerp(1, 1.12, S.inside ?? 1); detail(S.camDist < 120);
    for (const c of cloths) c.update(S);
    const t = S.t; sky.group.visible = t > 9.95; if (sky.group.visible) {
      const p = PHOTO_SLOTS[6].pos, a = S.time; sky.group.position.set(p.x + 0.35 * Math.sin(a * 0.41) - 9 * (1 - smooth(10.2, 11.7, t)), p.y + skyY(t) + 0.45 * Math.sin(a * 0.63 + 1), p.z + 0.25 * Math.sin(a * 0.37 + 2)); sky.group.rotation.z = 0.012 * Math.sin(a * 0.52); sky.group.rotation.y = Math.atan2(PHOTO_SLOTS[6].n.x, PHOTO_SLOTS[6].n.z) + 0.02 * Math.sin(a * 0.33);
      sky.cloth.update(S); sky.flame.value = 1 + 0.08 * Math.sin(a * 7.3) * Math.sin(a * 3.1) + 0.05 * Math.sin(a * 17.1);
    }
    frameU.uFk.value = dioptreK(S); frame.pic.uniforms.uFl.value = S.flameI ?? 1;
  }

  // ---------- телефон: взгляд ведёт к баннерам ----------
  const track = phoneTrack(() => frame.center);
  function adjustCamera(t, cam, target) { return track(t, cam, target); }

  // ---------- экскурсия «Наши фото» ----------
  function views() { // каждый снимок один раз; подпись вышита на полотне, титром идёт только у рамки; tourUpdate сам отодвигает камеру на узком экране — учитываем это
    const asp = innerWidth / Math.max(1, innerHeight), narrow = Math.max(1, 1.25 / asp), th = Math.tan(24 * Math.PI / 180), tv = Math.max(th, Math.min(th * 16 / 9 * 0.58 / asp, 0.95)), seen = new Set(), out = [];
    const fit = (w, h) => Math.max(h / 0.7 / (2 * tv), w / 0.88 / (2 * tv * asp)) / narrow;
    for (const i of [6, 1, 2, 3, 4, 5, 0]) {
      const k = slotPhoto[i], s = PHOTO_SLOTS[i]; if (seen.has(k)) continue; seen.add(k); const ph = set[k], caption = ph.placeholder ? '' : ph.caption;
      if (i === 0) out.push({ i, target: frame.center.clone(), normal: V3(FRAME.n.x, 0.16, FRAME.n.z).normalize(), dist: fit(frame.h * 1.25, frame.h), caption });
      else { const c = i === 6 ? sky.cloth : cloths[i - 1], cy = c.full / 2 - c.z.b - c.z.h / 2; out.push({ i, target: V3(s.pos.x, s.pos.y + cy, s.pos.z), normal: s.n.clone(), dist: fit(c.z.W, c.z.h), caption: '' }); }
    }
    return out.sort((a, b) => a.i - b.i);
  }

  const api = { update, views, adjustCamera, setPhotos(list) { set.forEach((p) => p.texture.dispose()); ctx.photos = list; rebuild(list); }, get photos() { return set; } };
  if (!ctx.params.has('demo') && (ctx.photos.every((p) => p.placeholder) || ctx.params.has('edit'))) initPicker(ctx, { setPhotos: api.setPhotos, loadPhotos });
  return api;
}

// ---------- узкий экран ----------
// Свой маршрут взгляда: через ключевые направления (баннеры и опорные точки сюжета) идёт кубический сплайн C2,
// на краях он плавно вливается в штатную камеру. На широком экране не участвует.
function spline(ts, ys) {
  const n = ts.length, h = [], a = [0], m = Array(n).fill(0), u = [0]; for (let i = 0; i < n - 1; i++) h.push(ts[i + 1] - ts[i]);
  for (let i = 1; i < n - 1; i++) { const l = 2 * (ts[i + 1] - ts[i - 1]) - h[i - 1] * a[i - 1]; a[i] = h[i] / l; u[i] = (6 * ((ys[i + 1] - ys[i]) / h[i] - (ys[i] - ys[i - 1]) / h[i - 1]) - h[i - 1] * u[i - 1]) / l; }
  for (let i = n - 2; i > 0; i--) m[i] = u[i] - a[i] * m[i + 1];
  return (t) => { t = clamp(t, ts[0], ts[n - 1]); let i = 0; while (i < n - 2 && t > ts[i + 1]) i++; const A = (ts[i + 1] - t) / h[i], B = 1 - A; return A * ys[i] + B * ys[i + 1] + ((A * A * A - A) * m[i] + (B * B * B - B) * m[i + 1]) * h[i] * h[i] / 6; };
}
function phoneTrack(frame) { // frame() — где стоит рамка на подоконнике
  const P = V3(), T = V3(), D = V3(), ang = (v) => [Math.atan2(v.x, -v.z), Math.atan2(v.y, Math.hypot(v.x, v.z)), Math.log(v.length())];
  // t, слот (0 — штатный взгляд), поправка поворота в градусах, поправка по высоте в метрах, шаг вперёд в метрах, множитель угла зрения (его применяет ядро, если читает результат)
  const KEYS = [[4.3, 0, 0, 0, 0, 1], [4.75, 0, 0, 0, 0, 0.95], [5.15, 1, 1, -4, 2.5, 0.8], [5.6, 1, 2, -4, 6, 0.66], [6.2, 2, -1, -1, 6.5, 0.64], [6.55, 2, 9, -0.5, 5, 0.68], [7.2, 0, -3, 0, 0, 0.8], [7.8, 3, -8, -0.5, 0, 0.78], [8.35, 4, -1, -0.5, 0, 0.7], [8.9, 5, 0, 3, 0, 0.78], [9.5, 0, 0, 0, 0, 0.95], [10, 0, 0, 0, 0, 1], [10.45, 0, 0, 0, 0, 1], [11.35, 6, 5, 0, 0, 0.95], [11.9, 6, 3, -1, 0, 0.84], [12.6, 6, 4, -4, 0, 0.9], [13.3, 0, 0, 0, 0, 1]];
  const ts = KEYS.map((k) => k[0]), val = KEYS.map(([t, s, dy, dh]) => { cameraAt(t, P, T); D.copy(s ? PHOTO_SLOTS[s].pos : T).sub(P); D.y += dh; const v = ang(D); v[0] += dy * Math.PI / 180; return v; });
  const sp = [0, 1, 2].map((i) => spline(ts, val.map((o) => o[i]))), push = spline(ts, KEYS.map((k) => k[4])), zoom = spline(ts, KEYS.map((k) => k[5]));
  return (t, cam, target) => {
    const k = smooth(1.02, 0.8, cam.aspect); if (k <= 0 || t >= 13.3) return 1;
    const b = ang(D.subVectors(target, cam.position)), w = k * smooth(4.3, 4.9, t) * (1 - smooth(12.5, 13.3, t)), v = b.map((x, i) => lerp(x, sp[i](t), w));
    if (t < 2.9) { // подоконник: в кадр попадают и шар, и рамка с фото
      const F = frame(), g = ang(D.set(-cam.position.x, 0, -cam.position.z)), r = Math.asin(Math.min(0.9, GLOBE.ro / Math.exp(g[2]))), f = ang(D.set(F.x - cam.position.x, 0, F.z - cam.position.z)); v[0] = lerp(v[0], (g[0] - r + f[0] + 50 / Math.exp(f[2])) / 2, k * (1 - smooth(0.9, 2.9, t)));
    }
    const c = Math.cos(v[1]), go = push(t) * w; D.set(Math.sin(v[0]) * c, Math.sin(v[1]), -Math.cos(v[0]) * c); cam.position.addScaledVector(D, go); target.copy(cam.position).addScaledVector(D, Math.max(8, Math.exp(v[2]) - go)); return lerp(1, zoom(t), w);
  };
}
