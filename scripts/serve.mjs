// Serves dist/site the way GitHub Pages will: under /slowburn/, with ranges.
import http from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const TYPES = { html: 'text/html; charset=utf-8', css: 'text/css', js: 'text/javascript', svg: 'image/svg+xml', webp: 'image/webp', woff2: 'font/woff2', m4a: 'audio/mp4', png: 'image/png', xml: 'application/xml', txt: 'text/plain' };
export async function serve(port = 0) {
  const s = http.createServer((q, r) => {
    let f = `dist/site${decodeURIComponent(q.url.split(/[?#]/)[0]).replace(/^\/slowburn/, '').replaceAll('..', '')}`;
    if (existsSync(f) && statSync(f).isDirectory()) f = `${f.replace(/\/$/, '')}/index.html`;
    const found = existsSync(f);
    const b = readFileSync(found ? f : 'dist/site/404.html');
    const m = /bytes=(\d+)-(\d*)/.exec(q.headers.range ?? '');
    const a = m ? +m[1] : 0;
    const z = m && m[2] ? Math.min(+m[2], b.length - 1) : b.length - 1;
    r.writeHead(found ? (m ? 206 : 200) : 404, { 'content-type': TYPES[(found ? f : 'x.html').split('.').pop()] ?? 'application/octet-stream', 'accept-ranges': 'bytes', 'content-length': z - a + 1, ...(m ? { 'content-range': `bytes ${a}-${z}/${b.length}` } : {}) });
    r.end(b.subarray(a, z + 1));
  });
  await new Promise((ok) => s.listen(port, ok));
  return { url: `http://localhost:${s.address().port}/slowburn/`, close: () => s.close() };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) console.log((await serve(+(process.env.PORT ?? 4180))).url);
