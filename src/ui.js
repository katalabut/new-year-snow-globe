// Экран «Начать», кнопки, подсказки.
const ICON = { on: '<svg viewBox="0 0 24 24"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/></svg>', off: '<svg viewBox="0 0 24 24"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/></svg>' };
export function createUI({ ctx, S, onStart, onReplay, onShake, onInvite, onSound, onAlbum }) {
  const root = document.getElementById('ui'), t = ctx.config.start || {}, mobile = ctx.quality.mobile;
  root.innerHTML = `<div class="start hidden" role="dialog" aria-label="Начало"><h1></h1><p></p><button class="go" type="button" aria-label="Start — начать"></button><div class="extra"></div></div>
  <div class="cap hidden" aria-live="polite"></div><div class="hint hidden"></div>
  <div class="hud hidden"><button data-a="shake" aria-label="Shake — встряхнуть">Встряхнуть</button><button data-a="album">Наши фото</button><button data-a="invite">Приглашение</button><button data-a="replay" aria-label="Replay — ещё раз">Ещё раз</button></div>
  <button class="snd hidden" type="button" aria-label="Звук" aria-pressed="true">${ICON.on}</button>`;
  const $ = (s) => root.querySelector(s), start = $('.start'), hud = $('.hud'), hint = $('.hint'), cap = $('.cap'), snd = $('.snd');
  $('h1').textContent = t.title || 'Маленький город под стеклом'; $('.start p').textContent = t.subtitle || 'Новогодняя история. Лучше со звуком'; $('.go').textContent = t.button || 'Начать';
  $('.go').addEventListener('click', onStart); hud.addEventListener('click', (e) => { const a = e.target.dataset?.a; if (a) { ({ shake: onShake, album: onAlbum, invite: onInvite, replay: onReplay })[a](); } });
  let sound = true; snd.addEventListener('click', () => { sound = !sound; snd.innerHTML = sound ? ICON.on : ICON.off; snd.setAttribute('aria-pressed', sound); onSound(sound); });
  const show = (el, v) => el.classList.toggle('hidden', !v); let hinted = 0;
  return {
    setMode(m) { show(start, m === 'intro'); show(hud, m === 'free' || m === 'end' || m === 'tour'); show(snd, m !== 'intro' && m !== 'demo'); if (m !== 'tour') show(cap, false); if (m !== 'free') show(hint, false); root.dataset.mode = m; },
    touched() { if (hinted && performance.now() - hinted > 1800) show(hint, false); }, caption(s) { cap.textContent = s; show(cap, !!s); }, update(S) { // подсказка один раз, когда экран свободен от звёздного текста и билета
      if (hinted || S.mode !== 'free' || root.dataset.mode !== 'free' || !(S.world === 'town' || S.camDist > 96)) return; hinted = performance.now();
      hint.textContent = mobile ? 'Крути пальцем, приближай щипком, а тряхнёшь — поднимется буран' : 'Крути мышью, колесом — внутрь шара, резкий взмах — буран'; show(hint, true); setTimeout(() => show(hint, false), 5200);
    }, shakeHint(s) { $('.extra').textContent = s; },
    lost() { document.querySelector('.fail div').innerHTML = 'Картинка уснула.<br>Коснись, чтобы продолжить'; document.documentElement.classList.add('failed'); addEventListener('pointerdown', () => location.reload(), { once: true }); },
  };
}
