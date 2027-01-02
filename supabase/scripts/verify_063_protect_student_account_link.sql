-- Chỉ đọc. Liệt kê hồ sơ học viên đang gắn với, hoặc trùng email đăng nhập của, tài khoản nhân sự.
-- Kết quả đúng: không có dòng nào. Nếu có, xem lại ai đã sửa và đổi mật khẩu tài khoản đó.
select s.student_id, s.full_name, u.id as account_id, u.email, string_agg(r.role::text, ', ') as roles
from public.students s
join auth.users u
  on u.id = s.account_id or lower(u.email) = lower(s.student_id) || '@login.ipu.vn'
join public.account_roles r on r.account_id = u.id and r.role <> 'student'
group by s.student_id, s.full_name, u.id, u.email
order by s.student_id;
