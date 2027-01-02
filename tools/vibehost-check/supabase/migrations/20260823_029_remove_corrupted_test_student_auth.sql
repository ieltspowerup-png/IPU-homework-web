-- QUERY TITLE: IPU 29 — Xóa Auth account học viên bị lỗi
-- PURPOSE: Dọn hai tài khoản Auth được tạo bởi luồng SQL cũ. Chỉ xóa đăng
--          nhập lỗi; hồ sơ học viên, lớp, bài nộp và CRM không bị xóa.
-- RUN: Chạy một lần trong Supabase SQL Editor, chọn Without RLS.
-- NEXT: Vào CRM → Thông tin đăng nhập HV → Reset mật khẩu để tạo lại account
--       bằng Edge Function ipu-student-login.

delete from auth.users
where lower(email) in (
  'hv-000@login.ipu.vn',
  'hv-001@login.ipu.vn'
);
