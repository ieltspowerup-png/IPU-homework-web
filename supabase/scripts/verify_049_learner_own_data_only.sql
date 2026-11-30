-- KIỂM TRA sau khi chạy IPU 49 (chỉ đọc, không sửa dữ liệu).
-- Chạy từng khối trong Supabase SQL Editor. Thay <...> bằng giá trị thật.

-- 0) Lấy 2 học viên cùng một lớp và tài khoản giáo viên của lớp đó.
select e.class_id, s.student_id, s.account_id as student_account, c.teacher_account_id
from public.enrollments e
join public.students s on s.student_id = e.student_id
join public.classes c on c.class_id = e.class_id
where s.account_id is not null
order by e.class_id, s.student_id
limit 20;

-- 1) Đóng vai học viên A: chỉ được thấy đúng 1 hồ sơ (của mình).
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"<ACCOUNT_ID_CUA_HOC_VIEN_A>","role":"authenticated"}', true);
select count(*) as students_visible from public.students;        -- mong đợi: 1
select count(*) as submissions_visible from public.submissions;  -- mong đợi: chỉ bài của A
select count(distinct student_id) as other_students_in_submissions from public.submissions; -- mong đợi: 1
rollback;

-- 2) Đóng vai giáo viên của lớp: vẫn thấy học viên trong lớp mình.
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"<ACCOUNT_ID_GIAO_VIEN>","role":"authenticated"}', true);
select count(*) as students_visible from public.students;        -- mong đợi: số học viên trong các lớp của GV
rollback;

-- 3) Đóng vai tư vấn viên / academic: vẫn thấy toàn bộ như trước.
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"<ACCOUNT_ID_TU_VAN_HOAC_ACADEMIC>","role":"authenticated"}', true);
select count(*) as students_visible from public.students;        -- mong đợi: toàn bộ học viên
rollback;
