// Риг: каждая фигурка — строка текстуры (15 костей по 3 текселя + палитра). Геометрия архетипа рисуется одним вызовом на всех.
import * as THREE from 'three';

export const TW = 64, NB = 15, PAL = 48, INFO = 45; // INFO: точка опоры (x,y,z, радиус пятна тени)
export const B = { pelvis: 0, chest: 1, head: 2, armL: 3, foreL: 4, armR: 5, foreR: 6, thighL: 7, shinL: 8, footL: 9, thighR: 10, shinR: 11, footR: 12, tail1: 13, tail2: 14 };
// цветовые гнёзда палитры
export const SLOT = { coat: 0, pants: 1, skin: 2, hat: 3, scarf: 4, boots: 5, hair: 6, trim: 7, accent: 8, metal: 9, plain: 10, glow: 11, mitt: 12, sleeve: 13 };

// ---------- матрицы 3x4 (построчно, 12 чисел) ----------
export const M34 = () => new Float64Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]);
export function mul(o, a, b) {
  for (let r = 0; r < 12; r += 4) {
    const x = a[r], y = a[r + 1], z = a[r + 2], w = a[r + 3];
    const q0 = x * b[0] + y * b[4] + z * b[8], q1 = x * b[1] + y * b[5] + z * b[9], q2 = x * b[2] + y * b[6] + z * b[10], q3 = x * b[3] + y * b[7] + z * b[11] + w;
    o[r] = q0; o[r + 1] = q1; o[r + 2] = q2; o[r + 3] = q3;
  }
  return o;
}
// перенос + поворот Y*X*Z + масштаб
export function trs(o, x, y, z, rx, ry, rz, s = 1) {
  const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
  o[0] = (cy * cz + sy * sx * sz) * s; o[1] = (sy * sx * cz - cy * sz) * s; o[2] = sy * cx * s; o[3] = x;
  o[4] = cx * sz * s; o[5] = cx * cz * s; o[6] = -sx * s; o[7] = y;
  o[8] = (cy * sx * sz - sy * cz) * s; o[9] = (sy * sz + cy * sx * cz) * s; o[10] = cy * cx * s; o[11] = z;
  return o;
}
export const apply = (o, m, x, y, z) => { const a = m[0] * x + m[1] * y + m[2] * z + m[3], b = m[4] * x + m[5] * y + m[6] * z + m[7], c = m[8] * x + m[9] * y + m[10] * z + m[11]; o[0] = a; o[1] = b; o[2] = c; return o; };

// матрица отрезка: начало p, ось -Y вдоль d (единичный), ось X = n
function segment(o, p, d, n, s) {
  const yx = -d[0], yy = -d[1], yz = -d[2]; let zx = n[1] * yz - n[2] * yy, zy = n[2] * yx - n[0] * yz, zz = n[0] * yy - n[1] * yx;
  o[0] = n[0] * s; o[1] = yx * s; o[2] = zx * s; o[3] = p[0]; o[4] = n[1] * s; o[5] = yy * s; o[6] = zy * s; o[7] = p[1]; o[8] = n[2] * s; o[9] = yz * s; o[10] = zz * s; o[11] = p[2];
  return o;
}
const _d = [0, 0, 0], _q = [0, 0, 0], _u = [0, 0, 0], _f = [0, 0, 0], _n = [0, 0, 0];
// двухзвенная ИК: корень a, цель c, длины l1/l2, pole — куда смотрит колено/локоть; sg=+1 нога, -1 рука. Пишет матрицы и возвращает достигнутую точку
export function limb(m1, m2, end, a, c, l1, l2, pole, sg, s = 1) {
  _d[0] = c[0] - a[0]; _d[1] = c[1] - a[1]; _d[2] = c[2] - a[2]; let L = Math.hypot(_d[0], _d[1], _d[2]) || 1e-6; const mx = (l1 + l2) * 0.992, mn = Math.abs(l1 - l2) + 0.03;
  for (let i = 0; i < 3; i++) _d[i] /= L; L = Math.min(mx, Math.max(mn, L));
  const h1 = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(1e-7, l1 * l1 - h1 * h1)); const k = pole[0] * _d[0] + pole[1] * _d[1] + pole[2] * _d[2];
  for (let i = 0; i < 3; i++) _q[i] = pole[i] - _d[i] * k; const ql = Math.hypot(_q[0], _q[1], _q[2]) || 1e-6;
  for (let i = 0; i < 3; i++) { _u[i] = (_d[i] * h1 + _q[i] / ql * h) / l1; end[i] = a[i] + _d[i] * L; _f[i] = (_d[i] * L - _u[i] * l1) / l2; }
  _n[0] = (_u[1] * _f[2] - _u[2] * _f[1]) * sg; _n[1] = (_u[2] * _f[0] - _u[0] * _f[2]) * sg; _n[2] = (_u[0] * _f[1] - _u[1] * _f[0]) * sg; const nl = Math.hypot(_n[0], _n[1], _n[2]) || 1e-6; for (let i = 0; i < 3; i++) _n[i] /= nl;
  segment(m1, a, _u, _n, s); _q[0] = a[0] + _u[0] * l1; _q[1] = a[1] + _u[1] * l1; _q[2] = a[2] + _u[2] * l1; segment(m2, _q, _f, _n, s); return end;
}
// звено «ткани»: начало p, направление d (не единичное)
export function strand(o, p, d) { const l = Math.hypot(d[0], d[1], d[2]) || 1; _u[0] = d[0] / l; _u[1] = d[1] / l; _u[2] = d[2] / l; let nx = -_u[1], ny = _u[0], nl = Math.hypot(nx, ny); if (nl < 0.05) { nx = 1; ny = 0; nl = 1; } _n[0] = nx / nl; _n[1] = ny / nl; _n[2] = 0; return segment(o, p, _u, _n, 1); }

// ---------- текстура рига ----------
export function createRig(rows) {
  const data = new Float32Array(TW * rows * 4), tex = new THREE.DataTexture(data, TW, rows, THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true;
  const c = new THREE.Color();
  return {
    data, tex, rows,
    // кость b строки r = root * m * T(-pivot)
    put(r, b, root, m, px, py, pz) {
      const o = (r * TW + b * 3) * 4;
      for (let i = 0; i < 12; i += 4) {
        const x = root[i], y = root[i + 1], z = root[i + 2]; const a = x * m[0] + y * m[4] + z * m[8], e = x * m[1] + y * m[5] + z * m[9], f = x * m[2] + y * m[6] + z * m[10], w = x * m[3] + y * m[7] + z * m[11] + root[i + 3];
        data[o + i] = a; data[o + i + 1] = e; data[o + i + 2] = f; data[o + i + 3] = w - a * px - e * py - f * pz;
      }
    },
    info(r, x, y, z, rad) { const o = (r * TW + INFO) * 4; data[o] = x; data[o + 1] = y; data[o + 2] = z; data[o + 3] = rad; },
    // палитра: {гнездо: hex | [hex, узор]}
    palette(r, p) { if (p.coat && !p.sleeve) p = { ...p, sleeve: p.coat }; for (let i = 0; i < 16; i++) { const o = (r * TW + PAL + i) * 4; data[o] = data[o + 1] = data[o + 2] = 1; data[o + 3] = 0; } for (const [k, v] of Object.entries(p)) { const o = (r * TW + PAL + SLOT[k]) * 4, [hex, pat] = Array.isArray(v) ? v : [v, 0]; c.set(hex); data[o] = c.r; data[o + 1] = c.g; data[o + 2] = c.b; data[o + 3] = pat; } },
  };
}

// ---------- шейдер ----------
export const RIG_PARS = `
  uniform highp sampler2D uRig; attribute float aRow; attribute vec4 aSk;
  mat4 rigBone(float b){ int x=int(b+.5)*3, y=int(aRow+.5); return transpose(mat4(texelFetch(uRig,ivec2(x,y),0),texelFetch(uRig,ivec2(x+1,y),0),texelFetch(uRig,ivec2(x+2,y),0),vec4(0.,0.,0.,1.))); }
  mat4 rigMat(){ mat4 m=rigBone(aSk.x); if(aSk.z>.001) m=m*(1.-aSk.z)+rigBone(aSk.y)*aSk.z; return m; }
  vec4 rigPal(float s){ return texelFetch(uRig,ivec2(${PAL}+int(s+.5),int(aRow+.5)),0); }`;

// основной материал фигур: ткань/мех/кожа по гнезду палитры, узоры — по координатам позы покоя
export function figureMaterial(kit, rig) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, vertexColors: true });
  m.onBeforeCompile = (s) => {
    s.uniforms.uRig = { value: rig.tex };
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>${RIG_PARS}
        flat varying vec4 vPal; flat varying vec3 vAcc; flat varying float vSl; varying vec3 vRest;`)
      .replace('#include <color_vertex>', `#include <color_vertex>
        mat4 rM=rigMat(); vPal=rigPal(aSk.w); vAcc=rigPal(${SLOT.accent}.).rgb; vSl=aSk.w; vRest=position; vColor.rgb*=vPal.rgb;`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal=normalize(mat3(rM)*normal);')
      .replace('#include <begin_vertex>', 'vec3 transformed=(rM*vec4(position,1.)).xyz; if(vPal.a>.5&&int(aSk.w+.5)==9) transformed=vec3(0.,-60.,0.);'); // лезвия у пешеходов схлопнуты
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        flat varying vec4 vPal; flat varying vec3 vAcc; flat varying float vSl; varying vec3 vRest;
        float pst(float x,float w){ float f=fwidth(x)+.02; float a=abs(fract(x)-.5)*2.; return smoothstep(1.-w-f,1.-w+f,a)*(1.-smoothstep(.45,1.1,f))+w*smoothstep(.45,1.1,f); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        int sl=int(vSl+.5); float kF=1.; { vec3 c=diffuseColor.rgb, R=vRest; float an=atan(R.x,R.z);
          if(sl==0||sl==13){ float p=vPal.a;
            if(p>2.5){ // норвежский узор на груди
              float y=(R.y-1.06)*9.; float band=step(0.,y)*step(y,1.6); float z=pst(an*3.2+(y*1.25),.5)*pst(an*3.2-(y*1.25)+.5,.5); c=mix(c,vAcc,band*z*.85); float ln=smoothstep(.10,.05,abs(y+.22))+smoothstep(.10,.05,abs(y-1.8)); c=mix(c,vAcc,clamp(ln,0.,1.)*.8);
            } else if(p>1.5){ // клетка
              float g=pst(R.x*7.+.25,.32)*.5+pst(R.y*7.,.32)*.5; c=mix(c,c*.42,g*.75); c=mix(c,vAcc,(pst(R.x*7.+.5,.07)+pst(R.y*7.+.25,.07))*.35);
            } else if(p>.5){ // твид
              c*=.86+.28*pst((R.x+R.y)*26.,.5)*pst((R.x-R.y)*26.,.5)+.10*pst(R.y*13.,.5); }
            if(sl==0){ float bl=smoothstep(.024,.018,abs(R.y-.985)); float bk=step(abs(R.x),.032)*step(0.,R.z); c=mix(c,mix(vec3(.045,.028,.020),vec3(.60,.40,.15),bk),bl*step(.02,vPal.a+.02)); kF=mix(kF,.5,bl*bk); }
            if(sl==0 && R.z>.04 && R.y<1.33 && abs(R.y-.985)>.03){ // планка и пуговицы
              float pl=smoothstep(.006,.0,abs(R.x-.035)); c*=1.-.45*pl; vec2 b=vec2(R.x+.012,(fract(R.y*7.4)-.5)/7.4); float d=length(b); float bt=smoothstep(.019,.013,d); c=mix(c,vec3(.55,.36,.14),bt); kF=mix(kF,.35,bt); }
          } else if(sl==3){ float rb=pst(an*7.6,.45); c*=.80+.30*rb; float y=(R.y-1.66)*22.; c=mix(c,vAcc,step(.5,vPal.a)*smoothstep(.0,.25,y)*smoothstep(1.6,1.35,y)*pst(an*3.18+floor(y*2.)*.5,.5)*.9); }
          else if(sl==4){ float q=abs(R.x)<.16&&R.y>1.30?an*2.4:R.y*9.; c=mix(c,vAcc,pst(q,.42)*.85*step(.5,vPal.a)); c*=.86+.22*pst((R.y*1.+R.x)*34.,.5); }
          else if(sl==7||sl==12){ c*=.88+.24*kh13(floor(R*70.)); }
          else if(sl==6){ c*=.80+.35*pst(R.x*42.+R.z*9.,.5); }
          diffuseColor.rgb=c; }`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=(sl==2?.52:sl==5?.42:sl==6?.55:sl==9?.42:sl==10?roughness*.8:.88)*kF;`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor=sl==9?.85:0.;`)
      .replace('#include <emissivemap_fragment>', `if(sl==11) totalEmissiveRadiance+=vColor.rgb*2.6;`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        { // ворс ткани и меха: мягкий контровой свет неба, чуть подсвеченная кожа
          float fz=pow(1.-saturate(dot(normal,geometryViewDir)),2.2); float cl=(sl==2||sl==9||sl==5)?.35:1.; vec3 nW=inverseTransformDirection(normal,viewMatrix);
          reflectedLight.indirectDiffuse+=(diffuseColor.rgb*.8+.05)*fz*cl*vec3(.20,.29,.52)*(.55+.45*nW.y); if(sl==2) reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(.11,.062,.04); }`);
  };
  kit.patch(m, { snow: 0, isSnow: false, lamp: 1.15, grain: 0 }); m.customProgramCacheKey = () => 'people:figure'; return m;
}
// материал карты теней с тем же скелетом
export function figureDepth(rig) {
  const m = new THREE.MeshDepthMaterial(); m.onBeforeCompile = (s) => { s.uniforms.uRig = { value: rig.tex }; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>${RIG_PARS}`).replace('#include <begin_vertex>', 'vec3 transformed=(rigMat()*vec4(position,1.)).xyz;'); };
  m.customProgramCacheKey = () => 'people:depth'; return m;
}

// отражение фигур во льду: зеркальная копия, видна только сквозь зеркало пруда; рисуется сразу после льда, до остального города
export function reflectionMaterial(kit, rig, iceY, rink) {
  return new THREE.ShaderMaterial({
    uniforms: { uRig: { value: rig.tex }, uIce: { value: rink.tex }, uLampMap: kit.U.uLampMap, uCamW: kit.U.uCamW }, depthTest: false, depthWrite: false, side: THREE.BackSide,
    blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: `${RIG_PARS} attribute vec3 color; varying vec3 vC,vP; varying float vH; uniform sampler2D uLampMap;
      void main(){ mat4 m=rigMat(); vec3 p=(m*vec4(position,1.)).xyz, n=normalize(mat3(m)*normal); vH=p.y-(${iceY.toFixed(3)}); vec3 L=textureLod(uLampMap,p.xz/144.+.5,0.).rgb;
        vC=rigPal(aSk.w).rgb*color*(vec3(.10,.15,.28)*(.6+.4*n.y)+vec3(.30,.40,.62)*max(dot(n,normalize(vec3(-46.,88.,-40.))),0.)+L*.55); p.y=2.*(${iceY.toFixed(3)})-p.y; vP=p; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
    fragmentShader: `uniform sampler2D uIce; uniform vec3 uCamW; varying vec3 vC,vP; varying float vH;
      void main(){ if(vH<0.||uCamW.y<${iceY.toFixed(3)}) discard; float k=(uCamW.y-(${iceY.toFixed(3)}))/(uCamW.y-vP.y); vec2 q=uCamW.xz+(vP.xz-uCamW.xz)*k-vec2(${rink.center.map((x) => x.toFixed(2)).join(',')}); float pd=length(q/vec2(${rink.radii.map((x) => x.toFixed(2)).join(',')})); if(pd>1.) discard;
        vec3 t=texture2D(uIce,q/vec2(${rink.ext.map((x) => x.toFixed(2)).join(',')})+.5).rgb; vec3 V=normalize(uCamW-vP); float nv=abs(V.y); float a=(.20+.62*pow(1.-nv,2.2))*(1.-smoothstep(.0,2.3,vH)*.72)*(1.-min(1.,t.r*.7+t.g*1.1))*smoothstep(1.,.86,pd); gl_FragColor=vec4(vC,a); }`,
  });
}
// мягкое пятно под ногами: тени от фонарей в сцене нет, оно «ставит» фигуру на снег
export function blobMaterial(rig) {
  return new THREE.ShaderMaterial({ uniforms: { uRig: { value: rig.tex } }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    vertexShader: `uniform highp sampler2D uRig; attribute float aRow; varying vec2 q; void main(){ q=position.xy; vec4 i=texelFetch(uRig,ivec2(${INFO},int(aRow+.5)),0); gl_Position=projectionMatrix*modelViewMatrix*vec4(i.x+q.x*i.w*1.35,i.y+.035,i.z-q.y*i.w*1.35,1.); }`,
    fragmentShader: `varying vec2 q; void main(){ float r=dot(q,q); if(r>1.) discard; gl_FragColor=vec4(.012,.020,.052,.50*pow(1.-r,1.7)); }` });
}
// облачка дыхания у лица
export function breathMaterial(kit, rig) {
  return new THREE.ShaderMaterial({ uniforms: { uRig: { value: rig.tex }, uTime: kit.U.uTime, uLampMap: kit.U.uLampMap }, transparent: true, depthWrite: false,
    vertexShader: `uniform highp sampler2D uRig; uniform sampler2D uLampMap; uniform float uTime; attribute float aRow; varying vec2 q; varying vec4 vC;
      void main(){ q=position.xy; int y=int(aRow+.5); mat4 m=transpose(mat4(texelFetch(uRig,ivec2(6,y),0),texelFetch(uRig,ivec2(7,y),0),texelFetch(uRig,ivec2(8,y),0),vec4(0.,0.,0.,1.))); float a=fract(uTime/(2.7+.5*sin(aRow*3.7))+aRow*.618)*2.6; vec3 p=(m*vec4(0.,1.50+a*.10,.20+.26*(1.-exp(-a*2.2)),1.)).xyz; vec3 L=textureLod(uLampMap,p.xz/144.+.5,0.).rgb; vC=vec4(vec3(.20,.27,.42)+L*.32,.30*smoothstep(0.,.12,a)*pow(max(0.,1.-a),1.6)); vec4 v=modelViewMatrix*vec4(p,1.); v.xy+=q*(.05+.20*a); gl_Position=a<1.?projectionMatrix*v:vec4(2.,2.,2.,1.); }`,
    fragmentShader: `varying vec2 q; varying vec4 vC; void main(){ float r=dot(q,q); if(r>1.) discard; gl_FragColor=vec4(vC.rgb,vC.a*pow(1.-r,1.5)); }` });
}

// ---------- сборщик кожи ----------
const V = THREE.Vector3;
export class Skin {
  constructor(q = 1) { this.q = q; this.pos = []; this.nrm = []; this.col = []; this.sk = []; this.row = []; this.idx = []; this.r = 0; }
  seg(n) { return Math.max(4, Math.round(n * this.q)); }
  // общий приём готовой сетки; bone: число | (x,y,z)->[b0,b1,w]; tint: число | (x,y,z)->серый или [r,g,b]
  push(P, N, I, { slot = 10, bone = 0, tint = 1 }) {
    const o = this.pos.length / 3; let c = new THREE.Color();
    for (let i = 0; i < P.length; i += 3) {
      const x = P[i], y = P[i + 1], z = P[i + 2]; this.pos.push(x, y, z); this.nrm.push(N[i], N[i + 1], N[i + 2]);
      let t = typeof tint === 'function' ? tint(x, y, z) : tint; if (t && t.isColor) this.col.push(t.r, t.g, t.b); else if (Array.isArray(t)) this.col.push(t[0], t[1], t[2]); else if (typeof t === 'string') { c.set(t); this.col.push(c.r, c.g, c.b); } else this.col.push(t, t, t);
      const b = typeof bone === 'function' ? bone(x, y, z) : bone; if (typeof b === 'number') this.sk.push(b, 0, 0, slot); else this.sk.push(b[0], b[1], b[2], slot); this.row.push(this.r);
    }
    for (const i of I) this.idx.push(o + i); return this;
  }
  // протяжка по сечениям: rings [{c:[x,y,z], r:[a,b]}]; a — вдоль ref, b — поперёк
  loft(rings, { seg = 10, ref = [1, 0, 0], cap0 = true, cap1 = true, sq = 1, closed = false, ...o } = {}) {
    const n = this.seg(seg), P = [], I = [], m = rings.length, T = new V(), A = new V(), C = new V(), R = new V(...ref), q = new V(), w = new V();
    for (let i = 0; i < m; i++) {
      const r = rings[i], a = rings[closed ? (i + m - 1) % m : Math.max(0, i - 1)].c, b = rings[closed ? (i + 1) % m : Math.min(m - 1, i + 1)].c;
      if (r.t) T.set(...r.t); else T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); if (T.lengthSq() < 1e-10) T.set(0, 1, 0); T.normalize(); A.copy(R).addScaledVector(T, -R.dot(T)); if (A.lengthSq() < 1e-4) A.set(0, 0, 1).addScaledVector(T, -T.z); A.normalize(); C.crossVectors(T, A);
      const ra = Array.isArray(r.r) ? r.r[0] : r.r, rb = Array.isArray(r.r) ? r.r[1] : r.r;
      for (let j = 0; j < n; j++) { const an = j / n * Math.PI * 2; let cs = Math.cos(an), sn = Math.sin(an); if (sq !== 1) { cs = Math.sign(cs) * Math.abs(cs) ** sq; sn = Math.sign(sn) * Math.abs(sn) ** sq; } P.push(r.c[0] + A.x * cs * ra + C.x * sn * rb, r.c[1] + A.y * cs * ra + C.y * sn * rb, r.c[2] + A.z * cs * ra + C.z * sn * rb); }
    }
    for (let i = 0; i < (closed ? m : m - 1); i++) for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + (j + 1) % n, c = ((i + 1) % m) * n + (j + 1) % n, d = ((i + 1) % m) * n + j; I.push(a, b, c, a, c, d); }
    if (!closed && cap0) { const k = P.length / 3; P.push(...rings[0].c); for (let j = 0; j < n; j++) I.push(k, (j + 1) % n, j); }
    if (!closed && cap1) { const k = P.length / 3, s = (m - 1) * n; P.push(...rings[m - 1].c); for (let j = 0; j < n; j++) I.push(k, s + j, s + (j + 1) % n); }
    // сглаженные нормали
    const N = new Float64Array(P.length); for (let i = 0; i < I.length; i += 3) { const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3; q.set(P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]); w.set(P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]); q.cross(w); for (const k of [a, b, c]) { N[k] += q.x; N[k + 1] += q.y; N[k + 2] += q.z; } }
    for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
    return this.push(P, N, I, o);
  }
  // эллипсоид (или его часть по широте v0..v1, 0 — верх), аналитические нормали; bump — неровность меха
  ball(c, r, { ws = 8, hs = 6, v0 = 0, v1 = 1, rot = null, bump = 0, ...o } = {}) {
    const rr = Array.isArray(r) ? r : [r, r, r], w = this.seg(ws), h = Math.max(3, Math.round(hs * this.q)), P = [], N = [], I = [], p = new V(), nn = new V(), e = rot ? new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot, 'YXZ')) : null;
    for (let i = 0; i <= h; i++) for (let j = 0; j < w; j++) { const t = (v0 + (v1 - v0) * i / h) * Math.PI, a = j / w * Math.PI * 2, st = Math.sin(t), ct = Math.cos(t), k = 1 + bump * Math.sin(i * 12.9 + j * 78.2) * (st > 0.01 ? 1 : 0); nn.set(st * Math.cos(a), ct, -st * Math.sin(a)); p.set(nn.x * rr[0] * k, nn.y * rr[1] * k, nn.z * rr[2] * k); nn.set(nn.x / rr[0], nn.y / rr[1], nn.z / rr[2]).normalize(); if (e) { p.applyQuaternion(e); nn.applyQuaternion(e); } P.push(p.x + c[0], p.y + c[1], p.z + c[2]); N.push(nn.x, nn.y, nn.z); }
    for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) { const a = i * w + j, b = i * w + (j + 1) % w, d = a + w, f = b + w; if (!(i === 0 && v0 === 0)) I.push(a, d, b); if (!(i === h - 1 && v1 === 1)) I.push(b, d, f); }
    return this.push(P, N, I, o);
  }
  // кольцо в плоскости XZ (tilt — наклон вокруг X), сечение ra×rb
  ring(c, R, r, { seg = 12, rs = 5, tilt = 0, ...o } = {}) { rs = Math.max(3, Math.round(rs * this.q));
    const n = this.seg(seg), Rx = Array.isArray(R) ? R[0] : R, Rz = Array.isArray(R) ? R[1] : R, ra = Array.isArray(r) ? r[0] : r, rb = Array.isArray(r) ? r[1] : r, P = [], N = [], I = [], ct = Math.cos(tilt), st = Math.sin(tilt);
    for (let i = 0; i < n; i++) for (let j = 0; j < rs; j++) { const a = i / n * Math.PI * 2, b = j / rs * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b); const x = ca * (Rx + cb * ra), y = sb * rb, z = sa * (Rz + cb * ra); P.push(c[0] + x, c[1] + y * ct - z * st, c[2] + y * st + z * ct); const nx = ca * cb, ny = sb, nz = sa * cb; N.push(nx, ny * ct - nz * st, ny * st + nz * ct); }
    for (let i = 0; i < n; i++) for (let j = 0; j < rs; j++) { const a = i * rs + j, b = i * rs + (j + 1) % rs, d = ((i + 1) % n) * rs + j, e = ((i + 1) % n) * rs + (j + 1) % rs; I.push(a, b, d, b, e, d); }
    return this.push(P, N, I, o);
  }
  // деформировать всё, что добавит build: f(p) меняет точку на месте
  warp(build, f) { const a = this.pos.length; build(); const p = [0, 0, 0]; for (let i = a; i < this.pos.length; i += 3) { p[0] = this.pos[i]; p[1] = this.pos[i + 1]; p[2] = this.pos[i + 2]; f(p); this.pos[i] = p[0]; this.pos[i + 1] = p[1]; this.pos[i + 2] = p[2]; } return this; }
  // готовая BufferGeometry; m — THREE.Matrix4
  geo(g, m, o = {}) { if (!g.index) { g.setIndex([...Array(g.attributes.position.count).keys()]); } if (m) g.applyMatrix4(m); return this.push(g.attributes.position.array, g.attributes.normal.array, g.index.array, o); }
  box(w, h, d, m, o) { return this.geo(new THREE.BoxGeometry(w, h, d), m, o); }
  get tris() { return this.idx.length / 3; }
  // rows — массив строк рига: инстансы; без rows — обычная сетка с aRow в вершинах
  build(rows) {
    const g = rows ? new THREE.InstancedBufferGeometry() : new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)); g.setAttribute('aSk', new THREE.Float32BufferAttribute(this.sk, 4));
    if (rows) { g.setAttribute('aRow', new THREE.InstancedBufferAttribute(new Float32Array(rows), 1)); g.instanceCount = rows.length; } else g.setAttribute('aRow', new THREE.Float32BufferAttribute(this.row, 1)); g.setIndex(this.idx); return g;
  }
}
