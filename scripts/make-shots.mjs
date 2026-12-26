// The share picture, the README picture and the store pictures. All of them are
// the real panel, photographed on the real site. Run after build:site. Give a
// part of a file name to take only that one.
import { mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { launch, tab } from './browser.mjs';
import { serve } from './serve.mjs';

const only = process.argv[2];
const site = await serve();
const browser = await launch();
for (const d of ['store', '.tmp']) mkdirSync(d, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const flat = (from, to) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', from, '-pix_fmt', 'rgb24', to]); if (r.status) throw new Error(String(r.stderr)); };
async function shot(file, w, h, title, words, { path = '', css = '', run } = {}) {
  if (only && !file.includes(only)) return;
  const raw = `.tmp/raw-${file.split('/').pop()}`;
  const p = await tab(browser, w, h);
  await p.goto(site.url + path, { waitUntil: 'load' });
  await p.addStyleTag({ content: `.nav,.acts,.foot,main>section,.skip{display:none!important} .wrap{width:calc(100% - 128px)!important} .hero{min-height:${h}px;padding:0!important;gap:56px!important} body{overflow:hidden} ${css}` });
  await p.evaluate((t, l) => { if (t) document.querySelector('.hero h1').innerHTML = t; if (l) document.querySelector('.hero .lead').textContent = l; }, title, words);
  if (run) await run(p);
  await wait(2300);
  await p.screenshot({ path: raw });
  flat(raw, file);
  await p.close();
}
const press = (p, words) => p.evaluate((t) => [...document.querySelectorAll('.sb button')].find((b) => b.textContent.trim() === t).click(), words);
const two = (a, b) => `<span>${a}</span><span><em>${b}</em></span>`;
const big = '.hero h1{font-size:60px!important}.hero .lead{font-size:22px!important}';

await shot('site/public/og.png', 1200, 630, two('Slowed + reverb,', 'on any song.'), 'Free extension for Chrome, Edge and Firefox.', { css: '.hero h1{font-size:52px!important}.hero .lead{font-size:23px!important}.stage .sb{zoom:.94}' });
await shot('store/1-presets.png', 1280, 800, two('Slowed + reverb,', 'on any song.'), 'Twelve sounds. Pick one while the song plays.', { css: big });
await shot('store/2-mixer.png', 1280, 800, two('Every slider', 'is free.'), 'Speed, pitch, reverb, 8D, bass, vocals and ten more.', { css: big, run: (p) => press(p, 'Mixer') });
await shot('store/3-nightcore.png', 1280, 800, two('Or go the', 'other way.'), 'Nightcore and sped up are one tap from slowed.', { css: big, path: '', run: (p) => press(p, 'Nightcore') });
await shot('store/tile-440x280.png', 440, 280, 'Slowburn', 'Slowed + reverb, live', { run: (p) => p.evaluate(() => { const m = document.querySelector('.brand svg').cloneNode(true); m.style.cssText = 'width:76px;height:76px;margin:0 0 10px -10px'; document.querySelector('.hero h1').before(m); }), css: '.stage{display:none}.hero{display:grid!important;grid-template-columns:1fr!important;align-content:center;text-align:left;gap:0!important}.hero h1{font-size:42px!important}.hero .lead{font-size:20px!important;margin:8px 0 0!important}.wrap{width:calc(100% - 64px)!important}' });
site.close();
await Promise.race([browser.close(), wait(2000)]);
process.exit(0);
