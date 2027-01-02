// Máy chủ riêng, chạy trên PGlite.
import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import http, { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { after, before, test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { createApp } from '../../server/src/app.mjs';
import { asUser } from '../../server/src/db.mjs';
import { migrate } from '../../server/src/migrate.mjs';
import { migrationFiles } from './supabase-harness.mjs';

const TEACHER = '00000000-0000-4000-8000-00000000a005';

const USER = '00000000-0000-4000-8000-00000000a001';
const BANNED = '00000000-0000-4000-8000-00000000a002';
const PASSWORD = 'mat-khau-thu-123';
const STAFF = '00000000-0000-4000-8000-00000000a003';
const EMPTY = '00000000-0000-4000-8000-00000000a004';
let db, server, base, first, filesDir;
const asked_sql = [];
let google = async () => { throw new Error('chưa đặt'); };
const BOSS = '00000000-0000-4000-8000-00000000a006';
const ADVISOR = '00000000-0000-4000-8000-00000000a007';

before(async () => {
  db = await PGlite.create({ extensions: { pgcrypto } });
  first = await migrate(db);
  for (const [id, email] of [[USER, 'thu@ipu.test'], [BANNED, 'khoa@ipu.test']]) {
    await db.query(`insert into auth.users (id, email, encrypted_password) values ($1, $2, crypt($3, gen_salt('bf', 6)))`, [id, email, PASSWORD]);
  }
  await db.query(`insert into auth.users (id, email, encrypted_password) values ($1, 'nhan-su@ipu.test', crypt($2, gen_salt('bf', 6))), ($3, 'rong@ipu.test', '')`, [STAFF, PASSWORD, EMPTY]);
  await db.query(`insert into public.accounts (id, email, display_name) values ($1, 'nhan-su@ipu.test', 'Nhân sự thử') on conflict (id) do nothing`, [STAFF]);
  await db.query(`insert into auth.users (id, email, encrypted_password) values ($1, 'gv@ipu.test', crypt($2, gen_salt('bf', 6)))`, [TEACHER, PASSWORD]);
  await db.query(`insert into public.accounts (id, email, display_name) values ($1, 'gv@ipu.test', 'Giáo viên thử') on conflict (id) do nothing`, [TEACHER]);
  await db.query(`insert into public.account_roles (account_id, role) values ($1, 'teacher') on conflict do nothing`, [TEACHER]);
  await db.exec(`set role ipu_owner;
    create function public.thu_kieu(p_list text[], p_doc jsonb, p_them int default 1) returns jsonb language sql as
      $$ select jsonb_build_object('n', cardinality(p_list), 'a', p_doc -> 'a', 'them', p_them) $$;
    create function public.thu_bang(p_n int) returns table (i int, chan boolean) language sql as
      $$ select g, g % 2 = 0 from generate_series(1, p_n) g $$;
    create function public.thu_rong() returns void language sql as $$ select $$;
    reset role;`);
  // Chạy phần đăng nhập đúng bằng quyền của ipu_auth, để thiếu quyền nào là test báo.
  const asAuth = fn => db.transaction(async tx => { await tx.exec('set local role ipu_auth'); return fn(tx); });
  const authDb = { query: (sql, params) => { asked_sql.push(sql); return asAuth(tx => tx.query(sql, params)); }, transaction: asAuth };
  filesDir = await mkdtemp(`${tmpdir()}/ipu-files-`);
  server = createServer(createApp({ db, authDb, filesDir, filesSecret: 'bi-mat-thu', fetchDocs: (...a) => google(...a), logger: { error: (...a) => console.error(...a) } }));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { server?.close(); await db?.close(); await rm(filesDir, { recursive: true, force: true }); });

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
  assert.equal((await call('POST', '/api/auth/password', { token: one, body: { password: 'ngan5' } })).status, 400);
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
  const { writeFile } = await import('node:fs/promises');
  const { pathToFileURL } = await import('node:url');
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

test('máy chủ đã chạy vẫn nhận được migration vừa ghi dữ liệu vừa đổi bảng', async () => {
  const { writeFile } = await import('node:fs/promises');
  const { pathToFileURL } = await import('node:url');
  const folder = await mkdtemp(`${tmpdir()}/ipu-mig-`);
  try {
    // Lúc này trigger báo thay đổi (hoãn tới cuối giao dịch) đã gắn vào bảng.
    // Trong lúc migration chạy, dòng đếm không được đụng tới: giữ khoá nó là mọi lệnh ghi của người dùng phải xếp hàng.
    const staff = async () => Number((await db.query(`select version from ipu_server.changes where scope = 'staff'`)).rows[0].version);
    const before = await staff();
    await writeFile(`${folder}/999_sua.sql`, `create temp table truoc as select version from ipu_server.changes where scope = 'staff';
      insert into public.curricula (curriculum_id, name, level_name, session_count) values ('GA-MIG', 'x', 'y', 1);
      alter table public.curricula add column thu_cot int;
      delete from public.curricula where curriculum_id = 'GA-MIG';
      alter table public.curricula drop column thu_cot;
      do $x$ begin if (select version from ipu_server.changes where scope = 'staff') <> (select version from truoc) then raise exception 'đã giữ khoá dòng đếm'; end if; end $x$;
      drop table truoc;`);
    assert.deepEqual((await migrate(db, { directory: pathToFileURL(`${folder}/`) })).applied, ['999_sua.sql']);
    assert.equal(await staff(), before + 1); // xong thì vẫn báo cho web đọc lại
  } finally {
    await db.query(`delete from ipu_server.migrations where name = '999_sua.sql'`);
    await rm(folder, { recursive: true, force: true });
  }
});

const data = (token, body) => call('POST', '/api/data', { token, body });

test('phiên đang dùng được gia hạn, để học viên viết lâu không bị văng ra giữa chừng', async () => {
  const token = await staffToken('00000000-0000-4000-8000-00000000a009', 'lau@ipu.test', 'academic');
  const hoursLeft = async () => Number((await db.query(`select extract(epoch from max(expires_at) - now()) / 3600 as h from ipu_server.sessions where user_id = '00000000-0000-4000-8000-00000000a009'`)).rows[0].h);
  const setLeft = interval => db.query(`update ipu_server.sessions set expires_at = now() + interval '${interval}' where user_id = '00000000-0000-4000-8000-00000000a009'`);
  await setLeft('5 minutes');
  assert.equal((await call('GET', '/api/auth/user', { token })).status, 200);
  assert.ok(await hoursLeft() > 11);
  await setLeft('20 days'); // "ghi nhớ đăng nhập" không bị rút ngắn
  await call('GET', '/api/auth/user', { token });
  assert.ok(await hoursLeft() > 400);
  await setLeft('-1 minute'); // đã hết hạn thì không sống lại
  assert.equal((await call('GET', '/api/auth/user', { token })).status, 401);
});

test('đổi mật khẩu nhận từ 6 ký tự như web; dữ liệu lớn được nén', async () => {
  const token = await staffToken('00000000-0000-4000-8000-00000000a008', 'nen@ipu.test', 'academic');
  assert.equal((await call('POST', '/api/auth/password', { token, body: { password: 'sau123' } })).status, 200);
  const ask = body => fetch(`${base}/api/data`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, 'Accept-Encoding': 'gzip' }, body: JSON.stringify(body) });
  await db.query(`insert into public.curricula (curriculum_id, name, level_name, session_count) select 'GA-NEN-' || g, repeat('bài học ', 20), 'x', 24 from generate_series(1, 30) g`);
  const big = await ask({ op: 'select', table: 'curricula' });
  assert.equal(big.headers.get('content-encoding'), 'gzip');
  assert.equal(big.headers.get('vary'), 'Accept-Encoding');
  assert.ok((await big.json()).data.length >= 30);
  const small = await ask({ op: 'select', table: 'curricula', limit: 0 });
  assert.equal(small.headers.get('content-encoding'), null);
  await db.query(`delete from public.curricula where curriculum_id like 'GA-NEN-%'`);
});

test('dữ liệu: thêm, đọc, sửa, ghi đè, xoá theo đúng luật RLS', async () => {
  const token = (await login('gv@ipu.test')).body.access_token;
  const made = await data(token, { op: 'insert', table: 'teacher_document_folders', values: { teacher_account_id: TEACHER, parent_id: null, name: 'Một' }, returning: true, one: 'single' });
  assert.equal(made.status, 200, JSON.stringify(made.body));
  const id = made.body.data.id;
  const plain = await data(token, { op: 'insert', table: 'teacher_document_folders', values: [{ teacher_account_id: TEACHER, name: 'Hai' }] });
  assert.deepEqual(plain.body, { data: null });
  const list = await data(token, { op: 'select', table: 'teacher_document_folders', columns: 'id, name', where: { teacher_account_id: TEACHER }, order: ['name', { ascending: false }], limit: 5 });
  assert.deepEqual(list.body.data.map(row => row.name), ['Một', 'Hai']);
  const changed = await data(token, { op: 'update', table: 'teacher_document_folders', values: { name: 'Đổi' }, where: { id }, returning: 'id, name', one: 'single' });
  assert.deepEqual(changed.body.data, { id, name: 'Đổi' });
  const upserted = await data(token, { op: 'upsert', table: 'teacher_document_folders', values: { id, teacher_account_id: TEACHER, name: 'Đè' }, returning: true, one: 'single' });
  assert.equal(upserted.body.data.name, 'Đè', JSON.stringify(upserted.body));
  assert.deepEqual((await data(null, { op: 'select', table: 'teacher_document_folders' })).body.data, []);
  assert.equal((await data(null, { op: 'insert', table: 'teacher_document_folders', values: { teacher_account_id: TEACHER, name: 'Lén' } })).status, 403);
  const removed = await data(token, { op: 'delete', table: 'teacher_document_folders', where: { id }, returning: true });
  assert.equal(removed.body.data.length, 1);
  assert.equal((await data(token, { op: 'select', table: 'teacher_document_folders', where: { id }, one: 'single' })).body.error.code, 'PGRST116');
  assert.equal((await data(token, { op: 'select', table: 'teacher_document_folders', where: { id }, one: 'maybeSingle' })).body.data, null);
});

test('dữ liệu: đọc lồng vai trò, ngày giờ theo UTC', async () => {
  const token = (await login('gv@ipu.test')).body.access_token;
  const me = await data(token, { op: 'select', table: 'accounts', columns: 'display_name, active, account_roles(role), created_at', where: { id: TEACHER }, one: 'single' });
  assert.deepEqual(me.body.data.account_roles, [{ role: 'teacher' }], JSON.stringify(me.body));
  assert.match(me.body.data.created_at, /\+00:00$/);
});

test('dữ liệu: gọi hàm với mảng, jsonb, bảng và void', async () => {
  const token = (await login('gv@ipu.test')).body.access_token;
  const rpc = (fn, args) => data(token, { op: 'rpc', fn, args });
  assert.deepEqual((await rpc('thu_kieu', { p_list: ['a', 'b'], p_doc: { a: [1] } })).body.data, { n: 2, a: [1], them: 1 });
  assert.deepEqual((await rpc('thu_bang', { p_n: 2 })).body.data, [{ i: 1, chan: false }, { i: 2, chan: true }]);
  assert.deepEqual((await rpc('thu_rong')).body, { data: null });
  assert.equal((await rpc('thu_bang', { khac: 1 })).body.error.code, 'PGRST202');
  assert.equal((await rpc('crypt', {})).body.error.code, 'PGRST202');
});

test('dữ liệu: tên lạ, xoá sửa không điều kiện, mã phiên sai đều bị từ chối', async () => {
  const token = (await login('gv@ipu.test')).body.access_token;
  for (const body of [
    { op: 'select', table: 'auth.users' }, { op: 'select', table: 'pg_authid' },
    { op: 'select', table: 'accounts', columns: 'id, (select 1)' },
    { op: 'select', table: 'accounts', where: { 'id" or true --': 1 } },
    { op: 'select', table: 'accounts', order: ['id; drop table x'] },
    { op: 'select', table: 'accounts', limit: '1; select 1' },
    { op: 'delete', table: 'teacher_document_folders' },
    { op: 'update', table: 'teacher_document_folders', values: { name: 'x' }, where: {} },
    { op: 'drop', table: 'accounts' }, { op: 'rpc', fn: 'thu_bang"(1); --' },
  ]) assert.equal((await data(token, body)).status, 400, JSON.stringify(body));
  assert.equal((await data('x'.repeat(43), { op: 'select', table: 'accounts' })).status, 401);
});

test('dữ liệu: đọc theo trang, trường lạ bị từ chối, có giới hạn thời gian', async () => {
  const token = (await login('gv@ipu.test')).body.access_token;
  await data(token, { op: 'insert', table: 'teacher_document_folders', values: ['a', 'b', 'c'].map(name => ({ teacher_account_id: TEACHER, name: `trang-${name}` })) });
  const read = extra => data(token, { op: 'select', table: 'teacher_document_folders', columns: 'name', order: ['name', { ascending: true }], ...extra });
  const all = (await read({})).body.data;
  assert.deepEqual((await read({ limit: 2, offset: 1 })).body.data, all.slice(1, 3));
  assert.equal((await data(token, { op: 'select', table: 'accounts', range: [0, 1] })).status, 400);
  const limits = await asUser(db, null, async tx => (await tx.query(`select current_setting('statement_timeout') as s, current_setting('lock_timeout') as l`)).rows[0]);
  assert.deepEqual(limits, { s: '3s', l: '5s' });
});

test('lỗi của máy chủ không lộ chi tiết ra ngoài', async () => {
  const logged = [];
  const broken = { transaction: async () => { throw Object.assign(new Error('password authentication failed for user "authenticator"'), { code: '28P01' }); } };
  const other = createServer(createApp({ db: broken, authDb: db, logger: { error: (...a) => logged.push(a) } }));
  await new Promise(done => other.listen(0, '127.0.0.1', done));
  try {
    const response = await fetch(`http://127.0.0.1:${other.address().port}/api/data`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"op":"select","table":"accounts"}' });
    assert.equal(response.status, 500);
    assert.doesNotMatch(await response.text(), /authenticator/);
    assert.equal(logged.length, 1);
  } finally { other.close(); }
});

const store = (path, { method = 'GET', token, body, type, headers = {} } = {}) => fetch(`${base}/storage/v1/object/${path}`, {
  method, body,
  headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(type ? { 'Content-Type': type } : {}), ...headers },
});
const json = (path, method, token, value) => store(path, { method, token, type: 'application/json', body: JSON.stringify(value) });

test('kho tệp: tải lên, đọc, link ký, xoá theo quyền', async () => {
  const token = (await login('gv@ipu.test')).body.access_token;
  const other = (await login('nhan-su@ipu.test', 'dat-lai-789')).body.access_token;
  const path = `ipu-teacher-documents/${TEACHER}/b%C3%A0i%201.pdf`;
  const name = `${TEACHER}/bài 1.pdf`;
  const put = (extra = {}) => store(path, { method: 'POST', token, type: 'application/pdf', body: 'noi-dung-1', ...extra });
  assert.equal((await put()).status, 200);
  assert.equal((await put()).status, 409);
  assert.equal((await put({ token: other })).status, 403);
  assert.equal((await put({ token: undefined })).status, 401);
  assert.equal((await readdir(`${filesDir}/ipu-teacher-documents`)).length, 1);
  // Bảng teacher_documents quyết định ai đọc được.
  const folder = (await db.query(`insert into public.teacher_document_folders (teacher_account_id, name) values ($1, 'kho') returning id`, [TEACHER])).rows[0].id;
  const record = (title, storagePath) => db.query(`insert into public.teacher_documents (folder_id, name, source_kind, storage_path) values ($1, $2, 'uploaded_file', $3)`, [folder, title, storagePath]);
  await record('bài 1.pdf', name);
  // Ghi đè cần quyền đọc, thêm và sửa, như Supabase.
  assert.equal((await put({ headers: { 'x-upsert': 'true' }, body: 'noi-dung-22' })).status, 200);
  assert.equal((await readdir(`${filesDir}/ipu-teacher-documents`)).length, 1);
  assert.equal(await (await store(path, { token })).text(), 'noi-dung-22');
  assert.equal((await store(path, { token: other })).status, 404);
  assert.equal((await store(path)).status, 401);
  assert.equal((await store(`public/${path}`)).status, 404);

  const signed = await (await json('sign/ipu-teacher-documents', 'POST', token, { paths: [name, 'khong/co'], expiresIn: 60 })).json();
  assert.equal(signed[1].signedURL, null);
  const link = `${base}/storage/v1${signed[0].signedURL}`;
  const got = await fetch(link);
  assert.equal(await got.text(), 'noi-dung-22');
  assert.equal(got.headers.get('content-disposition'), null);
  assert.equal((await fetch(link, { headers: { Range: 'bytes=0-3' } })).status, 206);
  assert.match((await fetch(`${link}&download=a.pdf`)).headers.get('content-disposition'), /attachment/);
  assert.equal((await fetch(link.replace(/.$/, c => (c === 'A' ? 'B' : 'A')))).status, 400);
  assert.equal((await fetch(link.replace('b%C3%A0i%201', 'khac'))).status, 400);
  const denied = await (await json('sign/ipu-teacher-documents', 'POST', other, { paths: [name], expiresIn: 60 })).json();
  assert.equal(denied[0].signedURL, null);

  assert.deepEqual(await (await json('ipu-teacher-documents', 'DELETE', other, { prefixes: [name] })).json(), []);
  assert.equal((await (await json('ipu-teacher-documents', 'DELETE', token, { prefixes: [name] })).json()).length, 1);
  assert.equal((await fetch(link)).status, 404);
  assert.deepEqual(await readdir(`${filesDir}/ipu-teacher-documents`), []);
});

test('kho tệp: loại tệp, dung lượng, đường dẫn xấu, HTML không chạy trong trang', async () => {
  const token = (await login('gv@ipu.test')).body.access_token;
  assert.equal((await store(`ipu-speaking-feedback/${TEACHER}/a.txt`, { method: 'POST', token, type: 'text/html', body: 'x' })).status, 415);
  await db.exec(`update storage.buckets set file_size_limit = 5 where id = 'ipu-student-extra'`);
  assert.equal((await store('ipu-student-extra/a/b/c.png', { method: 'POST', token, type: 'image/png', body: 'qua-lon-roi' })).status, 413);
  for (const bad of ['a/%2E%2E/b', 'a//b', 'a/%5C/b', '%ZZ']) {
    const response = await new Promise((done, reject) => {
      const { request } = http;
      // Đưa đường dẫn nguyên văn, vì phân tích URL sẽ tự gộp "..".
      request({ host: '127.0.0.1', port: server.address().port, path: `/storage/v1/object/ipu-teacher-documents/${bad}`, method: 'POST', headers: { Authorization: `Bearer ${token}` } }, done).on('error', reject).end('x');
    });
    assert.equal(response.statusCode, 400, bad);
  }
  assert.equal((await store('khong-co/a', { method: 'POST', token, body: 'x' })).status, 404);
  assert.equal((await store(`ipu-teacher-documents/${TEACHER}/x.html`, { method: 'POST', token, type: 'text/html', body: '<script>1</script>' })).status, 200);
  const folder = (await db.query(`insert into public.teacher_document_folders (teacher_account_id, name) values ($1, 'kho-2') returning id`, [TEACHER])).rows[0].id;
  await db.query(`insert into public.teacher_documents (folder_id, name, source_kind, storage_path) values ($1, 'x.html', 'uploaded_file', $2)`, [folder, `${TEACHER}/x.html`]);
  const page = await store(`ipu-teacher-documents/${TEACHER}/x.html`, { token });
  assert.match(page.headers.get('content-disposition'), /attachment/);
  assert.match(page.headers.get('content-security-policy'), /sandbox/);
});

test('kho tệp: ảnh giáo án và ảnh đề của lớp', async () => {
  await db.query(`insert into public.curricula (curriculum_id, name, level_name, session_count) values ('thu-ga', 'Giáo án thử', 'Thử', 1) on conflict do nothing`);
  await db.query(`insert into public.classes (class_id, name, curriculum_id, teacher_account_id, starts_on, schedule_days) values ('THU-1', 'Lớp thử', 'thu-ga', $1, '2027-01-04', '{1}')`, [TEACHER]);
  const token = (await login('gv@ipu.test')).body.access_token;
  const path = 'ipu-curriculum-assets/class-extra/THU-1/anh.png';
  const put = await store(path, { method: 'POST', token, type: 'image/png', body: 'anh' });
  assert.equal(put.status, 200, await put.text());
  assert.equal((await store('ipu-curriculum-assets/class-extra/KHAC/anh.png', { method: 'POST', token, type: 'image/png', body: 'anh' })).status, 403);
  const signed = await (await json(`sign/${path}`, 'POST', token, { expiresIn: 60 })).json();
  assert.equal(await (await fetch(`${base}/storage/v1${signed.signedURL}`)).text(), 'anh');
  assert.equal((await fetch(`${base}/storage/v1/object/public/${path}`)).status, 200);
});

test('kho tệp: kiểu tệp lạ không mở trong trang', async () => {
  const token = (await login('gv@ipu.test')).body.access_token;
  const path = 'ipu-curriculum-assets/class-extra/THU-1/x.xml';
  await store(path, { method: 'POST', token, type: 'video/x+xml', body: '<a/>' });
  const got = await fetch(`${base}/storage/v1/object/public/${path}`);
  assert.match(got.headers.get('content-disposition'), /attachment/);
  assert.match(got.headers.get('content-security-policy'), /sandbox/);
});

// --- Ba chức năng máy chủ (thay Edge Functions). Lỗi trả dạng { error: 'lời' } như bản cũ. ---

const fn = (name, { method = 'POST', token, body } = {}) => call(method, `/functions/v1/${name}`, { token, body });
async function staffToken(id, email, role) {
  await db.query(`insert into auth.users (id, email, encrypted_password) values ($1, $2, crypt($3, gen_salt('bf', 6))) on conflict (id) do nothing`, [id, email, PASSWORD]);
  await db.query(`insert into public.accounts (id, email, display_name) values ($1, $2, $2) on conflict (id) do nothing`, [id, email]);
  await db.query(`insert into public.account_roles (account_id, role) values ($1, $2) on conflict do nothing`, [id, role]);
  return (await login(email)).body.access_token;
}
const advisor = () => staffToken(ADVISOR, 'tvv@ipu.test', 'advisor');
const boss = () => staffToken(BOSS, 'sep@ipu.test', 'superintendent');
const addStudent = (id, phone) => db.query(`insert into public.students (student_id, full_name, phone) values ($1, $1, $2) on conflict (student_id) do nothing`, [id, phone]);
const accountOf = async id => (await db.query('select account_id from public.students where student_id = $1', [id])).rows[0].account_id;
const phoneLogin = (identity, password) => fn('ipu-student-login', { body: { action: 'signIn', identity, password } });

test('tư vấn viên tạo, đổi và làm lại đăng nhập học viên', async () => {
  const token = await advisor();
  await addStudent('HV-THU1', '0912 345 678');
  assert.equal((await fn('ipu-student-login', { body: { studentId: 'HV-THU1' } })).status, 401);
  const teacher = (await login('gv@ipu.test')).body.access_token;
  assert.equal((await fn('ipu-student-login', { token: teacher, body: { studentId: 'HV-THU1' } })).status, 403);
  assert.equal((await fn('ipu-student-login', { token, body: { studentId: 'x' } })).status, 400);
  assert.equal((await fn('ipu-student-login', { token, body: { studentId: 'HV-KHONGCO' } })).status, 404);
  assert.equal((await fn('ipu-student-login', { token, body: { studentId: 'HV-THU1', password: '123' } })).status, 400);

  const made = await fn('ipu-student-login', { token, body: { studentId: 'hv-thu1' } });
  assert.equal(made.status, 200, JSON.stringify(made.body));
  assert.equal(made.body.email, 'hv-thu1@login.ipu.vn');
  assert.equal(made.body.accountId, await accountOf('HV-THU1'));
  const student = (await login(made.body.email, '123456')).body.access_token;
  assert.ok(student);

  await fn('ipu-student-login', { token, body: { studentId: 'HV-THU1', password: 'doi-lai-789' } });
  assert.equal((await call('GET', '/api/auth/user', { token: student })).status, 401);
  assert.equal((await login(made.body.email, 'doi-lai-789')).status, 200);

  const rebuilt = await fn('ipu-student-login', { token, body: { studentId: 'HV-THU1', rebuild: true, password: 'lam-lai-000' } });
  assert.notEqual(rebuilt.body.accountId, made.body.accountId);
  assert.equal(await accountOf('HV-THU1'), rebuilt.body.accountId);
  assert.equal((await login(made.body.email, 'lam-lai-000')).status, 200);
});

test('không dùng đăng nhập học viên để chiếm tài khoản nhân sự', async () => {
  const token = await advisor();
  await boss();
  await addStudent('HV-MUON', null);
  await db.query(`update public.students set account_id = $1 where student_id = 'HV-MUON'`, [BOSS]);
  for (const rebuild of [false, true]) {
    assert.equal((await fn('ipu-student-login', { token, body: { studentId: 'HV-MUON', rebuild } })).status, 409);
  }
  assert.equal((await login('sep@ipu.test')).status, 200);
  await db.query(`update public.students set account_id = null where student_id = 'HV-MUON'`);
});

test('học viên đăng nhập bằng số điện thoại; sai thì trả lời giống nhau và bị chặn', async () => {
  const token = await advisor();
  await addStudent('HV-SDT', '0987 000 111');
  await fn('ipu-student-login', { token, body: { studentId: 'HV-SDT', password: 'mat-khau-hv' } });
  const ok = await phoneLogin('+84 987-000-111', 'mat-khau-hv');
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.equal(ok.body.refresh_token, ok.body.access_token);
  assert.equal((await call('GET', '/api/auth/user', { token: ok.body.access_token })).body.user.id, await accountOf('HV-SDT'));

  await addStudent('HV-TRUNG1', '0911111111');
  await addStudent('HV-TRUNG2', '0911111111');
  const answers = [];
  for (const phone of ['0987000111', '0900000000', '0911111111']) {
    const wrong = await phoneLogin(phone, 'sai');
    assert.equal(wrong.status, 401);
    answers.push(wrong.body);
  }
  assert.deepEqual(new Set(answers.map(item => JSON.stringify(item))).size, 1);
  assert.equal(typeof answers[0].error, 'string');
  assert.equal((await phoneLogin('abc', 'x')).status, 401);
  for (const phone of ['0987000111', '0900000000']) {
    const burst = await Promise.all(Array.from({ length: 7 }, () => phoneLogin(phone, 'sai')));
    assert.equal(burst.filter(item => item.status === 429).length, 3, phone);
  }
  // Đã bị chặn thì không đọc bảng học viên nữa.
  asked_sql.length = 0;
  assert.equal((await phoneLogin('0987000111', 'sai')).status, 429);
  assert.deepEqual(asked_sql.filter(sql => sql.includes('public.students')), []);
  // Dữ liệu méo mó trả lời như sai mật khẩu, không thành lỗi máy chủ.
  for (const [identity, password] of [[{ toString: 1 }, 'x'], ['0900000001', 'a\u0000b'], ['0900000002', { toString: 1 }]]) {
    assert.equal((await phoneLogin(identity, password)).status, 401);
  }
  assert.equal((await login('la@ipu.test', 'a\u0000b')).status, 400);
  assert.equal((await login({ toString: 1 }, 'x')).status, 400);
});

test('Tổng tài quản lý tài khoản nhân sự', async () => {
  const token = await boss();
  const admin = (body, as = token) => fn('ipu-admin-staff', { token: as, body });
  assert.equal((await fn('ipu-admin-staff', { method: 'GET' })).status, 401);
  assert.equal((await fn('ipu-admin-staff', { method: 'GET', token: await advisor() })).status, 403);
  assert.equal((await admin({ action: 'create', name: 'A', email: 'a@ipu.test', password: '123456', roles: ['student'] })).status, 400);

  const made = await admin({ action: 'create', name: 'Người Mới', email: ' Moi@IPU.test ', password: '123456', roles: ['teacher', 'teacher', 'hack'] });
  assert.equal(made.status, 200, JSON.stringify(made.body));
  const id = made.body.accountId;
  const count = async () => (await db.query('select count(*)::int as n from auth.users')).rows[0].n;
  const before = await count();
  const again = await admin({ action: 'create', name: 'Trùng', email: 'moi@ipu.test', password: '123456', roles: ['teacher'] });
  assert.equal(again.status, 400);
  assert.equal(typeof again.body.error, 'string');
  assert.equal(await count(), before);

  const list = (await fn('ipu-admin-staff', { method: 'GET', token })).body.staff;
  const row = list.find(item => item.id === id);
  assert.deepEqual([row.name, row.email, row.active, row.roles], ['Người Mới', 'moi@ipu.test', true, ['teacher']]);
  assert.ok(!list.some(item => item.email.endsWith('@login.ipu.vn')));

  const session = (await login('moi@ipu.test', '123456')).body.access_token;
  assert.equal((await admin({ action: 'reset-password', accountId: id, password: 'mat-khau-2' })).status, 200);
  assert.equal((await call('GET', '/api/auth/user', { token: session })).status, 401);
  const second = (await login('moi@ipu.test', 'mat-khau-2')).body.access_token;
  const updated = await admin({ action: 'update', accountId: id, name: 'Đổi Tên', email: 'doi@ipu.test', active: false, roles: ['academic', 'advisor'] });
  assert.equal(updated.status, 200, JSON.stringify(updated.body));
  assert.equal((await call('GET', '/api/auth/user', { token: second })).status, 401);
  assert.equal((await login('doi@ipu.test', 'mat-khau-2')).status, 400);
  // Mở khoá lại không làm sống dậy mã phiên cũ.
  await admin({ action: 'update', accountId: id, name: 'Đổi Tên', email: 'doi@ipu.test', active: true, roles: ['academic', 'advisor'] });
  assert.equal((await call('GET', '/api/auth/user', { token: second })).status, 401);
  await admin({ action: 'update', accountId: id, name: 'Đổi Tên', email: 'doi@ipu.test', active: false, roles: ['academic', 'advisor'] });
  assert.equal((await admin({ action: 'update', accountId: id, name: 'a\u0000', email: 'doi@ipu.test', active: false, roles: ['teacher'] })).status, 400);
  const changed = (await fn('ipu-admin-staff', { method: 'GET', token })).body.staff.find(item => item.id === id);
  assert.deepEqual([changed.name, changed.roles.sort()], ['Đổi Tên', ['academic', 'advisor']]);

  assert.equal((await admin({ action: 'update', accountId: id, name: 'x', email: 'gv@ipu.test', active: true, roles: ['teacher'] })).status, 400);
  assert.equal((await admin({ action: 'delete', accountId: BOSS })).status, 400);
  assert.equal((await admin({ action: 'delete', accountId: BOSS.toUpperCase() })).status, 400);
  assert.equal((await admin({ action: 'delete', accountId: 'khong-phai-ma' })).status, 400);
  assert.equal((await admin({ action: 'delete', accountId: id })).status, 200);
  assert.equal(await count(), before - 1);
  assert.equal((await admin({ action: 'la' })).status, 400);
  // Xoá giáo viên đang có dữ liệu riêng vẫn được.
  assert.equal((await admin({ action: 'delete', accountId: TEACHER })).status, 200);
});

test('kiểm tra link Google Docs', async () => {
  const token = await advisor();
  const url = 'https://docs.google.com/document/d/abcdefghij123/edit';
  const check = (body, as = token) => fn('ipu-docs-access', { token: as, body });
  assert.equal((await fn('ipu-docs-access', { body: { url } })).status, 401);
  assert.equal((await check({ url: 'https://example.com/x' })).status, 400);
  const asked = [];
  const answer = (status, location) => { google = async (address, init) => { asked.push([address, init.redirect]); return new Response(null, { status, headers: location ? { Location: location } : {} }); }; };
  answer(200);
  assert.deepEqual((await check({ url })).body, { status: 'open' });
  assert.deepEqual(asked[0], ['https://docs.google.com/document/d/abcdefghij123/export?format=txt', 'manual']);
  answer(302, 'https://accounts.google.com/ServiceLogin');
  assert.deepEqual((await check({ url })).body, { status: 'restricted' });
  answer(404);
  assert.deepEqual((await check({ url })).body, { status: 'not_found' });
  google = async () => { throw new Error('mất mạng'); };
  assert.deepEqual((await check({ url })).body, { status: 'unknown' });
});

test('báo thay đổi: số phiên bản riêng theo người xem, không lộ dữ liệu', async () => {
  const [gv, a, b, none] = ['c001', 'c002', 'c003', 'c004'].map(end => `00000000-0000-4000-8000-00000000${end}`);
  for (const [id, email] of [[gv, 'doi-gv@ipu.test'], [a, 'doi-a@ipu.test'], [b, 'doi-b@ipu.test'], [none, 'doi-khong@ipu.test']]) {
    await db.query(`insert into auth.users (id, email, encrypted_password) values ($1, $2, crypt($3, gen_salt('bf', 6)))`, [id, email, PASSWORD]);
    await db.query('insert into public.accounts (id, email, display_name) values ($1, $2, $2) on conflict (id) do nothing', [id, email]);
  }
  await db.query(`insert into public.account_roles (account_id, role) values ($1, 'teacher'), ($2, 'student'), ($3, 'student')`, [gv, a, b]);
  await db.query(`insert into public.students (student_id, account_id, full_name) values ('HV-DOI-A', $1, 'A'), ('HV-DOI-B', $2, 'B')`, [a, b]);
  await db.query(`insert into public.curricula (curriculum_id, name, level_name, session_count) values ('GA-DOI', 'Giáo án', 'L', 10)`);
  await db.query(`insert into public.classes (class_id, name, teacher_account_id, curriculum_id, starts_on, schedule_days) values ('K-DOI', 'Lớp', $1, 'GA-DOI', '2026-12-07', '{1,3,5}')`, [gv]);
  const task = (await db.query(`insert into public.class_tasks (class_id, task_code, session_number, source, title, task_kind)
    values ('K-DOI', 'T1', 1, 'teacher_extra', 'Bài', 'wt1') returning id`)).rows[0].id;

  const tokens = {};
  for (const [name, email] of [['gv', 'doi-gv@ipu.test'], ['a', 'doi-a@ipu.test'], ['b', 'doi-b@ipu.test'], ['none', 'doi-khong@ipu.test']]) {
    tokens[name] = (await login(email)).body.access_token;
  }
  const version = async name => {
    const answer = await call('GET', '/api/changes', { token: tokens[name] });
    assert.equal(answer.status, 200, JSON.stringify(answer.body));
    assert.deepEqual(Object.keys(answer.body), ['version']);
    assert.match(answer.body.version, /^\d+(\.\d+)?$/);
    return answer.body.version;
  };
  // Chạy một việc rồi cho biết ai thấy số đổi.
  const seenBy = async work => {
    const before = [];
    for (const name of ['gv', 'a', 'b']) before.push(await version(name));
    await work();
    const changed = [];
    for (const [index, name] of ['gv', 'a', 'b'].entries()) if (await version(name) !== before[index]) changed.push(name);
    return changed;
  };

  assert.equal((await call('GET', '/api/changes')).status, 401);
  assert.equal((await call('GET', '/api/changes', { token: 'x'.repeat(43) })).status, 401);
  assert.equal((await call('GET', '/api/changes', { token: tokens.none })).status, 403);

  assert.deepEqual(await seenBy(() => db.query(`update public.curricula set name = 'Mới' where curriculum_id = 'GA-DOI'`)), ['gv', 'a', 'b']);
  assert.deepEqual(await seenBy(() => db.query(`insert into public.student_exam_plans (student_id, planned_exam_on) values ('HV-DOI-A', '2027-03-01')`)), ['gv', 'a']);

  // Học viên lưu nháp qua đường thật (RLS, role authenticated): không ai phải tải lại.
  let submission;
  assert.deepEqual(await seenBy(async () => {
    const made = await data(tokens.a, { op: 'insert', table: 'submissions', values: { class_task_id: task, student_id: 'HV-DOI-A', status: 'missing', draft_content_html: 'a' }, returning: true, one: 'single' });
    assert.equal(made.status, 200, JSON.stringify(made.body));
    submission = made.body.data.id;
  }), []);
  assert.deepEqual(await seenBy(async () => {
    const saved = await data(tokens.a, { op: 'update', table: 'submissions', values: { draft_content_html: 'ab', draft_elapsed_seconds: 15, last_edited_at: new Date().toISOString() }, where: { id: submission } });
    assert.equal(saved.status, 200, JSON.stringify(saved.body));
  }), []);
  assert.deepEqual(await seenBy(() => data(tokens.a, { op: 'insert', table: 'submission_versions', values: { submission_id: submission, version_number: 1, submitted_link_url: 'https://docs.google.com/document/d/x/edit', submitted_at: new Date().toISOString() } })), ['gv', 'a']);

  // Bảng con không có student_id vẫn tới đúng học viên.
  let feedback;
  assert.deepEqual(await seenBy(async () => {
    feedback = (await db.query(`insert into public.feedback (submission_id, teacher_account_id, content_html) values ($1, $2, 'ok') returning id`, [submission, gv])).rows[0].id;
  }), ['gv', 'a']);
  assert.deepEqual(await seenBy(() => db.query(`insert into public.feedback_focus_criteria (feedback_id, criterion) values ($1, 'x')`, [feedback])), ['gv', 'a']);
  // Xoá dây chuyền: dòng cha đã mất vẫn không đánh thức người khác.
  assert.deepEqual(await seenBy(() => db.query('delete from public.submissions where id = $1', [submission])), ['gv', 'a']);

  // Việc riêng của nhân sự; không đổi gì; giao dịch bị huỷ.
  assert.deepEqual(await seenBy(() => db.query(`insert into public.student_crm (student_id) values ('HV-DOI-A')`)), ['gv']);
  assert.deepEqual(await seenBy(() => db.query(`update public.curricula set active = active where false`)), []);
  assert.deepEqual(await seenBy(() => db.query(`update public.student_exam_plans set student_id = student_id`)), []);
  assert.deepEqual(await seenBy(() => db.transaction(async tx => {
    await tx.query(`update public.curricula set name = 'Huỷ' where curriculum_id = 'GA-DOI'`);
    await tx.rollback();
  })), []);

  await call('POST', '/api/auth/logout', { token: tokens.b });
  assert.equal((await call('GET', '/api/changes', { token: tokens.b })).status, 401);
  await assert.rejects(asUser(db, a, tx => tx.query('select * from ipu_server.changes')), /permission denied/);
});

test('mọi bảng public đều có trigger báo thay đổi; khởi động lại không gắn trùng', async () => {
  await migrate(db);
  const { rows } = await db.query(`select c.relname as t, count(g.oid)::int as n from pg_class c
    left join pg_trigger g on g.tgrelid = c.oid and g.tgname = 'ipu_changes'
   where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' group by 1`);
  const without = ['student_login_attempts', 'teacher_feedback_drafts', 'teacher_feedback_templates'];
  assert.deepEqual(rows.filter(row => row.n !== (without.includes(row.t) ? 0 : 1)), []);
});

test('khách chưa đăng nhập không gọi được hàm nào, kể cả xoá học viên', async () => {
  await addStudent('HV-XOA', null);
  for (const [name, args] of [['delete_student_permanently', { p_student_id: 'HV-XOA' }], ['provision_unlinked_student_logins', {}], ['sync_class_progress', {}], ['is_staff', {}]]) {
    const reply = await data(null, { op: 'rpc', fn: name, args });
    assert.equal(reply.status, 401, `${name}: ${JSON.stringify(reply.body)}`);
  }
  // Kể cả khi có đường khác chạy SQL dưới quyền khách, database cũng từ chối.
  const open = (await db.query(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef and p.provolatile = 'v' and p.prorettype <> 'trigger'::regtype
      and has_function_privilege('anon', p.oid, 'execute') order by 1`)).rows;
  assert.deepEqual(open.map(row => row.proname), []);
  await assert.rejects(asUser(db, null, tx => tx.query(`select public.delete_student_permanently('HV-XOA')`)), /permission denied for function/);
  assert.equal((await db.query(`select 1 from public.students where student_id = 'HV-XOA'`)).rows.length, 1);
  // Người có quyền vẫn xoá được.
  assert.equal((await data(await advisor(), { op: 'rpc', fn: 'delete_student_permanently', args: { p_student_id: 'HV-XOA' } })).status, 200);
});
