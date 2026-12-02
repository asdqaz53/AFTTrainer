// 앱 아이콘 PNG를 코드로 만든다 (어두운 배경에 초록 덤벨). 실행: node tools/make-icons.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, pixel) {
  const rows = [];
  for (let y = 0; y < size; y++) {
    const row = Buffer.alloc(1 + size * 4);
    for (let x = 0; x < size; x++) row.set(pixel(x / size, y / size), 1 + x * 4);
    rows.push(row);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(Buffer.concat(rows))), chunk('IEND', Buffer.alloc(0))]);
}

const BG = [0x0f, 0x11, 0x15, 255];
const FG = [0x34, 0xd3, 0x99, 255];
// 덤벨: 가운데 막대 + 양쪽 원판. pad = 가장자리 여백 비율 (maskable은 더 크게)
function dumbbell(pad) {
  const s = 1 - 2 * pad;
  const inBox = (u, v, x0, y0, x1, y1) => u >= x0 && u <= x1 && v >= y0 && v <= y1;
  return (x, y) => {
    const u = (x - pad) / s;
    const v = (y - pad) / s;
    const on = inBox(u, v, 0.08, 0.3, 0.22, 0.7) || inBox(u, v, 0.78, 0.3, 0.92, 0.7)
      || inBox(u, v, 0.22, 0.38, 0.3, 0.62) || inBox(u, v, 0.7, 0.38, 0.78, 0.62)
      || inBox(u, v, 0.3, 0.46, 0.7, 0.54);
    return on ? FG : BG;
  };
}

const dir = new URL('../icons/', import.meta.url);
mkdirSync(dir, { recursive: true });
writeFileSync(new URL('icon-192.png', dir), png(192, dumbbell(0.08)));
writeFileSync(new URL('icon-512.png', dir), png(512, dumbbell(0.08)));
writeFileSync(new URL('icon-maskable-512.png', dir), png(512, dumbbell(0.2)));
console.log('icons written');
