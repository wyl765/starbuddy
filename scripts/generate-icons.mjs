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
  const radius = i % 2 ? 0.151 : 0.32;
  return [Math.cos(angle) * radius, 0.026 + Math.sin(angle) * radius];
});
const edges = points.map(([x, y], i) => {
  const [u, v] = points[(i + 1) % points.length];
  const dx = u - x, dy = v - y;
  return { x, y, dx, dy, length2: dx * dx + dy * dy };
});
function inside(x, y) {
  let result = false;
  for (const edge of edges) {
    const { dx, dy } = edge;
    const a = x - edge.x, b = y - edge.y;
    const t = Math.max(0, Math.min(1, (a * dx + b * dy) / edge.length2));
    if ((a - t * dx) ** 2 + (b - t * dy) ** 2 <= 0.068 ** 2) return true;
    if ((b < 0) !== (b < dy) && a < dx * b / dy) result = !result;
  }
  return result;
}
const purple = [112, 83, 199], ink = [76, 44, 67], white = [255, 255, 255];
function pixel(x, y, layer) {
  if (layer === 'background') return purple;
  if (!inside(x, y)) return layer === 'icon' ? purple : null;
  const mono = layer === 'monochrome';
  const u = Math.abs(x);
  const eye = ((u - 0.096) / 0.024) ** 2 + ((y + 0.012) / 0.035) ** 2 < 1;
  const t = Math.min(u, 0.052);
  const smile = (u - t) ** 2 + (y - 0.078 + 10 * t * t) ** 2 < 0.013 ** 2;
  if (eye || smile) return mono ? null : ink;
  if (mono) return white;
  if (((u - 0.153) / 0.039) ** 2 + ((y - 0.041) / 0.022) ** 2 < 1) return [255, 144, 116];
  return [255, 214 - 86 * y, 92 - 110 * y];
}
export function png(size, path, layer = 'icon') {
  const channels = layer === 'icon' || layer === 'background' ? 3 : 4;
  const scale = layer === 'foreground' || layer === 'monochrome' ? 0.74 : 1;
  const stride = size * channels + 1;
  const rows = Buffer.alloc(stride * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const sum = [0, 0, 0];
    let count = 0;
    for (let i = 0; i < 4; i++) {
      const color = pixel(((x + 0.25 + (i % 2) * 0.5) / size - 0.5) / scale,
        ((y + (i < 2 ? 0.25 : 0.75)) / size - 0.5) / scale, layer);
      if (!color) continue;
      count++;
      for (let c = 0; c < 3; c++) sum[c] += color[c];
    }
    if (!count) continue;
    const offset = y * stride + 1 + x * channels;
    for (let c = 0; c < 3; c++) rows[offset + c] = Math.round(sum[c] / count);
    if (channels === 4) rows[offset + 3] = Math.round(255 * count / 4);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0); header.writeUInt32BE(size, 4); header[8] = 8; header[9] = channels === 4 ? 6 : 2;
  writeFileSync(path, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]));
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  png(1024, new URL('../assets/icon.png', import.meta.url));
  png(64, new URL('../assets/favicon.png', import.meta.url));
  png(1024, new URL('../assets/splash-icon.png', import.meta.url), 'splash');
  for (const layer of ['foreground', 'background', 'monochrome']) {
    png(1024, new URL(`../assets/android-icon-${layer}.png`, import.meta.url), layer);
  }
}
