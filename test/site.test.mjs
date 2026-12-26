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

test('the maker takes a song and gives back a slower one', async () => {
  const p = await tab(browser);
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(`${site.url}slowed-and-reverb-maker/`);
  await p.evaluate(() => { const made = URL.createObjectURL; URL.createObjectURL = (b) => { if (b.type === 'audio/wav') window.made = b; return made.call(URL, b); }; HTMLAnchorElement.prototype.click = function () { window.savedAs = this.download; }; });
  await (await p.$('.drop input')).uploadFile('site/public/pilot-light.m4a');
  await p.waitForFunction(() => !document.querySelector('.make-save').disabled);
  await p.click('.make-save');
  await p.waitForFunction(() => window.savedAs, { timeout: 25000 });
  const r = await p.evaluate(async () => { const b = await new OfflineAudioContext(2, 1, 48000).decodeAudioData(await made.arrayBuffer()); const d = b.getChannelData(0); let s = 0; for (let i = 0; i < d.length; i += 50) s += d[i] ** 2; return { secs: b.duration, rms: Math.sqrt(s / (d.length / 50)), name: savedAs }; });
  assert.equal(r.name, 'pilot-light (Slowed).wav');
  assert.ok(r.secs > 36.9 / 0.82 && r.secs < 36.9 / 0.82 + 5, `${r.secs} s`);
  assert.ok(r.rms > 0.05, `${r.rms}`);
  assert.deepEqual(errors, []);
  await p.close();
});
