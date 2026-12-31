// So hai thư mục ảnh do snapshot.mjs chụp, từng điểm ảnh. Thoát mã 1 nếu có khác biệt.
//   node tools/visual/compare.mjs <trước> <sau>
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { inflateSync } from 'node:zlib';

// Đọc PNG 8 bit RGB/RGBA không xen kẽ (loại Chrome xuất ra).
function decode(buffer) {
  let at = 8, width, height, channels;
  const parts = [];
  while (at < buffer.length) {
    const length = buffer.readUInt32BE(at), type = buffer.toString('ascii', at + 4, at + 8), data = buffer.subarray(at + 8, at + 8 + length);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0); height = data.readUInt32BE(4); channels = data[9] === 6 ? 4 : 3;
      if (data[8] !== 8 || ![2, 6].includes(data[9]) || data[12]) throw new Error('định dạng PNG không hỗ trợ');
    }
    if (type === 'IDAT') parts.push(data);
    at += length + 12;
  }
  const raw = inflateSync(Buffer.concat(parts)), stride = width * channels, pixels = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)], line = y * stride;
    for (let x = 0; x < stride; x++) {
      const left = x >= channels ? pixels[line + x - channels] : 0;
      const up = y ? pixels[line - stride + x] : 0;
      const corner = y && x >= channels ? pixels[line - stride + x - channels] : 0;
      let predict = 0;
      if (filter === 1) predict = left;
      else if (filter === 2) predict = up;
      else if (filter === 3) predict = (left + up) >> 1;
      else if (filter === 4) {
        const p = left + up - corner, a = Math.abs(p - left), b = Math.abs(p - up), c = Math.abs(p - corner);
        predict = a <= b && a <= c ? left : b <= c ? up : corner;
      }
      pixels[line + x] = raw[y * (stride + 1) + 1 + x] + predict;
    }
  }
  return { width, height, channels, pixels };
}

const [before, after] = process.argv.slice(2);
if (!after) { console.error('Cách dùng: node tools/visual/compare.mjs <trước> <sau>'); process.exit(2); }
const list = async dir => (await readdir(dir)).filter(name => name.endsWith('.png'));
const left = await list(before), right = await list(after);
const names = [...new Set([...left, ...right])].sort();
let different = 0;
for (const name of names) {
  if (!left.includes(name) || !right.includes(name)) { different++; console.log(`${name}: chỉ có ở ${left.includes(name) ? before : after}`); continue; }
  const [fileA, fileB] = await Promise.all([readFile(path.join(before, name)), readFile(path.join(after, name))]);
  if (fileA.equals(fileB)) continue;
  const a = decode(fileA), b = decode(fileB);
  if (a.width !== b.width || a.height !== b.height) { different++; console.log(`${name}: khác kích thước ${a.width}x${a.height} → ${b.width}x${b.height}`); continue; }
  let count = 0, x0 = Infinity, y0 = Infinity, x1 = 0, y1 = 0;
  for (let y = 0; y < a.height; y++) for (let x = 0; x < a.width; x++) {
    const i = (y * a.width + x) * a.channels, j = (y * a.width + x) * b.channels;
    if (a.pixels[i] !== b.pixels[j] || a.pixels[i + 1] !== b.pixels[j + 1] || a.pixels[i + 2] !== b.pixels[j + 2]) {
      count++; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
    }
  }
  if (count) { different++; console.log(`${name}: ${count} điểm ảnh khác, vùng (${x0},${y0})–(${x1},${y1})`); }
}
if (!names.length) { console.log('Không có ảnh nào để so.'); process.exit(2); }
console.log(`${names.length} ảnh, ${different} ảnh khác.`);
process.exit(different ? 1 : 0);
