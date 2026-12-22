// Подоконник: доски с волокном и лаком, мягкие тени от площадных источников (запечены на GPU), каустика (трассировка фотонов), отражение окна и свечи в лаке.
import { THREE, bake, LIGHT, v3, f } from './common.js';
import { SILL, SILL_Y, GLOBE, CANDLE, FLAME, PHOTO_SLOTS, WINDOW_Z, rng, clamp } from '../layout.js';

const W = SILL.x1 - SILL.x0, D = SILL.zFront - SILL.zBack, NOSE = 11, S_LEN = 400; // S_LEN — развёртка поперёк: верх + скругление + торец
const WOOD = `
const vec4 BD=vec4(82.,176.,262.,400.); // швы между досками
float bid(float s){ return s<BD.x?0.:s<BD.y?1.:s<BD.z?2.:3.; }
float edgeD(float s){ return min(min(abs(s-BD.x),abs(s-BD.y)),abs(s-BD.z)); }
// поле годичных колец + сучки
float rings(vec2 p, float b, out float knot, out float kr){
  float r1=h11(b*7.1+1.), r2=h11(b*13.7+2.); vec2 q=vec2(p.x+r1*900., p.y);
  q.y+=(vn(vec2(q.x*.0058,b*9.+.5))-.5)*34.+(vn(vec2(q.x*.021,b*5.+q.y*.018))-.5)*8.+(vn(vec2(q.x*.09,q.y*.12))-.5)*1.1;
  float c=(b<.5?46.:b<1.5?118.:b<2.5?232.:330.)+(r2-.5)*36.; float dp=9.+46.*vn(vec2(q.x*.0032,b*3.+7.));
  float g=length(vec2(q.y-c,dp)); knot=0.; kr=0.;
  for(int i=0;i<2;i++){ float fi=float(i); vec2 k=vec2(h11(b*5.3+fi*17.1+2.)*840., c+(h11(b*2.9+fi*7.7)-.5)*46.); float rk=(i==0?5.6:3.2)*(0.7+.6*h11(b+fi*3.)); vec2 d=(p-k)*vec2(.62,1.); d.y+=(vn(p*.15)-.5)*2.; float l=length(d);
    g+=exp(-l*l/(rk*rk*7.))*rk*2.3*sign(q.y-c+.01); float m=smoothstep(rk*1.25,rk*.75,l); if(m>knot){ knot=m; kr=l; } }
  return g; }
float scratch(vec2 p){ float s=0.; for(int i=0;i<9;i++){ float fi=float(i); vec2 a=vec2(h11(fi*3.1+.7)*840.,h11(fi*5.7+.2)*360.); float an=(h11(fi*9.1)-.5)*1.1; vec2 d=p-a; vec2 u=vec2(cos(an),sin(an)); float t=dot(d,u), n=dot(d,vec2(-u.y,u.x))+sin(t*.03+fi)*1.5; float L=20.+60.*h11(fi*2.3); s=max(s,smoothstep(.55,.12,abs(n))*smoothstep(L,L*.6,abs(t))*(.4+.6*vn(vec2(t*.4,fi)))); } return s; }
float wear(vec2 p){ float e=smoothstep(300.,352.,p.y); float n=fb(p*vec2(.012,.03)); return clamp(smoothstep(.45,.75,n+e*.32)*.9,0.,1.); }
float heightW(vec2 p){ float b=bid(p.y), kn, kr; float g=rings(p,b,kn,kr); float t=fract(g/4.1); float late=smoothstep(.25,.9,t)*(1.-smoothstep(.93,1.,t));
  float h=late*.05; h-=.10*smoothstep(.62,.9,vn(vec2(p.x*.10,p.y*2.6)))*(1.-kn); h+=(fb(p*vec2(.02,.05))-.5)*.5; h-=scratch(p)*.12; h-=kn*.12*smoothstep(.4,.7,fract(kr*.55));
  float e=edgeD(p.y); h-=.8*smoothstep(1.7,.2,e)+.25*smoothstep(4.,0.,e); return h; }
`;
const ALB = `${WOOD}
void main(){ vec2 p=vUv*vec2(${f(W)},${f(S_LEN)}); float b=bid(p.y), kn, kr; float g=rings(p,b,kn,kr); float t=fract(g/4.1), id=floor(g/4.1);
  float late=smoothstep(.15,.92,t)*(1.-smoothstep(.95,1.,t)); float w2=.55+.45*h11(id*1.7+b*3.);
  vec3 lt=vec3(.400,.205,.092), dk=vec3(.150,.062,.026); vec3 c=mix(lt,dk,late*w2*.85);
  float fib=vn(vec2(p.x*.018,p.y*2.2))*.5+vn(vec2(p.x*.05,p.y*6.))*.5; c*=.72+.56*fib;
  c=mix(c,vec3(.33,.13,.05),.35*fb(p*vec2(.006,.02)+b*4.)); c*=mix(.80,1.16,h11(b*11.3+.4)); 
  float pore=smoothstep(.66,.88,vn(vec2(p.x*.10,p.y*2.6))); c*=1.-.45*pore*(1.-kn);
  vec3 kc=mix(vec3(.075,.030,.014),vec3(.18,.075,.03),smoothstep(.3,.8,fract(kr*.55))); c=mix(c,kc,kn*.92);
  float wr=wear(p); c=mix(c,vec3(dot(c,vec3(.3,.6,.1)))*vec3(1.35,1.08,.82)+.012,wr*.45); float sc=scratch(p); c=mix(c,vec3(.42,.27,.16),sc*.5);
  vec2 rc=p-vec2(276.,300.); float rg=length(rc)+(vn(p*.08)-.5)*1.4; c*=1.-.16*smoothstep(1.5,.4,abs(rg-33.))*smoothstep(.2,.6,vn(rc*.05)); // след от чашки
  float e=edgeD(p.y); c*=1.-.86*smoothstep(1.3,.25,e); c*=1.-.35*smoothstep(7.,0.,e)*vn(p*vec2(.03,.4));
  float r=mix(.24,.46,wr)+.10*(fb(p*.05)-.5)+.16*pore+sc*.15+.05*late; r=mix(r,.85,smoothstep(3.2,.6,e));
  o=vec4(sqrt(clamp(c,0.,1.)),clamp(r,.12,.9)); }`;
const NRM = `${WOOD}
void main(){ vec2 p=vUv*vec2(${f(W)},${f(S_LEN)}); const float e=.32; float h=heightW(p), hx=heightW(p+vec2(e,0.)), hy=heightW(p+vec2(0.,e)); vec2 g=vec2(h-hx,h-hy)/e; o=vec4(clamp(g*.9*.5+.5,0.,1.), clamp(1.+h*.55,0.,1.), 1.); }`;

// Видимость свечи и окна для каждой точки подоконника. R — свеча/неподвижные, G — окно/неподвижные, B — свеча/шар с основанием, A — окно/шар с основанием
const SHADE = (n) => `
uniform vec4 uA[${n}], uB[${n}]; uniform vec4 uFr[3];
float cap(vec3 ro, vec3 rd, vec3 a, vec3 b, float r){ vec3 ba=b-a, oa=ro-a; float bb=dot(ba,ba), bd=dot(ba,rd), bo=dot(ba,oa), rdo=dot(rd,oa), oo=dot(oa,oa); float A=bb-bd*bd; float s=clamp(A>1e-4?(bo*1.-bd*rdo)/A*1.:bo/bb,0.,1.); vec3 c=a+ba*s; float t=max(dot(c-ro,rd),0.); s=clamp(dot(ro+rd*t-a,ba)/bb,0.,1.); c=a+ba*s; t=max(dot(c-ro,rd),0.); return length(ro+rd*t-c)-r; }
float cone(vec3 ro, vec3 rd, float y0, float y1, float r0, float r1, float T){ // усечённый конус основания, перекрытие луча
  float hit=0.; for(int i=0;i<10;i++){ float y=mix(y0,y1,(float(i)+.5)/10.); float t=(y-ro.y)/rd.y; if(t<=0.||t>T) continue; vec2 q=ro.xz+rd.xz*t; hit=max(hit,smoothstep(2.,-2.,length(q)-mix(r0,r1,(y-y0)/(y1-y0)))); } return hit; }
vec2 vis(vec3 p, vec3 l){ vec3 d=l-p; float T=length(d); d/=T; float s=1.;
  for(int i=0;i<${n};i++){ float e=cap(p,d,uA[i].xyz,uB[i].xyz,uA[i].w); s*=1.-uB[i].w*smoothstep(1.2,-1.2,e); }
  { vec3 q=p-uFr[0].xyz; float dn=dot(d,uFr[1].xyz); float t=-dot(q,uFr[1].xyz)/dn; if(t>0.&&t<T){ vec3 h=q+d*t; float x=dot(h,uFr[2].xyz), y=h.y; s*=1.-smoothstep(uFr[0].w+1.,uFr[0].w-1.,abs(x))*smoothstep(uFr[1].w+1.,uFr[1].w-1.,y); } }
  float g=1.-cone(p,d,${f(SILL_Y)},-5.,87.,74.,T); { vec3 q=p-vec3(0.,${f(GLOBE.cy)},0.); float b=dot(q,d); float m=sqrt(max(0.,dot(q,q)-b*b)); if(b<0.) g*=1.-.93*smoothstep(${f(GLOBE.ro)}+.8,${f(GLOBE.ro)}-1.2,m); }
  return vec2(s,g); }
void main(){ vec3 p=vec3(mix(${f(SILL.x0)},${f(SILL.x1)},vUv.x), ${f(SILL_Y)}+.05, mix(${f(SILL.zBack)},${f(SILL.zFront)},vUv.y)); vec2 c=vec2(0.); float j=h21(gl_FragCoord.xy);
  for(int i=0;i<24;i++){ float k=(float(i)+j)/24.; float a=float(i)*2.4; c+=vis(p,vec3(${f(FLAME.x)}+cos(a)*2.4,${f(FLAME.y - 9)}+k*22.,${f(FLAME.z)}+sin(a)*2.4)); } c/=24.;
  vec2 w=vec2(0.); float ws=0.; for(int y=0;y<7;y++)for(int x=0;x<11;x++){ vec3 l=vec3(-380.+760.*(float(x)+h21(gl_FragCoord.xy+float(x*7+y)))/11., -40.+430.*(float(y)+h21(gl_FragCoord.yx+float(y*5+x)))/7., ${f(WINDOW_Z)}); vec3 d=l-p; float r2=dot(d,d), r=sqrt(r2); float k=max(d.y/r,0.)*max(-d.z/r,0.)/r2; ws+=k; w+=k*vis(p,l); }
  float E=ws*(760.*430./77.)/3.14159; w/=max(ws,1e-9); o=vec4(c.x, w.x*E, c.y, w.y); }`;

// ---------- каустика: фотоны проходят через водяной шар и ложатся на доски ----------
// Художественная вольность: источник свечи приподнят и показатель преломления завышен — иначе фокус падает за край подоконника и его не видно.
function caustics(N, w, h) {
  const r = rng(77), out = new Float32Array(w * h * 2), C = [0, GLOBE.cy, 0], R = 73; const d = [0, 0, 0], q = [0, 0, 0];
  const refr = (I, n, eta) => { const c = -(I[0] * n[0] + I[1] * n[1] + I[2] * n[2]), k = 1 - eta * eta * (1 - c * c); if (k < 0) return false; const m = eta * c - Math.sqrt(k); I[0] = eta * I[0] + m * n[0]; I[1] = eta * I[1] + m * n[1]; I[2] = eta * I[2] + m * n[2]; return true; };
  const shoot = (sx, sy, sz, ch, power, n) => {
    // цель — случайная точка диска шара, видимого из источника
    let ax = C[0] - sx, ay = C[1] - sy, az = C[2] - sz; const L = Math.hypot(ax, ay, az); ax /= L; ay /= L; az /= L; const a = r() * 6.28318, rr = Math.sqrt(r()) * R * 0.998, hl = Math.hypot(ax, az), ux = -az / hl, uz = ax / hl, vx = -ay * uz, vy = az * ux * -1 + ax * uz * 1, vz = ay * ux; const cu = Math.cos(a) * rr, cv = Math.sin(a) * rr;
    d[0] = C[0] + ux * cu + vx * cv - sx; d[1] = C[1] + vy * cv - sy; d[2] = C[2] + uz * cu + vz * cv - sz; const l = Math.hypot(...d); d[0] /= l; d[1] /= l; d[2] /= l;
    q[0] = sx - C[0]; q[1] = sy - C[1]; q[2] = sz - C[2]; let b = q[0] * d[0] + q[1] * d[1] + q[2] * d[2], c = q[0] ** 2 + q[1] ** 2 + q[2] ** 2 - R * R, D2 = b * b - c; if (D2 <= 0) return; let t = -b - Math.sqrt(D2); if (t < 0) return;
    q[0] += d[0] * t; q[1] += d[1] * t; q[2] += d[2] * t; if (!refr(d, [q[0] / R, q[1] / R, q[2] / R], 1 / n)) return;
    t = -2 * (q[0] * d[0] + q[1] * d[1] + q[2] * d[2]); // внутри: земля города и нижние этажи загораживают
    const e = [q[0] + d[0] * t, q[1] + d[1] * t, q[2] + d[2] * t];
    if (!refr(d, [-e[0] / R, -e[1] / R, -e[2] / R], n)) return; if (d[1] > -0.02) return; const y0 = e[1] + C[1], T = (SILL_Y - y0) / d[1], x = e[0] + d[0] * T, z = e[2] + d[2] * T;
    if (Math.hypot(x, z) < 82) return;
    const px = (x - SILL.x0) / W * w - 0.5, pz = (z - SILL.zBack) / D * h - 0.5, i = Math.floor(px), j = Math.floor(pz); if (i < 0 || j < 0 || i >= w - 1 || j >= h - 1) return; const fx = px - i, fz = pz - j;
    out[(j * w + i) * 2 + ch] += power * (1 - fx) * (1 - fz); out[(j * w + i + 1) * 2 + ch] += power * fx * (1 - fz); out[((j + 1) * w + i) * 2 + ch] += power * (1 - fx) * fz; out[((j + 1) * w + i + 1) * 2 + ch] += power * fx * fz;
  };
  const cell = W * D / (w * h), disk = Math.PI * R * R;
  for (let i = 0; i < N; i++) shoot(-150 + (r() - 0.5) * 7, 122 + (r() - 0.5) * 22, -20 + (r() - 0.5) * 7, 0, disk / (N * cell), 1.51);
  for (let i = 0; i < N; i++) { const x = (r() - 0.5) * 740; if (Math.abs(Math.abs(x) - 190) < 9 || Math.abs(x) < 22) continue; const y = -30 + r() * 420; if (Math.abs(y - 98) < 8) continue; shoot(x, y, WINDOW_Z, 1, disk / (N * cell), 1.62); }
  // два прохода размытия коробкой сглаживают шум фотонов
  const tmp = new Float32Array(out.length); for (let k = 0; k < 2; k++) { for (const [A, B, sx, sy] of [[out, tmp, 1, 0], [tmp, out, 0, 1]]) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) for (let ch = 0; ch < 2; ch++) { let s = 0; for (let o = -1; o <= 1; o++) s += A[(clamp(j + o * sy, 0, h - 1) * w + clamp(i + o * sx, 0, w - 1)) * 2 + ch]; B[(j * w + i) * 2 + ch] = s / 3; } }
  const data = new Uint16Array(w * h * 4); for (let i = 0; i < w * h; i++) { data[i * 4] = THREE.DataUtils.toHalfFloat(Math.min(60, out[i * 2])); data[i * 4 + 1] = THREE.DataUtils.toHalfFloat(Math.min(60, out[i * 2 + 1])); data[i * 4 + 3] = 15360; }
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

// отражение окна в лаке: мягкий прямоугольник с переплётом
export const WINREF = `float sq(float x){ return x*x; }
vec3 winCol(vec2 h, float b){ float m=smoothstep(385.+b,385.-b,abs(h.x))*smoothstep(-48.-b,-48.+b,h.y)*smoothstep(400.+b,400.-b,h.y);
  float w=9.+b; float bars=exp(-sq(h.x/(20.+b)))*24./(24.+b)+(exp(-sq((abs(h.x)-200.)/w))+exp(-sq((h.y-98.)/w))+exp(-sq((h.y-248.)/w)))*9./w; 
  vec3 c=mix(vec3(.17,.20,.33),vec3(.035,.085,.25),smoothstep(-30.,260.,h.y)); return c*m*max(0.,1.-.8*bars); }`;

export function createSill({ renderer, quality, occluders }) {
  const hi = quality.detail > 0.9, md = quality.detail > 0.7; const tw = hi ? 2048 : md ? 1536 : 1024, th = hi ? 1024 : md ? 768 : 512;
  const tA = bake(renderer, tw, th, ALB), tN = bake(renderer, tw, th, NRM);
  const n = occluders.length, fr = PHOTO_SLOTS.find((s) => s.id === 'frame');
  const tS = bake(renderer, 512, 224, SHADE(n), { uA: { value: occluders.map((q) => new THREE.Vector4(...q.a, q.r)) }, uB: { value: occluders.map((q) => new THREE.Vector4(...q.b, q.o ?? 1)) }, uFr: { value: [new THREE.Vector4(fr.pos.x, SILL_Y, fr.pos.z, fr.maxW * 0.44), new THREE.Vector4(fr.n.x, 0, fr.n.z, fr.maxH * 0.86), new THREE.Vector4(fr.n.z, 0, -fr.n.x, 0)] } }, { type: THREE.HalfFloatType, mip: false, aniso: 1 });
  const tC = caustics(Math.round(260000 * Math.max(0.5, quality.detail)), 420, 176);
  // профиль: верх, скругление, торец, подрез
  const pts = []; const push = (z, y, s, ny, nz) => pts.push([z, y, s, ny, nz]); const zf = SILL.zFront; push(SILL.zBack - 12, SILL_Y, -12, 1, 0); push(zf - 90, SILL_Y, D - 90, 1, 0); push(zf - NOSE, SILL_Y, D - NOSE, 1, 0);
  for (let i = 1; i <= 8; i++) { const a = i / 8 * Math.PI / 2; push(zf - NOSE + Math.sin(a) * NOSE, SILL_Y - NOSE + Math.cos(a) * NOSE, D - NOSE + a * NOSE, Math.cos(a), Math.sin(a)); }
  push(zf, SILL_Y - 27, D + 22, 0, 1); for (let i = 1; i <= 4; i++) { const a = i / 4 * Math.PI / 2; push(zf - 5 + Math.cos(a) * 5, SILL_Y - 27 - Math.sin(a) * 5, D + 22 + a * 5, -Math.sin(a), Math.cos(a)); } push(zf - 26, SILL_Y - 32, D + 46, -1, 0);
  const nx = 24, pos = [], nor = [], sv = [], idx = []; for (let j = 0; j < pts.length; j++) for (let i = 0; i <= nx; i++) { pos.push(SILL.x0 + W * i / nx, pts[j][1], pts[j][0]); nor.push(0, pts[j][3], pts[j][4]); sv.push(pts[j][2]); }
  for (let j = 0; j < pts.length - 1; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(sv, 1)); g.setIndex(idx);
  const mat = new THREE.ShaderMaterial({
    uniforms: { tA: { value: tA }, tN: { value: tN }, tS: { value: tS }, tC: { value: tC }, uI: { value: 1 }, uLean: { value: new THREE.Vector2() }, uJ: { value: new THREE.Vector2() }, uFw: { value: new THREE.Color(0, 0, 0) } },
    vertexShader: 'attribute float aS; varying vec3 vW,vNo; varying float vS; void main(){ vW=(modelMatrix*vec4(position,1.)).xyz; vNo=normal; vS=aS; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }',
    fragmentShader: `varying vec3 vW,vNo; varying float vS; uniform sampler2D tA,tN,tS,tC; uniform float uI; uniform vec2 uLean,uJ; uniform vec3 uFw; ${WINREF}
      const vec3 FL=vec3(${f(FLAME.x)},${f(FLAME.y)},${f(FLAME.z)});
      float ggx(vec3 N, vec3 V, vec3 L, float r){ vec3 H=normalize(V+L); float a=r*r, a2=a*a, nh=max(dot(N,H),0.), nl=max(dot(N,L),0.), nv=max(dot(N,V),.05), d=nh*nh*(a2-1.)+1.; float k=(r+1.)*(r+1.)/8.; return a2/(3.1416*d*d)*nl/(4.*(nl*(1.-k)+k)*(nv*(1.-k)+k)*nv+1e-4)*nv; }
      void main(){
        vec2 uv=vec2((vW.x-${f(SILL.x0)})/${f(W)}, vS/${f(S_LEN)}); vec4 a=texture2D(tA,uv), n=texture2D(tN,uv); vec3 alb=a.rgb*a.rgb; float rough=a.a, cav=n.b;
        vec3 N0=normalize(vNo), T=vec3(1.,0.,0.), B=cross(T,N0); vec2 nn=(n.xy*2.-1.)/.9; vec3 N=normalize(N0+T*nn.x+B*nn.y); vec3 V=normalize(cameraPosition-vW); float nv=max(dot(N0,V),0.);
        vec2 su=(vW.xz-vec2(${f(SILL.x0)},${f(SILL.zBack)}))/vec2(${f(W)},${f(D)}); vec4 s0=texture2D(tS,su), s1=texture2D(tS,su-uJ/vec2(${f(W)},${f(D)})); vec2 cau=texture2D(tC,su-uJ/vec2(${f(W)},${f(D)})*.6).rg;
        float top=smoothstep(.2,.9,N0.y), rB=length(vW.xz-uJ);
        // свеча
        vec3 L=FL+vec3(uLean.x*4.,0.,uLean.y*4.)-vW; float d=length(L); L/=d; float E=${f(LIGHT.candleI)}*uI/pow(d,${f(LIGHT.candleP)}); float Vc=s0.r*s1.b; vec3 cC=${v3(LIGHT.candleC)};
        vec3 dif=cC*E*max(dot(N,L),0.)*Vc + vec3(1.,.66,.25)*E*top*cau.r/(1.+cau.r*.16)*L.y*5.;
        // окно
        vec3 cW=${v3(LIGHT.winC)}; float eW=s0.g*s1.a*top+(1.-top)*.015; dif+=cW*eW*6.2*(1.+dot(N-N0,vec3(0.,.4,-1.))*1.4)+vec3(.30,.50,1.)*top*cau.g/(1.+cau.g*1.1)*3.;
        // свет самого шара: город и салют
        vec3 G=vec3(uJ.x,14.,uJ.y+10.)-vW; float gd=length(G); vec3 gc=vec3(.5,.36,.21)+uFw*.9; dif+=gc*90./pow(gd,1.1)*max(dot(N,G/gd),0.)*smoothstep(84.,175.,rB)*top*1.25;
        // полумрак и контактные тени
        float ao=smoothstep(86.,112.,rB)*.75+.25; dif+=vec3(.020,.022,.034)*ao*mix(1.,.3,1.-s1.a)+vec3(.035,.018,.008)*(1.+7.*(1.-top));
        vec3 col=alb*dif*cav/3.14159;
        // лак
        float gl=1.-smoothstep(.2,.62,rough); float F=.035+.965*pow(max(0.,1.-nv),5.); vec3 Ns=normalize(mix(N0,N,.55)); vec3 R=reflect(-V,Ns);
        vec3 spec=cC*E*ggx(N,V,L,max(rough,.26))*Vc*.75*(.4+.6*gl); spec=spec/(1.+spec.r*.45);
        if(R.y>.0){ // что видно в отражении: окно, шар с основанием, свеча, пламя
          vec2 o=vW.xz-uJ; float rl=max(length(R.xz),.02); vec2 rh=R.xz/rl; float tc=-dot(o,rh)/rl; float da=abs(o.x*rh.y-o.y*rh.x), yc=vW.y+R.y*max(tc,0.); float bl=2.+max(tc,0.)*rough*.55; 
          float rE=yc<-5.?85.-(yc+62.)*.17:sqrt(max(0.,5625.-(yc-24.)*(yc-24.))); float occ=tc>0.?smoothstep(rE+bl,rE-bl,da):0.; vec3 gcol=yc<-3.?vec3(.030,.014,.007)+cC*.05*uI*smoothstep(60.,-90.,o.x):mix(vec3(.10,.085,.09),vec3(.030,.048,.10),smoothstep(0.,60.,yc))+uFw*.05;
          vec3 rc=vec3(.006,.006,.010); if(R.z<-.02){ float t=(${f(WINDOW_Z)}-vW.z)/R.z; vec3 h=vW+R*t; rc+=winCol(h.xy,6.+t*rough*.34); }
          rc=mix(rc,gcol,occ);
          vec2 oc=vW.xz-vec2(${f(CANDLE.x)},${f(CANDLE.z)}); float t2=-dot(oc,rh)/rl, dc=abs(oc.x*rh.y-oc.y*rh.x), y2=vW.y+R.y*max(t2,0.), b2=1.5+max(t2,0.)*rough*.5; float oc2=t2>0.?smoothstep(${f(CANDLE.r)}+b2,${f(CANDLE.r)}-b2,dc)*smoothstep(${f(CANDLE.topY)}+b2,${f(CANDLE.topY)}-b2,y2):0.; rc=mix(rc,cC*uI*(.10+1.1*exp(min(y2-${f(CANDLE.topY)},0.)/16.)),oc2);
          vec3 q=FL-vW; float tf=max(dot(q,R),0.); vec3 dq=q-R*tf; float wf=3.2+tf*rough*.10; float hf=9.+tf*rough*.42; rc+=(tf>0.?1.:0.)*vec3(1.,.55,.2)*uI*26./wf*exp(-dot(dq.xz,dq.xz)/(wf*wf)-dq.y*dq.y/(hf*hf))*(1.-occ);
          spec+=rc*F*(.35+.65*gl)*cav*1.5; }
        col+=spec*mix(1.,.0,smoothstep(.0,-.4,N0.y));
        gl_FragColor=vec4(min(col,vec3(6.)),1.); }`,
  });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = -2;
  let fw = null; mesh.onBeforeRender = () => { if (fw) mat.uniforms.uFw.value.copy(fw.sum); }; // ядро складывает вспышки салюта после update модулей — берём сумму при отрисовке, без отставания на кадр
  return { mesh, update(S, jx, jz) { const u = mat.uniforms; u.uI.value = S.flameI; u.uLean.value.copy(S.flameLean); u.uJ.value.set(jx, jz); fw = S.fw; } };
}
