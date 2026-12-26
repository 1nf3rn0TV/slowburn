/** Packs an AudioBuffer (or anything shaped like one) into a 16-bit stereo WAV. */
export function wav(buffer) {
  const n = buffer.length;
  const ch = [buffer.getChannelData(0), buffer.getChannelData(buffer.numberOfChannels > 1 ? 1 : 0)];
  let peak = 1;
  for (const d of ch) for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(d[i]));
  const out = new DataView(new ArrayBuffer(44 + n * 4));
  const text = (at, s) => [...s].forEach((c, i) => out.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  out.setUint32(4, 36 + n * 4, true);
  text(8, 'WAVEfmt ');
  out.setUint32(16, 16, true);
  out.setUint16(20, 1, true);
  out.setUint16(22, 2, true);
  out.setUint32(24, buffer.sampleRate, true);
  out.setUint32(28, buffer.sampleRate * 4, true);
  out.setUint16(32, 4, true);
  out.setUint16(34, 16, true);
  text(36, 'data');
  out.setUint32(40, n * 4, true);
  for (let i = 0, at = 44; i < n; i++) for (const d of ch) {
    out.setInt16(at, Math.round((d[i] / peak) * 32767), true);
    at += 2;
  }
  return new Blob([out], { type: 'audio/wav' });
}
