// ЗАГЛУШКА: рельеф и коробки домов
import * as THREE from 'three';
import * as L from './layout.js';
import { buildTerrain } from './terrain.js';
export function create(ctx) {
  const { kit, townScene, layout } = ctx; const snow = kit.mat({ isSnow: true, vertexColors: false }); const m = new THREE.Mesh(buildTerrain(layout.groundHeight), snow); m.receiveShadow = m.castShadow = true; townScene.add(m);
  const wall = kit.mat({ snow: 1 }), win = kit.glow({ intensity: 3 }); const b = new kit.Builder();
  for (const l of layout.LOTS) { const y = layout.groundHeight(l.x, l.z); b.box(wall, l.w, l.h, l.d, { x: l.x, y: y + l.h / 2, z: l.z, ry: l.ry }, 0x9a6b45); b.cone(wall, l.w * .85, 5, 4, { x: l.x, y: y + l.h + 2.5, z: l.z, ry: l.ry + Math.PI / 4 }, 0x553322); }
  b.box(wall, 10, 47, 10, { x: layout.TOWER.x, y: 23, z: layout.TOWER.z, ry: layout.TOWER.ry }, 0xa08060); b.cone(wall, 7.2, 24, 10, { x: 3, y: 12, z: -3 }, 0x1c4a30);
  b.build(townScene); for (const a of layout.LAMPS) kit.addLight(a.x, a.z, 0xffa850, 1, 8); townScene.add(kit.makeHalos(layout.LAMPS.map((a) => ({ x: a.x, y: layout.groundHeight(a.x, a.z) + 5, z: a.z, size: 1.6, i: 1.2 }))));
  return { update() {} };
}
