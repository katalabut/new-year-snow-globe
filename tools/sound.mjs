// Звук без ушей: собранная страница считает весь фильм через OfflineAudioContext с настоящим путём камеры, а мы меряем.
//  node tools/sound.mjs --html=index.html --out=shots/snd            сюжет 0–32 с: громкость по секундам, пик, стебли, спектрограммы
//  --intro  первый экран до «Начать» · --free  поездка по городу в свободном режиме · --cues  разовые звуки по одному · --mobile  телефонный тракт · --stems  каждый стебель отдельно · --zoom=4:9  отрезок для спектрограмм
import puppeteer from 'puppeteer-core'; import * as THREE from 'three';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'; import { resolve, join } from 'node:path'; import { pathToFileURL } from 'node:url'; import { spawnSync } from 'node:child_process';
import { T, cameraAt, shakeEnergy } from '../src/timeline.js'; import { GLOBE, smooth } from '../src/layout.js';
const A = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, ...v] = a.replace(/^--/, '').split('='); return [k, v.length ? v.join('=') : true]; })), out = resolve(A.out || 'shots/snd'), SR = 48000; mkdirSync(out, { recursive: true });
const STEMS = ['music', 'train', 'whistle', 'town', 'bell', 'fw', 'storm', 'room', 'air', 'obs'], db = (x) => (x > 1e-6 ? 20 * Math.log10(x) : -120), pad = (x, n = 6) => String(x).padStart(n);

// ---------- состояния сцены: те же функции, что в main.js ----------
const cam = new THREE.PerspectiveCamera(), aim = new THREE.Vector3(), HZ = 60;
function states(t0, len, o = {}) {
  const shakes = o.shakes || [{ t: T.shake, k: 1, swap: T.swap }], L = []; for (let i = 0; i <= len * HZ; i++) {
    const t = t0 + i / HZ; if (o.orbit) { const a = t * 0.12; cam.position.set(Math.sin(a) * o.orbit, 16, Math.cos(a) * o.orbit); aim.set(0, 14, 0); } else cameraAt(Math.min(t, T.total), cam.position, aim); cam.lookAt(aim); cam.updateMatrixWorld();
    const d = cam.position.distanceTo(new THREE.Vector3(GLOBE.cx, GLOBE.cy, GLOBE.cz)); L.push({ t, time: o.mode === 'intro' ? t + 7200 : t, mode: o.mode || (t < T.total ? 'play' : 'end'), world: shakes.some((s) => s.swap && t >= s.swap) ? 'obs' : 'town', inside: 1 - smooth(GLOBE.ro - 14, GLOBE.ro + 34, d), camDist: d, energy: shakeEnergy(t, shakes), shakes, stirs: [], wishes: [], tornAt: null, T, cam: { aspect: A.mobile ? 390 / 844 : 16 / 9, position: { ...cam.position }, matrixWorld: { elements: [...cam.matrixWorld.elements] } } });
  } return L;
}

const br = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--mute-audio'], protocolTimeout: 900000 }), pg = await br.newPage(); pg.on('pageerror', (e) => console.log('[pageerror]', e.message)); pg.on('console', (m) => { if (m.type() === 'error') console.log('[error]', m.text()); });
await pg.goto(pathToFileURL(resolve(A.html || 'index.html')).href + '?demo&hold'); await pg.waitForFunction('window.bench&&window.sound', { timeout: 120000 }); if (A.engine) await pg.addScriptTag({ path: A.engine }); // --engine: другой движок для сравнения (ставит свой window.sound)
await pg.evaluate(() => { window.cache = {}; window.render = async (L, o, SR, cues = []) => {
  let on = true, bad = null; const t0 = L[0].t, oc = new OfflineAudioContext(2, Math.round((L.at(-1).t - t0) * SR), SR), eng = window.sound(oc, { cache: window.cache, ...o }), tick = (i) => { const S = L[i], at = S.t - t0; for (const c of cues) if (Math.abs(c.t - S.t) < 0.5 / 60) { if (c.n === 'stop') on = false, eng.stop(); else eng.cue(c.n, c.o); } eng.control(S, at); if (on && S.mode !== 'intro') eng.schedule(S, at, S.t + 0.28); };
  eng.seek?.(t0); tick(0); for (let i = 1; i < L.length - 1; i++) oc.suspend(L[i].t - t0).then(() => { try { tick(i); } catch (e) { bad ||= e; } oc.resume(); }); const w = performance.now(), b = await oc.startRendering(), ms = performance.now() - w; if (bad) throw bad;
  const l = b.getChannelData(0), r = b.getChannelData(1), x = new Float32Array(l.length * 2); for (let i = 0; i < l.length; i++) { x[2 * i] = l[i]; x[2 * i + 1] = r[i]; } const u = new Uint8Array(x.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return { ms, b64: btoa(s) }; }; });

const tmp = join(out, '.raw'), ff = (d, ...a) => { writeFileSync(tmp, d); const e = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-nostdin', '-y', '-f', 'f32le', '-ar', SR, '-ac', 2, '-i', tmp, ...a], { encoding: 'utf8', maxBuffer: 1e8 }).stderr; rmSync(tmp); return e; }; // через файл: по каналу ffmpeg иногда не дожидается конца потока и виснет
async function render(L, o = {}, cues = []) { const { ms, b64 } = await pg.evaluate((L, o, SR, c) => window.render(L, o, SR, c), L, { mobile: !!A.mobile, ...o }, SR, cues), d = Buffer.from(b64, 'base64'); return { ms, d, x: new Float32Array(new Uint8Array(d).buffer) }; }
// ---------- измерения ----------
function band(x, ch, lo = 400, hi = 4000) { // полоса, которую слышно из динамика телефона: по два звена среза снизу и сверху
  let y = Float64Array.from({ length: x.length / 2 }, (_, i) => (ch === undefined ? (x[2 * i] + x[2 * i + 1]) / 2 : x[2 * i + ch])); for (const [f, s] of [[lo, -1], [lo, -1], [hi, 1], [hi, 1]]) { const w = 2 * Math.PI * f / SR, c = Math.cos(w), al = Math.sin(w) / 1.414, a0 = 1 + al, a1 = -2 * c / a0, a2 = (1 - al) / a0, B0 = (1 - s * c) / 2 / a0, B1 = s * 2 * B0; let x1 = 0, x2 = 0, y1 = 0, y2 = 0; y = y.map((v) => { const o = B0 * v + B1 * x1 + B0 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = o; return o; }); } return y;
}
const rms = (y, t, w) => { const a = Math.max(0, Math.round(t * SR)), b = Math.min(y.length, Math.round((t + w) * SR)); let s = 0; for (let i = a; i < b; i++) s += y[i] * y[i]; return Math.sqrt(s / Math.max(1, b - a)); };
function loud(d) { const e = ff(d, '-af', 'ebur128=peak=true', '-f', 'null', '-'), M = [...e.matchAll(/t:\s*([\d.]+)\s+.*?M:\s*(-?[\d.]+|-inf|nan)/g)].map((m) => [+m[1], parseFloat(m[2])]), q = (r) => parseFloat(e.slice(e.lastIndexOf('Summary')).match(r)?.[1]); return { M, I: q(/I:\s+(-?[\d.]+)/), LRA: q(/LRA:\s+([\d.]+)/), TP: q(/Peak:\s+(-?[\d.]+)/) }; }
const cut = String(A.zoom || '').split(':').map(Number), picture = (d, name, hi = 12000, size = '1500x620') => ff(cut[1] ? d.subarray(...cut.map((t) => Math.round(t * SR) * 8)) : d, '-lavfi', `showspectrumpic=s=${size}:mode=combined:scale=log:fscale=log:start=60:stop=${hi}:drange=90:legend=1`, join(out, name + '.png')), wav = (d, name) => ff(d, '-c:a', 'pcm_s16le', join(out, name + '.wav'));
const attack = (y, t0, t1) => { // начало самого резкого нарастания в окне, с
  let best = 0, bt = t0; const h = 0.002; for (let t = t0; t < t1; t += h) { const v = rms(y, t, 0.006) - rms(y, t - 0.02, 0.018); if (v > best) { best = v; bt = t; } } const b = rms(y, bt - 0.04, 0.03), lim = b + 0.2 * (rms(y, bt, 0.006) - b); let t = bt; while (t > t0 && rms(y, t, 0.003) > lim) t -= 0.001; return t; };

async function scene(name, L) {
  const t0 = L[0].t, m = await render(L), q = loud(m.d), len = L.at(-1).t - t0; wav(m.d, name); picture(m.d, name); console.log(`\n== ${name}: ${q.I} LUFS, LRA ${q.LRA}, истинный пик ${q.TP} дБ, счёт ${(len * 1000 / m.ms).toFixed(1)}x реального времени`);
  const st = {}, raw = {}; if (A.stems) for (const s of STEMS) { const r = raw[s] = await render(L, { solo: s, bare: true }); r.M = loud(r.d).M; st[s] = band(r.x); picture(r.d, `${name}-${s}`); if (A.wav) wav(r.d, `${name}-${s}`); }
  const all = band(m.x), side = [0, 1].map((c) => band(m.x, c)); console.log('   t   LUFS-M   400–4000   Л−П ' + Object.keys(st).map((s) => pad(s, 8)).join('') + (A.stems ? '   (стебли — LUFS-M до лимитера)' : '')); const top = (M, i) => Math.max(-99, ...M.filter(([t]) => t > i && t <= i + 1).map((v) => v[1] || -99));
  for (let i = 0; i < len; i++) { console.log(pad((t0 + i).toFixed(0), 4), pad(top(q.M, i).toFixed(1), 8), pad(db(rms(all, i, 1)).toFixed(1), 9), pad((db(rms(side[0], i, 1)) - db(rms(side[1], i, 1))).toFixed(1), 6), Object.values(raw).map((r) => pad(top(r.M, i).toFixed(0), 8)).join('')); }
  return { st, raw };
}

if (!A.free && !A.cues && !A.intro) {
  const { st, raw } = await scene('story', states(0, 32)); if (A.stems) {
    console.log('\nсвисток над музыкой, 400–4000 Гц, дБ:', [5.0, 5.1, 5.2, 5.4, 5.6].map((t) => (db(rms(st.whistle, t, 0.1)) - db(rms(st.music, t, 0.1))).toFixed(1)).join(' '), '\nколокол над самым громким соседом:', [10.02, 10.1, 10.2, 10.3, 10.5].map((t) => { const [s, v] = STEMS.filter((s) => s !== 'bell').map((s) => [s, rms(st[s], t, 0.08)]).sort((a, b) => b[1] - a[1])[0]; return `${(db(rms(st.bell, t, 0.08)) - db(v)).toFixed(1)} (${s})`; }).join(' '));
    for (const [s, t] of [['whistle', 4.96], ['bell', 10], ['bell', 10.9], ['bell', 11.8], ['room', T.shake]]) console.log('начало', s, t, '→', attack(st[s], t - 0.15, t + 0.2).toFixed(3));
    const [l, r] = [0, 1].map((c) => band(raw.train.x, c)), z = band((await render(states(9, 4), {}, [{ t: states(9, 2).at(-1).t, n: 'stop' }])).x, undefined, 40, 16000); console.log('стоп в 11.0, громкость до и после, дБ:', [1.8, 2.1, 2.2, 2.3, 2.5, 3].map((t) => `+${(t - 2).toFixed(1)}: ${db(rms(z, t, 0.05)).toFixed(0)}`).join('  ')); console.log('поезд Л−П, дБ:', [4, 4.5, 5, 5.5, 6, 6.25, 6.5, 6.75, 7, 7.5, 8, 9].map((t) => `${t}: ${(db(rms(l, t, 0.25)) - db(rms(r, t, 0.25))).toFixed(1)}`).join('  ')); }
}
if (A.intro) await scene('intro', states(-7200, 24, { mode: 'intro' }));
if (A.free) await scene('free', states(55, 30, { orbit: +A.free > 1 ? +A.free : 38, mode: 'free', shakes: [] }));
if (A.cues) for (const [n, k] of [['slosh', 1], ['tearTick', 0.6], ['tear', 1], ['reveal', 1], ['stir', 1], ['wish', 1]]) { const L = states(n === 'slosh' ? 0 : 30, 5, n === 'slosh' ? {} : { mode: 'end' }), r = await render(L, { solo: 'cue' }, [{ t: L[Math.round(0.5 * HZ)].t, n, o: { k, x: -0.6 } }]), q = loud(r.d), y = band(r.x), w = q.M.map((v) => v[1] || -99); wav(r.d, 'cue-' + n); picture(r.d, 'cue-' + n, 16000, '900x420'); console.log(n.padEnd(9), `громкость ${Math.max(...w)} LUFS-M, пик ${q.TP} дБ, 400–4000: ${db(rms(y, 0.5, 1)).toFixed(1)} дБ, длится ${(Array.from({ length: 45 }, (_, i) => rms(y, 0.5 + i / 10, 0.1)).findLastIndex((v) => v > 0.002) / 10 + 0.1).toFixed(1)} с, самый резкий момент через ${((attack(y, 0.45, 0.8) - 0.5) * 1000).toFixed(0)} мс`); }
await br.close();
