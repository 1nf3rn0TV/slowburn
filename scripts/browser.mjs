// One headless browser for tests and captures. Uses the graphics card, not the
// software renderer, so it stays light on the processor.
import http from 'node:http';
import puppeteer from 'puppeteer-core';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

function findChromium() {
  if (process.env.CHROMIUM) return process.env.CHROMIUM;
  const base = join(process.env.LOCALAPPDATA ?? '', 'ms-playwright');
  if (existsSync(base)) {
    const dirs = readdirSync(base).filter((d) => /^chromium-\d+$/.test(d)).sort().reverse();
    for (const d of dirs) {
      for (const f of ['chrome-win64/chrome.exe', 'chrome-win/chrome.exe']) {
        if (existsSync(join(base, d, f))) return join(base, d, f);
      }
    }
  }
  for (const p of ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser']) if (existsSync(p)) return p;
  throw new Error('No Chromium found. Set CHROMIUM to its path.');
}

// Puppeteer closes Chromium through taskkill, which some shells leave off the path.
if (process.platform === 'win32') process.env.PATH += `;${process.env.SystemRoot}\\System32`;

export async function tab(browser, width = 1280, height = 860, mobile = false, deviceScaleFactor = 1) {
  const p = await browser.newPage();
  await p.setViewport({ width, height, deviceScaleFactor, isMobile: mobile, hasTouch: mobile });
  return p;
}

// Once per start, somewhere in its first moments, Chromium cancels every request
// that is under way. When that is depends on how busy the computer is, so a
// fixed pause misses it now and then. Twelve visits in a row that work mean it
// is over.
async function settled(browser) {
  const server = http.createServer((q, r) => r.writeHead(200, { 'content-type': 'text/html' }).end('<title>ready</title>'));
  await new Promise((r) => server.listen(0, r));
  const p = await browser.newPage();
  const visit = () => p.goto(`http://localhost:${server.address().port}/`).then(() => true, () => false);
  for (let fine = 0, tries = 0; fine < 12 && tries < 200; tries++) fine = (await visit()) ? fine + 1 : 0;
  await p.close();
  server.closeAllConnections();
  server.close();
}

export async function launch({ args = [], extension, ...rest } = {}) {
  const browser = await puppeteer.launch({
    executablePath: findChromium(),
    headless: true,
    pipe: true,
    ...(extension ? { enableExtensions: [extension] } : {}),
    args: [
      '--autoplay-policy=no-user-gesture-required',
      '--mute-audio',
      ...(process.platform === 'win32' ? ['--use-angle=d3d11', '--ignore-gpu-blocklist'] : ['--no-sandbox']),
      ...args,
    ],
    ...rest,
  });
  await settled(browser);
  return browser;
}
