// Высота, по которой ходят: настоящая сетка земли из town.js (у дорог есть отвалы), а без неё — layout.groundHeight.
import { groundHeight } from '../layout.js';
export let ground = groundHeight;
export function bindGround(scene) {
  ground = groundHeight; const g = scene.getObjectByName('ground')?.geometry, p = g?.attributes.position; if (!p || p.count < 100 || Math.hypot(p.getX(0), p.getZ(0)) > 1e-3) return; // первая вершина terrain.js — центр
  const R = (i) => Math.hypot(p.getX(i), p.getZ(i)), r1 = R(1); let segs = 1; while (1 + segs < p.count && Math.abs(R(1 + segs) - r1) < r1 * 0.01) segs++; const rings = Math.floor((p.count - 1) / segs), y = p.array; if (segs < 16 || Math.abs(R(1 + segs) - 2 * r1) > r1 * 0.05) return;
  const at = (i, j) => (i <= 0 ? y[1] : y[(1 + (Math.min(i, rings) - 1) * segs + ((j % segs) + segs) % segs) * 3 + 1]);
  ground = (x, z) => { const f = Math.hypot(x, z) / r1; if (f > rings - 2) return groundHeight(x, z); const a = (Math.atan2(z, x) / (Math.PI * 2) + 1) % 1 * segs, i = Math.floor(f), j = Math.floor(a), u = f - i, v = a - j; return (at(i, j) * (1 - v) + at(i, j + 1) * v) * (1 - u) + (at(i + 1, j) * (1 - v) + at(i + 1, j + 1) * v) * u; };
}
