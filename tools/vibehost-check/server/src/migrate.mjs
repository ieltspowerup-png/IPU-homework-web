// Dựng hoặc cập nhật database. `db` là MỘT kết nối quản trị: { exec(sql), query(sql, params), transaction(fn) }
// (PGlite có sẵn; pg dùng singleConnection trong pg-db.mjs).
import { readdir, readFile } from 'node:fs/promises';

const sqlFile = name => readFile(new URL(`../sql/${name}`, import.meta.url), 'utf8');
export const MIGRATIONS = new URL('../../supabase/migrations/', import.meta.url);
const LOCK = 7261001; // hai máy chủ khởi động cùng lúc thì cái sau đợi

export async function migrate(db, { directory = MIGRATIONS } = {}) {
  await db.query('select pg_advisory_lock($1)', [LOCK]);
  try {
    await db.exec(await sqlFile('bootstrap.sql'));
    await db.exec('set role ipu_owner');
    await db.exec(await sqlFile('compat.sql'));
    const done = new Set((await db.query('select name from ipu_server.migrations')).rows.map(row => row.name));
    const applied = [];
    for (const name of (await readdir(directory)).filter(file => file.endsWith('.sql')).sort()) {
      if (done.has(name)) continue;
      const sql = await readFile(new URL(name, directory), 'utf8');
      // Lệnh và dấu "đã chạy" cùng một giao dịch: bị ngắt giữa chừng thì không còn gì dở dang.
      await db.transaction(async tx => {
        // Trigger hoãn (changes.sql) phải chạy ngay, không thì lệnh đổi bảng sau khi ghi dữ liệu bị từ chối.
        await tx.exec('set constraints all immediate');
        // Vì chạy ngay, trigger báo thay đổi sẽ giữ khoá dòng đếm tới hết migration: tắt nó, báo một lần ở cuối.
        await tx.exec("set local ipu.migrating = 'on'");
        await tx.exec(sql);
        await tx.query('insert into ipu_server.migrations (name) values ($1)', [name]);
      });
      applied.push(name);
    }
    await db.exec(await sqlFile('grants.sql'));
    await db.exec(await sqlFile('changes.sql'));
    if (applied.length) await db.exec(`update ipu_server.changes set version = version + 1 where scope in ('staff', 'shared')`);
    return { applied };
  } finally {
    await db.exec('reset role');
    await db.query('select pg_advisory_unlock($1)', [LOCK]);
  }
}
