// Снег в воде: симуляция частиц на GPU (ping-pong). Шаг фиксирован 1/60 — из одного начала всегда один результат.
import * as THREE from 'three';
import { ADD, LAMP_EXT } from './kit.js';
import { GLOBE, rng } from './layout.js';

const QV = `out vec2 vUv; in vec3 position; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`;
const NOISE = `
uint hs(uint x){ x^=x>>16; x*=0x7feb352du; x^=x>>15; x*=0x846ca68bu; x^=x>>16; return x; }
float rnd(ivec2 id, int f, uint k){ return float(hs(uint(id.x)+hs(uint(id.y)+hs(uint(f)+k*7919u))))/4294967295.; }
vec3 abc(vec3 p,float t){ return vec3(sin(p.z+t)+cos(p.y*1.1-t*.7), sin(p.x*1.05+t*.8)+cos(p.z*.95+t*.6), sin(p.y+t*.9)+cos(p.x*1.1-t*.5)); }
const mat3 RT=mat3(.36,.48,-.8,-.8,.6,0.,.48,.64,.6);
vec3 flow(vec3 p,float t){ vec3 v=abc(p*.055,t*.5); v+=.6*(abc(RT*p*.12+3.1,t*.9)*RT); v+=.32*(abc(p.zxy*.27+1.7,t*1.6)).yzx; return v; }`;

function floatRenderable(renderer) { // на части телефонов RGBA32F не рендерится — тогда half float
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.FloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), gl = renderer.getContext();
  renderer.setRenderTarget(rt); const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; renderer.setRenderTarget(null); rt.dispose(); return ok;
}
export function createSnow(renderer, kit, quality) {
  const S = quality.snow, N = S * S; // high: 43 264 хлопьев
  const float = !!renderer.getContext().getExtension('EXT_color_buffer_float') && floatRenderable(renderer);
  const mk = () => new THREE.WebGLRenderTarget(S, S, { count: 2, type: float ? THREE.FloatType : THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
  let a = mk(), b = mk(); let step = 0, simT = 0;
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), sc = new THREE.Scene(); quad.frustumCulled = false; sc.add(quad);

  // начальное состояние: часть снега в воздухе, часть лежит
  const r = rng(2027), p0 = new Float32Array(N * 4), v0 = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) {
    let x, y, z; do { x = r() * 2 - 1; y = r() * 2 - 1; z = r() * 2 - 1; } while (x * x + y * y + z * z > 1 || y * 68 + 24 < 1);
    p0.set([x * 68, y * 68 + 24, z * 68, r() < 0.45 ? r() * 20 + 0.1 : 0], i * 4); v0.set([0, 0, 0, r()], i * 4);
  }
  const t0 = [p0, v0].map((d) => { const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; });
  const hdef = new THREE.DataTexture(new Float32Array([0, 0, 0, 1]), 1, 1, THREE.RGBAFormat, THREE.FloatType); hdef.needsUpdate = true;

  const sim = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false,
    uniforms: { tP: { value: null }, tV: { value: null }, tH: { value: hdef }, uT: { value: 0 }, uDt: { value: 1 / 60 }, uE: { value: 0 }, uAx: { value: new THREE.Vector3(0, 1, 0) }, uKick: { value: new THREE.Vector3() }, uF: { value: 0 }, uMix: { value: 0 } },
    vertexShader: `precision highp float; ${QV}`,
    fragmentShader: `precision highp float; precision highp int; precision highp sampler2D; in vec2 vUv; layout(location=0) out vec4 oP; layout(location=1) out vec4 oV;
      uniform sampler2D tP,tV,tH; uniform float uT,uDt,uE,uMix; uniform vec3 uAx,uKick; uniform int uF; ${NOISE}
      float H(vec2 xz){ return textureLod(tH, xz/${(2 * LAMP_EXT).toFixed(1)}+.5, 0.).r; }
      void main(){ ivec2 id=ivec2(gl_FragCoord.xy); vec4 P=texelFetch(tP,id,0), V=texelFetch(tV,id,0); float sd=V.w; vec3 C=vec3(0.,${GLOBE.cy}.,0.);
        float r1=rnd(id,uF,1u), r2=rnd(id,uF,2u), r3=rnd(id,uF,3u), r4=rnd(id,uF,4u);
        if((P.w>0. && P.y>H(P.xz)+.6) || r1<uMix){ float an=r2*6.2831, rr=sqrt(r3)*60.; float y0=max(0.,H(vec2(cos(an),sin(an))*rr)), y1=24.+sqrt(max(0.,66.*66.-rr*rr)); P=vec4(cos(an)*rr, mix(y0+1.,y1,r4), sin(an)*rr, 0.); } // под хлопьями сменился мир — рассыпаем их по всему объёму
        if(P.w>0.){ P.w+=uDt; V.xyz=vec3(0.);
          float lift=max(0.,uE-.12)*uDt*7.;
          if(r1<lift){ P.w=0.; P.y+=.4; V.xyz=vec3(r2-.5,r3*1.4,r4-.5)*34.*uE; }
          else if(P.w>10.+26.*sd){ float an=r2*6.2831, rr=sqrt(r3)*58.; P=vec4(cos(an)*rr, 0., sin(an)*rr, 0.); P.y=${GLOBE.cy}.+sqrt(max(0.,67.*67.-rr*rr))*(.55+.45*r4); }
        } else {
          vec3 q=P.xyz-C; float fall=mix(2.2,5.8,sd*sd)*(1.+.9*smoothstep(.02,.2,uE)*(1.-smoothstep(.2,.6,uE)));
          vec3 u=cross(uAx,q)*uE*1.9 + flow(P.xyz,uT)*(.55+17.*uE) + vec3(0.,-fall*(1.-.85*min(1.,uE*1.5)),0.) + uKick;
          u.y += uE*9.*(sd-.35);
          V.xyz+=(u-V.xyz)*(1.-exp(-uDt*(1.6+2.2*sd)));
          P.xyz+=V.xyz*uDt; q=P.xyz-C; float R=length(q);
          if(R>68.6){ vec3 n=q/R; P.xyz=C+n*68.6; float vn=dot(V.xyz,n); if(vn>0.) V.xyz-=n*vn*1.2; }
          float h=H(P.xz);
          if(P.y<h+.06){ if(P.y<h-3.){ V.xyz=(V.xyz*-.3); P.y=h+.06; P.xz*=.985; } else P.y=h+.06; if(uE<.22) { P.w=uDt; V.xyz=vec3(0.); } else V.y=abs(V.y)*.4+uE*8.*r1; }
        }
        oP=P; oV=vec4(V.xyz,sd); }`,
  });

  // ---------- отрисовка ----------
  const geo = new THREE.InstancedBufferGeometry(); const pq = new THREE.PlaneGeometry(2, 2); geo.index = pq.index; geo.setAttribute('position', pq.attributes.position); geo.instanceCount = N;
  const mat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    uniforms: { tH: { value: hdef }, tP: { value: null }, tV: { value: null }, uLampMap: kit.U.uLampMap, uSize: { value: 0.6 }, uPx: { value: 0.001 }, uFocus: { value: 40 }, uCoc: { value: 0 }, uFwP: { value: null }, uFwC: { value: null }, uAmb: { value: new THREE.Color(0.32, 0.42, 0.62) }, uTree: { value: new THREE.Vector4() }, uDim: { value: 1 }, uSh: { value: 0 }, uFrac: { value: 0.4 }, uWorldH: { value: 0 } },
    vertexShader: `precision highp float; precision highp int; precision highp sampler2D; in vec3 position; uniform mat4 modelViewMatrix, projectionMatrix; uniform sampler2D tP,tV,tH,uLampMap; uniform float uSize,uPx,uFocus,uCoc,uSh,uFrac,uWorldH; uniform vec4 uFwP[4]; uniform vec3 uFwC[4]; uniform vec3 uAmb; uniform vec4 uTree;
      out vec2 vq; out vec3 vc; out float va;
      void main(){ ivec2 id=ivec2(gl_InstanceID%${S}, gl_InstanceID/${S}); vec4 P=texelFetch(tP,id,0), V=texelFetch(tV,id,0); vec4 v=modelViewMatrix*vec4(P.xyz,1.); float d=max(.05,-v.z);
        float sz=uSize*(.55+.9*V.w*V.w); float px=d*uPx; float coc=uCoc*abs(d-uFocus)/uFocus*px; float s=sqrt(sz*sz+coc*coc); s=max(s,px*1.45);
        float al=min(1.,(sz*sz)/(s*s)*1.05); if(P.w>0.) al*=.35*smoothstep(14.,6.,P.w-10.); al*=smoothstep(.9,3.6,d); al*=smoothstep(uFrac+.03,uFrac-.03,fract(float(gl_InstanceID)*.61803399));
        vec3 L=uAmb; vec3 lm=textureLod(uLampMap, P.xz/${(2 * LAMP_EXT).toFixed(1)}+.5,0.).rgb; L+=lm*.55*exp(-max(P.y-max(0.,min(textureLod(tH, P.xz/${(2 * LAMP_EXT).toFixed(1)}+.5,0.).r,P.y))*uWorldH-5.,0.)/7.);
        for(int i=0;i<4;i++){ vec3 D=uFwP[i].xyz-P.xyz; L+=uFwC[i]*(1./(1.+dot(D,D)*.0022)); }
        { vec3 D=uTree.xyz-P.xyz; L+=vec3(1.,.62,.28)*uTree.w/(1.+dot(D,D)*.02); }
        vc=L; va=al; vq=position.xy;
        vec4 vv=projectionMatrix*modelViewMatrix*vec4(P.xyz+V.xyz*.02,1.); // вытягивание вдоль скорости
        vec2 off=position.xy*s; vec3 vel=(modelViewMatrix*vec4(V.xyz,0.)).xyz; float sp=length(vel.xy); if(sp>4.){ vec2 dr=vel.xy/sp; float st=min(1.8,sp*.011); off+=dr*dot(position.xy,dr)*s*st; va/=(1.+st*.7); }
        v.xy+=off; gl_Position=projectionMatrix*v; if(d<.3) gl_Position=vec4(2.,2.,2.,1.); }`,
    fragmentShader: `precision highp float; in vec2 vq; in vec3 vc; in float va; uniform float uDim; out vec4 o; void main(){ float r=dot(vq,vq); if(r>1.) discard; float a=smoothstep(1.,.12,r)*va*uDim; o=vec4(vc*a,a*.9); }`,
  });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 30;

  const ax = new THREE.Vector3();
  function pass(E, kick) {
    sim.uniforms.tP.value = step === 0 ? t0[0] : a.textures[0]; sim.uniforms.tV.value = step === 0 ? t0[1] : a.textures[1];
    sim.uniforms.uE.value = E; sim.uniforms.uT.value = simT; sim.uniforms.uF.value = step & 0xffff; if (kick) sim.uniforms.uKick.value.copy(kick); else sim.uniforms.uKick.value.set(0, 0, 0);
    ax.set(0.55 * Math.sin(simT * 0.9 + 1), 1, 0.5 * Math.cos(simT * 0.7)).normalize(); sim.uniforms.uAx.value.copy(ax);
    quad.material = sim; const rt = renderer.getRenderTarget(); renderer.setRenderTarget(b); renderer.render(sc, cam); renderer.setRenderTarget(rt);[a, b] = [b, a]; step++; simT += 1 / 60;
  }
  return {
    mesh, mat, sim,
    reset() { step = 0; simT = 0; },
    get step() { return step; },
    advance(E, kick, scatter = 0) { sim.uniforms.uMix.value = scatter; pass(E, kick); }, // scatter: доля хлопьев, которую рассыпать заново (смена мира в буране)
    setHeight(tex) { sim.uniforms.tH.value = tex; },
    sync() { mat.uniforms.tP.value = step === 0 ? t0[0] : a.textures[0]; mat.uniforms.tV.value = step === 0 ? t0[1] : a.textures[1]; },
  };
}
