-- QUERY TITLE: IPU 21 — Làm mới Supabase RPC schema cache
-- PURPOSE: Cho API nhận ngay các hàm IPU 19 và IPU 20 sau khi chạy query.
-- RUN: Chạy một lần hoặc khi Supabase báo “Could not find the function … in the schema cache”.

notify pgrst, 'reload schema';
