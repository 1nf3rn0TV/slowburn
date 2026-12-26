// Pulls the few Tabler outlines the interface uses into one small module.
import { readFileSync, writeFileSync } from 'node:fs';
const names = ['moon', 'zzz', 'sun-low', 'bolt', 'player-track-next', 'headphones', 'door', 'device-speaker', 'vinyl', 'sunset-2', 'ripple', 'microphone-2',
  'player-play', 'player-pause', 'player-skip-forward', 'player-skip-back', 'plus', 'trash', 'rotate', 'brand-github', 'check', 'x', 'bookmark', 'music',
  'brand-chrome', 'brand-edge', 'brand-firefox', 'download', 'upload', 'lock-open', 'feather', 'code', 'keyboard', 'chevron-down', 'music-off', 'brand-youtube', 'brand-spotify', 'brand-soundcloud', 'arrow-right', 'star', 'scissors', 'loader-2'];
const out = names.map((n) => {
  const svg = readFileSync(`node_modules/@tabler/icons/icons/outline/${n}.svg`, 'utf8');
  const body = svg.slice(svg.indexOf('>', svg.indexOf('<svg')) + 1, svg.lastIndexOf('</svg>')).replace(/\s*\n\s*/g, '').trim();
  return `  ${JSON.stringify(n)}: ${JSON.stringify(body.replaceAll('"', "'"))},`;
});
writeFileSync('src/core/icons.js', `// Tabler Icons (MIT), outline set. Written by scripts/icons.mjs.\nconst ICONS = {\n${out.join('\n')}\n};\n\nexport const icon = (name, cls = '') =>\n  \`<svg class="ic \${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">\${ICONS[name] ?? ''}</svg>\`;\n`);
