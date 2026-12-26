// Keyboard shortcuts and the little speed badge. Sleeps the rest of the time.

import { PARAM, PRESETS, cleanMix, isNeutral, sameMix } from '../core/mix.js';

const api = globalThis.browser ?? globalThis.chrome;
const read = () => api.storage.local.get(['on', 'mix']).then((s) => ({ on: s.on === true, mix: cleanMix(s.mix) }));

async function badge() {
  const { on, mix } = await read();
  const show = on && !isNeutral(mix);
  const text = !show ? '' : Math.abs(mix.speed - 1) > 1e-6 ? mix.speed.toFixed(2).replace(/^0/, '') : 'on';
  await api.action.setBadgeBackgroundColor({ color: '#ca0005' });
  await api.action.setBadgeTextColor?.({ color: '#ffffff' });
  await api.action.setBadgeText({ text });
}

api.storage.onChanged.addListener(badge);
api.runtime.onStartup.addListener(badge);
api.runtime.onInstalled.addListener(badge);

api.commands.onCommand.addListener(async (cmd) => {
  const { on, mix } = await read();
  const { min, max } = PARAM.speed;
  const nudge = (by) => ({ on: true, mix: { ...mix, speed: Math.min(max, Math.max(min, Math.round((mix.speed + by) * 100) / 100)) } });
  if (cmd === 'toggle') await api.storage.local.set({ on: !on, mix: isNeutral(mix) ? PRESETS[0].mix : mix });
  else if (cmd === 'slower') await api.storage.local.set(nudge(-0.05));
  else if (cmd === 'faster') await api.storage.local.set(nudge(0.05));
  else if (cmd === 'next-preset') {
    const at = PRESETS.findIndex((p) => sameMix(p.mix, mix));
    await api.storage.local.set({ on: true, mix: PRESETS[(at + 1) % PRESETS.length].mix });
  }
});
