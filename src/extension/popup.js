import { createPanel } from '../core/panel.js';
import { cleanMix } from '../core/mix.js';
import { REPO } from '../core/stars.js';

const api = globalThis.browser ?? globalThis.chrome;

// Reviews belong to the store this copy came from, which a browser's name can't
// tell: Edge also installs from Chrome's store. A copy that came from no store
// has no page to be reviewed on.
async function review() {
  const me = await api.management?.getSelf?.().catch(() => null);
  const from = api.runtime.getManifest().update_url ?? '';
  const { id } = api.runtime;
  const shop = me?.installType !== 'normal' ? null
    : api.runtime.getURL('').startsWith('moz') ? ['Firefox Add-ons', 'https://addons.mozilla.org/firefox/addon/slowburn-slowed-reverb/reviews/']
    : /microsoft/.test(from) ? ['Edge Add-ons', `https://microsoftedge.microsoft.com/addons/detail/${id}`]
    : /google/.test(from) ? ['the Chrome Web Store', `https://chromewebstore.google.com/detail/${id}/reviews`]
    : null;
  return shop
    ? { where: shop[0], href: shop[1], note: `Tap the stars to review it on ${shop[0]}` }
    : { where: 'GitHub', href: REPO, note: 'This copy is not from a store, so the stars open GitHub' };
}

const [s, rate] = await Promise.all([api.storage.local.get(['on', 'mix', 'saved']), review()]);
const [tab] = await api.tabs.query({ active: true, currentWindow: true });
const seen = new Map();
let port = null;
let mine = '';
let timer = 0;
let queued = null;

const panel = createPanel(document.getElementById('panel'), {
  on: s.on === true,
  mix: s.mix,
  saved: Array.isArray(s.saved) ? s.saved.map((x) => ({ name: String(x.name), mix: cleanMix(x.mix) })) : [],
  rate,
  onChange(next) {
    // The tab hears a drag as it happens; storage only hears where it ends up.
    queued = next;
    port?.postMessage({ type: 'mix', ...next });
    clearTimeout(timer);
    timer = setTimeout(flush, 140);
  },
  onSaved: (saved) => api.storage.local.set({ saved }),
  onDo(what, to) {
    const cur = pick();
    if (cur) port?.postMessage({ type: 'do', id: cur[0], what, to });
  },
});

function flush() {
  if (!queued) return;
  mine = JSON.stringify(queued);
  api.storage.local.set(queued);
  queued = null;
}
addEventListener('pagehide', flush);

api.storage.onChanged.addListener((c, area) => {
  if (area !== 'local' || (!c.on && !c.mix) || queued) return;
  api.storage.local.get(['on', 'mix']).then((v) => {
    if (JSON.stringify({ on: v.on, mix: v.mix }) !== mine && !queued) panel.set({ on: v.on === true, mix: v.mix });
  });
});

/** A tab can hold several players (embeds): the one that is playing wins. */
function pick() {
  const all = [...seen];
  return all.find(([, v]) => v.playing) ?? all[0];
}

const connect = () =>
  new Promise((done) => {
    const p = api.tabs.connect(tab.id, { name: 'popup' });
    p.onMessage.addListener((m) => {
      if (m.type === 'here') {
        port = p;
        done(true);
      } else if (m.type === 'state') {
        seen.set(m.id, m.data);
        panel.now(pick()[1]);
      } else if (m.type === 'levels' && pick()?.[0] === m.id) panel.levels(m.data);
    });
    p.onDisconnect.addListener(() => {
      void api.runtime.lastError;
      if (port === p) port = null;
      done(false);
    });
  });

if (tab?.id != null && !(await connect())) {
  // Not one of the music sites, or the tab is older than the install. Opening
  // the popup is the permission to run here, for this tab, until it navigates.
  try {
    const target = { tabId: tab.id, allFrames: true };
    await api.scripting.executeScript({ target, files: ['page.js'], world: 'MAIN' });
    await api.scripting.executeScript({ target, files: ['bridge.js'] });
    await connect();
  } catch {
    panel.now(null, "Browsers keep extensions off this page");
  }
}
