-- ROLLBACK for IPU 56 — gỡ hàm gửi bài nộp thêm một bước. Chạy trong Supabase SQL Editor, chọn Without RLS.
-- Không đổi dữ liệu. Web tự quay về cách gửi cũ (create_student_extra_task rồi ghi bài) khi không thấy hàm.

drop function if exists public.submit_student_extra_work(text, text, text, text, text, jsonb);
