// Общий набор: материалы с тёплым светом фонарей (lampMap), снежными шапками и искрами, сборщик геометрии, ореолы.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GROUND_R } from './layout.js';

export const LAMP_EXT = 72; // lampMap покрывает квадрат [-72..72] по x и z

export function createKit(renderer) {
  const U = {
    uLampMap: { value: null }, uLampGain: { value: 1 }, uTime: { value: 0 },
    uFogCol: { value: new THREE.Color(0.035, 0.06, 0.13) }, uFogD: { value: 0 }, // туман включается внутри шара
    uSpark: { value: 1 }, uCamW: { value: new THREE.Vector3() },
  };

  // ---------- материал ----------
  // opts: color, roughness, metalness, vertexColors(true), snow (0..1 — снежная шапка на гранях, смотрящих вверх),
  //       isSnow (сам материал — снег: искры, мягкое рассеяние), lamp (множитель тёплого света), emissive, map, side, bump (сила мелкого шума цвета)
  function mat(opts = {}) {
    const { snow = 0, isSnow = false, lamp = 1, grain = 0.12, ...rest } = opts;
    const m = new THREE.MeshStandardMaterial({ roughness: isSnow ? 0.85 : 0.8, metalness: 0, vertexColors: true, ...rest });
    if (isSnow && !opts.color) m.color.setRGB(0.86, 0.9, 0.97);
    patch(m, { snow, isSnow, lamp, grain });
    return m;
  }
  function patch(m, { snow = 0, isSnow = false, lamp = 1, grain = 0 } = {}) {
    const prev = m.onBeforeCompile, k = new THREE.Vector3(snow, lamp, grain);
    m.onBeforeCompile = (s, r) => {
      if (prev) prev.call(m, s, r);
      Object.assign(s.uniforms, U, { uK: { value: k } }); // числа — в uniform, чтобы материалы делили одну программу: меньше шейдеров — быстрее первый запуск
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
        .replace('#include <project_vertex>', `#include <project_vertex>
          vec4 _wp = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            _wp = instanceMatrix * _wp;
          #endif
          vWPos = (modelMatrix * _wp).xyz;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vWPos;
        uniform sampler2D uLampMap; uniform float uLampGain, uTime, uFogD, uSpark; uniform vec3 uFogCol, uCamW, uK;
        float kh13(vec3 p){ p=fract(p*0.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
        float kn3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
          return mix(mix(mix(kh13(i),kh13(i+vec3(1,0,0)),f.x),mix(kh13(i+vec3(0,1,0)),kh13(i+vec3(1,1,0)),f.x),f.y),
                     mix(mix(kh13(i+vec3(0,0,1)),kh13(i+vec3(1,0,1)),f.x),mix(kh13(i+vec3(0,1,1)),kh13(i+vec3(1,1,1)),f.x),f.y),f.z); }
        float kSnowAmt = 0.0;`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          if (uK.z > 0.0) diffuseColor.rgb *= 1.0 + uK.z * 2.0 * (kn3(vWPos*2.3)*0.6 + kn3(vWPos*9.0)*0.4 - 0.5);`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          vec3 kN = inverseTransformDirection(normal, viewMatrix);
          ${isSnow ? '' : `if (uK.x > 0.0) { kSnowAmt = uK.x * smoothstep(0.42, 0.72, kN.y + (kn3(vWPos*1.7)-0.5)*0.35);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.84,0.89,0.97), kSnowAmt); roughnessFactor = mix(roughnessFactor, 0.88, kSnowAmt); metalnessFactor *= 1.0 - kSnowAmt; }`}
          ${isSnow ? 'kSnowAmt = 1.0;' : ''}`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          {
            vec2 luv = vWPos.xz / ${(LAMP_EXT * 2).toFixed(1)} + 0.5; const float e = 1.0/256.0;
            vec3 L0 = texture2D(uLampMap, luv).rgb;
            const vec3 lw = vec3(0.5,0.4,0.1);
            vec2 g = vec2(dot(texture2D(uLampMap, luv+vec2(e,0.)).rgb - texture2D(uLampMap, luv-vec2(e,0.)).rgb, lw),
                          dot(texture2D(uLampMap, luv+vec2(0.,e)).rgb - texture2D(uLampMap, luv-vec2(0.,e)).rgb, lw));
            vec3 ld = normalize(vec3(g.x, 0.10 + 0.25*dot(L0,lw)*0.2, g.y) + vec3(0.,0.02,0.));
            float hf = exp(-max(vWPos.y - 4.0, 0.0) / 6.5);
            float nl = 0.32 + 0.68 * max(dot(kN, ld), 0.0);
            reflectedLight.indirectDiffuse += L0 * (uLampGain * uK.y * hf * nl) * diffuseColor.rgb * (1.0 - metalnessFactor * 0.6);
          }`)
        .replace('#include <opaque_fragment>', `
          if (kSnowAmt > 0.2) { // искры инея
            float dist = length(uCamW - vWPos); vec3 c = floor(vWPos * 5.5); float h = kh13(c);
            vec3 V = normalize(uCamW - vWPos);
            float s = smoothstep(0.965, 1.0, fract(h*17.0 + dot(V, vec3(h*9.0+3.0, fract(h*31.0)*9.0, fract(h*57.0)*9.0-4.0))));
            vec3 fr = fract(vWPos*5.5) - 0.5; s *= smoothstep(0.42, 0.08, length(fr)) * step(0.55, fract(h*91.7)) * smoothstep(90.0, 12.0, dist);
            outgoingLight += s * uSpark * kSnowAmt * (outgoingLight * 5.0 + vec3(0.02,0.03,0.06));
          }
          ${isSnow ? 'if (vWPos.y < 0.6 && dot(vWPos.xz, vWPos.xz) > 3900.0) outgoingLight *= mix(vec3(0.16,0.22,0.36), vec3(1.0), smoothstep(-7.5, 0.6, vWPos.y));' : ''}
          { float fd = length(uCamW - vWPos); float f = 1.0 - exp(-fd * uFogD); f *= mix(1.0, 0.35, smoothstep(0.0, 45.0, vWPos.y)); outgoingLight = mix(outgoingLight, uFogCol, f); }
          #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => `kit:${isSnow}:${prev ? prev.toString().length : 0}`;
    return m;
  }

  // Светящийся материал (окна, лампочки): цвет вершин × intensity; без освещения. Не ставьте яркость > 8.
  function glow(opts = {}) {
    const { intensity = 2.5, ...rest } = opts;
    const m = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, ...rest }); m.color.multiplyScalar(intensity); return m;
  }

  // ---------- сборщик геометрии: копит примитивы, отдаёт по одному мешу на материал ----------
  class Builder {
    constructor() { this.parts = new Map(); }
    // geo — BufferGeometry; m — Matrix4 | {x,y,z,rx,ry,rz,s,sx,sy,sz}; color — hex/Color/функция(x,y,z)->Color для окраски вершин
    add(material, geo, m, color = 0xffffff) {
      let g = geo.index ? geo.toNonIndexed() : geo.clone();
      for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && !(k === 'uv' && material.map)) g.deleteAttribute(k);
      if (!g.attributes.normal) g.computeVertexNormals();
      if (m) g.applyMatrix4(m.isMatrix4 ? m : tr(m));
      const n = g.attributes.position.count, col = new Float32Array(n * 3), c = new THREE.Color();
      if (typeof color === 'function') { const p = g.attributes.position; for (let i = 0; i < n; i++) { c.set(color(p.getX(i), p.getY(i), p.getZ(i))); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; } }
      else { c.set(color); for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; } }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      if (!this.parts.has(material)) this.parts.set(material, []); this.parts.get(material).push(g); return this;
    }
    box(mt, w, h, d, m, c) { return this.add(mt, new THREE.BoxGeometry(w, h, d), m, c); }
    cyl(mt, r0, r1, h, seg, m, c) { return this.add(mt, new THREE.CylinderGeometry(r0, r1, h, seg), m, c); }
    cone(mt, r, h, seg, m, c) { return this.add(mt, new THREE.ConeGeometry(r, h, seg), m, c); }
    sphere(mt, r, m, c, ws = 14, hs = 10) { return this.add(mt, new THREE.SphereGeometry(r, ws, hs), m, c); }
    build(parent, { cast = true, receive = true } = {}) {
      const out = [];
      for (const [mt, arr] of this.parts) { const mesh = new THREE.Mesh(mergeGeometries(arr, false), mt); mesh.castShadow = cast && !mt.isMeshBasicMaterial; mesh.receiveShadow = receive && !mt.isMeshBasicMaterial; parent.add(mesh); out.push(mesh); }
      this.parts.clear(); return out;
    }
  }
  const _q = new THREE.Quaternion(), _e = new THREE.Euler();
  function tr({ x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1, sx = s, sy = s, sz = s }) {
    return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));
  }

  // ---------- тёплый свет на земле и стенах: копим источники, печём в текстуру ----------
  // world: 'town' | 'obs' — у каждой сцены своя карта
  const lights = { town: [], obs: [] }; const maps = {};
  function addLight(x, z, color = 0xffb060, intensity = 1, radius = 9, world = 'town') { lights[world].push({ x, z, c: new THREE.Color(color), i: intensity, r: radius }); }
  function bakeLampMap(world) {
    const N = 512, data = new Uint16Array(N * N * 4), f = new Float32Array(N * N * 3);
    for (const l of lights[world]) {
      const R = l.r * 2.6, x0 = Math.max(0, Math.floor((l.x - R + LAMP_EXT) / (2 * LAMP_EXT) * N)), x1 = Math.min(N - 1, Math.ceil((l.x + R + LAMP_EXT) / (2 * LAMP_EXT) * N));
      const z0 = Math.max(0, Math.floor((l.z - R + LAMP_EXT) / (2 * LAMP_EXT) * N)), z1 = Math.min(N - 1, Math.ceil((l.z + R + LAMP_EXT) / (2 * LAMP_EXT) * N));
      for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
        const dx = (i + 0.5) / N * 2 * LAMP_EXT - LAMP_EXT - l.x, dz = (j + 0.5) / N * 2 * LAMP_EXT - LAMP_EXT - l.z, d2 = (dx * dx + dz * dz) / (l.r * l.r);
        const w = l.i * Math.max(0, 1 / (1 + 4.5 * d2) - 1 / (1 + 4.5 * 6.76)); if (w <= 0) continue; const k = (j * N + i) * 3; f[k] += l.c.r * w; f[k + 1] += l.c.g * w; f[k + 2] += l.c.b * w;
      }
    }
    for (let i = 0; i < N * N; i++) { data[i * 4] = THREE.DataUtils.toHalfFloat(f[i * 3]); data[i * 4 + 1] = THREE.DataUtils.toHalfFloat(f[i * 3 + 1]); data[i * 4 + 2] = THREE.DataUtils.toHalfFloat(f[i * 3 + 2]); data[i * 4 + 3] = 15360; }
    maps[world]?.dispose(); const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; maps[world] = t; return t;
  }

  // ---------- ореолы: мягкие светящиеся точки (фонари, лампочки, свечки) ----------
  // makeHalos([{x,y,z,color,size,i,phase?}], {group}) -> Mesh; size — радиус в метрах; mesh.userData.setIntensity(i, value) меняет яркость одного
  function makeHalos(list, { depthTest = true, soft = 1 } = {}) {
    const n = list.length, geo = new THREE.InstancedBufferGeometry(); const q = new THREE.PlaneGeometry(2, 2); geo.index = q.index; geo.setAttribute('position', q.attributes.position);
    const p = new Float32Array(n * 4), c = new Float32Array(n * 4), col = new THREE.Color();
    list.forEach((h, i) => { p.set([h.x, h.y, h.z, h.size ?? 1], i * 4); col.set(h.color ?? 0xffc070); const k = h.i ?? 1; c.set([col.r * k, col.g * k, col.b * k, h.phase ?? i * 1.7], i * 4); });
    geo.setAttribute('aP', new THREE.InstancedBufferAttribute(p, 4)); const ac = new THREE.InstancedBufferAttribute(c, 4); ac.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aC', ac); geo.instanceCount = n;
    const mt = new THREE.ShaderMaterial({
      uniforms: { uTime: U.uTime, uGain: { value: 1 }, uFlicker: { value: 0.06 } }, depthTest, depthWrite: false, transparent: true, ...ADD,
      vertexShader: `attribute vec4 aP, aC; varying vec2 vq; varying vec3 vc; uniform float uTime,uGain,uFlicker;
        void main(){ vq=position.xy; float fl=1.+uFlicker*sin(uTime*7.+aC.w*13.)*sin(uTime*11.3+aC.w*5.); vc=aC.rgb*uGain*fl; vec4 v=modelViewMatrix*vec4(aP.xyz,1.); float d=-v.z; v.xyz*=1.-min(aP.w*.35,d*.3)/max(d,.01); v.xy+=position.xy*aP.w; gl_Position=projectionMatrix*v; }`,
      fragmentShader: `varying vec2 vq; varying vec3 vc; void main(){ float r=dot(vq,vq); if(r>1.) discard; float a=(1.-r); a=a*a*a*.55+.45*exp(-r*22.)*(1.-r); gl_FragColor=vec4(vc*a,0.); }`,
    });
    const mesh = new THREE.Mesh(geo, mt); mesh.frustumCulled = false; mesh.renderOrder = 20;
    const base = list.map((h) => new THREE.Color(h.color ?? 0xffc070).multiplyScalar(h.i ?? 1));
    mesh.userData.setIntensity = (i, v) => { ac.array[i * 4] = base[i].r * v; ac.array[i * 4 + 1] = base[i].g * v; ac.array[i * 4 + 2] = base[i].b * v; ac.needsUpdate = true; };
    return mesh;
  }

  // ---------- ночное окружение для блеска металла, льда и стёкол города ----------
  const es = new THREE.Scene(), em = new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec3 d; void main(){ vec3 n=normalize(d); vec3 c=mix(vec3(.10,.15,.30),vec3(.03,.05,.13),smoothstep(0.,.8,n.y)); c=mix(vec3(.16,.13,.14),c,smoothstep(-.35,.05,n.y)); c+=vec3(1.5,.75,.28)*smoothstep(.965,.995,dot(n,normalize(vec3(-.8,.12,.45)))); c+=vec3(.9,.5,.2)*pow(max(0.,1.-abs(n.y)*7.),2.)*step(.62,fract(atan(n.z,n.x)*3.2))*.6; c+=vec3(.55,.7,1.)*smoothstep(.97,.999,dot(n,normalize(vec3(-.4,.8,-.35))))*2.; gl_FragColor=vec4(c,1.); }' });
  es.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), em)); const pg = new THREE.PMREMGenerator(renderer), env = pg.fromScene(es, 0.01).texture; pg.dispose();

  return { U, mat, patch, glow, Builder, tr, addLight, bakeLampMap, makeHalos, ADD, GROUND_R, env };
}

// Аддитивное смешивание, не трогающее альфу (важно: альфа буфера = покрытие для стекла)
export const ADD = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, blendEquation: THREE.AddEquation };
