// «Добавить свои фото»: выбор или перетаскивание, мгновенная замена на баннерах и сохранение одной готовой страницы.
// Всё происходит в браузере: снимки никуда не отправляются.

// Скелет страницы запоминаем при загрузке модуля — до того, как интерфейс изменит DOM. Стили и скрипты держим ссылками, а не копиями.
const parts = (root) => [...root.children].map((n) => (/^(SCRIPT|STYLE)$/.test(n.tagName) ? n : n.outerHTML));
const PAGE = { lang: document.documentElement.lang || 'ru', head: parts(document.head), body: parts(document.body) };
const MAX = 1400, LIMIT = 7, IMG = /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif|tiff?)$/i;

const caption = (name) => { const n = name.replace(/\.[^.]+$/, '').normalize('NFC').replace(/^\d{1,2}[\s._-]+/, '').replace(/_/g, ' ').trim(); return /^(img|dsc|photo|pxl|image|screenshot|telegram|whatsapp|фото|\d)|^[\da-f-]{16,}$/i.test(n) ? '' : n; };
const wait = () => new Promise((r) => setTimeout(r, 30));

async function bitmap(file) { // с учётом EXIF-поворота
  try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { /* старый Safari — через <img> */ }
  const url = URL.createObjectURL(file); try { const im = new Image(); im.src = url; await im.decode(); return im; } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
}
async function shrink(file) {
  const b = await bitmap(file), w = b.width || b.naturalWidth, h = b.height || b.naturalHeight, k = Math.min(1, MAX / Math.max(w, h)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(b, 0, 0, c.width, c.height); b.close?.();
  const src = c.toDataURL('image/jpeg', 0.85); c.width = c.height = 1; return { name: file.name, caption: caption(file.name), src };
}

function pageHtml(config, photos) { // та же страница, но с новыми снимками внутри
  const data = JSON.stringify({ config, photos: photos.map(({ name, caption, src }) => ({ name, caption, src })) }).replace(/</g, '\\u003c');
  const put = (n) => { if (typeof n === 'string') return n; const tag = n.tagName.toLowerCase(), attrs = [...n.attributes].map((a) => ` ${a.name}="${a.value.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"`).join(''); return `<${tag}${attrs}>${n.id === 'data' ? data : n.textContent}</${tag}>`; };
  return [`<!DOCTYPE html>\n<html lang="${PAGE.lang}">\n<head>\n`, PAGE.head.map(put).join('\n'), '\n</head>\n<body>\n', PAGE.body.map(put).join('\n'), '\n</body>\n</html>\n'];
}

const CSS = `
.pp{margin-top:14px;display:flex;flex-direction:column;align-items:center;gap:10px;min-height:44px;max-width:min(94vw,760px)}
.pp button{font:400 16px/1.2 var(--serif,Georgia,serif);color:var(--cream,#fff3dc);background:none;border:0;cursor:pointer;min-height:44px;padding:10px 16px;border-radius:999px;transition:background .2s,color .2s}
.pp .pp-add{display:inline-flex;align-items:center;gap:10px;color:rgba(255,243,220,.86)}
.pp .pp-add span{border-bottom:1px solid rgba(243,207,138,.45);padding-bottom:2px}
.pp .pp-add:hover{color:#fff8e8}.pp .pp-add svg{width:22px;height:22px;fill:none;stroke:var(--gold,#f3cf8a);stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
.pp .pp-save{border:1px solid var(--line,rgba(243,207,138,.34));background:var(--glass,rgba(14,20,38,.46));color:var(--gold,#f3cf8a);padding:11px 22px}
.pp .pp-save:hover{background:rgba(60,44,20,.6)}
.pp button:disabled{opacity:.55;cursor:default}
.pp-row{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;align-items:center}
.pp-th{display:flex;gap:8px;justify-content:center;flex-wrap:wrap}
.pp .pp-t{position:relative;width:48px;height:48px;min-height:0;padding:0;border-radius:8px;background:#222 center/cover;border:1px solid rgba(243,207,138,.3);box-shadow:0 3px 10px rgba(0,0,0,.35)}
.pp-main{position:relative;display:inline-flex}.pp-main .pp-t,.pp .pp-t:only-child{border:2px solid var(--gold,#f3cf8a)}
.pp .pp-more{background:var(--glass,rgba(14,20,38,.46));border-style:dashed;color:var(--gold,#f3cf8a);font-size:24px;line-height:1}
.pp .pp-x{position:absolute;right:-20px;top:-20px;width:44px;height:44px;min-height:0;padding:0;z-index:1;font:600 16px/20px system-ui,sans-serif;color:#2a1605;background:radial-gradient(circle,var(--gold,#f3cf8a) 0 9.5px,transparent 10.5px)}
.pp-note{font-size:14px;line-height:1.4;font-style:italic;color:rgba(255,243,220,.78);margin:0!important;text-align:center}
.pp [hidden]{display:none!important}
.pp-drop{position:fixed;inset:14px;border:2px dashed rgba(243,207,138,.8);border-radius:22px;background:rgba(5,7,15,.62);display:grid;place-items:center;font:italic 26px/1.4 Georgia,serif;color:#fff3dc;text-align:center;padding:24px;pointer-events:none;opacity:0;transition:opacity .2s;z-index:50}
.pp-drop.on{opacity:1}
@media (min-width:900px){.pp:has(.pp-save:not([hidden])){display:grid;grid-template-columns:auto auto;align-items:center;column-gap:22px}.pp-th{flex-wrap:nowrap}.pp-note{grid-column:1/-1}}
@media (max-width:430px){.pp{margin-top:22px}.pp-th{gap:4px;flex-wrap:nowrap}.pp .pp-t{width:44px;height:44px}.pp .pp-save{padding:11px 16px;font-size:15px}}
@media (max-height:460px){.pp{margin-top:4px;gap:4px}.pp-note{display:none}.pp-th{flex-wrap:nowrap}}`;

// ui: { loadPhotos(list), setPhotos(photos) } — из photos.js
export function initPicker(ctx, ui) {
  let list = ctx.photos.filter((p) => !p.placeholder && p.src).map(({ name, caption, src }) => ({ name, caption, src })), busy = false;
  const KEEP = 'snow-globe-photos', keep = () => { try { sessionStorage.setItem(KEEP, JSON.stringify(list)); } catch { /* не поместилось — просто не запоминаем */ } }; // чтобы снимки не пропали при перезагрузке вкладки
  const css = document.createElement('style'); css.dataset.own = 'photos'; css.textContent = CSS; document.head.append(css);
  const box = document.createElement('div'); box.className = 'pp';
  box.innerHTML = `<div class="pp-th" hidden></div><div class="pp-row"><button type="button" class="pp-add"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3.5 16l4.6-4.6 3.7 3.7 2.6-2.6 6 6"/><circle cx="15.8" cy="9.2" r="1.3"/></svg><span>Добавить свои фото</span></button><button type="button" class="pp-save" hidden>Сохранить открытку с фото</button><button type="button" class="pp-save pp-send" hidden>Отправить</button></div><p class="pp-note" role="status" hidden></p><input type="file" accept="image/*" multiple hidden>`;
  const $ = (s) => box.querySelector(s), add = $('.pp-add'), save = $('.pp-save'), send = $('.pp-send'), note = $('.pp-note'), thumbs = $('.pp-th'), input = $('input'), drop = document.createElement('div'); drop.className = 'pp-drop'; drop.textContent = 'Отпустите, и фото появятся в городе';
  const say = (t) => { note.textContent = t; note.hidden = !t; };
  function paint() {
    add.hidden = !!list.length; save.hidden = !list.length; send.hidden = !list.length || !canSend; send.disabled = busy; thumbs.hidden = !list.length; add.disabled = save.disabled = busy; thumbs.replaceChildren(...list.map((p, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'pp-t'; b.style.backgroundImage = `url(${p.src})`; b.title = i ? 'Сделать главным фото' : 'Главное фото: рамка и портрет в небе'; b.setAttribute('aria-label', b.title);
      b.onclick = () => { if (busy || !i) return; list.unshift(...list.splice(i, 1)); apply(); }; if (i || list.length < 2) return b;
      const w = document.createElement('span'), x = document.createElement('button'); w.className = 'pp-main'; x.type = 'button'; x.className = 'pp-x'; x.textContent = '×'; x.title = 'Убрать это фото'; x.setAttribute('aria-label', x.title); x.onclick = () => { if (busy) return; list.shift(); apply(''); }; w.append(b, x); return w; }));
    if (list.length && list.length < LIMIT) { const m = document.createElement('button'); m.type = 'button'; m.className = 'pp-t pp-more'; m.textContent = '+'; m.title = 'Добавить ещё фото'; m.setAttribute('aria-label', m.title); m.disabled = busy; m.onclick = () => input.click(); thumbs.append(m); }
  }
  async function apply(msg) {
    busy = true; paint(); await wait(); ui.setPhotos(await ui.loadPhotos(list, ctx.config)); busy = false; keep(); paint(); say(msg ?? (list.length > 1 ? 'Главное фото в золотой рамке. Чтобы поменять, нажмите на другое' : 'Фото уже в городе'));
  }
  async function take(files) {
    files = [...files].filter((f) => f.type.startsWith('image/') || IMG.test(f.name)).sort((a, b) => a.name.localeCompare(b.name, 'ru', { numeric: true })); if (!files.length || busy) return; busy = true; paint(); const bad = []; let full = false;
    for (const [i, f] of files.entries()) { if (list.length >= LIMIT) { full = true; break; } say(files.length > 1 ? `Готовлю снимки: ${i + 1} из ${files.length}` : 'Готовлю снимок'); await wait(); try { list.push(await shrink(f)); } catch { bad.push(f.name); } }
    if (!list.length) { busy = false; paint(); say(`Не получилось открыть ${bad.join(', ')}. Сохраните снимок в JPEG и попробуйте снова`); return; }
    await apply(bad.length ? `Не открылись: ${bad.join(', ')}. Сохраните их в JPEG и добавьте снова` : full ? `В городе ${LIMIT} мест для фото, поэтому взяли первые ${LIMIT}` : undefined);
  }
  const NAME = 'Новогодняя открытка.html', TYPE = 'text/html', make = () => new Blob(pageHtml(ctx.config, list), { type: `${TYPE};charset=utf-8` });
  function store() {
    if (busy || !list.length) return; const url = URL.createObjectURL(make()), a = document.createElement('a'); a.href = url; a.download = NAME; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000); say('Файл сохранён в загрузки. Он открывается без интернета, его можно отправить');
  }
  const canSend = ctx.quality.mobile && !!navigator.canShare?.({ files: [new File([''], NAME, { type: TYPE })] }); // на телефоне — сразу в мессенджер
  function share() { if (busy || !list.length) return; navigator.share({ files: [new File([make()], NAME, { type: TYPE })] }).catch((e) => { if (e.name !== 'AbortError') say('Не получилось отправить отсюда. Сохраните файл и отправьте его как документ'); }); }
  add.onclick = () => input.click(); input.onchange = () => { take(input.files); input.value = ''; }; save.onclick = store; send.onclick = share;
  // перетаскивание на страницу
  let depth = 0; const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files'), show = (v) => drop.classList.toggle('on', v);
  addEventListener('dragenter', (e) => { if (hasFiles(e)) { depth++; show(true); } }); addEventListener('dragleave', (e) => { if (hasFiles(e) && --depth <= 0) { depth = 0; show(false); } });
  addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); }); addEventListener('drop', (e) => { if (!hasFiles(e)) return; e.preventDefault(); depth = 0; show(false); take(e.dataTransfer.files); });
  // кнопки живут в блоке .extra, который появится вместе с интерфейсом
  (function mount() { const slot = document.querySelector('#ui .extra'); if (!slot) { requestAnimationFrame(mount); return; } slot.append(box); document.body.append(drop); paint(); if (!list.length) { try { const old = JSON.parse(sessionStorage.getItem(KEEP) || '[]'); if (old.length) { list = old; apply(); } } catch { /* хранилище недоступно */ } } })();
}
