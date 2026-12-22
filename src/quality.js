// Уровни качества: ноутбук/ПК — high, слабый ноутбук/планшет — mid, телефон — low. ?q=high|mid|low — вручную.
export function detectQuality(params) {
  const coarse = matchMedia('(pointer: coarse)').matches, small = Math.min(screen.width, screen.height) < 600;
  let q = params.get('q') || (coarse ? (small ? 'low' : 'mid') : 'high');
  const Q = {
    high: { name: 'high', maxPixels: 2.35e6, samples: 4, shadow: 2048, snow: 208, dof: 48, refr: 22, vol: 9, bloom: 6, detail: 1, env: 512 },
    mid: { name: 'mid', maxPixels: 1.6e6, samples: 4, shadow: 1536, snow: 160, dof: 28, refr: 16, vol: 6, bloom: 5, detail: 0.8, env: 384 },
    low: { name: 'low', maxPixels: 1.05e6, samples: 2, shadow: 1024, snow: 128, dof: 18, refr: 12, vol: 5, bloom: 5, detail: 0.6, env: 256 },
  };
  return { ...(Q[q] || Q.high), mobile: coarse };
}
