// Bọc pg.Pool cho cùng dạng với PGlite (dùng trong test).
export function pgDatabase(pool) {
  return {
    query: (sql, params) => pool.query(sql, params),
    exec: sql => pool.query(sql),
    async transaction(fn) {
      const client = await pool.connect();
      let broken;
      try {
        await client.query('begin');
        const result = await fn({ query: (sql, params) => client.query(sql, params), exec: sql => client.query(sql) });
        await client.query('commit');
        return result;
      } catch (error) {
        await client.query('rollback').catch(failure => { broken = failure; });
        throw error;
      } finally {
        client.release(broken);
      }
    },
  };
}
