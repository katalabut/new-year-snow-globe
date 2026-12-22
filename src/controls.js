// Свободная камера: мышь, колесо, касания, щипок. Можно «нырнуть» внутрь шара; резкий взмах поднимает буран.
import * as THREE from 'three';
import { GLOBE, SILL_Y, CANDLE, clamp, smooth, lerp } from './layout.js';

const OBST = [{ x: CANDLE.x, z: CANDLE.z, r: 34, top: 72 }, { x: 172, z: -38, r: 58, top: 48 }, { x: 175, z: 70, r: 70, top: -8 }];

export function createControls(el, { onShake, onUserInput, onTap, heightAt, lookY = () => 16 }) {
  const target = new THREE.Vector3(0, 12, 0), goal = { th: 0, ph: 0.12, r: 300 }, cur = { th: 0, ph: 0.12, r: 300 }; let vTh = 0, vPh = 0, enabled = false, from = null, blend = 1;
  const R_MIN = 9, R_MAX = 460, wide = () => clamp(1.15 / (innerWidth / innerHeight), 1, 1.35); // на вертикальном экране отходим дальше
  const pts = new Map(); let pinch = 0, swing = 0, lastSwing = 0, moved = 0, lastMove = 0, floor = 0, downAt = 0, held = false; const SLOP = 9; // меньше — это касание, а не поворот
  const grab = () => { if (!held) { held = true; onUserInput?.(); } };
  let ly = lookY(); const pos = new THREE.Vector3(), tgt = new THREE.Vector3();

  function set(p, t) { // подхватить камеру там, где закончился сюжет
    const d = new THREE.Vector3().subVectors(p, target); goal.r = cur.r = clamp(d.length(), R_MIN, R_MAX); goal.th = cur.th = Math.atan2(d.x, d.z); goal.ph = cur.ph = Math.asin(clamp(d.y / d.length(), -1, 1)); from = { p: p.clone(), t: t.clone() }; blend = 0; vTh = vPh = 0;
  }
  const down = (e) => { if (!enabled || (e.pointerType === 'mouse' && e.button !== 0)) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp }); el.setPointerCapture?.(e.pointerId); if (pts.size === 1) { moved = 0; held = false; downAt = e.timeStamp; } if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); grab(); } };
  const move = (e) => {
    const p = pts.get(e.pointerId); if (!p || !enabled) return; if (e.pointerType === 'mouse' && !e.buttons) { up(e); return; } const dx = e.clientX - p.x, dy = e.clientY - p.y, dt = Math.max(1, e.timeStamp - p.t); p.x = e.clientX; p.y = e.clientY; p.t = lastMove = e.timeStamp; moved += Math.abs(dx) + Math.abs(dy); if (moved < SLOP && !held) return; grab();
    if (pts.size === 1) {
      const k = 3.6 / Math.min(innerWidth, innerHeight * 1.4) * lerp(0.55, 1, smooth(20, 120, cur.r)); goal.th -= dx * k; goal.ph = clamp(goal.ph + dy * k * 0.8, -0.35, 1.25); vTh = -dx * k / dt * 16; vPh = dy * k * 0.8 / dt * 16;
      // резкий взмах: копим пройденный угол на большой скорости
      const sp = Math.hypot(dx, dy) / dt; const m = Math.min(innerWidth, innerHeight * 1.2); if (sp > clamp(m / 650, 0.7, 1.5)) swing += Math.hypot(dx, dy); else swing *= 0.93; if (swing > Math.min(520, m * 0.45) && e.timeStamp - lastSwing > 1400) { lastSwing = e.timeStamp; swing = 0; onShake(0.9); }
    } else if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch > 0 && d > 0) zoom(pinch / d); pinch = d; }
  };
  const up = (e) => { if (!pts.delete(e.pointerId)) return; if (!held && !pts.size && e.type === 'pointerup' && e.timeStamp - downAt < 450) onTap?.(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); if (e.timeStamp - lastMove > 80) vTh = vPh = 0; /* придержали перед отпусканием — без наката */ pinch = 0; if (!pts.size) swing = 0; };
  const zoom = (k) => { goal.r = clamp(goal.r * k, R_MIN, R_MAX); };
  el.addEventListener('pointerdown', down); addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  el.addEventListener('wheel', (e) => { if (!enabled) return; e.preventDefault(); onUserInput?.(); zoom(Math.exp(clamp(e.deltaY * (e.deltaMode ? 24 : 1), -120, 120) * 0.0016)); }, { passive: false });
  el.addEventListener('dblclick', () => { if (enabled) { goal.r = cur.r > 90 ? 40 : 290 * wide(); } });

  function update(dt, cam) {
    if (!pts.size) { goal.th += vTh * dt * 60; goal.ph = clamp(goal.ph + vPh * dt * 60, -0.35, 1.25); const f = Math.exp(-dt * 4.5); vTh *= f; vPh *= f; }
    const k = 1 - Math.exp(-dt * 9), kr = 1 - Math.exp(-dt * 5.5); cur.th += (goal.th - cur.th) * k; cur.ph += (goal.ph - cur.ph) * k; cur.r += (goal.r - cur.r) * kr;
    const c = Math.cos(cur.ph); pos.set(target.x + Math.sin(cur.th) * c * cur.r, target.y + Math.sin(cur.ph) * cur.r, target.z + Math.cos(cur.th) * c * cur.r);
    const d = Math.hypot(pos.x, pos.y - GLOBE.cy, pos.z), ins = 1 - smooth(68, 90, d);
    { const hr = Math.hypot(pos.x, pos.z); pos.y = Math.max(pos.y, hr > 64 ? lerp(5, SILL_Y + 22, smooth(84, 165, hr)) : lerp(-20, 5, smooth(36, 64, hr))); } // у шара поднимаемся над деревянным основанием
    { // над крышами, а не сквозь них: высоту берём с запасом вокруг камеры и сглаживаем
      let g = -20; if (d < 78) for (let i = 0; i < 17; i++) { const q = i ? (i < 9 ? 3 : 6.5) : 0, a = i * Math.PI / 4; g = Math.max(g, heightAt(pos.x + Math.cos(a) * q, pos.z + Math.sin(a) * q) + 1.8 - q * 0.42); }
      floor += (g - floor) * (1 - Math.exp(-dt * (g > floor ? 9 : 2.5))); if (d < 78 && pos.y < floor) pos.y = floor; }
    if (d > 74) { // снаружи: проходим между шаром и окном, не задеваем свечу, рамку и веточку
      const lim = 146; if (pos.z < -lim) { const f = lim / -pos.z; pos.x *= f; pos.z *= f; pos.y = target.y + (pos.y - target.y) * f; }
      for (const o of OBST) { const q = Math.hypot(pos.x - o.x, pos.z - o.z), k = 1 - smooth(o.r, o.r + 45, q); if (k > 0) pos.y = lerp(pos.y, Math.max(pos.y, o.top), k); }
      pos.y = Math.max(pos.y, SILL_Y + 22);
    }
    ly += (lookY() - ly) * (1 - Math.exp(-dt * 1.6)); tgt.copy(target); tgt.y = lerp(4, ly, ins); // снаружи в кадр попадает и табличка
    if (blend < 1) { blend = Math.min(1, blend + dt / 1.8); const b = smooth(0, 1, blend); if (from) { tgt.lerpVectors(from.t, tgt, b); pos.lerpVectors(from.p, pos, b); } }
    cam.position.copy(pos); cam.lookAt(tgt); return { target: tgt, fov: lerp(37, 58, 1 - smooth(60, 170, d)) };
  }
  return { update, set, get enabled() { return enabled; }, set enabled(v) { if (v !== enabled) { pts.clear(); vTh = vPh = 0; } enabled = v; el.style.cursor = v ? 'grab' : ''; }, fly(r, th, ph) { if (r) goal.r = r; if (th !== undefined) goal.th = th; if (ph !== undefined) goal.ph = ph; }, get moved() { return moved; } };
}
