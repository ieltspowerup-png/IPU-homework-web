-- QUERY TITLE: IPU 10 — Khoá bài và xuất bản feedback
-- PURPOSE: Cho phép Giáo viên được phân quyền khoá đúng bài khi bắt đầu chấm,
--          rồi ghi đè feedback mới nhất cùng comment/tiêu chí vào Supabase.
-- RUN: Chạy một lần sau IPU 09.
-- SAFE TO RE-RUN: Có; policy chỉ được tạo nếu chưa tồn tại.

create policy "submissions: relevant staff locks and updates"
on public.submissions for update to authenticated
using (public.is_staff() and public.can_access_student(student_id))
with check (public.is_staff() and public.can_access_student(student_id));
