// Салют. Баллистика замкнутая (сопротивление + гравитация): кадр — чистая функция S.t.
// Всё — одна отрисовка: инстансированные ленты-хвосты, вспышки и дымок. По этому же расписанию звучит audio.js.
import * as THREE from 'three';
import { GLOBE, rng, clamp, smooth, lerp } from './layout.js';

// ---------- палитра (линейный HDR, приглушённая) ----------
const PAL = {
  gold: [1, 0.56, 0.17], amber: [1, 0.36, 0.08], champagne: [1, 0.76, 0.46], white: [0.80, 0.89, 1], rose: [1, 0.30, 0.40],
  blush: [1, 0.50, 0.42], blue: [0.15, 0.30, 1], ice: [0.42, 0.66, 1], emerald: [0.13, 0.78, 0.45],
};

// ---------- постановка ----------
// t — миг разрыва; rise — сколько летит ракета; I — сила света; slot — источник света (0..3); последнее поле — место разрыва на вертикальном экране (там камера смотрит левее, а неба больше)
const show = [
  // полночь: первый залп вместе с колоколом — слева и справа за башней, третий над самой площадью освещает крыши
  [10.0, 'chrys', 29, 48, -45, 17, 'gold', 'amber', 1.7], [10.0, 'peony', -2, 49, -44, 15, 'champagne', 'rose', 1.4], [10.02, 'peony', -15, 58, -5, 12, 'blush', 'gold', 1.9],
  [10.24, 'peony', 38, 49, -34, 12, 'rose', 'champagne', 1.4], [10.46, 'peony', -10, 51, -43, 14, 'ice', 'white', 1.5], [10.68, 'palm', 31, 54, -32, 15, 'gold', 'champagne', 1.5],
  // камера отходит: ива — нимбом над большим портретом, сердце — над башней, остальное — в просветах между воздушными шарами
  [10.9, 'willow', -20, 55, -37, 18, 'gold', 'amber', 1.9], [11.06, 'ring', 38, 55, -24, 12, 'emerald', 'champagne', 1.3, [5, 71, -33]], [11.2, 'crackle', 1, 56, -42, 13, 'champagne', 'gold', 1.4],
  [11.42, 'heart', 13, 55, -28, 11.5, 'rose', 'champagne', 1.8, [-17, 69, -26]],
  [11.8, 'peony', 35, 61, -16, 16, 'blue', 'white', 1.8, [3, 72, -20]], [11.86, 'palm', -38, 50, -8, 14, 'amber', 'gold', 1.3, [-33, 68, -14]], [12.05, 'ring', -18, 63, -27, 12, 'rose', 'champagne', 1.4],
  [12.32, 'chrys', 0, 64, -14, 17, 'champagne', 'gold', 1.6, [-14, 76, -14]], [12.6, 'willow', 25, 60, -9, 20, 'gold', 'amber', 2.0], [12.7, 'peony', -31, 54, -5, 14, 'ice', 'rose', 1.6],
  [13.0, 'peony', -2, 60, 0, 16, 'rose', 'champagne', 1.6],
  // дальше салют виден снаружи — сквозь стекло и буран: крупнее, ярче, ближе к середине купола
  [13.3, 'chrys', -15, 55, -30, 20, 'gold', 'amber', 2.2], [13.6, 'peony', 20, 56, 2, 18, 'ice', 'blue', 2.0], [13.9, 'chrys', 1, 60, -4, 21, 'champagne', 'gold', 2.2], [14.15, 'crackle', -25, 50, 5, 16, 'champagne', 'gold', 1.6],
  [14.5, 'palm', 15, 53, 5, 20, 'gold', 'amber', 2.2], [14.72, 'peony', -13, 57, 3, 18, 'rose', 'champagne', 2.1], [15.0, 'willow', 3, 58, 4, 23, 'gold', 'amber', 2.4], [15.04, 'peony', -27, 49, 5, 16, 'blue', 'ice', 1.8], [15.3, 'ring', 24, 51, 5, 16, 'blush', 'champagne', 2.0],
].map(([t, type, x, y, z, R, c1, c2, I, tall], i) => ({ id: i, tall, t, type, x, y, z, R, c1, c2, I, rise: 1.05 + 0.25 * ((i * 0.618) % 1), slot: i % 4, soft: 1 }));
export const SHOW = show;
for (const b of show) if (b.tall) b.tall = { ...b, id: b.id + 500, x: b.tall[0], y: b.tall[1], z: b.tall[2] };

// свободный режим: редкие одиночные залпы (n-й — всегда один и тот же)
const FREE_T0 = 30, FREE_DT = 9;
const FREE_KIND = [['willow', 'gold', 'amber'], ['peony', 'rose', 'champagne'], ['chrys', 'champagne', 'gold'], ['peony', 'ice', 'white'], ['heart', 'rose', 'champagne'], ['palm', 'gold', 'champagne'], ['ring', 'emerald', 'champagne'], ['peony', 'blue', 'white'], ['crackle', 'champagne', 'gold']];
export function freeBurst(n) {
  const r = rng(9001 + n * 131), k = FREE_KIND[(n * 5 + (r() * 2 | 0)) % FREE_KIND.length], a = r() * 6.2832, d = Math.sqrt(r()) * 25, R = 15 + r() * 4;
  return { id: 1000 + n, t: FREE_T0 + n * FREE_DT + r() * 2.4, type: k[0], x: Math.cos(a) * d, y: 58 + r() * 9, z: Math.sin(a) * d - 9, R: k[0] === 'heart' ? 12 : R, c1: k[1], c2: k[2], I: 1.35, rise: 1.2 + r() * 0.3, slot: n % 4, soft: 0.85 };
}
const LIFE = 4.8; // дольше ни одна частица (и дым) не живёт
// все разрывы с t в [a, b]
function listed(a, b) {
  const out = show.filter((s) => s.t >= a && s.t <= b);
  if (b >= FREE_T0) for (let n = Math.max(0, Math.floor((a - FREE_T0) / FREE_DT) - 1); n <= Math.floor((b - FREE_T0) / FREE_DT); n++) { const s = freeBurst(n); if (s.t >= a && s.t <= b) out.push(s); }
  return out;
}
const lastSwap = (S) => { let w = -1e9; for (const s of S.shakes || []) if (s.swap && S.t >= s.swap) w = Math.max(w, s.swap); return w; };
// разрывы, которые действительно происходят в мире «город» (для звука и картинки): ракета должна стартовать уже после подмены
export function burstsBetween(a, b, S) { if (S.world !== 'town') return []; const w = lastSwap(S); return listed(a, b).filter((s) => s.t - s.rise >= w); }
// яркость света от разрыва в возрасте a: мгновенная вспышка и плавный спад
export function flash(b, a) { if (a <= 0 || a > LIFE) return 0; const slow = b.type === 'willow' || b.type === 'chrys' ? 0.95 : 1.5; return b.I * b.soft * smooth(0, 0.05, a) * (0.66 * Math.exp(-a * 5) + 0.42 * Math.exp(-a * slow)) * (1 - smooth(LIFE * 0.6, LIFE, a)); }

// ---------- частицы одного разрыва ----------
const ST = 20; // чисел на частицу
const WHITE = [1, 0.93, 0.82];
const mix = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
function pathAt(p, v, k, g, a) { const e = (1 - Math.exp(-k * a)) / k, vt = -g / k; return [p[0] + v[0] * e, p[1] + (v[1] - vt) * e + vt * a, p[2] + v[2] * e]; }

// базис плоских узоров (сердце, кольцо): лицом к камере — в сюжете к точке пролёта на 12-й секунде
function facing(b) { const F = new THREE.Vector3(...(b.id < 1000 ? [-1.6, 37.5, 30] : [0, 40, 120])).sub(new THREE.Vector3(b.x, b.y, b.z)).normalize(), X = new THREE.Vector3(0, 1, 0).cross(F).normalize(); return [F, X, F.clone().cross(X)]; }
function sparks(b, detail) {
  const out = [], r = rng(77 + b.id * 7919), O = [b.x, b.y, b.z], c1 = PAL[b.c1], c2 = PAL[b.c2], N = (n) => Math.max(6, Math.round(n * detail));
  // звезда: p, v — старт; t — рождение; c — цвет; I — яркость; life/tail — секунды; w — полутолщина, м; glit — россыпь угольков в хвосте; hot — белый накал в начале
  const star = (p, v, k, { t = 0, c = c1, I = 3, life = 1.5, tail = 0.2, w = 0.11, glit = 0, g = 5, hot = 0.8 }) => out.push(p[0], p[1], p[2], t, v[0], v[1], v[2], k, c[0], c[1], c[2], I * b.soft, life, tail, w, glit, g, r(), 0, hot);
  const glow = (p, t, c, I, rad, decay, life) => out.push(p[0], p[1], p[2], t, 0, 0, 0, 1, c[0], c[1], c[2], I * b.soft, life, decay, rad, 0, 0, r(), 1, 0);
  const smoke = (p, v, t, c, I, rad, life) => out.push(p[0], p[1], p[2], t, v[0], v[1], v[2], 1.1, c[0], c[1], c[2], I * b.soft, life, 0, rad, 0, -0.25, r(), 2, 0);
  const G = 2.39996323; // равномерная сфера с лёгким разбросом — как у настоящего шара
  const shell = (n, R, k, o, jit = 0.09) => { const ph = r() * 6.28; for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + 0.5) / n, q = Math.sqrt(1 - y * y), a = i * G + ph, s = R * k * (1 - jit + 2 * jit * r()); star(O, [(Math.cos(a) * q + (r() - 0.5) * 0.12) * s, (y + (r() - 0.5) * 0.12) * s, (Math.sin(a) * q + (r() - 0.5) * 0.12) * s], k, typeof o === 'function' ? o(i, r) : o); } };

  // ----- ракета: шлейф поднимается от крыш до точки разрыва -----
  { const k = 1.15, g = 9, T = b.rise, a = r() * 6.28, d = 2 + r() * 3; let x = b.x * 0.72 + Math.cos(a) * d, z = b.z * 0.85 + Math.sin(a) * d; const m = Math.hypot(x, z); if (m > 54) { x *= 54 / m; z *= 54 / m; }
    const P = [x, 5, z], e = (1 - Math.exp(-k * T)) / k, vt = -g / k, V = [(b.x - x) / e, (b.y - 5 - vt * T) / e + vt, (b.z - z) / e];
    star(P, V, k, { t: -T, c: PAL.gold, I: 3.0, life: T, tail: 0.2, w: 0.075, glit: 0.8, g, hot: 0.7 });
    const n = N(130); for (let i = 0; i < n; i++) { const q = Math.pow((i + r()) / n, 0.85) * T * 0.97, p = pathAt(P, V, k, g, q); star(p, [(r() - 0.5) * 5, V[1] * Math.exp(-k * q) * 0.22 - r() * 4, (r() - 0.5) * 5], 2.2, { t: q - T, c: PAL.amber, I: 1.2 + r() * r() * 3.4, life: 0.25 + r() * 0.95, tail: 0.05, w: 0.026, g: 7, hot: 0.5 }); }
    for (let i = 0; i < 3; i++) { const q = T * (0.35 + 0.28 * i); smoke(pathAt(P, V, k, g, q), [0, 0.6, 0], q - T, PAL.amber, 0.07, 1.6, 2.4); } }

  // ----- разрыв: вспышка, зарево, дымок -----
  glow(O, 0, mix(c1, WHITE, 0.55), 2.4, b.R * 0.40, 12, 0.6); glow(O, 0, mix(c1, WHITE, 0.15), 0.11, b.R * 1.5, 3.4, 1.8);
  { const n = detail < 0.7 ? 3 : 6; for (let i = 0; i < n; i++) { const a = i / n * 6.28 + r(), q = (0.25 + r() * 0.5) * b.R; smoke([b.x, b.y, b.z], [Math.cos(a) * q * 1.1 + 0.9, (r() - 0.45) * b.R * 0.7, Math.sin(a) * q * 0.7], 0.02, mix(c1, WHITE, 0.2), 0.12, b.R * (0.40 + 0.22 * r()), 3.0 + r() * 1.7); } }

  // ----- узоры -----
  const R = b.R;
  if (b.type === 'peony') {
    shell(N(150), R, 2.7, () => ({ c: mix(c1, WHITE, r() * 0.12), I: 3.4, life: 1.35 + r() * 0.5, tail: 0.24, w: 0.12, g: 5.5, hot: 0.9 }));
    shell(N(56), R * 0.5, 2.7, () => ({ c: c2, I: 2.8, life: 1.2 + r() * 0.4, tail: 0.14, w: 0.11, g: 5, hot: 0.6 }));
  } else if (b.type === 'chrys') { // хризантема: длинные золотые лучи с угольками
    shell(N(135), R, 2.1, () => ({ c: c1, I: 3.0, life: 1.7 + r() * 0.7, tail: 0.85, w: 0.10, glit: 0.72, g: 6, hot: 0.8 }));
    shell(N(36), R * 0.42, 2.4, () => ({ c: c2, I: 2.6, life: 1.3 + r() * 0.4, tail: 0.2, w: 0.11, g: 5, hot: 0.5 }));
  } else if (b.type === 'willow') { // плакучая ива: медленно стекает вниз
    shell(N(125), R, 1.75, () => ({ c: mix(c1, c2, r() * 0.5), I: 2.7, life: 2.2 + r() * 1.0, tail: 1.5, w: 0.095, glit: 0.85, g: 7.2, hot: 0.7 }), 0.16);
  } else if (b.type === 'palm') { // пальма: толстые ветви, у концов — светлые кончики
    const n = 12; for (let i = 0; i < n; i++) { const a = (i + r() * 0.5) / n * 6.28, el = i % 3 === 0 ? 0.95 : 0.2 + 0.55 * r(), q = Math.cos(el), d = [Math.cos(a) * q, Math.sin(el), Math.sin(a) * q];
      for (let j = 0, m = N(9); j < m; j++) { const s = R * 1.7 * (j === 0 ? 1.06 : 0.62 + 0.42 * r()), h = j === 0 ? 0 : 0.10; star(O, [(d[0] + (r() - 0.5) * h) * s, (d[1] + (r() - 0.5) * h) * s, (d[2] + (r() - 0.5) * h) * s], 1.7, { c: j === 0 ? c2 : c1, I: j === 0 ? 4 : 2.4, life: 1.5 + r() * 0.7, tail: j === 0 ? 0.95 : 0.7, w: j === 0 ? 0.17 : 0.09, glit: 0.7, g: 8.5, hot: 0.7 }); } }
  } else if (b.type === 'ring') {
    const [F, X, Y] = facing(b), a0 = 0.6 + r() * 0.35, a1 = r() * 6.28, nn = F.clone().multiplyScalar(Math.cos(a0)).addScaledVector(X, Math.cos(a1) * Math.sin(a0)).addScaledVector(Y, Math.sin(a1) * Math.sin(a0)), U = nn.clone().cross(Y).normalize(), u = U.toArray(), w = nn.cross(U).toArray(), n = N(84);
    for (let i = 0; i < n; i++) { const a = i / n * 6.2832, s = R * 2.7 * (0.985 + 0.03 * r()), c = Math.cos(a) * s, q = Math.sin(a) * s; star(O, [u[0] * c + w[0] * q, u[1] * c + w[1] * q, u[2] * c + w[2] * q], 2.7, { c: c1, I: 3.4, life: 1.5 + r() * 0.25, tail: 0.16, w: 0.13, g: 4.5, hot: 0.7 }); }
    shell(N(60), R * 0.52, 2.5, () => ({ c: c2, I: 2.8, life: 1.3 + r() * 0.5, tail: 0.3, w: 0.10, glit: 0.5, g: 5, hot: 0.7 }));
  } else if (b.type === 'crackle') { // треск: тусклые золотые звёзды, каждая заканчивается хлопком
    const n = N(74), k = 2.2; for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + 0.5) / n, q = Math.sqrt(1 - y * y), a = i * G, s = R * k * (0.6 + 0.45 * r()), v = [Math.cos(a) * q * s, y * s, Math.sin(a) * q * s], tp = 0.6 + 1.25 * r();
      star(O, v, k, { c: c2, I: 2.8, life: tp, tail: 0.34, w: 0.095, glit: 0.5, g: 5, hot: 0.6 }); const p = pathAt(O, v, k, 5, tp); glow(p, tp, WHITE, 4.6, 0.95, 17, 0.3);
      for (let j = 0; j < 4; j++) { const f = r() * 6.28, h = r() * 2 - 1, m = Math.sqrt(1 - h * h) * 13; star(p, [Math.cos(f) * m, h * 13, Math.sin(f) * m], 7, { t: tp, c: PAL.champagne, I: 4.2, life: 0.18 + r() * 0.2, tail: 0.07, w: 0.075, g: 5, hot: 1 }); } }
  } else if (b.type === 'heart') { // плоский узор, развёрнутый к камере; все звёзды с одним сопротивлением — форма не искажается
    const [F, X, Y] = facing(b);
    const pts = [], M = 400; for (let i = 0; i < M; i++) { const u = i / M * 6.2832; pts.push([Math.sin(u) ** 3, (13 * Math.cos(u) - 5 * Math.cos(2 * u) - 2 * Math.cos(3 * u) - Math.cos(4 * u)) / 16 + 0.12]); }
    const len = [0]; for (let i = 1; i <= M; i++) len.push(len[i - 1] + Math.hypot(pts[i % M][0] - pts[i - 1][0], pts[i % M][1] - pts[i - 1][1]));
    const put = (n, sc, jit, o) => { let j = 0; for (let i = 0; i < n; i++) { const l = i / n * len[M]; while (len[j + 1] < l) j++; const p = pts[j % M], s = R * 3 * sc * (1 + (r() - 0.5) * jit), x = p[0] * s, y = p[1] * s, z = (r() - 0.5) * jit * s; star(O, [X.x * x + Y.x * y + F.x * z, X.y * x + Y.y * y + F.y * z, X.z * x + Y.z * y + F.z * z], 3, o()); } };
    put(Math.max(84, N(112)), 1, 0.035, () => ({ c: mix(c1, c2, r() * 0.25), I: 3.6, life: 1.9 + r() * 0.35, tail: 0.13, w: 0.15, g: 2.6, hot: 0.55 }));
    put(N(52), 0.6, 0.25, () => ({ c: c2, I: 1.7, life: 1.3 + r() * 0.6, tail: 0.3, w: 0.08, glit: 0.6, g: 2.6, hot: 0.4 }));
  }
  return new Float32Array(out);
}

// ---------- шейдер ----------
const VS = `
attribute vec4 aP,aV,aC,aE,aF; uniform float uT,uH,uGain; uniform vec4 uFwP[4]; uniform vec3 uFwC[4];
varying vec2 vq; varying vec3 vc; varying vec4 vk;
float h1(float n){ return fract(sin(n*127.1+31.7)*43758.5453); }
void main(){
  float a=uT-aP.w, L=aE.x, kind=aF.z, seed=aF.y, k=aV.w; vq=vec2(position.x,position.y*2.-1.); vc=vec3(0.); vk=vec4(kind,0.,seed,0.); gl_Position=vec4(2.,2.,2.,1.);
  if(a<=0. || a>L+(kind<.5?aE.y:0.)) return;
  vec3 vt=vec3(0.,-aF.x/k,0.);
  if(kind<.5){ // лента: s=0 — сама звезда, s=1 — конец хвоста; точка хвоста — уголёк, сброшенный в момент tau
    float s=position.y*position.y*.4+position.y*.6, te=a-s*aE.y, tau=clamp(te,0.,L), b=a-tau, sag=aF.x*.16;
    vec3 p=aP.xyz+(aV.xyz-vt)*((1.-exp(-k*tau))/k)+vt*tau; p.y-=sag*b*b; vec3 dir=(aV.xyz-vt)*exp(-k*tau)+vt+vec3(0.,2.*sag*b,0.);
    vec4 v=modelViewMatrix*vec4(p,1.); if(v.z>-.6) return; vec3 d3=(modelViewMatrix*vec4(dir,0.)).xyz; vec2 d=d3.xy-v.xy/v.z*d3.z; float dl=length(d); d=dl>1e-4?d/dl:vec2(0.,1.);
    float px=-v.z*2./(projectionMatrix[1][1]*uH), w=aE.z*mix(1.25,.38,s), W=max(w,px*.8);
    float f=tau/L, I=aC.w*pow(w/W,.62)*pow(1.-s,1.5)*smoothstep(0.,.14,tau+.02)*(1.-smoothstep(.72,1.,f))*smoothstep(L+.02,L-.05,te)*mix(.22,1.,smoothstep(0.,.30,a)); // в первый миг звёзды лежат друг на друге — гасим, чтобы не слипались в белое
    float hot=aF.w*exp(-tau*4.2); vec3 c=mix(aC.rgb,vec3(1.,.93,.84),hot); c=mix(c,vec3(1.,.24,.045)*(.35+.65*dot(aC.rgb,vec3(.4,.4,.2))),clamp(smoothstep(.5,1.,f)*.7+(1.-exp(-b*1.6))*.45,0.,1.));
    float tw=mix(.35,1.25,h1(floor(a*22.+seed*9.)+seed*91.)); I*=mix(1.,tw,smoothstep(.3,.8,f)*.85);
    I*=smoothstep(69.5,63.,length(p-vec3(0.,${GLOBE.cy}.,0.)));
    v.xy+=vec2(-d.y,d.x)*position.x*W; if(position.y<.001){ v.xy+=d*W; vq.y=0.; } else vq.y=1.+(a-tau)*dl/W;
    vc=c*I*uGain; vk=vec4(kind,tau,seed,aE.w*smoothstep(0.,.10,b)); gl_Position=projectionMatrix*v; return;
  }
  vec3 p=aP.xyz+(aV.xyz-vt)*((1.-exp(-k*a))/k)+vt*a; vec4 v=modelViewMatrix*vec4(p,1.); if(v.z>-1.) return; float r=aE.z, I=aC.w; vec3 c=aC.rgb;
  if(kind<1.5){ r*=.45+.55*(1.-exp(-a*16.)); I*=exp(-a*aE.y)*smoothstep(0.,.03,a)*smoothstep(L,L*.5,a); }
  else { r*=.5+.5*(1.-exp(-a*1.5)); r+=a*.7; float own=exp(-a*2.0); c=c*own+vec3(.02,.03,.055); for(int i=0;i<4;i++){ vec3 D=uFwP[i].xyz-p; c+=uFwC[i]*.32/(1.+dot(D,D)*.006); } I*=smoothstep(0.,.25,a)*smoothstep(L,L*.25,a); float cs=cos(seed*6.28+a*.12), sn=sin(seed*6.28+a*.12); vk.y=a; v.xy+=mat2(cs,-sn,sn,cs)*vq*r; vc=c*I*smoothstep(4.,16.,-v.z); gl_Position=projectionMatrix*v; return; }
  v.xy+=vq*r; vc=c*I*min(uGain,3.); gl_Position=projectionMatrix*v;
}`;
const FS = `
uniform float uT; varying vec2 vq; varying vec3 vc; varying vec4 vk;
float h1(float n){ return fract(sin(n*127.1+31.7)*43758.5453); }
float h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
void main(){
  float a;
  if(vk.x<.5){ float hy=max(0.,1.-vq.y), x=max(0.,1.-vq.x*vq.x-hy*hy); a=x*x; if(vk.w>.01){ // мерцающая россыпь: каждый уголёк вспыхивает сам по себе
      float u=vk.y*34., c=floor(u), g=u-c, h=h1(c+vk.z*173.), fl=h1(c*1.7+vk.z*57.+floor(uT*14.+h*9.)); float m=.16+3.4*fl*fl*fl*4.*g*(1.-g); a*=mix(1.,m,vk.w); } }
  else { float r=dot(vq,vq); if(r>=1.) discard; if(vk.x<1.5){ a=(1.-r); a=a*a*a*.7+.6*exp(-r*18.)*(1.-r); }
    else { vec2 p=vq*1.9+vk.z*37.; float n=n2(p+vec2(0.,-vk.y*.15))*.6+n2(p*2.3+5.)*.28+n2(p*4.9)*.12; a=(1.-r)*(1.-r)*smoothstep(.36,.80,n+.12*(1.-r)); } }
  gl_FragColor=vec4(vc*a,0.);
}`;

export function create(ctx) {
  const { kit, townScene, quality, pipe } = ctx, detail = quality.detail, SEG = detail < 0.7 ? 6 : 8;
  // лента из SEG звеньев; та же полоса растягивается в квадрат для вспышек и дыма
  const pos = [], idx = []; for (let i = 0; i <= SEG; i++) pos.push(-1, i / SEG, 0, 1, i / SEG, 0); for (let i = 0; i < SEG; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const cache = new Map(), chunk = (b) => { let c = cache.get(b.id); if (!c) { c = sparks(b, detail); cache.set(b.id, c); if (b.id >= 1000) for (const k of cache.keys()) if (k >= 1000 && Math.abs(k - b.id) > 6) cache.delete(k); } return c; };
  // вместимость — максимум одновременно живущих частиц в постановке
  let CAP = 0; for (let t = 9; t < 20; t += 0.1) { let n = 0; for (const b of show) if (t > b.t - b.rise - 0.1 && t < b.t + LIFE + 0.1) n += chunk(b).length / ST; CAP = Math.max(CAP, n); } CAP += 64;
  const geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx);
  const data = new Float32Array(CAP * ST), ib = new THREE.InstancedInterleavedBuffer(data, ST); ib.setUsage(THREE.DynamicDrawUsage);
  ['aP', 'aV', 'aC', 'aE', 'aF'].forEach((n, i) => geo.setAttribute(n, new THREE.InterleavedBufferAttribute(ib, 4, i * 4))); geo.instanceCount = 0;
  const U = { uT: { value: 0 }, uH: { value: 720 }, uGain: { value: 1 }, uFwP: { value: pipe.fwP }, uFwC: { value: pipe.fwC } };
  const mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, side: THREE.DoubleSide, ...kit.ADD });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 14; mesh.userData.noSnow = true; townScene.add(mesh);

  let key = '', base = 0; const acc = [0, 1, 2, 3].map(() => ({ w: 0, x: 0, y: 0, z: 0, r: 0, g: 0, b: 0 }));
  function update(S) {
    const t = S.t, town = S.world === 'town', sw = lastSwap(S);
    // живые разрывы; в мире обсерватории догорает только свет запущенного до подмены
    const live = t < 8 ? [] : listed(t - LIFE, t + 1.6).filter((b) => t > b.t - b.rise && (town ? b.t - b.rise >= sw : b.t < sw)).map((b) => (b.tall && S.cam && S.cam.aspect < 0.8 ? b.tall : b));
    // свет: у каждого из четырёх источников свой набор разрывов, позиция — взвешенная, поэтому скачков не бывает
    for (const s of acc) s.w = s.x = s.y = s.z = s.r = s.g = s.b = 0;
    for (const b of live) { const I = flash(b, t - b.t); if (I <= 0) continue; const s = acc[b.slot], w = I * I, c = mix(PAL[b.c1], WHITE, 0.3); s.w += w; s.x += b.x * w; s.y += b.y * w; s.z += b.z * w; s.r += c[0] * I; s.g += c[1] * I; s.b += c[2] * I; }
    acc.forEach((s, i) => { if (s.w <= 1e-9) { S.fw.pos[i].set(0, 60, 0, 1); S.fw.col[i].setRGB(0, 0, 0); return; } const m = Math.max(s.r, s.g, s.b), k = 2.8 * Math.tanh(m / 2.8) / m; S.fw.pos[i].set(s.x / s.w, s.y / s.w, s.z / s.w, 1); S.fw.col[i].setRGB(s.r * k, s.g * k, s.b * k); });

    mesh.visible = town; if (!town) return;
    if (!live.length) { geo.instanceCount = t < 1 ? 1 : 0; key = ''; U.uT.value = -1e3; return; } // до старта рисуем одну вырожденную частицу — шейдер собирается заранее, а не в полночь
    const nk = live.map((b) => b.id).join();
    if (nk !== key) { // состав сменился — перекладываем частицы; времена относительные, чтобы хватало точности float32 через часы
      key = nk; base = live[0].t; let o = 0; for (const b of live) { const c = chunk(b); if (o + c.length > data.length) break; data.set(c, o); const d = b.t - base; for (let i = o + 3; i < o + c.length; i += ST) data[i] += d; o += c.length; }
      geo.instanceCount = o / ST; ib.clearUpdateRanges(); ib.addUpdateRange(0, o); ib.needsUpdate = true;
    }
    U.uT.value = t - base; { const nx = S.shakes.find((s) => s.swap > t)?.swap ?? 1e9; U.uGain.value = (1 + (1 - S.inside) * (1.2 + 15 * S.milk)) * (1 - smooth(nx - 0.6, nx - 0.05, t)); } // снаружи разрывы просвечивают сквозь стекло и буран
    U.uH.value = pipe.size[1] || 720;
  }
  return { update, SHOW, burstsBetween, freeBurst, flash, get active() { return geo.instanceCount; } };
}
