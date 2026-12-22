// Жизнь города: каток, горожане, конные сани, звери, снеговики. Всё движение — чистая функция S.t.
import * as THREE from 'three';
import { createRig, figureMaterial, figureDepth, reflectionMaterial, blobMaterial, breathMaterial, Skin } from './people/rig.js';
import { person, proxy } from './people/figures.js';
import { createRink } from './people/rink.js';
import { createScenery } from './people/scenery.js';
import { castTown } from './people/cast.js';
import { rinkPaths, ICE_Y } from './people/routes.js';
import { bindGround } from './people/ground.js';

const ARCH = { // архетипы: одна геометрия — один вызов отрисовки
  SM: { body: 'short', hat: 'pom', skate: true, also: 'MP' }, /* у пешеходов лезвия схлопнуты */ SW: { body: 'mid', hat: 'pom', hair: 'long', skate: true, trim: true },
  MU: { body: 'mid', hat: 'ush' }, WP: { body: 'long', hat: 'pom', hair: 'long' }, WF: { body: 'long', hat: 'fur', hair: 'short' }, KB: { body: 'short', hat: 'bonnet', trim: true },
};

export function create(ctx) {
  const { kit, townScene, quality } = ctx, detail = quality.detail, low = detail < 0.75, root = new THREE.Group(); root.userData.noSnow = true; townScene.add(root); bindGround(townScene);
  const rp = rinkPaths(), rink = createRink(ctx, { paths: [{ path: rp.lane, n: low ? 40 : 64, w: 2.4 }, { path: rp.eight, n: 26, w: 0.5 }], S0: { pos: ctx.pipe.fwP, col: ctx.pipe.fwC } });
  const scenery = createScenery(ctx, rink);

  // ---------- состав ----------
  const cast = castTown({ detail, rp }), N = cast.people.length, rig = createRig(N + cast.extras.length); cast.bind(rig);
  const mat = figureMaterial(kit, rig), depth = figureDepth(rig), rowsAll = cast.people.map((_, i) => i);
  const mesh = (g, m, o = {}) => { const x = new THREE.Mesh(g, m); x.frustumCulled = false; Object.assign(x, o); root.add(x); return x; };

  // по две детализации на архетип + общий силуэт для вида снаружи; какие строки рисовать — решает расстояние до камеры
  const lods = []; for (const [name, spec] of Object.entries(ARCH)) {
    const rows = rowsAll.filter((i) => (cast.people[i].arch === name || cast.people[i].arch === spec.also)); if (!rows.length) continue;
    const pair = [[low ? 0.8 : 0.95, 0], [low ? 0.46 : 0.5, 1]].map(([q, lod]) => { const m = mesh(person(new Skin(q), { ...spec, lod }).build(rows), mat, { receiveShadow: true }); m.geometry.attributes.aRow.setUsage(THREE.DynamicDrawUsage); return m; }); lods.push({ rows, pair });
  }
  const far = mesh(proxy(new Skin(1), 0.6).build(rowsAll), mat, { receiveShadow: true });
  const shadow = mesh(proxy(new Skin(1), 0.5).build(rowsAll), mat, { castShadow: true, customDepthMaterial: depth }); shadow.geometry.instanceCount = 0; shadow.onBeforeShadow = () => { shadow.geometry.instanceCount = N; }; shadow.onAfterShadow = () => { shadow.geometry.instanceCount = 0; }; // только в карту теней

  // лошадь, сани, звери, реквизит — одной сеткой; мелочь лежит в хвосте индекса и теней не даёт
  const misc = new Skin(low ? 0.8 : 1), cut = cast.buildExtras(misc, N), mm = mesh(misc.build(), mat, { castShadow: true, receiveShadow: true, customDepthMaterial: depth });
  mm.onBeforeShadow = () => mm.geometry.setDrawRange(0, cut); mm.onAfterShadow = () => mm.geometry.setDrawRange(0, Infinity);

  // отражения фигур во льду, пятна контактной тени, пар от дыхания
  const skaters = rowsAll.filter((i) => cast.people[i].ice); const refl = mesh(proxy(new Skin(1), 0.9).build(skaters), reflectionMaterial(kit, rig, ICE_Y, rink), { renderOrder: -9 });
  const quad = (rows, m, order) => { const g = new THREE.InstancedBufferGeometry(), p = new THREE.PlaneGeometry(2, 2); g.index = p.index; g.setAttribute('position', p.attributes.position); g.setAttribute('aRow', new THREE.InstancedBufferAttribute(new Float32Array(rows), 1)); g.instanceCount = rows.length; return mesh(g, m, { renderOrder: order }); };
  quad([...rowsAll, ...cast.extras.map((e, i) => (e.blob ? N + i : -1)).filter((i) => i >= 0)], blobMaterial(rig), 10); quad(rowsAll, breathMaterial(kit, rig), 15);

  // ---------- выбор детализации ----------
  const fwd = new THREE.Vector3(), near2 = (low ? 9 : 13) ** 2;
  function pickLod(S) {
    const cam = S.cam, out = S.camDist > 96, D = rig.data; far.geometry.instanceCount = out ? N : 0;
    if (out) { for (const l of lods) for (const m of l.pair) m.geometry.instanceCount = 0; return; }
    const th = Math.tan(cam.fov * Math.PI / 360), cone = Math.cos(Math.min(1.5, Math.atan(th * Math.hypot(1, cam.aspect)))); cam.getWorldDirection(fwd); const c = cam.position;
    for (const l of lods) {
      const n = [0, 0], arr = l.pair.map((m) => m.geometry.attributes.aRow);
      for (const r of l.rows) { const o = cast.infoOf(r), dx = D[o] - c.x, dy = D[o + 1] + 0.9 - c.y, dz = D[o + 2] - c.z, d2 = dx * dx + dy * dy + dz * dz, d = Math.sqrt(d2); if (d > 3 && dx * fwd.x + dy * fwd.y + dz * fwd.z < d * cone - 2.2) continue; const k = d2 < near2 ? 0 : 1; arr[k].array[n[k]++] = r; }
      l.pair.forEach((m, k) => { m.geometry.instanceCount = n[k]; arr[k].needsUpdate = true; });
    }
  }
  return {
    update(S) {
      if (S.world !== 'town') return;
      cast.update(S.t, S); rig.tex.needsUpdate = true; rink.uni.uTree.value = S.treeLit; scenery.update?.(S); pickLod(S);
    },
    cast, rig, // для проверок и звука: cast.sleighAt(t) — положение саней
  };
}
