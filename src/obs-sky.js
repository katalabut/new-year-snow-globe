// Звёздное небо финала: приглашение из звёзд, созвездия, близкие звёзды, падающие звёзды и звёздная пыль.
// Всё — замкнутые формулы: событие (билет оторван S.tornAt, встряска S.stirs, касание S.wishes) входит только моментом своего начала.
// Далёкое небо (Млечный Путь, мелкие звёзды) рисует nightSky в pipeline.js; отсюда к нему приходят поворот вокруг полюса и сдвиг от наклона.
import * as THREE from 'three';
import { rng, hash, smooth, clamp, lerp } from './layout.js';
import { T } from './timeline.js';
import { ADD } from './kit.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2;
const LOOP = 240; // мерцание и пыль повторяются через 240 с: время в шейдер идёт долей круга, и через часы точность та же
const POLE = V(0.2, 0.574, -0.795), TURN = 0.0022; // полюс мира на широте Кипра, рад/с — небо поворачивается едва заметно

// ==================== расписание падающих звёзд: одно на картинку и на звук ====================
// {t — рождение, x,y → X,Y — путь в долях экрана, d — длительность, b — яркость 0.5…3.2, c — теплота 0…1, train — остаётся светящийся след, sub — осколок (без звука)}
const LOW = 0.08; // ниже — головы пары и крыши: путь укорачиваем, чтобы он кончался в чистом небе
const shot = (t, x, y, dx, dy, asp, b, c, o) => { const k = Math.min(1, (y - LOW) / Math.max(1e-3, -dy)); return { t, x, y, X: x + dx * k / asp, Y: y + dy * k, d: 0.42 + 0.42 * k * Math.hypot(dx, dy), b, c, ...o }; }; // dx, dy — в половинах высоты экрана
const LIFE = 7, STEP = 3.1, CALM = 26, FULL = 3.2; // сколько держится самый долгий след; шаг спокойного ритма и его начало
const RAIN = Array.from({ length: 27 }, (_, i) => { const u = (i - 1) / 25 - 0.5; return i ? 0.45 + 2.7 * (0.5 + 0.55 * u + 1.8 * u * u * u) : 0.15; }); // звездопад: первая звезда одна, потом гуще и гуще, к концу стихает
function bolide(out, m) { // яркий болид: в конце пути от него отлетают осколки
  Object.assign(m, { b: FULL, d: 1.5, train: 1 }); out.push(m); const x = lerp(m.x, m.X, 0.8), y = lerp(m.y, m.Y, 0.8), k = 0.26;
  [-0.13, 0.07, 0.2].forEach((a, i) => { const dx = m.X - m.x, dy = m.Y - m.y; out.push({ t: m.t + m.d * 0.8 + i * 0.04, x, y, X: x + (dx - dy * a) * k * (1 - i * 0.2), Y: y + (dy - Math.abs(dx * a) * 0.5) * k * (1.1 - i * 0.2), d: 0.55, b: 0.8, c: 0.9, sub: 1 }); });
}
function calm(out, n, asp) { // спокойный ритм: одна-две звезды каждые 2–4 с, раз в полминуты болид; буквы обходим
  const h = (k) => hash(n * 3.7 + k * 17.3), nar = asp < 1, t = n * STEP + 1.1 * h(1), s = h(2) < 0.5 ? -1 : 1, b = 1 + 1.3 * h(3) ** 1.6, c = h(4), z = h(5), q = h(6), r = h(7);
  if (n % 11 === 0) { bolide(out, nar ? shot(t, -s * 0.8, 0.98, s * 1.5 * asp, -0.2, asp, 1, 0.75) : shot(t, s * 0.42, 0.98, s * 0.42 * asp, -0.62, asp, 1, 0.75)); return; }
  const m = nar ? (z < 0.62 ? shot(t, -s * (0.1 + 0.75 * q), 0.9 + 0.09 * r, s * (0.35 + 0.4 * h(8)), -0.05 - 0.09 * h(9), asp, b, c) // над буквами
    : z < 0.82 ? shot(t, -0.15 - 0.35 * q, 0.16, -0.14 - 0.12 * r, -0.07, asp, 0.9, c) // у самого горизонта, слева от купола
      : shot(t, s * (0.9 * q - 0.2), 1.02, s * (0.05 + 0.1 * h(8)), -0.17 - 0.05 * r, asp, b, c)) // круто вниз, до верхней строки
    : z < 0.72 ? ((a) => shot(t, s * (0.46 + 0.3 * q), 0.5 + 0.45 * r, s * Math.sin(a) * (0.35 + 0.5 * h(9)), -Math.cos(a) * (0.35 + 0.5 * h(9)), asp, b, c))(0.6 + 0.65 * h(8)) // по бокам от букв
      : shot(t, -s * (0.1 + 0.5 * q), 0.95 + 0.04 * r, s * (0.6 + 0.7 * h(8)), -0.05 - 0.05 * h(9), asp, b, c); // над буквами
  out.push(m); if (h(10) < 0.16) out.push({ ...m, t: t + 0.24, x: m.x - s * 0.06 / asp, X: m.X - s * 0.07 / asp, y: m.y + 0.03, Y: m.Y + 0.06, b: m.b * 0.6 });
}
function falling(t0, t1, S) { // всё, что родилось в (t0, t1]
  const out = [], asp = S.cam.aspect, nar = asp < 1, torn = S.tornAt, k = Math.min(1, asp * 1.25), quiet = (t) => torn !== null && t > torn && t <= torn + 3.3; // на время звездопада всё остальное молчит, но уже летящая звезда долетает
  for (const q of nar ? [[20.95, 0.75, 0.93, -0.6, -0.1, 1.6], [22.7, -0.35, 0.98, 0.5, -0.1, 1.1], [24.3, 0.2, 0.97, -0.42, -0.07, 1.5], [26.45, -0.6, 0.96, 0.5, -0.12, 1.4]] : [[21.15, -0.1, 0.93, -0.92, -0.42, 1.8], [22.8, 0.5, 0.86, 0.5, -0.4, 1.2], [24.3, -0.52, 0.72, -0.5, -0.55, 1.6], [26.45, 0.55, 0.9, 0.55, -0.45, 1.5]]) if (!quiet(q[0])) out.push(shot(q[0], q[1], q[2], q[3], q[4], asp, q[5], 0.4)); // сюжет
  for (let n = Math.max(Math.ceil(CALM / STEP), Math.floor(t0 / STEP) - 1); n <= t1 / STEP; n++) { const c = []; calm(c, n, asp); if (!quiet(c[0].t)) out.push(...c); }
  if (torn !== null) RAIN.forEach((a, i) => { // все пути расходятся из одной точки высоко над кадром
    const u = (i * 0.618 + 0.32) % 1, v = (i * 0.7549 + 0.1) % 1, x = i ? (u * 2 - 1) * 1.02 : nar ? 0.62 : 0.44, y = !i ? 1.02 : lerp(Math.abs(x) < 0.4 && !nar ? 0.9 : 0.42, 1.04, v), rx = (x - (nar ? 2.6 : 0.14)) * asp, ry = y - (nar ? 1.75 : 1.9), l = Math.hypot(rx, ry), L = (i ? lerp(0.5, 1.05, hash(i + 5.3)) : 1.05) * (0.5 + 0.4 * l) * (nar ? 0.75 : 1), m = shot(torn + a, x, y, rx / l * L, ry / l * L, asp, i % 3 ? 1.4 + hash(i + 0.7) : 2.9, 0.25 + 0.75 * hash(i + 2.1));
    if (i === 8) bolide(out, Object.assign(shot(torn + a, 0.5, 1, nar ? -0.42 : 0.5, nar ? -0.34 : -0.78, asp, 1, 0.8))); else out.push(m); });
  for (const s of S.stirs) for (let i = 0; i < 5; i++) { const h = (j) => hash(s.t * 1.7 + i * 5.1 + j), x = ((i * 0.618 + h(1) * 0.3) % 1) * 2 - 1, g = x < 0 ? -1 : 1; out.push(shot(s.t + 0.2 + i * 0.42 + 0.2 * h(2), x, 0.72 + 0.26 * h(3), g * (0.12 + 0.3 * h(4)) * k, -(0.35 + 0.35 * h(5)), asp, (0.9 + 1.3 * h(6)) * s.k, 0.3 + 0.7 * h(7))); }
  for (const w of S.wishes) { const h = hash(w.t * 2.3), g = Math.abs(w.x) < 0.12 ? (h < 0.5 ? -1 : 1) : Math.abs(w.x) > 0.62 ? -Math.sign(w.x) : Math.sign(w.x), y = Math.max(w.y, 0.2), a = 0.7 + 0.35 * h; // вниз и наружу; у самого края — внутрь, чтобы путь был виден; у горизонта — полого, над крышами
    out.push({ t: w.t, x: w.x, y: w.y, X: w.x, Y: w.y, d: 1.1, b: 1, c: 0.7, wish: 1, sub: 1 }, shot(w.t + 0.07, w.x, y, g * Math.sin(a) * 0.85 * k, -Math.min(Math.cos(a) * 0.62, y - LOW), asp, 2.9, 0.6, { wish: 1 })); }
  return out.filter((m) => m.t > t0 && m.t <= t1);
}
// падающие звёзды, начавшиеся в (t0, t1]: x — −1…1 по экрану, k — яркость 0…1; звезду от касания озвучивает само касание
export function meteorsBetween(t0, t1, S) { return S.world !== 'obs' || S.mode === 'intro' || S.inside < 0.5 ? [] : falling(t0, t1, S).filter((m) => !m.sub && !m.wish).map((m) => ({ t: m.t, x: clamp((m.x + m.X) / 2, -1, 1), k: clamp(m.b / FULL) })); }

const quads = (cap, sizes) => { const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(2, 2), a = {}; g.index = q.index; g.setAttribute('position', q.attributes.position); for (const [k, n] of Object.entries(sizes)) { a[k] = new THREE.InstancedBufferAttribute(new Float32Array(cap * n), n); a[k].setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a[k]); } return { g, a }; };

// view: CAM — камера финала, tanV(asp) — тангенс половины угла; ground(x, z) — высота, куда садится пыль; roof(x) — кромка крыши [y, z]
export function createSky({ ctx, root, CAM, tanV, ground, roof }) {
  const { quality, config, pipe, obsScene } = ctx, det = quality.detail, gu = pipe.mats.glass.uniforms;
  const u = { uT: { value: 0 }, uW: { value: 0 }, uFade: { value: 1 }, uIn: { value: 1 }, uPx: { value: 0.001 }, uTilt: { value: new THREE.Vector2() }, uSkyR: gu.uSkyR, uFlare: { value: 0 }, uLoose: { value: 0 }, uS: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uTap: { value: [0, 1, 2, 3].map(() => new THREE.Vector3(0, 0, -1)) } };
  const place = (F, nx, ny, D, out = V()) => out.copy(F.p).addScaledVector(F.f, D).addScaledVector(F.r, nx * F.tx * D).addScaledVector(F.u, ny * F.ty * D);
  const END = { ...CAM, tx: 1, ty: 1 }, EYE = { p: V(), f: V(), r: V(), u: V(), tx: 1, ty: 1 }; // кадр финала и камера в эту секунду
  const mesh = (g, m, order) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = order; root.add(o); return o; };
  const text = starText(), sky = skyField();

  // ==================== приглашение из звёзд ====================
  function starText() {
    const lines0 = (config.invite?.stars?.length ? config.invite.stars : ['Приглашаю тебя', 'на свидание', 'под звёздами']).map(String), FONT = 'Georgia, "Times New Roman", serif', EM = 96, LH = 1.3;
    const mc = document.createElement('canvas').getContext('2d'); mc.font = `${EM}px ${FONT}`; const width = (s) => mc.measureText(s).width / EM + s.length * 0.012;
    const wrap = (k) => { const w = lines0.join(' ').split(/\s+/), W = w.map(width), n = w.length; if (k > n) return null; let best = null; const go = (i, left, acc) => { if (left === 1) { const l = [...acc, w.slice(i).join(' ')], m = Math.max(...l.map(width)); if (!best || m < best.m) best = { l, m }; return; } for (let j = i + 1; j <= n - left + 1; j++) go(j, left - 1, [...acc, w.slice(i, j).join(' ')]); }; if (n > 14) return null; go(0, k, []); return best.l; };
    const M0 = { w: Math.max(...lines0.map(width)), h: (lines0.length - 1) * LH + 0.95 };
    // подбираем раскладку строк, дающую самый крупный кегль в отведённом окне
    function layout(asp) {
      const narrow = asp < 1, D = narrow ? 58 : 70, th = tanV(asp), box = narrow ? { x: 0, y0: 0.13, y1: 0.78, w: 0.86 } : { x: 0, y0: 0.215, y1: 0.84, w: Math.min(0.62, 1.12 / asp) }, W = 2 * box.w * th * asp * D, Hh = (box.y1 - box.y0) * th * D; let best = { l: lines0, f: Math.min(W / M0.w, Hh / M0.h) };
      if (narrow) for (let k = 2; k <= 6; k++) { const l = wrap(k); if (!l) continue; const f = Math.min(W / Math.max(...l.map(width)), Hh / ((l.length - 1) * LH + 0.95)); if (f > best.f * 1.1) best = { l, f }; }
      const h = ((best.l.length - 1) * LH + 0.95) * best.f / (th * D); const yc = narrow ? box.y0 + h / 2 + (box.y1 - box.y0 - h) * 0.35 : (box.y0 + box.y1) / 2; return { ...best, D, asp, box, yc, h };
    }
    const cap = Math.round(6400 * det), DUST = Math.round(200 * det), { g: geo, a: { aS, aE, aR } } = quads(cap + DUST, { aS: 3, aE: 4, aR: 4 });
    const tu = { ...u, uK: { value: 1 }, uO: { value: V() }, uR: { value: CAM.r }, uU: { value: CAM.u }, uN: { value: CAM.f }, uB: { value: new THREE.Vector2() } };
    // звезда буквы: aS — откуда прилетела, aE — место в строке (em) и размер, aR — задержка, случай, вид (1 — крупная), теплота
    // пылинка (вид 2): aS — куда сядет, aE — откуда сорвалась, оборотов за круг, размер в пикселях
    const m = new THREE.ShaderMaterial({ uniforms: tu, transparent: true, depthWrite: false, ...ADD, vertexShader: `attribute vec3 aS; attribute vec4 aE,aR; uniform vec3 uO,uR,uU,uN; uniform vec4 uS[4]; uniform vec3 uTap[4]; uniform vec2 uTilt,uB; uniform float uT,uW,uPx,uK,uFlare,uFade; varying vec2 q; varying vec3 c; varying float vk;
      const float PI2=6.2831853;
      // встряска: строки — взвесь в воде. Середина закручивается сильнее краёв, и слова сворачиваются в галактику; поверх — качка и рябь. Часть звёзд осыпается вниз, остальные возвращаются. Сдвиги разных встрясок складываются
      vec3 stir(vec2 P, float r, out float vis, out float heat){ vec3 D=vec3(0.); vis=1.; heat=0.;
        for(int i=0;i<4;i++){ float a=uS[i].x-.16*fract(r*7.3); if(a<=0.||a>3.5) continue; float k=uS[i].y, sd=uS[i].z, dr=uS[i].w, on=smoothstep(0.,.95,a), back=1.-smoothstep(1.+.4*r,2.4+.6*r,a), e=on*back*k;
          vec2 z=vec2(uB.y/uB.x,1.), o=(vec2(fract(sd*37.),fract(sd*91.))-.5)*.24*uB, d=(P-o)*z; float th=dr*e*(1.+.45*a)*(.85+2.5*exp(-dot(d,d)*.6)), cs=cos(th), sn=sin(th); D.xy+=(vec2(cs*d.x-sn*d.y,sn*d.x+cs*d.y)*(1.-.12*e)-d)/z;
          D.x+=dr*k*1.5*sin(a*2.3)*exp(-a*.7)*on*back; D.xy+=e*.42*vec2(sin(P.y*1.9+a*1.7+sd*40.)+.6*sin(P.y*4.3-a*2.3+r*9.), cos(P.x*1.6-a*1.5+sd*60.)+.6*cos(P.x*3.9+a*2.1+r*12.)); D.y-=e*a*.25; D.z+=e*sin(P.x*2.1+r*PI2+sd*20.)*7.; heat=max(heat,e);
          if(r>.84){ float f=max(0.,a-.25); D.y-=step(a,2.2)*16.*(f-.5*(1.-exp(-f*2.)))/uK; vis*=1.-smoothstep(1.2,2.1,a)*(1.-smoothstep(2.6,3.4,a)); } }
        float up=P.y+D.y-uB.y*.5; if(up>0.) D.y-=up-1.15*(1.-exp(-up/1.15)); return D; } // выше кадра взвесь не уходит
      void main(){ q=position.xy; vk=aR.z; float r=aR.y;
        if(aR.z>1.5){ float n=uW*aE.z+aR.x, a=fract(n), P=${LOOP}./aE.z; if(uT-a*P<2.3){ gl_Position=vec4(2.,2.,2.,1.); return; }
          float f=min(1.,a/.74), w=sin(f*3.1416); vec3 p=mix(uO+(uR*aE.x+uU*aE.y)*uK,aS,mix(f*f,f,.5)); p.x+=w*(sin(f*8.+r*40.)*1.3+r-.5); p.z+=w*cos(f*6.5+r*70.)*1.3; p.y+=w*(1.5+2.5*fract(r*9.));
          float land=(a-.74)*P, tw=.35+1.15*pow(.5+.5*sin(PI2*(uW*floor(${LOOP}.*(.45+.6*r))+r*9.)),3.); // мерцает, как блёстка; села — вспыхнула и медленно гаснет
          c=mix(vec3(1.,.80,.50),vec3(1.,.55,.22),aR.w)*(land<0.?smoothstep(0.,.08,f)*tw*1.15:.9*exp(-land*1.1)*tw+2.*exp(-land*6.))*(1.-smoothstep(.93,1.,a)); vec4 v=modelViewMatrix*vec4(p,1.); v.xy+=q*aE.w*3.4*uPx*-v.z; gl_Position=projectionMatrix*v; return; }
        float k=clamp((uT-aR.x)/1.25,0.,1.), e=k*k*(3.-2.*k), e2=1.-pow(1.-k,2.6), vis, heat; vec3 D=stir(aE.xy,r,vis,heat); float tap=0.; for(int i=0;i<4;i++){ float a=uTap[i].z; if(a<0.||a>1.6) continue; vec2 o=aE.xy-uTap[i].xy; float l=length(o), g=(l-a*5.)*1.7, w=exp(-g*g-a*1.7)*smoothstep(0.,.1,a); tap+=w; D.xy+=o/(l+.2)*w*.12; } // коснулись — по строке бежит круг, как по воде
        vec3 E=uO+(uR*(aE.x+D.x)+uU*(aE.y+D.y))*uK-uN*D.z; vec3 p=vec3(mix(aS.x,E.x,e),mix(aS.y,E.y,e2),mix(aS.z,E.z,e));
        float w=(1.-e)*k*4.*(.35+.65*r); float an=(1.-e)*(1.4+r); vec2 d=vec2(cos(an+r*40.),sin(an+r*40.)); p.xz+=d*w*1.7; p.y+=sin(r*50.+k*7.)*w*.5;
        float tw=1.+.32*sin(PI2*(uW*floor(50.+100.*fract(r*77.))+r*14.)); float land=(uT-aR.x)-1.2; float fl=1.+1.1*step(0.,land)*exp(-land*4.5);
        float gl=pow(.5+.5*sin(r*200.+uTilt.x*9.*(.4+fract(r*31.))+uTilt.y*7.+uW*PI2*24.),18.)*1.5, sh=exp(-pow(aE.x/uB.x*2.-uTilt.x*1.3,2.)*7.)*.45*min(1.,abs(uTilt.x)*3.); // при наклоне искры перебегают, по строке скользит блик, как по фольге
        float fa=uFlare-abs(aE.x)*.06, wm=fa>0.?smoothstep(0.,.2,fa)*exp(-fa*1.25):0.; // билет оторван: тёплая волна от середины строки
        float s=aE.w*(aR.z>.5?3.4:1.)*mix(.75,1.,e); vec4 v=modelViewMatrix*vec4(p,1.); float px=-v.z*uPx, s2=max(s,px*1.15); c=mix(vec3(1.,.93,.80),vec3(1.,.72,.36),min(1.,aR.w+wm*.35+heat*.25))*(tw+gl+sh+wm*1.1+heat*.35+tap*1.6)*vis*fl*smoothstep(0.,.10,k)*mix(.7,1.,e)*(s*s)/(s2*s2)*uFade; v.xy+=q*s2; gl_Position=projectionMatrix*v; if(k<=0.||vis<=0.) gl_Position=vec4(2.,2.,2.,1.); }`,
      fragmentShader: `varying vec2 q; varying vec3 c; varying float vk; void main(){ float r=dot(q,q); if(r>1.) discard; float a; if(vk>1.5) a=exp(-r*26.)*.95+exp(-r*5.)*.09*(1.-r); else if(vk>.5){ a=exp(-r*70.)*1.6+exp(-r*12.)*.16*(1.-r); vec2 b=abs(q); a+=(exp(-b.x*34.)*exp(-b.y*5.)+exp(-b.y*34.)*exp(-b.x*5.))*.55*(1.-r); } else { a=(1.-r); a=a*a*.9; } gl_FragColor=vec4(c*a*2.05,0.); }` });
    const letters = mesh(geo, m, 22);
    // мягкое сияние под буквами: держит читаемость поверх Млечного Пути и гасит падающие звёзды, пролетающие за строкой
    const gc = document.createElement('canvas'), tx = new THREE.CanvasTexture(gc); tx.minFilter = THREE.LinearFilter; tx.generateMipmaps = false;
    const gm = new THREE.ShaderMaterial({ uniforms: { ...u, t: { value: tx } }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `varying vec2 u; uniform sampler2D t; uniform float uT,uFade,uFlare,uLoose; void main(){ vec4 x=texture2D(t,u); float k=smoothstep(0.,.9,uT-1.15-u.x*.75)*uFade*(1.-uLoose), a=uFlare-abs(u.x-.5)*.5; if(a>0.) x.rg*=1.+1.1*smoothstep(0.,.2,a)*exp(-a*1.25); gl_FragColor=vec4((vec3(1.,.70,.36)*x.r*.23+vec3(1.,.62,.30)*x.g*.05)*k,min(.72,x.g*.40+x.r*.24)*k); }` });
    const glow = mesh(new THREE.PlaneGeometry(1, 1), gm, 21), cache = {}; let cur = 0;
    function build(asp) {
      const L = layout(asp), key = L.l.join('|'), W = Math.max(...L.l.map(width)), PAD = 0.7, TW = W + 2 * PAD, TH = (L.l.length - 1) * LH + 1 + 2 * PAD;
      if (!cache[key]) {
        const px = 72, cw = Math.ceil(TW * px), ch = Math.ceil(TH * px), c = document.createElement('canvas'); c.width = cw; c.height = ch; const g = c.getContext('2d', { willReadFrequently: true });
        const draw = (g2, k, dx = 0) => { g2.font = `${px * k}px ${FONT}`; g2.textBaseline = 'alphabetic'; g2.textAlign = 'center'; g2.lineJoin = 'round'; L.l.forEach((s, i) => { const x = cw * k / 2 + dx, y = (PAD + 0.76 + i * LH) * px * k; g2.lineWidth = px * k * 0.022; g2.strokeText(s, x, y); g2.fillText(s, x, y); }); };
        g.fillStyle = g.strokeStyle = '#fff'; draw(g, 1); const d = g.getImageData(0, 0, cw, ch).data, on = (x, y) => x >= 0 && y >= 0 && x < cw && y < ch && d[((y | 0) * cw + (x | 0)) * 4 + 3] > 110;
        // звёзды: сперва по контуру букв, затем по заливке; равномерно, без слипания
        const r = rng(424), pts = [], cell = 2, grid2 = new Map(), far = (x, y, md) => { const i = Math.floor(x / cell), j = Math.floor(y / cell), n = Math.ceil(md / cell); for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) { const p = grid2.get((i + a) * 4096 + j + b); if (p && (p[0] - x) ** 2 + (p[1] - y) ** 2 < md * md) return false; } return true; }, put = (x, y, e) => { grid2.set(Math.floor(x / cell) * 4096 + Math.floor(y / cell), [x, y]); pts.push([x, y, e]); };
        const sp = px * (det < 0.7 ? 0.034 : 0.028); const edge = [], fill = []; for (let y = 1; y < ch - 1; y++) for (let x = 1; x < cw - 1; x++) if (on(x, y)) (on(x - 1, y) && on(x + 1, y) && on(x, y - 1) && on(x, y + 1) ? fill : edge).push([x + 0.5, y + 0.5]);
        const shuf = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }; for (const [x, y] of shuf(edge)) if (pts.length < cap && far(x, y, sp * (0.9 + 0.9 * r()))) put(x, y, 1); for (const [x, y] of shuf(fill)) if (pts.length < cap && far(x, y, sp * 1.25)) put(x, y, 0);
        // холст сияния: R — узкий ореол, G — широкий; тень вместо filter (работает и в Safari)
        const k = Math.min(1, 1000 / cw), o = document.createElement('canvas'); o.width = Math.ceil(cw * k); o.height = Math.ceil(ch * k); const g2 = o.getContext('2d'); g2.fillStyle = '#000'; g2.fillRect(0, 0, o.width, o.height); g2.globalCompositeOperation = 'lighter'; for (const [col, b, n] of [['#f00', 0.03, 2], ['#0f0', 0.42, 2]]) for (let i = 0; i < n; i++) { g2.save(); g2.shadowColor = col; g2.shadowBlur = b * px * k * 2; g2.shadowOffsetX = o.width * 2; g2.fillStyle = g2.strokeStyle = '#000'; draw(g2, k, -o.width * 2); g2.restore(); }
        cache[key] = { cw, ch, px, pts, cv: o };
      }
      const C = cache[key], r = rng(8128), n = C.pts.length, order = C.cw, em = (p) => [(p[0] - C.cw / 2) / C.px, -(p[1] - C.ch / 2) / C.px]; place(END, 0, L.yc, L.D, tu.uO.value); tu.uK.value = L.f; tu.uB.value.set(W, TH - 2 * PAD);
      C.pts.forEach((p, i) => { const [X, Y] = em(p), big = r() < 0.022, a = r() * TAU, d = 12 + Math.sqrt(r()) * 34, sx = Math.cos(a) * d, sz = -8 + Math.sin(a) * d * 0.75; aS.setXYZ(i, sx, Math.max(6, ground(sx, sz)) + r() * 3, sz); aE.setXYZW(i, X, Y, 0, (big ? 0.36 : 0.105 + 0.2 * Math.pow(r(), 2.2) + (p[2] ? 0 : 0.03))); aR.setXYZW(i, 0.05 + 0.62 * (p[0] / order) + 0.12 * r(), r(), big ? 1 : 0, r() < 0.55 ? r() * 0.45 : 0.45 + 0.55 * r()); });
      // пыль: срывается со звёзд строки и садится на снег, который видно в кадре: крыша, терраса, склон у ног
      const q = V(), dir = V(); for (let i = 0; i < DUST; i++) {
        if (i % 5 < 2) { const x = lerp(-17, 24, r()) * Math.min(1, 0.35 + 0.6 * asp), [y, z] = roof(x); q.set(x, y + 0.05, z - 0.3 - r() * 1.6); }
        else { place(END, (r() * 2 - 1) * 0.98, -0.06 - 0.62 * r() ** 1.5, 1, dir).sub(END.p); let s = 6; do { q.copy(END.p).addScaledVector(dir, s); s += 0.35; } while (s < 90 && q.y > ground(q.x, q.z)); q.y = Math.max(q.y, ground(q.x, q.z)) + 0.06; }
        const [X, Y] = em(C.pts[Math.floor(r() * n)]), j = n + i; aS.setXYZ(j, q.x, q.y, q.z); aE.setXYZW(j, X, Y, 18 + Math.floor(r() * 9), 1.6 + 1.7 * r() ** 2); aR.setXYZW(j, r(), r(), 2, r());
      }
      geo.instanceCount = n + DUST; aS.needsUpdate = aE.needsUpdate = aR.needsUpdate = true; gc.width = C.cv.width; gc.height = C.cv.height; gc.getContext('2d').drawImage(C.cv, 0, 0); tx.dispose(); tx.needsUpdate = true;
      glow.matrixAutoUpdate = false; glow.matrix.makeBasis(CAM.r.clone().multiplyScalar(TW * L.f), CAM.u.clone().multiplyScalar(TH * L.f), CAM.f.clone().negate()).setPosition(tu.uO.value.clone().addScaledVector(CAM.f, 0.4)); glow.matrixWorldNeedsUpdate = true; text.L = L;
    }
    const h = V(), text = { L: null, build, show(v) { letters.visible = glow.visible = v; }, hit(p, out) { const O = tu.uO.value, d = h.subVectors(O, EYE.p).dot(CAM.f); h.subVectors(p, EYE.p); h.multiplyScalar(d / h.dot(CAM.f)).add(EYE.p).sub(O); out.x = h.dot(CAM.r) / tu.uK.value; out.y = h.dot(CAM.u) / tu.uK.value; } }; return text; // hit — точка строки на луче из глаза через p
  }

  // ==================== созвездия, близкие звёзды и падающие звёзды: один меш ====================
  function skyField() {
    // рисунки созвездий: точки [x,y,яркость] и рёбра
    const DIP = { p: [[-1.5, 0.35, 1], [-0.95, 0.5, 0.9], [-0.5, 0.32, 0.9], [0, 0.12, 0.7], [0.1, -0.38, 0.9], [0.78, -0.48, 1], [0.86, 0.12, 1.1]], e: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 3]] }, CAS = { p: [[-1, 0.35, 0.9], [-0.5, -0.3, 1.1], [0, 0.12, 1], [0.45, -0.42, 1.1], [1, 0.2, 0.8]], e: [[0, 1], [1, 2], [2, 3], [3, 4]] }, ORI = { p: [[-0.55, 0.95, 1.2], [0.45, 0.85, 0.9], [-0.2, 0.05, 0.9], [0, 0.0, 1], [0.2, -0.06, 0.9], [-0.42, -0.85, 0.9], [0.6, -0.95, 1.25], [0, 1.3, 0.6]], e: [[0, 2], [1, 4], [2, 3], [3, 4], [2, 5], [4, 6], [0, 7], [1, 7]] }, LYR = { p: [[0, 0.7, 1.3], [0.28, 0.32, 0.6], [-0.1, 0.22, 0.7], [0.35, -0.5, 0.8], [0.02, -0.62, 0.8]], e: [[0, 1], [0, 2], [1, 2], [1, 3], [2, 4], [3, 4]] };
    const NM = 56, NS = 480, { g, a: { aA, aB, aC } } = quads(NM + NS + 80, { aA: 4, aB: 4, aC: 4 });
    // вид aC.x: 0 — линия созвездия, 1 — его звезда, 2 — близкая звезда неба (aA — направление и глубина), 3 — падающая (aA.w — возраст, aB.w — длительность), 4 — она же со следом, 5 — вспышка под пальцем
    const m = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, ...ADD, vertexShader: `attribute vec4 aA,aB,aC; uniform mat3 uSkyR; uniform vec2 uTilt; uniform float uT,uW,uPx,uFade,uIn; varying vec2 q; varying vec4 k,h; varying vec3 c; const float PI2=6.2831853;
      void main(){ q=position.xy; h=vec4(0.); c=vec3(1.); float b=1.; vec4 A=modelViewMatrix*vec4(aA.xyz,1.), B=modelViewMatrix*vec4(aB.xyz,1.), v; vec2 d=normalize(B.xy/-B.z-A.xy/-A.z+vec2(1e-6)), n=vec2(-d.y,d.x);
        if(aC.x<.5){ float gr=clamp((uT-aC.z)/.45,0.,1.); vec4 E=mix(A,B,gr); v=mix(A,E,q.x*.5+.5); float w=max(aC.w,1.0*uPx*-v.z); v.xy+=n*q.y*w; b=aC.y*uFade*step(.001,gr)*min(1.,aC.w/w*1.4); gl_Position=projectionMatrix*v; }
        else if(aC.x<1.5){ float on=smoothstep(0.,.35,uT-aC.z), tw=1.+.25*sin(PI2*(uW*floor(42.+76.*fract(aC.z*7.3))+aC.z*6.4)); v=A; v.xy+=q*aC.w*(.6+.4*on); b=aC.y*on*tw*uFade; gl_Position=projectionMatrix*v; }
        else if(aC.x<2.5){ vec3 D=aA.xyz*uSkyR; v=viewMatrix*vec4(D*50.,0.); v.xy-=uTilt*aA.w*50.; float ph=aB.w*PI2, tw=.72+.28*sin(PI2*uW*aB.z+ph), gl=pow(.5+.5*sin(PI2*uW*floor(aB.z*.37)+ph*3.+uTilt.x*(5.+4.*aB.w)+uTilt.y*(7.-3.*aB.w)),6.); // чем ближе звезда, тем сильнее сдвиг; лучи вспыхивают при наклоне
          float w=max(aC.w*50.,uPx*50.*1.05); h=vec4(aB.y*(.35+1.1*gl),0.,0.,0.); v.xy+=q*w*9.; c=mix(mix(vec3(1.,.66,.40),vec3(1.,.93,.84),smoothstep(0.,.45,aB.x)),vec3(.62,.79,1.),smoothstep(.45,1.,aB.x)); c*=1.+.16*gl*sin(vec3(0.,2.1,4.2)+ph*9.+uTilt.x*14.+PI2*uW*40.); b=aC.y*tw*(1.+.8*gl*aB.y)*smoothstep(.0,.22,D.y)*uIn; gl_Position=projectionMatrix*v; gl_Position.z=gl_Position.w*.99999; }
        else if(aC.x<4.5){ float tr=step(3.5,aC.x), tau=mix(.21,1.5,tr), ag=aA.w, du=aB.w, hd=min(1.,ag/du), f0=clamp((ag-tau*4.5)/du,0.,1.), len=length(B.xyz-A.xyz), side=step(0.,q.x); v=mix(A,B,mix(f0,hd,side)); float w=max(aC.w,1.05*uPx*-v.z), W=7.; v.xy+=n*q.y*w*W+d*(side*2.-1.)*w*W;
          h=vec4(mix(f0,hd,side)+(side*2.-1.)*w*W/len, q.y*W, len/w, tau); k=vec4(aC.x,ag,du,hd); c=vec3(aC.z,fract(aA.x*3.7+aA.y),0.); b=aC.y*uIn*min(1.,aC.w/w*1.2)*step(f0,.9999); gl_Position=projectionMatrix*v; gl_Position.z=gl_Position.w*.99999; }
        else { v=A; v.xy+=q*aC.w; h.x=aA.w; b=aC.y*uIn; gl_Position=projectionMatrix*v; gl_Position.z=-gl_Position.w*.99; }
        if(aC.x<2.5||aC.x>4.5) k=vec4(aC.x,0.,0.,0.); c*=b; h.w=aC.x>2.5&&aC.x<4.5?h.w:b; if(b<=0.) gl_Position=vec4(2.,2.,2.,1.); if(aC.x>2.5&&aC.x<4.5) c=vec3(aC.z,fract(aA.x*3.7+aA.y),b); }`,
      fragmentShader: `varying vec2 q; varying vec4 k,h; varying vec3 c;
      float glint(vec2 p, float a, float b){ return exp(-p.x*a)*exp(-p.y*b)+exp(-p.y*a)*exp(-p.x*b); }
      void main(){ vec3 o; float r=dot(q,q);
        if(k.x<.5) o=vec3(1.,.80,.50)*c*(1.-q.y*q.y)*(.55+.45*smoothstep(1.,.75,abs(q.x)));
        else if(k.x<1.5){ if(r>1.) discard; o=vec3(1.,.90,.72)*c*(exp(-r*60.)*1.8+exp(-r*9.)*.13*(1.-r)+glint(abs(q),38.,5.)*.5*(1.-r)); }
        else if(k.x<2.5){ if(r>1.) discard; vec2 p=abs(q); o=c*(exp(-r*62.)*1.5+exp(-r*8.)*.09*(1.-r)*(.4+h.x)+h.x*(1.-r)*(glint(p,42.,4.6)*.42+glint(abs(vec2(p.x+p.y,p.x-p.y))*.7071,46.,11.)*.13)); }
        else if(k.x<4.5){ // голова летит, след — свет, оставшийся на месте: гаснет, расплывается, у болида ещё и клубится
          float f=h.x, tau=h.w, ag=k.y, du=k.z, hd=k.w, tr=step(3.5,k.x), age=max(0.,ag-f*du), y=h.y+tr*min(age,3.)*.55*(sin(f*11.+c.y*40.+age*.7)+.45*sin(f*27.-age*.9)); float x=(f-hd)*h.z;
          float L=smoothstep(0.,.42,f)*(1.-smoothstep(mix(.7,.88,tr),1.,f))*(1.+tr*(.9*exp(-pow((f-.6)*18.,2.))+1.6*exp(-pow((f-.84)*22.,2.)))), Lh=smoothstep(0.,.3,hd)*(1.-.8*smoothstep(.8,1.,hd))*(1.+tr*(.5*exp(-pow((hd-.6)*14.,2.))+1.1*exp(-pow((hd-.84)*16.,2.))));
          float wd=mix(.35+.75*exp(-age*7.),.75+age*1.1,tr), a=step(0.,f)*step(f,hd)*L*exp(-age/tau)*exp(-y*y/(wd*wd))/(1.+tr*age*2.6)*mix(1.,.76+.24*sin(f*41.+sin(f*17.)*2.)*min(1.,age),tr);
          float e=x*x*.55+h.y*h.y, al=1.-smoothstep(du,du+.14,ag), he=Lh*al*(exp(-e*1.5)*2.6+exp(-sqrt(e)*1.15)*.30)*smoothstep(7.,4.,length(vec2(x,h.y)));
          vec3 hot=mix(vec3(.86,.94,1.),vec3(1.,.93,.80),c.x), cool=mix(vec3(.30,.52,1.),mix(vec3(1.,.50,.20),mix(vec3(.92,.70,.56),vec3(.50,.70,.92),smoothstep(.5,2.2,age)),tr),c.x); o=(mix(cool,hot,exp(-age*mix(6.,1.5,tr)))*a+hot*he)*c.z; }
        else { if(r>1.) discard; float g=h.x; o=vec3(1.,.93,.80)*(exp(-r*110.)*2.4+glint(abs(q),64.,6.)*.8+exp(-r*7.)*.10*(1.-r))*exp(-g*5.5); // искры веером, как от бенгальского огня, и вниз
          for(int i=0;i<11;i++){ float n=float(i), j=fract(sin(n*12.9+3.)*43.7), R=(1.-exp(-g*4.2))*(.28+.5*j); vec2 p=q-vec2(cos(n*2.4+j),sin(n*2.4+j))*R+vec2(0.,g*g*.34); o+=mix(vec3(1.,.90,.70),vec3(1.,.66,.30),j)*exp(-dot(p,p)*1500.)*2.2*exp(-g*(1.7+1.4*j)); }
          o*=c*smoothstep(1.,.8,r)*min(1.,g*16.); }
        gl_FragColor=vec4(o,0.); }` });
    mesh(g, m, 20); const live = new Map(), fl = obsScene.children.filter((o) => o.isPointLight).pop(), head = V(); let frame = 0;
    { // близкие звёзды: разная глубина, яркость, цвет и темп; самых ярких — с лучами — немного
      const r = rng(733); for (let i = NM; i < NM + NS; i++) { const y = r() * 2 - 1, a = r() * TAU, s = Math.sqrt(1 - y * y), mag = r() ** 2.6, sp = mag > 0.55 ? 1 : mag > 0.25 ? 0.35 : 0; aA.setXYZW(i, Math.cos(a) * s, y, Math.sin(a) * s, 0.006 + 0.05 * r() * (0.4 + 0.6 * mag)); aB.setXYZW(i, r(), sp, Math.floor(36 + 120 * r() * (1 - 0.6 * mag)), r()); aC.setXYZW(i, 2, 0.45 + 1.15 * mag, 0, 0.0011 + 0.0014 * mag); } }
    function build(asp) { // [фигура, x, y (доли экрана), размер (доля высоты), наклон, задержка]
      const nar = asp < 1, set = nar ? [[CAS, -0.42, 0.86, 0.085, 0.25, 2.3], [LYR, 0.62, 0.88, 0.07, -0.2, 2.6]] : [[DIP, -0.7, 0.62, 0.17, 0.22, 2.1], [CAS, 0.68, 0.66, 0.15, -0.18, 2.35], [ORI, -0.8, 0.12, 0.12, 0.2, 2.6], [LYR, 0.86, 0.22, 0.11, 0.1, 2.75]]; let i = NM + NS; const D = nar ? 58 : 70;
      for (const [f, cx, cy, s, rot, dl] of set) { const W = f.p.map(([x, y]) => { const X = (x * Math.cos(rot) - y * Math.sin(rot)) * s, Y = (x * Math.sin(rot) + y * Math.cos(rot)) * s, d = place(END, cx + X / asp, cy + Y, 1).sub(CAM.p); let L = D; const c = CAM.p.clone().sub(V(0, 24, 0)), len = d.length(); d.normalize(); const bb = c.dot(d), cc = c.lengthSq() - 66 * 66; L = Math.min(L * len, -bb + Math.sqrt(Math.max(0, bb * bb - cc))); return CAM.p.clone().addScaledVector(d, L); });
        const pull = (a, b, k) => a.clone().lerp(b, clamp(k / a.distanceTo(b), 0, 0.4)); f.e.forEach(([a, b], n) => { const A = pull(W[a], W[b], 0.7), Bq = pull(W[b], W[a], 0.7); aA.setXYZW(i, A.x, A.y, A.z, 0); aB.setXYZW(i, Bq.x, Bq.y, Bq.z, 0); aC.setXYZW(i, 0, 0.34, dl + n * 0.09, 0.055); i++; }); f.p.forEach((p, n) => { aA.setXYZW(i, W[n].x, W[n].y, W[n].z, 0); aB.setXYZW(i, W[n].x, W[n].y, W[n].z, 0); aC.setXYZW(i, 1, 1.25 * p[2], dl + n * 0.07, 1.25 * (0.7 + 0.4 * p[2])); i++; }); }
      g.instanceCount = i;
    }
    function update(S) { // летящим сейчас — места в начале буфера; путь в мире фиксируется при рождении, чтобы звезда не ехала за камерой
      const t = S.t; let i = 0, taps = 0, lit = 0, r = 0, gr = 0, bl = 0; frame++; head.set(0, 0, 0); for (const v of u.uTap.value) v.z = -1;
      for (const m of falling(t - LIFE, t, S)) {
        const a = t - m.t; if (i === NM || a > m.d + (m.train ? 5.4 : 0.95)) continue; let e = live.get(m.t);
        if (!e) { const F = S.mode === 'free' || m.wish ? EYE : END; live.set(m.t, e = { a: place(F, m.x, m.y, 60), b: place(F, m.X, m.Y, 60) }); } e.n = frame;
        aA.setXYZW(i, e.a.x, e.a.y, e.a.z, a); aB.setXYZW(i, e.b.x, e.b.y, e.b.z, m.d); if (m.wish && m.sub) { aC.setXYZW(i, 5, 1.5, m.c, 4.6 * EYE.ty / 0.55); const v = u.uTap.value[taps++ & 3]; text.hit(e.a, v); v.z = a; } else aC.setXYZW(i, m.train ? 4 : 3, m.b, m.c, (m.train ? 0.14 : 0.06 + 0.025 * m.b) * (0.3 + 1.27 * END.ty)); i++;
        const p = m.sub ? 0 : smooth(1.2, FULL, m.b) * smooth(0, 0.5 * m.d, a) * (1 - smooth(m.d, m.d + 0.3, a)) * (m.train ? 1 + 1.2 * Math.exp(-(((a / m.d - 0.84) * 12) ** 2)) : 0.8) * S.inside; if (p > 0.001) { const k = Math.min(1, a / m.d); lit += p; r += p; gr += p * lerp(0.92, 0.8, m.c); bl += p * lerp(1.05, 0.55, m.c); head.x += p * lerp(e.a.x, e.b.x, k); head.y += p * lerp(e.a.y, e.b.y, k); head.z += p * lerp(e.a.z, e.b.z, k); }
      }
      for (let j = i; j < NM; j++) aC.setXYZW(j, 3, 0, 0, 0); aA.needsUpdate = aB.needsUpdate = aC.needsUpdate = true; for (const [k, e] of live) if (e.n !== frame) live.delete(k);
      // яркая звезда на миг подсвечивает снег, купол и хлопья: берём четвёртый огонь салюта — под звёздами он не занят, новых источников нет
      if (lit > 0) { head.multiplyScalar(1 / lit); S.fw.pos[3].set(head.x, head.y, head.z, 1); S.fw.col[3].setRGB(r * 0.16, gr * 0.16, bl * 0.16); fl.position.copy(head); fl.color.setRGB(r / lit, gr / lit, bl / lit); fl.intensity = 6 * lit; }
    }
    return { build, update };
  }

  // ==================== кадр ====================
  const M4 = new THREE.Matrix4(), off = V(); let cur = 0;
  return {
    get layout() { return text.L; },
    idle() { gu.uSkyR.value.identity(); gu.uSkyP.value.set(0, 0, 0); }, // в городе небо стоит
    update(S, fade) { // fade — видно ли приглашение: в свободном режиме строка гаснет, небо живёт дальше
      const t = S.t, { cam } = S, e = cam.matrixWorld.elements; cam.updateMatrixWorld(); END.ty = tanV(cam.aspect); END.tx = END.ty * cam.aspect; EYE.p.copy(cam.position); EYE.r.set(e[0], e[1], e[2]); EYE.u.set(e[4], e[5], e[6]); EYE.f.set(-e[8], -e[9], -e[10]); EYE.ty = Math.tan(cam.fov * Math.PI / 360); EYE.tx = EYE.ty * cam.aspect;
      if (Math.abs(cam.aspect - cur) > 0.004) { cur = cam.aspect; text.build(cur); sky.build(cur); }
      u.uT.value = t - T.text; u.uW.value = ((t / LOOP) % 1 + 1) % 1; u.uFade.value = fade; u.uIn.value = S.inside * S.inside; u.uPx.value = 2 * EYE.ty / Math.max(1, pipe.size[1]); u.uFlare.value = S.tornAt === null ? -1 : t - S.tornAt - 0.05;
      // встряски: небо качается, как вода в шаре, буквы рассыпаются; сияние под ними гаснет, пока звёзды не вернутся
      let sway = 0, loose = 0; u.uS.value.forEach((v, i) => { const s = S.stirs[i]; if (!s) { v.set(-1, 0, 0, 1); return; } const a = t - s.t, h = hash(s.t * 3.1), d = h < 0.5 ? -1 : 1; v.set(a, s.k, h, d); if (a > 0 && a < 6) { sway += d * s.k * Math.sin(a * 4.2) * Math.exp(-a * 1.1); loose = Math.max(loose, smooth(0, 0.28, a) * (1 - smooth(2.5, 3.3, a)) * Math.min(1, s.k * 1.6)); } });
      u.uLoose.value = loose; u.uTilt.value.set(S.tilt.x + sway * 0.9, S.tilt.y + sway * 0.25); text.show(fade > 0.003 && t > T.text);
      gu.uSkyR.value.setFromMatrix4(M4.makeRotationAxis(POLE, ((t - 26) * TURN) % TAU)); off.copy(EYE.r).multiplyScalar(u.uTilt.value.x * 0.03).addScaledVector(EYE.u, u.uTilt.value.y * 0.03); gu.uSkyP.value.copy(off).applyMatrix3(gu.uSkyR.value); // даль едет за взглядом — кажется глубже
      sky.update(S);
    },
  };
}
