// Звук: Web Audio API, всё синтезируется кодом. audio/bank.js — заготовки, audio/score.js — ноты, audio/engine.js — звуковой мир.
// Здесь — жизнь страницы: разрешение на звук, часы, пауза, кнопка «Звук».
import { townPaths } from './people/routes.js';
import { NAMES, step } from './audio/bank.js';
import { createEngine } from './audio/engine.js';

export function createAudio(ctx) {
  const AC = window.AudioContext; if (!AC) return { unlock() {}, cue() {}, start() {}, stop() {}, shake() {}, setMuted() {}, update() {} };
  const world = { train: ctx.train, ways: townPaths(), mobile: ctx.quality.mobile, cache: {} }; let ac = null, eng = null, muted = false, playing = false, off = null, nap = 0;
  if (ctx.params.has('demo')) window.sound = (oc, o) => createEngine(oc, { ...world, ...o }); // для tools/sound.mjs
  // банк собирается по кусочкам, пока открыт экран «Начать»; под заставкой загрузки кусочки крупнее
  const rest = [...NAMES], warm = () => { const t = performance.now(), lim = document.documentElement.classList.contains('ready') ? 5 : 16; while (rest.length && performance.now() - t < lim) if (step(rest[0])) rest.shift(); if (rest.length) setTimeout(warm, 20); }; setTimeout(warm, 200);

  const resume = () => { if (ac && !muted && !document.hidden && ac.state !== 'running') ac.resume().catch(() => {}); }; // iPhone после звонка или блокировки отдаёт звук только по касанию (состояние interrupted)
  document.addEventListener('visibilitychange', () => { if (document.hidden) ac?.suspend().catch(() => {}); else resume(); });
  addEventListener('pageshow', resume); for (const e of ['pointerdown', 'touchend', 'click']) addEventListener(e, resume);
  function unlock() { // только внутри касания: Safari ждёт, что в нём же что-то прозвучит, — играем один пустой отсчёт
    if (!ac) { try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* старый Safari */ } ac = new AC({ latencyHint: 'balanced' }); eng = createEngine(ac, world); eng.mute(muted); }
    const s = ac.createBufferSource(); s.buffer = ac.createBuffer(1, 1, ac.sampleRate); s.connect(ac.destination); s.start(); resume();
  }
  return {
    unlock, start(t0 = 0) { unlock(); playing = true; off = null; eng.seek(t0); }, stop() { playing = false; eng?.stop(); },
    shake(k = 1) { if (!muted) eng?.bump(Math.min(1, Math.max(0.3, k))); }, cue(name, o) { if (eng && !muted) eng.cue(name, o); },
    setMuted(v) { muted = v; eng?.mute(v); clearTimeout(nap); if (v) nap = setTimeout(() => ac?.suspend().catch(() => {}), 3000); else resume(); }, // без звука и процессор не греем; но сперва даём стихнуть эху, иначе оно дозвучит, когда звук вернут
    update(S) {
      if (!eng || ac.state !== 'running') { off = null; return; } eng.control(S); if (!playing || muted) return; // до «Начать» — только комната и шар в руке
      // часы сюжета и часы звука идут порознь: держим сглаженную разницу, при скачке — пересинхронизация
      const o = ac.currentTime - S.t; off = off === null || Math.abs(o - off) > 0.12 ? o : off + (o - off) * 0.04; const lat = Math.min(0.2, ac.outputLatency || 0); eng.schedule(S, S.t + off - lat, S.t + 0.28 + lat);
    },
  };
}
