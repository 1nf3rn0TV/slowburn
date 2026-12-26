// One headless browser for tests and captures. Uses the graphics card, not the
// software renderer, so it stays light on the processor.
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
  // Chromium drops requests made in its first moments: about half of the visits
  // started right after launch were cancelled, and none of 49 after a pause.
  await new Promise((r) => setTimeout(r, 800));
  return browser;
}
