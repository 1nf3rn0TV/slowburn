// A small, deterministic zip writer: same input, same bytes, on any machine.
import { crc32, deflateRawSync } from 'node:zlib';

export function zip(entries) {
  const parts = [];
  const index = [];
  let at = 0;
  for (const [name, data] of entries.sort(([a], [b]) => (a < b ? -1 : 1))) {
    const n = Buffer.from(name);
    const body = deflateRawSync(data, { level: 9 });
    const head = Buffer.alloc(26);
    head.writeUInt16LE(20, 0);
    head.writeUInt16LE(0x800, 2);
    head.writeUInt16LE(8, 4);
    head.writeUInt16LE(0, 6);
    head.writeUInt16LE(0x5b9a, 8); // a fixed date
    head.writeUInt32LE(crc32(data), 10);
    head.writeUInt32LE(body.length, 14);
    head.writeUInt32LE(data.length, 18);
    head.writeUInt16LE(n.length, 22);
    parts.push(Buffer.from('504b0304', 'hex'), head, n, body);
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE(at, 10);
    index.push(Buffer.from('504b01021400', 'hex'), head, tail, n);
    at += 30 + n.length + body.length;
  }
  const dir = Buffer.concat(index);
  const end = Buffer.alloc(18);
  end.writeUInt16LE(entries.length, 4);
  end.writeUInt16LE(entries.length, 6);
  end.writeUInt32LE(dir.length, 8);
  end.writeUInt32LE(at, 12);
  return Buffer.concat([...parts, dir, Buffer.from('504b0506', 'hex'), end]);
}
