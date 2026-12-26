// The isolated half. Reads the saved mix, hands it to page.js, and passes what
// is playing back to the popup while the popup is open. Nothing else, and
// nothing leaves the browser.

import { cleanMix } from '../core/mix.js';

const api = globalThis.browser ?? globalThis.chrome;

if (!globalThis.slowburnBridge) {
  globalThis.slowburnBridge = true;
  const id = Math.random().toString(36).slice(2);
  const ask = (msg) => document.dispatchEvent(new CustomEvent('slowburn:ask', { detail: JSON.stringify(msg) }));
  let state = { on: false, mix: cleanMix() };
  let port = null;

  const send = () => ask({ type: 'mix', mix: state.mix, on: state.on });
  const load = () =>
    api.storage.local.get(['on', 'mix']).then((s) => {
      state = { on: s.on === true, mix: cleanMix(s.mix) };
      send();
    });

  document.addEventListener('slowburn:page', (e) => {
    let m;
    try {
      m = JSON.parse(e.detail);
    } catch {
      return;
    }
    if (m.type === 'hello') send();
    else if (port && m.data && (m.type === 'state' || m.type === 'levels')) {
      try {
        port.postMessage({ id, type: m.type, data: m.data });
      } catch {
        port = null;
      }
    }
  });

  api.storage.onChanged.addListener((c, area) => {
    if (area === 'local' && (c.mix || c.on)) load();
  });

  api.runtime.onConnect.addListener((p) => {
    if (p.name !== 'popup') return;
    port = p;
    const slow = setInterval(() => ask({ type: 'state' }), 500);
    const fast = setInterval(() => ask({ type: 'levels' }), 50);
    p.onMessage.addListener((m) => {
      if (m.type === 'mix') {
        state = { on: m.on === true, mix: cleanMix(m.mix) };
        send();
      } else if (m.type === 'do' && m.id === id) ask(m);
    });
    p.onDisconnect.addListener(() => {
      clearInterval(slow);
      clearInterval(fast);
      if (port === p) port = null;
    });
    p.postMessage({ id, type: 'here' });
    ask({ type: 'state' });
  });

  load();
}
