// Звук: Web Audio API, всё синтезируется кодом. Сначала «банк» коротких заготовок (язычки шкатулки, колокол, разрывы, свисток…),
// затем планировщик раскладывает их по времени сюжета S.t. Граф не зависит от типа контекста — его же можно прогнать через OfflineAudioContext.
import * as FW from './fireworks.js';
import { T } from './timeline.js';
import { rng, hash, clamp, lerp, smooth } from './layout.js';

const { burstsBetween = () => [] } = FW; // при изолированной сборке вместо салюта может быть заглушка
const SR = 44100, TAU = Math.PI * 2, mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

// ================= банк заготовок =================
// затухающий синус рекуррентной формулой — дёшево даже на телефоне
function partial(b, f, amp, decay, t0 = 0, ph = 0) {
  if (f > SR * 0.45) return; const w = TAU * f / SR, r = Math.exp(-1 / (decay * SR)), k = 2 * r * Math.cos(w), r2 = r * r; let i = Math.floor(t0 * SR), y1 = amp * Math.sin(ph - w) / r, y2 = amp * Math.sin(ph - 2 * w) / r2;
  const e = Math.min(b.length, i + Math.ceil(decay * 9 * SR)); for (; i < e; i++) { const y = k * y1 - r2 * y2; y2 = y1; y1 = y; b[i] += y; }
}
const len = (s) => new Float32Array(Math.ceil(s * SR));
// шум с огибающей env(t) через полосовой фильтр с частотой f(t)
function noise(b, seed, env, f, q = 0.7, type = 'bp') { const r = rng(seed); let lo = 0, bd = 0; for (let i = 0; i < b.length; i++) { const t = i / SR, a = env(t); const g = 2 * Math.sin(Math.PI * Math.min(f(t), SR * 0.16) / SR), x = r() * 2 - 1; lo += g * bd; const hi = x - lo - bd / q; bd += g * hi; b[i] += a * (type === 'lp' ? lo : type === 'hp' ? hi : bd / q); } return b; }
function sweep(b, f, env, t0 = 0) { let ph = 0; for (let i = Math.floor(t0 * SR), n = 0; i < b.length; i++, n++) { const t = n / SR; ph += TAU * f(t) / SR; b[i] += Math.sin(ph) * env(t); } return b; }
function finish(b, peak = 0.9, fade = 0.03) { let m = 0, dc = 0; const n = Math.floor(fade * SR), a = 40; for (const v of b) dc += v; dc /= b.length; for (let i = 0; i < b.length; i++) { b[i] -= dc; m = Math.max(m, Math.abs(b[i])); } const k = peak / (m || 1); for (let i = 0; i < b.length; i++) b[i] *= k * Math.min(1, i / a) * Math.min(1, (b.length - 1 - i) / n); return b; }
const pulse = (a, d) => (t) => Math.min(1, t / a) * Math.exp(-t / d);

const TINES = [53, 58, 63, 68, 73, 78, 83, 88, 93, 98];
const MAKE = {
  // стальной язычок: основной тон, лёгкое биение, неточные обертоны, щелчок штифта
  ...Object.fromEntries(TINES.map((m) => ['tine' + m, () => { const f = mtof(m), d = lerp(1.5, 0.42, clamp((m - 53) / 45)), b = len(Math.min(2.8, d * 5 + 0.2)); partial(b, f, 1, d); partial(b, f * 1.0017, 0.28, d * 1.2, 0, 1); partial(b, f * 2.003, 0.20, d * 0.55); partial(b, f * 3.012, 0.09, d * 0.36); partial(b, f * 5.41, 0.10, d * 0.16); partial(b, f * 6.27, 0.13, d * 0.12); partial(b, f * 8.93, 0.05, 0.03); const c = len(0.012); noise(c, m, pulse(0.0003, 0.0022), () => 3800, 0.8); for (let i = 0; i < c.length; i++) b[i] += c[i] * 0.5; return finish(b); }])),
  // хрусталь: звёздочки и огоньки ёлки
  glass: () => { const b = len(2.6), f = 2093; partial(b, f, 1, 0.55); partial(b, f * 1.0024, 0.5, 0.7); partial(b, f * 2.76, 0.22, 0.22); partial(b, f * 4.07, 0.10, 0.10); partial(b, f * 5.4, 0.06, 0.05); return finish(b); },
  // башенный колокол, ударный тон E3: унтертон, прима, малая терция, квинта, номинал и верх; биения от неидеальной отливки
  bell: () => { const b = len(6.2), f = 164.81; for (const [r, a, d] of [[0.5, 0.42, 3.6], [0.5012, 0.2, 3.3], [1, 0.62, 2.3], [1.0021, 0.3, 2.1], [1.19, 0.5, 1.7], [1.1925, 0.2, 1.6], [1.5, 0.22, 1.2], [2, 0.75, 1.35], [2.004, 0.35, 1.2], [2.51, 0.24, 0.8], [2.66, 0.22, 0.7], [3.01, 0.30, 0.62], [4.17, 0.24, 0.42], [5.43, 0.17, 0.28], [6.79, 0.12, 0.18], [8.21, 0.08, 0.11]]) partial(b, f * r, a, d, 0, r * 2); const c = len(0.05); noise(c, 5, pulse(0.0006, 0.007), () => 2300, 0.7); for (let i = 0; i < c.length; i++) b[i] += c[i] * 0.9; return finish(b, 0.9, 0.4); },
  // разрывы: удар, треск разрыва и раскат, отражённый от гор
  ...Object.fromEntries([0, 1, 2].map((v) => ['boom' + v, () => { const b = len(2.6), f0 = [104, 88, 122][v]; sweep(b, (t) => 38 + f0 * Math.exp(-t * 13), (t) => 1.1 * Math.min(1, t / 0.002) * Math.exp(-t * 6.5)); noise(b, 40 + v, (t) => 1.5 * pulse(0.0012, 0.055)(t), (t) => 900 * Math.exp(-t * 6) + 220, 0.6); noise(b, 50 + v, (t) => 3.4 * smooth(0.02, 0.25, t) * Math.exp(-t * 2.1) * (0.6 + 0.4 * Math.sin(t * 17 + v * 2) * Math.sin(t * 7.3)), (t) => 170 + 160 * Math.exp(-t * 2), 0.6, 'lp'); return finish(b, 0.9, 0.3); }])),
  crackle: () => { const b = len(2.1), r = rng(61); for (let i = 0; i < 120; i++) { const t = 0.05 + 1.85 * Math.pow(r(), 0.8), a = (0.3 + 0.7 * r()) * (1 - t / 2.2), n0 = Math.floor(t * SR), d = 20 + r() * 90; for (let j = 0; j < 420 && n0 + j < b.length; j++) b[n0 + j] += (r() * 2 - 1) * a * Math.exp(-j / d); } return finish(b); },
  sizzle: () => { const b = len(2.4), r = rng(67); noise(b, 68, (t) => 0.4 * smooth(0, 0.4, t) * Math.exp(-t * 1.4), () => 5200, 0.5); for (let i = 0; i < 220; i++) { const t = 0.1 + 2.1 * r(), a = r() * r() * Math.exp(-t * 1.1), n0 = Math.floor(t * SR), d = 6 + r() * 26; for (let j = 0; j < 160 && n0 + j < b.length; j++) b[n0 + j] += (r() * 2 - 1) * a * Math.exp(-j / d); } return finish(b); },
  launch: () => { const b = len(1.2); noise(b, 71, (t) => Math.min(1, t / 0.03) * Math.exp(-t * 2.4), (t) => 700 + 1900 * t, 1.6); sweep(b, (t) => 760 + 620 * t + 14 * Math.sin(t * 90), (t) => 0.05 * smooth(0.05, 0.4, t) * (1 - smooth(0.8, 1.15, t))); return finish(b, 0.9, 0.1); },
  // двухтоновый паровозный свисток: короткий и длинный, с придыханием пара
  whistle: () => { const b = len(1.75), seg = (t) => (t < 0.3 ? smooth(0, 0.045, t) * (1 - smooth(0.2, 0.29, t)) : smooth(0.4, 0.47, t) * (1 - smooth(1.15, 1.7, t))); const up = (t) => 1 - 0.05 * Math.exp(-((t < 0.36 ? t : t - 0.4) * 24)) - 0.03 * smooth(1.2, 1.7, t); for (const [f, a] of [[392, 1], [493.9, 0.85], [784.6, 0.22], [988, 0.16], [1178, 0.09]]) sweep(b, (t) => f * up(t) * (1 + 0.004 * Math.sin(t * 34)), (t) => a * seg(t)); noise(b, 75, (t) => 0.9 * seg(t), () => 1500, 0.9); return finish(b, 0.9, 0.05); },
  chuff: () => finish(noise(noise(len(0.2), 81, pulse(0.006, 0.045), (t) => 900 - 2600 * t, 0.7), 82, pulse(0.01, 0.06), () => 210, 0.8, 'lp')),
  clack: () => { const b = len(0.22); for (const [t, a] of [[0, 1], [0.062, 0.75]]) { partial(b, 410, a, 0.012, t); partial(b, 1130, a * 0.4, 0.007, t); partial(b, 96, a * 0.9, 0.022, t); } return finish(b); },
  skate: () => { const b = len(0.46), e = (t) => smooth(0, 0.14, t) * (1 - smooth(0.2, 0.45, t)); noise(b, 85, (t) => e(t) * (0.75 + 0.25 * Math.sin(t * 310)), (t) => 3000 + 2300 * t, 2.4); return finish(noise(b, 86, (t) => 0.35 * e(t), () => 780, 1.2)); },
  tick: () => { const b = len(0.09); partial(b, 2150, 1, 0.006); partial(b, 3420, 0.5, 0.004); partial(b, 640, 0.5, 0.012); return finish(b, 0.9, 0.01); },
  tock: () => { const b = len(0.1); partial(b, 1560, 1, 0.007); partial(b, 2540, 0.4, 0.005); partial(b, 470, 0.7, 0.015); return finish(b, 0.9, 0.01); },
  // сквозь стекло и воду: мягкий «бульк», пузырьки
  gulp: () => { const b = len(1.5), r = rng(91); sweep(b, (t) => 70 + 230 * Math.exp(-t * 9), (t) => Math.min(1, t / 0.03) * Math.exp(-t * 6)); for (let i = 0; i < 13; i++) { const t0 = 0.08 + 1.0 * r() * r(), f = 330 + r() * 620, a = 0.10 + 0.22 * r(); sweep(b, (t) => f * (1 + t * 7), (t) => (t > 0.12 ? 0 : a * Math.min(1, t / 0.004) * Math.exp(-t * 38)), t0); } return finish(noise(b, 92, (t) => 0.9 * smooth(0, 0.12, t) * Math.exp(-t * 3.6), (t) => 260 + 420 * Math.exp(-t * 4), 0.8), 0.9, 0.2); },
  // толчок: ладонь о дерево, стекло звякнуло, вода качнулась
  thump: () => { const b = len(1.3); sweep(b, (t) => 58 + 80 * Math.exp(-t * 34), (t) => Math.min(1, t / 0.002) * Math.exp(-t * 15)); for (const [f, a, d, t] of [[236, 0.35, 0.05, 0], [417, 0.2, 0.03, 0], [1480, 0.10, 0.28, 0.012], [3260, 0.06, 0.16, 0.012], [4710, 0.04, 0.10, 0.012], [1486, 0.05, 0.25, 0.21]]) partial(b, f, a, d, t); return finish(b); },
  slosh: () => { const b = len(2.6), e = (t) => smooth(0, 0.18, t) * Math.exp(-t * 1.25) * (0.45 + 0.55 * Math.pow(Math.sin(t * 6.1 + 0.5), 2)); noise(b, 95, e, (t) => 420 + 520 * Math.pow(Math.sin(t * 6.1 + 0.9), 2), 1.3); const r = rng(96); for (let i = 0; i < 22; i++) { const t0 = 0.1 + 1.7 * r(), f = 420 + r() * 900, a = 0.05 + 0.12 * r(); sweep(b, (t) => f * (1 + t * 6), (t) => (t > 0.1 ? 0 : a * Math.min(1, t / 0.004) * Math.exp(-t * 45)), t0); } return finish(b, 0.9, 0.3); },
  // фоны: ветер (розовый шум без шва) и свеча — тихое шипение с редкими щелчками
  wind: () => { const n = 6 * SR, x = SR, b = new Float32Array(n + x), r = rng(101); let a = 0, c = 0, d = 0; for (let i = 0; i < b.length; i++) { const w = r() * 2 - 1; a = 0.997 * a + w * 0.029; c = 0.963 * c + w * 0.08; d = 0.57 * d + w * 0.25; b[i] = a * 2.2 + c + d * 0.4; } const o = new Float32Array(n); for (let i = 0; i < n; i++) { const k = i / x; o[i] = i < x ? b[i] * Math.sqrt(k) + b[n + i] * Math.sqrt(1 - k) : b[i]; } let m = 0; for (const v of o) m = Math.max(m, Math.abs(v)); return o.map((v) => v / m); },
  candle: () => { const b = len(7.3), r = rng(111); for (let i = 0; i < b.length; i++) b[i] = (r() * 2 - 1) * 0.012; for (let k = 0; k < 40; k++) { const t = r() * 7.1, a = 0.12 + 0.88 * Math.pow(r(), 3), d = 14 + r() * 70, n0 = Math.floor(t * SR), m = r() < 0.3 ? 3 : 1; for (let q = 0; q < m; q++) for (let j = 0; j < 600 && n0 + q * 900 + j < b.length; j++) b[n0 + q * 900 + j] += (r() * 2 - 1) * a * (1 - q * 0.3) * Math.exp(-j / d); } return b; },
  // импульс реверберации: ранние отражения и мягкий, темнеющий хвост
  ...Object.fromEntries(['irL', 'irR'].map((k, c) => [k, () => { const b = len(2.7), r = rng(121 + c); let lp = 0; for (let i = 0; i < b.length; i++) { const t = i / SR, g = lerp(0.62, 0.09, smooth(0, 1.6, t)); lp += g * (r() * 2 - 1 - lp); b[i] = lp * smooth(0.004, 0.05, t) * Math.exp(-t * 2.5) * (1 - smooth(2.2, 2.7, t)); } for (let i = 0; i < 9; i++) b[Math.floor((0.011 + 0.0093 * i + 0.006 * r()) * SR)] += (0.5 - 0.045 * i) * (r() < 0.5 ? -1 : 1); return b; }])),
};
const raw = {}; const make = (k) => raw[k] || (raw[k] = MAKE[k]());
// прогрев банка по кусочкам, пока показан экран «Начать»: к нажатию всё готово, кадры не дёргаются
function warm() { const q = Object.keys(MAKE); const step = () => { const k = q.shift(); if (!k) return; make(k); setTimeout(step, 24); }; setTimeout(step, 600); }

// ================= ноты =================
// Такт 3/4. Сюжет: такт 1.8 с, сильная доля точно в полночь (10.0); с 15.4 — просторнее, такт 2.0 с, сильная доля на билете (23.4).
const BAR0 = 1.0, B1 = 1.8, SLOW = 8, T_SLOW = BAR0 + SLOW * B1, B2 = 2.0;
const barT = (n) => (n < SLOW ? BAR0 + n * B1 : T_SLOW + (n - SLOW) * B2), barL = (n) => (n < SLOW ? B1 : B2);
const CH = { G: [43, 55, 62, 71], Em: [40, 59, 64, 67], C: [48, 55, 64, 71], Am: [45, 57, 64, 72], D: [50, 57, 60, 66], Bm: [47, 59, 62, 66], Gb: [47, 55, 62, 67], Cg: [43, 60, 64, 71] };
// [аккорд, восьмая, нота, восьмая, нота …] — своя мелодия
const STORY = [
  ['G', 0, 83, 2, 86, 4, 81], ['Em', 0, 79, 3, 83, 4, 88], ['C', 0, 86, 2, 88, 3, 84, 5, 83], ['Am', 0, 81, 2, 84, 4, 88], ['D', 0, 78, 1, 81, 2, 84, 3, 86, 4, 90, 5, 93],
  ['G', 0, 95, 0, 83, 2, 91, 4, 86], ['Em', 0, 88, 2, 91, 3, 90, 4, 86], ['C', 0, 88, 2, 84, 4, 86, 5, 90], ['G', 0, 91, 3, 86], ['Em', 0, 90, 4, 83], ['C', 0, 86, 2, 88, 4, 91], ['Am', 0, 84, 3, 88, 5, 90], ['G', 0, 91, 3, 86, 5, 83], ['Cg', 0, 88, 3, 86],
];
const LOOP = [
  ['G', 0, 83, 2, 86, 4, 81], ['Em', 0, 79, 3, 83, 4, 88], ['C', 0, 86, 2, 88, 3, 84, 5, 83], ['D', 0, 81, 4, 78], ['G', 0, 83, 2, 86, 4, 91], ['Bm', 0, 90, 3, 86, 4, 83], ['C', 0, 88, 2, 86, 4, 84], ['D', 0, 86, 5, 81],
  ['Em', 0, 79, 1, 83, 2, 88, 4, 90], ['C', 0, 91, 3, 88, 5, 86], ['Am', 0, 84, 2, 88, 4, 93], ['D', 0, 90, 3, 86, 5, 84], ['Gb', 0, 83, 2, 86, 4, 91], ['C', 0, 95, 2, 93, 4, 91], ['Am', 0, 88, 2, 84, 3, 86, 5, 78], ['G', 0, 79],
];
const bar = (n) => (n < STORY.length ? STORY[n] : LOOP[(n - STORY.length) % LOOP.length]);

// ================= граф =================
// ac — любой BaseAudioContext; t0 — время сюжета, с которого играем; muted — начальная громкость
export function createEngine(ac, { t0 = 0, muted = false, cache = {} } = {}) {
  const buf = (k) => cache[k] || (cache[k] = (() => { const d = make(k), b = ac.createBuffer(1, d.length, SR); b.copyToChannel(d, 0); raw[k] = null; return b; })()); // дальше живёт только AudioBuffer
  const gain = (v, ...to) => { const g = ac.createGain(); g.gain.value = v; to.forEach((d) => g.connect(d)); return g; };
  const filt = (type, f, q, to, g = 0) => { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.gain.value = g; b.connect(to); return b; };

  // мастер: компрессор-лимитер и мягкое ограничение — выше 0.95 сигнал не выйдет никогда
  const out = gain(0, ac.destination), clip = ac.createWaveShaper(), lim = ac.createDynamicsCompressor(), curve = new Float32Array(2049);
  for (let i = 0; i < 2049; i++) { const x = i / 1024 - 1, a = Math.abs(x); curve[i] = Math.sign(x) * (a < 0.6 ? a : 0.6 + 0.35 * Math.tanh((a - 0.6) / 0.35)); } clip.curve = curve; clip.connect(out);
  lim.threshold.value = -14; lim.knee.value = 10; lim.ratio.value = 8; lim.attack.value = 0.004; lim.release.value = 0.22; lim.connect(clip);
  const master = gain(0.62, filt('highpass', 28, 0.7, lim));
  // мир внутри шара: снаружи глухо, внутри — открыто
  const shelf = filt('highshelf', 2600, 0.7, master, -12), glass = filt('lowpass', 600, 0.5, shelf), world = gain(1, glass);
  const conv = ac.createConvolver(); if (!cache.ir) { // импульс обязан быть в частоте контекста (44.1/48 кГц) — пересчитываем
    const q = SR / ac.sampleRate, n = Math.floor(make('irL').length / q) - 1, b = ac.createBuffer(2, n, ac.sampleRate); ['irL', 'irR'].forEach((k, c) => { const d = make(k), o = b.getChannelData(c); for (let i = 0; i < n; i++) { const x = i * q, j = x | 0; o[i] = lerp(d[j], d[j + 1], x - j); } }); cache.ir = b; } conv.buffer = cache.ir;
  const wet = gain(1, conv); conv.connect(gain(1.5, world));
  const roomF = filt('lowpass', 16000, 0.5, master), room = gain(1, roomF); // комната: свеча, толчок
  const music = gain(0.66, world);

  // фоновые петли
  const loops = []; const loop = (k, rate, dst, off = 0) => { const s = ac.createBufferSource(); s.buffer = buf(k); s.loop = true; s.playbackRate.value = rate; s.connect(dst); s.start(0, off); loops.push(s); };
  const gCandle = gain(0, room), gRoom = gain(0, filt('lowpass', 240, 0.5, room)), gHum = gain(0, filt('lowpass', 210, 0.9, world)), windF = filt('bandpass', 520, 0.9, world), gWind = gain(0, windF), stormF = filt('bandpass', 420, 0.8, master), gStorm = gain(0, stormF);
  loop('candle', 1, gCandle); loop('wind', 0.6, gRoom, 1); loop('wind', 0.45, gHum, 2); loop('wind', 1, gWind, 3); loop('wind', 0.85, gStorm, 4);

  // одна заготовка
  function play(k, at, { g = 1, rate = 1, pan = 0, dst = world, send = 0, lp = 0 } = {}) {
    const now = ac.currentTime; if (at < now - 0.35) return; at = Math.max(at, now + 0.002); const s = ac.createBufferSource(); s.buffer = buf(k); s.playbackRate.value = rate; const v = ac.createGain(); v.gain.value = g; let n = s; if (lp) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; f.Q.value = 0.4; n.connect(f); n = f; } n.connect(v); n = v;
    if (pan) { const p = ac.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); n.connect(p); n = p; } n.connect(dst); if (send) { const w = ac.createGain(); w.gain.value = send; n.connect(w); w.connect(wet); } s.start(at);
  }
  const tine = (m, at, g, o = {}) => { let b = TINES[0]; for (const x of TINES) if (Math.abs(x - m) < Math.abs(b - m)) b = x; play('tine' + b, at, { g, rate: Math.pow(2, (m - b) / 12), send: 0.22, dst: music, pan: (m - 78) / 60, ...o }); };
  const chime = (m, at, g, o = {}) => play('glass', at, { g, rate: Math.pow(2, (m - 96) / 12), send: 0.5, ...o });
  // тёплый пэд: пары слегка расстроенных треугольников под мягким фильтром
  function pad(notes, at, dur, g) {
    const now = ac.currentTime; if (at + dur < now) return; at = Math.max(at, now + 0.002); const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 760; f.Q.value = 0.3; const v = ac.createGain(); v.gain.setValueAtTime(0, at); v.gain.linearRampToValueAtTime(g, at + dur * 0.42); v.gain.setValueAtTime(g, at + dur * 0.62); v.gain.linearRampToValueAtTime(0, at + dur * 1.35); f.connect(v); v.connect(world); const w = ac.createGain(); w.gain.value = 0.35; v.connect(w); w.connect(wet);
    notes.forEach((m, i) => { for (const d of [-4, 5]) { const o = ac.createOscillator(); o.type = 'triangle'; o.frequency.value = mtof(m); o.detune.value = d + i; const a = ac.createGain(); a.gain.value = 0.5 / notes.length; o.connect(a); a.connect(f); o.start(at); o.stop(at + dur * 1.35 + 0.05); } });
  }

  // ---------- партитура ----------
  function playBar(n, when) { // when(t) — время сюжета -> время контекста
    const b = bar(n), t = barT(n), e = barL(n) / 6, c = CH[b[0]], free = n >= STORY.length, calm = n >= SLOW, h = (i) => hash(n * 17.3 + i * 3.1), dt = (i) => (h(i) - 0.5) * 0.022 + (h(i + 40) < 0.06 ? 0.03 : 0); // неровность механизма
    if (free && (n - STORY.length) % 56 >= 48) { pad(c.slice(1), when(t), barL(n), 0.08); return; } // изредка шкатулка «отдыхает»
    const k = free ? 0.62 : n === 5 ? 1.15 : n === 6 || n === 7 ? 1 : 0.85;
    for (let i = 1; i < b.length; i += 2) { const at = when(t + b[i] * e + dt(b[i])); tine(b[i + 1], at, k * (0.50 + 0.10 * h(i + 9)) * (b[i] === 0 ? 1.12 : 0.9)); if (n >= 5 && n <= 8 && b[i] === 0) tine(b[i + 1] - 12, at + 0.012, k * 0.28); }
    tine(c[0] + 12, when(t + dt(11)), k * 0.40); // бас — «раз», аккорд — «два-три»
    for (const [q, i] of calm ? [[1, 1], [2, 2], [3, 3], [5, 2]] : [[2, 1], [2, 2], [3, 3], [4, 2], [5, 3]]) tine(c[i], when(t + q * e + dt(20 + q + i)), k * (0.17 + 0.05 * h(q + 60)));
    if (n >= 5) pad(c.slice(n < 8 ? 0 : 1), when(t - 0.15), barL(n), free ? 0.075 : n < 8 ? 0.17 : 0.25);
  }
  // события сюжета: [t, (at) => …]
  const EV = []; const ev = (t, f) => EV.push([t, f]);
  // заводной ключ и затакт
  for (let i = 0; i < 4; i++) ev(0.06 + i * 0.085, (at) => play('tick', at, { g: 0.22 + 0.04 * i, rate: 0.62, dst: room })); ev(0.4, (at) => tine(74, at, 0.34)); ev(0.7, (at) => tine(79, at, 0.42));
  // проход сквозь стекло: туда, обратно и ещё раз — к звёздам
  for (const [t, g, r] of [[T.cross - 0.12, 0.5, 1], [T.exit - 0.1, 0.42, 0.86], [T.enter2 - 0.15, 0.34, 1.1]]) ev(t, (at) => play('gulp', at, { g, rate: r, dst: master, send: 0.12 }));
  // поезд: пых-пых и стыки, ближе всего около 5.5, уезжает влево
  { const near = (t) => Math.exp(-(((t - 5.5) / 0.62) ** 2)); for (let i = 0; i < 26; i++) { const t = 4.45 + i * 0.112, a = near(t); if (a > 0.03) ev(t, (at) => play('chuff', at, { g: (i % 4 ? 0.46 : 0.68) * a, rate: 0.92 + 0.12 * hash(i), pan: lerp(-0.25, -0.75, smooth(4.6, 6.4, t)), send: 0.05 })); } for (let i = 0; i < 9; i++) { const t = 4.7 + i * 0.235, a = near(t); ev(t, (at) => play('clack', at, { g: 0.52 * a, pan: -0.5, send: 0.04 })); } }
  ev(5.0, (at) => play('whistle', at, { g: 0.36, pan: -0.45, send: 0.35 }));
  for (let i = 0; i < 5; i++) ev(6.15 + i * 0.27, (at) => play('skate', at, { g: 0.20 * (1 - 0.12 * Math.abs(i - 2)), rate: 0.9 + 0.22 * hash(i + 3), pan: [-0.5, 0.35, -0.15, 0.5, -0.3][i], send: 0.08 }));
  // огни ёлки: хрустальные переливы всё выше (четыре ноты вверх, шаг назад), в конце — звезда
  { const P = [74, 76, 79, 81, 83], N = 28; for (let i = 0; i < N; i++) { const q = i / (N - 1), k = (i >> 2) * 2 + (i & 3), m = P[k % 5] + 12 * Math.floor(k / 5); ev(lerp(T.treeOn, T.treeFull, q), (at) => chime(m, at, 0.05 + 0.06 * q, { pan: 0.7 * Math.sin(i * 0.9) })); } for (const [m, d] of [[91, 0], [95, 0.04], [98, 0.08], [103, 0.13]]) ev(T.treeFull + d, (at) => chime(m, at, 0.11)); }
  // часы перед полуночью
  for (let i = 0; i < 4; i++) ev(9 + i * 0.25, (at) => play(i % 2 ? 'tock' : 'tick', at, { g: 0.55 + 0.13 * i, send: 0.15, pan: 0.15 }));
  // бой колокола
  [10, 10.9, 11.8, 12.7, 13.6].forEach((t, i) => ev(t, (at) => play('bell', at, { g: 0.74 - 0.04 * i, send: 0.3, pan: 0.12 })));
  // толчок и вода; затем буран стихает
  const bump = (at, k) => { play('thump', at, { g: 0.95 * k, dst: master }); play('slosh', at + 0.05, { g: 0.42 * k, dst: master, send: 0.1 }); play('slosh', at + 0.75, { g: 0.22 * k, rate: 0.8, dst: master, pan: 0.3 }); };
  ev(T.shake, (at) => bump(at, 1));
  // звёзды складываются в слова — рассыпанные перезвоны, затем мягкий аккорд на билете
  { const P = [86, 88, 91, 93, 95, 98, 100, 103]; for (let i = 0; i < 26; i++) { const q = (i + hash(i + 70) * 0.8) / 26; ev(lerp(T.text, T.text + 2.0, q), (at) => chime(P[Math.floor(hash(i * 5.3) * 5 + q * 3)], at, 0.035 + 0.045 * hash(i + 31), { pan: hash(i + 11) * 1.6 - 0.8, send: 0.8 })); } }
  [55, 62, 67, 71, 74, 81].forEach((m, i) => ev(T.ticket + i * 0.055, (at) => tine(m, at, 0.36 - 0.025 * i, { send: 0.5 })));
  EV.sort((a, b) => a[0] - b[0]);

  // салют: шипение взлёта, удар, раскат; у каждого типа — свой хвост
  function burst(b, when) {
    const g = 0.30 + 0.16 * b.I * b.soft, pan = clamp(b.x / 52, -0.8, 0.8), v = b.id % 3, far = b.t > 27 ? 0.6 : 1;
    play('boom' + v, when(b.t + 0.012), { g: g * far, rate: 0.9 + 0.22 * hash(b.id + 5), pan, send: 0.32 });
    if (b.type === 'crackle') play('crackle', when(b.t + 0.55), { g: 0.42 * far, pan, send: 0.25 }); else if (b.type === 'willow' || b.type === 'chrys' || b.type === 'palm') play('sizzle', when(b.t + 0.3), { g: 0.13 * far, pan, send: 0.3 });
    if (b.type === 'heart') [79, 83, 86, 91].forEach((m, i) => chime(m + 12, when(b.t + 0.1 + i * 0.07), 0.09));
  }

  // ---------- планировщик ----------
  const AHEAD = 0.28; let cur = t0 - 0.02, evI = EV.findIndex((e) => e[0] >= cur), barI = 0, ctl = -1; if (evI < 0) evI = EV.length; while (barT(barI) < cur) barI++;
  const set = (p, v, at, tc) => p.setTargetAtTime(v, at, tc);
  // now — время контекста, соответствующее S.t; to — до какого момента сюжета раскладывать (по умолчанию чуть вперёд)
  function schedule(S, now, to = S.t + AHEAD) {
    const when = (t) => now + (t - S.t); if (to <= cur) return;
    while (evI < EV.length && EV[evI][0] < to) { EV[evI][1](when(EV[evI][0])); evI++; }
    while (barT(barI) - 0.16 < to) { playBar(barI, when); barI++; }
    for (const b of burstsBetween(cur, to + 1.6, S)) { const up = b.t - b.rise; if (up >= cur && up < to) play('launch', when(up), { g: 0.07, rate: 0.9 + 0.3 * hash(b.id), pan: clamp(b.x / 52, -0.8, 0.8), send: 0.2 }); if (b.t >= cur && b.t < to) burst(b, when); }
    if (S.world === 'town' && to > 30) { const p = 25.88, w = 4.96 + Math.floor((to - 4.96) / p) * p; if (w >= cur && w < to) play('whistle', when(w), { g: 0.06, pan: -0.5, send: 0.5, lp: 1400 }); } // далёкий поезд
    cur = to;
  }
  function control(S, at) { // плавные фоны и «стекло» — по положению камеры и силе бурана
    if (at - ctl < 0.045 && ctl >= 0) return; const first = ctl < 0; ctl = at; const i = clamp(S.inside ?? 0), tc = first ? 0.001 : 0.07, e = clamp(S.energy ?? 0, 0, 1.2), br = 0.75 + 0.25 * Math.sin(S.t * 0.9) * Math.sin(S.t * 0.37 + 1);
    set(glass.frequency, 600 * Math.pow(30, Math.pow(i, 1.25)), at, tc); set(shelf.gain, -12 * (1 - i), at, tc); set(world.gain, lerp(0.92, 1, i), at, tc);
    set(roomF.frequency, 15000 * Math.pow(0.05, i), at, tc); set(gCandle.gain, 0.75 * (1 - i), at, tc); set(gRoom.gain, 0.16 * (1 - i), at, tc);
    set(gHum.gain, 0.20 * i * br, at, tc); set(gWind.gain, 0.045 * i * (1.6 - br), at, 0.2); set(windF.frequency, 460 + 200 * Math.sin(S.t * 0.7) * br, at, 0.2);
    set(gStorm.gain, 0.34 * e * lerp(0.6, 1, i), at, 0.12); set(stormF.frequency, 300 + 420 * e + 140 * Math.sin(S.t * 2.3), at, 0.1);
  }
  let quiet = muted; const level = (tc = 0.05) => set(out.gain, quiet ? 0 : 1, ac.currentTime, tc); level(0.03);
  return {
    schedule, control, bump: (k) => bump(ac.currentTime + 0.01, k), get cursor() { return cur; },
    mute(v) { quiet = v; level(); },
    stop() { quiet = true; out.gain.cancelScheduledValues(ac.currentTime); set(out.gain, 0, ac.currentTime, 0.035); setTimeout(() => { loops.forEach((s) => { try { s.stop(); } catch { /* уже остановлен */ } }); out.disconnect(); }, 320); },
  };
}

// ================= живой звук =================
export function createAudio() {
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return { unlock() {}, cue() {}, start() {}, stop() {}, shake() {}, setMuted() {}, update() {} };
  let ac = null, eng = null, muted = false, off = null, started = false; const cache = {};
  warm();
  const resume = () => { if (ac && started && !document.hidden && ac.state !== 'running') ac.resume().catch(() => {}); };
  document.addEventListener('visibilitychange', () => { if (!ac) return; if (document.hidden) ac.suspend().catch(() => {}); else resume(); });
  addEventListener('pageshow', resume); addEventListener('pointerdown', resume); addEventListener('touchend', resume); // iOS отдаёт звук только по касанию, в том числе после звонка
  return {
    start(t0 = 0) {
      if (!ac) { try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* старый Safari */ } ac = new AC({ latencyHint: 'balanced' }); }
      eng?.stop(); started = true; off = null; eng = createEngine(ac, { t0, muted, cache }); resume();
    },
    unlock() {}, cue() {},
    stop() { eng?.stop(); eng = null; },
    shake(k = 1) { eng?.bump(clamp(k, 0.3, 1)); },
    setMuted(v) { muted = v; eng?.mute(v); },
    update(S) {
      if (!eng || ac.state !== 'running') { off = null; return; }
      // часы сюжета и часы звука идут порознь: держим сглаженную разницу, при скачке — пересинхронизация
      const now = ac.currentTime, o = now - S.t; off = off === null || Math.abs(o - off) > 0.12 ? o : off + (o - off) * 0.04;
      const lat = Math.min(0.2, ac.outputLatency || 0), at = S.t + off - lat;
      eng.schedule(S, at, S.t + 0.28 + lat); eng.control(S, now);
    },
  };
}
