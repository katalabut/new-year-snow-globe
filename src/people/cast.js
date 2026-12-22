// Роли: кто, где и чем занят. Каждая роль — функция времени (t, фигура), ставит позу и место.
import * as THREE from 'three';
import { clamp, smooth, lerp, rng } from '../layout.js';
import { ground as groundHeight } from './ground.js';
import { TW, INFO, M34, mul, trs, apply, SLOT } from './rig.js';
import { Human, walk, skate, idle, scarfFly, onPath, leanOf, angLerp, quadruped, quadRoot, frac, TAU, HORSE, DOG } from './pose.js';
import { horse, sleigh, dog, cat, beard, braids, violin, trumpet, bowGeo, staffGeo, penguinGeo, sledGeo, CAT, P } from './figures.js';
import { ICE_Y, SPIN, SPOTS, HILL, hillY, townPaths } from './routes.js';

const sin = Math.sin, cos = Math.cos, FW = [4, -34]; // куда смотрят на салют
const COATS = [0x8a3a3c, 0x3e5a78, 0x7a6248, 0x4a6b55, 0x9c7040, 0x68486a, 0xb07a7c, 0x55606e, 0xa8894e, 0x5f7d86, 0x8d4f3a, 0xc2ab88], HATS = [0xcdbb9c, 0x9c3a3e, 0x3e5a78, 0xb98a3e, 0x4a6b55, 0xb9a9a6, 0x7d3f52], SCARF = [0xb98a3e, 0x9c3a3e, 0x3d6d72, 0xd2c3a6, 0x5a4670, 0x4a6b55], ACC = [0xe0d5bf, 0xd8c08a, 0xc9d2da, 0xe6c9c0], HAIR = [0x4a2f1e, 0x7a4a26, 0x2e2119, 0x9a6a34, 0x5c3420, 0xb58a50], PANTS = [0x3b3e4a, 0x4a4038, 0x35424c, 0x54483c], TRIM = [0xd9d2c6, 0xb79c7c, 0xe2dccf, 0x8d7258];

// подъём к полуночи: люди замирают и поднимают руки; d — личная задержка
export const cheerAt = (t, d = 0) => smooth(9.95 + d, 10.75 + d, t) * (1 - smooth(20 + d, 21.6 + d, t));
// в свободном режиме залпы редкие (каждые 9 с) — на них просто оглядываются
const glance = (t, d) => { if (t < 29) return 0; const a = frac((t - 30 - d) / 9) * 9; return smooth(0.6, 1.6, a) * (1 - smooth(3.6, 5, a)); };
// путь пешехода с остановкой на салют: интеграл от (1 - smooth(a,b) + smooth(c,e))
const Is = (a, b, t) => { const x = clamp((t - a) / (b - a)); return (b - a) * (x * x * x - x * x * x * x / 2) + Math.max(0, t - b); };
const walked = (t, d) => t - Is(9.9 + d, 11.1 + d, t) + Is(19.6 + d, 21 + d, t);
const pace = (t, d) => 1 - smooth(9.9 + d, 11.1 + d, t) + smooth(19.6 + d, 21 + d, t);
const lookYaw = (x, z) => Math.atan2(FW[0] - x, FW[1] - z);
const snap = (p) => { const o = {}; for (const k in p) o[k] = Array.isArray(p[k]) ? p[k].slice() : p[k]; return o; };
const mixPose = (p, q, k) => { for (const n in p) if (Array.isArray(p[n])) for (let i = 0; i < p[n].length; i++) p[n][i] = lerp(q[n][i], p[n][i], k); };

export function castTown({ detail, rp }) {
  const people = [], extras = [], R = rng(1207), pick = (a) => a[Math.floor(R() * a.length)], tp = townPaths(), full = detail > 0.75;
  let rig = null, lastCoat = -1; const H = []; const o = {}, o2 = {}, v = [0, 0, 0], A = M34(), C = M34(), ID = M34();
  // роль: opt — можно убрать на телефоне
  function add(arch, spec, act) {
    const { opt = false, ice = false, pal = {}, ...body } = spec; let ci; do ci = Math.floor(R() * COATS.length); while (ci === lastCoat); lastCoat = ci; const rnd = { d: R() * 0.55, ph: R() };
    const coat = [COATS[ci], Math.floor(R() * 4)], base = { coat, pants: pick(PANTS), skin: pick([0xe8b698, 0xdda585, 0xf0c3a8, 0xd29a78]), hat: [pick(HATS), R() < 0.65 ? 1 : 0], scarf: [pick(SCARF), R() < 0.7 ? 1 : 0], boots: pick([0x3a2a20, 0x2b2320, 0x553a28]), hair: pick(HAIR), trim: pick(TRIM), accent: pick(ACC), metal: [0xb9c2cf, ice ? 0 : 1], mitt: pick([0x9c3a3e, 0x3e5a78, 0x7a6248, 0xb98a3e, 0xd2c3a6]) };
    if (opt && !full) return -1; people.push({ arch, body, ice, act, pal: { ...base, ...pal }, ...rnd }); return people.length - 1;
  }
  const extra = (name, build, pal, blob, act) => { extras.push({ name, build, pal, blob, act }); return extras.length - 1; };
  const kid = (s = 0.65) => ({ s, head: 1.34 - (s - 0.55) * 0.5, girth: 1.10 });

  // ================= каток =================
  const lane = rp.lane, IY = ICE_Y + 0.076; // подошва на высоте лезвия
  const onIce = (h, t, me, { path, v: V, off, lat = 0, wob = 0.3, f = 0.6, arms = 'swing', amp = 1, look = 0 }) => {
    const slow = 0.62 + 0.38 * sin(t * 0.21 + me.ph * 20), a = amp * slow, u = f * t + me.ph, s = V * t + off + 0.10 * a * sin(2 * TAU * u), lt = lat + wob * sin(t * 0.37 + me.ph * 9); onPath(path, s, lt, o); const k = cheerAt(t, me.d), g = glance(t, me.d);
    skate(h, t, { f, ph: me.ph, a: a * (1 - 0.6 * k), arms, v: V }); h.p.hd[1] += look + 0.18 * sin(t * 0.5 + me.ph * 14); h.p.hd[0] -= g * 0.35; h.cheer(k * 0.9, t, me.ph, arms === 'couple' ? h.side : 0);
    return { yaw: o.yaw + Math.atan(wob * 0.37 * cos(t * 0.37 + me.ph * 9) / V), roll: leanOf(V, o.k), pitch: 0.02 };
  };
  const laneSkater = (arch, body, cfg) => add(arch, { ...body, ice: true, opt: cfg.opt, pal: cfg.pal }, (t, h, me) => { const q = onIce(h, t, me, { path: lane, ...cfg }); h.solve(o.x, IY * 1, o.z, q.yaw, q.roll, q.pitch); });
  const VL = 2.75, LL = lane.L;
  laneSkater('SM', { s: 1.02 }, { v: VL, off: 0, lat: 0.45, arms: 'back', f: 0.55, pal: { coat: [0x7a6248, 1], hat: [0x3e5a78, 1], scarf: [0x9c3a3e, 1] } });
  laneSkater('SW', { s: 0.97 }, { v: VL, off: LL * 0.115, lat: -0.55, f: 0.62, pal: { coat: [0x9c3a3e, 0], hat: [0xd8ccb8, 1], accent: 0x9c3a3e, scarf: [0xd2c3a6, 1], trim: 0xe2dccf } });
  laneSkater('SM', kid(0.74), { v: VL, off: LL * 0.235, lat: 0.6, f: 0.95, arms: 'wide', pal: { coat: [0x3d6d72, 3], hat: [0xb98a3e, 1] } });
  // пара за руки
  for (const [arch, s, sd, pal] of [['SM', 1.03, 1, { coat: [0x3e4f6c, 2], accent: 0xd8c08a, hat: [0x8a3a3c, 1], scarf: [0xb98a3e, 1] }], ['SW', 0.96, -1, { coat: [0xc2ab88, 0], hat: [0x8a3a3c, 1], scarf: [0x8a3a3c, 1], trim: 0xe2dccf }]]) add(arch, { s, ice: true, pal }, (t, h, me) => {
    const c = { ph: 0.37, d: 0.2 }; h.side = sd > 0 ? 2 : 1; const q = onIce(h, t, c, { path: lane, v: VL, off: LL * 0.40, lat: 0, wob: 0.2, f: 0.56, arms: 'couple', amp: 0.9 }); const w = cos(q.yaw) * sd * 0.41, e = -sin(q.yaw) * sd * 0.41; const sw = 0.05 * sin(TAU * (0.56 * t + 0.37));
    if (sd > 0) { h.p.hR = [-0.235 / s, -0.36 / s, 0.06 + sw]; h.p.hd[1] -= 0.30; } else { h.p.hL = [0.235 / s, -0.31 / s, 0.06 + sw]; h.p.hd[1] += 0.30; } h.solve(o.x + w, IY, o.z + e, q.yaw, q.roll * 0.8, q.pitch); });
  laneSkater('SW', { s: 0.94 }, { v: VL, off: LL * 0.56, lat: 0.5, f: 0.6, arms: 'wide', pal: { coat: [0x68486a, 1], hat: [0xb9a9a6, 1] } });
  laneSkater('SM', { s: 1.0 }, { v: VL, off: LL * 0.70, lat: -0.5, f: 0.66, opt: true, pal: { coat: [0x4a6b55, 3], hat: [0xb98a3e, 1], accent: 0xe0d5bf } });
  laneSkater('SW', kid(0.80), { v: VL, off: LL * 0.85, lat: 0.1, f: 0.85, opt: true, pal: { coat: [0xb07a7c, 0], hat: [0xd8ccb8, 1], accent: 0xb07a7c } });
  // восьмёрка: двое на четверть круга друг от друга — в перекрестье никогда не встречаются
  for (const [arch, i, body] of [['SM', 0, { s: 1.0 }], ['SW', 1, { s: 0.95 }]]) add(arch, { ...body, ice: true }, (t, h, me) => { const q = onIce(h, t, me, { path: rp.eight, v: 2.15, off: rp.eight.L * 0.25 * i, wob: 0, f: 0.5, arms: i ? 'wide' : 'swing', amp: 0.8 }); h.solve(o.x, IY, o.z, q.yaw, q.roll, 0.02); });
  // фигуристка: дуга «ласточкой», затем вращение с группировкой
  add('SW', { s: 0.97, ice: true, pal: { coat: [0x5f7d9a, 0], hat: [0xe0d8cc, 1], accent: 0x5f7d9a, scarf: [0xe0d8cc, 0], trim: 0xf0ebe0 } }, (t, h) => {
    const T0 = 15, c = frac((t + 7.9) / T0) * T0, p = h.p, g = clamp(c / 7), e = g * g * g * (g * (6 * g - 15) + 10), th = TAU * e, spin = smooth(7, 15, c), r = SPIN.r, sp = 30 * g * g * (1 - g) * (1 - g) / 7 * TAU * r; const w = smooth(6.7, 8.2, c) * (1 - smooth(13.6, 15, c)), tight = smooth(8.6, 10.2, c) * (1 - smooth(12.6, 14.2, c));
    const arab = smooth(0.8, 2.4, c) * (1 - smooth(5.0, 6.4, c)); p.hip[1] = -0.03 - 0.03 * arab; p.pel[0] = 0.55 * arab; p.ch[0] = 0.35 * arab + 0.04; p.hd[0] = -0.75 * arab; p.fR = [lerp(-0.092, -0.09, arab), lerp(0.09 + 0.36 * w, 0.95, arab), lerp(-0.02 - 0.05 * w, -0.68, arab), -0.3, lerp(0.35 * w, 1.75, arab)]; p.fL = [0.03, 0.09, 0.02 + 0.10 * arab, 0.0, 0]; p.knee[0] = 0.1 + 0.8 * w;
    const up = tight; p.hL = [lerp(0.46, 0.06, up), lerp(-0.02, 0.44, up), lerp(0.06, 0.06, up)]; p.hR = [lerp(-0.46, -0.06, up), lerp(-0.02, 0.44, up), 0.06]; p.poL = [0.5, -0.8, -0.3 + 0.2 * up]; p.poR = [-0.5, -0.8, -0.3 + 0.2 * up];
    scarfFly(h, t, sp * 0.8, 0.3); const om = 1 - w; p.t1 = [p.t1[0] + 0.9 * w, p.t1[1], p.t1[2] * om - 0.5 * w]; p.t2 = [p.t2[0] + 1.3 * w, p.t2[1], p.t2[2] * om]; h.solve(SPIN.x - r + r * cos(th), IY, SPIN.z - r * sin(th), Math.PI + th + spin * TAU * 11, leanOf(sp, 1 / r) * (1 - w), 0); });
  // малыш с пингвином-опорой
  const props = []; const prop = (geo) => { props.push(geo); if (props.length > 15) throw new Error('реквизит: больше 15 костей'); return props.length - 1; };
  const put = (b, m, x = 0, y = 0, z = 0) => rig.put(propRow, b, m, ID, x, y, z); let propRow = 0;
  const pPen = prop((k, b) => penguinGeo(k, b));
  add('KB', { ...kid(0.60), ice: true, pal: { coat: [0xb98a3e, 0], hat: [0x9c3a3e, 0] } }, (t, h, me) => { const V = 0.62; onPath(rp.penguin, V * t, 0, o); skate(h, t, { f: 0.9, ph: 0.1, a: 0.45, arms: 'none', v: 0.5 }); const p = h.p; p.ch[0] += 0.12; p.absL = p.absR = true; p.hL = [0.17, 0.98, 0.52]; p.hR = [-0.17, 0.98, 0.52]; const wag = 0.05 * sin(t * 2.2); h.solve(o.x, IY, o.z, o.yaw + wag, 0, 0); trs(A, o.x + sin(o.yaw) * 0.52, ICE_Y, o.z + cos(o.yaw) * 0.52, 0, o.yaw - wag, 0.03 * sin(t * 2.2 + 1)); put(pPen, A); });
  // папа учит дочку: держит её за обе руки перед собой
  const fam = (t) => { onPath(rp.family, 0.75 * t, 0, o); return o; };
  add('SM', { s: 1.02, ice: true, pal: { coat: [0x55606e, 1], hat: [0x4a6b55, 1] } }, (t, h) => { fam(t); skate(h, t, { f: 0.42, ph: 0.2, a: 0.5, arms: 'none', v: 0.8 }); const p = h.p; p.ch[0] += 0.22; p.hd[0] += 0.12; p.absL = p.absR = true; p.hL = [0.25, 0.93, 0.44]; p.hR = [-0.25, 0.93, 0.44]; h.solve(o.x, IY, o.z, o.yaw, 0, 0); });
  add('SW', { ...kid(0.58), ice: true, pal: { coat: [0xa8494a, 0], hat: [0xe0d5bf, 1] } }, (t, h) => { fam(t); skate(h, t, { f: 0.8, ph: 0.6, a: 0.5, arms: 'none', v: 0.7 }); const p = h.p; p.absL = p.absR = true; p.hL = [0.40, 1.60, 0.02]; p.hR = [-0.40, 1.60, 0.02]; p.poL = [1, -0.3, -0.3]; p.poR = [-1, -0.3, -0.3]; p.hd[0] += 0.1; h.solve(o.x + sin(o.yaw) * 0.46, IY, o.z + cos(o.yaw) * 0.46, o.yaw, 0.03 * sin(t * 1.7), 0); });
  // упал и смеётся; друг протягивает руку
  const F = SPOTS.fallen;
  add('SM', { ...kid(0.80), ice: true, pal: { coat: [0x3e5a78, 3], hat: [0x9c3a3e, 1] } }, (t, h, me) => { const p = h.p, k = cheerAt(t, me.d); sit(p, 0.10, 0.52, 0.10); p.ch[0] = -0.28 + 0.05 * sin(t * 3); p.fL[0] = 0.17; p.fR[0] = -0.2; p.fL[4] = p.fR[4] = -0.7; p.absL = p.absR = true; p.hL = [0.30, 0.12, -0.30]; p.hR = [-0.30, 0.12, -0.30]; p.hd[0] = -0.25; p.hd[1] = 0.25 * sin(t * 0.9); h.cheer(k, t, me.ph); h.solve(F.x, ICE_Y, F.z, F.yaw, 0, 0, 0.5); });
  add('SW', { ...kid(0.84), ice: true, opt: true, pal: { coat: [0x4a6b55, 2], hat: [0xe0d5bf, 1] } }, (t, h, me) => { const p = h.p, k = cheerAt(t, me.d); idle(h, t, me.ph); p.hip[1] -= 0.05; p.pel[0] = 0.18; p.ch[0] += 0.42; p.hd[0] = -0.2; p.hL = [0.02, -0.30 + 0.03 * sin(t * 2), 0.38]; p.hR = [-0.22, -0.40, -0.05]; h.cheer(k, t, me.ph); h.solve(F.x + sin(F.yaw) * 1.15, IY, F.z + cos(F.yaw) * 1.15, F.yaw + Math.PI, 0, 0); });
  // новичок у бортика
  add('SM', { s: 1.04, ice: true, opt: true, pal: { coat: [0x8d4f3a, 1], hat: [0x55606e, 0] } }, (t, h, me) => { const S = SPOTS.novice, p = h.p, w = sin(t * 2.9), q = sin(t * 1.3); idle(h, t, me.ph); p.hip[1] -= 0.09; p.hip[2] = -0.05 + 0.05 * w; p.pel[0] = 0.15; p.ch[0] = 0.30 + 0.10 * w; p.fL = [0.13, 0.09, 0.10 + 0.10 * q, 0.3, 0]; p.fR = [-0.13, 0.09, -0.02 - 0.10 * q, -0.3, 0]; p.hL = [0.42, -0.08 + 0.12 * w, 0.15]; p.hR = [-0.42, -0.08 - 0.12 * w, 0.15]; p.poL = [0.1, -1, -0.4]; p.poR = [-0.1, -1, -0.4]; h.cheer(cheerAt(t, me.d) * 0.8, t, me.ph); h.solve(S.x, IY, S.z, S.yaw, 0.05 * q, 0); });

  // ================= город =================
  function sit(p, seat, reach = 0.42, foot = 0.09) { p.hip[1] = seat + 0.10 - P.hip[1]; p.fL = [0.10, foot, reach, 0.1, -0.1]; p.fR = [-0.10, foot, reach, -0.1, -0.1]; p.knee = [0.15, 0.6, 1]; }
  const stand = (arch, spec, x, z, yaw, fn, { look = 1, arms = 1, bounce = 0 } = {}) => { const y = groundHeight(x, z), ly = lookYaw(x, z); return add(arch, spec, (t, h, me) => { idle(h, t, me.ph); const k = cheerAt(t, me.d) * look, g = glance(t, me.d) * look; fn?.(h.p, t, h, me); h.p.hd[0] -= 0.3 * g * (1 - k); h.cheer(k * arms, t, me.ph, me.ph > 0.6 && !spec.both ? 1 + (me.ph > 0.8 ? 1 : 0) : 0); h.solve(x, y + bounce * k * 0.05 * Math.abs(sin(t * 6 + me.ph * 9)), z, angLerp(yaw, ly, k * 0.9), 0, 0); }); };
  // прогулка по замкнутому пути; lat — ряд, link: +1/-1 — держит спутника под руку с этой стороны
  const stroll = (arch, spec, path, V, off, lat = 0, link = 0, extraPose = null) => add(arch, spec, (t, h, me) => {
    const d = spec.pair ?? me.d, s = V * walked(t, d) + off, a = clamp(pace(t, d)), k = cheerAt(t, d), g = glance(t, me.d); onPath(path, s, lat + (link ? 0 : 0.15 * sin(s * 0.13 + me.ph * 9)), o); walk(h, s, a); idleK(h, t, me.ph, 1 - a);
    if (link) { const q = link; const hd = q > 0 ? h.p.hL : h.p.hR; hd[0] = q * (spec.s < 0.8 ? 0.20 : 0.16); hd[1] = spec.s < 0.8 ? 0.02 : -0.36 / 1; hd[2] = 0.10; h.p.hd[1] += q * 0.35 * (0.5 + 0.5 * sin(t * 0.4 + me.ph * 9)); }
    extraPose?.(h.p, t, h, a); h.p.hd[0] -= 0.3 * g * (1 - k); h.cheer(k, t, me.ph, link > 0 ? 2 : link < 0 ? 1 : 0); h.solve(o.x, o.y, o.z, angLerp(o.yaw, lookYaw(o.x, o.z), k * 0.92), 0, 0.02 * a); });
  const idleK = (h, t, ph, k) => { if (k <= 0) return; const q = snap(h.p); idle(h, t, ph); mixPose(h.p, q, k); };

  // --- сани ---
  const SL = tp.sleigh, VS = 2.1, SOFF = SPOTS.sleighOff, sleighS = (t) => VS * t + SOFF; const sl = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, m: M34() }, hr = {};
  const placeSleigh = (t) => { const s = sleighS(t); onPath(SL, s, 0, hr); onPath(SL, s - 2.6, 0, o2); sl.x = o2.x; sl.y = o2.y; sl.z = o2.z; sl.yaw = Math.atan2(hr.x - o2.x, hr.z - o2.z); sl.pitch = -Math.atan2(hr.y - o2.y, 2.6) * 0.8; trs(sl.m, sl.x, sl.y + 0.01 * sin(t * 5.3), sl.z, sl.pitch, sl.yaw, 0.012 * sin(t * 3.1)); };
  const ride = (arch, spec, x, y, z, pose) => add(arch, spec, (t, h, me) => { placeSleigh(t); idle(h, t, me.ph); pose(h.p, t, h, me); apply(v, sl.m, x, y, z); h.solve(v[0], v[1], v[2], sl.yaw, 0, sl.pitch, 0.01); });
  ride('MU', { s: 0.98, pal: { coat: [0x6b4a34, 0], hat: [0x4a3626, 0], trim: 0x8d7258, scarf: [0x9c3a3e, 0] } }, 0, 0.42, 0.30, (p, t) => { sit(p, 0.44, 0.40); p.ch[0] = 0.10; p.absL = p.absR = true; p.hL = [0.09, 0.86 + 0.02 * sin(t * 5), 0.42]; p.hR = [-0.09, 0.86 + 0.02 * sin(t * 5 + 1), 0.42]; });
  ride('WF', { s: 0.94, pal: { coat: [0x4f6d86, 0], trim: 0xe2dccf, hat: [0xe2dccf, 0] } }, 0.20, 0.42, -0.78, (p, t, h, me) => { sit(p, 0.36, 0.36); p.absL = p.absR = true; p.hL = [0.20, 0.66, 0.34]; p.hR = [-0.18, 0.72, 0.26]; p.hd[1] -= 0.45 * smooth(-0.2, 0.6, sin(t * 0.5)); p.hd[0] -= 0.35 * cheerAt(t, me.d); });
  ride('KB', { ...kid(0.62), pal: { coat: [0xa8494a, 0], hat: [0xcdbb9c, 0] } }, -0.22, 0.52, -0.74, (p, t, h, me) => { sit(p, 0.44, 0.46, 0.2); p.absL = p.absR = true; const w = smooth(0.2, 0.7, sin(t * 0.7 + 1)); p.hL = [0.2, 0.80, 0.4]; p.hR = [-0.38, 0.8 + 0.75 * w, 0.3 - 0.15 * w + 0.12 * w * sin(t * 9)]; p.hd[1] += -0.5 * w; h.cheer(cheerAt(t, me.d), t, 0.3); });
  extra('horse', horse, { coat: 0x8a5f3c, scarf: 0x8a3038, hair: 0xd2c09a, trim: 0xe2dccf, accent: 0x6e2a2e, metal: 0xdba048, boots: 0x3a261c }, true, (t, row) => { placeSleigh(t); const s = sleighS(t); quadruped(rig, row, HORSE, { x: hr.x, y: hr.y, z: hr.z, yaw: hr.yaw, d: s, S: 2.3, st: 0.56, off: [0, 0.5, 0.5, 0], lift: 0.20, bob: 0.028, t, neckP: 0.02, headP: 0.05, headY: 0.18 * sin(t * 0.6), tail: [0.12 * sin(t * 2.3), -1, -0.18], tail2: [0.25 * sin(t * 2.3 - 0.9), -1, -0.05], shadow: 0.85 }); });
  extra('sleigh', sleigh, { coat: 0x7e2a30, metal: 0xd9a24a, pants: 0x4a3426, trim: 0xcfc4b4, boots: 0x4a3324, accent: 0x3d6d72, hat: 0xb98a3e, glow: 0xffa04a }, true, (t, row) => { placeSleigh(t); rig.info(row, sl.x, sl.y, sl.z, 0.9); rig.put(row, 0, sl.m, ID, 0, 0, 0); });

  // --- пара под фонарём: держатся за руки, в полночь обнимаются ---
  { const [x, z, ya] = SPOTS.lovers, y = groundHeight(x, z); for (const [arch, sd, s, pal] of [['MU', 1, 1.03, { coat: [0x3a4658, 1], hat: [0x55606e, 0], trim: 0x6e5d4e, scarf: [0x9c3a3e, 0] }], ['WP', -1, 0.95, { coat: [0xa8494a, 0], hat: [0xe0d5bf, 1], accent: 0xa8494a, scarf: [0xe0d5bf, 0], hair: 0x7a4a26 }]]) add(arch, { s, pal }, (t, h) => {
      const k = smooth(10.0, 11.2, t), D = lerp(0.36, 0.205, k), sw = 0.03 * sin(t * 0.8), p = h.p; p.hip[0] = sw * sd; p.ch[2] = -sw * sd; p.hd[0] = lerp(sd > 0 ? 0.16 : -0.14, sd > 0 ? 0.20 : -0.26, k) + 0.02 * sin(t * 0.7); p.hd[2] = 0.12 * k * sd + 0.04 * sin(t * 0.55); p.hd[1] = 0.05 * sin(t * 0.43); p.ch[0] = 0.05 * k;
      p.absL = p.absR = true; const hold = [0.10, 0.95 / s, D / s], hug = sd > 0 ? [0.12, 1.06, 0.50] : [0.13, 1.42, 0.40]; p.hL = [lerp(hold[0], hug[0], k), lerp(hold[1], hug[1], k), lerp(hold[2], hug[2], k)]; p.hR = [-p.hL[0], p.hL[1] - 0.05 * k * sd, p.hL[2] - 0.03 * k]; p.poL = [0.9, -0.5, -0.4]; p.poR = [-0.9, -0.5, -0.4];
      const a = ya + 0.05 * sin(t * 0.21); h.solve(x + sin(a) * D * -sd, y, z + cos(a) * D * -sd, sd > 0 ? a : a + Math.PI, 0, 0.03 * k, 0.32); }); }

  // --- семья у катка: малыш на плечах у папы, мама и сын машут катающимся ---
  { const [x, z, ya] = SPOTS.family, y = groundHeight(x, z), c = cos(ya), s0 = -sin(ya); const dad = (t) => 0.022 * sin(t * 0.9);
    add('MU', { s: 1.05, pal: { coat: [0x4a6b55, 2], accent: 0xd8c08a, hat: [0x55606e, 0] } }, (t, h) => { const p = h.p; p.hip[0] = dad(t); p.hd[0] = 0.05 - 0.15 * cheerAt(t); p.absL = p.absR = true; p.hL = [0.13, 1.13, 0.20]; p.hR = [-0.13, 1.13, 0.20]; p.poL = [0.9, -0.6, -0.1]; p.poR = [-0.9, -0.6, -0.1]; h.solve(x, y, z, angLerp(ya, lookYaw(x, z), 0.8 * cheerAt(t))); });
    add('KB', { ...kid(0.54), pal: { coat: [0xb98a3e, 0], hat: [0xa8494a, 0] } }, (t, h, me) => { const p = h.p, k = cheerAt(t), a = angLerp(ya, lookYaw(x, z), 0.8 * k); p.hip[1] = 0; p.fL = [0.19, 0.42, 0.30, 0.1, 0.4]; p.fR = [-0.19, 0.42, 0.30, -0.1, 0.4]; p.knee = [0.5, 0.4, 1]; p.ch[0] = 0.10; const w = smooth(-0.1, 0.5, sin(t * 0.8)); p.hL = [0.12, -0.18, 0.30]; p.hR = [lerp(-0.12, -0.30, w), lerp(-0.18, 0.36, w), 0.18 + 0.1 * sin(t * 8) * w]; p.hd[1] = 0.3 * sin(t * 0.6); h.cheer(k, t, 0.1); const dx = dad(t) * 1.05; h.solve(x + cos(a) * dx - sin(a) * 0.03, y + 1.40 * 1.05 - 0.84 * 0.54 + 0.05, z - sin(a) * dx - cos(a) * 0.03, a, 0, 0.02, 0.01); });
    stand('WP', { s: 0.96, pal: { coat: [0x68486a, 0], hat: [0xcdbb9c, 1], scarf: [0xb98a3e, 1] } }, x + c * -0.72, z + s0 * -0.72, ya - 0.12, (p, t) => { const w = smooth(0.1, 0.6, sin(t * 0.63 + 2)); p.hR = [lerp(-0.04, -0.24, w), lerp(-0.47, 0.30, w), 0.14 + 0.09 * w * sin(t * 7.5)]; p.hd[1] = 0.2 * sin(t * 0.4); });
    stand('MP', { ...kid(0.70), pal: { coat: [0x3d6d72, 3], hat: [0xb98a3e, 1] } }, x + c * 0.74 + sin(ya) * 0.25, z + s0 * 0.74 + cos(ya) * 0.25, ya + 0.1, (p, t) => { p.hip[1] += 0.02 * Math.abs(sin(t * 5)); p.hL = [0.16, -0.30 + 0.06 * sin(t * 5), 0.22]; }, { bounce: 1 }); }

  // --- пожилая пара на скамейке смотрит на каток ---
  { const [x, z, ya] = SPOTS.bench, y = groundHeight(x, z), c = cos(ya), s0 = -sin(ya); for (const [arch, sd, s, pal] of [['MU', 1, 0.97, { coat: [0x4f4a44, 1], hat: [0x4f4a44, 0], hair: 0xcfccc8 }], ['WF', -1, 0.92, { coat: [0x7a6248, 0], hat: [0x9c7040, 0], trim: 0xb79c7c, hair: 0xc9c4be, scarf: [0xb07a7c, 1] }]]) add(arch, { s, pal, opt: true }, (t, h, me) => { idle(h, t, me.ph); const p = h.p; sit(p, 0.485 / s - 0.02, 0.36); p.ch[0] = -0.04; p.ch[2] -= 0.06 * sd; p.hd[1] = -sd * 0.30 * smooth(-0.2, 0.5, sin(t * 0.33 + sd)); p.hd[2] = -0.08 * sd; p.absL = p.absR = true; p.hL = [0.10, 0.66, 0.24]; p.hR = [-0.10, 0.66, 0.24]; const k = cheerAt(t, me.d); p.hd[0] -= 0.35 * k; if (sd < 0) h.cheer(k * 0.8, t, 0.1, 1); h.solve(x + c * 0.30 * sd, y, z + s0 * 0.30 * sd - 0.02, ya, 0, 0, 0.3); }); }

  // --- музыканты и вальс ---
  { const [x, z, ya] = SPOTS.violin; const row = stand('MU', { s: 1.0, pal: { coat: [0x3f3a44, 0], hat: [0x3f3a44, 0], trim: 0x6e5d4e, scarf: [0x9c3a3e, 0] } }, x, z, ya, (p, t) => { const b = sin(t * 4.2) * 0.6 + sin(t * 2.1) * 0.4; p.ch[2] += 0.06 * sin(t * 1.05); p.hd[1] = 0.42; p.hd[2] = 0.26; p.hd[0] = 0.12; p.absL = p.absR = true; p.hL = [0.405, 1.315, 0.445]; p.poL = [0.3, -1, 0]; const q = 0.20 + 0.17 * b; p.hR = [-0.02 - q * 0.80, 1.24 - q * 0.16, 0.36 + q * 0.30]; p.poR = [-0.9, -0.45, -0.2]; bow(t, x, z, ya, b); }, { look: 0 });
    const pB = prop(bowGeo), y = groundHeight(x, z); function bow(t, bx, bz, a, b) { trs(A, bx, y, bz, 0, a, 0); trs(C, 0.185, 1.365, 0.235, 0.06, -0.92, 0.10); mul(A, A, C); trs(C, 0.17 * b, 0.03, 0, 0, 0, 0); mul(A, A, C); put(pB, A); }
    props.attach = [[row, violin]]; }
  { const [x, z, ya] = SPOTS.trumpet; const row = stand('MP', { s: 1.02, pal: { coat: [0x8d4f3a, 2], hat: [0x3e5a78, 0] } }, x, z, ya, (p, t) => { const u = 0.10 * sin(t * 1.05); p.ch[0] = -0.06 - u * 0.5; p.hd[0] = -0.10 - u * 0.4; p.hd[1] = 0; p.hd[2] = 0; p.absL = p.absR = true; p.hL = [0.05, 1.42 + u * 0.12, 0.40]; p.hR = [-0.05, 1.44 + u * 0.12, 0.34 + 0.01 * sin(t * 12)]; p.poL = [0.8, -0.8, 0]; p.poR = [-0.8, -0.8, 0]; }, { look: 0 }); props.attach.push([row, trumpet]); }
  { const [x, z] = SPOTS.waltz, y = groundHeight(x, z); for (const [arch, sd, s, pal] of [['MU', 1, 1.0, { coat: [0x55606e, 0], hat: [0x7a6248, 0] }], ['WF', -1, 0.95, { coat: [0x9c7040, 1], trim: 0xe2dccf, hat: [0xb07a7c, 0] }]]) add(arch, { s, pal }, (t, h, me) => {
      const a = t * 1.25, b = t * 0.31, cx = x + 0.9 * cos(b), cz = z + 0.9 * sin(b), D = 0.25, p = h.p, yaw = sd > 0 ? a : a + Math.PI; walk(h, t * 0.95 + sd * 0.28, 0.5); p.hip[1] -= 0.015 * sin(t * 6.3); p.absL = p.absR = true; if (sd > 0) { p.hL = [0.46, 1.30, 0.26]; p.hR = [-0.10, 1.10, 0.44]; } else { p.hR = [-0.46 / s, 1.30 / s, 0.24]; p.hL = [0.20, 1.30, 0.34]; } p.poL = [0.8, -0.9, -0.2]; p.poR = [-0.8, -0.9, -0.2]; p.hd[1] = sd * 0.35; p.hd[2] = 0.08; h.solve(cx - sin(a) * D * sd, y, cz - cos(a) * D * sd, yaw, 0.05, 0); }); }

  // --- Дед Мороз, Снегурочка и ребятня ---
  { const [x, z, ya] = SPOTS.moroz, y = groundHeight(x, z), pS = prop(staffGeo); const row = add('WF', { s: 1.16, girth: 1.16, both: true, pal: { coat: [0x9a2830, 0], hat: [0x9a2830, 0], trim: 0xe9e6e0, scarf: [0xe9e6e0, 0], hair: 0xd9d9dc, mitt: 0xe9e6e0, boots: 0xd9d4cc, skin: 0xe9a98c } }, (t, h) => { idle(h, t, 0.2); const p = h.p, k = cheerAt(t, 0.1), w = smooth(0.0, 0.6, sin(t * 0.55 + 1)); p.hd[0] = 0.10 - 0.35 * k; p.hd[1] = 0.25 * sin(t * 0.5); p.absR = true; p.hR = [-0.40, 1.05, 0.22]; p.poR = [-0.8, -0.7, -0.4]; p.hL = [0.26, lerp(-0.26, 0.05, w), 0.30]; h.cheer(k, t, 0.2, 2); h.solve(x, y, z, ya); trs(A, x, y, z, 0, ya, 0, 1.16); put(pS, A); }); props.attach.push([row, beard]);
    const at = (r, a) => [x + sin(ya + a) * r, z + cos(ya + a) * r]; { const [sx, sz] = [x + cos(ya) * 0.95, z - sin(ya) * 0.95]; const r2 = stand('WF', { s: 0.96, both: true, pal: { coat: [0x86a9c4, 0], hat: [0x86a9c4, 0], trim: 0xe9eef2, scarf: [0xe9eef2, 0], hair: 0xc09a5c, mitt: 0xe9eef2, boots: 0xe0e4e8 } }, sx, sz, ya - 0.25, (p, t) => { p.hL = [0.10, -0.32, 0.22]; p.hR = [-0.10, -0.32, 0.22]; }); props.attach.push([r2, braids]); }
    for (const [r, a, arch, s, opt] of [[1.75, 0.55, 'KB', 0.62], [1.60, 0.05, 'MP', 0.70], [1.85, -0.42, 'KB', 0.56, true]]) { const [kx, kz] = at(r, a); stand(arch, { ...kid(s), opt }, kx, kz, Math.atan2(x - kx, z - kz), (p, t, h, me) => { p.hd[0] -= 0.25; const j = Math.max(0, sin(t * 4.4 + me.ph * 9)); p.hip[1] += 0.03 * j; p.hL = [0.12, -0.30 + 0.08 * j, 0.20]; p.hR = [-0.12, -0.30 + 0.08 * j, 0.20]; }, { bounce: 1 }); } }

  // --- дети лепят снеговика: один хлопает по боку, другой катит ком по кругу ---
  { const [x, z] = SPOTS.build, [ax, az] = [x + 0.80, z + 0.34]; stand('KB', { ...kid(0.66), pal: { coat: [0xb07a7c, 0], hat: [0xe0d5bf, 0] } }, ax, az, Math.atan2(x - ax, z - az), (p, t) => { p.ch[0] = 0.18; p.hL = [0.02, -0.12 + 0.10 * sin(t * 6), 0.40]; p.hR = [-0.02, -0.12 - 0.10 * sin(t * 6), 0.40]; p.poL = [0.7, -0.7, -0.3]; p.poR = [-0.7, -0.7, -0.3]; });
    const pBall = prop((k, b) => k.ball([0, 0, 0], 0.34, { ws: 11, hs: 8, bump: 0.05, slot: SLOT.plain, bone: b, tint: [0.80, 0.86, 0.95] })), path = tp.roll; add('MP', { ...kid(0.74), pal: { coat: [0x3e5a78, 2], hat: [0x9c3a3e, 1] } }, (t, h, me) => { const V = 0.55, s = V * t; onPath(path, s, 0, o); walk(h, s, 0.8); const p = h.p; p.pel[0] = 0.25; p.ch[0] = 0.55; p.hd[0] = -0.5; p.hip[1] -= 0.08; p.absL = p.absR = true; p.hL = [0.15, 0.74, 0.50]; p.hR = [-0.15, 0.74, 0.50]; const yw = o.yaw; h.solve(o.x, o.y, o.z, yw, 0, 0); onPath(path, s + 0.72, 0, o2); trs(A, o2.x, groundHeightFast(o2) + 0.31, o2.z, s / 0.34, o2.yaw, 0); put(pBall, A); }); }
  function groundHeightFast(q) { return q.y; }

  // --- снежки: по очереди бросают и уворачиваются ---
  { const [[ax, az], [bx, bz]] = SPOTS.fight, ya = groundHeight(ax, az), yb = groundHeight(bx, bz), D = Math.hypot(bx - ax, bz - az), T = 4.0, FL = 0.85, bones = [0, 1].map(() => prop((k, b) => k.ball([0, 0, 0], 0.062, { ws: 7, hs: 5, slot: SLOT.plain, bone: b, tint: [0.84, 0.89, 0.97] })));
    const kidAct = (i, x, y, z, yaw) => (t, h, me) => { const c = frac(t / T + i * 0.5) * T, p = h.p; idle(h, t, me.ph); const wind = smooth(0.35, 0.95, c) * (1 - smooth(1.0, 1.16, c)), thr = smooth(1.0, 1.14, c) * (1 - smooth(1.3, 1.9, c)), make = (1 - smooth(0.2, 0.5, c)) * smooth(3.3, 3.6, c) + (1 - smooth(0.15, 0.4, c)), duck = smooth(2.65, 2.95, c) * (1 - smooth(3.15, 3.5, c));
      p.hip[1] -= 0.05 * wind + 0.02 * thr + 0.24 * duck + 0.10 * make; p.hip[0] += 0.10 * duck; p.ch[1] = 0.65 * wind - 0.5 * thr; p.ch[0] += -0.12 * wind + 0.35 * thr + 0.35 * duck + 0.3 * make; p.ch[2] -= 0.35 * duck; p.fL[2] = 0.16; p.fR[2] = -0.16; p.fL[0] = 0.13; p.fR[0] = -0.13;
      p.hR = [lerp(lerp(-0.10, -0.24, wind), -0.02, thr), lerp(lerp(-0.38, 0.22, wind), 0.06, thr) + 0.1 * make, lerp(lerp(0.12, -0.26, wind), 0.46, thr) + 0.12 * make]; p.poR = [-0.9, -0.2, -0.5]; p.hL = [0.16 - 0.08 * make, lerp(-0.34, 0.0, wind) - 0.1 * thr + 0.06 * make + 0.36 * duck, 0.22 + 0.14 * wind]; h.solve(x, y, z, yaw);
      const rel = 1.06, a = c - rel, cx = i ? bx : ax, tx = i ? ax : bx, cz = i ? bz : az, tz = i ? az : bz, y0 = y + 0.98, y1 = (i ? ya : yb) + 0.80, m = bones[i]; if (a < 0) { const q = smooth(0.0, 0.3, c); trs(A, h.wR[0], h.wR[1] + 0.02, h.wR[2], 0, 0, 0, Math.max(0.01, q)); } else { const f = a / FL, side = 0.30 * f; if (f < 1.12) trs(A, lerp(cx, tx, f) + (tz - cz) / D * side + (tx - cx) / D * 0.3 * (1 - f), lerp(y0, y1, f) + 4.905 * FL * FL * f * (1 - f), lerp(cz, tz, f) - (tx - cx) / D * side + (tz - cz) / D * 0.3 * (1 - f), a * 9, 0, 0); else trs(A, cx, y, cz, 0, 0, 0, 0.001); } put(m, A); };
    const yw = Math.atan2(bx - ax, bz - az); add('MP', { ...kid(0.78), pal: { coat: [0x9c3a3e, 3], hat: [0x3e5a78, 1] } }, kidAct(0, ax, ya, az, yw)); add('KB', { ...kid(0.72), pal: { coat: [0x5f7d86, 0], hat: [0xb98a3e, 0] } }, kidAct(1, bx, yb, bz, yw + Math.PI)); }

  // --- санки с горки ---
  { const T = 17, len = HILL.len, run = (c) => { // u: 0 — вершина, 1 — низ; едет вниз 0..4.6, встаёт, поднимается, садится
      const down = clamp(c / 4.6), u = c < 4.6 ? down * down * (3 - 2 * down) * 0.35 + 0.65 * (1 - (1 - down) ** 2.2) * smooth(0, 0.25, down) : c < 5.6 ? 1 : c < 15.6 ? 1 - (c - 5.6) / 10 : 0; return u; };
    const pt = (u, back) => { const w = back * 1.7 * smooth(0, 0.18, u) * smooth(1, 0.82, u), s = lerp(-0.6, len, u); const x = HILL.x + HILL.dx * s - HILL.dz * w, z = HILL.z + HILL.dz * s + HILL.dx * w; return [x, hillY(x, z), z]; };
    const LIST = [[0, 'MP', 0.80, { coat: [0xb98a3e, 0], hat: [0x4a6b55, 1] }], [0.36, 'KB', 0.70, { coat: [0x68486a, 0], hat: [0xe0d5bf, 0] }], [0.68, 'MP', 0.86, { coat: [0x4a6b55, 2], hat: [0x9c3a3e, 1] }]];
    LIST.forEach(([o0, arch, s, pal], i) => { const pSled = prop((k, b) => sledGeo(k, b)); add(arch, { ...kid(s), opt: i > 1, pal }, (t, h, me) => {
      const c = frac(t / T + o0) * T, back = c >= 5.6 && c < 15.6, ret = back ? smooth(5.6, 7, c) * (1 - smooth(14.2, 15.6, c)) : 0, u = run(c), P0 = pt(u, back ? 1 : 0), P1 = pt(clamp(u + (back ? -0.02 : 0.02)), back ? 1 : 0), dn = Math.atan2(HILL.dx, HILL.dz); const turn = smooth(5.0, 6.0, c) * (1 - smooth(15.6, 16.4, c)), yaw = dn + Math.PI * turn, sitK = 1 - smooth(4.7, 5.5, c) + smooth(16.0, 16.8, c);
      const slope = Math.atan2(P1[1] - P0[1], Math.hypot(P1[0] - P0[0], P1[2] - P0[2]) || 1), p = h.p; walk(h, (1 - u) * len, back ? 0.9 : 0); if (back) { p.ch[0] += 0.18; p.hL = [0.02, -0.36, -0.26]; } const w0 = snap(p); h.reset(); sit(p, 0.16, 0.50, 0.24); p.ch[0] = -0.10; p.absL = p.absR = true; p.hL = [0.16, 0.52, 0.42]; p.hR = [-0.16, 0.52, 0.42]; const wh = (c < 4.6 ? smooth(1, 2, c) * (1 - smooth(3.6, 4.4, c)) : 0); p.hL = [lerp(0.16, 0.52, wh), lerp(0.52, 1.35, wh), lerp(0.42, 0.10, wh)]; p.hR = [-p.hL[0], p.hL[1], p.hL[2]]; p.t1 = [0, -0.5, -0.3 - wh]; p.t2 = [0.1 * sin(t * 9), -0.2, -0.3 - wh];
      if (sitK < 1) { const q = snap(p); for (const n in p) if (Array.isArray(p[n])) p[n] = w0[n].slice(); if (!back && sitK > 0) { q.hL = [q.hL[0] - 0.178, q.hL[1] - 0.8, q.hL[2]]; q.hR = [q.hR[0] + 0.178, q.hR[1] - 0.8, q.hR[2]]; } p.absL = p.absR = false; mixPose(p, q, 1 - sitK); }
      h.solve(P0[0], P0[1] + 0.02, P0[2], yaw, 0, sitK > 0.5 ? -slope : 0, 0.4);
      const u2 = back ? clamp(u + 0.105 * smooth(5.6, 6.6, c)) : u, S0 = pt(u2, back ? 1 : 0), S1 = pt(clamp(u2 + 0.02), back ? 1 : 0), sl2 = Math.atan2(S1[1] - S0[1], Math.hypot(S1[0] - S0[0], S1[2] - S0[2]) || 1); trs(A, S0[0], S0[1] + 0.01, S0[2], u2 >= 0.98 ? 0 : -sl2, back ? dn + Math.PI * smooth(5.6, 6.4, c) * (1 - 0) : dn + (c > 15.6 ? Math.PI * (1 - smooth(15.6, 16.4, c)) : 0), 0, 0.92); put(pSled, A); }); }); }

  // --- мама везёт малыша на санках ---
  { const pSl = prop((k, b) => sledGeo(k, b, true)), pull = tp[SPOTS.pull.path], V = 0.95, off = SPOTS.pull.off, dd = 0.2; stroll('WP', { s: 0.97, pair: dd, pal: { coat: [0x3d6d72, 1], hat: [0xcdbb9c, 1] } }, pull, V, off, 0, 0, (p, t, h, a) => { p.hR = [-0.05, -0.40, -0.30]; p.ch[0] += 0.08 * a; p.hd[1] -= 0.5 * smooth(0.3, 0.8, sin(t * 0.45)); });
    add('KB', { ...kid(0.54), pal: { coat: [0xa8494a, 0], hat: [0xb98a3e, 0] } }, (t, h, me) => { const s = V * walked(t, dd) + off - 1.75; onPath(pull, s, 0, o); const p = h.p, k = cheerAt(t, dd); sit(p, 0.30, 0.52, 0.34); p.ch[0] = -0.05; p.absL = p.absR = true; p.hL = [0.20, 0.62, 0.36]; p.hR = [-0.20, 0.62, 0.36]; p.hd[1] = 0.4 * sin(t * 0.7); h.cheer(k, t, 0.5); h.solve(o.x, o.y, o.z, o.yaw, 0, 0, 0.45); trs(A, o.x, o.y + 0.01, o.z, 0, o.yaw, 0, 0.9); put(pSl, A); }); }

  // --- гуляющие ---
  for (const w of SPOTS.walkers) { const path = tp[w.path]; if (w.pair) { const dd = 0.1 + 0.4 * R(), ks = w.kidSide; stroll(w.pair[0], { s: 1.02, pair: dd, opt: w.opt }, path, w.v, w.off, (w.lat || 0) + 0.29, -1); stroll(w.pair[1], { s: 0.95, pair: dd, opt: w.opt }, path, w.v, w.off, (w.lat || 0) - 0.29, 1); if (ks) stroll('KB', { ...kid(0.62), pair: dd, opt: true }, path, w.v, w.off + 0.1, (w.lat || 0) - 0.29 - 0.55, 1); } else stroll(w.arch, { s: w.s || 1, opt: w.opt }, path, w.v, w.off, w.lat || 0); }
  // --- продавец в прокате коньков ---
  { const [x, z, ya] = SPOTS.rental, y = groundHeight(x, z) + 0.2; add('MP', { s: 1.02, pal: { coat: [0x9c3a3e, 3], hat: [0xd8ccb8, 1], accent: 0xe0d5bf, scarf: [0x3d6d72, 1] } }, (t, h, me) => { idle(h, t, me.ph); const p = h.p, w = smooth(0.1, 0.6, sin(t * 0.6)); p.absL = p.absR = true; p.hL = [0.26, 0.86, 0.34]; p.hR = [lerp(-0.26, -0.32, w), lerp(0.86, 1.42, w), 0.34 + 0.05 * w * sin(t * 7)]; h.solve(x, y, z, ya, 0, 0, 0.01); }); }
  // --- у киосков и витрин ---
  for (const [arch, x, z, yaw, s, opt] of SPOTS.shoppers) stand(arch, s < 0.85 ? { ...kid(s), opt } : { s, opt }, x, z, yaw, (p, t, h, me) => { const w = smooth(0.2, 0.7, sin(t * 0.5 + me.ph * 9)); p.hR = [lerp(-0.05, -0.02, w), lerp(-0.46, -0.16, w), lerp(0.05, 0.36, w)]; p.hd[1] += 0.25 * sin(t * 0.37 + me.ph * 6); });

  // ---------- звери ----------
  const catY = groundHeight(SPOTS.cat[0], SPOTS.cat[2]) + 1.0;
  extra('dog', dog, { coat: 0xb57f4a, scarf: 0x3d6d72 }, true, (t, row) => { const V = 3.1, s = V * t; onPath(tp.dog, s, 0, o); quadruped(rig, row, DOG, { x: o.x, y: o.y, z: o.z, yaw: o.yaw, roll: leanOf(V, o.k, 1.1), s: 1.15, d: s, S: 1.05, st: 0.42, off: [0.0, 0.14, 0.52, 0.64], lift: 0.085, bob: 0.035, t, neckP: -0.05, headP: 0.02, headY: 0.35 * sin(t * 0.8), tail: [0.7 * sin(t * 15), -1, 0], tail2: [0.8 * sin(t * 15 - 0.8), -1, 0], shadow: 0.36 }); });
  extra('cat', cat, { coat: 0x9a7448 }, false, (t, row) => { const [x, , z, ya] = SPOTS.cat, y = catY; trs(quadRoot, x, y, z, 0, ya, 0, 1.12); rig.info(row, x, y, z, 0.01); trs(A, 0, 0, 0, 0, 0, 0); A[5] = 1 + 0.018 * sin(t * 1.9); rig.put(row, 0, quadRoot, A, 0, 0, 0); trs(A, CAT.head[0], CAT.head[1], CAT.head[2], -0.12 * cheerAt(t), 0.7 * sin(t * 0.33) * smooth(-0.3, 0.4, sin(t * 0.21 + 1)), 0.06 * sin(t * 0.5)); rig.put(row, 2, quadRoot, A, ...CAT.head); const w = sin(t * 1.3), w2 = sin(t * 1.3 - 1.1); trs(A, ...CAT.tail, 0, 0, 0.20 * w); rig.put(row, 13, quadRoot, A, ...CAT.tail); apply(v, A, CAT.tail2[0] - CAT.tail[0], CAT.tail2[1] - CAT.tail[1], CAT.tail2[2] - CAT.tail[2]); trs(A, v[0], v[1], v[2], 0, 0, 0.55 * w2 + 0.3 * sin(t * 0.7)); rig.put(row, 14, quadRoot, A, ...CAT.tail2); });
  const propIx = extra('props', (k) => props.forEach((g, i) => g(k, i)), { metal: 0xc9a25a, boots: 0x6a4a30, accent: 0x9c3a3e }, false, () => {});

  // ---------- сборка ----------
  return {
    people, extras,
    infoOf: (row) => (row * TW + INFO) * 4,
    bind(r) {
      rig = r; propRow = people.length + propIx; people.forEach((p, i) => { rig.palette(i, p.pal); H.push(new Human(rig, i, p.body)); }); extras.forEach((e, i) => rig.palette(people.length + i, e.pal)); for (let b = 0; b < 15; b++) rig.put(propRow, b, trs(A, 0, -40, 0, 0, 0, 0, 0.001), ID, 0, 0, 0);
    },
    // геометрия зверей и реквизита; возвращает длину индекса «теневой» части
    buildExtras(k, base) { let cut = 0; extras.forEach((e, i) => { k.r = base + i; if (e.name === 'cat') cut = k.idx.length; e.build(k); }); for (const [row, f] of props.attach) if (row >= 0) { k.r = row; f(k); } return cut; },
    update(t) { for (let i = 0; i < people.length; i++) { const h = H[i]; h.reset(); people[i].act(t, h, people[i]); } extras.forEach((e, i) => e.act(t, people.length + i)); },
    sleighAt(t) { placeSleigh(t); return { x: sl.x, y: sl.y, z: sl.z, yaw: sl.yaw }; },
  };
}
