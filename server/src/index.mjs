// Khởi động: cập nhật database rồi mở cổng. Cấu hình: DATABASE_URL, PORT, TRUST_PROXY=1 khi sau reverse proxy.
import { createServer } from 'node:http';
import pg from 'pg';
import { createApp } from './app.mjs';
import { migrate } from './migrate.mjs';
import { pgDatabase } from './pg-db.mjs';

if (!process.env.DATABASE_URL) throw new Error('Thiếu biến môi trường DATABASE_URL.');
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 10 });
pool.on('error', error => console.error('[IPU] mất kết nối database:', error.code || error.message));
const db = pgDatabase(pool);

// Migration chạy trên một kết nối riêng: các file có thể đổi thiết lập của phiên.
const client = await pool.connect();
try {
  const { applied } = await migrate({ query: (sql, params) => client.query(sql, params), exec: sql => client.query(sql) });
  console.log(`[IPU] database: chạy thêm ${applied.length} migration`);
} finally {
  client.release(true);
}

const port = Number(process.env.PORT) || 3000;
createServer(createApp({ db, trustProxy: process.env.TRUST_PROXY === '1' })).listen(port, () => console.log(`[IPU] máy chủ nghe cổng ${port}`));
