// Звуковой мир: где что звучит, что слышит камера и когда это случается. Источники стоят в тех же метрах, что и картинка.
// Граф не знает, живой контекст или OfflineAudioContext, — поэтому весь фильм можно посчитать и измерить (tools/sound.mjs).
import { Vector3 } from 'three';
import * as FW from '../fireworks.js';
import * as OBS from '../observatory.js';
import { CAROUSEL } from '../fair.js';
import { onPath } from '../people/pose.js';
import { T } from '../timeline.js';
import { TREE, TOWER, POND, TUNNEL, BRIDGE, CANDLE, PHOTO_SLOTS, hash, clamp, lerp, smooth } from '../layout.js';
import { SR, CHUFF, mtof, take, tineFor } from './bank.js';
import { bar, barT, barL, CH, STORY_BARS, CALM } from './score.js';

const { burstsBetween = () => [] } = FW, { meteorsBetween = () => [] } = OBS; // при изолированной сборке вместо модулей бывают заглушки
const { sin, cos, max, min, abs, floor, ceil, hypot, exp, PI } = Math, TAU = PI * 2;
const TIE = 5.5 - 30.6 / 13, TAIL = 1.35; // выхлоп №0 (как в railway.js); вагоны едут на полторы секунды позади паровоза
const still = { trainPos: (t, o) => o.set(-40, 5, 25), trainInTunnel: () => false, trainLap: 25.88, whistleAt: [4.96, 5.74] };

// Места. ref — до этой дистанции в полную силу, floor — тише не станет, wet — доля отражений. Законы громкости подобраны
// по важности в кадре, а не по физике: поезд слышно через весь город, конёк — только рядом.
const PLACE = {
  loco: { bus: 'train', ref: 34, floor: 0.10, wet: 0.22, w: 'town' }, cars: { bus: 'train', ref: 22, floor: 0.04, wet: 0.16, w: 'town' },
  tower: { bus: 'bell', ref: 30, floor: 0.22, wet: 0.30, w: 'town' }, tree: { bus: 'town', ref: 24, floor: 0.12, wet: 0.55, w: 'town' },
  market: { bus: 'town', ref: 15, floor: 0.02, wet: 0.45, w: 'town', flat: true }, walk: { bus: 'town', ref: 11, floor: 0.01, wet: 0.15, w: 'town', flat: true },
  sleigh: { bus: 'town', ref: 14, floor: 0.01, wet: 0.30, w: 'town', flat: true }, fair: { bus: 'town', ref: 12, floor: 0.01, wet: 0.40, w: 'town', flat: true },
  dome: { bus: 'obs', ref: 30, floor: 0.05, wet: 0.50, w: 'obs' }, candle: { bus: 'room', ref: 170, floor: 0, wet: 0.35 }, globe: { bus: 'room', ref: 330, floor: 0, wet: 0.30 },
  echoA: { bus: 'echo', ref: 80, floor: 0.30, wet: 0.9, w: 'town', flat: true }, echoB: { bus: 'echo', ref: 80, floor: 0.30, wet: 0.9, w: 'town', flat: true },
  stormA: { bus: 'storm', ref: 99, floor: 1, wet: 0 }, stormB: { bus: 'storm', ref: 99, floor: 1, wet: 0 },
};
// Разовым звукам — несколько мест по очереди (n). flat — простая панорама вместо HRTF: дорогих голосов в городе не больше дюжины.
const SHOT = {
  town: { bus: 'town', n: 3, ref: 17, floor: 0.02, wet: 0.30, w: 'town' }, rink: { bus: 'town', n: 3, ref: 13, floor: 0.01, wet: 0.25, w: 'town', flat: true },
  fw: { bus: 'fw', n: 5, ref: 62, floor: 0.30, wet: 0.40, w: 'town' }, rise: { bus: 'fw', n: 2, ref: 50, floor: 0.2, wet: 0.4, w: 'town', flat: true }, obs: { bus: 'obs', n: 3, ref: 99, floor: 1, wet: 0.75, w: 'obs' },
};

// solo — оставить один стебель, bare — без лимитера: это нужно только измерениям
export function createEngine(ac, { train = still, ways = null, mobile = false, cache = {}, solo = '', bare = false } = {}) {
  const now = () => ac.currentTime, on = (stem) => !solo || solo === stem;
  const buf = (k) => cache[k] || (cache[k] = (() => { const { d, sr } = take(k), b = ac.createBuffer(1, d.length, sr); b.copyToChannel(d, 0); return b; })());
  const gain = (v, ...to) => { const g = ac.createGain(); g.gain.value = v; to.forEach((d) => g.connect(d)); return g; };
  const filt = (type, f, q, to, g = 0) => { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.gain.value = g; try { b.frequency.automationRate = 'k-rate'; } catch { /* посчитает точнее, чем нужно */ } b.connect(to); return b; };
  // плавно вести параметр; мелкие изменения пропускаем — меньше работы звуковому потоку
  const put = (p, v, tc = 0.06, hard = false) => { if (abs(v - (p.goal ?? 1e9)) < abs(v) * 0.006 + 1e-5) return; p.setTargetAtTime(v, now(), hard ? 0.012 : tc); p.goal = v; };
  const panner = (v) => { const p = ac.createStereoPanner(); p.pan.value = v; return p; };

  // ---------- мастер: лимитер и мягкое ограничение — выше −1 дБ сигнал не выйдет ----------
  const out = gain(0, ac.destination), clip = ac.createWaveShaper(), lim = ac.createDynamicsCompressor(), curve = new Float32Array(2049);
  for (let i = 0; i < 2049; i++) { const x = i / 1024 - 1, a = abs(x); curve[i] = Math.sign(x) * (a < 0.55 ? a : 0.55 + 0.30 * Math.tanh((a - 0.55) / 0.30)); } clip.curve = curve; clip.oversample = mobile ? 'none' : '2x'; clip.connect(out);
  lim.threshold.value = -12; lim.knee.value = 10; lim.ratio.value = 6; lim.attack.value = 0.003; lim.release.value = 0.24; lim.connect(clip);
  const master = gain(bare ? 1 : mobile ? 0.57 : 0.5, filt('highpass', mobile ? 95 : 30, 0.7, bare ? out : lim)); // динамик телефона низа не сыграет, а лимитер им займётся — срезаем

  // ---------- помещения ----------
  const hall = (n, g, to) => { const k = 'ir' + n; if (!cache[k]) { const [l, r] = ['L', 'R'].map((c) => take(k + c).d), q = SR / ac.sampleRate, m = min(floor(l.length / q) - 1, mobile ? 1.6 * ac.sampleRate : 1e9), b = ac.createBuffer(2, m, ac.sampleRate); [l, r].forEach((d, c) => { const o = b.getChannelData(c); for (let i = 0; i < m; i++) { const x = i * q, j = x | 0; o[i] = lerp(d[j], d[j + 1], x - j) * min(1, (m - i) / 9600); } }); cache[k] = b; } const c = ac.createConvolver(); c.buffer = cache[k]; c.connect(gain(g, to)); return c; }; // импульс обязан быть в частоте контекста; свёртка — самое дорогое в графе, поэтому на телефоне хвост короче
  const shelf = filt('highshelf', 2600, 0.7, master, -14), glass = filt('lowpass', 520, 0.8, shelf), world = gain(1, glass); // всё, что внутри шара: снаружи глухо, как под водой
  const halls = {}, wet = gain(1), roomWet = gain(1), room0 = hall('Room', 0.9, master), mix = gain(1);
  const bus = {}; for (const [k, d, w] of [['music', mix, wet], ['train', world, wet], ['town', world, wet], ['bell', world, wet], ['fw', world, wet], ['echo', world, wet], ['obs', world, wet], ['air', world, wet], ['storm', master, roomWet], ['room', master, roomWet], ['cue', master, wet]]) { const dd = gain(1, d), dw = gain(1, w); bus[k] = { bus: k, dry: gain(1, dd), wet: gain(1, dw), duck: [dd.gain, dw.gain] }; }
  // приглушить всё лишнее под главным звуком; hold = 0 — отпустит следующий
  const duck = (names, depth, at, hold, rel = 0.35, att = 0.02) => { for (const n of names) for (const p of bus[n].duck) { p.setTargetAtTime(depth, max(now(), at - 0.03), att); if (hold) p.setTargetAtTime(1, at + hold, rel); } };

  // ---------- места ----------
  const ear = { x: 0, y: 0, z: 0, f: [0, 0, -1], r: [1, 0, 0], v: 0, t: -1, dt: 1 / 60 }; let where = 'town'; const places = {}, away = (p) => hypot(p.x - ear.x, p.y - ear.y, p.z - ear.z);
  function place(id, spec = PLACE[id]) {
    if (places[id]) return places[id]; const p = places[id] = { x: 0, y: 0, z: 0, dull: 2e4, k: 1, d: 1, rate: 1, tuned: new Set(), until: 0, on: false, ...spec };
    if (mobile || p.flat) p.pan = panner(0); else { p.hrtf = ac.createPanner(); Object.assign(p.hrtf, { panningModel: 'HRTF', rolloffFactor: 0 }); } // громкость с расстоянием считаем сами, панораме остаётся направление
    p.snd = gain(0); p.vol = gain(0, p.pan || p.hrtf, p.snd); p.in = filt('lowpass', 2e4, 0.5, p.vol); return p;
  }
  // замолчавшее место вынимаем из графа: пустые фильтры и панорамы иначе считаются вхолостую и съедают половину времени
  function wake(p, until) { p.until = max(p.until, until); if (p.on) return; p.on = true; (p.pan || p.hrtf).connect(bus[p.bus].dry); p.snd.connect(bus[p.bus].wet); aim(p, true); }
  const rest = (p) => { p.on = false; (p.pan || p.hrtf).disconnect(); p.snd.disconnect(); };
  function aim(p, hard) {
    const dx = p.x - ear.x, dy = p.y - ear.y, dz = p.z - ear.z, d = max(1, hypot(dx, dy, dz)), side = (dx * ear.r[0] + dy * ear.r[1] + dz * ear.r[2]) / d, front = (dx * ear.f[0] + dy * ear.f[1] + dz * ear.f[2]) / d;
    const near = p.ref / max(p.ref, d), vr = clamp((d - p.d) / max(1e-3, ear.dt), -30, 30); p.d = d; p.rate += (343 / (343 + vr * 1.25) - p.rate) * (hard ? 0 : 0.2); // доплер чуть щедрее настоящего
    put(p.vol.gain, p.w && p.w !== where ? 0 : p.k * lerp(p.floor, 1, near), 0.06, hard); put(p.snd.gain, p.wet * lerp(1.7, 1, near), 0.1, hard);
    put(p.in.frequency, min(p.dull, 21000 * exp(-d / 140) * (front < 0 ? 1 + front * (p.pan ? 0.55 : 0.25) : 1) + 900), 0.06, hard); // воздух съедает верх, звук из-за спины темнее
    if (p.pan) put(p.pan.pan, clamp(side * 0.86, -0.86, 0.86), 0.04, hard); else if (p.hrtf.positionX) { p.hrtf.positionX.value = p.x; p.hrtf.positionY.value = p.y; p.hrtf.positionZ.value = p.z; } else p.hrtf.setPosition(p.x, p.y, p.z);
    for (const s of p.tuned) put(s.playbackRate, s.base * p.rate, 0.05);
  }
  const move = (id, x, y, z, spec) => { const fresh = !places[id], p = place(id, spec); p.x = x; p.y = y; p.z = z; if (p.on && (fresh || spec)) aim(p, true); return p; };
  const turn = {}, spot = (kind, x, y, z) => { turn[kind] = ((turn[kind] ?? -1) + 1) % SHOT[kind].n; return move(kind + turn[kind], x, y, z, SHOT[kind]); };
  const ahead = (x, y, r = 30) => spot('obs', ear.x + ear.f[0] * r + ear.r[0] * x * r * 1.2, ear.y + ear.f[1] * r + y * r * 0.5, ear.z + ear.f[2] * r + ear.r[2] * x * r * 1.2); // точка на небе по координате экрана

  // музыка: снаружи играет сама шкатулка — маленькая, в глубине комнаты; внутри шара раскрывается вокруг
  const open = gain(0, master), closed = gain(0, filt('highpass', 260, 0.7, filt('lowpass', 3600, 0.6, place('globe').in))); mix.connect(open); let outside = false, heard = 0; // комнату и «шкатулку за стеклом» считаем, только пока они слышны

  // ---------- разовый звук ----------
  const live = new Set();
  function play(k, at, { to, g = 1, rate = 1, pan = 0, send = 0, stem, tune = false, echo = 0 }) {
    if (!on(stem || to.bus) || at < now() - 0.35) return; at = max(at, now() + 0.002); const s = ac.createBufferSource(), v = ac.createGain(); s.buffer = buf(k); v.gain.value = g; s.connect(v); let n = v;
    if (pan) { n = panner(clamp(pan, -1, 1)); v.connect(n); } n.connect(to.in || to.dry); if (send) n.connect(gain(send, to.wet)); if (echo) v.connect(gain(echo, echoIn));
    s.base = rate; s.playbackRate.value = rate * (tune ? to.rate : 1); if (tune) to.tuned.add(s); live.add(s); s.onended = () => { live.delete(s); to.tuned?.delete(s); v.disconnect(); n.disconnect(); }; s.start(at); const end = at + s.buffer.duration / rate + 0.6; if (to.in) wake(to, end); if (echo) for (const p of echoes) wake(p, end + 1);
  }
  // эхо от горы с тоннелем и от хребта за площадью
  const echoIn = gain(1), echoes = []; for (const [id, d, f, g, x, y, z] of [['echoA', 0.58, 1700, 0.8, TUNNEL.cx, 24, TUNNEL.cz - 4], ['echoB', 0.97, 1100, 0.6, 58, 18, -40]]) { const l = ac.createDelay(1.5); l.delayTime.value = d; echoIn.connect(l); echoes.push(move(id, x, y, z)); l.connect(filt('lowpass', f, 0.6, gain(g, echoes.at(-1).in))); }

  // ---------- шкатулка ----------
  const tine = (m, at, g, o = {}) => { const b = tineFor(m); play('tine' + b, at, { to: bus.music, stem: 'music', g, rate: Math.pow(2, (m - b) / 12), send: 0.2, pan: (m - 78) / 60, ...o }); };
  const chime = (m, at, g, to, o = {}) => play('glass', at, { to, g, rate: Math.pow(2, (m - 96) / 12), ...o });
  // тёплый пэд: пары слегка расстроенных треугольников под мягким фильтром
  function pad(notes, at, dur, g, B = bus.music, stem = 'music', rise = 0.42) {
    if (!on(stem) || at + dur < now()) return; at = max(at, now() + 0.002); const v = gain(0, B.dry, gain(0.4, B.wet)), f = filt('lowpass', 820, 0.3, v), e = at + dur * 1.35; v.gain.setValueAtTime(0, at); v.gain.linearRampToValueAtTime(g, at + dur * rise); v.gain.setValueAtTime(g, at + dur * 0.62); v.gain.linearRampToValueAtTime(0, e);
    notes.forEach((m, i) => { for (const d of [-4, 5]) { const o = ac.createOscillator(); o.type = 'triangle'; o.frequency.value = mtof(m); o.detune.value = d + i; o.connect(gain(0.5 / notes.length, f)); o.start(at); o.stop(e + 0.05); live.add(o); o.onended = () => live.delete(o); } });
  }
  function playBar(n, when, S) {
    const b = bar(n), t = barT(n), e = barL(n) / 6, c = CH[b[0]], free = n >= STORY_BARS, calm = n >= CALM, h = (i) => hash(n * 17.3 + i * 3.1), dt = (i) => (h(i) - 0.5) * 0.022 + (h(i + 40) < 0.06 ? 0.03 : 0); // неровность механизма
    if (S.world === 'town' && S.inside > 0.4) { const p = move('fair', CAROUSEL.x, 3.5, CAROUSEL.z); if (away(p) < 45) for (const [q, i] of [[0, 1], [2, 2], [3, 3], [4, 2]]) play('organ', when(t + q * e + 0.02), { to: p, g: 0.11, rate: Math.pow(2, (c[i] - (q ? 60 : 72)) / 12), stem: 'town' }); } // карусельный органчик вторит тем же аккордам
    if (free && (n - STORY_BARS) % 56 >= 48) { pad(c.slice(1), when(t), barL(n), 0.08); return; } // изредка шкатулка «отдыхает»
    const k = free ? 0.62 : n === 5 ? 1.2 : n === 6 || n === 7 ? 1.05 : 0.85;
    for (let i = 1; i < b.length; i += 2) { const at = when(t + b[i] * e + dt(b[i])); tine(b[i + 1], at, k * (0.50 + 0.10 * h(i + 9)) * (b[i] === 0 ? 1.12 : 0.9)); if (n >= 5 && n <= 8 && b[i] === 0) tine(b[i + 1] - 12, at + 0.012, k * 0.28); }
    tine(c[0] + 12, when(t + dt(11)), k * 0.40); // бас — «раз», аккорд — «два-три»
    for (const [q, i] of calm ? [[1, 1], [2, 2], [3, 3], [5, 2]] : [[2, 1], [2, 2], [3, 3], [4, 2], [5, 3]]) tine(c[i], when(t + q * e + dt(20 + q + i)), k * (0.17 + 0.05 * h(q + 60)));
    if (n >= 3) pad(c.slice(n < 8 && n > 4 ? 0 : 1), when(t - 0.15), barL(n), free ? 0.075 : n < 5 ? 0.09 : n < 8 ? 0.2 : 0.22);
  }

  // ---------- события сюжета ----------
  const EV = [], ev = (t, f) => EV.push([t, f]), room = bus.room;
  for (let i = 0; i < 4; i++) ev(0.06 + i * 0.085, (at) => play('tick', at, { to: place('globe'), g: 0.20 + 0.04 * i, rate: 0.62 })); ev(0.4, (at) => tine(74, at, 0.34)); ev(0.7, (at) => tine(79, at, 0.42)); // заводной ключ и затакт
  for (const [t, g, r] of [[T.cross - 0.12, 0.5, 1], [T.exit - 0.1, 0.42, 0.86], [T.enter2 - 0.15, 0.36, 1.12]]) ev(t, (at) => { play('gulp', at, { to: room, g, rate: r, send: 0.2 }); play('air', at - 0.35, { to: room, g: 0.22 * g, rate: 1.4 }); }); // сквозь стекло: туда, обратно и к звёздам
  for (const s of PHOTO_SLOTS) if (s.unfurl) ev(s.unfurl - (s.kind === 'tower' ? 0.45 : 0), (at) => play('cloth', at, { to: spot('town', s.pos.x, s.pos.y, s.pos.z), g: { gate: 0.9, posts: 0.7, balloons: 0.7 }[s.kind] ?? 0.5 })); // полотна разворачиваются — моменты те же, что в photos.js
  ev(7.78, (at) => play('door', at, { to: spot('town', 19.5, 2, 1.5), g: 0.55 }));
  // огни ёлки: хрустальные переливы бегут по спирали вверх, в конце — звезда
  { const P = [74, 76, 79, 81, 83], N = 30; for (let i = 0; i < N; i++) { const q = i / (N - 1), k = (i >> 2) * 2 + (i & 3), m = P[k % 5] + 12 * floor(k / 5), a = i * 0.8; ev(lerp(T.treeOn, T.treeFull, q), (at) => { const p = move('tree', TREE.x + cos(a) * TREE.r * (1 - q), 2 + 24 * q, TREE.z + sin(a) * TREE.r * (1 - q)); chime(m, at, 0.045 + 0.105 * q, p); if (i % 5 === 0) play('fibre' + i % 3, at, { to: p, g: 0.35, rate: 0.8 }); }); } for (const [m, d] of [[91, 0], [95, 0.04], [98, 0.08], [103, 0.13]]) ev(T.treeFull + d, (at) => chime(m, at, 0.19, place('tree'))); }
  for (let i = 0; i < 9; i++) ev(8 + i * 0.25, (at) => play(i % 2 ? 'tock' : 'tick', at, { to: move('tower', TOWER.x, 31, TOWER.z + 5), g: i < 5 ? 0.12 + 0.03 * i : 0.36 + 0.10 * (i - 5) })); // механизм часов перед полуночью
  ev(9.05, (at) => duck(['town', 'train'], 0.22, at, 0, 0, 0.22)); ev(9.8, (at) => duck(['music', 'fw', 'town', 'train'], 0.10, at, 0, 0, 0.035)); // город затаил дыхание: слышны часы и ракеты, потом миг тишины — и удар
  [10, 10.9, 11.8, 12.7, 13.6].forEach((t, i) => ev(t, (at) => { play('bell', at, { to: move('tower', TOWER.x, 40, TOWER.z), g: (mobile ? 1.9 : 1.3) - 0.08 * i, echo: 0.22 }); duck(['music', 'fw', 'town', 'train'], i ? 0.7 : 0.4, at, i ? 0.2 : 0.35, 0.35); }));
  ev(T.midnight + 0.32, (at) => play('cheer', at, { to: move('market', TREE.x - 8, 2, TREE.z), g: 1.1 }));
  for (const t of [10.95, 11.75, 12.35]) ev(t, (at) => { const p = PHOTO_SLOTS[6].pos; play('burner', at, { to: spot('town', p.x + (t === 11.75 ? -15 : 15), p.y + 9, p.z), g: 0.7, rate: t === 11.75 ? 0.92 : 1 }); });
  // толчок: ладони о дерево, стекло, волны в такт качанию
  const bump = (at, k) => { play('thump', at, { to: room, g: 1.0 * k, send: 0.25 }); play('slosh', at + 0.05, { to: room, g: 0.55 * k, pan: -0.3 }); play('slosh', at + 0.42, { to: room, g: 0.36 * k, rate: 1.16, pan: 0.45 }); play('slosh', at + 0.95, { to: room, g: 0.24 * k, rate: 0.84, pan: -0.2, send: 0.2 }); duck(['music'], 0.6, at, 0.6, 0.5); };
  ev(T.shake, (at) => bump(at, 1));
  // звёзды слетаются в слова: россыпь густеет и поднимается, буквы встают слева направо, потом созвездия и аккорд на билете
  ev(T.text + 0.05, (at) => { const p = ahead(0, 0.5); play('gather', at, { to: p, g: 0.26, rate: 1.5 }); play('air', at, { to: p, g: 0.14, rate: 1.2 }); });
  { const P = [86, 88, 91, 93, 95, 98, 100, 103]; for (let i = 0; i < 16; i++) { const q = i / 15; ev(T.text + 1.2 + 0.78 * q, (at) => chime(P[floor(hash(i * 5.3) * 5 + q * 3)], at, 0.06 + 0.05 * hash(i + 31), bus.obs, { pan: q * 1.5 - 0.75, send: 0.6, stem: 'obs' })); } }
  [[2.1, -0.7], [2.35, 0.68], [2.6, -0.8], [2.75, 0.86]].forEach(([d, x], i) => ev(T.text + d, (at) => { const p = ahead(x, 0.4); chime([98, 95, 91, 103][i], at, 0.16, p); chime([103, 98, 95, 107][i], at + 0.09, 0.10, p); }));
  [55, 62, 67, 71, 74, 81].forEach((m, i) => ev(T.ticket + i * 0.055, (at) => tine(m, at, 0.40 - 0.025 * i, { send: 0.5 })));
  EV.sort((a, b) => a[0] - b[0]);

  // салют: шипение взлёта, удар, раскат; у каждого узора — свой хвост
  function burst(b, when) {
    const p = spot('fw', b.x, b.y, b.z), g = (0.34 + 0.16 * b.I * b.soft) * (b.t < 10.1 ? 0.62 : 1) * (mobile ? 1.25 : 1), v = b.id % 3, r = 0.9 + 0.22 * hash(b.id + 5), tail = (k, d, q, o) => play(k, when(b.t + d), { to: p, g: q, ...o }); // первые разрывы уступают колоколу
    tail('boom' + v, 0, g, { rate: { palm: 0.86, willow: 0.92, ring: 1.18, crackle: 1.12 }[b.type] || r, echo: 0.35 });
    if (b.type === 'crackle') tail('crackle', 0.57, 0.62); else if (b.type === 'willow') tail('sizzle', 0.25, 0.42, { rate: 0.85 }); else if (b.type === 'chrys' || b.type === 'palm') tail('sizzle', 0.2, 0.32, { rate: 1.1 }); else if (b.type === 'peony') tail('sizzle', 0.15, 0.15, { rate: 1.5 }); else [79, 83, 86, 91].forEach((m, i) => chime(m + (b.type === 'ring' ? 12 : 0), when(b.t + 0.08 + i * 0.06), 0.16, p));
  }

  // ---------- планировщик ----------
  let cur = 0, evI = 0, barI = 0, ctl = -1, quiet = false; const jump = (t) => { cur = t; evI = EV.findIndex((e) => e[0] >= t); if (evI < 0) evI = EV.length; barI = 0; while (barT(barI) < t) barI++; }; const tp = new Vector3(), tq = new Vector3(), wp = {}, every = (P, a, b, f) => { for (let n = ceil(a / P); n * P < b; n++) f(n * P, n); };
  function schedule(S, at0, to) { // at0 — время контекста, соответствующее S.t
    const when = (t) => at0 + (t - S.t); if (to <= cur) return; if (to - cur > 1.5) seek(to - 0.4); /* звук спал: пропущенное не догоняем, а недоигранное (гудок, застрявший в паузе) снимаем */ const from = cur; cur = to;
    while (evI < EV.length && EV[evI][0] < to) { EV[evI][1](when(EV[evI][0])); evI++; }
    while (barT(barI) - 0.16 < to) { playBar(barI, when, S); barI++; }
    if (S.world === 'obs') { for (const m of meteorsBetween(from, to, S)) { const p = ahead(m.x, 0.7); play('meteor', when(m.t), { to: p, g: 0.35 + 0.35 * m.k }); chime(98 + 5 * (floor(m.t) % 2), when(m.t + 0.04), 0.07 + 0.07 * m.k, p); } return; }
    const L = train.trainLap; every(CHUFF * 4, from - TIE, to - TIE, (t, n) => play('chuff' + (((n * 7) % 3) + 3) % 3, when(t + TIE), { to: place('loco'), g: 1.25, tune: true }));
    every(L, from - train.whistleAt[0], to - train.whistleAt[0], (t) => { const at = when(t + train.whistleAt[0]), p = place('loco'), k = S.inside * min(1, p.ref / away(p)); play('whistle', at - 0.045, { to: p, g: 1.5, tune: true, stem: 'whistle', echo: 0.42 }); duck(['music'], lerp(0.8, 0.26, k), at, 0.95, 0.4); duck(['town'], lerp(1, 0.6, k), at, 0.8, 0.4); }); // гудок ровно тогда, когда из свистка бьёт пар
    every(L, from - 7.3, to - 7.3, (t) => play('psst', when(t + 7.3), { to: place('loco'), g: mobile ? 0.36 : 0.5 })); // у полустанка машинист сбрасывает давление
    for (const b of burstsBetween(from, to + 1.6, S)) { const up = b.t - b.rise; if (up >= from && up < to) play('launch', when(up), { to: spot('rise', b.x * 0.8, b.y * 0.5, b.z * 0.85), g: 0.16, rate: 0.92 + 0.25 * hash(b.id) }); if (b.t >= from && b.t < to) burst(b, when); }
    if (S.inside < 0.15) return; // мелочь снаружи шара не слышна
    every(0.36, from, to, (t, n) => { const a = t * 2.75 / 9 + floor(hash(n) * 6) * TAU / 6; play('skate' + n % 3, when(t + 0.2 * hash(n + 7)), { to: spot('rink', POND.x + 10 * cos(a), 0, POND.z - 7.5 * sin(a)), g: 0.26 + 0.20 * hash(n + 3), rate: 0.86 + 0.3 * hash(n + 5) }); });
    if (ways) every(0.56, from, to, (t, n) => { let best = null, bd = 1e9; for (const [w, o] of [[ways.bank, 4], [ways.bank, 30], [ways.ring, 3], [ways.north, 8]]) { onPath(w, 0.95 * t + o, 0, wp); const d = away(wp); if (d < bd) { bd = d; best = [wp.x, wp.y, wp.z]; } } if (bd < 34) { const p = move('walk', ...best); for (const q of [0, 0.27]) play('step' + (n + (q ? 1 : 0)) % 3, when(t + q), { to: p, g: (q ? 0.42 : 0.5) * (0.8 + 0.4 * hash(n)), rate: 0.92 + 0.16 * hash(n + q) }); } }); // шаги ближайшего прохожего
    if (to > 27) { every(1, from, to, (t, n) => play(n % 2 ? 'tock' : 'tick', when(t), { to: move('tower', TOWER.x, 31, TOWER.z + 5), g: 0.20 })); every(13, from, to, (t, n) => play('door', when(t + 5 * hash(n)), { to: spot('town', 19.5, 2, 1.5), g: 0.5 })); every(9, from, to, (t, n) => play('burner', when(t + 4 * hash(n + 2)), { to: spot('town', PHOTO_SLOTS[6].pos.x + (n % 2 ? 15 : -15), 50, -20), g: 0.4 })); }
  }

  // ---------- постоянные звуки ----------
  const loops = {};
  function loop(id, k, to, g, rate = 1, stem = to.bus || to.stem, off = 0) { // неслышная петля отключается совсем и не тратит процессор
    let l = loops[id]; if (!on(stem)) g = 0; const loud = g > 0.0015; if (!l) { if (!loud) return; const s = ac.createBufferSource(); s.buffer = buf(k); s.loop = true; s.start(0, off); l = loops[id] = { s, v: gain(0, to.in || to), idle: 0, on: false }; }
    if (loud) { if (to.in) wake(to, now() + 1); if (!l.on) { l.s.connect(l.v); l.on = true; } l.idle = now() + 0.8; } put(l.v.gain, loud ? g : 0, 0.09); put(l.s.playbackRate, rate, 0.08); if (l.on && now() > l.idle) { l.s.disconnect(); l.on = false; }
  }
  const windPair = [-0.75, 0.75].map((x) => { const p = panner(x), f = filt('bandpass', 500, 0.8, p); p.connect(bus.air.dry); return Object.assign(f, { stem: 'air' }); });
  const hissF = filt('highpass', 2600, 0.6, bus.air.dry), bed = filt('bandpass', 420, 0.7, bus.storm.dry), humF = filt('lowpass', 240, 0.5, room.dry); hissF.stem = 'air'; bed.stem = 'storm'; humF.stem = 'room';
  const bridge = (p) => (p.x < -30 ? smooth(BRIDGE.z0 - 2, BRIDGE.z0 + 3, p.z) * (1 - smooth(BRIDGE.z1 - 3, BRIDGE.z1 + 3, p.z)) : 0);
  // громкость шкатулки по сюжету: уступает поезду, расцветает на ёлке, на билете и в полночь — но только после первого удара
  const bloom = (t) => 0.58 - 0.16 * smooth(4.0, 4.8, t) + 0.12 * smooth(6.8, 8.3, t) - 0.16 * smooth(9.1, 9.8, t) + 0.26 * smooth(10.3, 11, t) - 0.12 * smooth(12.2, 13.2, t) + 0.06 * smooth(19.4, 21, t) + 0.10 * smooth(23.2, 23.6, t) - 0.08 * smooth(26, 29, t);

  function listen(S) { // уши — в камере
    const m = S.cam.matrixWorld.elements, p = S.cam.position, t = now(), dt = t - ear.t, hop = away(p); if (dt <= 0) return false; ear.dt = dt; ear.v += ((hop > 30 ? 0 : min(hop / dt, 170)) - ear.v) * (1 - exp(-dt / 0.12)); if (hop > 30) for (const q of Object.values(places)) q.d = hypot(q.x - p.x, q.y - p.y, q.z - p.z); // склейка — не полёт
    ear.t = t; ear.x = p.x; ear.y = p.y; ear.z = p.z; ear.r = [m[0], m[1], m[2]]; ear.f = [-m[8], -m[9], -m[10]]; const l = ac.listener, u = [m[4], m[5], m[6]]; if (mobile) return true;
    if (l.positionX) { ['X', 'Y', 'Z'].forEach((a, i) => { l['position' + a].value = [p.x, p.y, p.z][i]; l['forward' + a].value = ear.f[i]; l['up' + a].value = u[i]; }); } else { l.setPosition(p.x, p.y, p.z); l.setOrientation(...ear.f, ...u); } return true;
  }
  function control(S) {
    if (!listen(S)) return; const hard = ctl < 0, t = S.mode === 'intro' ? S.time - 7200 : S.t, w = S.time, i = S.inside, e = S.energy * (S.mode === 'intro' ? 0.35 : 1), town = S.world === 'town', k = town ? 1 : 0;
    if (S.world !== where || hard) { where = S.world; wet.disconnect(); wet.connect(halls[where] || (halls[where] = hall(town ? 'Town' : 'Peak', 1.5, world))); }
    if (i < 0.985 || e > 0.01) { heard = now() + 0.8; wake(place('globe'), heard); } if (outside !== now() < heard) { outside = !outside; if (outside) { roomWet.connect(room0); mix.connect(closed); } else { roomWet.disconnect(); mix.disconnect(closed); } }
    // поезд: паровоз и вагоны — два места, тоннель глушит каждое в свой черёд; после сюжета он уже не герой, а часть города
    if (town) { train.trainPos(t, tp); train.trainPos(t - TAIL, tq); const a = move('loco', tp.x, tp.y, tp.z), b = move('cars', tq.x, tq.y - 1.5, tq.z), ta = train.trainInTunnel(t), tb = train.trainInTunnel(t - TAIL), far = 1 - 0.38 * smooth(28, 32, S.t); a.dull = ta ? 420 : 2e4; a.k = far * (ta ? 0.4 : 1); b.dull = tb ? 420 : 2e4; b.k = far * (tb ? 0.4 : 1); if (ways) { onPath(ways.sleigh, 2.1 * t, 0, wp); move('sleigh', wp.x, wp.y + 1, wp.z); } move('market', TREE.x - 9, 2, TREE.z - 2); }
    move('candle', CANDLE.x, 0, CANDLE.z); move('globe', 0, 0, 40); if (!town) move('dome', 14, 31, -17);
    for (const [id, s] of [['stormA', 1], ['stormB', -1]]) if (e > 0.01 || places[id]) { const a = w * 2.3 + (s > 0 ? 0 : PI * 0.9), q = s * 9; move(id, ear.x + (ear.r[0] * cos(a) + ear.f[0] * sin(a)) * q, ear.y + 3 * sin(w * 1.7 + s), ear.z + (ear.r[2] * cos(a) + ear.f[2] * sin(a)) * q); } // буран кружит вокруг головы
    for (const p of Object.values(places)) if (p.on) { if (now() > p.until) rest(p); else aim(p, hard); }
    if (!hard && now() - ctl < 0.045) return; ctl = now();
    put(glass.frequency, 520 * Math.pow(36, Math.pow(i, 1.25)), 0.07, hard); put(shelf.gain, -14 * (1 - i), 0.07, hard); put(open.gain, i, 0.08, hard); put(closed.gain, 0.8 * (1 - i), 0.08, hard); put(bus.music.dry.gain, bloom(S.t), 0.12, hard); put(bus.music.wet.gain, bloom(S.t) * (0.35 + 0.65 * i), 0.12, hard);
    const fly = smooth(12, 130, ear.v), br = bridge(tp), bc = bridge(tq);
    loop('clatter', 'clatter', place('cars'), 0.85 * k, place('cars').rate); loop('steam', 'steam', place('loco'), 0.20 * k, place('loco').rate); loop('hollow', 'hollow', place('cars'), 0.42 * k * max(br * 0.7, bc));
    for (const [q, r] of [['market', 0.93], ['crowd', 1.09]]) loop(q, 'murmur', place('market'), 0.25 * k * i * (1 + 0.5 * smooth(10.2, 10.8, S.t) * (1 - smooth(14, 18, S.t))), r, 'town', 2.6 * r); // две петли разной скорости: узор толпы не повторяется, как и треск свечи if (ways) loop('sleigh', 'jingle', place('sleigh'), 0.26 * k * i); loop('lamps', 'candle', place('market'), 0.20 * k * i);
    windPair.forEach((f, q) => { const g2 = 0.5 + 0.5 * sin(w * (0.7 + 0.13 * q) + q * 2.4) * sin(w * 0.31 + q); loop('wind' + q, 'wind', f, (i * (town ? 0.16 + 0.26 * g2 : 0.24 + 0.36 * g2) + 0.55 * fly * (0.35 + 0.65 * i)), town ? 1 : 1.35, 'air', q * 3); put(f.frequency, town ? 430 + 260 * g2 + 900 * fly : 760 + 620 * g2, 0.2); }); // над крышами — порывы, в горах — тонкий свист, в полёте — воздух у лица
    loop('snow', 'wind', hissF, 0.09 * i + 0.5 * e, 2.1, 'air', 1); loop('stormA', 'wind', place('stormA'), 0.65 * e, 1.5, 'storm', 2); loop('stormB', 'wind', place('stormB'), 0.65 * e, 1.1, 'storm', 5); loop('bed', 'wind', bed, 0.38 * e, 0.8, 'storm', 4); put(bed.frequency, 300 + 420 * e + 140 * sin(w * 2.3), 0.1);
    loop('candle', 'candle', place('candle'), 0.6 * (1 - i)); loop('wick', 'candle', place('candle'), 0.48 * (1 - i), 0.83, 'room', 3); loop('hum', 'wind', humF, 0.075 * (1 - i), 0.6, 'room', 1); loop('dome', 'motor', place('dome'), town ? 0 : 0.16 * abs(cos(0.085 * (T.total - S.t))) * (1 - 0.65 * smooth(T.text, T.ticket, S.t))); // привод слышен, пока купол поворачивается (observatory.js), и уступает звёздам
  }

  // ---------- разовые звуки по касанию ----------
  let count = 0, tickAt = 0; const level = (v, tc = 0.04) => { out.gain.cancelScheduledValues(now()); out.gain.setTargetAtTime(v, now(), tc); }, hush = (s) => { level(0, s / 5); for (const x of live) x.stop(now() + s); };
  const CUE = {
    slosh: (k) => { const p = place('globe'), r = 0.92 + 0.1 * (count % 3); play('clink', now(), { to: p, g: 0.12 + 0.14 * k, rate: r, stem: 'cue' }); play('slosh', now(), { to: p, g: 0.45 + 0.7 * k, rate: r, stem: 'cue' }); play('thump', now(), { to: p, g: 0.3 * k * k, stem: 'cue' }); },
    tearTick: (k) => { if (now() - tickAt < 0.035) return; tickAt = now(); play('fibre' + count % 3, tickAt, { to: bus.cue, g: 0.4 + 0.5 * k, rate: 0.9 + 0.4 * k, pan: 0.15 }); },
    tear: () => { play('tear', now(), { to: bus.cue, g: 1.7, pan: 0.12, send: 0.10 }); duck(['music', 'obs', 'air'], 0.3, now(), 0.8, 0.5); },
    reveal: () => { const t = now(); play('gather', t, { to: bus.cue, g: 0.42, rate: 2, send: 0.5 }); [55, 62, 67, 71, 74, 79, 83, 86].forEach((m, i) => tine(m, t + 0.02 + i * 0.05, 0.40 - 0.02 * i, { to: bus.cue, stem: 'cue', send: 0.4, pan: i * 0.12 - 0.4 })); pad([43, 55, 59, 62, 69], t, 3, 0.26, bus.cue, 'cue', 0.16); duck(['music'], 0.22, t, 2.4, 1.1); },
    stir: (k) => { const t = now(), p = ahead(0, 0.4); play('air', t, { to: p, g: 0.42 * k, rate: 1.25, stem: 'cue' }); play('scatter', t, { to: p, g: 0.42 * k, stem: 'cue' }); play('air', t + 1.5, { to: p, g: 0.26 * k, rate: 0.9, stem: 'cue' }); duck(['music'], 0.55, t, 1.6, 0.9); },
    wish: (k, x) => { const t = now(), p = ahead(x, 0.7); play('meteor', t, { to: p, g: 0.62, stem: 'cue' }); [86, 91, 98].forEach((m, i) => chime(m, t + 0.05 + i * 0.09, 0.15 - 0.02 * i, p, { stem: 'cue' })); },
  };
  // начать с момента t: недозвучавшее снимаем под короткой тишиной, граф и петли остаются — второй раз ничего не строится
  function seek(t) { const n = now(); hush(0.07); for (const b of Object.values(bus)) for (const p of b.duck) { p.cancelScheduledValues(n); p.setTargetAtTime(1, n, 0.05); } jump(t - 0.02); ctl = -1; if (!quiet) out.gain.setTargetAtTime(1, n + 0.06, 0.03); }
  return {
    schedule, control, seek, bump: (k) => bump(now() + 0.01, k), cue(n, { k = 1, x = 0 } = {}) { count++; CUE[n]?.(clamp(k, 0.15, 1), clamp(x, -1, 1)); },
    mute(v) { quiet = v; if (v) { hush(0.2); cur = -1e9; } else level(1, 0.15); }, stop() { hush(0.2); }, // вернули звук — расписание начнётся заново с нынешнего места
  };
}
