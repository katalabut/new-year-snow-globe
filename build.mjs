// Сборка одного автономного файла: node build.mjs [--out=index.html] [--dev]
// Фото берутся из папки photos/ (jpg, png, heic, webp) по алфавиту и вшиваются внутрь. Имя файла = подпись: «01 Наше лето.jpg» -> «Наше лето».
import { build } from 'esbuild';
import { readFileSync, writeFileSync, readdirSync, mkdtempSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname, extname, basename, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
const root = import.meta.dirname, arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || '').split('=').slice(1).join('=') || d;
const out = resolve(root, arg('out', 'index.html')), dir = resolve(root, arg('photos', 'photos'));
const caption = (f) => { const n = basename(f, extname(f)).normalize('NFC').replace(/^\d{1,2}[\s._-]+/, '').replace(/_/g, ' ').trim(); return /^(img|dsc|photo|pxl|image|screenshot|telegram|whatsapp|фото|\d)/i.test(n) ? '' : n; };
// Страница публичная: из снимка убираем всё, кроме картинки, цветового профиля и поворота (в EXIF бывают координаты и модель телефона)
function clean(b) {
  const keep = [b.subarray(0, 2)]; let i = 2, turn = 1;
  while (i < b.length && b[i] === 0xff && b[i + 1] !== 0xda) {
    const m = b[i + 1], n = b.readUInt16BE(i + 2) + 2, seg = b.subarray(i, i + n); i += n;
    if (m === 0xe1 && seg.toString('latin1', 4, 8) === 'Exif') { const t = seg.subarray(10), le = t[0] === 0x49, u16 = (o) => (le ? t.readUInt16LE(o) : t.readUInt16BE(o)), d = le ? t.readUInt32LE(4) : t.readUInt32BE(4); for (let k = 0; k < u16(d); k++) if (u16(d + 2 + k * 12) === 0x112) turn = u16(d + 10 + k * 12); }
    if (m === 0xe0 || m === 0xe2 || m < 0xe0) keep.push(seg);
  }
  if (turn > 1) keep.splice(1, 0, Buffer.from(`ffe10022457869660000 4d4d002a00000008 0001 0112 0003 00000001 000${turn} 0000 00000000`.replace(/ /g, ''), 'hex')); // минимальный EXIF: только поворот
  return Buffer.concat([...keep, b.subarray(i)]);
}
const photos = [], extra = [];
if (existsSync(dir)) for (const f of readdirSync(dir).filter((f) => /\.(jpe?g|png|heic|heif|webp|tiff?)$/i.test(f)).sort((a, b) => a.localeCompare(b, 'ru', { numeric: true }))) {
  const tmp = join(mkdtempSync(join(tmpdir(), 'globe-')), 'p.jpg'), src = join(dir, f);
  try { if (process.platform === 'darwin') execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '84', '-Z', '1400', src, '--out', tmp], { stdio: 'pipe' }); else execFileSync('ffmpeg', ['-y', '-i', src, '-vf', "scale='min(1400,iw)':'min(1400,ih)':force_original_aspect_ratio=decrease", '-q:v', '4', tmp], { stdio: 'pipe' }); } catch (e) { console.warn('Не удалось прочитать фото:', f); continue; }
  if (photos.length === 7) { extra.push(f); continue; }
  photos.push({ caption: caption(f), src: 'data:image/jpeg;base64,' + clean(readFileSync(tmp)).toString('base64') });
}
if (extra.length) console.warn('В городе 7 мест для фото, не вошли:', extra.join(', '));
// --only=town,people — остальные модули подменяются заглушками из tools/stubs (для изолированной отладки)
const only = arg('only', '').split(',').filter(Boolean), MODS = ['town', 'railway', 'tree', 'people', 'room', 'fireworks', 'photos', 'observatory', 'invite', 'audio'];
const stubs = { name: 'stubs', setup(b) { if (only.length) b.onLoad({ filter: /src\/[a-z]+\.js$/ }, (a) => { const n = basename(a.path, '.js'); if (MODS.includes(n) && !only.includes(n)) return { contents: readFileSync(join(root, 'tools/stubs', n + '.js'), 'utf8'), resolveDir: join(root, 'src'), loader: 'js' }; }); } };
const r = await build({ plugins: [stubs], entryPoints: [join(root, 'src/main.js')], bundle: true, format: 'iife', minify: !process.argv.includes('--dev'), write: false, target: ['chrome100', 'safari16'], legalComments: 'none', charset: 'utf8', logLevel: 'warning' });
const css = readFileSync(join(root, 'src/style.css'), 'utf8') + (existsSync(join(root, 'src/invite.css')) ? readFileSync(join(root, 'src/invite.css'), 'utf8') : '');
const config = JSON.parse(readFileSync(join(root, 'config.json'), 'utf8'));
const data = JSON.stringify({ config, photos }).replace(/</g, '\\u003c'), js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
const html = readFileSync(join(root, 'src/index.template.html'), 'utf8').replace('/*__CSS__*/', () => css).replace('/*__DATA__*/', () => data).replace('/*__JS__*/', () => js);
mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, html); console.log(`${out} — ${(html.length / 1024 / 1024).toFixed(2)} МБ, фото: ${photos.length}`);
