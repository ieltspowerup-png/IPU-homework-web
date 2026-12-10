-- ROLLBACK for IPU 54 — bỏ kiểm tra link bài nộp ở máy chủ. Chạy trong Supabase SQL Editor, chọn Without RLS.
-- Không đổi dữ liệu: chỉ gỡ trigger và hàm.

drop trigger if exists submission_versions_validate_links on public.submission_versions;
drop function if exists public.validate_submission_version_links();
