// Nén JS/CSS của bản deploy (KHÔNG sửa mã nguồn trong repo).
// Dùng trong .github/workflows/pages.yml sau khi đã chép public/app vào _site/app:
//   node tools/build/minify.mjs _site/app
// Mỗi file được nén riêng, không gộp (bundle): đường dẫn import và số ?v= giữ nguyên,
// nên quy tắc cache-busting thủ công trong CLAUDE.md vẫn đúng.
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { transform } from 'esbuild';

const root = process.argv[2];
if (!root) {
  console.error('Cách dùng: node tools/build/minify.mjs <thư mục app đã chép>');
  process.exit(2);
}

// The source already needs these browsers (top-level await, ||=), so the
// minified build asks for nothing newer than the readable source does.
const target = ['chrome91', 'edge91', 'firefox90', 'safari15', 'ios15'];

const files = [
  ...(await readdir(join(root, 'src'))).filter(name => name.endsWith('.js')).map(name => join('src', name)),
  ...(await readdir(root)).filter(name => name.endsWith('.css')).filter(name => name === 'app.bundle.css' || name === 'fonts.css'),
];

let before = 0;
let after = 0;
for (const file of files) {
  const path = join(root, file);
  const source = await readFile(path, 'utf8');
  const loader = file.endsWith('.css') ? 'css' : 'js';
  const result = await transform(source, {
    loader,
    minify: true,
    target,
    format: loader === 'js' ? 'esm' : undefined,
    legalComments: 'none',
    charset: 'utf8',
  });
  await writeFile(path, result.code);
  const gzBefore = gzipSync(source).length;
  const gzAfter = gzipSync(result.code).length;
  before += gzBefore;
  after += gzAfter;
  console.log(`${file.padEnd(28)} ${Math.round(gzBefore / 1024)} KB → ${Math.round(gzAfter / 1024)} KB (gzip)`);
}
console.log(`Tổng: ${Math.round(before / 1024)} KB → ${Math.round(after / 1024)} KB (gzip)`);
