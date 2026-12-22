// Комната снаружи шара: подоконник, зимнее окно, свеча, мандарины, ель, резное основание с табличкой. Весь свет roomScene — здесь.
import * as THREE from 'three';
import { FLAME } from './layout.js';
import { LIGHT, patch, mergeGeometries } from './room/common.js';
import { createSill } from './room/sill.js';
import { createWindow } from './room/window.js';
import { createCandle } from './room/candle.js';
import { createBase } from './room/base.js';
import { createProps } from './room/props.js';
import { createInterior } from './room/interior.js';

// окружение для латуни и лака: синее окно сзади, тёплые мягкие плоскости комнаты спереди
function studioEnv(renderer) {
  const s = new THREE.Scene(), m = new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `varying vec3 d; float sq(float x){ return x*x; } void main(){ vec3 n=normalize(d); vec3 c=mix(vec3(.050,.028,.016),vec3(.020,.017,.022),smoothstep(-.3,.7,n.y));
    c+=vec3(1.,.55,.22)*1.9*exp(-sq(length(n-normalize(vec3(-.55,.42,.72)))*2.1)); c+=vec3(1.,.50,.20)*1.0*exp(-sq(length(n-normalize(vec3(.75,.25,.6)))*2.8)); c+=vec3(1.,.42,.12)*.7*smoothstep(.10,.0,abs(n.y+.12))*smoothstep(.2,.9,n.z)*(.6+.4*sin(n.x*24.));
    if(n.z<-.05){ vec2 h=n.xy/-n.z; float w=smoothstep(1.7,1.5,abs(h.x))*smoothstep(-.18,-.08,h.y)*smoothstep(1.75,1.55,h.y); w*=1.-.7*max(smoothstep(.07,.03,abs(h.x)),max(smoothstep(.05,.02,abs(abs(h.x)-.85)),smoothstep(.05,.02,abs(h.y-.5)))); c+=vec3(.17,.30,.70)*1.0*w; }
    c+=vec3(1.,.6,.26)*7.*exp(-sq(length(n-normalize(vec3(-.93,.20,.28)))*9.)); c+=vec3(1.,.52,.20)*1.15*exp(-sq(length((n-normalize(vec3(-.12,-.26,.95)))*vec3(1.,1.7,1.))*1.9)); c=mix(c,vec3(.10,.045,.018),smoothstep(-.35,-.75,n.y)*.8); gl_FragColor=vec4(c,1.); }` });
  const g = new THREE.SphereGeometry(10, 64, 40); s.add(new THREE.Mesh(g, m)); const p = new THREE.PMREMGenerator(renderer), t = p.fromScene(s, 0.006).texture; p.dispose(); g.dispose(); m.dispose(); return t;
}

export function create(ctx) {
  const { renderer, roomScene, globeGroup, quality } = ctx, hd = quality.detail;
  roomScene.environment = studioEnv(renderer); roomScene.environmentIntensity = 0.62; roomScene.background = null;

  // ---------- свет ----------
  const candle = new THREE.PointLight(new THREE.Color(...LIGHT.candleC), LIGHT.candleI, 0, LIGHT.candleP); candle.position.copy(FLAME); candle.castShadow = true; const cs = hd > 0.9 ? 1024 : 512; candle.shadow.mapSize.set(cs, cs); candle.shadow.camera.near = 12; candle.shadow.camera.far = 720; candle.shadow.bias = -0.002; candle.shadow.normalBias = 0.6; candle.shadow.radius = 5; candle.shadow.autoUpdate = false; candle.shadow.needsUpdate = true;
  candle.shadow.camera.layers.enable(1); // иначе первая карта теней снимается камерой отражений и теряет основание (слой 1)
  const sky = new THREE.DirectionalLight(new THREE.Color(0.32, 0.50, 1.0), 0.75); sky.position.set(-90, 260, -300); // мягкий холод от окна; тени от него на досках запечены в подоконнике
  const hemi = new THREE.HemisphereLight(new THREE.Color(0.16, 0.20, 0.34), new THREE.Color(0.20, 0.10, 0.045), 0.42); roomScene.add(candle, sky, hemi);

  // ---------- предметы ----------
  const win = createWindow(ctx), cd = createCandle(ctx), base = createBase(ctx), props = createProps(ctx), inside = createInterior(ctx); const sc = FLAME;
  const occluders = [{ a: [sc.x, -58, sc.z], b: [sc.x, 14, sc.z], r: 16.5, o: 0.62 }, { a: [sc.x - 0.1, -57, sc.z], b: [sc.x, -57, sc.z], r: 8, o: 1 }, ...props.occ];
  const sill = createSill({ ...ctx, occluders });
  const brass = patch(new THREE.MeshStandardMaterial({ metalness: 1, roughness: 0.30, color: new THREE.Color(0.80, 0.53, 0.225) }), { key: 'brass', color: 'float bn=fb3(vW*.16), bs=vn3(vW*1.3); diffuseColor.rgb*=mix(vec3(.80,.72,.62),vec3(1.05),smoothstep(.28,.58,bn+.12*bs));', rough: 'roughnessFactor=.24+.07*(1.-smoothstep(.3,.6,bn))+.08*bs;', post: 'reflectedLight.directSpecular=min(reflectedLight.directSpecular,vec3(5.,3.4,1.7));' });
  const merge = (list) => mergeGeometries(list.map((g) => { const q = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k); return q; }), false);
  const mb = new THREE.Mesh(merge(base.brassParts), brass); mb.layers.set(1); mb.receiveShadow = true; base.group.add(mb); // в карту теней идёт только точёный корпус, бусины не нужны
  const mr = new THREE.Mesh(merge([...cd.brassParts, ...win.brassParts]), brass); mr.receiveShadow = false; mr.castShadow = false; cd.group.add(mr);
  globeGroup.add(base.group); roomScene.add(inside.group, win.group, sill.mesh, cd.group, props.group);

  let first = true, moving = false;
  return {
    lights: { candle, sky, hemi },
    update(S) { // первый вызов — перед съёмкой карты отражений: огни города в ней мельче, чтобы вода не рисовала из них кольца
      const e = globeGroup.matrix.elements, jx = e[12] + e[4] * -62, jz = e[14] + e[6] * -62; // сдвиг подошвы при толчке
      win.update(S, first); cd.update(S); sill.update(S, jx, jz); candle.intensity = LIGHT.candleI * S.flameI;
      const m = Math.abs(e[12]) + Math.abs(e[14]) + Math.abs(e[4]) > 0; if (first || m || moving) candle.shadow.needsUpdate = true; moving = m; first = false; // тени свечи пересчитываются, только пока шар качается
    },
  };
}
