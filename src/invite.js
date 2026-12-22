// Билет на двоих: тёмно-синяя бумага, золотая фольга, отрывной корешок. Появление и блик — функции S.t, без CSS-анимаций по часам.
import { clamp, smooth, rng } from './layout.js';
import { T } from './timeline.js';

const NS = 'http://www.w3.org/2000/svg', f = (x) => +x.toFixed(2);

// Контур билета с вогнутыми уголками и вырезами у перфорации; i — отступ внутрь (для тонкой рамки), p — место перфорации
function outline(w, h, p, tall, i = 0, r = 11, n = 8) {
  const R = r + i, c = Math.sqrt(R * R - i * i), N = n + i, m = Math.sqrt(N * N - i * i), a = (rr, x, y) => `A${f(rr)} ${f(rr)} 0 0 0 ${f(x)} ${f(y)}`, L = (x, y) => `L${f(x)} ${f(y)}`;
  return `M${f(c)} ${f(i)}` + (tall ? '' : L(p - m, i) + a(N, p + m, i)) + L(w - c, i) + a(R, w - i, c) + (tall ? L(w - i, p - m) + a(N, w - i, p + m) : '') + L(w - i, h - c) + a(R, w - c, h - i)
    + (tall ? '' : L(p + m, h - i) + a(N, p - m, h - i)) + L(c, h - i) + a(R, i, h - c) + (tall ? L(i, p + m) + a(N, i, p - m) : '') + L(i, c) + a(R, c, i) + 'Z';
}

// Гравюра 120×120: купол с раскрытой щелью, телескоп, сосны, Кассиопея
const ENGRAVING = (() => {
  const pine = (x, y, s) => `<path d="M${x} ${y}v${-13 * s}M${x - 7 * s} ${y - 7 * s}q${7 * s} ${-6 * s} ${14 * s} 0M${x - 5.5 * s} ${y - 10.5 * s}q${5.5 * s} ${-5 * s} ${11 * s} 0M${x - 3.6 * s} ${y - 14 * s}q${3.6 * s} ${-4 * s} ${7.2 * s} 0"/>`;
  let ribs = ''; for (const k of [-0.92, -0.72, 0.42, 0.68, 0.9]) ribs += `<path d="M${f(62 + 30 * k)} 88Q${f(62 + 31 * k)} ${f(66 - 6 * Math.abs(k))} ${f(62 + 9 * k)} ${f(58.6 + 1.5 * Math.abs(k))}"/>`;
  let hat = ''; for (let i = 0; i < 9; i++) hat += `<path d="M${79 + i * 1.7} ${66 + i * 2.2}l${f(3.2 + i * 0.35)} ${f(4.2 + i * 0.35)}" opacity=".55"/>`;
  const st = [[14, 22, 1.7], [31, 34, 2.1], [45, 19, 1.8], [62, 30, 2.3], [79, 14, 1.6]], star = ([x, y, s]) => `<path d="M${x} ${f(y - s * 2.1)}L${f(x + s * 0.42)} ${f(y - s * 0.42)}L${f(x + s * 2.1)} ${y}L${f(x + s * 0.42)} ${f(y + s * 0.42)}L${x} ${f(y + s * 2.1)}L${f(x - s * 0.42)} ${f(y + s * 0.42)}L${f(x - s * 2.1)} ${y}L${f(x - s * 0.42)} ${f(y - s * 0.42)}Z" fill="currentColor" stroke="none"/>`;
  return `<g fill="none" stroke="currentColor" stroke-width=".8" stroke-linecap="round" stroke-linejoin="round"><path d="M${st.map((s) => `${s[0]} ${s[1]}`).join('L')}" opacity=".6" stroke-dasharray="2.4 1.7"/>${st.map(star).join('')}
    <path d="M32 88A30 30 0 0 1 92 88"/><path d="M49 87C49 72 51 63 56 57.8M66 88C66 74 65.5 65 63.5 58" stroke-width="1.1"/><path d="M52 80L59.5 62.5L64 64.4L57 81.5Z"/><path d="M54.6 86v-5M58 86v-4"/>${ribs}${hat}<path d="M29 88h66v4H29z"/><path d="M31 92v13h62V92"/><path d="M12 105h96" stroke-width="1.1"/><path d="M0 109.5q22-5.5 44-1.2t44-.6 32 0" opacity=".6"/><path d="M36 96.5h6M46 96.5h6M56 96.5h6M66 96.5h6M76 96.5h6M84 96.5h4M36 101h6M46 101h6M66 101h6M76 101h6M84 101h4" opacity=".8"/><path d="M56 105v-6h6v6"/>
    ${pine(18, 105, 1)}${pine(105, 105, 1.15)}${pine(112, 106, 0.75)}</g>`;
})();

export function create(ctx, root) {
  const c = ctx.config.invite || {}, text = (k, d) => String(c[k] ?? d);
  let url = 'https://www.troodosobservatory.com/book-your-ticket/'; try { const q = new URL(c.url || url); if (/^https?:$/.test(q.protocol)) url = q.href; } catch { /* битый адрес в настройках — остаётся адрес по умолчанию */ }
  const el = document.createElement('section'); el.className = 'tk'; el.setAttribute('aria-label', 'Приглашение');
  el.innerHTML = `<svg class="tk-paper" aria-hidden="true"><defs>
      <linearGradient id="tkBg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1c2a57"/><stop offset=".45" stop-color="#111b3f"/><stop offset="1" stop-color="#0b1230"/></linearGradient>
      <linearGradient id="tkFoil" x1="0" y1="0" x2="1" y2=".6"><stop offset="0" stop-color="#a87330"/><stop offset=".18" stop-color="#f6dda0"/><stop offset=".36" stop-color="#c48c40"/><stop offset=".55" stop-color="#fff0c6"/><stop offset=".74" stop-color="#b87d34"/><stop offset="1" stop-color="#f0cf8a"/></linearGradient>
      <radialGradient id="tkGlow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#5a78c8" stop-opacity=".34"/><stop offset="1" stop-color="#5a78c8" stop-opacity="0"/></radialGradient><clipPath id="tkClip"><path/></clipPath></defs>
      <path class="p-bg" fill="url(#tkBg)"/><g clip-path="url(#tkClip)"><circle class="p-glow" fill="url(#tkGlow)"/><g class="p-trails" fill="none" stroke="#f3cf8a" stroke-width=".7"></g><g class="p-stars" fill="#fff3dc"></g></g>
      <path class="p-edge" fill="none" stroke="url(#tkFoil)" stroke-width="1.6"/><path class="p-in" fill="none" stroke="url(#tkFoil)" stroke-width=".8" opacity=".75"/><path class="p-perf" fill="none" stroke="#f3cf8a" stroke-width="2.6" stroke-linecap="round" stroke-dasharray=".1 7.2" opacity=".55"/></svg>
    <svg class="tk-art" viewBox="0 0 120 120" aria-hidden="true">${ENGRAVING}</svg>
    <div class="tk-main"><p class="tk-eye">Приглашение</p><h2></h2><p class="tk-place"></p><p class="tk-where"></p><p class="tk-note"></p></div>
    <div class="tk-stub"><p class="tk-seat"><span>ряд</span> <b>рядом с тобой</b></p><p class="tk-seat tk-n"><span>мест</span> <b>2</b></p><a class="tk-btn" target="_blank" rel="noopener"></a><p class="tk-host"></p></div>
    <div class="tk-shine" aria-hidden="true"><i></i></div>
    <button class="tk-x" type="button" aria-label="Свернуть приглашение"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg></button>`;
  root.append(el); const $ = (s) => el.querySelector(s), btn = $('.tk-btn'), shine = $('.tk-shine'), beam = $('.tk-shine i'), h2 = $('h2');
  h2.textContent = text('ticketTitle', 'Билет на двоих'); $('.tk-place').textContent = text('place', 'Обсерватория Троодоса'); $('.tk-where').textContent = text('where', ''); $('.tk-note').textContent = text('note', '');
  btn.href = url; btn.textContent = text('button', 'Выбрать вечер'); btn.setAttribute('aria-label', `${btn.textContent} — сайт обсерватории, откроется в новой вкладке`); $('.tk-host').textContent = new URL(url).host.replace(/^www\./, '');

  // ---------- размещение: над кнопками, ниже пары на площадке ----------
  const S1 = (n, a) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); return e; }; let w = 0, h = 0, travel = 0;
  function layout() {
    const stage = document.getElementById('stage'), W = stage?.clientWidth || innerWidth, H = stage?.clientHeight || innerHeight, hud = document.querySelector('.hud'), hr = hud?.getBoundingClientRect(), hudTop = hr && hr.height ? clamp(H - hr.top, 40, H * 0.4) : 64;
    const kind = W > H && H < 520 ? 'strip' : W > 640 ? 'wide' : 'tall', bottom = hudTop + (kind === 'strip' ? 7 : kind === 'tall' ? 9 : 12), room = H * (kind === 'strip' ? 0.368 : kind === 'wide' ? 0.352 : 0.424) - bottom; // выше начинается площадка с парой
    root.style.setProperty('--tb', `${Math.round(bottom)}px`); root.style.setProperty('--tw', `${W}px`);
    const wide = clamp(Math.min(room, (W - 32) / 3.5), 150, 272); root.style.setProperty('--th', `${Math.round(kind === 'strip' ? clamp(room, 72, 92) : wide)}px`);
    // если текст длинный или экран низкий — убираем второстепенное по шагам
    for (const d of ['', 'd1', 'd2', 'd3', 'd4']) { el.className = `tk ${kind} ${d}`; oneLine(kind); if (kind === 'tall' ? el.offsetHeight <= room + 2 : fits()) break; }
    w = el.offsetWidth; h = el.offsetHeight; draw(kind);
  }
  // длинный заголовок: ужимаем до одной строки, не вышло — две строки помельче
  function oneLine(kind) { for (const k of [1, 0.92, 0.84, 0.76, 0.68, 0.6]) { el.style.setProperty('--k', k); if (kind === 'strip' ? h2.scrollWidth <= h2.clientWidth + 1 : h2.offsetHeight < 1.6 * parseFloat(getComputedStyle(h2).fontSize)) return; } el.style.setProperty('--k', kind === 'strip' ? 0.7 : 0.78); }
  // помещаются ли обе половины: меряем только offset*, поворот билета на замер не влияет
  function fits() { return [$('.tk-main'), $('.tk-stub')].every((m) => { let lo = 1e9, hi = -1e9; for (const e of m.children) if (e.offsetHeight) { lo = Math.min(lo, e.offsetTop); hi = Math.max(hi, e.offsetTop + e.offsetHeight); } return hi - lo <= el.offsetHeight - 22 && m.scrollWidth <= m.clientWidth + 1; }); }
  function draw(kind) {
    const tall = kind === 'tall', stub = $('.tk-stub'), p = tall ? stub.offsetTop : stub.offsetLeft, svg = $('.tk-paper'), r = kind === 'strip' ? 8 : 11, n = kind === 'strip' ? 6 : 8, d = outline(w, h, p, tall, 0, r, n); svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    for (const s of ['.p-bg', '.p-edge', '#tkClip path']) $(s).setAttribute('d', d); $('.p-in').setAttribute('d', outline(w, h, p, tall, 5, r, n)); $('.p-perf').setAttribute('d', tall ? `M${n + 12} ${p}H${w - n - 8}` : `M${p} ${n + 11}V${h - n - 7}`); shine.style.clipPath = `path('${d}')`;
    // звёздные треки — дуги вокруг полюса, мелкие звёзды: рисунок постоянный
    const R = rng(2027), cx = tall ? w * 0.86 : w * 0.62, cy = tall ? h * 0.1 : -h * 0.18, tr = $('.p-trails'), st = $('.p-stars'); tr.replaceChildren(); st.replaceChildren(); $('.p-glow').setAttribute('cx', cx); $('.p-glow').setAttribute('cy', cy); $('.p-glow').setAttribute('r', Math.max(w, h) * 0.62);
    for (let i = 0; i < 30; i++) { const q = 16 + i * Math.max(w, h) * 0.026, L = q * Math.PI * 2, a = 0.05 + R() * 0.13; tr.append(S1('circle', { cx: f(cx), cy: f(cy), r: f(q), opacity: f(0.07 + R() * 0.12), 'stroke-dasharray': `${f(L * a)} ${f(L * (0.08 + R() * 0.2))}`, 'stroke-dashoffset': f(L * R()) })); }
    for (let i = 0; i < 70; i++) st.append(S1('circle', { cx: f(R() * w), cy: f(R() * h), r: f(0.35 + R() * R() * 0.9), opacity: f(0.12 + R() * 0.4) }));
    travel = w + h * 1.2; last = '';
  }

  // ---------- поведение ----------
  let closed = false, v = 0, freeAt = -1, last = '', shown = false; const close = () => { closed = true; if (el.contains(document.activeElement)) document.activeElement.blur(); };
  $('.tk-x').addEventListener('click', close); addEventListener('keydown', (e) => { if (e.key === 'Escape' && shown) close(); });
  let raf = 0; const relayout = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(layout); }; addEventListener('resize', relayout); addEventListener('orientationchange', () => setTimeout(layout, 260)); layout();
  function update(S) {
    const t = S.t, live = S.mode !== 'demo'; if (t < T.ticket && (S.mode === 'play' || !live)) closed = false; // новый показ эпилога снова раскрывает билет
    if (S.mode !== 'free') freeAt = -1; else if (freeAt < 0) freeAt = t; const away = S.mode === 'free' && (S.camDist > 96 || t - freeAt > 8); // снаружи шара билет не заслоняет сцену
    const on = S.world === 'obs' && S.mode !== 'intro' && t >= T.ticket && !away, k = clamp((t - T.ticket) / 1.35), goal = on && !(closed && live) ? (S.mode === 'end' || S.mode === 'free' ? 1 : k) : 0;
    if (!live || (S.mode === 'play' && t < T.ticket)) v = goal; else v += clamp(goal - v, -(S.dt || 0.016) / 0.32, (S.dt || 0.016) / 0.5);
    const vis = v > 0.001; if (vis !== shown) { shown = vis; if (vis) layout(); el.classList.toggle('on', vis); el.inert = !vis; } if (!vis) return; el.classList.toggle('on', true);
    const e = 1 - Math.pow(1 - v, 3), ph = t < T.ticket + 1.1 ? -1 : ((t - T.ticket - 1.1) % 9) / 1.7, fade = S.fade ?? 1, key = `${fade.toFixed(2)}|${v.toFixed(3)}|${ph < 1 ? ph.toFixed(3) : 1}`; if (key === last) return; last = key;
    el.style.opacity = f(smooth(0, 0.55, v) * fade); el.style.transform = `translate3d(-50%,${f((1 - e) * 58)}px,0) perspective(1100px) rotateX(${f((1 - e) * -52)}deg)`; el.style.pointerEvents = v > 0.6 ? 'auto' : 'none';
    beam.style.opacity = ph > 0 && ph < 1 ? f(Math.sin(ph * Math.PI) * 0.9) : 0; beam.style.transform = `translate3d(${f(-h + smooth(0, 1, clamp(ph)) * travel)}px,0,0) skewX(-24deg)`;
  }
  el.inert = true; return { update, el, close };
}
