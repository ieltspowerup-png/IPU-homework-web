// Công cụ chuyển dữ liệu cũ sang máy chủ riêng. Nguồn và đích đều là PGlite, dữ liệu giả.
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { createApp } from '../../server/src/app.mjs';
import { migrate } from '../../server/src/migrate.mjs';
import { main, readConfig, supabaseDownloader, transfer } from '../../server/tools/transfer.mjs';
import { createMigratedDatabase } from './supabase-harness.mjs';

const TEACHER = '00000000-0000-4000-8000-00000000b001';
const STUDENT = '00000000-0000-4000-8000-00000000b002';
const OLD_HASH = '00000000-0000-4000-8000-00000000b003';
const IMAGE = '00000000-0000-4000-8000-00000000c001';
const AUDIO = '00000000-0000-4000-8000-00000000c002';
const DOCUMENT = '00000000-0000-4000-8000-00000000c003';
const PASSWORD = 'mat-khau-cu-123';
const FILES = {
  'ipu-curriculum-assets/lop A/đề bài #1.png': Buffer.from('anh-gia-1234'),
  'ipu-speaking-feedback/gv/ghi-am.webm': Buffer.from('am-thanh-gia'),
  'ipu-teacher-documents/gv/tai-lieu.pdf': Buffer.from('%PDF gia'),
};

let source;
const opened = [];
const folders = [];

async function newTarget() {
  const db = await PGlite.create({ extensions: { pgcrypto } });
  opened.push(db);
  return db;
}
async function newFolder() {
  const folder = await mkdtemp(join(tmpdir(), 'ipu-chuyen-'));
  folders.push(folder);
  return folder;
}
function fakeDownload(files = FILES) {
  const calls = [];
  const download = async (bucket, name) => {
    calls.push(`${bucket}/${name}`);
    const data = files[`${bucket}/${name}`];
    if (!data) throw new Error('HTTP 404');
    return new Blob([data]).stream();
  };
  return Object.assign(download, { calls });
}
const count = async (db, table, where = 'true') => (await db.query(`select count(*)::int as n from ${table} where ${where}`)).rows[0].n;
async function run(target, options = {}) {
  const lines = [];
  const filesDir = options.filesDir || await newFolder();
  const download = options.download || fakeDownload();
  const report = await transfer({ source, target, download, filesDir, sourceId: 'nguon-gia', log: line => lines.push(line), ...options });
  return { report, filesDir, download, lines };
}

before(async () => {
  ({ db: source } = await createMigratedDatabase({ stopOnError: true }));
  opened.push(source);
  // Những cột Supabase thật có mà máy chủ riêng không có.
  await source.exec(`
    alter table auth.users add column is_anonymous boolean default false;
    alter table storage.objects add column owner_id text;
    create table public.bang_cu (id int primary key);
    insert into public.bang_cu values (1), (2);
  `);
  for (const [id, email] of [[TEACHER, 'gv@gia.test'], [STUDENT, 'hv@gia.test']]) {
    await source.query(`insert into auth.users (id, email, encrypted_password, created_at) values ($1, $2, crypt($3, gen_salt('bf', 6)), '2026-03-04 05:06:07.123456+07')`, [id, email, PASSWORD]);
  }
  await source.query(`insert into auth.users (id, email, encrypted_password) values ($1, 'cu@gia.test', '$2b$10$khongphai2a')`, [OLD_HASH]);
  await source.exec(`
    insert into public.accounts (id, email, display_name, updated_at) values
      ('${TEACHER}', 'gv@gia.test', 'Giáo viên giả', '2026-01-01T00:00:00Z'),
      ('${STUDENT}', 'hv@gia.test', 'Học viên giả', '2026-01-01T00:00:00Z');
    insert into public.account_roles (account_id, role) values ('${TEACHER}', 'teacher'), ('${STUDENT}', 'student');
    insert into public.students (student_id, account_id, full_name, notable_information, updated_at)
      values ('HV-GIA', '${STUDENT}', 'Học viên "giả"', E'dòng 1\\ndòng 2 \\\\ {a,b}', '2026-02-02T02:02:02Z');
    insert into public.curricula (curriculum_id, name, level_name, session_count) values ('GA-GIA', 'Giáo án giả', 'A', 2);
    insert into public.classes (class_id, name, curriculum_id, teacher_account_id, starts_on, schedule_days)
      values ('LOP-GIA', 'Lớp giả', 'GA-GIA', '${TEACHER}', '2026-03-02', '{1,3}');
    insert into public.enrollments (class_id, student_id) values ('LOP-GIA', 'HV-GIA');
    update public.student_class_history set status = 'official', ended_on = '2026-05-05';
    insert into public.student_login_attempts (identity_hash) values ('a'), ('b'), ('c');
    delete from public.student_login_attempts where identity_hash = 'c';
    insert into public.teacher_document_folders (teacher_account_id, name) values ('${TEACHER}', 'Tài liệu cũ');
  `);
  const objects = [[IMAGE, 'ipu-curriculum-assets', 'lop A/đề bài #1.png', 'image/png'],
    [AUDIO, 'ipu-speaking-feedback', 'gv/ghi-am.webm', 'audio/webm'], [DOCUMENT, 'ipu-teacher-documents', 'gv/tai-lieu.pdf', 'application/pdf']];
  for (const [id, bucket, name, mimetype] of objects) {
    await source.query(`insert into storage.objects (id, bucket_id, name, owner_id, metadata) values ($1, $2, $3, $4, $5::jsonb)`,
      [id, bucket, name, TEACHER, JSON.stringify({ size: FILES[`${bucket}/${name}`].length, mimetype, eTag: 'x' })]);
  }
});
after(async () => {
  for (const db of opened) await db.close();
  for (const folder of folders) await rm(folder, { recursive: true, force: true });
});

test('xem trước chỉ đọc nguồn: đếm dòng, tệp, mật khẩu lạ', async () => {
  const report = await transfer({ source, preview: true, log: () => {} });
  assert.equal(report.tables['auth.users'], 3);
  assert.equal(report.tables['public.students'], 1);
  assert.equal(report.otherPasswords, 1);
  assert.deepEqual(report.files, { count: 2, bytes: 24 });
  assert.equal(report.tables['public.teacher_document_folders'], undefined);
});

test('chép đủ dòng và tệp, giữ nguyên giá trị, trigger không chạy lại, mật khẩu cũ vẫn đăng nhập được', async () => {
  const target = await newTarget();
  const sql = [];
  const watched = { transaction: fn => source.transaction(tx => fn({
    query: (text, params) => { sql.push(text); return tx.query(text, params); },
  })) };
  const { report, filesDir, lines } = await run(target, { source: watched });

  assert.equal(report.ok, true, lines.join('\n'));
  assert.match(sql[0], /read only/);
  assert.deepEqual(sql.filter(text => !/^\s*(set|select|declare|fetch|close)\b/i.test(text)), []);
  for (const table of ['auth.users', 'public.accounts', 'public.students', 'public.classes', 'public.enrollments',
    'public.student_class_history', 'public.teacher_class_history', 'public.task_type_catalog', 'public.student_login_attempts']) {
    assert.equal(await count(target, table), await count(source, table), table);
  }
  for (const sqlText of [
    'select * from public.students', 'select * from public.student_class_history', 'select * from public.teacher_class_history',
    'select * from public.accounts order by id', 'select id, encrypted_password, created_at from auth.users order by id',
  ]) assert.deepEqual((await target.query(sqlText)).rows, (await source.query(sqlText)).rows, sqlText);

  assert.equal(await count(target, 'public.teacher_document_folders'), 0);
  assert.equal(await count(target, 'storage.objects'), 2);
  assert.equal(await count(target, 'storage.objects', `owner = '${TEACHER}'`), 2);
  assert.equal(report.otherPasswords, 1);
  assert.deepEqual(report.missingTables, ['public.bang_cu']);
  assert.deepEqual(report.files, { expected: 2, ok: 2, bytes: 24, problems: [] });
  assert.ok(!lines.join('\n').includes('$2'), 'không in mật khẩu băm');

  // Số tự tăng tiếp sau số cũ (số 3 đã dùng rồi xoá ở nguồn).
  const next = await target.query(`insert into public.student_login_attempts (identity_hash) values ('d') returning id`);
  assert.equal(Number(next.rows[0].id), 4);
  await target.query(`delete from public.student_login_attempts where id = 4`);

  // Chạy máy chủ thật trên dữ liệu vừa chép.
  const asAuth = fn => target.transaction(async tx => { await tx.exec('set local role ipu_auth'); return fn(tx); });
  const server = createServer(createApp({ db: target, authDb: { query: (q, p) => asAuth(tx => tx.query(q, p)), transaction: asAuth }, filesDir, filesSecret: 'x' }));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    const login = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'gv@gia.test', password: PASSWORD }) });
    assert.equal(login.status, 200);
    const file = await fetch(`${base}/storage/v1/object/public/ipu-curriculum-assets/lop%20A/${encodeURIComponent('đề bài #1.png')}`);
    assert.equal(file.status, 200);
    assert.equal(await file.text(), 'anh-gia-1234');
  } finally { server.close(); }

  // Chạy lại: không chép dòng, không tải lại tệp đã có.
  const again = await run(target, { filesDir });
  assert.equal(again.report.ok, true);
  assert.equal(again.report.rowsCopied, false);
  assert.deepEqual(again.download.calls, []);
});

test('chạy lại không báo "đã khớp" khi nguồn đã đổi hoặc còn bảng chưa được chép', async () => {
  const target = await newTarget();
  const first = await run(target, { sourceId: 'gia.supabase.co' });
  const env = { SOURCE_DATABASE_URL: 'nguon', DATABASE_URL: 'dich', SOURCE_URL: 'https://gia.supabase.co', SOURCE_SERVICE_KEY: 'KHOA-GIA-XYZ', FILES_DIR: first.filesDir };
  const connect = async url => { const db = url === 'nguon' ? source : target; return { transaction: fn => db.transaction(fn), query: (q, p) => db.query(q, p), exec: q => db.exec(q) }; };
  const rerun = async () => {
    const lines = [];
    const code = await main(['--cau-hinh', join(first.filesDir, 'rong.env')], env, { print: line => lines.push(line), connect });
    return { code, text: lines.join('\n') };
  };
  await writeFile(join(first.filesDir, 'rong.env'), '');

  // bang_cu có 2 dòng ở nguồn mà máy mới không có bảng.
  const missing = await rerun();
  assert.equal(missing.code, 1, missing.text);
  assert.match(missing.text, /CHƯA ĐỦ.*public\.bang_cu \(2 dòng\)/);
  assert.doesNotMatch(missing.text, /đã khớp/);

  await source.exec('delete from public.bang_cu');
  try {
    // Nguồn không đổi gì khác ngoài bảng cũ: lần chạy lại nói rõ là không đối chiếu dòng.
    const same = await rerun();
    assert.match(same.text, /không đối chiếu lại/);
    await source.query(`insert into auth.users (id, email) values ('00000000-0000-4000-8000-00000000e001', 'them@gia.test')`);
    const changed = await rerun();
    assert.equal(changed.code, 1, changed.text);
    assert.match(changed.text, /CHƯA KHỚP.*auth\.users/);
    assert.doesNotMatch(changed.text, /đã khớp|auth\.users: 4 dòng/);
  } finally {
    await source.exec(`delete from auth.users where email = 'them@gia.test'; insert into public.bang_cu values (1), (2);`);
  }
});

test('đích đã có dữ liệu thì không ghi đè; chỉ ghi đè khi yêu cầu', async () => {
  const target = await newTarget();
  await migrate(target);
  await target.query(`insert into auth.users (id, email) values ('00000000-0000-4000-8000-00000000d001', 'moi@gia.test')`);
  await assert.rejects(run(target), /đã có dữ liệu.*--ghi-de/s);
  assert.equal(await count(target, 'auth.users'), 1);
  assert.equal(await count(target, 'public.students'), 0);

  const { report } = await run(target, { overwrite: true });
  assert.equal(report.ok, true);
  assert.equal(await count(target, 'auth.users'), 3);
  assert.equal(await count(target, 'auth.users', `email = 'moi@gia.test'`), 0);
  await assert.rejects(run(target, { sourceId: 'nguon-khac' }), /nguồn khác.*--ghi-de/s);
  await assert.rejects(run(target, { includeTeacherDocs: true }), /--ghi-de/);
});

test('đứt giữa chừng rồi chạy lại: dòng không nhân đôi, chỉ tải tệp còn thiếu', async () => {
  const target = await newTarget();
  const partial = { ...FILES };
  delete partial['ipu-speaking-feedback/gv/ghi-am.webm'];
  const first = await run(target, { download: fakeDownload(partial) });
  assert.equal(first.report.ok, false);
  assert.equal(first.report.files.problems.length, 1);
  assert.match(first.report.files.problems[0], /ghi-am\.webm.*404/);

  const short = await run(target, { filesDir: first.filesDir, download: fakeDownload({ ...FILES, 'ipu-speaking-feedback/gv/ghi-am.webm': Buffer.from('cụt') }) });
  assert.equal(short.report.ok, false);
  assert.match(short.report.files.problems[0], /dung lượng/);
  assert.deepEqual(await readdir(join(first.filesDir, 'ipu-speaking-feedback')), []);

  const second = await run(target, { filesDir: first.filesDir });
  assert.equal(second.report.ok, true);
  assert.deepEqual(second.download.calls, ['ipu-speaking-feedback/gv/ghi-am.webm']);
  assert.equal(await count(target, 'auth.users'), 3);
});

test('lỗi khi đang chép dòng thì đích còn nguyên', async () => {
  const target = await newTarget();
  await migrate(target);
  await target.exec(`alter table public.classes add constraint thu_loi check (class_id <> 'LOP-GIA')`);
  await assert.rejects(run(target), /thu_loi/);
  assert.equal(await count(target, 'auth.users'), 0);
  assert.equal(await count(target, 'public.students'), 0);
  assert.equal(await count(target, 'public.task_type_catalog'), 14);
});

test('dòng mồ côi ở nguồn bị phát hiện, không ghi gì', async () => {
  const target = await newTarget();
  await source.exec(`set session_replication_role = replica;
    insert into public.enrollments (class_id, student_id) values ('LOP-GIA', 'KHONG-CO');
    set session_replication_role = origin;`);
  try {
    await assert.rejects(run(target), /enrollments.*students/s);
    assert.equal(await count(target, 'public.students'), 0);
  } finally {
    await source.exec(`delete from public.enrollments where student_id = 'KHONG-CO'; delete from public.student_class_history where student_id = 'KHONG-CO';`);
  }
});

test('kèm tài liệu giáo viên khi được yêu cầu', async () => {
  const target = await newTarget();
  const { report } = await run(target, { includeTeacherDocs: true });
  assert.equal(report.ok, true);
  assert.equal(await count(target, 'public.teacher_document_folders'), 1);
  assert.equal(report.files.ok, 3);
});

test('không ghi vào database trông như Supabase, cũng không đọc nhầm máy chủ mới làm nguồn', async () => {
  const { db: supabaseLike } = await createMigratedDatabase();
  opened.push(supabaseLike);
  await assert.rejects(run(supabaseLike), /không phải database của máy chủ riêng/);
  const ours = await newTarget();
  await migrate(ours);
  await assert.rejects(run(await newTarget(), { source: ours }), /NGUỒN.*máy chủ riêng/s);
});

test('tải tệp từ Supabase chỉ bằng GET, mã hoá tên, không lộ khoá khi lỗi', async () => {
  const seen = [];
  const download = supabaseDownloader('https://gia.supabase.co/', 'KHOA-BI-MAT', async (url, options) => {
    seen.push([url, options]);
    return url.endsWith('mat') ? new Response('KHOA-BI-MAT', { status: 403 }) : new Response('ok');
  });
  await download('b', 'a b/đ#?.png');
  assert.equal(seen[0][0], 'https://gia.supabase.co/storage/v1/object/b/a%20b/%C4%91%23%3F.png');
  assert.equal(seen[0][1].method, 'GET');
  assert.equal(seen[0][1].headers.apikey, 'KHOA-BI-MAT');
  await assert.rejects(download('b', 'mat'), error => /HTTP 403/.test(error.message) && !error.message.includes('KHOA'));
  await assert.rejects(download('b', '../x'), /Tên tệp/);
  assert.throws(() => supabaseDownloader('http://gia.supabase.co', 'k'), /https/);
});

test('cấu hình đọc từ biến môi trường và tệp cục bộ; lệnh chạy không in bí mật', async () => {
  const folder = await newFolder();
  const file = join(folder, 'cau-hinh.env');
  await writeFile(file, '# ghi chú\nSOURCE_URL=https://gia.supabase.co\nSOURCE_SERVICE_KEY="KHOA-BI-MAT"\nDATABASE_URL=postgres://u:mk@h/db\n');
  const config = await readConfig(file, { DATABASE_URL: 'postgres://tu-moi-truong/db' });
  assert.equal(config.SOURCE_SERVICE_KEY, 'KHOA-BI-MAT');
  assert.equal(config.DATABASE_URL, 'postgres://tu-moi-truong/db');

  const output = [];
  const print = line => output.push(line);
  assert.equal(await main(['--cau-hinh', file], {}, { print }), 1);
  assert.match(output.join('\n'), /Thiếu.*SOURCE_DATABASE_URL.*FILES_DIR/);
  output.length = 0;
  const env = { SOURCE_DATABASE_URL: 'postgres://u:MATKHAU-NGUON@h/db', FILES_DIR: folder };
  const connect = async url => { throw new Error(`không nối được ${url} KHOA-BI-MAT`); };
  assert.equal(await main(['--cau-hinh', file], env, { print, connect }), 1);
  assert.doesNotMatch(output.join('\n'), /MATKHAU-NGUON|KHOA-BI-MAT|:mk@/);
  assert.equal(await main(['--la-gi'], {}, { print }), 1);
});
