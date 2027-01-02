// Kiểm tra PostgreSQL. Mọi thứ chạy trong một giao dịch rồi ROLLBACK: không để lại gì trong database.
export async function runChecks(query) {
  const tag = 'vhc_' + Math.random().toString(36).slice(2, 8);
  const app = `${tag}_app`, owner = `${tag}_schema`, results = [];
  async function check(name, fn) {
    await query('savepoint s');
    try {
      const detail = await fn();
      await query('release savepoint s');
      results.push({ name, ok: true, detail });
    } catch (error) {
      await query('rollback to savepoint s');
      await query('release savepoint s');
      results.push({ name, ok: false, detail: error.message });
    }
  }
  const one = async sql => (await query(sql)).rows[0];
  const expect = (cond, message) => { if (!cond) throw new Error(message); };

  await query('begin');
  try {
    await check('Phiên bản PostgreSQL', async () => (await one('select version() as v')).v);
    await check('Quyền của user database', async () => JSON.stringify(await one(
      'select rolsuper, rolcreaterole, rolcreatedb, rolbypassrls, rolreplication from pg_roles where rolname = current_user')));
    await check('wal_level (realtime cần "logical")', async () => (await one("select current_setting('wal_level') as w")).w);
    await check('CREATE ROLE', async () => { await query(`create role ${app} nologin`); return 'được'; });
    await check('CREATE ROLE ... LOGIN NOINHERIT (như authenticator)', async () => {
      await query(`create role ${tag}_auth login noinherit`); return 'được'; });
    await check('CREATE ROLE ... BYPASSRLS (như service_role)', async () => {
      await query(`create role ${tag}_svc nologin bypassrls`); return 'được'; });
    await check('GRANT + SET ROLE', async () => {
      await query(`grant ${app} to current_user`);
      await query(`set local role ${app}`);
      const now = (await one('select current_user as u')).u;
      await query('reset role');
      expect(now === app, 'SET ROLE không đổi user'); return 'được';
    });
    await check('CREATE SCHEMA', async () => { await query(`create schema ${owner}`); return 'được'; });
    await check('RLS + security definer', async () => {
      await query(`create table ${owner}.t (who text)`);
      await query(`insert into ${owner}.t values ('a'), ('b')`);
      await query(`alter table ${owner}.t enable row level security`);
      await query(`create policy p on ${owner}.t for select using (who = 'a')`);
      await query(`create function ${owner}.total() returns int language sql security definer
        set search_path = '' as 'select count(*)::int from ${owner}.t'`);
      await query(`grant usage on schema ${owner} to ${app}`);
      await query(`grant select on ${owner}.t to ${app}`);
      await query(`set local role ${app}`);
      const seen = (await one(`select count(*)::int as n from ${owner}.t`)).n;
      const total = (await one(`select ${owner}.total() as n`)).n;
      await query('reset role');
      expect(seen === 1 && total === 2, `thấy ${seen} dòng (cần 1), hàm đếm ${total} (cần 2)`);
      return 'RLS chặn đúng, hàm security definer chạy đúng';
    });
    await check('pgcrypto', async () => {
      await query('create extension if not exists pgcrypto');
      const r = await one("select crypt('mk-gia', h) = h as ok from (select crypt('mk-gia', gen_salt('bf')) as h) x");
      expect(r.ok, 'băm mật khẩu sai'); return 'được';
    });
    await check('Extension có sẵn (pg_cron, pg_net)', async () => (await one(
      "select coalesce(string_agg(name, ', '), 'không có') as n from pg_available_extensions where name in ('pg_cron','pg_net')")).n);
  } finally {
    await query('rollback');
  }
  return results;
}
