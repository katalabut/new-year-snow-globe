// Билет на двоих с отрывным корешком. Бумага и фольга живут в своём маленьком WebGL-холсте: только так бумага гнётся, а золото ловит свет от наклона телефона.
// Текст, фокус и нажатия — обычные кнопки и абзацы поверх. Всё движение — функция S.t и момента отрыва S.tornAt.
import * as THREE from 'three';
import { clamp, smooth, lerp, rng, hash } from './layout.js';
import { T } from './timeline.js';

const SERIF = 'Georgia,"Palatino Linotype","Book Antiqua","Times New Roman",serif', NUM = '"Bodoni 72","Palatino Linotype",Palatino,"Times New Roman",serif'; // у Georgia цифры «пляшут» и мельчают: для даты берём те, что в рост заглавных
const STRIP = 9, DIST = 1100, f2 = (x) => +x.toFixed(2); // полоска, которая остаётся на билете; расстояние до глаза для перспективы, px

// ================= рисунок =================
// Контур билета с вогнутыми уголками и вырезами у перфорации; i — отступ внутрь (для тонкой рамки), p — место перфорации
function outline(w, h, p, tall, i = 0, r = 11, n = 8) {
  const R = r + i, c = Math.sqrt(R * R - i * i), N = n + i, m = Math.sqrt(N * N - i * i), a = (rr, x, y) => `A${f2(rr)} ${f2(rr)} 0 0 0 ${f2(x)} ${f2(y)}`, L = (x, y) => `L${f2(x)} ${f2(y)}`;
  return new Path2D(`M${f2(c)} ${f2(i)}` + (tall ? '' : L(p - m, i) + a(N, p + m, i)) + L(w - c, i) + a(R, w - i, c) + (tall ? L(w - i, p - m) + a(N, w - i, p + m) : '') + L(w - i, h - c) + a(R, w - c, h - i)
    + (tall ? '' : L(p + m, h - i) + a(N, p - m, h - i)) + L(c, h - i) + a(R, i, h - c) + (tall ? L(i, p + m) + a(N, i, p - m) : '') + L(i, c) + a(R, c, i) + 'Z');
}
const star = (x, y, s) => { const k = s * 0.2; return `M${f2(x)} ${f2(y - s)}L${f2(x + k)} ${f2(y - k)}L${f2(x + s)} ${f2(y)}L${f2(x + k)} ${f2(y + k)}L${f2(x)} ${f2(y + s)}L${f2(x - k)} ${f2(y + k)}L${f2(x - s)} ${f2(y)}L${f2(x - k)} ${f2(y - k)}Z`; };
// Гравюра 120×120: купол с раскрытой щелью, телескоп, сосны, Кассиопея. [контур, толщина, сила, пунктир | заливка]
const ENGRAVING = (() => {
  const pine = (x, y, s) => `M${x} ${y}v${-13 * s}M${x - 7 * s} ${y - 7 * s}q${7 * s} ${-6 * s} ${14 * s} 0M${x - 5.5 * s} ${y - 10.5 * s}q${5.5 * s} ${-5 * s} ${11 * s} 0M${x - 3.6 * s} ${y - 14 * s}q${3.6 * s} ${-4 * s} ${7.2 * s} 0`;
  let ribs = '', hat = ''; for (const k of [-0.92, -0.72, 0.42, 0.68, 0.9]) ribs += `M${f2(62 + 30 * k)} 88Q${f2(62 + 31 * k)} ${f2(66 - 6 * Math.abs(k))} ${f2(62 + 9 * k)} ${f2(58.6 + 1.5 * Math.abs(k))}`; for (let i = 0; i < 9; i++) hat += `M${f2(79 + i * 1.7)} ${f2(66 + i * 2.2)}l${f2(3.2 + i * 0.35)} ${f2(4.2 + i * 0.35)}`;
  const st = [[14, 22, 3.6], [31, 34, 4.4], [45, 19, 3.8], [62, 30, 4.8], [79, 14, 3.4]];
  return [['M' + st.map((s) => `${s[0]} ${s[1]}`).join('L'), 0.8, 0.6, [2.4, 1.7]], [st.map((s) => star(...s)).join(''), 0, 1], [`M32 88A30 30 0 0 1 92 88M52 80L59.5 62.5L64 64.4L57 81.5ZM54.6 86v-5M58 86v-4M29 88h66v4H29zM31 92v13h62V92M56 105v-6h6v6${ribs}${pine(18, 105, 1)}${pine(105, 105, 1.15)}${pine(112, 106, 0.75)}`, 0.85, 1],
    ['M49 87C49 72 51 63 56 57.8M66 88C66 74 65.5 65 63.5 58M12 105h96', 1.15, 1], [`${hat}M0 109.5q22-5.5 44-1.2t44-.6 32 0`, 0.8, 0.6], ['M36 96.5h6M46 96.5h6M56 96.5h6M66 96.5h6M76 96.5h6M84 96.5h4M36 101h6M46 101h6M66 101h6M76 101h6M84 101h4', 0.8, 0.75]];
})();
// Строка из двух шрифтов: цифры отдельно
const runs = (s) => s.split(/(\d[\d:.]*)/).filter(Boolean), font = (q, z, it) => `${it ? 'italic ' : ''}${f2(z)}px ${/^\d/.test(q) ? NUM : SERIF}`;
const width = (g, s, z, it) => runs(s).reduce((a, q) => { g.font = font(q, z, it); return a + g.measureText(q).width; }, 0);
function put(g, s, x, y, z, { it, al = 0, sp = 0 } = {}) { // al: 0 — влево, 0.5 — по центру, 1 — вправо; sp — разрядка
  const list = sp ? [...s] : runs(s); let w = sp ? list.reduce((a, q) => { g.font = font(q, z, it); return a + g.measureText(q).width + sp; }, -sp) : width(g, s, z, it); x -= w * al;
  for (const q of list) { g.font = font(q, z, it); g.fillText(q, x, y); x += g.measureText(q).width + sp; } return w;
}
const fit = (g, s, z, max, it) => Math.min(z, z * max / Math.max(1, width(g, s, z, it)));
function wrap(g, s, z, max, it) { // строки примерно одной длины, без одинокого слова в конце и предлогов на краю
  const cut = (lim) => { const out = ['']; for (const w of s.replace(/(^| )([^ ]{1,2}) (?=[^ ])/g, '$1$2\u00a0').split(' ')) { const t = out[out.length - 1] ? out[out.length - 1] + ' ' + w : w; if (width(g, t, z, it) > lim && out[out.length - 1]) out.push(w); else out[out.length - 1] = t; } return out; };
  const n = cut(max).length; let lim = max; while (n > 1 && lim > max * 0.4 && cut(lim * 0.96).length === n) lim *= 0.96; return cut(lim);
}
const vn = (x, k) => { const i = Math.floor(x), f = x - i; return lerp(hash(i + k), hash(i + 1 + k), f * f * (3 - 2 * f)) - 0.5; };
const tearAt = (u) => clamp(8 * vn(u * 0.031, 3) + 4.2 * vn(u * 0.12, 40) + 2 * vn(u * 0.43, 90), -5.5, 6); // где на самом деле прошёл разрыв относительно перфорации
const coreAt = (u) => 1.1 + 4.4 * Math.max(0, vn(u * 0.055, 200) + 0.22); // ширина белой сердцевины бумаги на разрыве

// ================= шейдеры =================
const VERT = `uniform vec4 uBox; uniform vec2 uMid; uniform mat3 uLean; uniform vec3 uShift;
  vec4 proj(vec3 p){ p=uLean*(p-vec3(uMid,0.))+uShift; float w=(${DIST}.-p.z)/${DIST}.; vec2 q=(p.xy+(uMid-uBox.xy)*w)/uBox.zw*2.-w; return vec4(q.x,-q.y,-p.z*.0008*w,w); }\n`;
const NOISE = `float h21(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
  float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y); }\n`;
const TICKET = `uniform sampler2D tInk,tFoil; uniform vec2 uSize,uTilt; uniform float uDate,uPx; uniform vec3 uSweep; varying vec2 vP;
  float mask(vec2 p,float l){ vec2 m=textureLod(tFoil,p/uSize,l).rg; return m.r+m.g*uDate; }
  void main(){
    vec4 ink=texture2D(tInk,vP/uSize); vec2 mm=texture2D(tFoil,vP/uSize).rg; float m=min(1.,mm.r+mm.g*uDate), l=log2(uPx)+.9;
    ink.rgb*=.965+.07*h21(floor(vP*uPx));
    // тиснение: край фольги скруглён, под ним — тонкая тень
    vec2 g=vec2(mask(vP-vec2(1.1,0.),l)-mask(vP+vec2(1.1,0.),l),mask(vP-vec2(0.,1.1),l)-mask(vP+vec2(0.,1.1),l));
    ink.rgb*=1.-.55*clamp(mask(vP-vec2(1.,1.6),l)-m,0.,1.);
    // фольга чуть волнистая и отражает тёплые окна комнаты: полосы едут вместе с наклоном
    vec2 wob=vec2(vn(vP*.021),vn(vP*.021+9.))-.5; float x=vP.x/uSize.x, u=x*.85+vP.y/uSize.x*.75+dot(wob,vec2(.34,.2))-dot(g,vec2(.16,.24))+uTilt.x*.42-uTilt.y*.3;
    float a=.5+.5*cos(6.2832*(u*1.35-.52)), b=pow(.5+.5*cos(6.2832*(u*2.9-.1)),6.), L=.29+.5*a*a+.3*b;
    float s=(vP.x+vP.y*.55-uSweep.x)/uSweep.z, lit=mix(mix(.36,1.,smoothstep(.35,-.5,s)),1.,step(uSweep.y,0.)); // дата загорается, когда по ней прошёл свет
    L=L*mix(1.,lit,mm.g)+abs(uSweep.y)*exp(-s*s*5.)*.75;
    float gl=h21(floor(vP*uPx*.5)); L+=smoothstep(.93,1.,.5+.5*sin(gl*40.+(uTilt.x*5.+uTilt.y*4.)+u*9.))*step(.82,gl)*.22;
    L+=dot(g,normalize(vec2(-.55,-.85)+uTilt*vec2(-.5,.5)))*.34;
    vec3 c=mix(vec3(.50,.30,.11),vec3(.86,.63,.30),smoothstep(0.,.38,L)); c=mix(c,vec3(.985,.86,.60),smoothstep(.34,.74,L)); c=mix(c,vec3(1.,.985,.93),smoothstep(.74,1.2,L));
    vec3 col=mix(ink.rgb,c*ink.a,m); col+=vec3(1.,.86,.62)*abs(uSweep.y)*exp(-s*s*3.)*.085*ink.a; // тот же свет скользит и по бумаге
    gl_FragColor=vec4(col,ink.a); }`;
const PAPER = `uniform sampler2D tCpn,tTorn; uniform vec4 uRect; uniform vec2 uLen; uniform float uTip,uA,uPx; varying vec2 vP,vS; varying vec3 vN; varying float vH;
  float torn(out float core){ vec2 t=texture2D(tTorn,vec2((uLen.y>0.?uLen.x-vS.x:vS.x)/uLen.x,(vS.y+${STRIP}.)/${2 * STRIP}.)).rg; float k=vS.y>${STRIP}.?0.:smoothstep(uTip+1.,uTip-3.,vS.x); core=t.g*k*smoothstep(uTip,uTip-34.,vS.x); return mix(1.,t.r,k); }\n`;
const FRONT = `void main(){ float core,k=torn(core); vec4 c=texture2D(tCpn,(vP-uRect.xy)/uRect.zw)*k; if(c.a<.02) discard; vec3 n=normalize(vN); float back=step(n.z,0.); if(back>.5) n=-n;
    vec3 rgb=mix(c.rgb,mix(vec3(.985,.93,.81)*c.a,c.rgb,.11),back); rgb=mix(rgb,vec3(.985,.965,.92)*c.a,core*.85); rgb*=.972+.056*h21(floor(vP*uPx));
    vec3 l=normalize(vec3(-.42,-.62,.78)); float d=max(0.,dot(n,l)+.45)/(l.z+.45), sh=pow(max(0.,dot(n,normalize(l+vec3(0,0,1)))),24.);
    rgb*=mix(mix(.44,1.,min(1.1,d))*vec3(1.,.97+.03*d,.88+.12*d),vec3(1.,.955,.88)*(.68+.15*d+.28*pow(max(0.,dot(n,vec3(.62,.12,.77))),2.))*mix(.66,1.,smoothstep(0.,120.,vH)),back); // изнанку греет свет из окон, у сгиба темнее
    rgb+=c.a*sh*.05*(1.-n.z); gl_FragColor=vec4(rgb,c.a)*uA; }`;
const SHADOW = `uniform sampler2D tInk; uniform vec2 uSize; uniform float uOver; varying vec2 vQ; varying float vZ,vX;
  void main(){ float core,k=torn(core)*textureLod(tCpn,(vP-uRect.xy)/uRect.zw,clamp(log2(uPx*(1.+vZ*.12)),0.,5.)).a*texture2D(tInk,vQ/uSize).a; vec2 b=step(vec2(0.),vQ)*step(vQ,uSize); float on=1.-step(1.,vX), a=k*uA*b.x*b.y*mix(.052,.03*mix(1.,uOver,smoothstep(-.3,.1,vX)),on)*smoothstep(1.5,16.,vZ)*(1.-smoothstep(30.,260.,vZ)); gl_FragColor=vec4(vec3(.2,.11,.03)*on*a,a); }`;
const BITS_V = `attribute vec3 aV; attribute vec4 aB; uniform float uTau,uPx; varying vec3 vK; varying float vA;
  void main(){ float t=uTau-aB.x,q=clamp(t/aB.y,0.,1.); vec3 p=position; float glint=step(1.5,aB.w); vec3 end=vec3(0.,aB.w>.5?120.:230.,0.);
    p+=(1.-glint)*((aV-end)*(1.-exp(-2.6*max(t,0.)))/2.6+end*max(t,0.)); p.x+=(1.-glint)*sin(t*7.+aB.z*9.)*4.*q; float s=mix(aB.z,aB.z*sin(q*3.1416),glint);
    vA=step(0.,t)*step(t,aB.y)*(1.-smoothstep(.6,1.,q)); vK=vec3(aB.w,t,aV.x); gl_Position=proj(p); gl_PointSize=vA>0.?s*uPx/gl_Position.w:0.; }`;
const BITS_F = `varying vec3 vK; varying float vA;
  void main(){ vec2 p=gl_PointCoord*2.-1.; float t=vK.y,r=vK.z; vec4 c;
    if(vK.x>1.5){ float k=.05/(abs(p.x*p.y)*9.+.05)*(1.-smoothstep(.1,1.,length(p))); c=vec4(vec3(1.,.93,.76)*k,k*.2); }
    else { float a=r+t*(4.+3.*sin(r)); p=mat2(cos(a),-sin(a),sin(a),cos(a))*p; float fl=abs(cos(t*(9.+4.*sin(r*3.))+r)); p.y/=.3+.7*fl; float d=0.; for(int i=0;i<5;i++){ float f=float(i),q=f*1.257+.5*sin(r*5.+f*2.3); d=max(d,dot(p,vec2(cos(q),sin(q)))/(.34+.46*fract(sin(r*9.+f*4.1)*43.))); } float k=smoothstep(1.,.7,d); // угловатый клочок, у каждого свой
      c=vK.x>.5?vec4(mix(vec3(.66,.42,.16),vec3(1.,.95,.78),pow(fl,2.)),1.)*k:vec4(vec3(.95,.90,.79)*(.72+.28*fl),1.)*k; }
    gl_FragColor=c*vA; }`;

export function create(ctx, root, on = {}) {
  const c = ctx.config.invite || {}, text = (k, d = '') => String(c[k] ?? d), TX = { eye: text('eyebrow'), title: text('ticketTitle', 'Билет на двоих'), place: text('place'), where: text('where'), note: text('note'), coupon: text('coupon', 'Оторви и узнай когда'), date: text('date'), day: text('day'), time: text('time') };
  const el = document.createElement('section'); el.className = 'tk'; el.tabIndex = -1; el.setAttribute('aria-label', 'Приглашение');
  el.innerHTML = `<canvas class="tk-gl" aria-hidden="true"></canvas><div class="tk-text"><h2></h2><p></p><p></p><p></p></div><p class="tk-text tk-when" aria-live="polite"></p><button class="tk-coupon" type="button"></button>
    <button class="tk-x" type="button" aria-label="Свернуть приглашение"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg></button>`;
  root.append(el); const $ = (s) => el.querySelector(s), coupon = $('.tk-coupon'), when = $('.tk-when'), canvas = $('.tk-gl'), xb = $('.tk-x');
  [TX.title, TX.place, TX.where, TX.note].forEach((s, i) => { $('.tk-text').children[i].textContent = s; }); coupon.textContent = TX.coupon;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  // ---------- размещение: над кнопками, ниже пары на площадке ----------
  let G = null, PX = 1; const cv = {}; // G — размеры текущей раскладки, px
  const paper = (n, w, h, bg) => { const e = cv[n] ||= document.createElement('canvas'); e.width = Math.max(2, Math.round(w * PX)); e.height = Math.max(2, Math.round(h * PX)); const g = e.getContext('2d'); g.setTransform(e.width / w, 0, 0, e.height / h, 0, 0); if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); } return g; };
  function layout() {
    const stage = document.getElementById('stage'), W = stage?.clientWidth || innerWidth, H = stage?.clientHeight || innerHeight, hr = document.querySelector('.hud')?.getBoundingClientRect(), hudTop = hr && hr.height ? clamp(H - hr.top, 40, H * 0.4) : 64;
    const kind = W > H && H < 520 ? 'strip' : W > 640 ? 'wide' : 'tall', tall = kind === 'tall', bottom = Math.round(hudTop + (kind === 'strip' ? 7 : tall ? 9 : 12)), room = H * (kind === 'strip' ? 0.368 : tall ? 0.424 : 0.352) - bottom; // выше начинается площадка с парой
    const w = Math.round(tall ? Math.min(W - 20, 430) : kind === 'strip' ? Math.min(W * 0.76, 680) : Math.min(W - 32, clamp(room, 130, 300) * 4.55, 1140)), h = Math.round(tall ? clamp(room, 132, w * 0.68) : kind === 'strip' ? clamp(room, 72, 96) : clamp(room, 130, Math.min(300, w / 3.1)));
    const p = Math.round(tall ? clamp(h * 0.385, 54, 98) : w * (kind === 'strip' ? 0.42 : 0.48)), x0 = Math.round((W - w) / 2), side = Math.min(x0, Math.round(h * 0.42)), up = Math.round(tall ? h * 0.32 : Math.max(60, h * 0.56)); // поля холста: туда заходит поднятая бумага
    G = { kind, tall, w, h, p, L: tall ? w : h, D: (tall ? h : w) - p, r: kind === 'strip' ? 8 : 11, n: kind === 'strip' ? 6 : 8, box: [-side, -up, w + side * 2, h + up + bottom] };
    PX = Math.min(devicePixelRatio || 1, 3, Math.sqrt(2.2e6 / (G.box[2] * G.box[3])));
    el.classList.remove('strip', 'wide', 'tall'); el.classList.add(kind); Object.assign(el.style, { left: `${x0}px`, bottom: `${bottom}px`, width: `${w}px`, height: `${h}px` }); Object.assign(coupon.style, tall ? { left: 0, top: `${p}px`, width: '100%', height: `${h - p}px` } : { left: `${p}px`, top: 0, width: `${w - p}px`, height: '100%' });
    if (gl) { paint(); gl.fit(); } else el.classList.add('flat'); last = ''; if (shown) update(now); // размер холста сменился — он пуст, рисуем сразу
  }

  // ---------- печать: билет (краска и фольга отдельно), корешок, рваный край ----------
  const path = (list) => { const q = new Path2D(); list.forEach(([u, d], i) => { const [x, y] = G.tall ? [u, G.p + d] : [G.p + d, u]; q[i ? 'lineTo' : 'moveTo'](x, y); }); return q; };
  const torn = (k0, far) => { const a = []; for (let u = -1; u <= G.L + 1; u += 0.7) a.push([u, tearAt(u) + k0 * coreAt(u)]); return far === undefined ? path(a) : path([...a, [G.L + 2, far], [-2, far]]); };
  function hairs(g, seed, dir, color) { const R = rng(seed); g.strokeStyle = color; g.lineCap = 'round'; for (let i = 0; i < G.L * 0.5; i++) { const u = R() * G.L, l = (1 + R() * R() * 5) * dir, b = (R() - 0.5) * 4, e = tearAt(u); g.lineWidth = 0.25 + R() * 0.35; g.globalAlpha = 0.35 + R() * 0.5; const q = path([[u, e - dir], [u + b * 0.4, e + l * 0.6], [u + b, e + l]]); g.stroke(q); } g.globalAlpha = 1; }
  function cream(g) { const k = g.createLinearGradient(G.tall ? 0 : G.p, G.tall ? G.p : 0, G.w, G.h); k.addColorStop(0, '#f3e7cd'); k.addColorStop(0.5, '#eadab6'); k.addColorStop(1, '#dcc597'); return k; }
  function fibres(g) { const R = rng(77), x0 = G.tall ? 0 : G.p - STRIP, y0 = G.tall ? G.p - STRIP : 0; g.lineWidth = 0.5; for (let i = 0; i < (G.w - x0) * (G.h - y0) / 90; i++) { const x = lerp(x0, G.w, R()), y = lerp(y0, G.h, R()), a = R() * 6.3, l = 2 + R() * 5; g.strokeStyle = R() < 0.5 ? 'rgba(122,88,44,.07)' : 'rgba(255,253,244,.17)'; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l, y + Math.sin(a) * l, x + Math.cos(a + 0.7) * l * 1.7, y + Math.sin(a + 0.7) * l * 1.7); g.stroke(); } }
  function holes(g) { g.fillStyle = 'rgba(24,26,58,.78)'; for (let u = G.n + 6; u < G.L - G.n - 3; u += 6.6) { const [x, y] = G.tall ? [u, G.p] : [G.p, u]; g.beginPath(); g.arc(x, y, 1.15, 0, 7); g.fill(); } }
  function trails(g, x, y, color, k, seed) { const R = rng(seed), M = Math.max(G.w, G.h); g.strokeStyle = color; g.lineWidth = 0.7; for (let i = 0; i < 34; i++) { const q = 14 + i * M * 0.026, a = R() * 6.28, l = 0.3 + R() * 1.1; g.globalAlpha = k * (0.4 + R()); g.beginPath(); g.arc(x, y, q, a, a + l); g.stroke(); g.beginPath(); g.arc(x, y, q, a + 3, a + 3 + l * 0.7); g.stroke(); } g.globalAlpha = 1; }
  // длинная строка: чуть ужимаем, а не вышло — переносим, чтобы главное не стало мельче второстепенного
  const flow = (g, q, max) => { const z = fit(g, q.t, q.z, max, q.it); if (z > q.z * 0.74) return [{ ...q, z }]; const a = wrap(g, q.t, q.z * 0.76, max * 1.16, q.it), k = Math.min(...a.map((t) => fit(g, t, q.z * 0.76, max, q.it))); return a.map((t, i) => ({ ...q, t, z: k, gap: i ? 0 : q.gap })); };
  const squeeze = (lines, H) => { const k = Math.min(1, H / tallness(lines)); return lines.map((q) => ({ ...q, z: q.z * k, gap: (q.gap || 0) * k })); };
  const tallness = (lines) => lines.reduce((a, q) => a + q.z * q.lh + (q.gap || 0), 0);
  function column(g, lines, x, y0, y1, al) { let y = (y0 + y1 - tallness(lines)) / 2; for (const q of lines) { const k = q.g || g; y += q.gap || 0; k.fillStyle = q.c; put(k, q.t, x, y + q.z * (q.lh / 2 + 0.31), q.z, { ...q, al }); y += q.z * q.lh; } }
  const inside = (d) => (G.tall ? [0, G.p + d, G.w, G.h] : [G.p + d, 0, G.w, G.h]), sheetBox = () => { const [x0, y0, x1, y1] = inside(0.5 - STRIP); return G.tall ? [x0 - 8, y0, x1 + 8, y1 + 8] : [x0, y0 - 8, x1 + 8, y1 + 8]; }, /* прозрачное поле: край листа сглаживает рисунок (иначе на телефоне он ступеньками), а тени есть куда размыться */ clipRect = (g, [x0, y0, x1, y1]) => { g.beginPath(); g.rect(x0, y0, x1 - x0, y1 - y0); g.clip(); };
  function paint() {
    const { w, h, p, tall, r, n, kind, D } = G, shape = outline(w, h, p, tall, 0, r, n), g = paper('ink', w, h), F = paper('foil', w, h, '#000'), R = rng(2027), u = tall ? clamp(p / 86, 0.76, 1.12) : kind === 'strip' ? clamp(h / 82, 0.95, 1.1) : clamp(h / 178, 0.86, 1.6);
    // синяя бумага: сияние, звёздные треки вокруг полюса, мелкие звёзды
    g.save(); g.clip(shape); let q = g.createLinearGradient(0, 0, w, h); q.addColorStop(0, '#1c2a57'); q.addColorStop(0.45, '#111b3f'); q.addColorStop(1, '#0b1230'); g.fillStyle = q; g.fillRect(0, 0, w, h);
    const [bx, by, bx1, by1] = inside(0), mx = (bx + bx1) / 2, my = (by + by1) / 2; q = g.createRadialGradient(mx, my, 0, mx, my, Math.max(D, h) * 0.72); q.addColorStop(0, '#22366f'); q.addColorStop(0.5, '#142150'); q.addColorStop(1, '#0a1130'); g.fillStyle = q; g.fillRect(bx, by, bx1 - bx, by1 - by);
    trails(g, tall ? w * 0.86 : p * 0.8, -h * 0.12, '#f3cf8a', 0.1, 2027); for (let i = 0; i < w * h / 620; i++) { g.globalAlpha = 0.12 + R() * 0.42; g.fillStyle = R() < 0.3 ? '#ffe9bd' : '#dfe8ff'; g.beginPath(); g.arc(R() * w, R() * h, 0.3 + R() * R() * 0.9, 0, 7); g.fill(); } g.globalAlpha = 1;
    // фольга: рамки, название, гравюра — красный канал; дата — зелёный, он загорается после отрыва
    F.globalCompositeOperation = 'lighter'; F.strokeStyle = F.fillStyle = '#f00'; F.save(); F.clip(shape); F.lineWidth = 2.6; F.stroke(shape); F.restore(); F.lineWidth = 0.8; F.save(); clipRect(F, inside(-STRIP)); F.stroke(outline(w, h, p, tall, 5, r, n)); F.restore(); F.save(); clipRect(F, tall ? [0, 0, w, p - STRIP - 3] : [0, 0, p - STRIP - 3, h]); F.stroke(outline(w, h, p, tall, 5, r, 0)); F.restore(); F.stroke(path([[4.6, -STRIP - 3], [G.L - 4.6, -STRIP - 3]]));
    const engrave = (x, y, s) => { F.save(); F.translate(x, y); F.scale(s / 120, s / 120); F.lineCap = F.lineJoin = 'round'; for (const [d, lw, k, dash] of ENGRAVING) { F.globalAlpha = k; F.setLineDash(dash || []); if (lw) { F.lineWidth = lw; F.stroke(new Path2D(d)); } else F.fill(new Path2D(d)); } F.restore(); };
    body(g, F, engrave, u); F.fillStyle = '#0f0'; date(F);
    // корешок отбрасывает на открывшееся небо тонкую тень, край рваный, с белой сердцевиной и ворсинками
    g.save(); g.shadowColor = 'rgba(2,4,16,.75)'; g.shadowBlur = 7 * PX; g.shadowOffsetX = (tall ? 0 : 2.5) * PX; g.shadowOffsetY = 2.5 * PX; const strip = torn(0, -STRIP); g.fillStyle = '#efe2c4'; g.fill(strip); g.restore();
    hairs(g, 11, 1, '#fffaf0'); g.fillStyle = '#fffaf0'; g.fill(strip); g.save(); g.clip(strip); g.fillStyle = cream(g); g.fill(torn(-1, -STRIP)); g.clip(torn(-1, -STRIP)); fibres(g); holes(g); g.restore(); F.globalCompositeOperation = 'source-over'; F.fillStyle = '#000'; F.fill(strip); g.restore();
    stub(shape, u); const E = paper('torn', G.L, STRIP * 2, '#000'); E.globalCompositeOperation = 'lighter'; E.setTransform(...(tall ? [PX, 0, 0, PX] : [0, PX, PX, 0]), 0, (STRIP - p) * PX); E.fillStyle = '#f00'; E.fill(torn(0, STRIP + 4)); hairs(E, 12, -1, '#f00'); E.strokeStyle = '#0f0'; E.lineWidth = 2.6; E.stroke(torn(0.3));
  }
  function body(g, F, engrave, u) {
    const { w, h, p, tall, kind } = G, y1 = tall ? p - STRIP : h, pad = tall ? 18 : kind === 'strip' ? 16 : Math.round(20 * u), Y = y1 - (kind === 'wide' ? 18 : 13); let x = pad, max, art = 0;
    let L = [{ t: TX.title, z: (tall ? 25 : kind === 'strip' ? 21.5 : 34) * u, lh: 1.04, c: '#f00', g: F }, { t: TX.place, z: (tall ? 14.4 : kind === 'strip' ? 14 : 17.5) * u, lh: 1.2, c: '#fff3dc', gap: 2 * u }, { t: TX.where, z: Math.max(11.5, (tall ? 11.8 : 13) * u), lh: 1.25, c: '#c9c6d2', gap: u }].filter((q) => q.t);
    if (tall) { art = clamp(y1 * 0.98, 0, 88); max = w - pad - 46 - art; engrave(w - 48 - art, (y1 - art) / 2 + 1, art); }
    else { const free = p - STRIP - pad * 1.6; if (kind === 'wide') { art = Math.min(h * 0.62, free * 0.32); engrave(pad * 0.85, (h - art) / 2, art); x += art + pad * 0.3; } max = p - STRIP - pad - x; }
    if (kind === 'wide' && TX.eye) L.unshift({ t: TX.eye.toUpperCase(), z: fit(g, TX.eye.toUpperCase(), 10.6 * u, max * 0.78), lh: 2, sp: 1.5 * u, c: '#d9b374' });
    let rows = L.flatMap((q) => (q.sp ? q : flow(g, q, max))); if (tallness(rows) > Y) rows = rows.filter((q) => q.lh !== 1.25); // тесно — без второй строки адреса
    column(g, squeeze(rows, Y), x, tall ? 4 : 0, y1, 0);
  }
  // дата: двумя строками или в одну — как крупнее
  let glints = [];
  function date(F) {
    const [x0, y0, x1, y1] = inside(4), aside = G.kind === 'strip' ? 34 : 0, W = (x1 - x0 - aside) * (aside ? 0.93 : G.tall || G.h > 165 ? 0.865 : 0.79), H = y1 - y0 - (y1 - y0 < 115 ? 11 : 16), mx = (x0 + x1 - aside) / 2, /* на низком билете справа место крестику */ my = (y0 + y1) / 2, w1 = width(F, TX.date, 1), w2 = width(F, TX.time, 1), wd = width(F, TX.day, 1, true);
    const A = Math.min(W / w1, H / 1.62), B = Math.min(W / (w1 + 0.6 + w2 * 0.8), H / 1.02), at = (s, x, y, z, i) => { const q = [...s][i] || ''; return [x + width(F, [...s].slice(0, i).join(''), z) + width(F, q, z) * 0.5, y - z * 0.66]; };
    if (A * 1.04 >= B) {
      const z = A, z2 = z * 0.62, zd = z * 0.3, gap = z * 0.3, full = w2 * z2 + wd * zd + gap * 2, y = my - (z * 1.04 + z2 * 0.68) / 2 + z * 0.69, yb = y + z * 0.35 + z2 * 0.68, x = mx - w1 * z / 2, xt = mx + full / 2 - w2 * z2; put(F, TX.date, x, y, z); put(F, TX.day, mx - full / 2, yb, zd, { it: true }); F.fill(new Path2D(star(mx - full / 2 + wd * zd + gap, yb - z2 * 0.3, z * 0.085))); put(F, TX.time, xt, yb, z2);
      glints = [at(TX.date, x, y, z, 0), at(TX.date, x, y + z * 0.18, z, TX.date.length - 1), at(TX.time, xt, yb, z2, 0), at(TX.time, xt, yb, z2, 4), [x + w1 * z * 0.52, y - z * 0.44]];
    } else {
      const z = B, z2 = z * 0.8, zd = Math.max(12, z * 0.27), full = (w1 + 0.6 + w2 * 0.8) * z, x = mx - full / 2, xt = mx + full / 2 - w2 * z2, y = my + z * 0.27, yt = y - zd * 0.6; put(F, TX.date, x, y, z); F.fillRect(x + (w1 + 0.29) * z, my - z * 0.42, 0.9, z * 0.84); put(F, TX.time, xt, yt, z2); put(F, TX.day, xt + w2 * z2 / 2, yt + zd * 1.12, zd, { it: true, al: 0.5 });
      glints = [at(TX.date, x, y, z, 0), at(TX.date, x, y + z * 0.18, z, TX.date.length - 1), at(TX.time, xt, yt, z2, 1), at(TX.time, xt, yt, z2, 4)];
    }
  }
  function stub(shape, u) { // корешок: кремовая бумага, тёмно-синяя печать
    const { w, h, p, tall, r, n, kind } = G, [x0, y0, x1, y1] = sheetBox(), g = paper('cpn', x1 - x0, y1 - y0); g.translate(-x0, -y0); g.save(); g.clip(shape); clipRect(g, [x0, y0, x1, y1]); g.fillStyle = cream(g); g.fillRect(x0, y0, x1 - x0, y1 - y0); fibres(g);
    const ink = '#1b2758', [cx0, cy0] = inside(0), mx = (cx0 + w) / 2, cw = w - cx0, ch = h - cy0; g.save(); clipRect(g, inside(9)); trails(g, w * (tall ? 0.94 : 0.985), h * 1.02, ink, 0.12, 31); g.strokeStyle = ink; g.globalAlpha = 0.62; g.lineWidth = 0.9; g.stroke(outline(w, h, p, tall, 6, r, 0)); g.stroke(path([[5.6, 9.5], [G.L - 5.6, 9.5]])); g.globalAlpha = 0.35; g.lineWidth = 0.5; clipRect(g, inside(11.8)); g.stroke(outline(w, h, p, tall, 8.6, r, 0)); g.stroke(path([[8.4, 12.1], [G.L - 8.4, 12.1]])); g.restore();
    holes(g); const z = tall ? 25 * clamp(ch / 142, 1, 1.18) : kind === 'strip' ? 23 : 27 * Math.min(u, 1.45), call = flow(g, { t: TX.coupon, z, lh: 1.25, it: true, c: ink, gap: z * 0.32 }, cw - (kind === 'strip' ? 84 : 56)), zn = Math.max(12.4, call[0].z * 0.505), note = TX.note ? wrap(g, TX.note, zn, cw - 64, true).map((t) => ({ t, z: zn, lh: 1.36, it: true, c: 'rgba(27,39,88,.85)' })) : [];
    if (tallness([...note, ...call]) > ch - 24) { note.length = 0; call[0].gap = 0; } column(g, squeeze([...note, ...call], ch - 24), mx, cy0 + 5, cy0 + ch - 3, 0.5); g.restore();
  }

  // ---------- поза корешка ----------
  // s — вдоль перфорации от начала разрыва, d — от перфорации к краю. Разрыв идёт справа налево (или снизу вверх): угол под большим пальцем правой руки
  let flip = false; const toS = (x, y) => (G.tall ? [flip ? x : G.w - x, y - G.p] : [flip ? y : G.h - y, x - G.p]), toX = (s, d) => (G.tall ? [flip ? s : G.w - s, d + G.p] : [d + G.p, flip ? s : G.h - s]);
  // лист огибает цилиндр радиуса R по складке через точку (a, 0) под углом b и дальше уходит прямо под углом th
  function bend(P, s, d, o) {
    const cb = Math.cos(P.b), sb = Math.sin(P.b), x = (P.a - s) * cb + d * sb; o[0] = s; o[1] = d; o[2] = 0; if (x <= 0) return o;
    const t = Math.min(x / P.R, P.th), rest = x - P.R * t, q = P.R * Math.sin(t) + rest * Math.cos(t) - x, k = smooth(0, 90, x), ca = Math.cos(P.rot * k), sa = Math.sin(P.rot * k); const ss = s - cb * q - P.a, dd = d + sb * q;
    o[0] = P.a + ss * ca - dd * sa + P.ps * k; o[1] = ss * sa + dd * ca + P.pd * k; o[2] = P.R * (1 - Math.cos(t)) + rest * Math.sin(t); return o;
  }
  const slope = () => Math.atan(Math.min(1, 0.8 * G.L / G.D)), corner = (k, th) => { const b = slope(); return { a: k / Math.cos(b) - G.D * Math.tan(b), b, th, R: 24, rot: 0, ps: 0, pd: 0 }; }; // приподнят только уголок на k px
  function idle(t, hover) { const q = t - T.ticket - 1.25, ph = q < 0 ? -1 : q % 5.4, e = calm.matches ? 0 : Math.max(hover, smooth(0, 0.42, ph) * (1 - smooth(0.62, 1.2, ph)) + 0.22 * smooth(1.2, 1.4, ph) * (1 - smooth(1.45, 1.75, ph))); return corner(36 + 26 * e, 0.55 + 0.95 * e); } // раз в пять секунд уголок зовёт
  // палец тянет точку (gs, gd) на (vs, vd). Тянут внутрь — складка идёт поперёк движения, и лист заворачивается изнанкой к пальцу: место и радиус считаем так, чтобы точка легла точно под палец. Тянут наружу — лист просто отходит
  const tmp = [0, 0, 0], ripAt = () => clamp(G.tall ? G.w * 0.29 : G.D * 0.29, 84, 128);
  function pulled(d, k, rest) {
    const vs = d.vs * k, vd = d.vd * k, m = Math.hypot(vs, vd), u = m / ripAt(), b0 = slope(), into = m > 1 ? smooth(-0.3, 0.7, (vs * Math.cos(b0) - vd * Math.sin(b0)) / m) : 0, near = smooth(2, 28, m), b = lerp(lerp(b0, 0.45, Math.min(u, 1)), clamp(Math.atan2(-vd, vs), 0.12, 1.15), into * near), cb = Math.cos(b), sb = Math.sin(b);
    const Ri = 10 + 0.13 * m, R = lerp(lerp(24, 34, Math.min(u, 1)), Ri, into * near), ai = d.gs + ((m + 2.6 * Ri) / 1.8 - d.gd * sb) / cb, a = lerp(u < 0.22 ? lerp(rest.a, 0, u / 0.22) : lerp(0, G.L * 0.36, (u - 0.22) / 0.78), lerp(rest.a, Math.min(ai, G.L * 0.4), near), into), xg = (a - d.gs) * cb + d.gd * sb, want = xg - vs * cb + vd * sb; let th = lerp(rest.th, 0.75, Math.min(1, u * 1.5));
    if (want < xg && xg > 0) { let lo = 0.1, hi = 2.75; for (let i = 0; i < 14; i++) { const q = (lo + hi) / 2, t = Math.min(q, xg / R); if (R * Math.sin(t) + (xg - R * t) * Math.cos(t) > want) lo = q; else hi = q; } th = lerp(th, lo, into * near); }
    const P = { a, b, th, R, rot: clamp(((d.gs - a) * vd - d.gd * vs) / Math.max(2500, (d.gs - a) ** 2 + d.gd ** 2), -0.3, 0.3) * (1 - into), ps: 0, pd: 0 }; bend(P, d.gs, d.gd, tmp); const rs = d.gs + vs - tmp[0], rd = d.gd + vd - tmp[1], l = Math.hypot(rs, rd), q = lerp(26, 60, into) / (60 + l); P.ps = rs * q; P.pd = rd * q; return P;
  }
  // отрыв: хвост разрыва добегает до конца рывками, корешок повисает на последней ворсинке, качается и падает
  let rip = null; const FREE = 0.07, hangs = () => (G.tall ? 0.2 : 0.24), jerk = (x) => x + 0.045 * Math.sin(x * Math.PI * 6) * (1 - x);
  const tipAt = (t) => (rip.P.a < 0 ? (t < FREE ? lerp(rip.P.a, 0, t / FREE) : G.L * jerk(clamp((t - FREE) / (rip.dur - FREE)))) : lerp(rip.P.a, G.L, jerk(clamp(t / rip.dur))));
  function falling(t) {
    const P0 = rip.P, e = smooth(0, 0.2, t), D = rip.dur, fr = Math.max(0, t - D - hangs()); return { a: tipAt(t), b: lerp(P0.b, 0.2, smooth(0, D, t)), th: lerp(lerp(P0.th, G.tall ? 2.05 : 1.3, e), 0.8 + 0.35 * Math.sin(fr * 8), smooth(D * 0.6, D + (G.tall ? 0.42 : 0.25), t)), R: lerp(lerp(P0.R, G.tall ? 74 : Math.min(84, G.L * 0.5), e), 140, smooth(D, D + 0.4, t)), rot: P0.rot * (1 - e), ps: P0.ps * (1 - e), pd: P0.pd * (1 - e) };
  }
  // полёт целого листа: качание вокруг последней ворсинки, потом свободное падение с сопротивлением воздуха
  const fly = { on: false, m: new THREE.Matrix4() }, M1 = new THREE.Matrix4();
  function flight(t) {
    const h0 = t - (rip.dur - 0.07); fly.on = h0 > 0; if (!fly.on) return; const [px, py] = toX(G.L, 0), cx = (G.tall ? G.w / 2 : G.p + G.D / 2) - px, cy = (G.tall ? G.p + G.D / 2 : G.h / 2) - py; const aim = Math.atan2(cx, cy); // угол от центра листа до отвеса
    const om = 4.4, hang = hangs() + 0.07, q = Math.min(h0, hang), psi0 = aim * (1 - Math.cos(om * q)), w0 = aim * om * Math.sin(om * q), t1 = Math.max(0, h0 - hang), c0 = Math.cos(psi0), s0 = Math.sin(psi0), gx = cx * c0 - cy * s0, gy = cx * s0 + cy * c0, k = 2.1, air = (1 - Math.exp(-k * t1)) / k, sc = Math.max(1, G.h / 200);
    const vx = clamp(-w0 * gy * 0.2 + rip.vx * 0.5, -480, 480), vy = clamp(w0 * gx * 0.4 + rip.vy * 0.5, -480, 640), end = 720 * sc, x = vx * air + 30 * Math.sin(t1 * 5) * t1, y = end * t1 + (vy - end) * air, z = 210 * t1 + 60 * air;
    fly.m.makeTranslation(px + gx + x, py + gy + y, z).multiply(M1.makeRotationZ(psi0 + w0 * air * 0.55)).multiply(M1.makeRotationX(-2.3 * air - 0.9 * t1 * t1)).multiply(M1.makeRotationY(0.55 * Math.sin(t1 * 4.6))).multiply(M1.makeTranslation(-px - cx, -py - cy, 0));
  }

  // ---------- холст ----------
  let last = ''; const gl = (() => {
    let R; try { R = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: devicePixelRatio < 2.6, stencil: false }); } catch { return null; } // нет второго холста — билет останется простым, из разметки
    R.outputColorSpace = THREE.LinearSRGBColorSpace; R.setClearColor(0, 0); const sc = new THREE.Scene(), cam = new THREE.Camera(), NX = 64, NY = 32, N = (NX + 1) * (NY + 1);
    const tex = (n) => { const t = new THREE.CanvasTexture(cv[n]); t.flipY = false; t.premultiplyAlpha = n !== 'foil' && n !== 'torn'; t.anisotropy = 4; t.colorSpace = THREE.NoColorSpace; return t; }, u = { uBox: { value: new THREE.Vector4() }, uMid: { value: new THREE.Vector2() }, uLean: { value: new THREE.Matrix3() }, uShift: { value: new THREE.Vector3() }, uSize: { value: new THREE.Vector2() }, uTilt: { value: new THREE.Vector2() }, uDate: { value: 0 }, uPx: { value: 1 }, uSweep: { value: new THREE.Vector3(0, 0, 60) }, uRect: { value: new THREE.Vector4() }, uLen: { value: new THREE.Vector2() }, uTip: { value: 0 }, uFold: { value: new THREE.Vector4() }, uOver: { value: 0 }, uA: { value: 1 }, uTau: { value: -1 }, tInk: { value: null }, tFoil: { value: null }, tCpn: { value: null }, tTorn: { value: null } };
    const mat = (v, f, o) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT + v, fragmentShader: NOISE + f, transparent: true, premultipliedAlpha: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, ...o }), add = (m, i) => { m.frustumCulled = false; m.renderOrder = i; sc.add(m); return m; };
    const quad = new THREE.PlaneGeometry(1, 1).translate(0.5, 0.5, 0), uw = 'varying vec2 vP; uniform vec2 uSize;';
    add(new THREE.Mesh(quad, mat(uw + 'void main(){ vP=(position.xy*1.4-.2)*uSize; gl_Position=proj(vec3(vP+vec2(0.,9.),0.)); }', 'uniform vec2 uSize; varying vec2 vP; void main(){ vec2 q=abs(vP-uSize*.5)-uSize*.5+vec2(16.); float d=length(max(q,0.))+min(max(q.x,q.y),0.); gl_FragColor=vec4(vec3(.01,.015,.05),1.)*.62*pow(smoothstep(52.,-6.,d),1.7); }')), 0); // тень билета на сцене
    add(new THREE.Mesh(quad, mat(uw + 'void main(){ vP=position.xy*uSize; gl_Position=proj(vec3(vP,0.)); }', TICKET)), 1);
    const pos = new Float32Array(N * 3), nor = new Float32Array(N * 3), uv = new Float32Array(N * 2), sd = new Float32Array(N * 2), idx = []; for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + NX + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const attr = (g, k, a, n) => g.setAttribute(k, new THREE.BufferAttribute(a, n)), sheet = new THREE.BufferGeometry(); attr(sheet, 'position', pos, 3); attr(sheet, 'normal', nor, 3); attr(sheet, 'aP', uv, 2); attr(sheet, 'aS', sd, 2); sheet.setIndex(idx);
    const vary = 'attribute vec2 aP,aS; varying vec2 vP,vS;', soft = new THREE.InstancedBufferGeometry(); soft.index = sheet.index; for (const k in sheet.attributes) soft.setAttribute(k, sheet.attributes[k]); soft.instanceCount = 18; soft.setAttribute('aJ', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: 18 }, (_, i) => { const q = Math.sqrt((i + 0.5) / 18) * 0.36, a = i * 2.4; return [0.34 + q * Math.cos(a), 0.52 + q * Math.sin(a)]; }).flat()), 2));
    const shade = add(new THREE.Mesh(soft, mat(vary + 'attribute vec2 aJ; uniform vec4 uFold; varying vec2 vQ; varying float vZ,vH,vX; varying vec3 vN; void main(){ vP=aP; vS=aS; vH=0.; vN=normal; vZ=position.z; vQ=position.xy+aJ*min(max(0.,position.z),150.); float x=max(0.,(dot(vQ,uFold.xy)+uFold.z)/uFold.w); vX=x; gl_Position=proj(vec3(vQ,x<1.?1.2+uFold.w*(1.-sqrt(1.-x*x)):.7)); }', PAPER + SHADOW, { depthTest: true })), 3); // мягкая тень: 18 полупрозрачных копий, чем выше бумага, тем шире расходятся; ложится и на билет, и на ещё не поднятую часть корешка — у сгиба поднимается вместе с ней (uFold), на кремовой бумаге она тёплая и слабее
    const leaf = add(new THREE.Mesh(sheet, mat(vary + 'varying vec3 vN; varying float vH; void main(){ vP=aP; vS=aS; vH=position.z; vN=uLean*normal; gl_Position=proj(position); }', PAPER + FRONT, { depthTest: true, depthWrite: true })), 2);
    const BN = 78, bits = new THREE.BufferGeometry(), bp = new Float32Array(BN * 3), bv = new Float32Array(BN * 3), bb = new Float32Array(BN * 4); attr(bits, 'position', bp, 3); attr(bits, 'aV', bv, 3); attr(bits, 'aB', bb, 4); const crumbs = add(new THREE.Points(bits, mat(BITS_V, BITS_F)), 4);
    const o = [0, 0, 0], v3 = new THREE.Vector3(), eu = new THREE.Euler(), m4 = new THREE.Matrix4(), v2 = new THREE.Vector3();
    return {
      fit() {
        R.setPixelRatio(PX); R.setSize(G.box[2], G.box[3], false); Object.assign(canvas.style, { left: `${G.box[0]}px`, top: `${G.box[1]}px`, width: `${G.box[2]}px`, height: `${G.box[3]}px` });
        for (const [k, n] of [['tInk', 'ink'], ['tFoil', 'foil'], ['tCpn', 'cpn'], ['tTorn', 'torn']]) { u[k].value?.dispose(); u[k].value = tex(n); }
        const [x0, y0, x1, y1] = sheetBox(); u.uBox.value.set(...G.box); u.uMid.value.set(G.w / 2, G.h / 2); u.uSize.value.set(G.w, G.h); u.uPx.value = PX; u.uRect.value.set(x0, y0, x1 - x0, y1 - y0); for (let j = 0, k = 0; j <= NY; j++) for (let i = 0; i <= NX; i++, k += 2) { uv[k] = lerp(x0, x1, i / NX); uv[k + 1] = lerp(y0, y1, j / NY); } sheet.attributes.aP.needsUpdate = true; if (rip) rip.dur = 0;
      },
      // крошки бумаги, искры фольги и блики на дате: родились, когда мимо прошёл разрыв
      scatter() {
        const Q = rng(4041); for (let i = 0; i < BN; i++) { const glint = i >= BN - 5, gold = i % 5 < 2, s = Q() * G.L, [x, y] = toX(s, tearAt(s)), g = glints[i - BN + 5], a = Q() * 6.28, sp = 50 + 190 * Q() * Q(); let b = 0; while (b < rip.dur && tipAt(b) < s) b += 0.012;
          if (glint) { bp.set(g ? [...g, 2] : [0, 0, 0], i * 3); bv.set([0, 0, 0], i * 3); bb.set([g ? 0.62 + (i - BN + 5) * 0.13 : 99, 0.42, (G.kind === 'strip' ? 34 : 46) * (0.8 + 0.4 * Q()), 2], i * 4); } else { bp.set([x, y, 3], i * 3); bv.set([Math.cos(a) * sp + rip.vx * 0.12, Math.sin(a) * sp - (gold ? 190 : 120) * Q() + rip.vy * 0.12, 60 + 160 * Q()], i * 3); bb.set([b, (gold ? 0.75 : 0.55) + 0.4 * Q(), gold ? 4 + 5 * Q() : 3 + 7 * Q() * Q(), gold ? 1 : 0], i * 4); } }
        for (const k of ['position', 'aV', 'aB']) bits.attributes[k].needsUpdate = true;
      },
      draw({ P, tau, tilt, e, sweep, dateOn, alpha }) {
        shade.visible = leaf.visible = !!P && alpha > 0; crumbs.visible = tau >= 0 && tau < 1.6 && !calm.matches; u.uTau.value = tau; u.uTilt.value.set(tilt.x, tilt.y); u.uDate.value = dateOn; u.uSweep.value.set(...sweep); u.uA.value = alpha;
        const lean = calm.matches ? 0 : 1; m4.makeRotationFromEuler(eu.set(tilt.y * 0.036 * lean - (1 - e) * 0.7, tilt.x * 0.05 * lean, 0)); u.uLean.value.setFromMatrix4(m4); v3.set(0, G.h / 2, 0); v2.copy(v3).applyMatrix4(m4); const q = 1 - e; u.uShift.value.set(-v2.x * q, (v3.y - v2.y) * q + q * (G.box[1] + G.box[3]), -v2.z * q); // выезжает из-за нижнего края экрана, поднимаясь из лежачего положения
        if (P) {
          const st = NX + 1, fly1 = fly.on && tau >= 0, bx = (x, y) => { const [s, d] = toS(x, y); return (P.a - s) * Math.cos(P.b) + d * Math.sin(P.b); }, b0 = bx(0, 0); u.uFold.value.set(...(fly1 ? [0, 0, 2 * P.R] : [bx(1, 0) - b0, bx(0, 1) - b0, b0]), P.R); u.uOver.value = smooth(1.75, 2.3, P.th); /* пока лист только поднялся, сам на себя он тень не бросает */ u.uTip.value = P.a; u.uLen.value.set(G.L, flip ? 0 : 1);
          for (let k = 0; k < N; k++) { const [s, d] = toS(uv[k * 2], uv[k * 2 + 1]); sd[k * 2] = s; sd[k * 2 + 1] = d; bend(P, s, d, o); const [x, y] = toX(o[0], o[1]); v3.set(x, y, o[2]); if (fly1) v3.applyMatrix4(fly.m); pos[k * 3] = v3.x; pos[k * 3 + 1] = v3.y; pos[k * 3 + 2] = v3.z; }
          for (let j = 0, k = 0; j <= NY; j++) for (let i = 0; i <= NX; i++, k++) { const a = (k - (i > 0 ? 1 : 0)) * 3, b = (k + (i < NX ? 1 : 0)) * 3, c = (k - (j > 0 ? st : 0)) * 3, d = (k + (j < NY ? st : 0)) * 3; v3.set(pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]).cross(v2.set(pos[d] - pos[c], pos[d + 1] - pos[c + 1], pos[d + 2] - pos[c + 2])).normalize(); nor[k * 3] = v3.x; nor[k * 3 + 1] = v3.y; nor[k * 3 + 2] = v3.z; }
          for (const k of ['position', 'normal', 'aS']) sheet.attributes[k].needsUpdate = true;
        } R.render(sc, cam);
      },
    };
  })();

  // ---------- касания ----------
  let closed = false, v = 0, freeAt = -1, shown = false, drag = null, hover = 0, over = false, now = null, tickAt = 0, tickU = 0, said = false;
  const close = () => { closed = true; if (el.contains(document.activeElement)) document.activeElement.blur(); };
  const local = (e) => { const b = el.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  const tornOf = (S) => (S.mode === 'demo' || rip?.at === S.tornAt ? S.tornAt ?? null : null); // вживую верим только своему отрыву: скрытые кадры прогрева тоже оставляют tornAt
  function tear(P, vx = 0, vy = 0) { if (!now || now.mode === 'demo' || tornOf(now) !== null) return; drag = null; rip = { P, vx, vy, at: now.t }; on.onTear?.(); if (document.activeElement === coupon) el.focus({ preventScroll: true }); }
  coupon.addEventListener('pointerdown', (e) => { if (e.button || !now) return; const [x, y] = local(e); flip = G.tall ? x < G.w * 0.3 : y < G.h * 0.3; const [gs, gd] = toS(x, y); drag = { id: e.pointerId, x, y, gs: Math.min(gs, G.L * 0.12), gd: Math.max(gd, G.D * 0.65), /* взялись посередине — всё равно отходит уголок */ vs: 0, vd: 0, moved: false, vx: 0, vy: 0, t0: e.timeStamp, t: e.timeStamp, lx: x, ly: y }; tickU = 0; try { coupon.setPointerCapture(e.pointerId); } catch { /* касание уже закончилось */ } });
  coupon.addEventListener('pointermove', (e) => {
    if (!drag || drag.id !== e.pointerId || drag.back) return; const [x, y] = local(e), dt = Math.max(8, e.timeStamp - drag.t) / 1000; drag.vx = lerp(drag.vx, clamp((x - drag.lx) / dt, -1100, 1100), 0.5); drag.vy = lerp(drag.vy, clamp((y - drag.ly) / dt, -1100, 1100), 0.5); drag.lx = x; drag.ly = y; drag.t = e.timeStamp;
    if (!drag.moved && Math.hypot(x - drag.x, y - drag.y) < 7) return; drag.moved = true; const a = toS(x, y), b = toS(drag.x, drag.y); drag.vs = a[0] - b[0]; drag.vd = a[1] - b[1]; const u = Math.hypot(drag.vs, drag.vd) / ripAt(), t = performance.now();
    if (Math.abs(u - tickU) > 0.03 && t - tickAt > 82) { tickAt = t; tickU = u; on.onTick?.(clamp(u)); } if (u >= 1) tear(pulled({ ...drag, vs: drag.vs / u, vd: drag.vd / u }, 1, idle(now.t, 0)), drag.vx, drag.vy);
  });
  const release = (e) => { // не дотянули — бумага пружинит обратно; короткий, но резкий рывок тоже отрывает
    if (!drag || drag.id !== e.pointerId || drag.back) return; if (!drag.moved) { drag = null; return; } const m = Math.hypot(drag.vs, drag.vd), flick = e.type === 'pointerup' && e.timeStamp - drag.t < 110 && m > 24 && (Math.hypot(drag.vx, drag.vy) > 520 || m / (e.timeStamp - drag.t0) > 0.36);
    if (flick) tear(pulled(drag, 1, idle(now.t, 0)), drag.vx, drag.vy); else drag.back = now.t;
  };
  coupon.addEventListener('pointerup', release); coupon.addEventListener('pointercancel', release);
  coupon.addEventListener('click', () => { if (!drag && now) { flip = false; tear(idle(now.t, hover)); } });
  coupon.addEventListener('pointerenter', (e) => { over = e.pointerType === 'mouse'; }); coupon.addEventListener('pointerleave', () => { over = false; }); canvas.addEventListener('webglcontextrestored', () => { last = ''; });
  xb.addEventListener('click', close); addEventListener('keydown', (e) => { if (e.key === 'Escape' && shown) close(); });

  let raf = 0; const relayout = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(layout); }; addEventListener('resize', relayout); addEventListener('orientationchange', () => setTimeout(layout, 260)); layout();
  function update(S) {
    now = S; const t = S.t, live = S.mode !== 'demo', tornAt = tornOf(S), tau = tornAt === null ? -1 : t - tornAt; if (t < T.ticket && (S.mode === 'play' || !live)) { closed = false; drag = null; } // новый показ эпилога снова раскрывает билет
    const near = S.world === 'obs' && S.camDist < 96 && S.milk < 0.5; if (S.mode !== 'free' || !near) freeAt = -1; else if (freeAt < 0) freeAt = t; const away = S.mode === 'free' && (!near || (tornAt !== null && t - Math.max(freeAt, tornAt) > 8)); // снаружи шара и в буран билет уходит; вернулись к обсерватории — он снова здесь. Пока дата не открыта, сам не пропадает
    const vis0 = S.world === 'obs' && S.mode !== 'intro' && t >= T.ticket && !away, k = clamp((t - T.ticket) / 1.35), goal = vis0 && !(closed && live) ? (S.mode === 'end' || S.mode === 'free' ? 1 : k) : 0, dt = S.dt || 0.016;
    if (!live || (S.mode === 'play' && t < T.ticket)) v = goal; else v += clamp(goal - v, -dt / 0.32, dt / 0.5);
    const vis = v > 0.001; if (vis !== shown) { shown = vis; el.classList.toggle('on', vis); el.inert = !vis; last = ''; if (!vis) drag = null; }
    const known = tau >= (calm.matches ? 0.2 : 0.62); if (known !== said) { said = known; when.textContent = known ? [TX.date, TX.day, TX.time].filter(Boolean).join(', ') : ''; if (known && live && shown) on.onReveal?.(); }
    if (el.classList.contains('torn') !== tau >= 0) { el.classList.toggle('torn', tau >= 0); coupon.disabled = tau >= 0; } if (!vis || !gl) { if (vis) { el.style.opacity = f2(v * (S.fade ?? 1)); el.style.pointerEvents = v > 0.6 ? 'auto' : 'none'; } return; }
    // поза корешка
    hover += clamp((over && live && tau < 0 ? 0.55 : 0) - hover, -dt * 3, dt * 3); let P = null, alpha = 1, lift = 0, key = '', dateOn = 0, sweep; const flat = calm.matches;
    if (tau >= 0) {
      if (rip?.at !== tornAt || !rip.dur) { if (rip?.at !== tornAt) { rip = { P: idle(tornAt, 0), vx: 0, vy: 0, at: tornAt }; flip = false; } rip.dur = rip.P.a > 0 ? 0.4 * (1 - rip.P.a / G.L) + 0.06 : 0.46; gl.scatter(); }
      if (flat) { alpha = 1 - smooth(0, 0.3, tau); fly.on = false; P = alpha > 0 ? rip.P : null; } else if (tau < 1.6) { P = falling(tau); flight(tau); alpha = 1 - smooth(1.35, 1.6, tau); }
      dateOn = smooth(0, 0.14, tau); const span = G.w + G.h * 0.55, a = clamp((tau - (flat ? 0 : 0.5)) / (flat ? 0.3 : 0.8)); sweep = [lerp(G.tall ? -40 : G.p - 60, span + 60, a), 0.95 * Math.sin(Math.PI * clamp(a, 0, 1)) || 0.0001, G.kind === 'strip' ? 70 : 105]; if (a >= 1) sweep = shine(tau - 6); key = tau < 1.7 ? tau : '';
    } else {
      const rest = idle(t, hover); P = rest; if (drag?.moved) { if (drag.back) { const a = t - drag.back, q = Math.exp(-a * 7) * Math.cos(a * 15); lift = Math.max(0, q); P = pulled(drag, lift, rest); if (a > 0.7) drag = null; } else P = pulled(drag, lift = 1, rest); lift *= drag ? Math.hypot(drag.vs, drag.vd) / 40 : 0; }
      sweep = shine(t - T.ticket - 1.1); key = `${f2(P.a)},${P.th.toFixed(3)},${f2(P.ps)},${f2(P.pd)},${P.rot.toFixed(3)}`; fly.on = false; if (!drag) flip = false;
    }
    const e = flat ? 1 : 1 - Math.pow(1 - v, 3), fade = S.fade ?? 1, tx = Math.round(S.tilt.x * 250) / 250, ty = Math.round(S.tilt.y * 250) / 250; key = `${tau >= 0}|${key}|${fade.toFixed(2)}|${v.toFixed(3)}|${tx},${ty}|${sweep[1] ? f2(sweep[0]) : 0}`; if (key === last) return; last = key;
    canvas.style.opacity = f2((flat ? smooth(0, 0.55, v) : 1) * fade); xb.style.opacity = f2(smooth(0.9, 1, e) * fade * (G.tall ? 1 : tau < 0 ? 1 - smooth(0.2, 1, lift) : smooth(0.7, 1, tau))); /* на широком билете крестик лежит на корешке: пока бумага поднята, гаснет */ el.style.pointerEvents = v > 0.6 ? 'auto' : 'none'; gl.draw({ P, tau, tilt: { x: tx, y: ty }, e, sweep, dateOn, alpha });
  }
  // редкий блик по золоту: раз в девять секунд, отрицательная сила — дата уже горит
  function shine(a) { const ph = a < 0 ? 1 : (a % 9) / 1.7; return ph < 1 ? [lerp(-G.h, G.w + G.h, smooth(0, 1, ph)), -0.6 * Math.sin(ph * Math.PI) || -0.0001, 90] : [0, 0, 90]; }
  el.inert = true; if (gl) gl.draw({ P: idle(0, 0), tau: 9, tilt: { x: 0, y: 0 }, e: 1, sweep: [0, 0, 90], dateOn: 0, alpha: 1 }); /* шейдеры собираются под заставкой */ return { update, el, close };
}
