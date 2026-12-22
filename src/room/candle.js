// Свеча: оплывший восковой столбик, просвечивающий у пламени, лужица, фитиль, латунное блюдце с ручкой; объёмное пламя и ореол.
import { THREE, lathe, Profile, patch, tube, V, f, GN } from './common.js';
import { CANDLE, FLAME, SILL_Y, rng, smooth } from '../layout.js';

export function createCandle({ quality, kit }) {
  const group = new THREE.Group(), top = CANDLE.topY, R = CANDLE.r, y0 = SILL_Y + 5, uI = { value: 1 }, uT = { value: 0 }, uLean = { value: new THREE.Vector2() }; const r = rng(31), hd = quality.detail > 0.9;
  // потёки: угол, ширина, докуда стёк, толщина
  const drips = Array.from({ length: 13 }, (_, i) => ({ a: i / 13 * 6.283 + (r() - 0.5) * 0.35, w: 0.10 + r() * 0.10, y: top - 17 - r() ** 1.2 * 50, h: 1.5 + r() * 2.1 })); drips[2].y = y0 + 4; drips[2].h = 3.0; drips[9].y = y0 + 9; drips[9].h = 2.7; drips[12].y = y0 + 2;
  const rimY = (a) => top + 0.9 * Math.sin(a * 2 + 1) + 0.7 * Math.sin(a * 3 + 2.4) - 2.6 * Math.exp(-(((a - drips[2].a + 9.42) % 6.283 - 3.1416) ** 2) / 0.09);
  const pr = new Profile(); pr.to(R + 1.4, y0).to(R + 0.7, y0 + 2.5); for (let i = 1; i <= 34; i++) pr.to(R, y0 + 2.5 + (top - 4 - y0 - 2.5) * i / 34); // бок
  const lip = [[R - 0.1, -2.6], [R - 0.7, -1.0], [R - 1.8, -0.1], [R - 3.0, -0.4], [R - 3.9, -1.7], [R - 4.8, -2.9], [R - 6.4, -3.5], [8, -3.7], [4, -3.75], [0.01, -3.75]]; const nb = pr.p.length; for (const [q, h] of lip) pr.to(q, top + h);
  const g = lathe(pr.p, hd ? 92 : 64, (a, rr, y) => {
    let q = rr, yy = y, hh = 0; const k = smooth(top - 9, top, y); if (rr > R - 4) yy += (rimY(a) - top) * k; else yy += 0;
    const kr = smooth(R - 4.2, R - 0.6, rr) * (y > top - 6 && rr < R - 0.05 ? 0.85 : 1); if (kr > 0) { let h = 0; for (const d of drips) { const da = ((a - d.a + 9.4248) % 6.2832) - 3.1416, w = d.w * (1 + 0.5 * Math.exp(-(((y - d.y - 2) / 4) ** 2))); const e = Math.exp(-(da * da) / (w * w)); const on = smooth(d.y - 3.2, d.y + 1.5, y); h = Math.max(h, e * d.h * on * (0.75 + 0.75 * Math.exp(-(((y - d.y - 2.2) / 3.4) ** 2)))); } hh = h; h *= 1 - 0.55 * smooth(top - 5, top + 0.5, y); q += (h + 0.35 * Math.sin(a * 5 + y * 0.11) * 0.6 + 0.25 * Math.sin(y * 0.21 + a * 2)) * kr; }
    return [q, yy, hh / 4]; // u хранит толщину потёка — для света и тени
  });
  const wax = patch(new THREE.MeshStandardMaterial({ color: new THREE.Color(0.74, 0.68, 0.64), roughness: 0.42 }), { key: 'wax',
    pars: 'uniform float uI;', color: 'float wn=fb3(vW*.18); diffuseColor.rgb*=(.86+.26*wn)*mix(.80,1.22,smoothstep(.02,.55,vU.x));', rough: `float inr=length(vO.xz); roughnessFactor=mix(roughnessFactor,.08,smoothstep(${f(R - 4.6)},${f(R - 6)},inr)*step(${f(top - 6)},vO.y)); roughnessFactor+=.12*(wn-.5);`, normal: 'normal=bumpN(normal,fb3(vW*.35)*.7);',
    // просвечивание: у пламени воск светится медовым, книзу гаснет в красновато-коричневый
    emissive: `float dp=${f(top)}-vO.y; float sp=length(vO.xz)/${f(R)}; float th=1.+.25*(wn-.5); vec3 sss=vec3(1.,.60,.26)*1.05*exp(-max(dp,0.)/7.)*th+vec3(1.,.35,.09)*.42*exp(-max(dp,0.)/15.)*th+vec3(.95,.30,.10)*.12*exp(-max(dp,0.)/44.); float inside=smoothstep(.86,.70,sp)*step(${f(top - 6)},vO.y); sss=mix(sss,vec3(1.,.66,.30)*1.25*(1.-.45*sp),inside); float fr=sq(1.-abs(dot(normalize(vViewPosition),normal))); totalEmissiveRadiance+=sss*uI*(.72+.40*fr)*mix(mix(.80,1.32,smoothstep(.02,.6,vU.x)),1.,inside);`,
    post: 'reflectedLight.directDiffuse=min(reflectedLight.directDiffuse,vec3(.09,.055,.024))*smoothstep(12.,3.,dp); reflectedLight.indirectDiffuse*=.85; reflectedLight.directSpecular=min(reflectedLight.directSpecular,vec3(1.6,1.,.5));' }, { uI });
  const body = new THREE.Mesh(g, wax); body.position.set(CANDLE.x, 0, CANDLE.z); body.receiveShadow = false; body.castShadow = false; group.add(body);

  // фитиль и крупинки нагара
  const dark = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), { key: 'wick', post: 'reflectedLight.directDiffuse=min(reflectedLight.directDiffuse,vec3(.02)); reflectedLight.directSpecular*=0.; float em=smoothstep(26.,28.2,vW.y); reflectedLight.directDiffuse+=vec3(3.2,.75,.10)*em;' }), b = new kit.Builder(); b.add(dark, tube([V(0, 13.5, 0), V(0.3, 18, 0.1), V(0.2, 23, 0), V(1.0, 27.6, 0.4)], 0.85, 18, 7), { x: CANDLE.x, z: CANDLE.z }, 0x1a120e); for (const [x, z] of [[4, 2], [-3, 4.5], [2, -5]]) b.sphere(dark, 0.5, { x: CANDLE.x + x, y: top - 3.6, z: CANDLE.z + z }, 0x120a06, 6, 4); b.build(group, { cast: false });

  // латунное блюдце с кольцом-ручкой — геометрия уходит в общий латунный меш
  const s0 = SILL_Y, sp = new Profile().to(0.01, s0 + 0.2).to(24, s0 + 0.2).arc(24, s0 + 1.2, 1, -90, 0, 3).to(27, s0 + 2.6).to(33.5, s0 + 5.2).arc(35.6, s0 + 7.4, 1.5, -60, 150, 8).to(32.6, s0 + 6.8).to(26, s0 + 3.7).to(21.5, s0 + 3.2).arc(21.0, s0 + 4.6, 1.4, -80, 90, 5).arc(19.8, s0 + 6.4, 0.8, 20, 180, 5).to(18.6, s0 + 5).to(0.01, s0 + 5); const dish = lathe(sp.p, hd ? 80 : 48); dish.translate(CANDLE.x, 0, CANDLE.z);
  const ang = 2.55, hx = CANDLE.x + Math.sin(ang + 3.14159) * 45, hz = CANDLE.z + Math.cos(ang + 3.14159) * 45; const ring = []; for (let i = 0; i < 20; i++) { const a = i / 20 * 6.2832; const dirx = Math.sin(ang + 3.14159), dirz = Math.cos(ang + 3.14159); const u = Math.cos(a) * 9.2, v = Math.sin(a) * 8.4; ring.push(V(hx + dirx * u, s0 + 11.5 + v, hz + dirz * u)); }
  const brassParts = [dish, tube(ring, 1.75, 40, 9, true), tube([V(hx - Math.sin(ang + 3.14159) * 9.5, s0 + 7.4, hz - Math.cos(ang + 3.14159) * 9.5), V(hx - Math.sin(ang + 3.14159) * 5, s0 + 4.6, hz - Math.cos(ang + 3.14159) * 5), V(hx + 0, s0 + 3.2, hz)], 1.5, 10, 8)];

  // ---------- пламя: объёмная капля, проинтегрированная вдоль луча, и ореол в одном квадрате ----------
  const FB = CANDLE.flameY - 8, FH = 33, HALO = 150;
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { uI, uT, uLean }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `varying vec3 vP; void main(){ vec3 c=vec3(${f(FLAME.x)},${f(FLAME.y)},${f(FLAME.z)}); vec3 F=normalize(cameraPosition-c), R=normalize(cross(vec3(0.,1.,0.),F)), U=cross(F,R); vP=c+(R*position.x+U*position.y)*${f(HALO, 1)}; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`,
    fragmentShader: `varying vec3 vP; uniform float uI,uT; uniform vec2 uLean; ${GN}
      float rad(float h){ return 6.5*pow(clamp(h,0.,1.)+.012,.42)*pow(max(1.-h,0.),.78)*(1.+.35*exp(-sq((h-.26)/.2))); }
      void main(){ vec3 c=vec3(${f(FLAME.x)},${f(FLAME.y)},${f(FLAME.z)}), ro=cameraPosition, rd=normalize(vP-ro); vec3 q=c-ro; float tc=dot(q,rd); vec3 m=ro+rd*tc-c; vec3 e=m; e.y*=.8; float r=length(e);
        vec3 col=vec3(1.,.47,.14)*(.30*exp(-r/7.5)+.060*exp(-r/26.)+.0125*exp(-r/62.))*smoothstep(${f(HALO, 1)},${f(HALO * 0.55)},r)*uI; float cov=0.;
        if(abs(m.y)<24.&&length(m.xz)<14.){ float fx=.55*sin(uT*7.3)+.45*sin(uT*11.9+1.), fz=.5*sin(uT*8.7+2.); vec3 em=vec3(0.); const int N=18; float ts=16./float(N); float hgt=${f(FH)}*(1.+.05*sin(uT*6.1)+.06*(uI-1.)*4.);
          for(int i=0;i<N;i++){ vec3 p=m+rd*(float(i)+.5-float(N)*.5)*ts; float y=p.y+c.y-${f(FB)}; float h=y/hgt; if(h<0.||h>1.) continue; float k=h*h; vec2 o=vec2(.6,.25)+vec2(uLean.x*13.,uLean.y*13.)*k+vec2(fx,fz)*k*(.55+.9*h)*sin(h*4.-uT*3.)*.9; float R=rad(h); float d=length(p.xz-o)/max(R,.05);
            float body=smoothstep(1.05,.30,d); float core=exp(-d*d*3.2); float dark=exp(-sq((h-.20)/.09))*exp(-d*d*2.2); float up=smoothstep(.13,.36,h);
            vec3 b1=mix(vec3(1.,.40,.08),vec3(1.,.70,.30),core)*(.18+1.10*core)*up*(1.-.35*smoothstep(.72,1.,h)); b1*=1.-.72*dark; em+=b1*body*.80; cov+=body*up*.16;
            em+=vec3(.55,.20,.05)*body*.10*(1.-up); em+=vec3(.06,.15,.80)*.06*exp(-sq((d-.82)/.30))*smoothstep(.30,.10,h)*smoothstep(.06,.12,h); }
          col+=em*ts*uI; }
        gl_FragColor=vec4(min(col,vec3(9.)),clamp(cov,0.,.92)); }` })); fl.frustumCulled = false; fl.renderOrder = 12; fl.layers.set(1); group.add(fl);
  // невидимая капля пишет глубину, чтобы размытие не принимало пламя за окно
  const drop = new Profile(); drop.to(0.01, FB + FH * 0.14); for (let i = 0; i <= 12; i++) { const h = 0.15 + 0.80 * i / 12; drop.to(6.5 * h ** 0.42 * (1 - h) ** 0.78 * (1 + 0.35 * Math.exp(-(((h - 0.26) / 0.2) ** 2))) * 0.62, FB + FH * h); }
  const dg = lathe(drop.p, 12); dg.translate(0.5, -CANDLE.flameY, 0.2); const dp = new THREE.Mesh(dg, new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true, depthWrite: true })); dp.position.set(FLAME.x, CANDLE.flameY, FLAME.z); dp.renderOrder = 13; dp.layers.set(1); group.add(dp);
  return { group, brassParts, update(S) { uI.value = S.flameI; uT.value = S.time; uLean.value.copy(S.flameLean); dp.rotation.set(S.flameLean.y * 0.45, 0, -S.flameLean.x * 0.45); } };
}
