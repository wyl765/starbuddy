import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { deflateSync } from 'node:zlib';

const crcTable = Array.from({ length: 256 }, (_, value) => {
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value >>> 0;
});
function chunk(type, data) {
  const name = Buffer.from(type);
  const body = Buffer.concat([name, data]);
  let crc = 0xffffffff;
  for (const byte of body) crc = crcTable[(crc ^ byte) & 255] ^ (crc >>> 8);
  const size = Buffer.alloc(4);
  size.writeUInt32BE(data.length);
  const check = Buffer.alloc(4);
  check.writeUInt32BE((crc ^ 0xffffffff) >>> 0);
  return Buffer.concat([size, body, check]);
}
const points = Array.from({ length: 10 }, (_, i) => {
  const angle = -Math.PI / 2 + i * Math.PI / 5;
  const radius = i % 2 ? 0.172 : 0.345;
  return [0.5 + Math.cos(angle) * radius, 0.49 + Math.sin(angle) * radius];
});
function inside(x, y) {
  let result = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, yi] = points[i], [xj, yj] = points[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) result = !result;
  }
  return result;
}
function pixel(x, y) {
  let color = [147, 128, 205];
  if (inside(x, y)) color = [255, 218, 121];
  if (((x - 0.43) / 0.013) ** 2 + ((y - 0.48) / 0.019) ** 2 < 1 ||
    ((x - 0.57) / 0.013) ** 2 + ((y - 0.48) / 0.019) ** 2 < 1) color = [112, 82, 59];
  const curve = 0.555 - ((x - 0.5) / 0.05) ** 2 * 0.024;
  if (Math.abs(x - 0.5) < 0.05 && Math.abs(y - curve) < 0.006) color = [112, 82, 59];
  if (((x - 0.39) / 0.022) ** 2 + ((y - 0.525) / 0.012) ** 2 < 1 ||
    ((x - 0.61) / 0.022) ** 2 + ((y - 0.525) / 0.012) ** 2 < 1) color = [244, 173, 132];
  return color;
}
export function png(size, path) {
  const rows = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const samples = [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]].map(([dx, dy]) => pixel((x + dx) / size, (y + dy) / size));
    const offset = y * (size * 4 + 1) + 1 + x * 4;
    for (let c = 0; c < 3; c++) rows[offset + c] = Math.round(samples.reduce((sum, p) => sum + p[c], 0) / 4);
    rows[offset + 3] = 255;
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0); header.writeUInt32BE(size, 4); header[8] = 8; header[9] = 6;
  writeFileSync(path, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]));
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  png(1024, new URL('../assets/icon.png', import.meta.url));
  png(64, new URL('../assets/favicon.png', import.meta.url));
}
