import { crc32, deflateSync } from "node:zlib";

const COLOURS = ["#b5533c", "#d59a4a", "#5e93a8", "#7d5f86", "#5b8a5f", "#8a6a45", "#3f7f9c", "#a8843a"];

function chunk(type: string, data: Buffer) {
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

/** A blob of paint standing in for a game icon. */
export function sampleIcon(seed: number): Buffer {
  const size = 64;
  const colour = COLOURS[seed % COLOURS.length]!;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16)) as [number, number, number];
  const rows: Buffer[] = [];
  for (let y = 0; y < size; y++) {
    const row = Buffer.alloc(1 + size * 4);
    for (let x = 0; x < size; x++) {
      const dx = (x - 32) / 32;
      const dy = (y - 32) / 32;
      const angle = Math.atan2(dy, dx);
      const edge = 0.68 + 0.12 * Math.sin(angle * (3 + (seed % 4)) + seed) + 0.05 * Math.sin(angle * 11);
      const inside = Math.hypot(dx, dy) < edge;
      const light = 1.25 - 0.45 * (Math.hypot(dx + 0.3, dy + 0.3));
      const paint = inside ? [r * light, g * light, b * light] : [44, 38, 32];
      row.set([...paint.map((v) => Math.max(0, Math.min(255, Math.round(v)))), 255], 1 + x * 4);
    }
    rows.push(row);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(Buffer.concat(rows))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
