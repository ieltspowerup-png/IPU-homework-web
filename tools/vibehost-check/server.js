// App kiểm tra Vibe Host. Chỉ dùng dữ liệu giả; không in chuỗi kết nối hay biến môi trường.
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { hostname } from 'node:os';
import { runChecks } from './checks.js';

const dir = process.env.DATA_DIR || '/app/store';
const read = path => { try { return readFileSync(path, 'utf8').trim(); } catch { return null; } };

// Mỗi lần khởi động ghi thêm một dòng. Sau khi deploy lại mà dòng cũ còn => thư mục lưu bền.
let disk;
try {
  mkdirSync(dir, { recursive: true });
  const boots = JSON.parse(read(`${dir}/boots.json`) || '[]');
  boots.push({ at: new Date().toISOString(), container: hostname() });
  writeFileSync(`${dir}/boots.json`, JSON.stringify(boots.slice(-20)));
  disk = { ok: true, boots: boots.slice(-20) };
} catch (error) { disk = { ok: false, detail: error.message }; }

async function database() {
  if (!process.env.DATABASE_URL) return 'chưa có biến DATABASE_URL';
  const { default: pg } = await import('pg');
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 8000 });
  try {
    await client.connect();
    return await runChecks(sql => client.query(sql));
  } catch (error) {
    return 'lỗi kết nối: ' + (error.code || error.name);
  } finally { await client.end().catch(() => {}); }
}

const page = `<!doctype html><meta charset="utf-8"><title>Kiểm tra Vibe Host</title>
<h1>Kiểm tra Vibe Host</h1><p>WebSocket: <b id="ws">đang thử…</b></p><pre id="out">đang thử…</pre>
<script>
const s = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws');
const show = t => document.getElementById('ws').textContent = t;
s.onmessage = e => show('ĐƯỢC (' + e.data + ')');
s.onerror = () => show('KHÔNG ĐƯỢC');
fetch('/check').then(r => r.json()).then(j => out.textContent = JSON.stringify(j, null, 2));
</script>`;

const server = createServer(async (req, res) => {
  if (req.url === '/check') {
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({
      node: process.version,
      dockerfileRieng: process.env.CUSTOM_DOCKERFILE === 'yes',
      gioiHanRam: read('/sys/fs/cgroup/memory.max'),
      thuMucLuu: disk,
      database: await database(),
    }));
    return;
  }
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  res.end(page);
});

// WebSocket tối giản: bắt tay rồi gửi một tin nhắn.
server.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key'];
  if (req.url !== '/ws' || !key) return socket.destroy();
  const accept = createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.on('error', () => {});
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  const text = Buffer.from('xin chao tu may chu');
  socket.write(Buffer.concat([Buffer.from([0x81, text.length]), text]));
  socket.setTimeout(30000, () => socket.destroy());
});

server.listen(process.env.PORT || 3000);
