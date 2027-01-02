// Chạy thử máy chủ riêng tại máy này, database giả trong bộ nhớ (PGlite), dữ liệu giả. Tắt là mất.
//   node tests/db/chay-thu.mjs   rồi mở http://127.0.0.1:4599
// Tài khoản thử (chỉ dùng tại máy này), mật khẩu thu-nghiem-123: sep@ / gv@ / hocthuat@ / tuvan@ipu.test; học viên: 0900000009.
import { mkdtemp } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { createApp } from '../../server/src/app.mjs';
import { migrate } from '../../server/src/migrate.mjs';

const db = await PGlite.create({ extensions: { pgcrypto } });
await migrate(db);
const people = [['sep', 'superintendent', 'Tổng tài Thử'], ['gv', 'teacher', 'Giáo viên Thử'], ['hocthuat', 'academic', 'Học thuật Thử'],
  ['tuvan', 'advisor', 'Tư vấn Thử'], ['hv-thu', 'student', 'Học viên Thử']];
const ids = {};
for (const [index, [name, role, label]] of people.entries()) {
  const id = ids[role] = `00000000-0000-4000-8000-00000000c00${index + 1}`;
  const email = role === 'student' ? `${name}@login.ipu.vn` : `${name}@ipu.test`; // học viên: đúng dạng email đăng nhập
  await db.query(`insert into auth.users (id, email, encrypted_password) values ($1, $2, crypt('thu-nghiem-123', gen_salt('bf', 6)))`, [id, email]);
  await db.query('insert into public.accounts (id, email, display_name) values ($1, $2, $3)', [id, email, label]);
  await db.query('insert into public.account_roles (account_id, role) values ($1, $2)', [id, role]);
}
await db.query(`insert into public.curricula (curriculum_id, name, level_name, session_count) values ('GA-THU', 'Giáo án thử', 'Foundation', 24)`);
await db.query(`insert into public.curriculum_revisions (curriculum_id, version_label, status) values ('GA-THU', 'V1', 'published')`);
await db.query(`insert into public.classes (class_id, name, teacher_account_id, curriculum_id, starts_on, schedule_days) values ('K-THU', 'Lớp thử', $1, 'GA-THU', '2026-12-07', '{1,3,5}')`, [ids.teacher]);
await db.query(`insert into public.students (student_id, account_id, full_name, phone) values ('HV-THU', $1, 'Học viên Thử', '0900000009')`, [ids.student]);
await db.query(`insert into public.enrollments (class_id, student_id, status) values ('K-THU', 'HV-THU', 'official')`);
await db.query(`insert into public.class_tasks (class_id, task_code, session_number, source, title, task_kind, instructions_html) values ('K-THU', 'thu-wt2', 1, 'master', 'Bài viết thử', 'wt2', '<p>Viết một đoạn ngắn.</p>')`);

// PGlite có một kết nối: phần đăng nhập chạy đúng quyền ipu_auth bằng một giao dịch.
const asAuth = fn => db.transaction(async tx => { await tx.exec('set local role ipu_auth'); return fn(tx); });
const app = createApp({ db, authDb: { query: (sql, params) => asAuth(tx => tx.query(sql, params)), transaction: asAuth },
  filesDir: await mkdtemp(`${tmpdir()}/ipu-thu-`), filesSecret: 'chi-de-chay-thu', fetchDocs: async () => new Response(null, { status: 200 }), webDir: fileURLToPath(new URL('../../public/app', import.meta.url)) });
createServer((request, response) => {
  response.on('finish', () => { if (response.statusCode >= 400) console.log(response.statusCode, request.method, request.url.split('?')[0]); });
  app(request, response);
}).listen(Number(process.env.PORT) || 4599, '127.0.0.1', () => console.log('[IPU] chạy thử ở http://127.0.0.1:4599'));
