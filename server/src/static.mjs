// Phục vụ giao diện web (public/app) cùng địa chỉ với API, nên không cần CORS.
// Danh sách tệp được lập MỘT lần lúc khởi động và chỉ trả đúng những tên có trong đó: địa chỉ người dùng gửi
// không bao giờ được ghép thành đường dẫn trên đĩa. Tệp ẩn, liên kết (symlink) và loại lạ không vào danh sách.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { gzipSync } from 'node:zlib';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};
const COMPRESS = new Set(['.html', '.js', '.css', '.svg']);

// Giáo án nhúng YouTube, Google Drive, Quizlet và ảnh từ nơi khác nên iframe, ảnh, âm thanh được lấy qua https.
// Mã chạy thì chỉ của chính máy chủ này. Thuộc tính style rải khắp giao diện nên phải cho 'unsafe-inline' ở style.
const HEADERS = {
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "media-src 'self' data: blob: https:",
    "font-src 'self' data:",
    "connect-src 'self' data: blob:",
    "frame-src 'self' blob: https:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'",
  ].join('; '),
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  // YouTube cần biết trang nhúng nên không dùng no-referrer.
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  // Trình duyệt bỏ qua khi đang chạy http.
  'Strict-Transport-Security': 'max-age=31536000',
};

function collect(directory, prefix = '', found = new Map()) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const file = join(directory, entry.name);
    if (entry.isDirectory()) collect(file, `${prefix}/${entry.name}`, found);
    else if (entry.isFile() && TYPES[extname(entry.name)]) found.set(`${prefix}/${entry.name}`, { file });
  }
  return found;
}

export function createStatic(directory) {
  const files = collect(directory);
  if (files.has('/index.html')) files.set('/', files.get('/index.html'));

  // Đọc và nén khi có người hỏi lần đầu rồi giữ trong bộ nhớ (cả web chỉ vài MB).
  function load(item) {
    if (!item.body) {
      const type = extname(item.file);
      const body = readFileSync(item.file);
      item.type = TYPES[type];
      item.tag = createHash('sha256').update(body).digest('base64url').slice(0, 22);
      item.packed = COMPRESS.has(type) ? gzipSync(body) : null;
      item.body = body;
    }
    return item;
  }

  // Trả false nếu không có tệp nào tên như vậy.
  return function serve(request, response, path, query) {
    const found = files.get(path);
    if (!found || (request.method !== 'GET' && request.method !== 'HEAD')) return false;
    const item = load(found);
    const gzip = item.packed && /\bgzip\b/.test(request.headers['accept-encoding'] || '');
    const tag = `"${item.tag}${gzip ? '-gz' : ''}"`;
    const headers = {
      ...HEADERS,
      'Content-Type': item.type,
      // Quy ước của web: sửa tệp thì tăng ?v= ở nơi nạp nó, nên địa chỉ có ?v= được giữ lâu.
      // Trang HTML và tệp không đánh số thì lần nào cũng hỏi lại (chỉ tốn một câu trả lời 304).
      'Cache-Control': query.has('v') && !item.type.startsWith('text/html') ? 'public, max-age=31536000, immutable' : 'no-cache',
      ETag: tag,
      ...(item.packed ? { Vary: 'Accept-Encoding' } : {}),
    };
    if (request.headers['if-none-match'] === tag) {
      response.writeHead(304, headers);
      response.end();
      return true;
    }
    const body = gzip ? item.packed : item.body;
    if (gzip) headers['Content-Encoding'] = 'gzip';
    headers['Content-Length'] = body.length;
    response.writeHead(200, headers);
    response.end(request.method === 'HEAD' ? undefined : body);
    return true;
  };
}
