// Резное основание шара: точёный профиль, фриз со снежинками и остролистом (рельеф запечён на GPU), латунное кольцо, бусины, табличка с гравировкой.
import { THREE, bake, lathe, Profile, patch, V, f } from './common.js';
import { SILL_Y, PLATE, GLOBE } from '../layout.js';

const Y0 = SILL_Y, DR0 = -47.6, DR1 = -24.4, REP = 6, RD = 82.2; // фриз: низ, верх, повторов по кругу, радиус
export const PLATE_TEXT = '«С Новым 2027 годом!»';

// рельеф фриза: два раппорта (снежинка+остролист, снежинка+еловая ветка с шишкой). Высота 0..1
const REL = `
float ridge(float d, float r){ return sqrt(max(0.,1.-clamp(d/r,0.,1.)*clamp(d/r,0.,1.))); }
float seg(vec2 p, vec2 a, vec2 b){ vec2 q=p-a, e=b-a; return length(q-e*clamp(dot(q,e)/dot(e,e),0.,1.)); }
float flake(vec2 p, float R, float v){ float a=atan(p.y,p.x)+.5236, k=1.0472; a=abs(mod(a,k)-k*.5); float l=length(p); vec2 q=l*vec2(cos(a),sin(a)); float h=ridge(seg(q,vec2(0.),vec2(R,0.)),.95)*.95;
  h=max(h,ridge(seg(q,vec2(R*.42,0.),vec2(R*.62,R*.24)),.75)*.8); h=max(h,ridge(seg(q,vec2(R*.68,0.),vec2(R*.88,R*.2)),.68)*.75); if(v>.5) h=max(h,ridge(seg(q,vec2(R*.2,0.),vec2(R*.33,R*.17)),.7)*.8); h=max(h,ridge(length(q-vec2(R,0.)),1.15)); h=max(h,ridge(length(p),2.1)); return h; }
float holly(vec2 p, vec2 o, float an, float L, float W, out float in_){ vec2 q=p-o; float c=cos(an),s=sin(an); q=vec2(c*q.x+s*q.y,-s*q.x+c*q.y); float t=q.x/L; in_=0.; if(t<0.||t>1.) return 0.; float sp=abs(fract(t*3.6+.12)-.5)*2.; float w=W*pow(max(0.,sin(3.1415*pow(t,.86))),.75)*(.60+.55*pow(sp,1.7)); float b=abs(q.y)/max(w,.01); in_=smoothstep(1.06,.94,b); float h=(1.-b*b*.72)*in_; h*=1.-.50*exp(-q.y*q.y/.12)*step(t,.93); float vv=abs(fract((q.x-abs(q.y)*.9)/L*5.5)-.5); h*=1.-.22*smoothstep(.14,.02,vv); return h*(.55+.45*smoothstep(0.,.35,t)); }
void main(){ vec2 p=vUv*vec2(86.08,${f(DR1 - DR0)}); float cx=mod(p.x,43.04)-21.52, v=step(43.04,p.x); vec2 q=vec2(cx,p.y-${f((DR1 - DR0) / 2)}); float h=0., cv=0., i1;
  h=max(h,flake(q,8.6,v)); float md=length(q); h=max(h,ridge(abs(md-10.6),.62)*.62*smoothstep(9.4,9.8,md)); // медальон
  for(int s=0;s<2;s++){ float sg=s==0?1.:-1.; vec2 r=vec2(q.x-sg*21.52,q.y); // стык раппортов — букет остролиста
    float L0=v<.5?10.4:9.6; for(int k=0;k<5;k++){ int kk=k<2?k:k<4?k:4; float an=k==0?.86:k==1?-.86:k==2?.34:k==3?-.34:0.; float Lk=k<2?8.0:k<4?L0:11.6; if(v>.5&&k==4) continue; for(int m=0;m<2;m++){ vec2 rr=m==0?r:vec2(-r.x,r.y); float hh=holly(rr,vec2(1.1,an*2.4),an,Lk,k<2?2.7:3.1,i1); h=mix(h,max(hh,.10),i1); } }
    for(int k=0;k<3;k++){ float a=float(k)*2.094+(v<.5?.52:1.57); float d=length(r-vec2(cos(a),sin(a))*1.62); h=mix(h,.35+.65*ridge(d,1.70),smoothstep(1.74,1.58,d)); } }
  // канфарение фона: точечные вмятины
  vec2 w=wo(p*1.05); float bg=smoothstep(.02,.10,h); h=max(h,(1.-bg)*.10*smoothstep(.05,.38,w.x)); 
  float ed=min(p.y,${f(DR1 - DR0)}-p.y); h=mix(.55,h,smoothstep(.25,1.1,ed)); o=vec4(h,h,h,1.); }`;

const BASE_PARS = `uniform sampler2D tRel; uniform vec2 uPl;
  vec2 gRx, gRy; // градиенты считаем вне ветвлений: иначе mip-уровень на краю фриза не определён и кадр «шумит»
  float relH(vec2 u){ return textureGrad(tRel,vec2(u.x*${f(REP, 1)}+.25,(u.y-(${f(DR0)}))/${f(DR1 - DR0)}),gRx,gRy).r; }
  // остальная резьба — формулами: ложки на подошве, жгут, лепестки на выкружке
  float carve(vec2 u){ float a=u.x*6.28318, y=u.y, h=0.; if(y>${f(DR0)}&&y<${f(DR1)}) return relH(u)*1.55;
    if(y<-54.6) { float s=abs(sin(a*34.)); float k=smoothstep(-61.6,-60.,y)*smoothstep(-54.7,-56.2,y); return pow(s,.55)*1.15*k; }
    if(y>-23.4&&y<-18.9){ float s=fract(a*13.5281+(y+21.)*.17*2.2); float k=smoothstep(-23.4,-22.7,y)*smoothstep(-18.9,-19.6,y); return pow(max(0.,sin(3.1415*s)),.6)*1.1*k; }
    if(y>-18.4&&y<-12.6){ float s=fract(a*8.5944)-.5, t=(y+18.2)/5.4; float w=.46*sqrt(max(0.,1.-t*t)); float in_=smoothstep(w+.03,w-.03,abs(s)); float vein=smoothstep(.05,.0,abs(s)); return in_*(1.15*sqrt(max(0.,1.-sq(abs(s)/max(w,.05))))+.25-.45*vein); } return 0.; }`;

export function createBase({ renderer, quality, kit }) {
  const group = new THREE.Group(), hd = quality.detail > 0.9; const rel = bake(renderer, hd ? 2048 : 1024, hd ? 512 : 256, REL, {}, { type: THREE.HalfFloatType, wrapS: THREE.RepeatWrapping });
  const p = new Profile(); // снизу вверх
  p.to(78, Y0).to(84.6, Y0).arc(84.4, -58.4, 3.0, -85, 60, 10, 3.6).arc(84.6, -55.1, 0.7, -60, 90, 3).to(83.0, -54.4).to(83.0, -53.6).arc(83.4, -51.3, 1.6, -100, -250, 7, 2.3).to(83.6, -49.0).arc(83.3, -48.4, 0.6, -70, 90, 4).to(82.4, -47.7);
  for (let i = 0; i <= 12; i++) { const t = i / 12, y = DR0 + (DR1 - DR0) * t; p.to(81.4 + 0.8 * Math.sin(t * Math.PI) - 0.9 * t, y); } // чуть бочкой
  p.arc(81.2, -23.7, 0.6, -70, 80, 4).to(80.4, -23.2).arc(80.2, -21.1, 2.1, -80, 80, 8).to(79.4, -18.8);
  for (let i = 0; i <= 8; i++) { const t = i / 8, a = t * Math.PI / 2; p.to(79.0 - 3.4 * Math.sin(a), -12.6 - 5.7 * Math.cos(a) + 0); } p.to(75.2, -12.4).to(70, -12.0);
  const g = lathe(p.p, hd ? 168 : 112);
  const wood = patch(new THREE.MeshStandardMaterial({ roughness: 0.34 }), { key: 'basewood', pars: BASE_PARS,
    color: `gRx=dFdx(vU)*vec2(${f(REP, 1)},${f(1 / (DR1 - DR0))}); gRy=dFdy(vU)*vec2(${f(REP, 1)},${f(1 / (DR1 - DR0))}); float cH=carve(vU); float an=vU.x*6.28318; vec3 wq=vec3(vO.x*.05+3.,vO.y*.55,vO.z*.05); float wr=fb3(wq*1.3); float fib=vn3(vec3(vO.x*.16,vO.y*3.2,vO.z*.16)); float rn=fract((vO.y+wr*9.)*.33+wr*3.); vec3 wc=mix(vec3(.215,.082,.034),vec3(.090,.030,.013),smoothstep(.2,.9,rn)*.7+.25*(fib-.5)); wc*=.75+.5*fib;
      float inDr=step(${f(DR0)},vU.y)*step(vU.y,${f(DR1)}); float isR=max(inDr,max(step(vU.y,-54.6),step(-18.4,vU.y)*step(vU.y,-12.6))); float cav=mix(1.,smoothstep(-.05,.95,cH),.80*isR); wc*=mix(.30,1.18,cav); wc=mix(wc,vec3(.34,.155,.066),inDr*smoothstep(.95,1.5,cH)*.40); // вытертые верхушки рельефа
      float dk=1.-.5*smoothstep(1.2,0.,abs(vU.y+48.6))-.45*smoothstep(1.4,0.,abs(vU.y+53.6))-.4*smoothstep(1.2,0.,abs(vU.y+23.5)); wc*=clamp(dk,.2,1.); wc*=mix(.45,1.,smoothstep(-62.,-59.5,vO.y));
      vec2 pq=vec2(sin(an)*0.+an*${f(RD)},vU.y-(${f(PLATE.y)})); if(an>3.14159) pq.x-=6.28318*${f(RD)}; vec2 pd=abs(pq)-uPl+2.; float psd=length(max(pd,0.))+min(max(pd.x,pd.y),0.)-2.; wc*=mix(.38,1.,smoothstep(-.4,3.2,psd)); diffuseColor.rgb=wc;`,
    rough: 'roughnessFactor=mix(.62,.27,cav)+.10*(wr-.5);', post: 'reflectedLight.directSpecular=min(reflectedLight.directSpecular,vec3(.85,.66,.46));',
    normal: `{ const float e1=.00022, e2=.11; vec3 No=normalize(vNO); vec3 T=normalize(vec3(No.z,0.,-No.x)+vec3(1e-6)); vec3 B=cross(No,T); float hx=carve(vU+vec2(e1,0.))-carve(vU-vec2(e1,0.)), hy=carve(vU+vec2(0.,e2))-carve(vU-vec2(0.,e2)); float R0=length(vO.xz); float fd=1./(1.+dot(fwidth(vU*vec2(516.,1.)),vec2(1.))*1.1); vec3 nO=normalize(No-(T*hx/(2.*e1*6.28318*R0)+B*hy/(2.*e2)*max(.3,1.-abs(No.y)))*fd*1.0); nO=normalize(nO+T*(fib-.5)*.05); normal=normalize(normalMatrix*nO); }` }, { tRel: { value: rel }, uPl: { value: new THREE.Vector2(PLATE.w / 2, PLATE.h / 2) } });
  const body = new THREE.Mesh(g, wood); body.castShadow = body.receiveShadow = true; body.layers.set(1); group.add(body);

  // ---------- латунь: кольцо у стекла, бусины, рамка таблички, винты ----------
  const parts = [], rs = (y) => Math.sqrt(GLOBE.ro ** 2 - (y - GLOBE.cy) ** 2);
  const ring = new Profile().to(74.6, -13.2).arc(74.4, -12.4, 0.8, -90, 60, 5).to(74.2, -11.4).to(73.7, -11.0).to(73.7, -8.4).to(74.3, -8.0).arc(73.7, -6.6, 1.2, -50, 90, 8).to(72.4, -5.3).arc(71.6, -4.6, 0.75, -10, 110, 5).to(rs(-1) + 1.5, -3.7).arc(rs(-1) + 0.95, -1.5, 0.75, -20, 110, 6).to(rs(-1) + 0.3, -0.95).to(rs(-4) + 0.2, -4.15).to(rs(-5) + 0.2, -5).to(rs(-9) + 0.2, -9); parts.push(lathe(ring.p, hd ? 160 : 100));
  { const n = hd ? 150 : 108, bead = new THREE.SphereGeometry(1.62, 8, 6); for (let i = 0; i < n; i++) { const a = i / n * 6.28318; const q = bead.clone(); q.translate(Math.sin(a) * 82.3, -51.3, Math.cos(a) * 82.3); parts.push(q); }
    const m = hd ? 180 : 120, b2 = new THREE.SphereGeometry(0.86, 5, 4); for (let i = 0; i < m; i++) { const a = i / m * 6.28318; const q = b2.clone(); q.translate(Math.sin(a) * 73.9, -9.7, Math.cos(a) * 73.9); parts.push(q); } }
  // табличка: гнутая пластина, фигурная рамка по контуру
  const RP = RD + 0.9, hw = PLATE.w / 2, hh = PLATE.h / 2, bend = (x, y, z) => { const a = x / RP; return V(Math.sin(a) * (RP + z), PLATE.y + y, Math.cos(a) * (RP + z)); };
  { const c = 4.2, path = []; const line = (x0, y0, x1, y1, n) => { for (let i = 1; i < n; i++) path.push([x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n]); };
    const arcIn = (cx, cy, a0, a1) => { for (let i = 0; i <= 6; i++) { const a = a0 + (a1 - a0) * i / 6; path.push([cx + Math.cos(a) * c, cy + Math.sin(a) * c]); } }; const P2 = Math.PI / 2;
    arcIn(-hw, -hh, P2, 0); line(-hw + c, -hh, hw - c, -hh, 22); arcIn(hw, -hh, 2 * P2, P2); line(hw, -hh + c, hw, hh - c, 5); arcIn(hw, hh, 3 * P2, 2 * P2); line(hw - c, hh, -hw + c, hh, 22); arcIn(-hw, hh, 4 * P2, 3 * P2); line(-hw, hh - c, -hw, -hh + c, 5);
    const crv = new THREE.CatmullRomCurve3(path.map(([x, y]) => bend(x, y, 0.35)), true, 'centripetal'); parts.push(new THREE.TubeGeometry(crv, hd ? 190 : 120, 0.95, 7, true)); }

  const plate = new THREE.PlaneGeometry(PLATE.w, PLATE.h, 40, 6); { const q = plate.attributes.position, n = plate.attributes.normal; for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i), v = bend(x, y, 0.35); q.setXYZ(i, v.x, v.y, v.z); n.setXYZ(i, Math.sin(x / RP), 0, Math.cos(x / RP)); } }
  const pm = patch(new THREE.MeshStandardMaterial({ metalness: 1, roughness: 0.3, color: 0xffffff }), { key: 'plate', pars: 'uniform sampler2D tE; float eH(vec2 u){ return texture2D(tE,u).r*.45+texture2D(tE,u,1.6).r*.35+texture2D(tE,u,2.8).r*.20; }',
    color: `vec2 pp=(vU-.5)*vec2(${f(PLATE.w)},${f(PLATE.h)}); { vec2 c=abs(pp)-vec2(${f(hw)},${f(hh)}); if(length(c)<3.9) discard; } float ink=texture2D(tE,vU).r; float br=vn(vec2(pp.x*.35,pp.y*14.))*.6+vn(vec2(pp.x*1.1,pp.y*30.))*.4; float pt=fb(pp*.16+3.); vec2 ec=vec2(${f(hw)},${f(hh)})-abs(pp); float ed=min(ec.x,ec.y); float dirt=smoothstep(3.2,.4,ed)*.55+smoothstep(.55,.8,pt)*.22;
      vec3 bc=mix(vec3(.86,.60,.27),vec3(.42,.235,.085),clamp(dirt,0.,1.))*(.90+.18*br); diffuseColor.rgb=mix(bc,vec3(.022,.012,.007),ink);`,
    rough: 'roughnessFactor=mix(.30+.12*(br-.5)+dirt*.25,.8,ink); ', normal: `{ vec2 e=vec2(1.2/2048.,1.2/512.); vec2 g=vec2(eH(vU+vec2(e.x,0.))-eH(vU-vec2(e.x,0.)),eH(vU+vec2(0.,e.y))-eH(vU-vec2(0.,e.y))); vec3 No=normalize(vNO), T=normalize(vec3(No.z,0.,-No.x)); vec3 nO=normalize(No+T*g.x*1.9+vec3(0.,1.,0.)*(g.y*1.9+(br-.5)*.03)); normal=normalize(normalMatrix*nO); } metalnessFactor=mix(1.,.0,ink);` }, { tE: { value: engraving(hd ? 2048 : 1024) } });
  const pl = new THREE.Mesh(plate, pm); pl.layers.set(1); pl.receiveShadow = true; group.add(pl);
  // винты с прорезью
  for (const [sx, sy, ro] of [[-1, 1, 0.6], [1, 1, -0.3], [-1, -1, 1.1], [1, -1, 0.2]]) { const s = lathe(new Profile().to(1.9, 0).to(1.9, 0.5).arc(1.2, 0.5, 0.7, 0, 80, 4).to(0.01, 1.25).p, 18); s.rotateX(Math.PI / 2); const x = sx * (hw - 5.6), y = sy * (hh - 5.0), a = x / RP; const m = new THREE.Matrix4().makeRotationY(a); const slot = new THREE.BoxGeometry(3.4, 0.42, 0.5); slot.rotateZ(ro); slot.translate(0, 0, 1.12); const v = bend(x, y, 0.3); m.setPosition(v); s.applyMatrix4(m); slot.applyMatrix4(m); slot.userData.dark = true; parts.push(s, slot); }
  return { group, brassParts: parts };
}

// текст гравировки: белое — вырезано и зачернено
function engraving(w) {
  const h = w / 4, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }), k = w / 2048; g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.fillStyle = g.strokeStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  let fs = 232; const font = (s) => `bold ${s * k}px "Times New Roman", Georgia, serif`; g.font = font(fs); const mw = 1660 * k; const m = g.measureText(PLATE_TEXT).width; if (m > mw) fs *= mw / m; g.font = font(fs); const b = g.measureText(PLATE_TEXT); g.fillText(PLATE_TEXT, w / 2, h / 2 + (b.actualBoundingBoxAscent - b.actualBoundingBoxDescent) / 2);
  // тонкая гравированная рамка с вогнутыми углами
  g.lineWidth = 5 * k; const x = 62 * k, y = 58 * k, r = 74 * k; g.beginPath(); g.moveTo(x + r, y); g.lineTo(w - x - r, y); g.arc(w - x, y, r, Math.PI, Math.PI / 2, true); g.lineTo(w - x, h - y - r); g.arc(w - x, h - y, r, -Math.PI / 2, Math.PI, true); g.lineTo(x + r, h - y); g.arc(x, h - y, r, 0, -Math.PI / 2, true); g.lineTo(x, y + r); g.arc(x, y, r, Math.PI / 2, 0, true); g.closePath(); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
