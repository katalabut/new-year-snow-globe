// Город: рельеф с мостовыми и следами, дома, часовая башня, фонари, гирлянды, деревья, дым. Всё статичное склеено в несколько сеток.
import * as THREE from 'three';
import { TOWER, SQUARE, LOTS, LAMPS, TUNNEL, groundHeight, nearestTrack, pondDist, riverDist } from './layout.js';
import { buildTerrain } from './terrain.js';
import { K, Geo, Kitset, sm, n2 } from './town-geo.js';
import { buildingMat, snowMat, groundMat, windowMat, smokeMesh } from './town-mat.js';
import { windowAtlas, clockTexture, groundTexture } from './town-tex.js';
import { house, church, station } from './town-house.js';
import { tower, bellGeometry, clapperGeometry, handGeometry, BELL_Y } from './town-tower.js';
import { props, roadEdge, ROADS, TRAILS, SLED } from './town-props.js';

const P = K.PLASTER, B = K.BRICK, S = K.STONE, W = K.PLANK;
// описание домов — по одному на участок из layout.LOTS (церковь и вокзал строятся отдельно)
const STYLES = {
  0: { shop: 0, sign: 0, awn: [0xb4392c, 0xeadcc0], front: 0x6a2418, w1: [0xd6bc8c, P], w2: [0xdfc898, P], timber: 1, pat: 'x', wood: 0x4a2c1c, jetty: 0.12, fo: 0.25, over: 0.4, axis: 0, oculus: 1, lights: 1, chim: [[0.55, -0.35]], shutter: 0x3c6048, box: 0.7, signX: 1 },
  1: { shop: 1, sign: 1, awn: [0x9a5a2c, 0xf0e2c4], front: 0x5a3a22, w1: [0xb8aa94, S], w2: [0xeadbb8, P], hip: 2.4, axis: 1, dormer: 2, lights: 1, pitch: 46, chim: [[-0.6, 0.15], [0.62, -0.2]], shutter: 0x7a4a30, tile: 0x7a4434, box: 0.6 },
  2: { shop: 2, sign: 2, awn: [0x2f5a44, 0xe8dcc0], front: 0x244a38, w1: [0x9fae90, P], w2: [0xb4bf9f, P], axis: 0, bay: 1, wood: 0x3c2a1e, chim: [[-0.5, -0.4]], shutter: 0x2f4c3c, slide: 0.9, tile: 0x4e4a50 },
  3: { w1: [0xc9bda6, S], w2: [0xefe6d2, P], timber: 1, pat: 'k', wood: 0x38261c, jetty: 0.26, axis: 1, dormer: 2, door: 0x2f5a48, porch: 'gable', chim: [[0.6, 0.3]], box: 0.6, lights: 1 },
  4: { shop: 3, sign: 3, awn: [0x8a2a3a, 0xf0dcc8], front: 0x5a1e2c, w1: [0xd3aa98, P], w2: [0xdab8a6, P], timber: 1, pat: 'k', wood: 0x54301f, axis: 0, lights: 1, oculus: 1, chim: [[0.5, -0.5]], shutter: 0x6a3040, jetty: 0.2, box: 0.7 },
  5: { w1: [0xd2b083, P], w2: [0xdcc096, P], timber: 2, pat: 'x', wood: 0x47291a, jetty: 0.24, axis: 0, bay: 1, door: 0x34566a, porch: 'slab', doorX: 0, chim: [[-0.55, -0.2]], lights: 1, box: 0.8, over: 0.65 },
  6: { w1: [0xa85a42, B], w2: [0xb4634a, B], hip: 2.6, axis: 1, pitch: 50, dormer: 1, trim: 0xf0e6d2, belt: 0xe6d8c0, door: 0x2a4a5a, porch: 'slab', shutter: 0x3a5a5c, chim: [[0.55, 0.35], [-0.55, -0.3]], chc: 0x8a4a38 },
  7: { w1: [0x8c9cac, P], w2: [0x9fb0be, P], timber: 1, pat: 'k', wood: 0x3a2c26, axis: 1, dormer: 1, door: 0x8a3a28, porch: 'gable', shutter: 0xd8ccb4, chim: [[0.5, 0.2]], lights: 1 },
  8: { w1: [0xa89c8a, S], w2: [0xcdbb98, P], axis: 1, chim: [[-0.5, 0.2]], slide: 0.8, door: 0x5a3a24, porch: 'slab', tile: 0x5a4a44 },
  9: { w1: [0x8a6040, W], w2: [0x96694a, W], axis: 0, chim: [[0.4, -0.3]], door: 0x3a5a48, trim: 0xe0d4bc, h: 5.0 },
  10: { w1: [0xded0b4, P], w2: [0xefe2c4, P], timber: 1, pat: 'x', wood: 0x6a3222, jetty: 0.22, axis: 0, balcony: 1, door: 0x7a2c20, porch: 'slab', chim: [[0.5, -0.4], [-0.5, -0.4]], lights: 1, box: 0.7, over: 0.7 },
  11: { w1: [0x9a3e2e, W], w2: [0xa64534, W], axis: 1, dormer: 1, trim: 0xf2e9d8, door: 0xe8dcc4, porch: 'gable', chim: [[0.5, 0.2]], shutter: null, belt: 0xf2e9d8, h: 5.6 },
  12: { w1: [0xd8b878, P], w2: [0xe0c386, P], axis: 0, chim: [[-0.5, -0.3]], door: 0x3a5a6a, porch: 'gable', shutter: 0x5a6a48, wood: 0x6a4630, oculus: 1 },
  13: { w1: [0x5c7a8c, W], w2: [0x66869a, W], axis: 0, trim: 0xf0e8d8, door: 0xb04a34, porch: 'slab', chim: [[0.4, 0]], slide: 0.7, belt: 0xf0e8d8, h: 5.6 },
  14: { w1: [0xb7ab98, S], w2: [0xa9b48e, P], axis: 1, dormer: 1, door: 0x7a4a2c, porch: 'gable', chim: [[-0.5, 0.2]], h: 5.6 },
  16: { w1: [0xe6dcc6, P], w2: [0xefe6d2, P], timber: 1, pat: 'x', wood: 0x503022, axis: 1, dormer: 1, door: 0x3a5c4a, porch: 'gable', chim: [[0.55, 0.25]], lights: 1, h: 5.8 },
  17: { w1: [0xc08a70, P], w2: [0xca967c, P], timber: 1, pat: 'k', wood: 0x452a1e, axis: 0, door: 0x2f5a50, porch: 'gable', chim: [[0.5, 0.35]], box: 0.7, balcony: 0, oculus: 1, lights: 1 },
  18: { w1: [0x6d8064, W], w2: [0x788c6e, W], axis: 1, dormer: 1, trim: 0xf0e6d0, door: 0xa8452e, porch: 'slab', chim: [[-0.5, 0.25]], belt: 0xf0e6d0, h: 5.5 },
  20: { w1: [0x8e6242, W], w2: [0x8e6242, W], axis: 0, chim: [[0.45, -0.25]], door: 0x8a3426, trim: 0xe6dac2, porch: 'gable', h: 3.7, pitch: 53, wh: 1.25 },
  21: { w1: [0xc79a58, W], w2: [0xc79a58, W], axis: 1, chim: [[0.5, 0.2]], door: 0x3f6070, trim: 0xefe4cc, porch: 'slab', h: 3.6, pitch: 52, wh: 1.2, slide: 0.6 },
};

export function create(ctx) {
  const { kit, quality, townScene } = ctx, dt = quality.detail, group = new THREE.Group(); group.name = 'town'; townScene.add(group);
  const mesh = (g, m, cast = true, recv = true) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = recv; o.frustumCulled = false; group.add(o); return o; };

  // ---------- земля ----------
  const height = (x, z) => { // расчищенное чуть ниже, по краям — отвалы; у путей, пруда и ручья рельеф не трогаем
    const h = groundHeight(x, z), e = roadEdge(x, z); if (e > 2.4) return h; const k = sm(2.6, 4.2, nearestTrack(x, z).d) * sm(1.15, 1.35, pondDist(x, z)) * sm(4, 7, riverDist(x, z)); return h + k * (-0.04 * sm(0.5, -0.3, e) + 0.34 * Math.exp(-(((e - 0.95) / 0.62) ** 2)) * (0.45 + 0.9 * n2(x * 0.5 + 3, z * 0.5)));
  };
  const gtex = groundTexture(dt > 0.7 ? 2048 : 1024, { roads: ROADS, square: SQUARE, trails: TRAILS, sled: SLED, clear: LOTS.filter((l) => l.type === 'shop').map((l) => ({ x: l.x + Math.sin(l.ry) * (l.d / 2 + 1.6), z: l.z + Math.cos(l.ry) * (l.d / 2 + 1.6), r: 2.6, k: 0.8 })) });
  const ground = mesh(buildTerrain(height, { n: Math.round(108 * (0.4 + 0.6 * dt)), color: () => 0xffffff }), groundMat(kit, gtex), false); ground.userData.snowy = true; ground.name = 'ground'; // в карту высот попадает, в карту теней — нет

  // ---------- постройки ----------
  const KS = new Kitset(); KS.detail = dt; const KT = Object.assign(Object.create(Kitset.prototype), KS, { body: new Geo(KS.st) }); KT.fine = KT.body;
  LOTS.forEach((l) => { if (l.type === 'church') church(KS, l); else if (l.type === 'station') station(KS, l); else house(KS, l, STYLES[l.i]); }); tower(KT); KS.starPos = KT.starPos; props(KS);
  for (const a of LAMPS) kit.addLight(a.x, a.z, 0xffb45c, 1.05, 5.6); for (const [x, z, i, r] of KS.lights) kit.addLight(x, z, 0xffae52, i, r);
  const flood = { value: 1 }, atlas = windowAtlas(dt > 0.7 ? 1 : 0.5), winMat = windowMat(kit, atlas);
  const bm0 = buildingMat(kit); mesh(KS.body.geometry(), bm0).name = 'houses'; mesh(KS.fine.geometry(), bm0, false).name = 'details'; mesh(KT.body.geometry(), buildingMat(kit, { tower: true, flood })).name = 'tower'; mesh(KS.snow.geometry(false), snowMat(kit)).name = 'roofsnow'; mesh(KS.win.geometry(), winMat, false, false).name = 'windows'; mesh(KS.glow.geometry(false), kit.glow({ intensity: 3.1 }), false, false).name = 'bulbs';
  const halos = kit.makeHalos(KS.halos); halos.material.uniforms.uFlicker.value = 0.04; group.add(halos);
  const smoke = smokeMesh(kit, KS.smoke, Math.round(16 * (0.5 + 0.5 * dt))); group.add(smoke);

  // ---------- часы ----------
  const dials = KS.dials, disc = new THREE.CircleGeometry(1, 64), pos = [], uv = [], idx = [], v = new THREE.Vector3(), mats = dials.map((d) => d.M.clone().multiply(d.S).multiply(new THREE.Matrix4().makeScale(d.r, d.r, d.r)));
  mats.forEach((m) => { const b = pos.length / 3, a = disc.attributes; for (let i = 0; i < a.position.count; i++) { v.fromBufferAttribute(a.position, i).applyMatrix4(m); pos.push(v.x, v.y, v.z); uv.push(a.uv.getX(i), a.uv.getY(i)); } for (const q of disc.index.array) idx.push(b + q); });
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); dg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); dg.setIndex(idx); const dialMat = new THREE.MeshBasicMaterial({ map: clockTexture(dt > 0.7 ? 1024 : 768), toneMapped: false }); mesh(dg, dialMat, false, false).name = 'dials';
  const handMat = kit.mat({ roughness: 0.9, metalness: 0, grain: 0, lamp: 0 }), hands = [true, false].map((h) => { const o = new THREE.InstancedMesh(handGeometry(Geo, h), handMat, dials.length); o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false; o.userData.noSnow = true; group.add(o); return o; });
  const rz = new THREE.Matrix4(), mm = new THREE.Matrix4(); const setHands = (min) => { const A = [min / 720, min / 60]; hands.forEach((o, k) => { rz.makeRotationZ(-A[k] * Math.PI * 2); mats.forEach((m, i) => o.setMatrixAt(i, mm.multiplyMatrices(m, rz))); o.instanceMatrix.needsUpdate = true; }); };
  const top = kit.makeHalos([...KS.dialHalos.map(([p]) => ({ x: p.x, y: p.y, z: p.z, color: 0xffb868, size: 6, i: 0.16 })), { x: KS.starPos.x, y: KS.starPos.y, z: KS.starPos.z, color: 0xffb648, size: 2.6, i: 0.55 }]); group.add(top);

  // ---------- колокол ----------
  const bell = new THREE.Group(); bell.position.set(TOWER.x, groundHeight(TOWER.x, TOWER.z) + BELL_Y, TOWER.z); bell.rotation.y = TOWER.ry; const swing = new THREE.Group(), clap = new THREE.Group(); bell.add(swing); swing.add(clap); bell.userData.noSnow = true; group.add(bell);
  const bronze = kit.mat({ metalness: 0.75, roughness: 0.34, emissive: 0x5a2a0a, emissiveIntensity: 0.55, grain: 0.05 }), bm = new THREE.Mesh(bellGeometry(Geo), bronze), cm = new THREE.Mesh(clapperGeometry(Geo), bronze); swing.add(bm); clap.add(cm);

  let last = NaN;
  return {
    stats: () => ({ body: KS.body.tris, fine: KS.fine.tris, tower: KT.body.tris, snow: KS.snow.tris, win: KS.win.i.length / 3, bulbs: KS.glow.tris, ground: ground.geometry.index.count / 3, halos: KS.halos.length, smoke: KS.smoke.length, lights: KS.lights.length }), group,
    update(Q) {
      const t = Q.t, m = Q.midnight; if (Q.clockMin !== last) { setHands(Q.clockMin); last = Q.clockMin; }
      // удары: амплитуда нарастает к полуночи и затухает после пятого
      const env = sm(-1.1, -0.05, m) * (1 - sm(3.9, 8, m)), ph = Math.PI * m / 0.9; swing.rotation.z = 0.46 * env * Math.cos(ph); clap.rotation.z = -0.30 * env * Math.cos(ph - 0.5);
      let hit = 0; for (let k = 0; k < 5; k++) { const a = m - k * 0.9; if (a >= 0) hit += Math.exp(-a * 3.2); } const eve = sm(-0.4, 0.15, m); // циферблат вспыхивает теплее с каждым ударом
      dialMat.color.setRGB(1.02, 0.94, 0.80).multiplyScalar(0.98 + 0.16 * eve + 0.20 * hit); flood.value = 0.92 + 0.16 * eve + 0.12 * hit; KS.dialHalos.forEach(([p, n], i) => { const f = v.copy(Q.cam.position).sub(p).normalize().dot(n); top.userData.setIntensity(i, sm(0.1, 0.85, f) * (1 + 0.9 * hit + 0.3 * eve)); }); top.userData.setIntensity(4, 0.8 + 0.5 * eve + 0.7 * hit + 0.1 * Math.sin(t * 2.1));
      winMat.uniforms.uFw.value.copy(Q.fw.sum); smoke.material.uniforms.uFw.value.copy(Q.fw.sum);
    },
  };
}
