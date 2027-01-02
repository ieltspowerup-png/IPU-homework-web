// Đăng nhập bằng email. Mật khẩu giữ dạng bcrypt như Supabase nên tài khoản cũ dùng tiếp được.
// `db` ở đây là kết nối ipu_auth; mọi câu lệnh là cố định và có tham số.
import { createHash, randomBytes } from 'node:crypto';

const HOUR = 60 * 60 * 1000;
export const SESSION_HOURS = 12;
export const REMEMBER_HOURS = 30 * 24;
const MAX_PER_ACCOUNT = 5;
const MAX_PER_ADDRESS = 30;
const WINDOW_MS = 15 * 60 * 1000;

const hashToken = token => createHash('sha256').update(token).digest('hex');
const USER_COLUMNS = 'u.id, u.email, u.raw_user_meta_data, u.raw_app_meta_data';
// Web khoá nhân sự bằng accounts.active = false, không dùng banned_until.
const ACTIVE = `u.deleted_at is null and (u.banned_until is null or u.banned_until < now())
  and not exists (select 1 from public.accounts a where a.id = u.id and a.active = false)`;
const MARK = `encode(sha256(convert_to(coalesce(u.encrypted_password, ''), 'UTF8')), 'hex')`;
const publicUser = row => ({ id: row.id, email: row.email, user_metadata: row.raw_user_meta_data || {}, app_metadata: row.raw_app_meta_data || {} });

export function createAuth(db, { now = () => Date.now(), minFailMs = 300 } = {}) {
  const attempts = new Map(); // khoá → { count, since }. Một máy chủ nên giữ trong bộ nhớ là đủ.
  const recent = key => {
    const entry = attempts.get(key);
    if (entry && now() - entry.since < WINDOW_MS) return entry;
    attempts.delete(key);
    return null;
  };
  const blocked = (key, limit) => (recent(key)?.count || 0) >= limit;
  const uncount = key => {
    const entry = recent(key);
    if (entry && entry.count > 0) entry.count -= 1;
  };
  const count = key => {
    if (attempts.size > 5000) for (const known of [...attempts.keys()]) recent(known);
    const entry = recent(key) || { count: 0, since: now() };
    entry.count += 1;
    attempts.set(key, entry);
  };

  // Lần đăng nhập sai luôn mất ít nhất minFailMs: mật khẩu cũ và mới băm nhanh chậm khác nhau,
  // không để đoán được email nào có tài khoản qua thời gian trả lời.
  async function signIn(input) {
    const started = Date.now();
    const result = await attempt(input);
    if (result.error === 'invalid') await new Promise(done => setTimeout(done, Math.max(0, minFailMs - (Date.now() - started))));
    return result;
  }

  // Chỉ nhận chữ; ký tự NUL thì database không nhận được.
  const text = value => (typeof value === 'string' && !value.includes('\u0000') ? value : '');
  const isBlocked = (key, address = '') => blocked(key, MAX_PER_ACCOUNT) || blocked(`ip:${address}`, MAX_PER_ADDRESS);

  async function attempt({ email, password: raw, remember = false, address = '', key }) {
    const password = text(raw);
    const login = text(email).trim().toLowerCase().slice(0, 254);
    const accountKey = key || `a:${login}`, addressKey = `ip:${address}`;
    if (isBlocked(accountKey, address)) return { error: 'too_many' };
    // Đếm trước khi kiểm để nhiều yêu cầu gửi cùng lúc không lọt qua giới hạn.
    count(accountKey); count(addressKey);
    if (!login || !password) return { error: 'invalid' };
    const { rows } = await db.query(
      `select ${USER_COLUMNS}, case when u.encrypted_password like '$2a$%' then u.encrypted_password = crypt($2, u.encrypted_password) else false end as ok,
              ${MARK} as mark
         from auth.users u where lower(u.email) = $1 and ${ACTIVE}`, [login, String(password)]);
    // Email không tồn tại vẫn tốn thời gian băm, để không đoán được tài khoản nào có thật.
    if (!rows.length) await db.query(`select crypt($1, gen_salt('bf', 10))`, [String(password)]);
    if (rows.length !== 1 || !rows[0].ok) return { error: 'invalid' };
    // Chỉ lần sai mới tính cho địa chỉ, để cả lớp dùng chung wifi không bị chặn.
    attempts.delete(accountKey);
    uncount(addressKey);
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(now() + (remember ? REMEMBER_HOURS : SESSION_HOURS) * HOUR);
    await db.query('delete from ipu_server.sessions where expires_at < now()');
    await db.query('insert into ipu_server.sessions (token_hash, user_id, expires_at, password_mark) values ($1, $2, $3, $4)',
      [hashToken(token), rows[0].id, expiresAt.toISOString(), rows[0].mark]);
    await db.query('update auth.users set last_sign_in_at = now() where id = $1', [rows[0].id]);
    return { token, expiresAt: expiresAt.toISOString(), user: publicUser(rows[0]) };
  }

  async function userFor(token) {
    if (!token) return null;
    const { rows } = await db.query(
      `select ${USER_COLUMNS} from ipu_server.sessions s join auth.users u on u.id = s.user_id
        where s.token_hash = $1 and s.expires_at > now() and s.password_mark = ${MARK} and ${ACTIVE}`, [hashToken(token)]);
    if (!rows.length) return null;
    // Đang dùng thì gia hạn (mỗi giờ tối đa một lần ghi): hết hạn giữa lúc viết bài là mất bài.
    await db.query('update ipu_server.sessions set expires_at = $2 where token_hash = $1 and expires_at < $3',
      [hashToken(token), new Date(now() + SESSION_HOURS * HOUR).toISOString(), new Date(now() + (SESSION_HOURS - 1) * HOUR).toISOString()]);
    return publicUser(rows[0]);
  }

  async function signOut(token) {
    if (token) await db.query('delete from ipu_server.sessions where token_hash = $1', [hashToken(token)]);
  }

  // Đổi mật khẩu của chính mình: giữ phiên đang dùng, huỷ các phiên khác.
  async function changePassword(token, password) {
    const user = await userFor(token);
    if (!user) return { error: 'unauthorized' };
    const value = String(password || '');
    // bcrypt chỉ dùng 72 byte đầu.
    if (value.length < 6 || Buffer.byteLength(value) > 72) return { error: 'weak' };
    await db.query(`update auth.users set encrypted_password = crypt($2, gen_salt('bf', 10)), updated_at = now() where id = $1`, [user.id, value]);
    await db.query('delete from ipu_server.sessions where user_id = $1 and token_hash <> $2', [user.id, hashToken(token)]);
    await db.query(`update ipu_server.sessions s set password_mark = ${MARK} from auth.users u where u.id = s.user_id and s.token_hash = $1`, [hashToken(token)]);
    return { user };
  }

  return { isBlocked, signIn, userFor, signOut, changePassword };
}
