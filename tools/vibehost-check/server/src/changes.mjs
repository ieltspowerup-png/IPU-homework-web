// "Có gì mới không?" cho web. Trả một chuỗi phiên bản; chuỗi đổi thì web đọc lại dữ liệu (qua RLS).
// `db` là kết nối ipu_auth. Số đếm do trigger trong sql/changes.sql tăng.

// Trả null khi tài khoản không có vai trò nào.
export async function changeVersion(db, userId) {
  const { rows } = await db.query(
    `with me as (select bool_or(r.role::text <> 'student') as staff, count(*) as roles from public.account_roles r where r.account_id = $1),
          mine as (select 's:' || student_id as scope from public.students where account_id = $1)
     select case when me.roles = 0 then null
                 when me.staff then (select version::text from ipu_server.changes where scope = 'staff')
                 else (select version::text from ipu_server.changes where scope = 'shared') || '.' ||
                      (select coalesce(sum(c.version), 0)::text from ipu_server.changes c join mine on mine.scope = c.scope)
            end as version
       from me`, [userId]);
  return rows[0].version;
}
