// Кадр: город внутри шара -> комната -> стекло с водой (аналитическая оптика) -> глубина резкости -> свечение -> плёнка.
import * as THREE from 'three';
import { GLOBE, FLAME, SILL_Y, WINDOW_Z, clamp, smooth } from './layout.js';

const VS = `precision highp float; in vec3 position; out vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`;
const HEAD = `precision highp float; precision highp int; precision highp sampler2D; precision highp samplerCube; in vec2 vUv; out vec4 o;`;
const NOISE = `float h13(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z); }`;
const f1 = (x) => Number(x).toFixed(4);

const GLASS = (Q) => `${HEAD}
uniform sampler2D tRoom,tRoomD,tIn,tInD; uniform samplerCube tEnv; uniform mat4 uInvVP,uVP,uInInvP,uRoomInvP; uniform vec3 uCam; uniform mat3 uGR; uniform vec3 uGt;
uniform float uBend,uInside,uTime,uMilk,uRefl,uSwirl,uPx,uWorld,uSkyGlow,uPassage,uSkyT; uniform mat3 uSkyR; uniform vec3 uSkyP; uniform vec3 uFlame; uniform float uFlameI; uniform vec2 uFlameLean; uniform vec4 uFwP[4]; uniform vec3 uFwC[4]; uniform vec3 uMilkCol;
${NOISE}
const vec3 C=vec3(0.,${f1(GLOBE.cy)},0.); const float RO=${f1(GLOBE.ro)}, RI=${f1(GLOBE.ri)};
float vdist(sampler2D t, mat4 invP, vec2 uv){ float z=textureLod(t,uv,0.).r; vec4 v=invP*vec4(uv*2.-1.,z*2.-1.,1.); return z>=1.?1e5:length(v.xyz/v.w); }
vec2 sph(vec3 ro, vec3 rd, float R){ vec3 q=ro-C; float b=dot(q,rd), c=dot(q,q)-R*R, d=b*b-c; if(d<0.) return vec2(1e9,-1e9); d=sqrt(d); return vec2(-b-d,-b+d); }
// пламя свечи считаем аналитически — точный параллакс и живое мерцание во всех отражениях
vec3 flame(vec3 p, vec3 d, float blur){ vec3 q=p-uFlame; q.y*=.42; vec3 e=vec3(d.x,d.y*.42,d.z); float t=-dot(q,e)/dot(e,e); if(t<0.) return vec3(0.); vec3 w=q+e*t; w.xz-=uFlameLean*(w.y*.3); float r2=dot(w,w); float k=1./(1.+blur*.04);
  return uFlameI*(vec3(1.,.72,.34)*9.*k*exp(-r2/(5.2*(1.+blur))) + vec3(1.,.42,.12)*.55*exp(-r2/90.) + vec3(1.,.38,.1)*.05/(1.+r2*.0016)); }
vec3 env(vec3 p, vec3 d, float lod){ vec3 pw=uGR*p+uGt, dw=normalize(uGR*d); vec3 inv=1./(dw+vec3(1e-5)); vec3 t1=(vec3(-430.,${f1(SILL_Y)},${f1(WINDOW_Z)})-pw)*inv, t2=(vec3(430.,430.,640.)-pw)*inv; vec3 tm=max(t1,t2); float t=min(tm.x,min(tm.y,tm.z));
  return textureLod(tEnv, pw+dw*t-C, lod).rgb + flame(pw,dw,lod*lod*2.); }
// мягкий блик окна из глубины комнаты: четыре стекла с переплётом, на шаре он изгибается вместе с поверхностью
vec3 panes(vec3 d){ const vec3 f=normalize(vec3(-.62,.50,.60)); vec3 u=normalize(cross(vec3(0.,1.,0.),f)), v=cross(f,u); float z=dot(d,f); if(z<.2) return vec3(0.); vec2 p=vec2(dot(d,u),dot(d,v))/z; vec2 a=abs(p/vec2(.30,.40)); float w=smoothstep(1.,.90,a.x)*smoothstep(1.,.92,a.y)*smoothstep(.045,.10,a.x)*smoothstep(.035,.08,a.y); return vec3(.62,.80,1.10)*w*(.75+.5*p.y); }
float fres(float c, float f0){ return f0+(1.-f0)*pow(clamp(1.-c,0.,1.),5.); }
// ночное небо внутри шара: синяя глубина, звёзды, тёплая дымка у горизонта; в мире обсерватории — Млечный Путь и слабое свечение воздуха над горами.
// uSkyR — поворот неба вокруг полюса, uSkyP — сдвиг от наклона телефона (чем дальше слой, тем больше едет за взглядом; normalize держит его на сфере, иначе звёзды при наклоне мигают), uSkyT — время, 0…1 за 64 с
vec3 nightSky(vec3 v){ vec3 d=uSkyR*v;
  float h=clamp(v.y,-.2,1.); vec3 c=mix(vec3(.022,.056,.128),vec3(.0035,.0095,.034),smoothstep(-.02,.8,h)); c+=vec3(.050,.028,.013)*uSkyGlow*exp(-max(h,0.)*11.);
  if(uWorld>.001){ vec3 e=normalize(d-uSkyP), ax=normalize(vec3(.62,.42,.30)); float b=dot(e,ax)+.05*sin(e.x*5.); float band=exp(-b*b*22.); float dust=n3(e*5.+3.)*.6+n3(e*13.)*.4; float ds=smoothstep(.35,.75,dust+exp(-b*b*160.)*.28);
    vec3 mw=(vec3(.115,.125,.21)*band*(.35+.9*n3(e*8.+9.))+vec3(.20,.135,.10)*exp(-b*b*60.)*.75)*(1.-.75*ds*exp(-b*b*90.)); c=mix(c,c*.62+mw*1.25,uWorld);
    float a=uSkyT*6.2832, w=n3(vec3(v.x*3.2+cos(a)*.7,v.y*9.-sin(a)*.5,v.z*3.2+sin(a)*.7)); c+=uWorld*(vec3(.007,.013,.021)*exp(-pow((h-.17-.07*w)*9.,2.))+vec3(.034,.016,.011)*exp(-max(h,0.)*14.))*(.25+1.2*w);
    vec3 g=e*150.; vec3 i=floor(g); float s=h13(i+7.); if(s>.965-.05*band){ vec3 f=fract(g)-.5; c+=uWorld*vec3(.8,.88,1.)*smoothstep(.3,.0,length(f))*(.25+h13(i+2.))*.55; } }
  for(int k=0;k<2;k++){ vec3 g=normalize(d-uSkyP*(k==0?.2:.55))*(k==0?34.:70.); vec3 i=floor(g); float s=h13(i+float(k)*11.); if(s>.93){ vec3 f=fract(g)-.5-(vec3(h13(i+1.),h13(i+2.),h13(i+3.))-.5)*.5; float m=h13(i+6.), tw=.7+.3*sin(6.2832*(uSkyT*floor(15.+31.*h13(i+4.))+s*31.));
    c+=mix(vec3(1.,.82,.6),vec3(.65,.8,1.),h13(i+5.))*exp(-dot(f,f)*(k==0?210.:120.))*tw*(k==0?1.5:.7)*(.35+.65*uWorld+.2)*mix(1.,.5+2.*m*m*m,uWorld)*smoothstep(-.02,.2,v.y); } }
  return c; }
// фон для луча, уходящего из воды через заднюю стенку
vec3 behind(vec3 p, vec3 d){
  vec2 h=sph(p,d,RI); vec3 q=p+d*max(h.y,0.), n=(q-C)/RI; vec3 outc=vec3(0.);
  float ig=mix(1.,1.33/1.5,uBend), og=mix(1.,1.5,uBend);
  if(uInside<.999){ vec3 g=refract(d,-n,ig); if(dot(g,g)<.1) g=reflect(d,-n); vec2 k=sph(q,g,RO); vec3 e=q+g*max(k.y,0.), m=(e-C)/RO; vec3 a=refract(g,-m,og); if(dot(a,a)<.1) a=reflect(g,-m);
    outc=env(e,a,.9+uBend*.8); { float l=dot(outc,vec3(.3,.55,.15)); outc=mix(outc,l*vec3(.42,.86,1.75),.50)*.92; } outc=mix(outc, nightSky(d), .30+.65*(1.-uBend)); vec3 rb=normalize(uGR*reflect(d,-n)); outc+=min(flame(uGR*q+uGt,rb,1.5),vec3(6.))*.16*uBend; }
  if(uInside>.001){ vec3 s=nightSky(d); vec3 room=textureLod(tEnv,normalize(uGR*d),3.4).rgb; s+=room*vec3(.50,.62,.85)*.26*(1.-.55*uWorld); { vec3 fd=normalize(uFlame-(uGR*q+uGt)); float fc=max(dot(fd,normalize(uGR*d)),0.); s+=uFlameI*(vec3(1.,.50,.17)*pow(fc,90.)*.55+vec3(1.,.36,.10)*pow(fc,14.)*.075); }
    float gz=pow(1.-abs(dot(d,n)),3.); s+=vec3(.05,.09,.17)*gz; outc=mix(outc,s,uInside); }
  vec3 r=reflect(d,-n); for(int i=0;i<4;i++){ vec3 L=normalize(uFwP[i].xyz-q); float c=max(dot(r,L),0.); outc+=uFwC[i]*(pow(c,240.)*mix(1.6,.3,uInside)+pow(c,14.)*.05+.004); }
  return outc; }
// буран: объёмная взвесь, подсвеченная салютом, окном и свечой
vec4 milk(vec3 p, vec3 d, float len){ if(uMilk<.004) return vec4(0.,0.,0.,1.); vec3 acc=vec3(0.); float T=1.; const int N=${Q.vol}; float st=len/float(N); float j=h13(vec3(gl_FragCoord.xy,floor(uTime*60.)*.37));
  for(int i=0;i<N;i++){ vec3 x=p+d*(float(i)+j)*st; vec3 q=x-C; float a=uSwirl+(1.-length(q.xz)/80.)*1.2; float cs=cos(a),sn=sin(a); q.xz=mat2(cs,-sn,sn,cs)*q.xz; float n=n3(q*vec3(.040,.085,.040)+vec3(0.,-uTime*.25,0.))*.55+n3(q*vec3(.10,.19,.10)+uTime*.35)*.30+n3(q*.27-uTime*.5)*.15;
    float thick=smoothstep(.80,1.,uMilk); float den=uMilk*mix(smoothstep(.42,.70,n)*.55+.05,1.,thick*.85)*mix(.052,.085,thick)*smoothstep(${f1(GLOBE.ri)},55.,length(x-C)*.98-thick*13.); den*=smoothstep(.0,mix(14.,8.,thick),float(i)*st+uInside*3.+3.);
    vec3 L=uMilkCol*(.55+.5*x.y/70.+.55*smoothstep(.45,.75,n))*mix(1.,.30+2.1*smoothstep(.34,.66,n),thick); for(int k=0;k<4;k++){ vec3 D=uFwP[k].xyz-x; L+=uFwC[k]*.55/(1.+dot(D,D)*.0035); } L+=vec3(1.,.55,.25)*.06*smoothstep(40.,-60.,q.x);
    float s=exp(-den*st); acc+=T*(1.-s)*L; T*=s; }
  float tk=smoothstep(.72,.97,uMilk); // хлопья у самого стекла: на пике бурана их видно поверх взвеси
  if(tk>.01) for(int k=2;k>=0;k--){ float fk=float(k), rr=66.-8.*fk; vec2 h=sph(p,d,rr); if(h.x<=0.||h.y<=h.x) continue; vec3 x=p+d*h.x-C; float n=floor(6.2832*rr/(3.1+.5*fk)); float an=atan(x.z,x.x)/6.2832+uSwirl*(.16+.05*fk)+uTime*.035*(1.+fk*.4);
    vec2 g=vec2(fract(an)*n, x.y/(3.1+.5*fk)+uTime*(1.1-fk*.9)+.9*sin(an*18.85+uTime*1.3+fk*2.)); vec2 i=floor(g), f=fract(g); float s=h13(vec3(i,fk*7.+3.)); vec2 o=vec2(h13(vec3(i,11.+fk)),h13(vec3(i,23.+fk)))*.6+.2;
    float r=length((f-o)*vec2(.8,1.)), z=.09+.13*h13(vec3(i,37.+fk)); float a=smoothstep(z,z*.35,r)*step(.30,s)*tk*(.85-.2*fk)*smoothstep(0.,.35,abs(dot(normalize(x),d))); vec3 L=uMilkCol*(1.5+.9*x.y/70.+s*.9); for(int q=0;q<4;q++){ vec3 D=uFwP[q].xyz-x-C; L+=uFwC[q]*.6/(1.+dot(D,D)*.003); }
    acc=mix(acc,L,a); T*=1.-a; }
  return vec4(acc,T); }
// луч в воде -> экранные координаты кадра города (город снят этой же камерой). Точка луча берётся на гладком
// посреднике (земля + вертикальная плоскость через центр), поэтому линза ровная: тонкие мачты и ветки не двоятся.
vec3 interior(vec3 p, vec3 d, float L, out float hitT){
  vec2 uv=vUv;
  if(uBend>.002){ vec3 nc=normalize(vec3(C.x-uCam.x,0.,C.z-uCam.z)); float tm=dot(vec3(0.,0.,0.)-p,nc)/max(dot(d,nc),.12); float tg=p.y<1.5?0.:(d.y<-.001?(1.5-p.y)/d.y:1e4); float a=mix(clamp(tm,0.,L),L,smoothstep(.82,.95,normalize(uCam-C).y)), b=clamp(tg,0.,L); float k=min(9.,b); k=max(k,.01); float h=clamp(.5+.5*(b-a)/k,0.,1.); float t=max(mix(b,a,h)-k*h*(1.-h),0.);
    vec4 c=uVP*vec4(p+d*t,1.); uv=c.xy/c.w*.5+.5; } vec2 ov=max(abs(uv-.5)-.5,0.); uv=clamp(uv,.001,.999);
  float z=vdist(tInD,uInInvP,uv), dl=length(p-uCam); hitT=z<1e4?clamp(z-dl,0.,L):L;
  vec4 c=textureLod(tIn,uv,0.)*smoothstep(.05,.0,max(ov.x,ov.y)); vec3 bg=c.a<.998?behind(p,d):vec3(0.); return c.rgb+(1.-c.a)*bg; }
void main(){
  vec4 fp=uInvVP*vec4(vUv*2.-1.,1.,1.); vec3 rd=normalize(fp.xyz/fp.w-uCam); float dC=length(uCam-C);
  vec3 col; float dist;
  if(dC>RO){
    float roomT=vdist(tRoomD,uRoomInvP,vUv); vec4 room=textureLod(tRoom,vUv,0.); col=room.rgb; dist=min(roomT,1500.);
    vec3 q=uCam-C; float b=-dot(q,rd); float miss=sqrt(max(0.,dot(q,q)-b*b)); float aa=uPx*max(b,1.); float cov=1.-smoothstep(RO-aa*1.2,RO+aa*.2,miss);
    if(b>0. && cov>0.){ vec3 rr=rd; if(miss>RO-.02){ vec3 cl=uCam+rd*b-C; rr=normalize(C+cl*((RO-.02)/miss)-uCam); }
      vec2 h=sph(uCam,rr,RO); if(h.x<roomT){
        vec3 P=uCam+rr*h.x, n=(P-C)/RO; float cs=max(dot(-rr,n),0.); vec3 g; float F=fres(cs,.045);
        float e1=mix(1.,1./1.5,uBend), e2=mix(1.,1.5/1.33,uBend); vec3 d1=refract(rr,n,e1); vec2 k=sph(P,d1,RI); dist=h.x;
        vec3 absorb=vec3(1.);
        if(k.x<k.y && k.x>0.){ vec3 P1=P+d1*k.x, n1=(P1-C)/RI; vec3 d2=refract(d1,n1,e2); if(dot(d2,d2)<.1) d2=d1; float L=max(sph(P1,d2,RI).y,.01); float ht; g=interior(P1,d2,L,ht); vec4 m=milk(P1,d2,ht); g=g*m.a+m.rgb; dist+=k.x+ht;
          absorb=exp(-vec3(.010,.0035,.0045)*(k.x*1.2+ht*.18)*uBend);
          // внутренняя граница стекло–вода: слабый второй блик
          vec3 r1=reflect(d1,n1); float F1=fres(max(dot(-d1,n1),0.),.004)*uRefl; g=mix(g,env(P1,r1,1.2),clamp(F1*.55,0.,.6));
        } else { // луч идёт только в толще стекла: яркий ободок
          vec2 k2=sph(P,d1,RO); vec3 E=P+d1*max(k2.y,0.), m=(E-C)/RO; vec3 d3=refract(d1,-m,mix(1.,1.5,uBend)); if(dot(d3,d3)<.1) d3=reflect(d1,-m); g=env(E,d3,.6)*vec3(.80,.94,.97)*1.12+vec3(.012,.022,.034); }
        g*=absorb;
        vec3 R=reflect(rr,n); vec3 Rw=normalize(uGR*R); vec3 rf=env(P,R,0.); rf=min(rf,vec3(9.)); g=mix(g,rf,clamp(F*uRefl,0.,1.)); g+=uRefl*(panes(Rw)*.16 + min(flame(uGR*P+uGt,Rw,.4),vec3(9.))*.22);
        // тонкая световая кромка от окна (сзади) и от свечи (слева)
        float rim=pow(1.-cs,3.2); g+=uRefl*rim*(vec3(.10,.19,.36)*(.55+.45*n.y)+vec3(.55,.24,.07)*uFlameI*smoothstep(-.1,1.,dot(n,normalize(uFlame-C))) );
        col=mix(room.rgb,g,cov); } }
  } else { vec2 h=sph(uCam,rd,RI); float s=max(h.x,0.), L=max(h.y-s,.01); vec3 P=uCam+rd*s; float ht; if(h.y<=0.){ P=uCam; L=.01; } col=interior(P,rd,L,ht); vec4 m=milk(P,rd,min(ht,L)); col=col*m.a+m.rgb; dist=s+min(ht,L); }
  if(uPassage>.001){ // прохождение сквозь стекло: по краям кадра пробегает преломлённый свет
    vec2 v=(vUv-.5)*2.; float r=length(v*vec2(1.,.8)); float ring=exp(-pow((r-1.25+uPassage*.9)*3.2,2.)); vec3 e=env(uCam,normalize(rd+vec3(v*.5*ring,0.)),2.5); col+=ring*uPassage*(e*.12+vec3(.012,.022,.045)); }
  o=vec4(max(col,0.),dist); }`;

const DOF = (Q) => `${HEAD} uniform sampler2D t; uniform vec2 uRes; uniform float uFocus,uAp,uMax;
float coc(float d){ return clamp(uAp*(1./uFocus-1./max(d,.05))*uRes.y,-uMax,uMax); }
void main(){ vec4 c=textureLod(t,vUv,0.); float cc=coc(c.a), ca=abs(cc); vec3 acc=min(c.rgb,vec3(14.)); float tot=1.; const int N=${Q.dof}; const float GA=2.39996323;
  float an=6.2831*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); float rmax=uMax; 
  for(int i=0;i<N;i++){ float r=sqrt((float(i)+.5)/float(N))*rmax; float a=float(i)*GA+an*.35; vec2 uv=vUv+vec2(cos(a),sin(a))*r/uRes; vec4 s=textureLod(t,uv,0.); float sc=coc(s.a), sa=abs(sc); if(s.a>c.a) sa=min(sa,ca*2.); float m=smoothstep(r-1.,r+1.,sa); vec3 x=min(s.rgb,vec3(14.)); acc+=mix(acc/tot,x,m); tot+=1.; }
  o=vec4(acc/tot,c.a); }`;
const DOWN = `${HEAD} uniform sampler2D t; uniform vec2 uTx; uniform float uFirst;
vec3 S(vec2 d){ vec3 c=min(textureLod(t,vUv+d*uTx,0.).rgb,vec3(20.)); return c; } float K(vec3 c){ return uFirst>.5?1./(1.+max(c.r,max(c.g,c.b))):1.; }
void main(){ vec3 a=S(vec2(-2,2)),b=S(vec2(0,2)),c=S(vec2(2,2)),d=S(vec2(-2,0)),e=S(vec2(0)),f=S(vec2(2,0)),g=S(vec2(-2,-2)),h=S(vec2(0,-2)),i=S(vec2(2,-2)),j=S(vec2(-1,1)),k=S(vec2(1,1)),l=S(vec2(-1,-1)),m=S(vec2(1,-1));
 vec3 q0=(j+k+l+m)*.25,q1=(a+b+d+e)*.25,q2=(b+c+e+f)*.25,q3=(d+e+g+h)*.25,q4=(e+f+h+i)*.25; float w0=.5*K(q0),w1=.125*K(q1),w2=.125*K(q2),w3=.125*K(q3),w4=.125*K(q4); vec3 r=(q0*w0+q1*w1+q2*w2+q3*w3+q4*w4)/(w0+w1+w2+w3+w4);
 if(uFirst>.5){ float l=max(r.r,max(r.g,r.b)); r*=smoothstep(.35,1.6,l); } o=vec4(r,1.); }`;
const UP = `${HEAD} uniform sampler2D t; uniform vec2 uTx; uniform float uK; void main(){ vec3 s=vec3(0.); s+=textureLod(t,vUv+uTx*vec2(-1,1),0.).rgb+textureLod(t,vUv+uTx*vec2(1,1),0.).rgb+textureLod(t,vUv+uTx*vec2(-1,-1),0.).rgb+textureLod(t,vUv+uTx*vec2(1,-1),0.).rgb; s+=2.*(textureLod(t,vUv+uTx*vec2(0,1),0.).rgb+textureLod(t,vUv+uTx*vec2(0,-1),0.).rgb+textureLod(t,vUv+uTx*vec2(1,0),0.).rgb+textureLod(t,vUv+uTx*vec2(-1,0),0.).rgb)+4.*textureLod(t,vUv,0.).rgb; o=vec4(s/16.*uK,1.); }`;
const FINAL = `${HEAD} uniform sampler2D t,tB; uniform vec2 uRes; uniform float uExp,uBloom,uT,uVig,uFade;
float h12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 agx(vec3 v){ const mat3 I=mat3(.856627153315983,.137318972929847,.11189821299995,.0951212405381588,.761241990602591,.0767994186031903,.0482516061458583,.101439036467562,.811302368396859); const mat3 O=mat3(1.1271005818144368,-.1413297634984383,-.14132976349843826,-.11060664309660323,1.157823702216272,-.11060664309660294,-.016493938717834573,-.016493938717834257,1.2519364065950405);
  const mat3 S2R=mat3(.6274,.0691,.0164,.3293,.9195,.0880,.0433,.0113,.8956); const mat3 R2S=mat3(1.6605,-.1246,-.0182,-.5876,1.1329,-.1006,-.0728,-.0083,1.1187);
  v=I*(S2R*v); v=clamp((log2(max(v,1e-10))+12.47393)/16.5,0.,1.); vec3 x2=v*v,x4=x2*x2; v=15.5*x4*x2-40.14*x4*v+31.96*x4-6.868*x2*v+.4298*x2+.1191*v-.00232;
  v=pow(max(v,0.),vec3(1.38)); v=mix(vec3(dot(v,vec3(.2126,.7152,.0722))),v,1.42); v=O*v; v=pow(max(v,0.),vec3(2.2)); return clamp(R2S*v,0.,1.); }
void main(){ vec2 c=vUv-.5; vec2 ca=c*dot(c,c)*.0035; vec3 x=vec3(textureLod(t,vUv+ca,0.).r,textureLod(t,vUv,0.).g,textureLod(t,vUv-ca,0.).b); vec3 b=textureLod(tB,vUv,0.).rgb; x+=b*uBloom; 
  { float bl=clamp((x.b-max(x.r,x.g))/(x.b+.02),0.,1.); x.r*=1.-.42*bl; x.g*=1.+.05*bl; } x*=uExp; float v=smoothstep(1.25,.28,length(c*vec2(uRes.x/uRes.y>1.?1.25:.95,uRes.x/uRes.y>1.?1.:.8))*uVig); x*=mix(.42,1.,v);
  x=agx(x); float l=dot(x,vec3(.2126,.7152,.0722)); x+=vec3(.0002,.0005,.0022)*(1.-smoothstep(0.,.25,l)); x+=vec3(.012,.004,-.010)*smoothstep(.35,.9,l);
  x=pow(max(x,0.),vec3(1./2.2)); x+=(h12(gl_FragCoord.xy+fract(uT*7.13)*91.7)-.5)*.018; x*=uFade; o=vec4(x,dot(x,vec3(.299,.587,.114))); }`;
const FXAA = `${HEAD} uniform sampler2D t; uniform vec2 uTx; void main(){ vec4 m=textureLod(t,vUv,0.); float nw=textureLod(t,vUv+vec2(-1,-1)*uTx,0.).a,ne=textureLod(t,vUv+vec2(1,-1)*uTx,0.).a,sw=textureLod(t,vUv+vec2(-1,1)*uTx,0.).a,se=textureLod(t,vUv+vec2(1,1)*uTx,0.).a; float mn=min(m.a,min(min(nw,ne),min(sw,se))),mx=max(m.a,max(max(nw,ne),max(sw,se))); if(mx-mn<max(.03,mx*.10)){ o=vec4(m.rgb,1.); return; }
  { vec4 df=step(vec4(max(.03,mx*.10)),abs(vec4(nw,ne,sw,se)-m.a)); float c=dot(df,vec4(1.)); if(c<1.5||m.a>max(max(nw,ne),max(sw,se))+.02){ o=vec4(m.rgb,1.); return; } } // одиночные точки (снежинки, звёзды) не размазываем крестом
 vec2 d=vec2(-((nw+ne)-(sw+se)),(nw+sw)-(ne+se)); float rd=max((nw+ne+sw+se)*.03125,.0078125); float r=1./(min(abs(d.x),abs(d.y))+rd); d=clamp(d*r,vec2(-8.),vec2(8.))*uTx; vec3 a=.5*(textureLod(t,vUv+d*(1./3.-.5),0.).rgb+textureLod(t,vUv+d*(2./3.-.5),0.).rgb); vec4 b=vec4(a*.5+.25*(textureLod(t,vUv+d*-.5,0.).rgb+textureLod(t,vUv+d*.5,0.).rgb),1.); float lb=dot(b.rgb,vec3(.299,.587,.114)); o=vec4(lb<mn||lb>mx?a:b.rgb,1.); }`;

export function createPipeline(renderer, kit, Q) {
  const U = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { value: v }]));
  const pm = (fs, u) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: fs, uniforms: U(u), depthTest: false, depthWrite: false });
  const fwP = [0, 1, 2, 3].map(() => new THREE.Vector4(0, 60, 0, 1)), fwC = [0, 1, 2, 3].map(() => new THREE.Color(0, 0, 0));
  const flameW = FLAME.clone();
  const m = {
    glass: pm(GLASS(Q), { tRoom: null, tRoomD: null, tIn: null, tInD: null, tEnv: null, uInvVP: new THREE.Matrix4(), uVP: new THREE.Matrix4(), uInInvP: new THREE.Matrix4(), uRoomInvP: new THREE.Matrix4(), uCam: new THREE.Vector3(), uGR: new THREE.Matrix3(), uGt: new THREE.Vector3(), uBend: 1, uInside: 0, uTime: 0, uMilk: 0, uRefl: 1, uSwirl: 0, uPx: 0.001, uWorld: 0, uSkyGlow: 1, uPassage: 0, uSkyT: 0, uSkyR: new THREE.Matrix3(), uSkyP: new THREE.Vector3(), uFlame: flameW, uFlameI: 1, uFlameLean: new THREE.Vector2(), uFwP: fwP, uFwC: fwC, uMilkCol: new THREE.Color(0.105, 0.165, 0.29) }),
    dof: pm(DOF(Q), { t: null, uRes: new THREE.Vector2(), uFocus: 200, uAp: 0, uMax: 14 }),
    down: pm(DOWN, { t: null, uTx: new THREE.Vector2(), uFirst: 0 }), up: pm(UP, { t: null, uTx: new THREE.Vector2(), uK: 1 }),
    final: pm(FINAL, { t: null, tB: null, uRes: new THREE.Vector2(), uExp: 1, uBloom: 0.14, uT: 0, uVig: 1, uFade: 1 }), fxaa: pm(FXAA, { t: null, uTx: new THREE.Vector2() }),
  };
  m.up.blending = THREE.CustomBlending; m.up.blendSrc = THREE.OneFactor; m.up.blendDst = THREE.OneFactor; m.up.transparent = true;
  const ocam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), qs = new THREE.Scene(), qm = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); qm.frustumCulled = false; qs.add(qm);
  function pass(mat, target, clear = false) { qm.material = mat; renderer.setRenderTarget(target); if (clear) renderer.clear(); renderer.render(qs, ocam); }

  let W = 0, H = 0, rtIn, rtRoom, rtA, rtB, rtL, mips = [];
  const hdr = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o });
  function geomRT(w, h) { const rt = hdr(w, h, { depthBuffer: true, samples: Q.samples }); rt.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); rt.depthTexture.minFilter = rt.depthTexture.magFilter = THREE.NearestFilter; return rt; }
  function setSize(w, h) {
    if (w === W && h === H) return; W = w; H = h; [rtIn, rtRoom, rtA, rtB, rtL, ...mips].forEach((r) => { r?.depthTexture?.dispose(); r?.dispose(); }); mips = [];
    rtIn = geomRT(w, h); rtRoom = geomRT(w, h); rtA = hdr(w, h); rtB = hdr(w, h); rtL = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false });
    let mw = w >> 1, mh = h >> 1; for (let i = 0; i < Q.bloom && mw > 6 && mh > 6; i++) { mips.push(hdr(mw, mh)); mw >>= 1; mh >>= 1; }
  }

  // ---------- карта окружения комнаты (для отражений и преломления) ----------
  const envRT = new THREE.WebGLCubeRenderTarget(Q.env, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); const envCam = new THREE.CubeCamera(2, 2500, envRT); envCam.position.set(0, GLOBE.cy, 0);
  function bakeEnv(roomScene) { envCam.update(renderer, roomScene); m.glass.uniforms.tEnv.value = envRT.texture; }

  const camIn = new THREE.PerspectiveCamera(), G = new THREE.Matrix4(), Gi = new THREE.Matrix4(), M = new THREE.Matrix4(), v = new THREE.Vector3();
  let envKey = -1;
  // s: {cam, inScene, roomScene, snow, globeMatrix, time, inside..}
  function render(s) {
    const { cam } = s, gu = m.glass.uniforms; G.copy(s.globeMatrix); Gi.copy(G).invert();
    cam.updateMatrixWorld(); v.setFromMatrixPosition(cam.matrixWorld); const local = v.clone().applyMatrix4(Gi); const dC = local.distanceTo(new THREE.Vector3(0, GLOBE.cy, 0)); const outside = dC > GLOBE.ro; const gap = Math.max(0, dC - GLOBE.ro);
    // камера города: та же, но в системе покачнувшегося шара
    camIn.fov = cam.fov; camIn.aspect = cam.aspect; camIn.near = outside ? Math.max(0.25, gap * 0.8) : 0.25; camIn.far = dC + GLOBE.ro + 5; camIn.updateProjectionMatrix(); camIn.matrixAutoUpdate = false; camIn.matrixWorldAutoUpdate = false; camIn.matrixWorld.multiplyMatrices(Gi, cam.matrixWorld); camIn.matrixWorldInverse.copy(camIn.matrixWorld).invert(); camIn.matrix.copy(camIn.matrixWorld);
    // насколько мы «внутри»: преломление плавно сходит на нет у самой поверхности — шов не виден
    const inside = s.insideK ?? (1 - smooth(GLOBE.ro - 14, GLOBE.ro + 34, dC)), bend = smooth(GLOBE.ro, GLOBE.ro + 62, dC), passage = Math.exp(-(((dC - GLOBE.ro + 2) / 7) ** 2));
    kit.U.uFogD.value = 0.0058 * inside; kit.U.uCamW.value.copy(local); kit.U.uTime.value = s.time;
    const px = 2 * Math.tan(cam.fov * Math.PI / 360) / H;
    s.snow.mat.uniforms.uSize.value = THREE.MathUtils.lerp(0.36, 0.15, inside); s.snow.mat.uniforms.uFrac.value = Math.min(1, THREE.MathUtils.lerp(0.13, 0.42, inside) * (1 - 0.72 * s.clear) + s.energy * 1.4); s.snow.mat.uniforms.uPx.value = px; s.snow.mat.uniforms.uFocus.value = s.focus; s.snow.mat.uniforms.uCoc.value = THREE.MathUtils.lerp(0, 9 * H / 1080, inside); s.snow.sync();
    renderer.setRenderTarget(rtIn); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(s.inScene, camIn);
    if (outside) { cam.near = 4; cam.far = 2600; cam.updateProjectionMatrix(); renderer.setRenderTarget(rtRoom); renderer.setClearColor(0x000000, 1); renderer.clear(); renderer.render(s.roomScene, cam); }
    // стекло
    M.multiplyMatrices(camIn.projectionMatrix, camIn.matrixWorldInverse); gu.uVP.value.copy(M); gu.uInvVP.value.copy(M).invert(); gu.uInInvP.value.copy(camIn.projectionMatrixInverse); gu.uRoomInvP.value.copy(cam.projectionMatrixInverse); gu.uCam.value.copy(local); gu.uGR.value.setFromMatrix4(G); gu.uGt.value.setFromMatrixPosition(G);
    gu.tIn.value = rtIn.texture; gu.tInD.value = rtIn.depthTexture; gu.tRoom.value = rtRoom.texture; gu.tRoomD.value = rtRoom.depthTexture; gu.uBend.value = bend; gu.uInside.value = inside; gu.uTime.value = s.time; gu.uSkyT.value = ((s.time / 64) % 1 + 1) % 1; gu.uMilk.value = s.milk; gu.uSwirl.value = s.swirl; gu.uRefl.value = smooth(GLOBE.ro + 1, GLOBE.ro + 60, dC); gu.uPx.value = px; gu.uWorld.value = s.world; gu.uPassage.value = passage; gu.uFlameI.value = s.flameI; gu.uFlameLean.value.copy(s.flameLean); gu.uSkyGlow.value = 1 - 0.75 * s.world;
    pass(m.glass, rtA);
    // глубина резкости
    let src = rtA; const du = m.dof.uniforms;
    if (s.aperture > 0.0001) { du.t.value = rtA.texture; du.uRes.value.set(W, H); du.uFocus.value = s.focus; du.uAp.value = s.aperture; du.uMax.value = Math.min(18, 15 * H / 1080 * Math.max(1, 1)); pass(m.dof, rtB); src = rtB; }
    // свечение
    let prev = src; const dn = m.down.uniforms, up = m.up.uniforms;
    mips.forEach((r, i) => { dn.t.value = prev.texture; dn.uTx.value.set(1 / prev.width, 1 / prev.height); dn.uFirst.value = i === 0 ? 1 : 0; pass(m.down, r); prev = r; });
    for (let i = mips.length - 1; i > 0; i--) { up.t.value = mips[i].texture; up.uTx.value.set(1 / mips[i].width, 1 / mips[i].height); up.uK.value = 0.85; pass(m.up, mips[i - 1]); }
    const fu = m.final.uniforms; fu.t.value = src.texture; fu.tB.value = mips[0].texture; fu.uRes.value.set(W, H); fu.uExp.value = s.exposure; fu.uBloom.value = s.bloom; fu.uT.value = s.time; fu.uFade.value = s.fade; pass(m.final, rtL);
    m.fxaa.uniforms.t.value = rtL.texture; m.fxaa.uniforms.uTx.value.set(1 / W, 1 / H); pass(m.fxaa, null);
    return { inside, dC, outside };
  }
  return { render, setSize, bakeEnv, fwP, fwC, flameW, mats: m, get size() { return [W, H]; } };
}
