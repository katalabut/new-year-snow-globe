// Телефон в руке: наклон (гироскоп) и встряска (акселерометр). На компьютере то же делают мышь и рывок по экрану.
// iPhone отдаёт датчики только после касания и согласия, Android — сразу; обоим нужен https.
import * as THREE from 'three';
import { clamp, smooth } from './layout.js';

const DM = window.DeviceMotionEvent, DO = window.DeviceOrientationEvent, ASK = typeof DM?.requestPermission === 'function', IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), RAD = Math.PI / 180;

export function createMotion({ mobile, onShake, onReady }) {
  // x, y — наклон −1…1 (вправо, вверх); lean — куда скатывается снег; energy — сила встряски 0…1.2; push — толчок воде, оси экрана
  const M = { x: 0, y: 0, lean: 0, energy: 0, push: new THREE.Vector3(), off: new THREE.Vector3(), live: false };
  const goal = { x: 0, y: 0 }, acc = new THREE.Vector3(), vel = new THREE.Vector3(), grav = new THREE.Vector3(0, 9.8, 0), sign = IOS ? -1 : 1; /* у iPhone оси ускорения обратные */ let drive = 0, count = 0, asked = null, shakeAt = 0;
  const angle = () => (screen.orientation?.angle ?? window.orientation ?? 0) * RAD, toScreen = (v) => { const a = angle(), c = Math.cos(a), s = Math.sin(a), x = v.x * c - v.y * s; v.y = v.x * s + v.y * c; v.x = x; return v; };

  // ---------- наклон: поворот телефона относительно привычного положения руки (оно медленно догоняет) ----------
  const q = new THREE.Quaternion(), base = new THREE.Quaternion(), rel = new THREE.Quaternion(), e = new THREE.Euler(), look = new THREE.Vector3(); let hasBase = false, tPrev = 0;
  function orient(ev) {
    if (ev.beta === null || ev.gamma === null) return; q.setFromEuler(e.set(ev.beta * RAD, ev.gamma * RAD, (ev.alpha || 0) * RAD, 'ZXY')); if (!hasBase) { base.copy(q); hasBase = true; tPrev = ev.timeStamp; }
    const dt = clamp((ev.timeStamp - tPrev) / 1000, 0, 0.2); tPrev = ev.timeStamp; base.slerp(q, 1 - Math.exp(-dt / 7));
    toScreen(look.set(0, 0, -1).applyQuaternion(rel.copy(base).invert().multiply(q))); goal.x = clamp(Math.atan2(look.x, -look.z) / (24 * RAD), -1, 1); goal.y = clamp(Math.asin(clamp(look.y, -1, 1)) / (20 * RAD), -1, 1); M.live = true;
  }
  // ---------- встряска ----------
  const raw = new THREE.Vector3();
  function motion(ev) {
    const g = ev.accelerationIncludingGravity, a = ev.acceleration; if (!g || g.x === null) return; const dt = clamp((ev.interval || 16) / (ev.interval > 1 ? 1000 : 1), 0.004, 0.1); // Safari раньше считал интервал в секундах
    toScreen(raw.set(g.x, g.y, g.z || 0).multiplyScalar(sign)); grav.lerp(raw, 1 - Math.exp(-dt / 0.35)); if (a && a.x !== null) toScreen(raw.set(a.x, a.y, a.z || 0).multiplyScalar(sign)); else raw.sub(grav);
    M.live = true; M.lean = clamp(-grav.x / 9.8, -1, 1); jolt(raw, dt);
  }
  function jolt(a, dt) { const m = a.length(); acc.lerp(a, 1 - Math.exp(-dt / 0.03)); const d = smooth(3.5, 20, m); drive += (d - drive) * (1 - Math.exp(-dt / (d > drive ? 0.10 : 0.5))); count = count * Math.exp(-dt / 0.45) + (m > 13 ? dt : 0); const now = performance.now(); if (count > 0.075 && now - shakeAt > 1100) { shakeAt = now; count = 0; onShake?.(clamp(0.55 + m / 60, 0.6, 1)); } }

  // подписываемся сразу; там, где нужно согласие, события пойдут после него (подписку обновляем — старые Safari иначе молчат)
  function listen() { for (const [n, f] of [['deviceorientation', orient], ['devicemotion', motion]]) { removeEventListener(n, f); addEventListener(n, f); } }
  if (mobile) { listen(); const t = setInterval(() => { if (M.live) { clearInterval(t); onReady?.(); } }, 200); }
  // Вызывать только из обработчика касания: iPhone покажет одно окно согласия на оба датчика
  Object.defineProperty(M, 'needsAsk', { get: () => mobile && ASK && window.isSecureContext && !M.live && !asked });
  M.ask = () => asked || (!M.needsAsk ? Promise.resolve() : (asked = Promise.allSettled([DM.requestPermission(), DO?.requestPermission?.()]).then(listen)));

  // ---------- мышь ----------
  addEventListener('pointermove', (ev) => { if (ev.pointerType === 'mouse' && !M.live) { goal.x = clamp(ev.clientX / innerWidth * 2 - 1, -1, 1); goal.y = clamp(1 - ev.clientY / innerHeight * 2, -1, 1); } });
  document.addEventListener('pointerleave', () => { if (!M.live) goal.x = goal.y = 0; });
  // рывок пальцем или мышью по шару: dx, dy — пиксели, dt — мс
  const fl = new THREE.Vector3(); M.fling = (dx, dy, dt) => { const k = 9000 / Math.min(innerWidth, innerHeight) / Math.max(dt, 8); fl.set(dx * k, -dy * k, 0).clampLength(0, 32); jolt(fl, Math.min(dt, 60) / 1000); };
  M.bump = (k = 1) => { drive = Math.max(drive, 0.55 * k); vel.x += 34 * k; vel.y += 16 * k; };

  M.update = (dt) => {
    const k = 1 - Math.exp(-dt * 7); M.x += (goal.x - M.x) * k; M.y += (goal.y - M.y) * k;
    if (drive > M.energy) M.energy += (drive * 1.1 - M.energy) * (1 - Math.exp(-dt / 0.16)); else M.energy *= Math.exp(-dt / 1.7); if (M.energy < 0.003) M.energy = 0; drive *= Math.exp(-dt / 0.5);
    M.push.copy(acc).multiplyScalar(-1.5).clampLength(0, 46); if (M.live) M.push.x += M.lean * 7 * smooth(0.05, 0.5, Math.abs(M.lean));
    vel.addScaledVector(acc, dt * 9).addScaledVector(M.off, -dt * 260).multiplyScalar(Math.exp(-dt * 7)); M.off.addScaledVector(vel, dt).clampLength(0, 7); acc.multiplyScalar(Math.exp(-dt / 0.09)); // шар ездит по подоконнику и возвращается
  };
  return M;
}
