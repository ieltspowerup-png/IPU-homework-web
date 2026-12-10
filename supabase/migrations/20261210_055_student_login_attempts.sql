-- QUERY TITLE: IPU 55 — Giới hạn số lần đăng nhập sai bằng SĐT
-- PURPOSE: Edge Function ipu-student-login cho HV đăng nhập bằng số điện thoại nhưng chưa
--          giới hạn số lần thử, nên có thể bị dò mật khẩu. Bảng này ghi lại các lần đăng
--          nhập SAI (không ghi lần đúng) để hàm chặn tạm thời:
--            • 5 lần sai cho cùng một SĐT trong 15 phút;
--            • 30 lần sai từ cùng một địa chỉ IP trong 15 phút.
--          Chỉ lưu mã băm SHA-256 của SĐT và IP, không lưu SĐT hay IP thật.
--          Dòng cũ hơn 1 ngày được hàm tự xoá.
-- RUN: Chạy một lần, chọn Without RLS. Có thể chạy lại an toàn.
--      Nên chạy TRƯỚC khi deploy lại Edge Function ipu-student-login. Nếu deploy hàm trước,
--      hàm vẫn cho đăng nhập bình thường (bỏ qua giới hạn) cho tới khi bảng này tồn tại.
-- SECURITY: Bật RLS và không tạo policy nào: chỉ service-role (Edge Function) đọc/ghi được.
-- ROLLBACK: supabase/scripts/rollback_055_student_login_attempts.sql

create table if not exists public.student_login_attempts (
  id bigint generated always as identity primary key,
  identity_hash text not null,
  ip_hash text,
  attempted_at timestamptz not null default now()
);

create index if not exists student_login_attempts_identity_idx
  on public.student_login_attempts (identity_hash, attempted_at desc);
create index if not exists student_login_attempts_ip_idx
  on public.student_login_attempts (ip_hash, attempted_at desc)
  where ip_hash is not null;
create index if not exists student_login_attempts_time_idx
  on public.student_login_attempts (attempted_at);

alter table public.student_login_attempts enable row level security;
revoke all on table public.student_login_attempts from anon, authenticated;
