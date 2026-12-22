// Рельеф-диск: сетка со сгущением, край упирается в стекло и уходит юбкой вниз под деревянное кольцо основания.
import * as THREE from 'three';
import { GROUND_R, COLLAR_Y } from './layout.js';
// height(x,z) -> y; color(x,z,y) -> THREE.Color|hex (необязательно; пишется в vertex color); n — ячеек по стороне
export function buildTerrain(height, { n = 230, R = GROUND_R, color = null, skirt = true } = {}) {
  const pos = [], idx = [], col = [], c = new THREE.Color(); const rings = Math.round(n / 2), segs = Math.round(n * 1.9);
  const put = (x, y, z) => { pos.push(x, y, z); if (color) { c.set(color(x, z, y)); col.push(c.r, c.g, c.b); } };
  put(0, height(0, 0), 0);
  for (let i = 1; i <= rings; i++) { const r = R * i / rings; for (let j = 0; j < segs; j++) { const a = j / segs * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r; put(x, height(x, z), z); } }
  for (let j = 0; j < segs; j++) idx.push(0, 1 + (j + 1) % segs, 1 + j);
  for (let i = 0; i < rings - 1; i++) for (let j = 0; j < segs; j++) { const a = 1 + i * segs + j, b = 1 + i * segs + (j + 1) % segs, d = a + segs, e = b + segs; idx.push(a, b, d, b, e, d); }
  if (skirt) { const s = pos.length / 3; for (let j = 0; j < segs; j++) { const a = j / segs * Math.PI * 2, y = COLLAR_Y - 6, r = R - 1.5; pos.push(Math.cos(a) * r, y, Math.sin(a) * r); if (color) { const k = (1 + (rings - 1) * segs + j) * 3; col.push(col[k], col[k + 1], col[k + 2]); } } const o = 1 + (rings - 1) * segs; for (let j = 0; j < segs; j++) { const a = o + j, b = o + (j + 1) % segs, d = s + j, e = s + (j + 1) % segs; idx.push(a, b, d, b, e, d); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if (color) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
