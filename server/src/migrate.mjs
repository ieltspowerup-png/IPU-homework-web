// Dựng hoặc cập nhật database: lớp tương thích trước, rồi các migration chưa chạy, theo thứ tự tên.
// `db` là kết nối quản trị: { exec(sql), query(sql, params), transaction(fn) } (PGlite có sẵn, pg dùng pg-db.mjs).
import { readdir, readFile } from 'node:fs/promises';

const COMPAT = new URL('../sql/compat.sql', import.meta.url);
export const MIGRATIONS = new URL('../../supabase/migrations/', import.meta.url);

export async function migrate(db, { directory = MIGRATIONS } = {}) {
  await db.exec(await readFile(COMPAT, 'utf8'));
  const done = new Set((await db.query('select name from ipu_server.migrations')).rows.map(row => row.name));
  const applied = [];
  for (const name of (await readdir(directory)).filter(file => file.endsWith('.sql')).sort()) {
    if (done.has(name)) continue;
    const sql = await readFile(new URL(name, directory), 'utf8');
    // Một file gồm nhiều lệnh, chạy như SQL Editor của Supabase. Hỏng thì dừng, không ghi là đã chạy.
    await db.exec(sql);
    await db.query('insert into ipu_server.migrations (name) values ($1)', [name]);
    applied.push(name);
  }
  return { applied };
}
