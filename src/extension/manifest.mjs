// One manifest, three browsers. The site list is the whole of what Slowburn can
// touch on its own; anywhere else it only runs after you open the popup there.
export const SITES = [
  '*://*.youtube.com/*',
  '*://*.youtube-nocookie.com/*',
  '*://open.spotify.com/*',
  '*://*.soundcloud.com/*',
  '*://music.apple.com/*',
  '*://*.bandcamp.com/*',
  '*://*.deezer.com/*',
  '*://*.tidal.com/*',
  '*://music.amazon.com/*',
  '*://*.audiomack.com/*',
  '*://*.mixcloud.com/*',
];

export function manifest(target, version) {
  const firefox = target === 'firefox';
  return {
    manifest_version: 3,
    name: 'Slowburn: Slowed + Reverb, Nightcore, 8D',
    short_name: 'Slowburn',
    version,
    description: 'Slowed + reverb, nightcore, 8D, bass boost and more on any song you play in your browser. Free and open source.',
    homepage_url: 'https://1nf3rn0tv.github.io/slowburn/',
    icons: { 16: 'icons/16.png', 32: 'icons/32.png', 48: 'icons/48.png', 128: 'icons/128.png' },
    action: { default_popup: 'popup.html', default_title: 'Slowburn', default_icon: { 16: 'icons/16.png', 32: 'icons/32.png' } },
    permissions: ['storage', 'activeTab', 'scripting'],
    background: firefox ? { scripts: ['background.js'] } : { service_worker: 'background.js' },
    content_scripts: [
      { matches: SITES, js: ['page.js'], run_at: 'document_start', all_frames: true, world: 'MAIN' },
      { matches: SITES, js: ['bridge.js'], run_at: 'document_start', all_frames: true },
    ],
    commands: {
      toggle: { suggested_key: { default: 'Alt+Shift+S' }, description: 'Turn Slowburn on or off' },
      slower: { suggested_key: { default: 'Alt+Shift+Comma' }, description: 'Slower' },
      faster: { suggested_key: { default: 'Alt+Shift+Period' }, description: 'Faster' },
      'next-preset': { suggested_key: { default: 'Alt+Shift+P' }, description: 'Next preset' },
    },
    ...(firefox
      ? {
          browser_specific_settings: {
            gecko: { id: 'slowburn@1nf3rn0tv.github.io', strict_min_version: '140.0', data_collection_permissions: { required: ['none'] } },
            gecko_android: { strict_min_version: '142.0' },
          },
        }
      : { minimum_chrome_version: '116' }),
  };
}
