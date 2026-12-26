// Draws the extension icons and the site's favicon from the one mark.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { launch } from './browser.mjs';
const mark = readFileSync('src/core/panel.js', 'utf8').match(/MARK = `(<svg.*?<\/svg>)`/s)[1].replace('<svg class="mark"', '<svg xmlns="http://www.w3.org/2000/svg"');
mkdirSync('src/extension/icons', { recursive: true });
mkdirSync('site/public', { recursive: true });
writeFileSync('site/public/favicon.svg', mark);
const b = await launch();
const p = await b.newPage();
const shot = async (size, path, tile) => {
  await p.setViewport({ width: size, height: size });
  await p.setContent(`<style>*{margin:0}body{width:${size}px;height:${size}px;display:grid;place-items:center;background:${tile ? 'radial-gradient(circle at 75% 10%,#5c060a,#120405 75%)' : 'transparent'}}svg{width:${tile ? 70 : 100}%;height:${tile ? 70 : 100}%}</style>${mark}`);
  await p.screenshot({ path, omitBackground: !tile });
};
for (const s of [16, 32, 48, 128]) await shot(s, `src/extension/icons/${s}.png`, false);
await shot(180, 'site/public/apple-touch-icon.png', true);
await shot(512, 'site/public/icon-512.png', true);
await shot(300, 'store/logo-300.png', true);
await b.close();
