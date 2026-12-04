-- ROLLBACK for IPU 52 — bỏ 3 hàm tự đổi trạng thái lớp.
-- Trạng thái/ends_on đã được ghi trước đó vẫn giữ nguyên (muốn đổi lại thì sửa tay ở màn hình Tư vấn).
-- Nếu đã đặt pg_cron: select cron.unschedule('ipu-sync-class');
-- Chạy trong Supabase SQL Editor, chọn Without RLS.
drop function if exists public.sync_class_status(integer);
drop function if exists public.class_status_target(text, integer, date);
drop function if exists public.class_session_date(text, integer);
