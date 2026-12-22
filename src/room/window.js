// Окно: рама с переплётом и облупленной эмалью, стекло в морозных папоротниках, за ним синий вечер — крыши, боке огней, медленный снег.
import { THREE, GN, bake, patch, bar, tube, V, LIGHT, v3, f } from './common.js';
import { FLAME, WINDOW_Z, rng } from '../layout.js';

const X0 = -384, X1 = 384, Y0 = -50, Y1 = 404, VX = [-384, -200, 0, 200, 384], HY = [-50, 98, 248, 404], ZP = WINDOW_Z - 2; // проём и решётка переплёта

// ---------- морозные узоры: рекурсивные папоротники от углов и краёв каждого стекла ----------
function frostTexture(size, k) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#000'; g.fillRect(0, 0, size, size); const r = rng(411), sx = size / (X1 - X0), sy = size / (Y1 - Y0);
  g.setTransform(sx, 0, 0, -sy, -X0 * sx, Y1 * sy); g.lineCap = 'round'; g.strokeStyle = '#fff'; g.globalCompositeOperation = 'lighter';
  const px = 1 / Math.min(sx, sy);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
    const x0 = VX[i] + 9, x1 = VX[i + 1] - 9, y0 = HY[j] + 7, y1 = HY[j + 1] - 7, w = x1 - x0, h = y1 - y0; g.save(); g.beginPath(); g.rect(x0, y0, w, h); g.clip();
    // тонкая изморозь по краям
    const rim = [[x0, y0, 0, 1], [x0, y1, 0, -1], [x0, y0, 1, 0], [x1, y0, -1, 0]]; rim.forEach(([x, y, nx, ny], e) => { const L = (e === 0 ? 30 : e === 1 ? 14 : 20) * (0.7 + r() * 0.6); const gr = g.createLinearGradient(x, y, x + nx * L, y + ny * L); gr.addColorStop(0, 'rgba(255,255,255,.22)'); gr.addColorStop(0.4, 'rgba(255,255,255,.07)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(x0, y0, w, h); });
    for (const [cx, cy, R] of [[x0, y0, 74], [x1, y0, 70], [x0, y1, 40], [x1, y1, 44]]) { const q = R * (0.75 + r() * 0.5), gr = g.createRadialGradient(cx, cy, 0, cx, cy, q); gr.addColorStop(0, 'rgba(255,255,255,.26)'); gr.addColorStop(0.5, 'rgba(255,255,255,.09)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(x0, y0, w, h); }
    // папоротники: длинные изогнутые стебли с ветками второго порядка; у углов гуще
    const seeds = []; for (let q = 0; q < Math.round(7 * k); q++) seeds.push([x0 + w * r(), y0 - 2, 90 + (r() - 0.5) * 70, 0.55 + r() * 0.75, 0.55]); for (let q = 0; q < Math.round(4 * k); q++) { seeds.push([x0 - 2, y0 + h * r() * 0.7, 20 + r() * 50, 0.4 + r() * 0.55, 0.5]); seeds.push([x1 + 2, y0 + h * r() * 0.7, 160 - r() * 50, 0.4 + r() * 0.55, 0.5]); }
    // углы: ветви стелются вдоль кромок, а не расходятся веером
    for (const [cx, cy, sx1, sy1, m] of [[x0, y0, 1, 1, 1], [x1, y0, -1, 1, 1], [x0, y1, 1, -1, 0.55], [x1, y1, -1, -1, 0.6]]) for (let q = 0; q < Math.round((m > 0.9 ? 6 : 3) * k); q++) { const al = q % 2 ? 6 + r() * 24 : 58 + r() * 26, a = Math.atan2(sy1 * Math.sin(al * 0.01745), sx1 * Math.cos(al * 0.01745)) * 57.2958, o = r() * 26 * m; seeds.push([cx + (q % 2 ? sx1 * o : 0), cy + (q % 2 ? 0 : sy1 * o), a, m * (0.6 + r() * 0.75), 0.5]); }
    for (const [fx, fy, an, sc, al0] of seeds) {
      const L = 66 * sc, bend = (r() < 0.5 ? -1 : 1) * (0.5 + r() * 1.3), n = Math.max(6, Math.round(L / (2.3 / k))), a0 = an * Math.PI / 180, st = L / n, kw = 0.30 + r() * 0.16, op = 0.98 - 0.25 * r(); let x = fx, y = fy; const main = [[x, y]];
      for (let q = 0; q < n; q++) {
        const t = q / n, a = a0 + bend * t * t; x += Math.cos(a) * st; y += Math.sin(a) * st; main.push([x, y]); const al = al0 * (1 - t * 0.7);
        const bl = L * kw * Math.pow(Math.max(0, Math.sin(Math.PI * Math.min(1, t * 0.8 + 0.2))), 0.9) * (0.55 + r() * 0.75); if (bl < 1.4) continue;
        for (const sd of [-1, 1]) { const ba = a + sd * op, m = Math.max(2, Math.round(bl / 1.9)), cu = sd * -0.28; g.globalAlpha = al * 0.62; g.lineWidth = Math.max(px * 0.55, 0.34 * (1 - t * 0.5)); g.beginPath(); g.moveTo(x, y); let bx = x, by = y; for (let z = 1; z <= m; z++) { const u = z / m, aa = ba + cu * u; bx += Math.cos(aa) * bl / m; by += Math.sin(aa) * bl / m; g.lineTo(bx, by); const ql = bl * 0.20 * (1 - u) * (0.6 + r() * 0.8); if (ql > 0.7) { g.lineTo(bx + Math.cos(aa + 0.95) * ql, by + Math.sin(aa + 0.95) * ql); g.moveTo(bx, by); g.lineTo(bx + Math.cos(aa - 0.95) * ql, by + Math.sin(aa - 0.95) * ql); g.moveTo(bx, by); } } g.stroke(); }
      }
      g.globalAlpha = al0 * 0.6; g.lineWidth = Math.max(px * 0.7, 0.5); g.beginPath(); main.forEach(([mx, my], q) => q ? g.lineTo(mx, my) : g.moveTo(mx, my)); g.stroke();
    }
    // отдельные кристаллы
    for (let s = 0; s < 70 * k; s++) { const x = x0 + r() * w, y = y0 + h * r() ** 1.5, q = 0.6 + r() * 2.2, a = r() * 3; g.globalAlpha = 0.28; g.lineWidth = Math.max(px * 0.6, 0.3); g.beginPath(); for (let b = 0; b < 3; b++) { const ca = Math.cos(a + b * 1.047) * q, sa = Math.sin(a + b * 1.047) * q; g.moveTo(x - ca, y - sa); g.lineTo(x + ca, y + sa); } g.stroke(); }
    g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}

// ---------- силуэты за окном: R — дальние крыши, G — снег на них, B — ближние ели и дома, A — окна ----------
const CITY = `
float gable(vec2 p, float x, float w, float h, float r, float b){ float d=abs(p.x-x); float top=h+r*max(0.,1.-d/(w*.62)); return smoothstep(b,-b,d-w*.5-(p.y>h-2.?w*.12:0.))*smoothstep(b,-b,p.y-top); }
float roofS(vec2 p, float x, float w, float h, float r, float b){ float d=abs(p.x-x); float top=h+r*max(0.,1.-d/(w*.62)); return smoothstep(b,-b,d-w*.60)*smoothstep(b,-b,p.y-top)*smoothstep(-b,b,p.y-(top-r*.30-5.)); }
float fir(vec2 p, float x, float h, float b){ float t=clamp(p.y/h,0.,1.); float tier=fract(t*6.+.05); float w=h*.24*(1.-t)*(.62+.5*(1.-tier))+1.; return smoothstep(b,-b,abs(p.x-x)-w-(vn(p*.12)-.5)*7.)*step(p.y,h); }
void main(){ vec2 p=vec2(vUv.x*2048., vUv.y*400.); vec4 c=vec4(smoothstep(58.,50.,p.y),0.,0.,0.);
  for(int i=0;i<26;i++){ float fi=float(i); float x=fi*79.+(h11(fi)-.5)*46.; float w=58.+h11(fi+3.)*56., h=52.+h11(fi+7.)*70.+40.*sin(fi*.9), r=30.+h11(fi+9.)*34.; for(int s=-1;s<=1;s++){ float X=x+float(s)*2048.; float g=gable(p,X,w,h,r,3.); float sn=roofS(p,X,w,h,r,3.);
      float ch=smoothstep(3.,-3.,abs(p.x-X-w*.22)-6.)*smoothstep(3.,-3.,p.y-h-r*.9)*step(h*.8,p.y); c.r=max(c.r,max(g,ch)); c.g=mix(c.g,sn,g); if(g>.5&&sn<.4) c.a*=.2;
      for(int k=0;k<3;k++){ float fk=float(k); if(h11(fi*3.+fk*7.)<.45) continue; vec2 q=abs(p-vec2(X+(fk-1.)*w*.27,h*.62+(h11(fi+fk)-.5)*h*.3))-vec2(5.,8.); c.a=max(c.a,smoothstep(5.,-4.,max(q.x,q.y))*(.4+.6*h11(fi+fk*9.))); } } }
  { float x=1400.; float g=gable(p,x,40.,200.,10.,3.); float sp=smoothstep(3.,-3.,abs(p.x-x)-22.*(1.-(p.y-200.)/110.))*step(200.,p.y)*step(p.y,312.); c.r=max(c.r,max(g,sp)); c.g=mix(c.g,sp*.55*step(p.x,x),max(g,sp)); }
  for(int i=0;i<15;i++){ float fi=float(i); if(h11(fi*2.3)<.3) continue; float x=fi*136.+(h11(fi+21.)-.5)*90., h=130.+190.*h11(fi+31.); for(int s=-1;s<=1;s++) c.b=max(c.b,fir(p,x+float(s)*2048.,h,5.)); }
  c.b=max(c.b,smoothstep(6.,-6.,p.y-26.-16.*vn(vec2(vUv.x*24.,1.)))); c.a*=smoothstep(18.,30.,p.y); o=c; }`;

const BACK = `varying vec3 vP; uniform sampler2D tCity; uniform float uT; ${GN}
  void main(){ vec3 d=vP-cameraPosition; vec2 s=d.xy/max(-d.z,1e-3); vec2 c0=cameraPosition.xy; float cz=cameraPosition.z;
    float e=s.y; vec3 c=mix(vec3(.036,.072,.205),vec3(.0055,.0150,.072),smoothstep(-.02,.50,e)); c+=vec3(.105,.058,.052)*exp(-abs(e+.01)*8.5); // зарево города
    float cl=fb(vec2(s.x*2.2+uT*.004,s.y*6.)+3.); c=mix(c,c*1.55+vec3(.014,.014,.022),smoothstep(.42,.8,cl)*smoothstep(.75,.05,e));
    // дальний холм
    float hl=-.035+.05*vn(vec2(s.x*2.1+5.,1.))+.02*vn(vec2(s.x*7.,4.)); c=mix(c,vec3(.040,.066,.150),smoothstep(.012,-.012,e-hl));
    { vec2 q=c0+s*(cz+2500.); vec2 u=vec2(q.x/4200.+.18,(q.y+330.)/820.); vec4 t=texture2D(tCity,vec2(u.x,clamp(u.y,.004,.996)),1.6); float k=u.y<.99?t.r:0.; vec3 w=mix(vec3(.016,.026,.066),vec3(.060,.105,.235),t.g); w+=vec3(1.,.48,.15)*t.a*1.3; c=mix(c,w,k); }
    { vec2 q=c0+s*(cz+1050.); vec2 u=vec2(q.x/2300.+.41,(q.y+250.)/470.); vec4 t=texture2D(tCity,vec2(u.x,clamp(u.y,.004,.996)),2.4); float k=u.y<.99?t.b:0.; float sn=smoothstep(.45,.8,vn(vec2(q.x*.045,q.y*.10)))*.7; c=mix(c,mix(vec3(.010,.020,.048),vec3(.075,.125,.27),sn),k*.96); }
    c=mix(c,vec3(.045,.080,.195),smoothstep(-.16,-.36,e)*.85); // сугробы внизу
    gl_FragColor=vec4(c,1.); }`;

export function createWindow({ renderer, quality, kit }) {
  const hi = quality.detail, group = new THREE.Group(), uT = { value: 0 }, uI = { value: 1 }, uSoft = { value: 0 };
  const city = bake(renderer, 1024, 256, CITY, {}, { wrapS: THREE.RepeatWrapping });
  const PV = 'varying vec3 vP; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }';
  const back = new THREE.Mesh(new THREE.PlaneGeometry(X1 - X0 + 30, Y1 - Y0 + 30), new THREE.ShaderMaterial({ uniforms: { tCity: { value: city }, uT }, vertexShader: PV, fragmentShader: BACK })); back.position.set(0, (Y0 + Y1) / 2, WINDOW_Z - 14); back.renderOrder = -10; group.add(back);

  // боке: огни стоят на настоящей глубине, а рисуются их проекции на плоскость за стеклом — параллакс верен для любой камеры
  const proj = `vec3 toPane(vec3 p, float z, out float k){ vec3 c=cameraPosition; k=(c.z-z)/(c.z-p.z); return vec3(c.xy+(p.xy-c.xy)*k, z); }`;
  { const r = rng(1207), P = [], C = [], pal = [[1, 0.55, 0.18], [1, 0.62, 0.26], [1, 0.46, 0.13], [1, 0.74, 0.44], [1, 0.32, 0.12], [0.55, 0.72, 1], [0.50, 0.80, 0.85], [1, 0.34, 0.22]], wg = [0.27, 0.24, 0.17, 0.12, 0.05, 0.08, 0.04, 0.03];
    const add = (x, y, z, R, i, c) => { P.push(x, y, z, R); C.push(c[0] * i, c[1] * i, c[2] * i, r() * 6.28); }; const pick = () => { let a = r(); for (let i = 0; i < 8; i++) if ((a -= wg[i]) < 0) return pal[i]; return pal[0]; };
    const n = Math.round(150 * Math.max(0.62, hi)); for (let i = 0; i < n; i++) { const D = 2400 + r() * 5200, u = (r() * 2 - 1) * 1.75, e = -0.12 + 0.20 * r() ** 1.3 + (r() < 0.16 ? 0.10 * r() : 0); add(u * D, 24 + e * D, -D, D * (0.009 + 0.021 * r() ** 1.8), 0.34 + 0.9 * r() ** 2.2, pick()); }
    for (let i = 0; i < 17; i++) { const s = i / 16, D = 1300 + 2600 * s ** 1.6; add(-1500 + 1750 * s, -115 - 25 * (1 - s), -D, D * 0.019, 1.15 - 0.45 * s, pal[1]); } // улица, уходящая вдаль
    for (let i = 0; i < 13; i++) { const s = i / 12, D = 1200 + 2300 * s ** 1.5; add(1500 - 900 * s, -120, -D, D * 0.018, 1.05 - 0.4 * s, pal[i % 5 ? 3 : 0]); }
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(2, 2); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('aP', new THREE.InstancedBufferAttribute(new Float32Array(P), 4)); g.setAttribute('aC', new THREE.InstancedBufferAttribute(new Float32Array(C), 4)); g.instanceCount = P.length / 4;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uT, uSoft }, transparent: true, depthWrite: false, ...kit.ADD, vertexShader: `attribute vec4 aP,aC; uniform float uT,uSoft; varying vec2 q; varying vec3 c; ${proj} void main(){ float k; vec3 p=toPane(aP.xyz,${f(WINDOW_Z - 10)},k); q=position.xy; float a=aC.w; c=aC.rgb*(1.+.10*sin(uT*(1.3+a*.4)+a*9.)+.07*sin(uT*(4.1+a)+a*3.)); c*=1.-.45*uSoft; p.xy+=position.xy*aP.w*k*(1.-.62*uSoft); gl_Position=cameraPosition.z>${f(WINDOW_Z)}?projectionMatrix*viewMatrix*vec4(p,1.):vec4(2.,2.,2.,1.); }`,
      fragmentShader: 'varying vec2 q; varying vec3 c; void main(){ float r=length(q); float a=smoothstep(1.,.80,r); a*=.62+.38*smoothstep(.35,.92,r); gl_FragColor=vec4(c*a,0.); }' })); m.frustumCulled = false; m.renderOrder = 1; group.add(m); }

  // снег за окном: крупные размытые хлопья, замкнутая формула падения
  { const n = Math.round(230 * hi), r = rng(88), P = []; for (let i = 0; i < n; i++) P.push(r(), r(), r(), r()); const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(2, 2); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('aP', new THREE.InstancedBufferAttribute(new Float32Array(P), 4)); g.instanceCount = n;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uT }, transparent: true, depthWrite: false, vertexShader: `attribute vec4 aP; uniform float uT; varying vec2 q; varying float a; ${proj} void main(){ float D=${f(-WINDOW_Z + 30)}+pow(aP.z,1.6)*1500.; float hw=D*1.15+260., hh=D*.62+300.; float v=52.+46.*aP.w; vec3 p=vec3((aP.x*2.-1.)*hw, mod(aP.y*hh-uT*v,hh)-hh*.42, -D); p.x+=sin(uT*(.5+aP.w)+aP.x*40.)*(9.+16.*aP.w)-uT*0.; float k; p=toPane(p,${f(WINDOW_Z - 7)},k); q=position.xy; float R=(3.2+4.6*aP.w)*k+1.5; a=.10+.30*aP.x*aP.w; p.xy+=position.xy*R; gl_Position=cameraPosition.z>${f(WINDOW_Z)}?projectionMatrix*viewMatrix*vec4(p,1.):vec4(2.,2.,2.,1.); }`,
      fragmentShader: 'varying vec2 q; varying float a; void main(){ float r=length(q); gl_FragColor=vec4(vec3(.36,.50,.86),smoothstep(1.,.15,r)*a); }' })); m.frustumCulled = false; m.renderOrder = 2; group.add(m); }

  // стекло: иней ловит синеву снаружи и тепло свечи изнутри, снежок внизу
  const frost = frostTexture(quality.detail > 0.7 ? 1024 : 768, Math.max(0.72, quality.detail));
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(X1 - X0 + 20, Y1 - Y0 + 20), new THREE.ShaderMaterial({ uniforms: { tF: { value: frost }, uI }, transparent: true, depthWrite: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader: PV,
    fragmentShader: `varying vec3 vP; uniform sampler2D tF; uniform float uI; ${GN}
      void main(){ vec2 uv=vec2((vP.x-(${f(X0)}))/${f(X1 - X0)},(vP.y-(${f(Y0)}))/${f(Y1 - Y0)}); float t=texture2D(tF,uv).r, tb=texture2D(tF,uv,3.5).r; float e=.0016; vec2 g=vec2(texture2D(tF,uv+vec2(e,0.),1.).r-texture2D(tF,uv-vec2(e,0.),1.).r, texture2D(tF,uv+vec2(0.,e),1.).r-texture2D(tF,uv-vec2(0.,e),1.).r);
        float a=.92*smoothstep(.05,1.12,t*.85+tb*.36); vec3 L=vec3(${f(FLAME.x)},${f(FLAME.y)},${f(FLAME.z)})-vP; float d=length(L); L/=d; vec3 cnd=${v3(LIGHT.candleC)}*uI*${f(LIGHT.candleI)}/pow(d,${f(LIGHT.candleP)});
        vec3 N=normalize(vec3(-g*1.6,1.)); float up=smoothstep(-60.,380.,vP.y);
        vec3 col=mix(vec3(.085,.145,.33),vec3(.045,.085,.24),up)*(.55+.85*t+1.1*max(0.,g.y))+cnd*(max(dot(N,L),0.)*.17)*(.25+.75*t);
        // снежный валик на нижней кромке каждого стекла
        vec2 pc=vP.xy; float ix=pc.x<-200.?-384.:pc.x<0.?-200.:pc.x<200.?0.:200., ix1=pc.x<-200.?-200.:pc.x<0.?0.:pc.x<200.?200.:384.; float iy=pc.y<98.?-50.:pc.y<248.?98.:248.; float lx=pc.x-ix, rx=ix1-pc.x, ly=pc.y-iy-7.;
        float hh=(iy<0.?13.:7.)*(.7+.6*vn(vec2(pc.x*.028,iy)))+(vn(vec2(pc.x*.11,iy+3.))-.5)*3.+(iy<0.?17.:11.)*(exp(-lx/22.)*(.5+.8*h11(ix+iy*.1))+exp(-rx/20.)*(.4+.9*h11(ix+iy*.2+2.))); float s=smoothstep(1.6,-1.6,ly-hh); vec3 sc=vec3(.10,.17,.38)*(.45+.55*smoothstep(-16.,2.,ly-hh))*(.9+.2*vn(pc*.5))+cnd*.16;
        col=mix(col,sc,s); a=mix(a*.86,1.,s); a=max(a,.045);
        gl_FragColor=vec4(col*a,a); }` })); pane.position.set(0, (Y0 + Y1) / 2, ZP); pane.renderOrder = 3; group.add(pane);

  // ---------- рама ----------
  const wood = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42 }), { key: 'enamel',
    color: `float n1=fb3(vW*.07), n2=fb3(vW*.30+7.), n3=vn3(vW*1.7); float chip=smoothstep(.64,.70,n1*.42+n2*.50+.08*n3+(1.-vColor.g)*.10); float st=vn3(vW*vec3(.035,.55,.55))*.6+vn3(vW*vec3(.55,.035,.55))*.4;
      vec3 pt=vec3(.215,.320,.520)*(.78+.40*st)*(.85+.25*n2); pt=mix(pt,vec3(.13,.15,.18),smoothstep(.55,.85,vn3(vW*.022+9.))*.45); float gr=vn3(vW*vec3(.9,.07,.9)); vec3 wd=mix(vec3(.105,.062,.036),vec3(.045,.026,.016),gr); diffuseColor.rgb=mix(pt,wd,chip)*vColor.rgb;`,
    rough: 'roughnessFactor=mix(.36,.85,chip)+.10*(st-.5);', normal: 'normal=bumpN(normal,(1.-chip)*.55+st*.22);' });
  const b = new kit.Builder(), W = (x0, y0, x1, y1, z, w, d, c, k = 1) => b.add(wood, bar(x0, y0, x1, y1, z, w, d, c), null, new THREE.Color(k, k, k));
  const zf = WINDOW_Z; // коробка, створки, горбыльки
  W(-404, -66, -404, 436, zf + 8, 44, 40, 6); W(404, -66, 404, 436, zf + 8, 44, 40, 6); W(-430, 420, 430, 420, zf + 8, 44, 40, 6); W(-430, -56, 430, -56, zf + 9, 26, 44, 5);
  for (const [a, c] of [[-382, -3], [3, 382]]) { W(a + 10, -44, a + 10, 402, zf + 4, 22, 22, 4); W(c - 10, -44, c - 10, 402, zf + 4, 22, 22, 4); W(a, -37, c, -37, zf + 3.4, 28, 21, 4); W(a, 396, c, 396, zf + 3.4, 20, 21, 4); }
  W(0, -42, 0, 402, zf + 17, 15, 9, 3); // нащельник
  for (const x of [-200, 200]) W(x, -30, x, 392, zf + 2, 12, 17, 4); for (const y of [98, 248]) { W(-366, y, -18, y, zf + 1.6, 12, 16, 4); W(18, y, 366, y, zf + 1.6, 12, 16, 4); }
  const mesh = b.build(group, { cast: false })[0];
  // ручка-шпингалет: латунь отдаём в общий сборщик
  const brassParts = []; const cy = (r0, r1, h, x, y, z, rx = 0, rz = 0) => { const g = new THREE.CylinderGeometry(r0, r1, h, 20); g.rotateX(rx); g.rotateZ(rz); g.translate(x, y, z); brassParts.push(g); };
  cy(7.5, 8.5, 3, 0, 40, zf + 23, Math.PI / 2); cy(3.2, 3.6, 12, 0, 40, zf + 29, Math.PI / 2); { const lv = tube([V(0, 41, zf + 34), V(1, 33, zf + 36), V(1, 20, zf + 36), V(-1, 6, zf + 33), V(-3, 1, zf + 34)], 2.9, 24, 10); brassParts.push(lv); const s = new THREE.SphereGeometry(4.3, 16, 12); s.translate(-3, 0, zf + 34); brassParts.push(s); }

  return { group, mesh, brassParts, update(S, soft) { uSoft.value = soft ? 1 : 0; uT.value = S.time; uI.value = S.flameI; } };
}
