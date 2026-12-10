-- ROLLBACK for IPU 55 — xoá bảng đếm lần đăng nhập sai. Chạy trong Supabase SQL Editor, chọn Without RLS.
-- Edge Function ipu-student-login vẫn chạy được khi không có bảng này (bỏ qua giới hạn, ghi log lỗi).

drop table if exists public.student_login_attempts;
