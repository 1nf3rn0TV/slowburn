// The built website: every link leads somewhere, the search basics are there,
// and the maker turns a real file into a real WAV.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { launch, tab } from '../scripts/browser.mjs';
import { serve } from '../scripts/serve.mjs';

const pages = readdirSync('dist/site', { recursive: true }).map(String).filter((f) => f.endsWith('.html')).map((f) => f.replaceAll('\\', '/'));
let site, browser;
before(async () => { site = await serve(); browser = await launch(); });
after(async () => { await browser?.close(); site?.close(); });

test('titles, descriptions, headings and links hold up on every page', () => {
  const titles = new Set();
  for (const f of pages) {
    const h = readFileSync(`dist/site/${f}`, 'utf8');
    const title = /<title>(.*?)<\/title>/.exec(h)[1];
    const about = /name="description" content="(.*?)"/.exec(h)[1];
    assert.ok(title.length <= 60, `${f}: title is ${title.length} long`);
    assert.ok(!titles.has(title), `${f}: title used twice`);
    titles.add(title);
    if (f !== '404.html') assert.ok(about.length >= 90 && about.length <= 160, `${f}: description is ${about.length} long`);
    assert.equal(h.match(/<h1/g).length, 1, `${f}: one h1`);
    for (const [, u] of h.matchAll(/(?:href|src)="(\.\.?\/[^"#]*)"/g)) {
      const at = new URL(u, `http://x/${f}`).pathname;
      assert.ok(existsSync(`dist/site${at}${at.endsWith('/') ? 'index.html' : ''}`), `${f} links to ${u}`);
    }
    const pic = /og:image" content="https:\/\/[^/]+\/slowburn\/([^"]+)"/.exec(h)[1];
    assert.ok(existsSync(`dist/site/${pic}`), `${f}: share picture ${pic}`);
    for (const [, j] of h.matchAll(/ld\+json">(.*?)<\/script>/g)) JSON.parse(j);
  }
});

test('no page runs off the side of a phone', async () => {
  const p = await tab(browser, 360, 760, true);
  for (const f of pages) {
    await p.goto(site.url + f.replace(/index\.html$/, ''));
    const wide = await p.evaluate(() => [...document.querySelectorAll('.nav, .nav *, h1, h2, .card, .stage, .key')].filter((e) => e.offsetWidth && !e.closest('.sb') && e.getBoundingClientRect().right > innerWidth + 1).map((e) => e.className || e.tagName));
    assert.deepEqual(wide, [], f);
  }
  await p.close();
});

test('the list of sounds follows the panel, even when it changed out of sight', async () => {
  const p = await tab(browser);
  await p.goto(site.url);
  const lit = () => p.evaluate(() => document.querySelector('[data-sound][aria-pressed=true]')?.dataset.sound);
  const to = (s) => p.evaluate((q) => document.querySelector(q).scrollIntoView({ behavior: 'instant', block: 'center' }), s);
  const press = (t) => p.evaluate((n) => [...document.querySelectorAll('.sb button')].find((b) => b.textContent.trim() === n).click(), t);
  const wait = (id) => p.waitForFunction((x) => document.querySelector('[data-sound][aria-pressed=true]')?.dataset.sound === x, { timeout: 4000 }, id);
  await to('.sounds-list');
  await wait('slowed');
  for (const [name, id] of [['Nightcore', 'nightcore'], ['Muffled', 'muffled']]) {
    await to('.foot');
    await new Promise((r) => setTimeout(r, 300));
    await press(name);
    await to('.sounds-list');
    await wait(id);
    assert.equal(await lit(), id);
  }
  await p.close();
});

/** The maker with a song in it, and a way to get what it saves. */
async function maker() {
  const p = await tab(browser);
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(`${site.url}slowed-and-reverb-maker/`);
  await p.evaluate(() => { const made = URL.createObjectURL; URL.createObjectURL = (b) => { if (b.type === 'audio/wav') window.made = b; return made.call(URL, b); }; HTMLAnchorElement.prototype.click = function () { window.savedAs = this.download; }; });
  await (await p.$('.drop input')).uploadFile('site/public/songs/rescue-me.m4a');
  await p.waitForFunction(() => !document.querySelector('.make-save').disabled);
  const save = async () => {
    await p.evaluate(() => document.querySelector('.make-save').click());
    await p.waitForFunction(() => window.savedAs, { timeout: 25000 });
    return p.evaluate(async () => { const b = await new OfflineAudioContext(2, 1, 48000).decodeAudioData(await made.arrayBuffer()); const d = b.getChannelData(0); let s = 0; for (let i = 0; i < d.length; i += 50) s += d[i] ** 2; return { secs: b.duration, rms: Math.sqrt(s / (d.length / 50)), name: savedAs }; });
  };
  return { p, errors, save };
}

test('the maker takes a song and gives back a slower one', async () => {
  const { p, errors, save } = await maker();
  const r = await save();
  assert.equal(r.name, 'rescue-me (Slowed).wav');
  assert.ok(r.secs > 90 / 0.82 && r.secs < 90 / 0.82 + 5, `${r.secs} s`);
  assert.ok(r.rms > 0.05, `${r.rms}`);
  assert.deepEqual(errors, []);
  await p.close();
});

test('a trimmed song plays inside the cut and saves only the cut', async () => {
  const { p, errors, save } = await maker();
  await p.evaluate(() => document.querySelector('.cut').scrollIntoView({ behavior: 'instant', block: 'center' }));
  const box = await p.evaluate(() => { const r = document.querySelector('.cut-box').getBoundingClientRect(); return { x: r.x, y: r.y + 36, w: r.width }; });
  const at = (part) => box.x + 15 + part * (box.w - 30);
  const drag = async (a, b) => { await p.mouse.move(a, box.y); await p.mouse.down(); await p.mouse.move(b, box.y, { steps: 6 }); await p.mouse.up(); };
  const ends = () => p.evaluate(() => [...document.querySelectorAll('.cut [role=slider]')].map((e) => +e.getAttribute('aria-valuenow')));
  await drag(at(0) - 7, at(0.5) - 7);
  await drag(at(1) + 7, at(0.6) + 7);
  let [a, b] = await ends();
  assert.ok(Math.abs(a - 45) < 0.4 && Math.abs(b - 54) < 0.4, `handles: ${a} to ${b}`);
  await drag(at(0.55), at(0.35));
  const moved = await ends();
  assert.ok(Math.abs(moved[0] - a + 18) < 0.4 && Math.abs(moved[1] - moved[0] - (b - a)) < 0.11, `the whole cut slides: ${moved}`);
  await p.focus('.cut [role=slider]');
  await p.keyboard.press('ArrowRight');
  [a, b] = await ends();
  assert.ok(Math.abs(a - moved[0] - 0.1) < 0.01, 'an arrow key moves a tenth');
  await new Promise((r) => setTimeout(r, 900));
  const time = await p.evaluate(() => document.querySelector('.sb-t0').textContent);
  const secs = time.split(':').reduce((m, s) => m * 60 + +s, 0);
  assert.ok(secs >= Math.floor(a) && secs <= b, `plays inside the cut: ${time}`);
  const r = await save();
  assert.ok(r.secs > (b - a) / 0.82 && r.secs < (b - a) / 0.82 + 5, `${r.secs} s from a cut of ${b - a}`);
  assert.ok(r.rms > 0.03, `${r.rms}`);
  assert.deepEqual(errors, []);
  await p.close();
});

test('the demo has real songs, each one credited, and next and previous work', async () => {
  const songs = JSON.parse(readFileSync('site/songs.json', 'utf8'));
  const credits = readFileSync('site/public/songs/CREDITS.md', 'utf8');
  const home = readFileSync('dist/site/index.html', 'utf8');
  for (const s of songs) {
    for (const f of ['m4a', 'webp']) assert.ok(existsSync(`dist/site/songs/${s.id}.${f}`), `${s.id}.${f}`);
    for (const t of [credits, home]) assert.ok(t.includes(s.page) && t.includes(s.artist), `${s.title} is credited`);
  }
  assert.ok(home.includes('creativecommons.org/licenses/by/3.0'));
  const p = await tab(browser);
  await p.goto(site.url);
  const title = () => p.evaluate(() => document.querySelector('.sb-title').textContent);
  const press = (what) => p.evaluate((w) => document.querySelector(`[data-do=${w}]`).click(), what);
  assert.equal(await title(), songs[0].title);
  await press('next');
  assert.equal(await title(), songs[1].title);
  await press('prev');
  await press('prev');
  assert.equal(await title(), songs.at(-1).title);
  await press('toggle');
  await p.waitForFunction(() => document.querySelector('.sb-now').hasAttribute('data-playing') && !['0:00', ''].includes(document.querySelector('.sb-t0').textContent), { timeout: 6000 });
  await p.close();
});

test('the stars lead to the page that takes reviews, for each browser', async () => {
  const stores = JSON.parse(readFileSync('site/stores.json', 'utf8'));
  const agents = { chrome: null, edge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0', firefox: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:146.0) Gecko/20100101 Firefox/146.0' };
  for (const [b, ua] of Object.entries(agents)) {
    const p = await tab(browser);
    if (ua) await p.setUserAgent({ userAgent: ua });
    await p.goto(site.url);
    const got = await p.evaluate(() => { const a = document.querySelector('.review .rate'); return { href: a.href, target: a.target, note: a.querySelector('.rate-note').textContent }; });
    assert.equal(got.target, '_blank');
    assert.ok(got.note.includes(stores[b].store), `${b}: ${got.note}`);
    assert.ok(stores[b].url ? got.href.startsWith(stores[b].url) : got.href === 'https://github.com/1nf3rn0TV/slowburn', `${b}: ${got.href}`);
    await p.close();
  }
});

for (const how of ['through mist', 'with a plain fade']) test(`changing the sound changes the picture ${how}, also when changing your mind`, async () => {
  const p = await tab(browser);
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  // Without a graphics card there is no mist. Nor is there on the test machine at GitHub.
  if (how === 'with a plain fade') await p.evaluateOnNewDocument(() => { const real = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, ...r) { return /webgl/.test(kind) ? null : real.call(this, kind, ...r); }; });
  await p.goto(site.url);
  await p.evaluate(() => document.querySelector('.sounds').scrollIntoView({ behavior: 'instant', block: 'center' }));
  const rest = (id) => p.waitForFunction((x) => { const i = document.querySelectorAll('.spec img'); return i.length === 1 && i[0].src.endsWith(`/${x}.webp`) && !document.querySelector('.spec canvas').hasAttribute('data-on'); }, { timeout: 9000 }, id);
  await rest('slowed');
  for (const id of ['muffled', 'nightcore', 'orbit']) {
    await p.evaluate((x) => document.querySelector(`[data-sound=${x}]`).click(), id);
    await new Promise((r) => setTimeout(r, id === 'muffled' ? 1500 : 120));
  }
  await rest('orbit');
  assert.deepEqual(errors, []);
  await p.close();
});
