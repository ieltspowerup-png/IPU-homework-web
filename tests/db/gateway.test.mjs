// Gateway của web cho máy chủ riêng (public/app/src/ipu-gateway.js), chạy thật với máy chủ thật trên PGlite.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { after, before, beforeEach, test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { createApp } from '../../server/src/app.mjs';
import { migrate } from '../../server/src/migrate.mjs';
import { createIpuGateway } from '../../public/app/src/ipu-gateway.js';
import { createIpuAuthBridge, signInIpu } from '../../public/app/src/supabase-auth.js';

const id = end => `00000000-0000-4000-8000-00000000${end}`;
const TEACHER = id('e001'), STUDENT = id('e002'), BOSS = id('e004');
const PASSWORD = 'mat-khau-thu-123';
let db, server, base, filesDir, task;
const requests = [];
const realFetch = globalThis.fetch;

const store = () => { const map = new Map(); return { getItem: k => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)), removeItem: k => map.delete(k) }; };
const listeners = new Set();
let hidden = false;
const newTab = () => { globalThis.window.sessionStorage = store(); globalThis.window.localStorage = store(); };
const wait = ms => new Promise(done => setTimeout(done, ms));
const until = async check => { for (let i = 0; i < 300; i += 1) { if (check()) return; await wait(10); } assert.fail('chờ quá lâu'); };
const showTab = () => { hidden = false; listeners.forEach(fn => fn()); };
const change = name => db.query('update public.curricula set name = $1 where curriculum_id = $2', [name, 'ga-gw']);
// Làm hỏng mọi lệnh đọc dữ liệu (mất mạng giữa chừng), trả hàm khôi phục.
const breakData = () => {
  const working = globalThis.fetch;
  globalThis.fetch = (url, options) => (String(url).endsWith('/api/data') ? Promise.reject(new TypeError('fetch failed')) : working(url, options));
  return () => { globalThis.fetch = working; };
};

before(async () => {
  db = await PGlite.create({ extensions: { pgcrypto } });
  await migrate(db);
  for (const [user, email, role, name] of [[TEACHER, 'gv@ipu.vn', 'teacher', 'Cô Thử'], [STUDENT, 'hv-thu@login.ipu.vn', 'student', 'Học Viên'], [BOSS, 'sep@ipu.vn', 'superintendent', 'Tổng Tài']]) {
    await db.query(`insert into auth.users (id, email, encrypted_password) values ($1, $2, crypt($3, gen_salt('bf', 6)))`, [user, email, PASSWORD]);
    await db.query('insert into public.accounts (id, email, display_name) values ($1, $2, $3) on conflict (id) do update set display_name = excluded.display_name', [user, email, name]);
    await db.query('insert into public.account_roles (account_id, role) values ($1, $2) on conflict do nothing', [user, role]);
  }
  await db.query(`insert into public.students (student_id, account_id, full_name, phone) values ('HV-THU', $1, 'Học Viên', '0912 000 222')`, [STUDENT]);
  await db.query(`insert into public.curricula (curriculum_id, name, level_name, session_count) values ('ga-gw', 'Giáo án', 'L', 2)`);
  await db.query(`insert into public.classes (class_id, name, teacher_account_id, curriculum_id, starts_on, schedule_days) values ('GW-1', 'Lớp', $1, 'ga-gw', '2026-12-07', '{1,3,5}')`, [TEACHER]);
  await db.query(`insert into public.enrollments (class_id, student_id) values ('GW-1', 'HV-THU')`);
  task = (await db.query(`insert into public.class_tasks (class_id, task_code, session_number, source, title, task_kind)
    values ('GW-1', 'T1', 1, 'teacher_extra', 'Bài', 'wt1') returning id`)).rows[0].id;

  const asAuth = fn => db.transaction(async tx => { await tx.exec('set local role ipu_auth'); return fn(tx); });
  const authDb = { query: (sql, params) => asAuth(tx => tx.query(sql, params)), transaction: asAuth };
  filesDir = await mkdtemp(`${tmpdir()}/ipu-gateway-`);
  const app = createApp({ db, authDb, filesDir, filesSecret: 'bi-mat-thu', logger: { error: (...a) => console.error(...a) } });
  server = createServer((request, response) => { requests.push(`${request.method} ${request.url}`); app(request, response); });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  base = `http://127.0.0.1:${server.address().port}`;
  globalThis.window = { location: { origin: base } };
  globalThis.document = {
    baseURI: `${base}/`, get hidden() { return hidden; },
    addEventListener: (type, fn) => listeners.add(fn), removeEventListener: (type, fn) => listeners.delete(fn),
  };
  // auth-config.json do máy chủ phát (phần việc khác); ở đây trả đúng nội dung đã thống nhất.
  globalThis.fetch = async (url, options) => (String(url) === `${base}/auth-config.json`
    ? new Response('{"enabled":true,"configured":true,"authRequested":true,"backend":"ipu","url":""}', { headers: { 'content-type': 'application/json' } })
    : realFetch(url, options));
});
after(async () => { globalThis.fetch = realFetch; server?.close(); await db?.close(); await rm(filesDir, { recursive: true, force: true }); });
beforeEach(() => { newTab(); hidden = false; requests.length = 0; });

const signedIn = async (email = 'gv@ipu.vn', options) => {
  const gateway = createIpuGateway({ url: '' }, options);
  const { error } = await gateway.auth.signInWithPassword({ email, password: PASSWORD });
  assert.equal(error, null);
  return gateway;
};
const asked = () => requests.filter(item => item === 'GET /api/changes').length;

test('đăng nhập bằng email, phiên, ghi nhớ đăng nhập, đăng xuất', async () => {
  const gateway = createIpuGateway({ url: '' });
  assert.deepEqual((await gateway.auth.getSession()).data, { session: null });
  assert.equal((await gateway.auth.getUser()).data.user, null);
  assert.deepEqual(requests, [], 'chưa đăng nhập thì không hỏi máy chủ');

  const wrong = await gateway.auth.signInWithPassword({ email: 'gv@ipu.vn', password: 'sai' });
  assert.equal(wrong.data.user, null);
  assert.equal(wrong.error.code, 'invalid_credentials');
  assert.equal(wrong.error.status, 400);

  const ok = await gateway.auth.signInWithPassword({ email: 'gv@ipu.vn', password: PASSWORD });
  assert.equal(ok.error, null);
  assert.equal(ok.data.user.id, TEACHER);
  const { session } = (await gateway.auth.getSession()).data;
  assert.equal(session.user.id, TEACHER);
  assert.ok(window.sessionStorage.getItem('ipu-server-session'));
  assert.equal(window.localStorage.getItem('ipu-server-session'), null);
  assert.equal((await gateway.auth.getUser()).data.user.email, 'gv@ipu.vn');

  assert.equal((await gateway.auth.signOut()).error, null);
  assert.deepEqual((await gateway.auth.getSession()).data, { session: null });
  assert.equal((await realFetch(`${base}/api/auth/user`, { headers: { Authorization: `Bearer ${session.access_token}` } })).status, 401);

  await db.query('delete from ipu_server.sessions');
  window.localStorage.setItem('ipu-remember-login', 'true');
  await gateway.auth.signInWithPassword({ email: 'gv@ipu.vn', password: PASSWORD });
  assert.ok(window.localStorage.getItem('ipu-server-session'));
  assert.equal(window.sessionStorage.getItem('ipu-server-session'), null);
  const hours = (await db.query('select extract(epoch from expires_at - now()) / 3600 as h from ipu_server.sessions')).rows[0].h;
  assert.ok(Number(hours) > 24, 'ghi nhớ thì phiên dài');
});

test('đăng nhập bằng số điện thoại giữ được lựa chọn ghi nhớ', async () => {
  await db.query('delete from ipu_server.sessions');
  window.localStorage.setItem('ipu-remember-login', 'true');
  const gateway = createIpuGateway({ url: '' });
  const response = await gateway.callFunction('ipu-student-login', { method: 'POST', body: JSON.stringify({ action: 'signIn', identity: '0912000222', password: PASSWORD }) });
  const result = await response.json();
  assert.equal(response.status, 200, JSON.stringify(result));
  const set = await gateway.auth.setSession({ access_token: result.access_token, refresh_token: result.refresh_token });
  assert.equal(set.error, null);
  assert.equal(set.data.user.id, STUDENT);
  const hours = (await db.query('select extract(epoch from expires_at - now()) / 3600 as h from ipu_server.sessions')).rows[0].h;
  assert.ok(Number(hours) > 24);
});

test('đăng nhập số điện thoại sai mật khẩu giữ mã lỗi để web báo đúng', async () => {
  const gateway = createIpuGateway({ url: '' });
  const { error } = await signInIpu(gateway, '0912000222', 'sai-mat-khau');
  assert.equal(error.status, 401);
  assert.equal(error.code, 'invalid_credentials');
});

test('đăng nhập số điện thoại khi mất mạng trả lời báo bằng tiếng Việt, không ném lỗi', async () => {
  const gateway = createIpuGateway({ url: 'http://127.0.0.1:1' });
  const { error } = await signInIpu(gateway, '0912000222', PASSWORD);
  assert.equal(error.status, 503);
  assert.match(error.message, /không phản hồi/);
});

test('phiên đang dùng bị huỷ thì báo một lần; sai mật khẩu, phiên cũ lúc mở trang, đăng xuất thì không', async () => {
  let told = 0;
  const onExpired = () => { told += 1; };
  const gateway = await signedIn('gv@ipu.vn', { onExpired });
  const read = () => gateway.read('accounts', 'id', { where: { id: TEACHER } });
  await read();
  await db.query('delete from ipu_server.sessions');
  assert.equal((await read()).error.status, 401);
  await read();
  assert.equal(told, 1);

  await createIpuGateway({ url: '' }, { onExpired }).read('accounts', 'id'); // mã cũ còn lưu, trang vừa mở
  await gateway.auth.signInWithPassword({ email: 'gv@ipu.vn', password: 'sai' });
  await gateway.auth.signInWithPassword({ email: 'gv@ipu.vn', password: PASSWORD });
  await read();
  await db.query('delete from ipu_server.sessions');
  await gateway.auth.signOut();
  assert.equal(told, 1);
});

test('đọc ghi trả đúng dạng { data, error }', async () => {
  const gateway = await signedIn();
  const me = await gateway.read('accounts', 'display_name, active, account_roles(role)', { where: { id: TEACHER }, one: 'single' });
  assert.deepEqual(me, { data: { display_name: 'Cô Thử', active: true, account_roles: [{ role: 'teacher' }] }, error: null });

  const table = 'teacher_feedback_templates';
  const row = (name, content_html) => ({ teacher_account_id: TEACHER, name, content_html });
  const made = await gateway.insert(table, [row('a', '1'), row('b', '2')], { returning: 'id, name' });
  assert.equal(made.error, null, made.error?.message);
  assert.equal(made.data.length, 2);
  assert.deepEqual(await gateway.update(table, { content_html: '3' }, { where: { id: made.data[0].id } }), { data: null, error: null });
  const list = await gateway.readAll(table, 'name,content_html');
  assert.equal(list.data.find(item => item.name === 'a').content_html, '3');
  const ids = made.data.map(item => item.id);
  const some = await gateway.read(table, 'name', { whereIn: { id: ids }, order: ['name', { ascending: false }], limit: 1 });
  assert.deepEqual(some.data, [{ name: 'b' }]);
  const upserted = await gateway.upsert(table, { id: ids[0], ...row('a', '4') }, { returning: true, one: 'single' });
  assert.equal(upserted.data?.content_html, '4', upserted.error?.message);
  assert.equal((await gateway.remove(table, { whereIn: { id: ids } })).error, null);
  assert.deepEqual((await gateway.read(table, '*')).data, []);
  assert.deepEqual(await gateway.read(table, '*', { where: { name: 'khong' }, one: 'maybeSingle' }), { data: null, error: null });

  const none = await gateway.read(table, '*', { one: 'single' });
  assert.equal(none.data, null);
  assert.equal(none.error.code, 'PGRST116');
  assert.equal((await gateway.rpc('khong_co_ham')).error.code, 'PGRST202');
  const teachers = await gateway.rpc('list_assignable_teachers');
  assert.equal(teachers.error, null);
  assert.ok(Array.isArray(teachers.data));

  // Điều kiện undefined mà rơi mất khi đổi sang JSON thì đọc, xoá, sửa rộng hơn ý muốn.
  for (const call of [
    () => gateway.read('accounts', '*', { where: { id: undefined } }),
    () => gateway.remove(table, { where: { teacher_account_id: TEACHER, name: undefined } }),
    () => gateway.update('accounts', { display_name: 'x' }, { whereIn: { id: [TEACHER, undefined] } }),
  ]) await assert.rejects(async () => call(), /undefined/);
});

test('bảng nhiều dòng chỉ đọc một lần; bảng task lần sau chỉ hỏi mục lục', async () => {
  await db.query(`insert into public.teacher_feedback_templates (teacher_account_id, name, content_html)
    select $1, 'm' || g, '' from generate_series(1, 1100) g`, [TEACHER]);
  const gateway = await signedIn();
  requests.length = 0;
  assert.equal((await gateway.readAll('teacher_feedback_templates', 'id')).data.length, 1100);
  assert.equal(requests.length, 1);
  await db.query('delete from public.teacher_feedback_templates');

  const cache = new Map();
  assert.equal((await gateway.readChanged('class_tasks', cache)).length, 1);
  requests.length = 0;
  assert.equal((await gateway.readChanged('class_tasks', cache, { whereIn: { class_id: ['GW-1'] } }))[0].title, 'Bài');
  assert.equal(requests.length, 1, 'không đổi thì chỉ tải mục lục');
  await db.query(`update public.class_tasks set title = 'Bài mới', updated_at = now() + interval '1 second' where id = $1`, [task]);
  requests.length = 0;
  assert.equal((await gateway.readChanged('class_tasks', cache))[0].title, 'Bài mới');
  assert.equal(requests.length, 2);
});

test('kho tệp: tải lên, link ký, link công khai, tải về, xoá', async () => {
  // Chỉ Team học thuật và Tổng tài được xoá ảnh giáo án.
  const gateway = await signedIn('sep@ipu.vn');
  const files = gateway.files('ipu-curriculum-assets');
  const path = 'class-extra/GW-1/ảnh đề #1.png';
  const file = () => new File(['anh'], 'x.png', { type: 'image/png' });
  const put = await files.upload(path, file(), { upsert: false, contentType: 'image/png' });
  assert.equal(put.error, null, put.error?.message);
  assert.equal(put.data.path, path);
  assert.equal((await files.upload(path, file())).error.statusCode, 409);

  const one = await files.createSignedUrl(path, 3600);
  assert.equal(one.error, null);
  assert.ok(one.data.signedUrl.startsWith(`${base}/storage/v1/object/sign/ipu-curriculum-assets/`), one.data.signedUrl);
  assert.equal(await (await realFetch(one.data.signedUrl)).text(), 'anh');
  const many = await files.createSignedUrls([path, 'khong/co.png'], 3600);
  assert.deepEqual(many.data.map(item => [item.path, Boolean(item.signedUrl)]), [[path, true], ['khong/co.png', false]]);
  const map = await gateway.signUrls('ipu-curriculum-assets', [path, path, ''], 3600);
  assert.equal(await (await realFetch(map.get(path))).text(), 'anh');
  assert.equal(await (await realFetch(files.getPublicUrl(path).data.publicUrl)).text(), 'anh');
  assert.equal(await (await files.download(path)).data.text(), 'anh');
  assert.ok((await files.createSignedUrl('khong/co.png', 60)).error);
  assert.equal((await files.remove([path])).data.length, 1);
  assert.ok((await files.download(path)).error);
});

test('mất mạng thì trả lỗi, không ném', async () => {
  const gateway = await signedIn();
  const dead = createIpuGateway({ url: 'http://127.0.0.1:1' });
  assert.ok((await dead.read('accounts', '*')).error.message);
  assert.ok((await dead.rpc('x')).error.message);
  assert.ok((await dead.files('ipu-student-extra').upload('a', new Blob(['x']))).error.message);
  const signIn = await dead.auth.signInWithPassword({ email: 'a', password: 'b' });
  assert.equal(signIn.error.name, 'AuthRetryableFetchError');
  assert.equal((await dead.auth.getUser()).error.name, 'AuthRetryableFetchError');
  assert.ok((await dead.auth.getSession()).data.session, 'mất mạng không làm mất phiên');
  assert.equal((await gateway.auth.getUser()).data.user.id, TEACHER);
});

test('phiên hết hạn: đọc báo 401 chứ không lặng lẽ thành khách', async () => {
  const gateway = await signedIn();
  await db.query('delete from ipu_server.sessions');
  assert.equal((await gateway.auth.getUser()).data.user, null);
  assert.equal((await gateway.read('curricula', '*')).error.status, 401);
});

test('báo thay đổi: chỉ hỏi khi tab đang hiện, số đổi mới gọi, hết phiên thì ngừng', async () => {
  const gateway = await signedIn('gv@ipu.vn', { pollMs: 20 });
  const calls = [];
  (await gateway.syncChanges())();
  const stop = gateway.watchChanges('kenh', async payload => { calls.push(payload); (await gateway.syncChanges())(); });
  await until(() => asked() >= 3);
  assert.deepEqual(calls, []);

  hidden = true;
  await wait(50);
  const quiet = asked();
  await change('Đổi 1');
  await wait(80);
  assert.equal(asked(), quiet);
  showTab();
  await until(() => calls.length === 1);
  assert.deepEqual(calls[0], {});
  await wait(100);
  assert.equal(calls.length, 1, 'đã đọc lại xong thì không báo nữa');

  await db.query('delete from ipu_server.sessions');
  const before = asked();
  await until(() => asked() > before);
  await wait(80);
  assert.equal(asked(), before + 1, '401 thì ngừng hỏi');
  stop();
  assert.equal(listeners.size, 0);
});

test('báo thay đổi: đọc lại hỏng hoặc bị bỏ qua thì báo tiếp, thưa dần', async () => {
  const gateway = await signedIn('gv@ipu.vn', { pollMs: 20 });
  (await gateway.syncChanges())();
  await change('Đổi 2');
  let signals = 0, reload = async () => {}; // lúc đầu: web bỏ qua tín hiệu (đang tự tải sau khi ghi)
  const stop = gateway.watchChanges('kenh', async () => { signals += 1; await reload(); });
  await until(() => signals === 2);

  // Đọc lại mà lỗi: không được ghi nhớ số mới.
  const restore = breakData();
  let failures = 0;
  reload = async () => {
    const commit = await gateway.syncChanges();
    await gateway.read('curricula', '*');
    commit();
    failures += 1;
  };
  await until(() => failures >= 2);
  const polls = asked(), seen = signals;
  await until(() => asked() >= polls + 8);
  assert.ok(signals - seen <= 3, `phải thưa dần, đã báo thêm ${signals - seen} lần`);

  let loaded = 0;
  reload = async () => {
    restore(); // khôi phục mạng trong lần tải mới, để lần đang hỏng dở không thành công ké
    const commit = await gateway.syncChanges();
    const { error } = await gateway.read('curricula', '*');
    commit();
    if (!error) loaded += 1;
  };
  await until(() => loaded >= 1);
  await wait(60);
  const after = signals;
  await wait(150);
  assert.equal(signals, after);
  stop();
});

test('cầu nối với cấu hình máy chủ riêng: không tải supabase-js, các vai trò dùng được', async () => {
  const teacher = await createIpuAuthBridge();
  assert.equal(teacher.enabled, true, teacher.initializationError?.message);
  assert.equal(teacher.versionedChanges, true);
  const account = await teacher.signIn('gv', PASSWORD);
  assert.equal(account.role, 'teacher');
  assert.deepEqual(await teacher.restoreSession(), account);

  requests.length = 0;
  const snapshot = await teacher.loadDomainData(account);
  assert.equal(requests[0], 'GET /api/changes', 'ghi nhớ số phiên bản trước khi đọc');
  assert.equal(snapshot.classes[0].class_id, 'GW-1');
  assert.equal(snapshot.classTasks.length, 1);
  assert.equal(snapshot.students[0].student_id, 'HV-THU');

  // Thay đổi sau lần tải đầu, trước lần hỏi đầu, vẫn được thấy.
  await change('Đổi 3');
  let signals = 0;
  const stop = teacher.subscribeDomainChanges(() => { signals += 1; });
  showTab();
  await until(() => signals === 1);
  // Tải lại hỏng thì vẫn báo; tải lại được thì thôi.
  const restore = breakData();
  await assert.rejects(teacher.getDomainSnapshot());
  restore();
  showTab();
  await until(() => signals === 2);
  await teacher.getDomainSnapshot();
  requests.length = 0;
  showTab();
  await until(() => asked() === 1);
  await wait(50);
  assert.equal(signals, 2);
  stop();

  newTab();
  const learner = await createIpuAuthBridge();
  const me = await learner.signIn('0912 000 222', PASSWORD);
  assert.equal(me.role, 'student');
  await assert.rejects(learner.signIn('0912 000 222', 'sai-mat-khau'), Error);
  const draft = await learner.saveStudentWorkspace({ classTaskId: task, contentHtml: '<p>nháp</p>', elapsedSeconds: 15 });
  assert.equal(draft.status, 'draft');
  const sent = await learner.saveStudentWorkspace({ classTaskId: task, mode: 'submit', contentHtml: '<p>nộp</p>', elapsedSeconds: 30 });
  assert.equal(sent.version.version_number, 1);
  const path = await learner.uploadStudentExtraImage({ file: new File(['anh'], 'a.png', { type: 'image/png' }), classId: 'GW-1', studentId: 'HV-THU' });
  assert.equal(await (await realFetch(await learner.createSignedStudentExtraImageUrl({ path }))).text(), 'anh');
  assert.equal((await learner.loadDomainData(me)).submissions.length, 1);
  assert.equal(await learner.updateOwnPassword(PASSWORD), true);

  newTab();
  const again = await createIpuAuthBridge();
  await again.signIn('gv', PASSWORD);
  const published = await again.publishFeedback({ classTaskId: task, studentId: 'HV-THU', contentHtml: '<p>tốt</p>', criteria: ['a'], comments: [{ text: 'ok' }] });
  assert.equal(published.version.version_number, 1);

  newTab();
  const boss = await createIpuAuthBridge();
  await boss.signIn('sep', PASSWORD);
  assert.ok((await boss.listAssignableTeachers()).length);
  assert.ok((await boss.listStaff()).staff.some(item => item.email === 'gv@ipu.vn'));
  await boss.signOut();
  assert.equal(await boss.restoreSession(), null);
});
