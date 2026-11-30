-- QUERY TITLE: IPU 20 — Sửa quyền tạo học viên từ CRM
-- PURPOSE: Luồng tạo học viên chạy qua hàm có kiểm tra vai trò Advisor/Tổng tài,
--          đồng thời ghi an toàn vào students, student_crm và enrollments.
-- RUN: Chạy một lần sau IPU 01–19, chọn Without RLS trong SQL Editor.

alter function public.create_crm_student(
  text, text, text, text, text, text, text, text, numeric, date
) security definer;

alter function public.create_crm_student(
  text, text, text, text, text, text, text, text, numeric, date
) set search_path = public;

grant execute on function public.create_crm_student(
  text, text, text, text, text, text, text, text, numeric, date
) to authenticated;
