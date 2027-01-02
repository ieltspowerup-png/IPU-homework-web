// Bọc pg.Pool cho cùng dạng với PGlite (dùng trong test).
async function transaction(client, fn) {
  // Đứt kết nối giữa hai câu lệnh phát sự kiện 'error'; không ai nghe thì Node tự thoát.
  const lost = () => { client.broken = true; };
  client.on('error', lost);
  try {
    return await run(client, fn);
  } finally {
    client.off('error', lost);
  }
}

async function run(client, fn) {
  await client.query('begin');
  try {
    const result = await fn({ query: (sql, params) => client.query(sql, params), exec: sql => client.query(sql) });
    await client.query('commit');
    return result;
  } catch (error) {
    await client.query('rollback').catch(() => { client.broken = true; });
    throw error;
  }
}

// Một kết nối cố định, cho migration.
export const singleConnection = client => ({
  query: (sql, params) => client.query(sql, params),
  exec: sql => client.query(sql),
  transaction: fn => transaction(client, fn),
});

export function pgDatabase(pool) {
  return {
    query: (sql, params) => pool.query(sql, params),
    exec: sql => pool.query(sql),
    async transaction(fn) {
      const client = await pool.connect();
      try {
        return await transaction(client, fn);
      } finally {
        client.release(client.broken);
      }
    },
  };
}
