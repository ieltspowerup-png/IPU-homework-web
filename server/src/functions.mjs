// Ba chức năng máy chủ, thay Edge Functions trong supabase/functions. Giữ nguyên địa chỉ, dữ liệu vào ra và lời báo
// để web không phải đổi. Ghi database bằng kết nối ipu_auth: câu lệnh cố định, có tham số, quyền cấp ở grants.sql.
import { randomUUID } from 'node:crypto';

const STAFF_ROLES = new Set(['teacher', 'academic', 'advisor', 'superintendent']);
const WRONG = 'Thông tin đăng nhập chưa đúng.';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@]+@[^\s@]+$/;
const DOC_URL = /^https:\/\/docs\.google\.com\/document\/d\/([A-Za-z0-9_-]{10,})(?:[/?#]|$)/;

class Refusal extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const refuse = (status, message) => { throw new Refusal(status, message); };

const normalizedPhone = value => {
  let digits = String(value || '').replace(/\D/g, '');
  if (digits.startsWith('0084')) digits = `0${digits.slice(4)}`;
  else if (digits.startsWith('84') && digits.length === 11) digits = `0${digits.slice(2)}`;
  return digits;
};
// bcrypt chỉ dùng 72 byte đầu.
const checkPassword = (password, message) => {
  if (password.length < 6 || Buffer.byteLength(password) > 72) refuse(400, message);
};

export async function createUser(tx, { email, password, metadata = {} }) {
  const id = randomUUID();
  await tx.query(
    `insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
     values ($1, 'authenticated', 'authenticated', $2, crypt($3, gen_salt('bf', 10)), now(), '{"provider":"email","providers":["email"]}', $4, now(), now())`,
    [id, email, password, JSON.stringify(metadata)]);
  return id;
}
const setPassword = (tx, id, password) =>
  tx.query(`update auth.users set encrypted_password = crypt($2, gen_salt('bf', 10)), updated_at = now() where id = $1`, [id, password]);
const emailOwner = async (tx, email) => (await tx.query('select id from auth.users where lower(email) = $1', [email])).rows[0]?.id || null;

// Google trả lời thế nào với người lạ → link mở được hay không. Không bao giờ đọc nội dung bài.
function classifyDoc(status, location) {
  if (status === 404 || status === 410) return 'not_found';
  if (status === 401 || status === 403) return 'restricted';
  if (status === 200) return 'open';
  if (status >= 300 && status < 400 && location) {
    let host = '';
    try { host = new URL(location, 'https://docs.google.com').hostname; } catch { return 'unknown'; }
    if (host === 'accounts.google.com' || host.endsWith('.accounts.google.com')) return 'restricted';
    if (host.endsWith('.googleusercontent.com')) return 'open';
  }
  return 'unknown';
}

export function createFunctions({ db, auth, fetchDocs = fetch, logger = console }) {
  const rolesOf = async id => (await db.query('select role::text as role from public.account_roles where account_id = $1', [id])).rows.map(row => row.role);

  async function signedIn(token, message) {
    return (await auth.userFor(token)) || refuse(401, message);
  }

  async function phoneSignIn(body, address) {
    const identity = typeof body.identity === 'string' ? body.identity.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const phone = normalizedPhone(identity);
    if (!/^\+?[\d\s().-]+$/.test(identity) || phone.length < 9 || phone.length > 12 || !password) refuse(401, WRONG);
    const tooMany = 'Bạn đã nhập sai quá nhiều lần. Vui lòng thử lại sau 15 phút.';
    const key = `p:${phone}`;
    // Đang bị chặn thì không tốn công đọc bảng học viên.
    if (auth.isBlocked(key, address)) refuse(429, tooMany);
    const { rows } = await db.query(`select student_id, phone from public.students where phone is not null`);
    const matches = rows.filter(row => normalizedPhone(row.phone) === phone);
    // Số lạ hoặc trùng vẫn đi qua đúng đường kiểm mật khẩu, để thời gian, lời báo và giới hạn thử giống hệt nhau.
    const email = matches.length === 1 ? `${matches[0].student_id.toLowerCase()}@login.ipu.vn` : `${phone}@khong-co.invalid`;
    const result = await auth.signIn({ email, password, remember: body.remember === true, address, key });
    if (result.error === 'too_many') refuse(429, tooMany);
    if (result.error) refuse(401, WRONG);
    // Máy chủ này chỉ có một mã phiên; web cũ đòi đủ hai trường.
    return { access_token: result.token, refresh_token: result.token };
  }

  async function studentLogin({ token, body, address }) {
    if (body.action === 'signIn') return phoneSignIn(body, address);
    const caller = await signedIn(token, 'Phiên đăng nhập đã hết hạn.');
    const roles = await rolesOf(caller.id);
    if (!roles.includes('advisor') && !roles.includes('superintendent')) refuse(403, 'Bạn không có quyền quản lý đăng nhập học viên.');
    const studentId = String(body.studentId || '').trim().toUpperCase();
    const password = String(body.password || '123456');
    if (!/^HV-[A-Z0-9-]+$/.test(studentId)) refuse(400, 'Mã học viên không hợp lệ.');
    checkPassword(password, 'Mật khẩu cần có ít nhất 6 ký tự.');

    return db.transaction(async tx => {
      const student = (await tx.query('select student_id, full_name, account_id from public.students where student_id = $1 for update', [studentId])).rows[0];
      if (!student) refuse(404, `Không tìm thấy học viên ${studentId}.`);
      const email = `${student.student_id.toLowerCase()}@login.ipu.vn`;
      const owner = await emailOwner(tx, email);
      // Hồ sơ trỏ nhầm (hoặc bị trỏ cố ý) sang tài khoản nhân sự thì không được đổi mật khẩu hay xoá tài khoản đó.
      for (const id of new Set([student.account_id, owner].filter(Boolean))) {
        const staff = await tx.query(`select 1 from public.account_roles where account_id = $1 and role::text <> 'student'`, [id]);
        if (staff.rows.length) refuse(409, 'Hồ sơ này đang gắn với tài khoản nhân sự. Vui lòng báo Tổng tài kiểm tra.');
      }
      let id = student.account_id || owner;
      const metadata = { student_id: student.student_id, full_name: student.full_name };
      if (id && (body.rebuild || (owner && owner !== id))) {
        for (const old of new Set([id, owner].filter(Boolean))) await tx.query('delete from auth.users where id = $1', [old]);
        id = null;
      }
      if (id) {
        await setPassword(tx, id, password);
        await tx.query(`update auth.users set email = $2, deleted_at = null, banned_until = null, email_confirmed_at = coalesce(email_confirmed_at, now()),
                        raw_user_meta_data = $3 where id = $1`, [id, email, JSON.stringify(metadata)]);
      } else {
        id = await createUser(tx, { email, password, metadata });
      }
      await tx.query(
        `insert into public.accounts (id, username, display_name, email, active) values ($1, $2, $3, $4, true)
         on conflict (id) do update set username = excluded.username, display_name = excluded.display_name, email = excluded.email, active = true`,
        [id, student.student_id, student.full_name, email]);
      await tx.query(`insert into public.account_roles (account_id, role) values ($1, 'student') on conflict do nothing`, [id]);
      await tx.query('update public.students set account_id = $1 where student_id = $2', [id, student.student_id]);
      return { studentId: student.student_id, email, accountId: id };
    });
  }

  async function adminStaff({ token, method, body }) {
    const caller = await signedIn(token, 'Phiên đăng nhập không hợp lệ.');
    if (!(await rolesOf(caller.id)).includes('superintendent')) refuse(403, 'Bạn không có quyền Tổng tài.');
    if (method === 'GET') {
      const { rows } = await db.query(
        `select a.id, a.display_name, a.email, a.active, a.created_at, a.updated_at, array_agg(r.role::text order by r.role) as roles
           from public.accounts a join public.account_roles r on r.account_id = a.id
          where r.role::text = any($1) group by a.id order by a.display_name`, [[...STAFF_ROLES]]);
      return { staff: rows.map(row => ({ id: row.id, name: row.display_name, email: row.email, active: row.active,
        createdAt: row.created_at, updatedAt: row.updated_at, roles: row.roles })) };
    }

    const name = String(body.name || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const roles = [...new Set(Array.isArray(body.roles) ? body.roles : [])].filter(role => STAFF_ROLES.has(role));
    const accountId = String(body.accountId || '').toLowerCase();
    const taken = async (tx, id) => {
      const owner = await emailOwner(tx, email);
      if (owner && owner !== id) refuse(400, 'Email này đã được dùng cho tài khoản khác.');
    };
    const existing = async tx => {
      const found = UUID.test(accountId) && (await tx.query('select 1 from public.accounts where id = $1 for update', [accountId])).rows.length;
      if (!found) refuse(400, 'Không tìm thấy tài khoản.');
    };
    const addRoles = (tx, id) => tx.query('insert into public.account_roles (account_id, role) select $1, unnest($2::text[])::public.ipu_role', [id, roles]);

    if (body.action === 'create') {
      const message = 'Cần tên, email, mật khẩu và ít nhất một role.';
      if (!name || !EMAIL.test(email) || !roles.length) refuse(400, message);
      checkPassword(password, message);
      return db.transaction(async tx => {
        await taken(tx, null);
        const id = await createUser(tx, { email, password });
        await tx.query('insert into public.accounts (id, display_name, email, active) values ($1, $2, $3, true)', [id, name, email]);
        await addRoles(tx, id);
        return { success: true, accountId: id };
      });
    }
    if (body.action === 'update') {
      if (!name || !EMAIL.test(email) || !roles.length) refuse(400, 'Thông tin tài khoản chưa đầy đủ.');
      return db.transaction(async tx => {
        await existing(tx);
        await taken(tx, accountId);
        await tx.query('update auth.users set email = $2, updated_at = now() where id = $1', [accountId, email]);
        await tx.query('update public.accounts set display_name = $2, email = $3, active = $4 where id = $1', [accountId, name, email, Boolean(body.active)]);
        await tx.query('delete from public.account_roles where account_id = $1', [accountId]);
        await addRoles(tx, accountId);
        if (!body.active) await tx.query('delete from ipu_server.sessions where user_id = $1', [accountId]);
        return { success: true };
      });
    }
    if (body.action === 'reset-password') {
      checkPassword(password, 'Mật khẩu mới cần tối thiểu 6 ký tự.');
      return db.transaction(async tx => {
        await existing(tx);
        await setPassword(tx, accountId, password);
        return { success: true };
      });
    }
    if (body.action === 'delete') {
      if (accountId === caller.id) refuse(400, 'Bạn không thể xoá chính tài khoản Tổng tài đang đăng nhập.');
      return db.transaction(async tx => {
        await existing(tx);
        await tx.query('delete from auth.users where id = $1', [accountId]);
        return { success: true };
      });
    }
    return refuse(400, 'Thao tác không hợp lệ.');
  }

  // Chỉ người đã đăng nhập mới dùng được, để không thành cổng gọi hộ cho người lạ.
  async function docsAccess({ token, body }) {
    await signedIn(token, 'Phiên đăng nhập đã hết hạn.');
    const docId = DOC_URL.exec(String(body.url || '').trim())?.[1] || refuse(400, 'Link Google Docs không hợp lệ.');
    try {
      const response = await fetchDocs(`https://docs.google.com/document/d/${docId}/export?format=txt`, {
        method: 'GET', redirect: 'manual', signal: AbortSignal.timeout(8000), headers: { 'User-Agent': 'IPU-docs-access-check' },
      });
      await response.body?.cancel().catch(() => {});
      return { status: classifyDoc(response.status, response.headers.get('Location')) };
    } catch {
      return { status: 'unknown' };
    }
  }

  const handlers = {
    'POST ipu-student-login': studentLogin,
    'GET ipu-admin-staff': adminStaff,
    'POST ipu-admin-staff': adminStaff,
    'POST ipu-docs-access': docsAccess,
  };

  // Trả [mã, thân]. Lỗi có dạng { error: 'lời' } đúng như web đang đọc.
  return Object.fromEntries(Object.entries(handlers).map(([route, handler]) => [route, async request => {
    try {
      return [200, await handler(request)];
    } catch (error) {
      if (error instanceof Refusal) return [error.status, { error: error.message }];
      // Nhóm 22: dữ liệu gửi lên sai dạng (ví dụ ký tự NUL), không phải lỗi máy chủ.
      if (/^22/.test(error.code || '')) return [400, { error: 'Dữ liệu không hợp lệ.' }];
      logger.error('[IPU]', route, error.code || error.name, error.message);
      return [500, { error: 'Máy chủ gặp lỗi. Vui lòng thử lại.' }];
    }
  }]));
}
