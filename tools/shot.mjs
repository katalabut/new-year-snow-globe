// Кадры из настоящего Chrome (GPU). Примеры:
//  node tools/shot.mjs --html=index.html --out=DIR --t=0,1.5,3            кадры сюжета через bench.seek
//  node tools/shot.mjs --html=... --out=DIR --look='[{"n":"a","p":[0,30,60],"t":[0,5,0],"fov":50,"at":9,"o":{"world":"obs"}}]'
//  --size=1920x1080  --q=high|mid|low  --query=mods=town,room  --mobile (390x844@3, касания)  --sheet (склеить контактный лист)
import puppeteer from 'puppeteer-core';
import { mkdirSync } from 'node:fs'; import { resolve, join } from 'node:path'; import { pathToFileURL } from 'node:url'; import { execFileSync } from 'node:child_process';
const A = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, ...v] = a.replace(/^--/, '').split('='); return [k, v.length ? v.join('=') : true]; }));
const [w, h] = (A.size || (A.mobile ? '390x844' : '1280x720')).split('x').map(Number), out = resolve(A.out || 'shots'); mkdirSync(out, { recursive: true });
const br = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu', '--mute-audio', '--autoplay-policy=no-user-gesture-required', '--allow-file-access-from-files'], protocolTimeout: 600000 });
const pg = await br.newPage(); await pg.setViewport({ width: w, height: h, deviceScaleFactor: A.mobile ? 3 : 1, isMobile: !!A.mobile, hasTouch: !!A.mobile });
let bad = 0; pg.on('console', (m) => { const t = m.type(); if (t === 'error' || t === 'warn' || A.verbose) { bad++; console.log(`[${t}]`, m.text().slice(0, 1800)); } }); pg.on('pageerror', (e) => { bad++; console.log('[pageerror]', e.message); }); pg.on('request', (r) => { if (!/^(file|data|blob):/.test(r.url())) { bad++; console.log('[network]', r.url()); } });
await pg.goto(pathToFileURL(resolve(A.html || 'index.html')).href + `?demo&hold${A.q ? '&q=' + A.q : ''}${A.query ? '&' + A.query : ''}`); await pg.waitForFunction('window.bench||document.documentElement.classList.contains("failed")', { timeout: 120000 });
await pg.addStyleTag({ content: '#c{opacity:1!important;transition:none!important}' }); const files = []; const snap = async (n) => { const f = join(out, `${n}.png`); await pg.screenshot({ path: f }); files.push(f); };
if (A.look) for (const s of JSON.parse(A.look)) { await pg.evaluate((s) => bench.look(s.p, s.t, s.fov || 50, s.at ?? 11, s.o || {}), s); await snap(s.n); }
if (A.t) for (const t of String(A.t).split(',').map(Number)) { await pg.evaluate((t) => bench.seek(t), t); await snap('t' + t.toFixed(2).padStart(5, '0')); }
if (A.eval) console.log(JSON.stringify(await pg.evaluate(A.eval)));
if (A.sheet && files.length > 1) { const c = Number(A.cols) || 3; execFileSync('ffmpeg', ['-y', '-v', 'error', ...files.flatMap((f) => ['-i', f]), '-filter_complex', files.map((_, i) => `[${i}]scale=${Math.round(1920 / c)}:-2[s${i}]`).join(';') + ';' + files.map((_, i) => `[s${i}]`).join('') + `concat=n=${files.length}:v=1,tile=${c}x${Math.ceil(files.length / c)}:padding=4`, '-frames:v', '1', join(out, 'sheet.png')]); console.log('sheet:', join(out, 'sheet.png')); }
console.log(files.length, 'кадров;', 'сообщений консоли:', bad); await br.close();
