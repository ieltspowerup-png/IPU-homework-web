-- ROLLBACK for IPU 63. Chạy trong SQL Editor, chọn Without RLS.
-- Chú ý: mở lại lỗ hổng cho tư vấn chiếm tài khoản nhân sự qua hồ sơ học viên.

drop trigger if exists students_protect_account_link on public.students;
drop function if exists public.protect_student_account_link();
grant execute on function public.reset_student_login_password(text, text) to anon, authenticated;

notify pgrst, 'reload schema';
