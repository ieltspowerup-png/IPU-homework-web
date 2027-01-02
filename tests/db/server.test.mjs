// Máy chủ riêng, chạy trên PGlite.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { createApp } from '../../server/src/app.mjs';
import { asUser } from '../../server/src/db.mjs';
import { migrate } from '../../server/src/migrate.mjs';
import { migrationFiles } from './supabase-harness.mjs';

const USER = '00000000-0000-4000-8000-00000000a001';
const BANNED = '00000000-0000-4000-8000-00000000a002';
const PASSWORD = 'mat-khau-thu-123';
const STAFF = '00000000-0000-4000-8000-00000000a003';
const EMPTY = '00000000-0000-4000-8000-00000000a004';
let db, server, base, first;

before(async () => {
  db = await PGlite.create({ extensions: { pgcrypto } });
  first = await migrate(db);
  for (const [id, email] of [[USER, 'thu@ipu.test'], [BANNED, 'khoa@ipu.test']]) {
    await db.query(`insert into auth.users (id, email, encrypted_password) values ($1, $2, crypt($3, gen_salt('bf', 6)))`, [id, email, PASSWORD]);
  }
  await db.query(`insert into auth.users (id, email, encrypted_password) values ($1, 'nhan-su@ipu.test', crypt($2, gen_salt('bf', 6))), ($3, 'rong@ipu.test', '')`, [STAFF, PASSWORD, EMPTY]);
  await db.query(`insert into public.accounts (id, email, display_name) values ($1, 'nhan-su@ipu.test', 'Nhân sự thử') on conflict (id) do nothing`, [STAFF]);
  // Chạy phần đăng nhập đúng bằng quyền của ipu_auth, để thiếu quyền nào là test báo.
  const authDb = { query: (sql, params) => db.transaction(async tx => { await tx.exec('set local role ipu_auth'); return tx.query(sql, params); }) };
  server = createServer(createApp({ db, authDb, logger: { error: (...a) => console.error(...a) } }));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { server?.close(); await db?.close(); });

async function call(method, path, { body, token, type = 'application/json' } = {}) {
  const response = await fetch(base + path, {
    method,
    headers: { ...(body ? { 'Content-Type': type } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: response.status, body: await response.json() };
}
const login = (email, password = PASSWORD) => call('POST', '/api/auth/login', { body: { email, password } });

test('chạy đủ migration một lần, khởi động lại không chạy lại', async () => {
  assert.deepEqual(first.applied, await migrationFiles());
  assert.deepEqual((await migrate(db)).applied, []);
});

test('asUser hạ quyền đúng và không đọc được mật khẩu hay phiên', async () => {
  const who = await asUser(db, USER, async tx => (await tx.query('select current_user as role, auth.uid() as id')).rows[0]);
  assert.deepEqual(who, { role: 'authenticated', id: USER });
  assert.equal(await asUser(db, null, async tx => (await tx.query('select current_user as role')).rows[0].role), 'anon');
  for (const table of ['auth.users', 'ipu_server.sessions']) {
    await assert.rejects(asUser(db, USER, tx => tx.query(`select * from ${table}`)), /permission denied/);
  }
  assert.equal((await db.query('select current_user as role')).rows[0].role, 'postgres');
});

test('đăng nhập, xem mình, đăng xuất', async () => {
  const ok = await login('  THU@ipu.test ');
  assert.equal(ok.status, 200);
  const token = ok.body.access_token;
  assert.equal((await call('GET', '/api/auth/user', { token })).body.user.id, USER);
  const stored = (await db.query('select token_hash from ipu_server.sessions')).rows;
  assert.ok(stored.every(row => row.token_hash !== token));
  await call('POST', '/api/auth/logout', { token });
  assert.equal((await call('GET', '/api/auth/user', { token })).status, 401);
  assert.equal((await call('GET', '/api/auth/user')).status, 401);
});

test('sai mật khẩu và email lạ trả lời giống nhau, thử nhiều lần bị chặn', async () => {
  const wrong = await login('thu@ipu.test', 'sai-roi-1');
  const unknown = await login('khong-co@ipu.test', 'sai-roi-1');
  assert.equal(wrong.status, 400);
  assert.deepEqual(wrong.body, unknown.body);
  const burst = await Promise.all(Array.from({ length: 12 }, () => login('dich@ipu.test', 'x')));
  assert.equal(burst.filter(item => item.status === 429).length, 7);
});

test('tài khoản bị khoá mất phiên ngay', async () => {
  const token = (await login('khoa@ipu.test')).body.access_token;
  await db.query(`update auth.users set banned_until = now() + interval '1 day' where id = $1`, [BANNED]);
  assert.equal((await call('GET', '/api/auth/user', { token })).status, 401);
  assert.equal((await login('khoa@ipu.test')).status, 400);
});

test('đổi mật khẩu huỷ các phiên khác, giữ phiên đang dùng', async () => {
  const one = (await login('thu@ipu.test')).body.access_token;
  const two = (await login('thu@ipu.test')).body.access_token;
  assert.equal((await call('POST', '/api/auth/password', { token: one, body: { password: 'ngan' } })).status, 400);
  assert.equal((await call('POST', '/api/auth/password', { token: one, body: { password: 'mat-khau-moi-456' } })).status, 200);
  assert.equal((await call('GET', '/api/auth/user', { token: one })).status, 200);
  assert.equal((await call('GET', '/api/auth/user', { token: two })).status, 401);
  assert.equal((await login('thu@ipu.test')).status, 400);
  assert.equal((await login('thu@ipu.test', 'mat-khau-moi-456')).status, 200);
});

test('yêu cầu hỏng bị từ chối gọn', async () => {
  assert.equal((await call('POST', '/api/auth/login', { body: { email: 'a' }, type: 'text/plain' })).status, 415);
  assert.equal((await call('POST', '/api/auth/login', { body: { email: 'x'.repeat(70000) } })).status, 413);
  assert.equal((await call('GET', '/api/khong-co')).status, 404);
  assert.equal((await call('GET', '/api/health')).status, 200);
});

test('tài khoản máy chủ lúc chạy không leo được lên quyền cao', async () => {
  await db.exec('set session authorization authenticator');
  try {
    await db.exec('set role authenticated; reset role');
    assert.equal((await db.query('select current_user as role')).rows[0].role, 'authenticator');
    for (const role of ['service_role', 'ipu_auth', 'ipu_owner']) await assert.rejects(db.exec(`set role ${role}`), /permission denied/);
    await assert.rejects(db.query('select * from auth.users'), /permission denied/);
  } finally {
    await db.exec('set session authorization postgres'); // PGlite không khôi phục bằng RESET
  }
});

test('hàm security definer không thuộc superuser', async () => {
  const { rows } = await db.query(`select count(*)::int as bad from pg_proc p join pg_roles r on r.oid = p.proowner
    where p.prosecdef and p.pronamespace = 'public'::regnamespace and r.rolsuper`);
  assert.equal(rows[0].bad, 0);
});

test('nhân sự bị khoá trong web mất phiên và không đăng nhập được', async () => {
  const token = (await login('nhan-su@ipu.test')).body.access_token;
  assert.ok(token);
  await db.query('update public.accounts set active = false where id = $1', [STAFF]);
  assert.equal((await call('GET', '/api/auth/user', { token })).status, 401);
  assert.equal((await login('nhan-su@ipu.test')).status, 400);
  await db.query('update public.accounts set active = true where id = $1', [STAFF]);
});

test('đặt lại mật khẩu thẳng trong database cũng huỷ phiên', async () => {
  const token = (await login('nhan-su@ipu.test')).body.access_token;
  await db.query(`update auth.users set encrypted_password = crypt('dat-lai-789', gen_salt('bf', 6)) where id = $1`, [STAFF]);
  assert.equal((await call('GET', '/api/auth/user', { token })).status, 401);
});

test('mật khẩu rỗng trong database trả lời như sai mật khẩu', async () => {
  assert.equal((await login('rong@ipu.test', 'gi-cung-duoc')).status, 400);
});

test('đăng nhập đúng nhiều lần từ một mạng không bị chặn', async () => {
  for (let i = 0; i < 35; i += 1) assert.equal((await login('nhan-su@ipu.test', 'dat-lai-789')).status, 200);
});

test('migration hỏng giữa chừng không để lại gì', async () => {
  const { mkdtemp, writeFile, rm } = await import('node:fs/promises');
  const { pathToFileURL } = await import('node:url');
  const { tmpdir } = await import('node:os');
  const folder = await mkdtemp(`${tmpdir()}/ipu-mig-`);
  try {
    await writeFile(`${folder}/999_hong.sql`, 'create table public.do_dang (id int); select 1/0;');
    await assert.rejects(migrate(db, { directory: pathToFileURL(`${folder}/`) }), /division by zero/);
    assert.equal((await db.query(`select to_regclass('public.do_dang') as t`)).rows[0].t, null);
    assert.equal((await db.query('select current_user as role')).rows[0].role, 'postgres');
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});
