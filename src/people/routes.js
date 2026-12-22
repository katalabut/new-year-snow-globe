// Маршруты и площадки: координаты города (м). Согласованы с LOTS, фонарями, киосками fair.js (r≈12 от ёлки), каруселью (-3.3, 6.25), стойками фото.
import { POND, TREE, smooth, clamp } from '../layout.js';
import { ground as groundHeight } from './ground.js';
import { closedPath, curvePath } from './pose.js';

export const ICE_Y = POND.y;
export function rinkPaths() {
  const px = POND.x, pz = POND.z, y = ICE_Y;
  return {
    lane: curvePath((a) => [px + 10.35 * Math.cos(a) + 0.35 * Math.cos(2 * a), pz - 7.75 * Math.sin(a) - 0.25 * Math.sin(3 * a)], { y }), // большая дорожка против часовой
    eight: curvePath((a) => [px - 3.7 + 4.0 * Math.sin(a), pz + 0.9 - 2.05 * Math.sin(2 * a)], { y }), // восьмёрка
    penguin: curvePath((a) => [px + 4.4 + 1.9 * Math.cos(a), pz - 3.1 - 0.95 * Math.sin(a)], { y }),
    family: curvePath((a) => [px - 1.6 + 2.5 * Math.cos(a), pz - 3.75 + 0.95 * Math.sin(a)], { y }),
  };
}
export const SPIN = { x: POND.x + 4.2, z: POND.z + 0.9, r: 1.05 }; // фигуристка: круг радиуса r и вращение

// горка: вершина, направление спуска, длина
export const HILL = (() => { const dx = -0.809, dz = -0.588; return { x: -15.5, z: 41.5, dx, dz, len: 12.5, h: 3.1 }; })();
export function hillBump(x, z) { const s = (x - HILL.x) * HILL.dx + (z - HILL.z) * HILL.dz, w = -(x - HILL.x) * HILL.dz + (z - HILL.z) * HILL.dx; const f = s < 0 ? 1 - smooth(-0.6, -5.2, s) : 1 - Math.pow(smooth(-2.2, HILL.len - 0.5, s), 0.86); const W = 3.1 + 1.0 * clamp(s / 10), g = 1 - smooth(0.32, 1.35, Math.abs(w) / W / 1.15); return HILL.h * f * g; }
export const hillY = (x, z) => groundHeight(x, z) + hillBump(x, z) + 0.05;

const polar = (a, r) => [TREE.x + Math.cos(a) * r, TREE.z + Math.sin(a) * r];
export function townPaths() {
  const ring = []; for (let i = 0; i <= 9; i++) ring.push(polar(3.72 + i * 0.335, 8.24)); ring.push(polar(6.94, 9.1)); for (let i = 9; i >= 0; i--) ring.push(polar(3.72 + i * 0.335, 9.38)); ring.push(polar(3.58, 9.0));
  return {
    // сани: по накатанной колее (SLED в town-props.js) вокруг западной поляны, между сугробами и голым деревом
    sleigh: closedPath([[-16.9, -5.0], [-17.3, -2.7], [-18.8, -1.9], [-20.2, -3.4], [-20.35, -7], [-20.3, -11], [-20.5, -15], [-20.9, -18.4], [-20.0, -21.6], [-17.2, -23.6], [-12, -24.0], [-7, -23.8], [-4.4, -22.4], [-4.6, -20.4], [-7.2, -19.5], [-10.6, -18.9], [-13.6, -17.2], [-15.9, -13.8], [-16.8, -9.4]]),
    west: closedPath([[-25.4, -5.0], [-26.7, -6.8], [-27.1, -9.4], [-26.8, -11.8], [-25.7, -13.1], [-24.85, -12.0], [-25.0, -9], [-24.6, -6.5], [-24.6, -5.4]]),
    north: closedPath([[-2.6, -28.4], [2, -28.75], [7, -28.95], [12.0, -28.3], [13.2, -27.6], [12, -27.0], [7, -27.2], [2, -27.1], [-2.4, -27.1], [-3.2, -27.7]]),
    south: closedPath([[3.4, 14.4], [3.5, 20], [3.0, 25.4], [2.3, 27.7], [1.3, 27.5], [1.2, 25.4], [1.8, 20], [1.75, 14.6], [2.5, 13.3]]),
    bank: closedPath([[-24, 28.0], [-19, 28.8], [-14, 28.9], [-8, 27.2], [-3.4, 25.0], [-1.5, 22.9], [-0.5, 21.9], [0.1, 22.8], [-2.4, 26.5], [-7.6, 28.7], [-13.6, 30.2], [-19.4, 30.1], [-24.4, 29.3], [-25.2, 28.6]]),
    ring: closedPath(ring), dog: curvePath((a) => [-7.6 + 3.0 * Math.cos(a), 34.6 - 2.1 * Math.sin(a) - 0.35 * Math.sin(2 * a)]),
    roll: curvePath((a) => [SPOTS.build[0] + 0.7 + 1.55 * Math.cos(a), SPOTS.build[1] + 2.35 - 0.95 * Math.sin(a)]),
  };
}
export const SPOTS = {
  sleighOff: 0, fallen: { x: POND.x + 0.9, z: POND.z + 3.85, yaw: 0.5 }, novice: { x: POND.x - 12.15, z: POND.z - 0.9, yaw: 1.9 },
  lovers: [-11.1, 1.9, 1.9], family: [-14.35, 1.75, 0.02], violin: [-13.0, -13.3, 0.25], trumpet: [-11.5, -13.9, -0.05], waltz: [-12.8, -10.1], moroz: [-6.5, 0.55, -1.30], build: [-15.9, 32.7], fight: [[-35.4, 8.0], [-30.5, 5.6]],
  pull: { path: 'west', off: 2 }, cat: [-19.4, 0, 0.0, 0.15], bench: [-22.4, 1.25, 0.05], rental: [-27.36, 2.81, 0.72],
  walkers: [
    { path: 'bank', pair: ['MU', 'WP'], v: 0.95, off: 4 }, { path: 'bank', arch: 'WF', v: 0.95, off: 30 }, { path: 'bank', arch: 'MP', v: 0.95, off: 43, opt: true },
    { path: 'west', pair: ['MP', 'WF'], v: 0.95, off: 10, opt: true }, { path: 'north', pair: ['MU', 'WP'], v: 0.9, off: 8 }, { path: 'north', arch: 'WP', v: 0.9, off: 25, opt: true },
    { path: 'ring', pair: ['MU', 'WF'], v: 0.85, off: 3 }, { path: 'ring', arch: 'MP', v: 0.85, off: 26, lat: -0.12 }, { path: 'south', arch: 'MU', v: 0.95, off: 4, opt: true }, { path: 'south', pair: ['MP', 'WP'], v: 0.95, off: 19, opt: true },
  ],
  shoppers: [['WP', -10.45, -3.4, 2.1, 0.95], ['MU', -10.35, -1.9, 2.1, 1.0], ['WF', -5.95, -10.1, 2.6, 0.96], ['KB', -5.0, -9.75, 2.6, 0.64], ['MU', 3.1, -13.5, 2.3, 1.02, true], ['WP', 1.9, 7.5, 1.05, 0.96], ['MP', 1.45, 8.6, 1.05, 0.75, true], ['WF', 9.8, 4.7, 1.55, 0.95, true], ['MP', -7.6, 34.6, 2.4, 1.02]],
};
export const GARLAND = { posts: 11, pd: 1.17, h: 2.55, sag: 0.62, per: 9, a0: 0.22 }; // столбики вокруг катка: число, радиус в долях пруда, высота подвеса, провис, лампочек на пролёт
// неподвижные препятствия для проверки путей: киоски, карусель, ограда ёлки, стойки фото, фонари : [x, z, радиус]
export const OBST = [[-8.88, -3.69, 1.9], [-4.71, -11.93, 1.9], [4.64, -14.89, 1.9], [13.9, -7.78, 1.9], [11.78, 5.18, 1.9], [3.6, 8.88, 1.9], [-3.3, 6.25, 3.5], [3, -3, 7.7], [17.9, -17.3, 0.8], [15.5, 9.6, 0.8], [-26.4, -2.9, 0.8], [-36.6, 1.9, 0.8]];
