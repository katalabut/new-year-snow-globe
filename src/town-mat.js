// Материалы города: единый материал «ремесленной миниатюры» (кирпич, камень, доски, черепица, ковка), снег с брусчаткой, живые окна, дым.
import * as THREE from 'three';
import { SQUARE } from './layout.js';

const HELP = `
  vec3 gBumpN(vec3 n, vec3 p, float h){ vec3 sx=dFdx(p), sy=dFdy(p); vec3 r1=cross(sy,n), r2=cross(n,sx); float d=dot(sx,r1); vec3 g=sign(d)*(dFdx(h)*r1+dFdy(h)*r2); return normalize(abs(d)*n-g); }`;

// ---------- единый материал построек ----------
export function buildingMat(kit, { tower = false, flood = null } = {}) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0, vertexColors: true }); if (tower) m.defines = { ...m.defines, TOWER: 1 };
  m.onBeforeCompile = (s) => {
    if (flood) s.uniforms.uFlood = flood;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 ext; varying vec4 vExt;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vExt = ext;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vExt; uniform float uFlood; ${HELP}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float gB=0., gK=vExt.z; vec2 q=vExt.xy; float fw=max(max(abs(dFdx(q.x))+abs(dFdy(q.x)),abs(dFdx(q.y))+abs(dFdy(q.y))),1e-4);
        if(gK<.5){}
        else if(gK<1.5){ // штукатурка: пятна и потёки
          float n=kn3(vec3(q*.9,vExt.w*9.)), k=kn3(vec3(q*7.,3.)); diffuseColor.rgb*=.84+.30*n; diffuseColor.rgb*=mix(vec3(1.),vec3(.74,.68,.62),smoothstep(.60,.85,kn3(vec3(q.x*1.6,q.y*.35,vExt.w*5.)))*.6); gB=(k*.010+n*.03)*smoothstep(.2,.03,fw); }
        else if(gK<2.5){ // кирпич ручной формовки
          vec2 z=vec2(.50,.19); float row=floor(q.y/z.y), xo=q.x/z.x+.5*mod(row,2.)+.1*kh13(vec3(row,3.,1.)); vec2 id=vec2(floor(xo),row), f=vec2(fract(xo),fract(q.y/z.y)); vec2 e=min(f,1.-f)*z; float j=smoothstep(.006,.024+fw*.7,min(e.x,e.y)), near=smoothstep(.22,.07,fw), h=kh13(vec3(id,1.)); float big=kn3(vec3(q*.35,8.));
          vec3 b=diffuseColor.rgb*(.66+.62*h)*(.82+.36*big); b=mix(b,b*vec3(.62,.50,.48),step(.84,kh13(vec3(id,5.)))); b=mix(b,vec3(dot(b,vec3(.33)))*vec3(1.18,1.04,.92),step(.90,kh13(vec3(id,9.)))*.7);
          diffuseColor.rgb=mix(diffuseColor.rgb*(.80+.3*big),mix(vec3(.30,.27,.25),b,j),near); gB=j*.022*near; }
        else if(gK<3.5){ // тёсаный камень
          float row=floor(q.y/.56), rh=kh13(vec3(row,2.,vExt.w)); float bw=mix(.85,1.35,rh), xo=q.x/bw+rh*7.; vec2 id=vec2(floor(xo),row), f=vec2(fract(xo),fract(q.y/.56)); vec2 e=min(f,1.-f)*vec2(bw,.56); float n=kn3(vec3(q*3.2,vExt.w*3.)); float j=smoothstep(.008,.05+fw*.7,min(e.x,e.y)+(n-.5)*.03), near=smoothstep(.4,.10,fw), h=kh13(vec3(id,1.));
          vec3 b=diffuseColor.rgb*(.72+.46*h)*(.86+.28*n); b=mix(b,b*vec3(1.08,.97,.86),kh13(vec3(id,6.))); diffuseColor.rgb=mix(diffuseColor.rgb*.9,mix(diffuseColor.rgb*.36,b,j),near); gB=(j*.05+n*.018)*near; }
        else if(gK<4.5){ // брус: волокно вдоль u
          float n=kn3(vec3(q.x*1.1,q.y*16.,vExt.w*30.)), k=kn3(vec3(q.x*.6,q.y*4.,vExt.w*11.)); diffuseColor.rgb*=(.66+.44*n+.28*k)*(.86+.3*vExt.w); gB=n*.012*smoothstep(.12,.03,fw); }
        else if(gK<5.5){ // черепица «рыбья чешуя»
          vec2 z=vec2(.36,.30); float row=floor(q.y/z.y), xo=q.x/z.x+.5*mod(row,2.); vec2 id=vec2(floor(xo),row), f=vec2(fract(xo)-.5,fract(q.y/z.y)); float c=f.y-(.34-.34*sqrt(max(0.,1.-f.x*f.x*3.6))); float near=smoothstep(.2,.08,fw), e=smoothstep(0.,.12,c); diffuseColor.rgb*=mix(.85,(.6+.62*kh13(vec3(id,1.)))*mix(.42,1.,e),near); gB=(e*.03-f.y*.02)*near; }
        else if(gK<7.5){}
        else if(gK<8.5){ // дощатая обшивка: доски вдоль v
          float xo=q.x/.24; float id=floor(xo), f=fract(xo); float e=min(f,1.-f)*.24, near=smoothstep(.14,.04,fw), n=kn3(vec3(q.x*14.,q.y*1.1,id)); float j=smoothstep(.004,.018+fw*.6,e); diffuseColor.rgb*=mix(.8,(.62+.5*n)*(.78+.42*kh13(vec3(id,2.,vExt.w)))*mix(.35,1.,j),near); gB=(j*.02+n*.006)*near; }
        else if(gK<9.5){ diffuseColor.rgb*=.8; }
        else { float n=kn3(vWPos*9.), k=kn3(vWPos*3.1); diffuseColor.rgb*=.45+.9*n*k*2.; gB=n*.05*smoothstep(.12,.03,fw); }`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        if(gK>5.5&&gK<6.5){ metalnessFactor=.55; roughnessFactor=.46; } else if(gK>6.5&&gK<7.5){ metalnessFactor=.62; roughnessFactor=.28; } else if(gK>8.5&&gK<9.5){ roughnessFactor=.10; } else if(gK>4.5&&gK<5.5){ roughnessFactor=.62; }`)
      .replace('#include <normal_fragment_maps>', `vec3 gN0=inverseTransformDirection(normal,viewMatrix); if(gB!=0.) normal=gBumpN(normal,-vViewPosition,gB);
        vec3 gPre=diffuseColor.rgb; float gPR=roughnessFactor, gPM=metalnessFactor;
        #include <normal_fragment_maps>
        { float a=smoothstep(.42,.72,gN0.y+(kn3(vWPos*1.7)-.5)*.35); if(gK>4.5&&gK<5.5) a*=smoothstep(.50,.72,kn3(vWPos*1.1)+.12*kn3(vWPos*5.)); if(gK>8.5&&gK<9.5) a=0.; if(gK>9.5) a*=.22; kSnowAmt=a; diffuseColor.rgb=mix(gPre,vec3(.84,.89,.97),a); roughnessFactor=mix(gPR,.88,a); metalnessFactor=gPM*(1.-a); }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        if(gK>8.5&&gK<9.5){ float fr=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.); reflectedLight.indirectDiffuse+=vec3(.10,.17,.30)*fr+vec3(.03,.045,.07); }
        #ifdef TOWER
        { // тёплая заливающая подсветка с карнизов: два прожектора на каждую грань
          float y=vWPos.y, L=0.; vec2 u2=vec2(vExt.x-2.3,vExt.x+2.3); float pool=.42+.75*(exp(-u2.x*u2.x/2.2)+exp(-u2.y*u2.y/2.2));
          L+=step(9.3,y)*(exp(-max(y-9.6,0.)/5.4)*.80+exp(-max(24.6-y,0.)/4.6)*.42)*step(y,25.3); L+=step(25.2,y)*exp(-max(y-25.4,0.)/6.5)*.95*step(y,36.4); L+=smoothstep(35.6,36.0,y)*exp(-max(y-36.2,0.)/4.6)*1.25;
          float nl=.30+.70*clamp(1.-kN.y*.9,0.,1.2)*.8; vec2 toC=vWPos.xz-vec2(13.,-38.); reflectedLight.indirectDiffuse+=L*pool*nl*uFlood*vec3(1.05,.56,.21)*diffuseColor.rgb; }
        #endif`);
  };
  return kit.patch(m, { snow: 1, grain: 0.08 });
}

// ---------- пышный снег на крышах и ветках: мягкие комочки, голубые тени в складках ----------
export function snowMat(kit) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.86, metalness: 0, vertexColors: true }); m.color.setRGB(0.86, 0.9, 0.97);
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n ${HELP}`).replace('#include <normal_fragment_maps>', `{ float gw=length(fwidth(vWPos)); if(gw<.30) normal=gBumpN(normal,-vViewPosition,kn3(vWPos*1.7)*.15*smoothstep(.30,.08,gw)+kn3(vWPos*4.9)*.042*smoothstep(.09,.03,gw)+kn3(vWPos*15.)*.010*smoothstep(.030,.010,gw)); }
        #include <normal_fragment_maps>`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        { float fr=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.5); reflectedLight.indirectDiffuse+=vec3(.030,.055,.110)*fr*(.6+.4*kN.y); }`);
  };
  return kit.patch(m, { isSnow: true, grain: 0.05 });
}

// ---------- земля: снег, следы, колеи, брусчатка ----------
export function groundMat(kit, tex) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.86, metalness: 0, vertexColors: true }); m.color.setRGB(0.86, 0.9, 0.97); const U = { uG: { value: tex }, uGT: { value: 1 / tex.image.width } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D uG; uniform float uGT; ${HELP}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 gq=vWPos.xz, guv=gq/132.+.5; vec4 tg=texture2D(uG,guv); float gD=length(uCamW-vWPos);
        float gn=kn3(vec3(gq*.9,1.))*.55+kn3(vec3(gq*4.3,2.))*.45, gP=smoothstep(.36,.60,tg.g+(gn-.5)*.62), gB=0., gJ=0.;
        if(gP>.01){ vec2 cp=gq*2.55, ci=floor(cp), cf=fract(cp); float f1=9., f2=9.; vec2 id=vec2(0.); // булыжник — ячейки Вороного
          for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(float(x),float(y)), w=ci+g; vec2 o=vec2(kh13(vec3(w,1.)),kh13(vec3(w,2.)))*.62+.19; float d=length(g+o-cf); if(d<f1){ f2=f1; f1=d; id=w; } else if(d<f2) f2=d; }
          float near=smoothstep(60.,22.,gD), h=kh13(vec3(id,4.)); gJ=smoothstep(.05,.24,f2-f1); float dust=smoothstep(.40,.74,gn+.12*h); vec3 st=mix(vec3(.150,.140,.145),vec3(.330,.270,.225),h)*(.75+.5*kn3(vec3(gq*9.,h*7.)));
          float open=mix(.62,gJ,near)*(1.-dust*.75); gB=gJ*(1.-f1*.7)*.075*gP*near; diffuseColor.rgb=mix(diffuseColor.rgb*mix(1.,.90,tg.g),st,gP*open); gJ=gP*open; }
        diffuseColor.rgb*=mix(vec3(1.),vec3(.80,.82,.88),clamp((.5-tg.r)*1.6,0.,.55));`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n roughnessFactor=mix(roughnessFactor,.40,gJ);')
      .replace('#include <normal_fragment_maps>', `{ float e=uGT*1.2, k=smoothstep(75.,14.,gD); float hx=texture2D(uG,guv+vec2(e,0.)).r-texture2D(uG,guv-vec2(e,0.)).r, hz=texture2D(uG,guv+vec2(0.,e)).r-texture2D(uG,guv-vec2(0.,e)).r;
          float gw=length(fwidth(gq)); float r=kn3(vec3(gq*vec2(1.3,2.0),5.))*.13*smoothstep(.34,.10,gw)+kn3(vec3(gq*vec2(4.,5.6),6.))*.034*smoothstep(.10,.03,gw); if(gw<.34) normal=gBumpN(normal,-vViewPosition,gB*smoothstep(.16,.05,gw)+r*(1.-gJ)); normal=normalize(normal+(viewMatrix*vec4(-hx,0.,-hz,0.)).xyz*2.6*k); }
        #include <normal_fragment_maps>
        kSnowAmt=1.-gJ;`);
  };
  return kit.patch(m, { isSnow: true, grain: 0.05 });
}

// ---------- окна ----------
export function windowMat(kit, atlas) {
  return new THREE.ShaderMaterial({
    uniforms: { tA: { value: atlas }, uTime: kit.U.uTime, uCamW: kit.U.uCamW, uFogD: kit.U.uFogD, uFogCol: kit.U.uFogCol, uGain: { value: 3.1 }, uFw: { value: new THREE.Color(0, 0, 0) } },
    vertexShader: `attribute vec4 aR,aF,aK; varying vec2 q; varying vec4 vR,vF,vK; varying vec3 vV,vP; uniform vec3 uCamW;
      void main(){ q=uv; vR=aR; vF=aF; vK=aK; vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vec3 v=uCamW-w.xyz, n=normalize(normal), t=normalize(cross(vec3(0.,1.,0.),n)); vV=vec3(dot(v,t),dot(v,cross(n,t)),dot(v,n)); gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `varying vec2 q; varying vec4 vR,vF,vK; varying vec3 vV,vP; uniform sampler2D tA; uniform float uTime,uGain,uFogD; uniform vec3 uCamW,uFogCol,uFw;
      float h2(vec2 p){ vec3 r=fract(vec3(p.xyx)*.1031); r+=dot(r,r.yzx+33.33); return fract((r.x+r.y)*r.z); } float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
      void main(){ vec3 v=normalize(vV); vec2 par=v.xy/max(v.z,.3); vec2 b=.5+(q-.5)*(1.-.30*vK.z)-par*.15*vK.z; b=clamp(b,vec2(.015),vec2(.985));
        vec3 c=texture2D(tA,mix(vR.xy,vR.zw,b)).rgb; if(vF.z>0.){ vec4 f=texture2D(tA,mix(vF.xy,vF.zw,clamp(q,.015,.985))); c=mix(c,f.rgb,f.a); }
        float ph=fract(vK.x*91.7+vP.x*.37+vP.z*.61)*50.; float fl=1.+vK.y*(.16*sin(uTime*7.3+ph)*sin(uTime*4.1+ph*2.)+.10*sin(uTime*13.7+ph)); c*=vK.x*fl*uGain;
        vec2 e=min(q,1.-q); float d=min(e.x,e.y)+min(e.x+e.y,.5)*.25, fr=smoothstep(.20,.02,d+(n2(q*9.+ph)-.5)*.16)*vK.w; c=mix(c,c*.55+vec3(.17,.18,.22)*(.4+vK.x),fr*.75); // иней по углам
        float F=pow(1.-clamp(v.z,0.,1.),3.); c+=vK.w*(F*vec3(.10,.16,.30)*.8+vec3(.006,.010,.022)+uFw*(.012+.10*F));
        float fd=length(uCamW-vP), fg=1.-exp(-fd*uFogD); fg*=mix(1.,.35,smoothstep(0.,45.,vP.y)); gl_FragColor=vec4(mix(c,uFogCol,fg),1.); }`,
  });
}

// ---------- дым из труб: частица k живёт по замкнутой формуле ----------
export function smokeMesh(kit, sources, per) {
  const n = sources.length * per, g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(2, 2); g.index = q.index; g.setAttribute('position', q.attributes.position); const a = new Float32Array(n * 4), b = new Float32Array(n * 4); let k = 0;
  sources.forEach((s, j) => { for (let i = 0; i < per; i++, k++) { a.set([s.x, s.y, s.z, s.k ?? 1], k * 4); b.set([i / per, j * 7.13 + i * 1.77, 8.5 + (j % 3) * 1.3, j], k * 4); } }); g.setAttribute('aA', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(b, 4)); g.instanceCount = n;
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: kit.U.uTime, uFw: { value: new THREE.Color(0, 0, 0) } },
    vertexShader: `attribute vec4 aA,aB; uniform float uTime; varying vec2 q; varying float vA,vS,vL;
      void main(){ float cyc=uTime/aB.z+aB.x, a=fract(cyc), id=floor(cyc)+aB.y*3.; q=position.xy; vS=fract(sin(id*12.9898)*43758.5453)*20.; vL=a;
        float r=a*(1.+.25*sin(id*2.3)); vec3 p=aA.xyz+vec3(r*r*3.4+.35*sin(a*5.+id)*a, 5.6*a*(1.-.28*a), r*r*1.1+.35*cos(a*4.3+id*1.7)*a); vA=smoothstep(0.,.10,a)*pow(1.-a,1.6)*.50*aA.w;
        vec4 v=viewMatrix*vec4(p,1.); float R=mix(.22,1.55,pow(a,.75))*(.85+.3*sin(id*4.1)), an=id*2.1+a*1.2; v.xy+=mat2(cos(an),-sin(an),sin(an),cos(an))*position.xy*R; gl_Position=projectionMatrix*v; }`,
    fragmentShader: `varying vec2 q; varying float vA,vS,vL; uniform vec3 uFw; float h2(vec2 p){ vec3 r=fract(vec3(p.xyx)*.1031); r+=dot(r,r.yzx+33.33); return fract((r.x+r.y)*r.z); } float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
      void main(){ float r=length(q); float n=n2(q*1.7+vS)*.62+n2(q*4.1+vS*1.7)*.38; float a=smoothstep(1.,.15,r+(n-.5)*.95)*vA; if(a<.004) discard; vec3 c=mix(vec3(.36,.27,.22),vec3(.20,.25,.38),smoothstep(0.,.35,vL))*(.75+.6*n)+uFw*.10; gl_FragColor=vec4(c,a); }` });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 12; mesh.userData.noSnow = true; return mesh;
}

export const SQ = SQUARE;
