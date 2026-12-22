import * as THREE from 'three';
import * as L from './layout.js';
import { T, cameraAt, treeLit, clockMinutes, jolt, shakeEnergy, milkAt } from './timeline.js';
import { createKit, LAMP_EXT } from './kit.js';
import { createSnow } from './snow.js';
import { createPipeline } from './pipeline.js';
import { createControls } from './controls.js';
import { detectQuality } from './quality.js';
import { createUI } from './ui.js';
import * as town from './town.js';
import * as railway from './railway.js';
import * as tree from './tree.js';
import * as people from './people.js';
import * as room from './room.js';
import * as fireworks from './fireworks.js';
import * as photos from './photos.js';
import * as observatory from './observatory.js';
import * as invite from './invite.js';
import { createAudio } from './audio.js';
import { createMotion } from './motion.js';

const { lerp, clamp, smooth, GLOBE } = L;
const params = new URLSearchParams(location.search), DEMO = params.has('demo');
const DATA = JSON.parse(document.getElementById('data').textContent);
const quality = detectQuality(params);
const canvas = document.getElementById('c');

async function boot() {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: DEMO });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping; renderer.autoClear = false; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.info.autoReset = false;
  const kit = createKit(renderer), pipe = createPipeline(renderer, kit, quality), snow = createSnow(renderer, kit, quality);
  const townScene = new THREE.Scene(), obsScene = new THREE.Scene(), roomScene = new THREE.Scene(), globeGroup = new THREE.Group(); globeGroup.matrixAutoUpdate = false; roomScene.add(globeGroup);
  const cam = new THREE.PerspectiveCamera(37, 16 / 9, 4, 2600); cam.layers.enable(1); // слой 1 — видно камере, но не карте отражений

  // ---------- свет внутри шара ----------
  const fwLights = [];
  function innerLights(scene, moonI) {
    const hemi = new THREE.HemisphereLight(0x5f86d0, 0x1c2438, 0.62), moon = new THREE.DirectionalLight(0x9dbcff, moonI); moon.position.set(-46, 88, -40); moon.castShadow = true; moon.shadow.mapSize.set(quality.shadow, quality.shadow); Object.assign(moon.shadow.camera, { left: -68, right: 68, top: 68, bottom: -68, near: 10, far: 220 }); moon.shadow.bias = -0.0006; moon.shadow.normalBias = 0.12; moon.shadow.radius = 2.5;
    const candle = new THREE.DirectionalLight(0xff9a4a, 0.34); candle.position.set(-140, 42, 60); scene.add(hemi, moon, candle);
    const tl = new THREE.PointLight(0xffb064, 0, 46, 1.25); scene.add(tl); const fl = [0, 1, 2, 3].map(() => { const p = new THREE.PointLight(0xffffff, 0, 170, 0.9); scene.add(p); return p; }); fwLights.push(fl); return { hemi, moon, candle, tl };
  }
  townScene.environment = obsScene.environment = kit.env; townScene.environmentIntensity = obsScene.environmentIntensity = 0.35;
  const lt = innerLights(townScene, 1.25), lo = innerLights(obsScene, 1.5); lt.tl.position.set(L.TREE.x, 11, L.TREE.z);
  const globeGlow = new THREE.PointLight(0xffb878, 0, 420, 1.1); globeGlow.position.set(0, 10, 30); roomScene.add(globeGlow);

  const photoSet = await photos.loadPhotos(DATA.photos || [], DATA.config || {});
  const ctx = { THREE, renderer, kit, layout: L, quality, townScene, obsScene, roomScene, globeGroup, config: DATA.config || {}, photos: photoSet, pipe, params };
  const mods = {}; const pick = params.get('mods')?.split(',');
  const bar = document.querySelector('#boot b'), progress = (v) => { if (bar) bar.style.transform = `scaleX(${v.toFixed(3)})`; }; let built = 0;
  for (const [k, m] of Object.entries({ town, railway, tree, people, room, fireworks, photos, observatory })) { if (!pick || pick.includes(k)) mods[k] = m.create(ctx); progress(0.3 * ++built / 8); if (!DEMO) await new Promise((r) => setTimeout(r)); }
  const lampTown = kit.bakeLampMap('town'), lampObs = kit.bakeLampMap('obs'); townScene.add(snow.mesh);

  // ---------- карта высот для оседания снега и столкновений камеры ----------
  function bakeHeight(scene) {
    const N = 512, rt = new THREE.WebGLRenderTarget(N, N, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); const oc = new THREE.OrthographicCamera(-LAMP_EXT, LAMP_EXT, LAMP_EXT, -LAMP_EXT, 1, 200); oc.position.set(0, 120, 0); oc.up.set(0, 0, -1); oc.lookAt(0, 0, 0); oc.updateMatrixWorld();
    const om = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: `varying float vY; void main(){ vec4 p=vec4(position,1.);\n#ifdef USE_INSTANCING\np=instanceMatrix*p;\n#endif\np=modelMatrix*p; vY=p.y; gl_Position=projectionMatrix*viewMatrix*p; }`, fragmentShader: `varying float vY; void main(){ float h=clamp((vY+16.)/144.,0.,.999); gl_FragColor=vec4(floor(h*255.)/255.,fract(h*255.),1.,1.); }` });
    const hidden = []; scene.updateMatrixWorld(true); scene.traverse((o) => { if ((o.isMesh || o.isPoints || o.isLine) && o.visible && (o.userData.noSnow || !o.castShadow && !o.userData.snowy || hasNoSnow(o))) { hidden.push(o); o.visible = false; } });
    scene.overrideMaterial = om; const sh = renderer.shadowMap.enabled; renderer.shadowMap.enabled = false; renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 1); renderer.clear(); renderer.render(scene, oc); const buf = new Uint8Array(N * N * 4); /* высота в двух байтах: такой формат читают все телефоны */ renderer.readRenderTargetPixels(rt, 0, 0, N, N, buf); renderer.setRenderTarget(null); renderer.shadowMap.enabled = sh; scene.overrideMaterial = null; hidden.forEach((o) => { o.visible = true; }); om.dispose(); rt.dispose();
    // строка 0 в буфере — низ кадра (z=+72); перекладываем, чтобы uv = xz/144+.5
    const d = new Float32Array(N * N * 4); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const s = ((N - 1 - j) * N + i) * 4, k = (j * N + i) * 4; d[k] = buf[s + 2] ? (buf[s] + buf[s + 1] / 255) / 255 * 144 - 16 : 0; d[k + 3] = 1; }
    const tex = new THREE.DataTexture(d, N, N, THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true;
    return { tex, at(x, z) { const i = clamp(Math.floor((x / (2 * LAMP_EXT) + 0.5) * N), 0, N - 1), j = clamp(Math.floor((z / (2 * LAMP_EXT) + 0.5) * N), 0, N - 1); return d[(j * N + i) * 4]; } };
  }
  function hasNoSnow(o) { while (o) { if (o.userData.noSnow) return true; o = o.parent; } return false; }

  // ---------- состояние ----------
  const S = { t: 0, dt: 0, time: 0, mode: DEMO ? 'demo' : 'intro', world: 'town', treeLit: 0, clockMin: -8, energy: 0, milk: 0, inside: 0, midnight: 0, cam, fw: { pos: pipe.fwP, col: pipe.fwC, sum: new THREE.Color() }, shakes: [{ t: T.shake, k: 1, swap: T.swap }], tornAt: null, stirs: [], wishes: [], tilt: { x: 0, y: 0 }, T };
  // tornAt — когда оторван корешок; stirs — встряски звёздного неба {t, k}; wishes — касания неба {t, x, y}; tilt — наклон телефона или мышь
  const storyShakes = () => [{ t: T.shake, k: 1, swap: T.swap }];
  const worldAt = (t) => { let w = 'town'; for (const s of S.shakes) if (s.swap && t >= s.swap) w = w === 'town' ? 'obs' : 'town'; return w; };
  const J = {}, Gm = globeGroup.matrix, pivot = new THREE.Matrix4(), pivotI = new THREE.Matrix4(), tp = new THREE.Vector3(), eu = new THREE.Euler(), qu = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), kick = new THREE.Vector3(), prevJ = new THREE.Vector3(), target = new THREE.Vector3();
  pivot.makeTranslation(0, L.SILL_Y, 0); pivotI.makeTranslation(0, -L.SILL_Y, 0);
  const hTown = bakeHeight(townScene), hObs = bakeHeight(obsScene);
  const heightAt = (x, z) => (S.world === 'town' ? hTown : hObs).at(x, z);

  ctx.train = mods.railway; const audio = createAudio(ctx);
  const ui = createUI({ ctx, S, T, onStart: begin, onReplay: replay, onShake: () => { motion.ask(); shake(1); }, onInvite: showInvite, onSound: (on) => audio.setMuted(!on), onAlbum: album });
  const inv = invite.create(ctx, document.getElementById('invite'), { onTear() { S.tornAt = S.t; audio.cue('tear'); navigator.vibrate?.([18, 24, 12, 18, 40]); }, onTick(k) { audio.cue('tearTick', { k }); }, onReveal() { audio.cue('reveal'); } });
  const motion = createMotion({ mobile: quality.mobile, onShake: phoneShake, onReady: () => ui.shakeHint('Потряси телефон') });
  const controls = createControls(canvas, { onShake: (k) => shake(k), onUserInput: () => { ui.touched(); if (tour) { tour = null; controls.set(basePos, baseTgt); ui.setMode('free'); } if (S.mode === 'end') toFree(); }, onTap: (x, y) => { if (S.world === 'obs' && S.camDist < 96 && y > -0.2) wish(x, y); }, heightAt, lookY: () => (S.world === 'obs' ? 31 : 16) });

  // ---------- встряхивание, повтор, режимы ----------
  function shake(k = 1) {
    if (!['free', 'end'].includes(S.mode)) return; const last = S.shakes[S.shakes.length - 1]; if (last && S.t - last.t < 0.9) return; const calm = !last || S.t - last.t > 5;
    if (!calm) k = Math.min(1, k); S.shakes.push({ t: S.t, k, swap: calm && !tour ? S.t + 2.8 : 0 }); if (S.shakes.length > 40) { const w = worldAt(S.t); S.shakes = S.shakes.slice(-6); if (worldAt(S.t) !== w) S.shakes.unshift({ t: -100, k: 0, swap: -99 }); }
    audio.shake(k); navigator.vibrate?.([40, 30, 60]); if (S.mode === 'end') toFree();
  }
  // телефон встряхнули: на первом экране метёт снег, под звёздами осыпается небо, в остальное время — буран
  function phoneShake(k) { if (S.mode === 'intro') audio.cue('slosh', { k }); else if (S.world === 'obs' && S.camDist < 96 && (S.mode === 'end' || S.mode === 'free')) stir(k); else shake(k); }
  function stir(k) { S.stirs = [...S.stirs.slice(-3), { t: S.t, k }]; audio.cue('stir', { k }); navigator.vibrate?.([20, 40, 20]); }
  function wish(x, y) { S.wishes = [...S.wishes.slice(-5), { t: S.t, x, y }]; audio.cue('wish', { x }); }
  function calmSky() { S.tornAt = null; S.stirs = []; S.wishes = []; }
  let begun = false; function begin() { if (begun) return; begun = true; audio.unlock(); motion.ask().then(() => { begun = false; start(); }); } // iPhone: сначала окно согласия на датчики, потом сюжет
  { let px = null; const drop = () => { px = null; }; // первый экран: шар можно тряхнуть пальцем или мышью
    canvas.addEventListener('pointerdown', (e) => { if (S.mode === 'intro') px = { x: e.clientX, y: e.clientY, t: e.timeStamp }; }); addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
    addEventListener('pointermove', (e) => { if (!px || S.mode !== 'intro') return; const dt = e.timeStamp - px.t; if (dt < 4) return; motion.fling(e.clientX - px.x, e.clientY - px.y, dt); px = { x: e.clientX, y: e.clientY, t: e.timeStamp }; });
    canvas.addEventListener('click', () => { if (S.mode !== 'intro') return; audio.unlock(); motion.bump(0.7); audio.cue('slosh', { k: 0.45 }); if (motion.needsAsk) motion.ask().then(() => setTimeout(() => { if (!motion.live) ui.shakeHint(''); }, 700)); }); }
  function start() { S.mode = 'play'; S.t = 0; calmSky(); S.shakes = storyShakes(); snowClock = 0; if (replayed) { snow.reset(); prevJ.set(0, 0, 0); } tour = null; controls.enabled = false; audio.start(0); ui.setMode('play'); }
  function replay() { cut(() => { audio.stop(); replayed = true; start(); }); }
  let replayed = false;
  // смена сцены через короткое затемнение
  let cutAt = 0, cutFn = null; function cut(fn) { if (cutFn) return; cutFn = fn; cutAt = performance.now(); controls.enabled = false; }
  function cutUpdate(now) { if (!cutAt) return; const a = (now - cutAt) / 1000; if (cutFn) { S.fade = 1 - smooth(0, 0.24, a); if (a >= 0.24) { const f = cutFn; cutFn = null; cutAt = now; S.fade = 0; f(); } } else { S.fade = smooth(0, 0.5, a); if (a >= 0.5) { cutAt = 0; S.fade = 1; } } }
  function toEnd() { S.mode = 'end'; controls.set(cam.position, target); controls.enabled = true; ui.setMode('end'); }
  function toFree() { S.mode = 'free'; controls.set(basePos, baseTgt); controls.enabled = true; ui.setMode('free'); }
  function showInvite() { // снова показать приглашение: конец сюжета с момента входа в мир обсерватории
    if (S.mode === 'play') return; cut(() => { calmSky(); S.shakes = storyShakes(); S.t = T.enter2 - 1.2; snow.reset(); snowClock = 0; prevJ.set(0, 0, 0); stepSnow(Math.round(S.t * 60)); // снег — как в сюжете к этому моменту
      S.mode = 'play'; tour = null; controls.enabled = false; audio.stop(); audio.start(S.t); ui.setMode('play'); });
  }
  // экскурсия по фотографиям: камера сама облетает баннеры
  let tour = null;
  function album() { if (S.mode === 'end') toFree(); if (S.mode !== 'free') return; const views = (mods.photos?.views?.() || []); if (!views.length || cutFn) return; const pend = S.shakes.find((s) => s.swap > S.t); // смена мира уже назначена — вторую не добавляем
    if (pend && S.world === 'obs') tour = { views, i: -1, t0: pend.swap + 1.8, from: null }; else if (pend) { pend.swap = 0; tour = { views, i: -1, t0: S.t, from: null }; } else if (S.world !== 'town') { S.shakes.push({ t: S.t, k: 1, swap: S.t + 2.6 }); audio.shake(1); tour = { views, i: -1, t0: S.t + 4.6, from: null }; } else tour = { views, i: -1, t0: S.t, from: null }; ui.setMode('tour'); }
  const tourA = new THREE.Vector3(), tourB = new THREE.Vector3();
  const overTree = (a, b) => { const x = b.x - a.x, z = b.z - a.z, k = clamp(((L.TREE.x - a.x) * x + (L.TREE.z - a.z) * z) / Math.max(x * x + z * z, 0.01)); return Math.hypot(a.x + x * k - L.TREE.x, a.z + z * k - L.TREE.z) < 9; }; // перелёт задевает ёлку — идём над звездой
  function tourUpdate() {
    const D = 4.4, a = S.t - tour.t0; if (a < 0) return false; const i = Math.floor(a / D); if (i >= tour.views.length) { tour = null; controls.set(cam.position, target); ui.setMode('free'); return false; }
    if (i !== tour.i) { tour.i = i; tour.from = { p: cam.position.clone(), t: target.clone(), f: baseFov }; ui.caption(tour.views[i].caption || ''); }
    const v = tour.views[i], k = smooth(0, 2.0, a - i * D), narrow = Math.max(1, 1.25 / cam.aspect); tourA.copy(v.target).addScaledVector(v.normal, v.dist * narrow); tourA.y += 1.2; tourA.x += Math.sin(a * 0.5) * 0.5; tourB.copy(v.target);
    const lift = Math.sin(k * Math.PI) * Math.max(overTree(tour.from.p, tourA) ? 22 : 0, Math.min(26, tour.from.p.distanceTo(tourA) * 0.35)); cam.position.lerpVectors(tour.from.p, tourA, k); cam.position.y += lift; target.lerpVectors(tour.from.t, tourB, k); cam.lookAt(target); baseFov = lerp(tour.from.f, 48, k); return true;
  }

  // ---------- размер, пропорции кадра ----------
  let scale = 1, baseFov = 37; const wrap = document.getElementById('stage');
  function resize() { const w = wrap.clientWidth || innerWidth, h = wrap.clientHeight || innerHeight; const dpr = Math.min(devicePixelRatio || 1, 2); let k = Math.min(dpr, Math.sqrt(quality.maxPixels / (w * h))); if (S.mode !== 'demo') k *= scale; const W = Math.max(2, Math.round(w * k)), H = Math.max(2, Math.round(h * k)); renderer.setPixelRatio(1); renderer.setSize(W, H, false); pipe.setSize(W, H); cam.aspect = w / h; if (tour) tour.views = mods.photos?.views?.() || tour.views; }
  addEventListener('resize', resize); addEventListener('orientationchange', () => setTimeout(resize, 200));
  function applyFov(f) { // вертикальный экран: держим по горизонтали не меньше ~58% широкого кадра
    baseFov = f; const th = Math.tan(f * Math.PI / 360), h169 = th * 16 / 9, need = h169 * 0.58 / cam.aspect; cam.fov = clamp(2 * Math.atan(Math.max(th, Math.min(need, 0.95))) * 180 / Math.PI, 20, 92); cam.updateProjectionMatrix();
  }

  // ---------- кадр ----------
  let snowClock = 0; const flameLean = new THREE.Vector2(); const fwd = new THREE.Vector3();
  const liveEnergy = () => (S.mode === 'demo' ? 0 : motion.energy * ({ intro: 1.3, play: 0.6, end: 0.4 }[S.mode] ?? 0.6)); // вклад телефона в руке
  function stepSnow(upTo) { while (snow.step < upTo) { const ts = snowClock + 1 / 60; snowClock = ts; const w = worldAt(ts), swapped = w !== worldAt(ts - 1 / 60); snow.setHeight(w === 'town' ? hTown.tex : hObs.tex); jolt(ts, S.shakes, J); kick.set((J.x - prevJ.x) * -26, (J.y - prevJ.y) * -14, (J.z - prevJ.z) * -26).clampLength(0, 60); if (S.mode !== 'demo') { const m = cam.matrixWorld.elements, p = motion.push; kick.x += m[0] * p.x + m[4] * p.y * 0.6; kick.y += m[1] * p.x + m[5] * p.y * 0.6; kick.z += m[2] * p.x + m[6] * p.y * 0.6; } prevJ.set(J.x, J.y, J.z); snow.advance(Math.max(shakeEnergy(ts, S.shakes), liveEnergy()), kick, swapped ? 0.9 : 0); } }
  function evaluate(t, dt) {
    S.t = t; S.dt = dt; S.time = t; S.world = worldAt(t); S.treeLit = S.mode === 'free' || S.mode === 'end' ? 1 : treeLit(t); S.clockMin = clockMinutes(t); S.energy = shakeEnergy(t, S.shakes); S.milk = milkAt(t, S.shakes); S.midnight = t - T.midnight;
    const live = liveEnergy(); if (live > 0) { S.energy = Math.max(S.energy, live); if (S.mode === 'intro') S.milk = 0.34 * smooth(0.45, 1.1, live); } if (S.mode === 'demo') { S.tornAt = t >= T.tear ? T.tear : null; S.tilt.x = S.tilt.y = 0; } else { S.tilt.x = motion.x; S.tilt.y = motion.y; }
    jolt(t, S.shakes, J); tp.set(J.x, J.y, J.z); if (S.mode !== 'demo') { tp.x += motion.off.x; tp.y += Math.abs(motion.off.y) * 0.5; } qu.setFromEuler(eu.set(J.rx, J.ry, J.rz)); Gm.compose(tp, qu, one).premultiply(pivot).multiply(pivotI); globeGroup.matrixWorldNeedsUpdate = true;
    // пламя: дыхание и редкие вздрагивания
    const n = (a, b) => Math.sin(t * a + b); S.flameI = 1 + 0.07 * n(9.1, 0) * n(5.3, 1) + 0.05 * n(17.7, 2) + 0.08 * Math.max(0, n(1.3, 0.6)) * n(23, 0); flameLean.set(0.10 * n(1.9, 0) + 0.05 * n(6.1, 1), 0.08 * n(2.3, 2)); S.flameLean = flameLean;
  }
  const scenes = { town: townScene, obs: obsScene };
  function draw() {
    const d = cam.position.distanceTo(new THREE.Vector3(GLOBE.cx, GLOBE.cy, GLOBE.cz)); const inside = 1 - smooth(GLOBE.ro - 14, GLOBE.ro + 34, d); S.inside = inside; S.camDist = d;
    for (const p of pipe.fwC) p.setRGB(0, 0, 0);
    mods.fireworks?.update?.(S); // первым: остальные модули читают S.fw.sum этого же кадра
    S.fw.sum.setRGB(0, 0, 0); pipe.fwC.forEach((c, i) => { S.fw.sum.r += c.r; S.fw.sum.g += c.g; S.fw.sum.b += c.b; for (const fl of fwLights) { fl[i].position.set(pipe.fwP[i].x, pipe.fwP[i].y, pipe.fwP[i].z); const mx = Math.max(c.r, c.g, c.b); fl[i].intensity = mx * 26; if (mx > 0) fl[i].color.setRGB(c.r / mx, c.g / mx, c.b / mx); } });
    for (const [k, m] of Object.entries(mods)) if (k !== 'fireworks') m.update?.(S);
    lt.tl.intensity = 70 * S.treeLit * (1 + 0.03 * Math.sin(S.t * 5)); lt.tl.position.y = 4 + 9 * S.treeLit;
    const sc = scenes[S.world], other = S.world === 'town' ? obsScene : townScene; if (snow.mesh.parent !== sc) { other.remove(snow.mesh); sc.add(snow.mesh); } kit.U.uLampMap.value = S.world === 'town' ? lampTown : lampObs;
    const su = snow.mat.uniforms; su.uFwP.value = pipe.fwP; su.uFwC.value = pipe.fwC; su.uWorldH.value = S.world === 'obs' ? 1 : 0; su.tH.value = (S.world === 'town' ? hTown : hObs).tex; su.uTree.value.set(L.TREE.x, 12, L.TREE.z, S.world === 'town' ? S.treeLit * 1.1 : 0); su.uDim.value = lerp(1, 0.8, inside);
    const fs = S.fw.sum; globeGlow.color.setRGB(1 * 0.5 + fs.r * 0.9, 0.72 * 0.5 + fs.g * 0.9, 0.42 * 0.5 + fs.b * 0.9); globeGlow.intensity = 90;
    cam.getWorldDirection(fwd); const focusT = Math.max(4, target.clone().sub(cam.position).dot(fwd)); const focus = lerp(tour ? clamp(focusT, 30, 400) : Math.max(30, d - lerp(6, 18, smooth(150, 290, d))), clamp(focusT, 9, 48), inside), apOut = 2.6 * Math.pow(clamp(focus / 250, 0.12, 1.2), 1.5);
    pipe.render({ cam, inScene: sc, roomScene, snow, globeMatrix: Gm, time: S.t, milk: S.milk, energy: S.energy, swirl: S.swirl || 0, world: S.world === 'obs' ? 1 : 0, clear: S.world === 'obs' ? smooth(T.text - 0.6, T.text + 2.6, S.t) : 0, flameI: S.flameI, flameLean, focus, aperture: S.noDof ? 0 : lerp(apOut, 0.085, smooth(0, 0.85, inside)) * (cam.aspect < 1 ? 0.55 : 1), exposure: lerp(1.0, 1.12, inside), bloom: 0.15, fade: S.fade ?? 1 });
    S.calls = renderer.info.render.calls; S.tris = renderer.info.render.triangles; renderer.info.reset();
  }
  const GC = new THREE.Vector3(0, 2, 0);
  function swirlAt(t) { let a = 0; for (const s of S.shakes) { const x = t - s.t; if (x > 0) a += s.k * 1.9 * 1.7 * (1 - Math.exp(-x / 1.7)); } return a; }

  function storyCamera(t) { const f = cameraAt(t, cam.position, target); const nar = clamp((1.15 - cam.aspect) / 0.6), dC = cam.position.length(); if (nar > 0) { const k = nar * smooth(95, 210, dC); target.lerp(GC, 0.8 * k); cam.position.sub(GC).multiplyScalar(1 + 0.13 * k).add(GC); }
    const z = mods.photos?.adjustCamera?.(t, cam, target) ?? 1; cam.up.set(0, 1, 0); cam.lookAt(target); applyFov(f * z); /* z < 1 на вертикальном экране: фото крупнее */ }

  // взгляд следует за наклоном телефона (или мышью): снаружи обходим шар, внутри чуть поворачиваем голову
  const basePos = new THREE.Vector3(), baseTgt = new THREE.Vector3(), axR = new THREE.Vector3(), axU = new THREE.Vector3(); let look = 0;
  function parallax(dt) {
    basePos.copy(cam.position); baseTgt.copy(target); const out = smooth(78, 120, cam.position.distanceTo(tourB.set(GLOBE.cx, GLOBE.cy, GLOBE.cz))), t = S.t, want = S.mode === 'intro' || S.mode === 'end' ? 1 : S.mode === 'play' ? lerp(0.35, 1, smooth(T.text, T.ticket, t)) : tour ? 0 : 0.5 * (1 - out); look += (want - look) * (1 - Math.exp(-dt * 2.5));
    const x = S.tilt.x * look, y = S.tilt.y * look; if (Math.abs(x) + Math.abs(y) < 1e-4) return; const L = target.distanceTo(cam.position), nar = Math.min(1, 0.55 + 0.45 * cam.aspect); axR.setFromMatrixColumn(cam.matrixWorld, 0); axU.set(0, 1, 0);
    const walk = S.mode === 'free' ? 0 : 1; cam.position.addScaledVector(axR, x * walk * lerp(1.3, 34, out)).addScaledVector(axU, y * walk * lerp(0.6, 13, out)); target.addScaledVector(axR, x * L * 0.05 * nar * (1 - out)).addScaledVector(axU, y * L * 0.045 * (1 - out)); cam.lookAt(target); cam.updateMatrixWorld();
  }

  // детерминированный кадр: всё — функция t, снег пересчитывается с нуля при шаге назад
  function renderAt(t) {
    S.mode = 'demo'; S.shakes = storyShakes(); S.swirl = swirlAt(t); const n = Math.round(t * 60);
    if (snow.step > n || !renderAt.ok) { snow.reset(); snowClock = 0; prevJ.set(0, 0, 0); renderAt.ok = true; }
    evaluate(t, 1 / 60); stepSnow(n); evaluate(t, 1 / 60); storyCamera(t); draw(); ui.update(S); inv.update(S);
  }
  const raf = () => new Promise((r) => setTimeout(r, 0));
  const paint = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r))), px = new Uint8Array(4);
  function settle() { const gl = renderer.getContext(); renderer.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } // дождаться видеокарты
  function relight() { for (const s of [townScene, obsScene, roomScene]) s.traverse((o) => { if (o.isLight && o.castShadow) o.shadow.needsUpdate = true; }); }
  function portions(list, n) { // прячем предметы и возвращаем функции, которые открывают их по n штук
    const a = []; for (const s of list) s.traverse((o) => { if (o.isMesh || o.isPoints || o.isLine || o.isSprite) { a.push([o, o.layers.mask, o.frustumCulled]); o.layers.mask = 0; } });
    return Array.from({ length: Math.ceil(a.length / n) }, (_, i) => () => { if (i) for (const [o, , f] of a.slice((i - 1) * n, i * n)) o.frustumCulled = f; for (const [o, m] of a.slice(i * n, (i + 1) * n)) { o.layers.mask = m; o.frustumCulled = false; } if (i === Math.ceil(a.length / n) - 1) for (const [o, , f] of a.slice(i * n)) setTimeout(() => { o.frustumCulled = f; }); relight(); });
  }
  let obsGo = null, warmQueue = []; function warm(t) { const { mode, t: t0, tornAt } = S, { x, y } = S.tilt; S.mode = 'demo'; evaluate(t, 0); storyCamera(t); draw(); Object.assign(S, { mode, t: t0, tornAt }); S.tilt.x = x; S.tilt.y = y; } // скрытый кадр: чтобы в сюжете ничего не собиралось на ходу

  resize(); evaluate(0, 0); storyCamera(0); for (const m of Object.values(mods)) m.update?.(S);
  // Шейдеры при первом открытии собираются долго. Город и комнату собираем параллельно под заставкой, обсерваторию — в фоне, пока открыт экран «Начать».
  renderer.debug.checkShaderErrors = params.has('dbg'); townScene.add(snow.mesh);
  const fx = new THREE.Scene(), plane = new THREE.PlaneGeometry(2, 2); for (const m of [...Object.values(pipe.mats), snow.sim]) fx.add(new THREE.Mesh(plane, m));
  const obsReady = (DEMO ? Promise.resolve() : new Promise((r) => { obsGo = r; })).then(() => renderer.compileAsync(obsScene, cam)), rise = (t) => () => warm(t);
  { let done = false; const all = Promise.all([fx, townScene, roomScene].map((s) => renderer.compileAsync(s, cam))).then(() => { done = true; }); while (!done) { const p = renderer.info.programs; progress(0.3 + 0.35 * p.filter((x) => x.isReady()).length / p.length); await Promise.race([all, new Promise((r) => setTimeout(r, 60))]); } }
  { // первая отрисовка каждого материала тоже стоит времени: показываем предметы порциями, чтобы заставка не замирала
    pipe.setSize(128, 72); const q = portions([townScene, roomScene], 2); let t0 = performance.now();
    for (let i = 0; i < q.length; i++) { q[i](); draw(); settle(); if (performance.now() - t0 > 40) { progress(0.65 + 0.33 * (i + 1) / q.length); await paint(); t0 = performance.now(); } } resize(); }
  pipe.bakeEnv(roomScene); rise(10.6)();
  if (DEMO) { await obsReady; rise(21)(); rise(27)(); } else obsReady.then(() => { const w = portions([obsScene], 2); warmQueue = [...w.map((show, i) => () => { const v = S.world; show(); S.world = 'obs'; draw(); S.world = v; }), rise(21), rise(27)]; });
  evaluate(0, 0); storyCamera(0); relight(); draw(); settle(); progress(1);

  window.bench = {
    duration: T.story, total: T.total, ready: Promise.resolve(true),
    async seek(t) { paused = true; renderAt(clamp(+t || 0, 0, T.total)); renderer.getContext().finish(); await raf(); return t; },
    // отладка: произвольная камера в момент t (мир: 'town'|'obs')
    async look(p, tg, fov = 50, t = 11, o = {}) { paused = true; S.mode = 'demo'; S.shakes = storyShakes(); if (snow.step > Math.round(t * 60) || !renderAt.ok) { snow.reset(); snowClock = 0; renderAt.ok = true; } if (!o.noSnow) stepSnow(Math.round(t * 60)); evaluate(t, 1 / 60); S.swirl = swirlAt(t); if (o.world) S.world = o.world; if (o.milk !== undefined) S.milk = o.milk; S.noDof = o.noDof ?? true; cam.position.set(...p); target.set(...tg); cam.lookAt(target); baseFov = fov; cam.fov = fov; cam.updateProjectionMatrix(); draw(); S.noDof = false; renderer.getContext().finish(); await raf(); },
    stats: () => ({ fps, scale, mode: S.mode, t: S.t, quality: quality.name, size: pipe.size, world: S.world, cam: cam.position.toArray(), shakes: S.shakes.length }), S, THREE,
    programs: () => renderer.info.programs.map((p) => ({ name: p.type || p.name, key: p.cacheKey })),
    count() { draw(); return { calls: S.calls, tris: S.tris }; },
  };

  // ---------- живой цикл ----------
  let paused = false, last = performance.now(), fps = 60, slow = 0, fast = 0, raised = 0, frames = 0, ms = 16, msWas = 0, was = 1, probe = 0, cap = 0; const demoAuto = DEMO && !params.has('hold'); if (demoAuto) S.t = 0;
  const DEMO_CUES = [[T.tear, 'tear'], [T.tear + 0.62, 'reveal']]; // в ?demo билет рвётся сам, его колбэки молчат
  function loop(now) {
    requestAnimationFrame(loop); if (paused || document.hidden) { last = now; return; } const raw = (now - last) / 1000; last = now; const dt = Math.min(0.1, raw); if (raw > 0 && raw < 0.5) fps += (1 / raw - fps) * 0.06;
    cutUpdate(now); motion.update(dt); if (warmQueue.length) warmQueue.shift()(); if (S.mode === 'demo') { const t = Math.min(T.total, S.t + (demoAuto && frames++ > 2 ? dt : 0)); for (const [at, name] of DEMO_CUES) if (S.t < at && t >= at) audio.cue(name); S.swirl = swirlAt(t); evaluate(t, dt); stepSnow(Math.round(t * 60)); storyCamera(t); if (t >= T.total) toEnd(); }
    else {
      const t = S.mode === 'intro' ? S.t : S.t + dt; intro += dt; accum += dt; let n = 0; while (accum > 1 / 60 && n < 4) { accum -= 1 / 60; n++; } if (accum > 0.1) accum = 0;
      const ts = S.t; evaluate(t, dt); S.swirl = swirlAt(t); snowClock = S.mode === 'intro' ? 0 : ts; stepSnow(snow.step + n); evaluate(t, dt);
      if (S.mode === 'intro') { evaluateIntro(); } else if (S.mode === 'play') { storyCamera(t); const b = Math.exp(-t * 2.2); if (b > 0.01) { cam.position.x += Math.sin(intro * 0.35) * 5 * b; cam.position.y += Math.sin(intro * 0.5) * 2 * b; } if (t >= T.total) toEnd(); }
      else if (S.mode === 'end' && S.world === 'obs') storyCamera(T.total); // держим последний кадр с приглашением
      else if (tour) { if (!tourUpdate()) freeCam(dt); else applyFov(baseFov); } else freeCam(dt);
      parallax(dt);
    }
    draw(); if (S.mode === 'intro') S.t = 0; ui.update(S); inv.update(S); audio.update(S);
    // авто-качество: держим плавность на слабых устройствах
    if (S.mode !== 'demo' && raw < 0.3) { ms += (raw * 1000 - ms) * 0.1; if (raw > 1 / 44) { slow++; fast = Math.max(0, fast - 2); } else { fast++; slow = Math.max(0, slow - 1); }
      if (probe && --probe === 0 && ms > msWas * 0.93) { scale = was; cap = msWas; slow = 0; resize(); } // меньше пикселей не помогло (частоту ограничил сам телефон) — возвращаем резкость
      const low = quality.mobile ? 0.62 : 0.5; if (!probe && slow > 26 && scale > low && ms > cap * 1.3) { was = scale; msWas = ms; probe = 40; scale = Math.max(low, scale * 0.86); slow = 0; fast = 0; resize(); } else if (fast > 480 && scale < 1 && raised < 2) { raised++; scale = Math.min(1, scale / 0.86); fast = 0; slow = 0; resize(); } }
  }
  let intro = 0, accum = 0; function freeCam(dt) { const r = controls.update(dt, cam); target.copy(r.target); applyFov(r.fov); }
  function evaluateIntro() { // до «Начать» сцена живёт: пламя, снег, поезд; камера чуть дышит
    evaluate(0, 0); S.time = intro; S.t = (intro % 7000) - 7200; const n = (a, b) => Math.sin(intro * a + b); S.flameI = 1 + 0.07 * n(9.1, 0) * n(5.3, 1) + 0.05 * n(17.7, 2); flameLean.set(0.10 * n(1.9, 0) + 0.05 * n(6.1, 1), 0.08 * n(2.3, 2)); storyCamera(0); cam.position.x += n(0.35, 0) * 5; cam.position.y += n(0.5, 0) * 2; cam.lookAt(target);
  }
  if (demoAuto) { const on = () => { if (S.mode !== 'play') audio.start(S.t); removeEventListener('pointerup', on); }; addEventListener('pointerup', on); } // в ?demo браузер разрешает звук только после касания
  if (!DEMO && !quality.mobile) ui.shakeHint('Тряхни шар мышью'); else setTimeout(() => { if (motion.needsAsk) ui.shakeHint('Коснись шара, а потом потряси телефон'); }, 700); // телефон без датчиков промолчит
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); paused = true; ui.lost(); }); canvas.addEventListener('webglcontextrestored', () => location.reload());
  if (DEMO) { canvas.style.transition = 'none'; document.getElementById('boot')?.remove(); } ui.setMode(DEMO ? 'demo' : 'intro'); document.documentElement.classList.add('ready'); setTimeout(() => obsGo?.(), 400); requestAnimationFrame((n) => { last = n; loop(n); });
}
// сначала показываем заставку загрузки, потом собираем сцену
requestAnimationFrame(() => setTimeout(() => boot().catch((e) => { console.error(e); document.documentElement.classList.add('failed'); }), 30));
