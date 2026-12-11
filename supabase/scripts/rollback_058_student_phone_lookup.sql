-- ROLLBACK for IPU 58 — bỏ cột phone_normalized và chỉ mục. Chạy trong Supabase SQL Editor, chọn Without RLS.
-- Không mất dữ liệu: cột phone gốc giữ nguyên. Edge Function ipu-student-login tự quay về cách quét cũ.

drop index if exists public.students_phone_normalized_idx;
alter table public.students drop column if exists phone_normalized;
drop function if exists public.ipu_normalized_phone(text);
