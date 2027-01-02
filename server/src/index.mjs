// Khởi động: cập nhật database rồi mở cổng. Cấu hình: DATABASE_URL, PORT, FILES_DIR (thư mục lưu bền), TRUST_PROXY=1 khi sau reverse proxy.
// DATABASE_URL (quản trị) chỉ dùng để dựng database rồi đóng. Lúc chạy dùng hai tài khoản ít quyền.
import { createHmac } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import pg from 'pg';
import { createApp } from './app.mjs';
import { migrate } from './migrate.mjs';
import { pgDatabase, singleConnection } from './pg-db.mjs';

if (!process.env.DATABASE_URL) throw new Error('Thiếu biến môi trường DATABASE_URL.');
// Suy ra từ DATABASE_URL (vốn đã bí mật) nên bản cũ và bản mới lúc deploy dùng chung mật khẩu, không đá nhau.
const passwordFor = role => createHmac('sha256', process.env.DATABASE_URL).update(`ipu:${role}`).digest('hex');
const passwords = { authenticator: passwordFor('authenticator'), ipu_auth: passwordFor('ipu_auth') };

const admin = new pg.Client({ connectionString: process.env.DATABASE_URL });
admin.on('error', error => console.error('[IPU] mất kết nối database:', error.code || error.message));
await admin.connect();
try {
  const { applied } = await migrate(singleConnection(admin));
  console.log(`[IPU] database: chạy thêm ${applied.length} migration`);
  // Mật khẩu là chuỗi hex do máy sinh nên ghép vào lệnh được (ALTER ROLE không nhận tham số).
  for (const [role, password] of Object.entries(passwords)) await admin.query(`alter role ${role} login password '${password}'`);
} finally {
  await admin.end();
}

function poolFor(role) {
  const url = new URL(process.env.DATABASE_URL);
  url.username = role;
  url.password = passwords[role];
  const pool = new pg.Pool({ connectionString: url.href, max: role === 'authenticator' ? 10 : 4,
    connectionTimeoutMillis: 10_000, idle_in_transaction_session_timeout: 30_000 });
  pool.on('error', error => console.error('[IPU] mất kết nối database:', error.code || error.message));
  return pgDatabase(pool);
}

const filesDir = process.env.FILES_DIR || '/app/store/files';
await mkdir(filesDir, { recursive: true });
const port = Number(process.env.PORT) || 3000;
const app = createApp({ db: poolFor('authenticator'), authDb: poolFor('ipu_auth'), filesDir, filesSecret: passwordFor('files'), trustProxy: process.env.TRUST_PROXY === '1' });
createServer(app).listen(port, () => console.log(`[IPU] máy chủ nghe cổng ${port}`));
