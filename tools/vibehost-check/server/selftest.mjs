// CHỈ CHO APP THỬ: khởi động máy chủ thật, tự thử qua HTTP bằng tài khoản giả, ghi kết quả vào nhật ký rồi xoá tài khoản.
// Mật khẩu sinh ngẫu nhiên trong bộ nhớ, không in ra đâu cả.
import { randomBytes, randomUUID } from 'node:crypto';
import pg from 'pg';

await import('./src/index.mjs');
const base = `http://127.0.0.1:${Number(process.env.PORT) || 3000}`;
const log = (ok, name, detail = '') => console.log(`[TUKIEM] ${ok ? 'DAT ' : 'HONG'} ${name}${detail ? ` | ${detail}` : ''}`);
const call = async (method, path, body, token) => {
  const response = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: response.status, ...(await response.json()) };
};
const check = async (name, fn) => {
  try {
    const detail = await fn();
    log(detail === true, name, detail === true ? '' : JSON.stringify(detail).slice(0, 300));
  } catch (error) { log(false, name, error.code || error.message); }
};

for (let i = 0; i < 40; i += 1) {
  if (await fetch(`${base}/api/health`).then(r => r.ok, () => false)) break;
  await new Promise(done => setTimeout(done, 500));
}

const admin = new pg.Client({ connectionString: process.env.DATABASE_URL });
await admin.connect();
const users = [randomUUID(), randomUUID()];
const password = randomBytes(18).toString('base64url');
const email = id => `tukiem-${id}@ipu.test`;
try {
  for (const id of users) {
    await admin.query(`insert into auth.users (id, email, encrypted_password) values ($1, $2, crypt($3, gen_salt('bf', 8)))`, [id, email(id), password]);
    await admin.query(`insert into public.accounts (id, email, display_name) values ($1, $2, 'Tu kiem') on conflict (id) do nothing`, [id, email(id)]);
    await admin.query(`insert into public.account_roles (account_id, role) values ($1, 'teacher') on conflict do nothing`, [id]);
  }
  const [me, other] = users;
  const login = id => call('POST', '/api/auth/login', { email: email(id), password });
  const token = (await login(me)).access_token;
  const otherToken = (await login(other)).access_token;
  const data = (body, who = token) => call('POST', '/api/data', body, who);
  const folder = { op: 'insert', table: 'teacher_document_folders', values: { teacher_account_id: me, name: 'tu-kiem' }, returning: true, one: 'single' };
  let id;

  await check('dang nhap', async () => Boolean(token && otherToken) || 'khong co ma phien');
  await check('them va tra ve dong', async () => { const r = await data(folder); id = r.data?.id; return Boolean(id) || r; });
  await check('doc, loc, sap xep', async () => { const r = await data({ op: 'select', table: 'teacher_document_folders', columns: 'id,name', whereIn: { id: [id] }, order: ['name'] }); return r.data?.length === 1 || r; });
  await check('doc long vai tro', async () => { const r = await data({ op: 'select', table: 'accounts', columns: 'display_name, account_roles(role)', where: { id: me }, one: 'single' }); return r.data?.account_roles?.[0]?.role === 'teacher' || r; });
  await check('ghi de (upsert)', async () => { const r = await data({ op: 'upsert', table: 'teacher_document_folders', values: { id, teacher_account_id: me, name: 'tu-kiem-2' }, returning: true, one: 'single' }); return r.data?.name === 'tu-kiem-2' || r; });
  await check('goi ham', async () => { const a = await data({ op: 'rpc', fn: 'is_staff' }); const b = await data({ op: 'rpc', fn: 'has_ipu_role', args: { requested_role: 'teacher' } }); return (a.data === true && b.data === true) || [a, b]; });
  await check('nguoi khac khong sua duoc', async () => { await data({ op: 'update', table: 'teacher_document_folders', values: { name: 'pha' }, where: { id } }, otherToken); const r = await data({ op: 'select', table: 'teacher_document_folders', columns: 'name', where: { id }, one: 'single' }); return r.data?.name === 'tu-kiem-2' || r; });
  await check('khach khong doc, khong ghi duoc', async () => { const r = await data({ op: 'select', table: 'teacher_document_folders' }, null); const w = await data(folder, null); return (r.data?.length === 0 && w.status === 403) || [r, w]; });
  await check('xoa', async () => { const r = await data({ op: 'delete', table: 'teacher_document_folders', where: { id }, returning: true }); return r.data?.length === 1 || r; });
  await check('dang xuat', async () => { await call('POST', '/api/auth/logout', {}, token); return (await call('GET', '/api/auth/user', null, token)).status === 401 || 'phien van con'; });
} catch (error) {
  log(false, 'chuan bi', error.code || error.message);
} finally {
  await admin.query('delete from public.teacher_document_folders where teacher_account_id = any($1)', [users]).catch(() => {});
  await admin.query('delete from auth.users where id = any($1)', [users]).then(() => log(true, 'xoa tai khoan thu'), error => log(false, 'xoa tai khoan thu', error.code));
  await admin.end();
}
