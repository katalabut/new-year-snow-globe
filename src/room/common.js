// Комната: общий инструментарий — шумы GLSL, запекание текстур на GPU, патч стандартных материалов, лепка геометрии, цвета света.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FLAME, SILL_Y } from '../layout.js';

export const f = (x, n = 3) => (x < 0 ? `(${Number(x).toFixed(n)})` : Number(x).toFixed(n)); // число -> литерал GLSL
// свет свечи: E = I·мерцание / d^p; свет окна — рассеянный холодный
export const LIGHT = { candleI: 6200, candleP: 1.5, candleC: [1.0, 0.56, 0.23], winC: [0.14, 0.33, 0.72] };
export const v3 = (a) => `vec3(${a.map((x) => f(x)).join(',')})`;

export const GN = `
float sq(float x){ return x*x; }
float h11(float n){ return fract(sin(n*127.1+31.7)*43758.5453); }
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 h22(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fb(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*vn(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.3; a*=.5; } return s; }
float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float vn3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fb3(vec3 p){ return vn3(p)*.55+vn3(p*2.03+5.1)*.29+vn3(p*4.1+9.7)*.16; }
vec2 wo(vec2 p){ vec2 i=floor(p),f=fract(p); float a=9.,b=9.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y); vec2 r=g+h22(i+g)-f; float d=dot(r,r); if(d<a){ b=a; a=d; } else if(d<b) b=d; } return sqrt(vec2(a,b)); }
`;

// один проход во внеэкранную текстуру (выполняется при создании сцены)
export function bake(renderer, w, h, frag, uniforms = {}, { type = THREE.UnsignedByteType, mip = true, wrapS = THREE.ClampToEdgeWrapping, wrapT = THREE.ClampToEdgeWrapping, aniso = 8 } = {}) {
  const rt = new THREE.WebGLRenderTarget(w, h, { type, depthBuffer: false, generateMipmaps: mip, minFilter: mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS, wrapT, anisotropy: aniso });
  const m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms, vertexShader: 'in vec3 position; out vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: `precision highp float; precision highp int; in vec2 vUv; out vec4 o; ${GN}\n${frag}` });
  const g = new THREE.PlaneGeometry(2, 2), q = new THREE.Mesh(g, m), s = new THREE.Scene(); q.frustumCulled = false; s.add(q);
  const old = renderer.getRenderTarget(); renderer.setRenderTarget(rt); renderer.render(s, new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)); renderer.setRenderTarget(old); m.dispose(); g.dispose(); return rt.texture;
}

// вставки в MeshStandardMaterial; доступны vO (точка в системе объекта), vNO (нормаль объекта), vW (мир)
export function patch(mat, { pars = '', color = '', rough = '', normal = '', emissive = '', post = '', key = '' }, uniforms = {}) {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO,vNO,vW; varying vec2 vU;').replace('#include <project_vertex>', '#include <project_vertex>\nvO=position; vNO=normal; vU=uv; vW=(modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vO,vNO,vW; varying vec2 vU; uniform mat3 normalMatrix; ${GN}
      vec3 bumpN(vec3 N, float h){ vec3 P=-vViewPosition, dx=dFdx(P), dy=dFdy(P); vec3 R1=cross(dy,N), R2=cross(N,dx); float det=dot(dx,R1); vec3 g=sign(det)*(dFdx(h)*R1+dFdy(h)*R2); return normalize(abs(det)*N-g); }
      ${pars}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${color}`).replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${rough}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${normal}`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${emissive}`).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${post}`);
  };
  mat.customProgramCacheKey = () => 'room:' + key; return mat;
}

// ---------- геометрия ----------
export const V = (x, y, z) => new THREE.Vector3(x, y, z);
// профиль токарной детали: список точек [r,y]; скругления задаём дугами
export class Profile {
  constructor() { this.p = []; }
  to(r, y) { this.p.push([r, y]); return this; }
  arc(cr, cy, rr, a0, a1, n = 6, ry = rr) { for (let i = 0; i <= n; i++) { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; this.p.push([cr + Math.cos(a) * rr, cy + Math.sin(a) * ry]); } return this; }
}
// тело вращения с гладкими нормалями; на острых рёбрах (>35°) нормаль рвётся; u — доля оборота (0 спереди, +Z), v — y
export function lathe(pts, seg, disp = null) {
  const pos = [], uv = [], idx = [], nor = []; const n = pts.length, rows = [];
  for (let i = 0; i < n - 1; i++) { rows.push([pts[i], i, i + 1]); rows.push([pts[i + 1], i, i + 1]); }
  const sn = (i) => { const [r0, y0] = pts[i], [r1, y1] = pts[i + 1], dx = r1 - r0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1; return [dy / l, -dx / l]; };
  for (let k = 0; k < rows.length; k++) {
    const [[r, y], i] = rows[k]; let nn = sn(i); const j = k % 2 ? i + 1 : i - 1; if (j >= 0 && j < n - 1) { const m = sn(j); if (m[0] * nn[0] + m[1] * nn[1] > 0.82) { const a = nn[0] + m[0], b = nn[1] + m[1], l = Math.hypot(a, b); nn = [a / l, b / l]; } }
    for (let s = 0; s <= seg; s++) { const a = s / seg * Math.PI * 2, sa = Math.sin(a), ca = Math.cos(a), rr = disp ? disp(a, r, y) : [r, y]; pos.push(sa * rr[0], rr[1], ca * rr[0]); uv.push(rr[2] ?? s / seg, y); nor.push(sa * nn[0], nn[1], ca * nn[0]); }
  }
  const w = seg + 1; for (let i = 0; i < n - 1; i++) for (let s = 0; s < seg; s++) { const a = i * 2 * w + s, b = a + 1, c = a + w, d = c + 1; idx.push(a, b, d, a, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  if (disp) smoothNormals(g); return g;
}
// усреднение нормалей по совпадающим вершинам (закрывает шов)
export function smoothNormals(g) {
  const p = g.attributes.position, ix = g.index?.array, m = new Map(), key = (i) => `${Math.round(p.getX(i) * 200)},${Math.round(p.getY(i) * 200)},${Math.round(p.getZ(i) * 200)}`, ks = Array.from({ length: p.count }, (_, i) => key(i));
  const a = V(), b = V(), c = V(), cnt = ix ? ix.length : p.count;
  for (let i = 0; i < cnt; i += 3) { const t = [0, 1, 2].map((k) => ix ? ix[i + k] : i + k); a.fromBufferAttribute(p, t[0]); b.fromBufferAttribute(p, t[1]).sub(a); c.fromBufferAttribute(p, t[2]).sub(a); b.cross(c); for (const k of t) { const q = m.get(ks[k]); if (q) q.add(b); else m.set(ks[k], b.clone()); } }
  const n = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const q = a.copy(m.get(ks[i]) || a.set(0, 1, 0)).normalize(); n[i * 3] = q.x; n[i * 3 + 1] = q.y; n[i * 3 + 2] = q.z; } g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); return g;
}
// брус с фасками между точками a и b: w — ширина в плоскости окна, d — глубина, c — фаска
export function bar(x0, y0, x1, y1, z, w, d, c) {
  const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy), h = w / 2, e = d / 2; const pr = [[-h, -e], [h, -e], [h, e - c], [h - c * 0.35, e - c * 0.3], [h - c, e], [-h + c, e], [-h + c * 0.35, e - c * 0.3], [-h, e - c]];
  const sh = new THREE.Shape(pr.map(([a, b]) => new THREE.Vector2(a, b))); const g = new THREE.ExtrudeGeometry(sh, { depth: l, bevelEnabled: false }); // ось — z; X — ширина, Y — к зрителю
  const m = new THREE.Matrix4().makeBasis(V(dy / l, -dx / l, 0).negate(), V(0, 0, 1), V(dx / l, dy / l, 0)); if (m.determinant() < 0) m.makeBasis(V(dy / l, -dx / l, 0), V(0, 0, 1), V(dx / l, dy / l, 0)); m.setPosition(x0, y0, z); g.applyMatrix4(m); return g;
}
export const tube = (pts, r, seg, rad = 6, closed = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed, 'centripetal'), seg, r, rad, closed);
export { mergeGeometries, FLAME, SILL_Y, THREE };
