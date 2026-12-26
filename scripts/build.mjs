// Builds dist/{chrome,edge,firefox} and a zip of each.
import esbuild from 'esbuild';
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { manifest } from '../src/extension/manifest.mjs';
import { zip } from './zip.mjs';

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
rmSync('dist', { recursive: true, force: true });
mkdirSync('dist/base', { recursive: true });

await esbuild.build({
  entryPoints: ['page', 'bridge', 'background', 'popup'].map((n) => `src/extension/${n}.js`).concat('src/extension/popup.css'),
  bundle: true, minify: true, charset: 'utf8', target: ['chrome116', 'firefox140'], outdir: 'dist/base', external: ['fonts/*'], format: 'esm', legalComments: 'none',
  banner: { js: '/* Slowburn, MIT. Readable source: https://github.com/1nf3rn0TV/slowburn */' },
});
// Classic scripts: keep their names out of the page's global scope.
for (const f of ['page.js', 'bridge.js']) writeFileSync(`dist/base/${f}`, `(()=>{${readFileSync(`dist/base/${f}`, 'utf8')}})();`);
writeFileSync('dist/base/popup.js', `(async()=>{${readFileSync('dist/base/popup.js', 'utf8')}})();`);
cpSync('src/extension/popup.html', 'dist/base/popup.html');
cpSync('src/core/fonts', 'dist/base/fonts', { recursive: true });
cpSync('src/extension/icons', 'dist/base/icons', { recursive: true });
cpSync('LICENSE', 'dist/base/LICENSE');

const files = (dir) => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name));
for (const target of ['chrome', 'edge', 'firefox']) {
  const dir = `dist/${target}`;
  cpSync('dist/base', dir, { recursive: true });
  writeFileSync(`${dir}/manifest.json`, JSON.stringify(manifest(target, version), null, 2));
  const out = zip(files(dir).map((f) => [relative(dir, f).replaceAll('\\', '/'), readFileSync(f)]));
  writeFileSync(`dist/slowburn-${target}.zip`, out);
  console.log(`${target.padEnd(8)} ${(statSync(`dist/slowburn-${target}.zip`).size / 1024).toFixed(1)} KB`);
}
rmSync('dist/base', { recursive: true });
