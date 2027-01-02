// Tài khoản Tổng tài đầu tiên cho database trống. Chủ dự án đặt ADMIN_EMAIL, ADMIN_PASSWORD trong cấu hình nơi chạy;
// đã có Tổng tài thì hai biến này không còn tác dụng gì. Lời báo không nhắc email hay mật khẩu vì nó vào nhật ký.
import { createUser } from './functions.mjs';

const EMAIL = /^[^\s@]+@[^\s@]+$/;

// `db` là kết nối quản trị dùng lúc dựng database.
export async function ensureFirstAdmin(db, { email, password, name } = {}) {
  if (!email && !password) return { status: 'skipped', message: '' };
  const refused = reason => ({ status: 'refused', message: `Chưa tạo tài khoản Tổng tài: ${reason}` });
  return db.transaction(async tx => {
    await tx.query('select pg_advisory_xact_lock(7261002)');
    const found = await tx.query(`select 1 from public.account_roles where role::text = 'superintendent' limit 1`);
    if (found.rows.length) return { status: 'exists', message: 'Đã có tài khoản Tổng tài. Hãy xoá ADMIN_EMAIL và ADMIN_PASSWORD khỏi cấu hình.' };
    const login = String(email || '').trim().toLowerCase();
    const secret = String(password || '');
    if (!EMAIL.test(login)) return refused('ADMIN_EMAIL chưa đúng dạng email.');
    // bcrypt chỉ dùng 72 byte đầu.
    if (secret.length < 12 || Buffer.byteLength(secret) > 72) return refused('ADMIN_PASSWORD cần từ 12 đến 72 ký tự.');
    const taken = await tx.query('select 1 from auth.users where lower(email) = $1', [login]);
    if (taken.rows.length) return refused('email này đã thuộc một tài khoản khác.');
    const display = String(name || '').trim() || 'Tổng tài';
    const id = await createUser(tx, { email: login, password: secret });
    await tx.query('insert into public.accounts (id, email, display_name, active) values ($1, $2, $3, true)', [id, login, display]);
    await tx.query(`insert into public.account_roles (account_id, role) values ($1, 'superintendent')`, [id]);
    return { status: 'created', message: 'Đã tạo tài khoản Tổng tài đầu tiên. Đăng nhập, đổi mật khẩu, rồi xoá ADMIN_EMAIL và ADMIN_PASSWORD.' };
  });
}
