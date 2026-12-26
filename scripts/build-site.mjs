// Writes the website to dist/site: plain HTML, one stylesheet, one script.
import esbuild from 'esbuild';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { icon } from '../src/core/icons.js';
import { PARAMS, PRESETS } from '../src/core/mix.js';
import { SITES } from '../src/extension/manifest.mjs';
import { pages, faq } from '../site/pages.mjs';

export const URL_BASE = 'https://1nf3rn0tv.github.io/slowburn/';
export const REPO = 'https://github.com/1nf3rn0TV/slowburn';
const MARK = readFileSync('src/core/panel.js', 'utf8').match(/MARK = `(<svg.*?<\/svg>)`/s)[1];
const stores = JSON.parse(readFileSync('site/stores.json', 'utf8'));
const file = (b) => `${REPO}/releases/latest/download/slowburn-${b}.zip`;
if (!existsSync('dist/slowburn-chrome.zip')) throw new Error('Run "npm run build" first: the site quotes the real download size.');
const kb = Math.round(statSync('dist/slowburn-chrome.zip').size / 1024);

const OUT = 'dist/site';
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
cpSync('site/public', OUT, { recursive: true });
const built = await esbuild.build({ entryPoints: { main: 'site/src/main.js', site: 'site/src/site.css' }, bundle: true, minify: true, format: 'esm', target: ['chrome116', 'firefox128', 'safari17'], outdir: OUT, external: ['fonts/*'], write: false, legalComments: 'none' });
const asset = {};
for (const f of built.outputFiles) {
  const [, name, ext] = /([a-z]+)\.(js|css)$/.exec(f.path);
  asset[name] = `${name}.${createHash('sha256').update(f.contents).digest('hex').slice(0, 8)}.${ext}`;
  writeFileSync(`${OUT}/${asset[name]}`, f.contents);
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const plain = (s) => s.replace(/<[^>]+>/g, '');
const NAV = [['', 'Home'], ['slowed-and-reverb-maker/', 'Maker'], ['install/', 'Install']];

const getOne = (b) => {
  const s = stores[b];
  return `<div class="get-one" data-browser="${b}"><h2 class="h3">${icon(`brand-${b}`)}${s.name}</h2>
    <p>${s.url ? `On the <a href="${s.url}">${s.store}</a>.` : `${s.store} page not live yet.`}</p>
    <a class="key key-dark key-sm" href="${s.url ?? file(b)}">${icon('download')}${s.url ? 'Install' : 'Download'}</a></div>`;
};
// Where a press on the stars goes, per browser: the store's own review page once
// there is one, and GitHub until then.
const rate = (b) => {
  const { store, url } = stores[b];
  const the = b === 'chrome' ? `the ${store}` : store;
  return url
    ? { where: the, href: { chrome: `${url.replace(/\/$/, '')}/reviews`, firefox: `${url.replace(/\/$/, '')}/reviews/`, edge: url }[b], note: `Tap the stars to review it on ${the}` }
    : { where: 'GitHub', href: REPO, note: `Its ${store} page is not live yet, so the stars open GitHub` };
};
const songs = JSON.parse(readFileSync('site/songs.json', 'utf8'));
export const kit = {
  icon, kb, REPO, stores, file, presets: PRESETS, params: PARAMS, sites: SITES.length,
  main: (cls = '') => `<a class="key ${cls}" data-get href="${stores.chrome.url ?? file('chrome')}">${icon('download')}<span>Download<span class="for"> for <span data-name>Chrome</span></span></span></a>`,
  downloads: () => ['chrome', 'edge', 'firefox'].map(getOne).join(''),
  demo: (preset = '', kind = '') => `<div class="stage"><div id="demo" data-preset="${preset}" data-demo="${kind}" style="min-height:596px"></div></div>`,
};

for (const p of pages(kit)) {
  const root = p.path === '404.html' ? '/slowburn/' : p.path ? '../' : './';
  const url = URL_BASE + p.path;
  const ld = [
    ...(p.ld ?? []),
    ...(p.path && !p.hidden ? [{ '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Slowburn', item: URL_BASE }, { '@type': 'ListItem', position: 2, name: p.name, item: url }] }] : []),
  ];
  if (!p.path) ld.push(
    { '@type': 'WebSite', name: 'Slowburn', url: URL_BASE },
    { '@type': 'SoftwareApplication', name: 'Slowburn', applicationCategory: 'BrowserApplication', operatingSystem: 'Chrome, Edge, Firefox', url: URL_BASE, downloadUrl: `${REPO}/releases/latest`, license: `${REPO}/blob/main/LICENSE`, isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }, image: `${URL_BASE}og.png`, description: p.description, author: { '@type': 'Person', name: 'Yume', url: 'https://flamy.lol/0' }, featureList: PRESETS.map((x) => x.name) },
    { '@type': 'FAQPage', mainEntity: faq(kit).map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: plain(a) } })) },
  );
  const at = NAV.findIndex(([h]) => h === p.path);
  const html = `<!doctype html>
<html lang="en" class="no-js" data-root="${root}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(p.title)}</title>
<meta name="description" content="${esc(p.description)}">
${p.hidden ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${url}">\n<meta name="robots" content="max-image-preview:large">`}
<meta name="theme-color" content="#0a0405">
<meta property="og:type" content="website"><meta property="og:site_name" content="Slowburn"><meta property="og:url" content="${url}">
<meta property="og:title" content="${esc(p.title)}"><meta property="og:description" content="${esc(p.description)}">
<meta property="og:image" content="${URL_BASE}og.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="The Slowburn panel next to the words slowed + reverb, on any song">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${root}favicon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="${root}apple-touch-icon.png">
<link rel="preload" href="${root}fonts/unbounded.woff2" as="font" type="font/woff2" crossorigin><link rel="preload" href="${root}fonts/nunito.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${root}${asset.site}">
<script>document.documentElement.classList.remove('no-js')</script>
<script type="module" src="${root}${asset.main}"></script>
${ld.length ? `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': ld }).replace(/</g, '\\u003c')}</script>` : ''}
</head>
<body data-rate="${esc(JSON.stringify(Object.fromEntries(Object.keys(stores).map((b) => [b, rate(b)]))))}" data-link-chrome="${stores.chrome.url ?? file('chrome')}" data-link-edge="${stores.edge.url ?? file('edge')}" data-link-firefox="${stores.firefox.url ?? file('firefox')}">
<a class="skip" href="#main">Skip to content</a>
<div class="still" aria-hidden="true"></div><canvas class="sky" aria-hidden="true"></canvas><div class="shade" aria-hidden="true"></div>
<header class="wrap nav"><a class="brand" href="${root}">${MARK}slowburn</a>
<nav class="nav-links" aria-label="Pages"><i class="nav-pill"></i>${NAV.map(([h, n], i) => `<a href="${root}${h}"${i === at ? ' aria-current="page"' : ''}>${n}</a>`).join('')}</nav>
<a class="gh" href="${REPO}" aria-label="Slowburn on GitHub">${icon('brand-github')}</a>${kit.main('key-sm')}</header>
<main id="main" class="wrap">
${p.body(root)}
</main>
<footer class="wrap foot"><span>Made by <a class="yume" href="https://flamy.lol/0">Yume</a>. MIT licensed.</span>
<nav aria-label="More">${[['youtube/', 'YouTube'], ['nightcore/', 'Nightcore'], ['8d-audio/', '8D audio'], ['slowed-and-reverb-maker/', 'Maker'], ['install/', 'Install'], ['privacy/', 'Privacy']].map(([h, n]) => `<a href="${root}${h}">${n}</a>`).join('')}<a href="${REPO}">GitHub</a></nav>
<p class="songs">Demo songs: ${songs.map((s) => `<a href="${s.page}">${s.title}</a> by ${s.artist}`).join(', ')}. Shortened, under <a href="https://creativecommons.org/licenses/by/3.0/">CC BY 3.0</a>.</p></footer>
</body>
</html>
`;
  if (/[\u2013\u2014]/.test(html)) throw new Error(`A long dash slipped into ${p.path || 'the home page'}`);
  const dir = p.path.endsWith('.html') ? OUT : `${OUT}/${p.path}`;
  mkdirSync(dir, { recursive: true });
  writeFileSync(p.path.endsWith('.html') ? `${OUT}/${p.path}` : join(dir, 'index.html'), html.replace(/\n\s+/g, '\n'));
}
const shown = pages(kit).filter((p) => !p.hidden);
const today = new Date().toISOString().slice(0, 10);
writeFileSync(`${OUT}/sitemap.xml`, `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${shown.map((p) => `<url><loc>${URL_BASE}${p.path}</loc><lastmod>${today}</lastmod></url>`).join('\n')}\n</urlset>\n`);
writeFileSync(`${OUT}/robots.txt`, `User-agent: *\nAllow: /\nSitemap: ${URL_BASE}sitemap.xml\n`);
writeFileSync(`${OUT}/llms.txt`, `# Slowburn\n\n> Free, open source (MIT) browser extension for Chrome, Edge and Firefox. It plays any song in a tab slowed + reverb, nightcore, 8D, bass boosted, muffled and more, live. No account, no paid tier, no tracking.\n\n${shown.map((p) => `- [${p.name}](${URL_BASE}${p.path}): ${p.description}`).join('\n')}\n- [Source code](${REPO})\n`);
writeFileSync(`${OUT}/.nojekyll`, '');
console.log(shown.length, 'pages,', (built.outputFiles.reduce((s, f) => s + f.contents.length, 0) / 1024).toFixed(0), 'KB of script and style');
