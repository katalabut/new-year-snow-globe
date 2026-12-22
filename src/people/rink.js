// Каток: лёд с царапинами и вмёрзшими пузырями, снежный бортик, гирлянда на столбиках, будка проката, скамейки.
import * as THREE from 'three';
import * as L from '../layout.js';
const { POND, clamp, smooth, lerp, groundHeight, rng } = L;
const TAU = Math.PI * 2, EXT = [29.6, 23.2]; // размер ледовой текстуры, м

// R — царапины, G — снежная пыль, B — трещины и пузыри
function iceTexture(paths, N) {
  const cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d'), r = rng(77); g.fillStyle = '#000'; g.fillRect(0, 0, N, N); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
  const X = (x) => (x / EXT[0] + 0.5) * N, Z = (z) => (z / EXT[1] + 0.5) * N, k = N / 1024;
  // снежная пыль: пятна и намёты у бортика
  for (let i = 0; i < 150; i++) { const a = r() * TAU, q = 0.55 + 0.5 * Math.sqrt(r()), x = X(Math.cos(a) * POND.rx * q), z = Z(Math.sin(a) * POND.rz * q), R = (14 + r() * 60) * k, gr = g.createRadialGradient(x, z, 0, x, z, R), v = 0.05 + 0.16 * r(); gr.addColorStop(0, `rgba(0,255,0,${v})`); gr.addColorStop(1, 'rgba(0,255,0,0)'); g.fillStyle = gr; g.fillRect(x - R, z - R, 2 * R, 2 * R); }
  // следы коньков вдоль настоящих траекторий
  for (const p of paths) for (let q = 0; q < p.n; q++) { const off = (r() - 0.5) * p.w, s0 = r() * p.path.M, len = (0.12 + r() * 0.5) * p.path.M, wob = 0.05 + r() * 0.12, f = 0.05 + r() * 0.05; for (const e of [-0.09, 0.09]) { g.strokeStyle = `rgba(255,0,0,${0.14 + 0.30 * r()})`; g.lineWidth = (0.7 + r() * 0.8) * k; g.beginPath(); for (let i = 0; i <= len; i += 2) { const j = Math.floor(s0 + i) % p.path.M, h = p.path.H[j], o = off + e + wob * Math.sin(i * f + q); const x = X(p.path.X[j] - POND.x + Math.cos(h) * o), z = Z(p.path.Z[j] - POND.z - Math.sin(h) * o); i ? g.lineTo(x, z) : g.moveTo(x, z); } g.stroke(); } }
  // вольные дуги, резкие остановки
  for (let i = 0; i < 210; i++) { const a = r() * TAU, q = Math.sqrt(r()) * 0.9, x = X(Math.cos(a) * POND.rx * q), z = Z(Math.sin(a) * POND.rz * q), R = (22 + r() * 210) * k, b = r() * TAU; g.strokeStyle = `rgba(255,0,0,${0.08 + 0.26 * r() * r()})`; g.lineWidth = (0.6 + r() * 1.0) * k; g.beginPath(); g.arc(x, z, R, b, b + 0.25 + r() * 1.3); g.stroke(); }
  for (let i = 0; i < 26; i++) { const a = r() * TAU, q = r() * 0.85, x = X(Math.cos(a) * POND.rx * q), z = Z(Math.sin(a) * POND.rz * q), b = r() * TAU; for (let j = 0; j < 10; j++) { g.strokeStyle = `rgba(255,60,0,${0.10 + 0.1 * r()})`; g.lineWidth = 0.8 * k; g.beginPath(); g.moveTo(x + (r() - 0.5) * 14 * k, z + (r() - 0.5) * 14 * k); g.lineTo(x + (Math.cos(b) * 26 + (r() - 0.5) * 12) * k, z + (Math.sin(b) * 26 + (r() - 0.5) * 12) * k); g.stroke(); } }
  // глубокие белёсые трещины
  const crack = (x, z, a, len, w) => { let px = x, pz = z; for (let i = 0; i < len; i++) { a += (r() - 0.5) * 0.55; const nx = px + Math.cos(a) * 9 * k, nz = pz + Math.sin(a) * 9 * k; g.strokeStyle = `rgba(0,0,255,${0.30 + 0.4 * r()})`; g.lineWidth = w * (1 - i / len * 0.7) * k; g.beginPath(); g.moveTo(px, pz); g.lineTo(nx, nz); g.stroke(); g.strokeStyle = 'rgba(0,0,255,0.05)'; g.lineWidth = w * 9 * k; g.beginPath(); g.moveTo(px, pz); g.lineTo(nx, nz); g.stroke(); px = nx; pz = nz; if (w > 1 && r() < 0.075) crack(px, pz, a + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.6), len * 0.45, w * 0.6); } };
  for (let i = 0; i < 9; i++) { const a = r() * TAU; crack(X(Math.cos(a) * POND.rx * 0.95), Z(Math.sin(a) * POND.rz * 0.95), a + Math.PI + (r() - 0.5) * 1.1, 28 + r() * 34, 1.9); }
  // гроздья пузырей
  for (let i = 0; i < 46; i++) { const a = r() * TAU, q = Math.sqrt(r()) * 0.95, x = X(Math.cos(a) * POND.rx * q), z = Z(Math.sin(a) * POND.rz * q), m = 5 + r() * 22; for (let j = 0; j < m; j++) { const R = (0.8 + r() * r() * 5) * k, u = x + (r() + r() - 1) * 26 * k, w = z + (r() + r() - 1) * 26 * k; g.fillStyle = `rgba(0,0,255,${0.18 + 0.3 * r()})`; g.beginPath(); g.arc(u, w, R, 0, TAU); g.fill(); g.strokeStyle = 'rgba(0,0,255,.35)'; g.lineWidth = 0.7 * k; g.stroke(); } }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}

const ICE_FN = `
  vec3 iceTx(vec2 p){ return texture2D(uIce, p/vec2(${EXT[0].toFixed(1)},${EXT[1].toFixed(1)})+.5).rgb; }
  float ggx(vec3 n, vec3 h, float a){ float d=max(dot(n,h),0.); float q=d*d*(a*a-1.)+1.; return a*a/(3.1416*q*q); }`;

export function createRink(ctx, { paths, S0 }) {
  const { kit, quality, townScene } = ctx, low = quality.detail < 0.75, tex = iceTexture(paths, low ? 512 : 1024);
  const lamps = [[-31.5, 9], [-27, 25.5], [-15, 26.8], [-4, 21], [-6.5, 7.5]].map(([x, z]) => new THREE.Vector4(x, groundHeight(x, z) + 5, z, 1.0));
  const booth = { x: -27.2, z: 3.0, ry: 0.72 }; lamps.push(new THREE.Vector4(booth.x + 1.1, 1.6, booth.z + 1.2, 0.8));
  const uni = { uIce: { value: tex }, uLp: { value: lamps }, uTree: { value: 0 }, uFwP: { value: S0.pos }, uFwC: { value: S0.col } };

  // ---------- лёд ----------
  const ice = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.16, metalness: 0 });
  ice.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uni);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        uniform sampler2D uIce; uniform vec4 uLp[${lamps.length}]; uniform float uTree; uniform vec4 uFwP[4]; uniform vec3 uFwC[4]; ${ICE_FN}`)
      .replace('#include <color_fragment>', `vec2 ip=vWPos.xz-vec2(${POND.x.toFixed(1)},${POND.z.toFixed(1)}); vec3 iV=normalize(uCamW-vWPos); vec3 iT=iceTx(ip); float pd=length(ip/vec2(${POND.rx.toFixed(1)},${POND.rz.toFixed(1)}));
        vec2 par=iV.xz/max(iV.y,.22); float b1=iceTx(ip-par*.10).b, b2=iceTx(ip*.93-par*.45+vec2(1.7,-.9)).b; float cl=kn3(vec3(ip*.33,2.))*.6+kn3(vec3(ip*1.1,5.))*.4;
        float edge=smoothstep(.80,1.03,pd+(kn3(vec3(ip*1.4,1.))-.5)*.16); float dust=clamp(iT.g*.8+edge*.95+smoothstep(.62,.8,cl)*.16,0.,1.);
        vec3 iB=mix(vec3(.015,.043,.070),vec3(.066,.150,.200),smoothstep(.25,.75,cl)); iB+=vec3(.17,.29,.35)*(b1*.80+b2*.34); iB=mix(iB,vec3(.44,.56,.66),iT.r*.55); diffuseColor.rgb=mix(iB,vec3(.78,.84,.93),dust*.86);`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=clamp(.13+iT.r*.30+dust*.72,.05,.95);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec2 e2=vec2(.35,0.); float n0=kn3(vec3(ip*.8,3.)); vec2 nd=vec2(kn3(vec3((ip+e2.xy)*.8,3.))-n0,kn3(vec3((ip+e2.yx)*.8,3.))-n0); vec3 iN=normalize(vec3(-nd.x*.06,1.,-nd.y*.06)); normal=normalize((viewMatrix*vec4(iN,0.)).xyz);`)
      .replace('#include <emissivemap_fragment>', `{ // отражения считаются аналитически: небо, тёплый горизонт с окнами, фонари, ёлка, салют
        float nv=max(dot(iN,iV),.02), F=(.075+.90*pow(1.-nv,3.7))*(1.-dust*.93)*(1.-iT.r*.35); vec3 R=reflect(-iV,iN); R.y=abs(R.y); float al=.075+iT.r*.05+dust*.4;
        vec3 rf=mix(vec3(.085,.135,.28),vec3(.020,.038,.10),smoothstep(0.,.75,R.y)); float az=atan(R.z,R.x); float wn=kn3(vec3(az*9.,R.y*16.,4.)); rf+=vec3(.85,.40,.13)*exp(-R.y*R.y*26.)*(.10+.75*smoothstep(.50,.80,wn));
        // ёлка: конус огней
        vec3 tC=vec3(${L.TREE.x.toFixed(1)},0.,${L.TREE.z.toFixed(1)}); vec3 pp=vWPos; vec2 dt=tC.xz-pp.xz; float td=length(dt); float tt=dot(R.xz,dt)/max(dot(R.xz,R.xz),1e-4); vec3 q=pp+R*max(tt,0.); float hy=q.y/24.; float side=length(q.xz-tC.xz); float cone=smoothstep(1.35,.55,side/max(7.4*(1.-hy),.05))*step(0.,tt)*step(hy,1.); vec3 cg=floor(vec3(q.xz*1.3,q.y*1.1)); float sp=kh13(cg);
        rf=mix(rf,vec3(.010,.030,.022),cone*.8); rf+=cone*step(hy,uTree*1.05)*uTree*(vec3(1.,.55,.18)*.42+mix(vec3(1.6,.55,.12),vec3(1.4,1.0,.45),kh13(cg+3.))*smoothstep(.62,.95,sp));
        vec3 sum=vec3(0.); for(int i=0;i<${lamps.length};i++){ vec3 l=uLp[i].xyz-vWPos; float d2=dot(l,l); l*=inversesqrt(d2); float D=ggx(iN,normalize(l+iV),al); sum+=vec3(1.,.56,.21)*uLp[i].w*D*min(1.4,26./(d2+14.)); }
        if(uTree>.01) for(int i=0;i<3;i++){ vec3 l=tC+vec3(0.,4.+float(i)*7.,0.)-vWPos; float d2=dot(l,l); l*=inversesqrt(d2); sum+=vec3(1.,.60,.26)*uTree*step(float(i)*.33,uTree)*ggx(iN,normalize(l+iV),al*2.4)*.55; }
        for(int i=0;i<4;i++){ vec3 l=uFwP[i].xyz-vWPos; l=normalize(l); rf+=uFwC[i]*(ggx(iN,normalize(l+iV),al*2.6)*.10+.02); }
        totalEmissiveRadiance+=F*(rf+sum*.55)+vec3(.55,.62,.72)*iT.r*.035; }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.indirectSpecular*=.35;`);
  };
  kit.patch(ice, { snow: 0, isSnow: false, lamp: 0.62, grain: 0 }); ice.customProgramCacheKey = () => 'people:ice';
  const disc = new THREE.CircleGeometry(1, low ? 48 : 72); disc.rotateX(-Math.PI / 2); disc.scale(POND.rx * 1.06, 1, POND.rz * 1.06); disc.translate(POND.x, POND.y, POND.z);
  const iceMesh = new THREE.Mesh(disc, ice); iceMesh.receiveShadow = true; iceMesh.renderOrder = -10; townScene.add(iceMesh);

  // ---------- снег: бортик ----------
  const snowM = kit.mat({ isSnow: true, vertexColors: false }), G = [], n1 = (a) => 0.5 + 0.5 * (Math.sin(a * 3 + 1.3) * 0.4 + Math.sin(a * 7.0 + 0.4) * 0.3 + Math.sin(a * 17 + 2) * 0.18 + Math.sin(a * 31) * 0.12);
  const gates = [[2.42, 0.17], [5.55, 0.20], [0.55, 0.14]]; // проходы на лёд: у будки, у площади, у скамеек (угол, полуширина)
  const gateAt = (a) => { let k = 0; for (const [g, w] of gates) { const d = Math.abs(((a + 0.0 - g + Math.PI) % TAU + TAU) % TAU - Math.PI); k = Math.max(k, 1 - smooth(w * 0.55, w * 1.35, d)); } return k; };
  const ang = (a) => [Math.cos(a), -Math.sin(a)]; // угол от +X против часовой (вид сверху)
  { const A = Math.round(150 * (low ? 0.7 : 1)), prof = [0.945, 0.975, 0.998, 1.022, 1.05, 1.08, 1.12, 1.17, 1.23, 1.30, 1.37], M = prof.length, P = [], I = [];
    for (let i = 0; i < A; i++) for (let j = 0; j < M; j++) { const a = i / A * TAU, [c, s] = ang(a), nz = n1(a), wv = 1 + (nz - 0.5) * 0.035 * smooth(0.95, 1.02, prof[j]), pd = prof[j] * wv, x = POND.x + c * POND.rx * pd, z = POND.z + s * POND.rz * pd, gt = gateAt(a);
      const crest = (0.30 + 0.34 * nz) * (1 - 0.86 * gt), u = prof[j], up = smooth(0.985, 1.06, u), bump = crest * up * (1 - smooth(1.07, 1.34, u)) + 0.05 * Math.sin(a * 41 + u * 60) * up * (1 - smooth(1.1, 1.3, u)) * (1 - gt); const gh = groundHeight(x, z), base = lerp(POND.y - 0.05, Math.max(gh, lerp(POND.y, gh, smooth(1.0, 1.26, u))) + 0.05, smooth(0.985, 1.16, u));
      P.push(x, j === M - 1 ? gh - 0.12 : base + bump, z); }
    for (let i = 0; i < A; i++) for (let j = 0; j < M - 1; j++) { const a = i * M + j, b = a + 1, d = ((i + 1) % A) * M + j, e = d + 1; I.push(a, b, d, b, e, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); G.push(g); }
  return { center: [POND.x, POND.z], radii: [POND.rx, POND.rz], ext: EXT, ice, iceMesh, uni, snowM, snowGeos: G, booth, gates, ang, tex, lamps };
}
