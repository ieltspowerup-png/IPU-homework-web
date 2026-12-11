-- QUERY TITLE: IPU 58 — Tìm học viên theo số điện thoại bằng chỉ mục (đăng nhập nhanh hơn)
-- PURPOSE: Mỗi lần HV đăng nhập bằng số điện thoại, Edge Function ipu-student-login phải đọc
--          TOÀN BỘ bảng students (1000 dòng/lần) rồi so từng số trong máy chủ, vì số được lưu
--          nhiều kiểu (0912 345 678, +84912345678, 84-912…). Lúc cao điểm buổi tối, mỗi lượt
--          đăng nhập tốn một lần quét cả bảng.
--          Bản này thêm:
--            1) ipu_normalized_phone(text): chuẩn hoá số — giống hệt normalizedPhone() trong
--               Edge Function: chỉ giữ chữ số; 0084… → 0…; 84 + 9 số (11 chữ số) → 0…
--            2) students.phone_normalized: cột tự tính từ phone (generated), luôn khớp phone,
--               không ai phải ghi tay.
--            3) Chỉ mục trên phone_normalized: tìm một số chỉ đọc 1–2 dòng.
--          KHÔNG đổi dữ liệu phone đang có. Edge Function bản mới dùng cột này; nếu chưa chạy
--          bản này thì Edge Function tự quay về cách quét cũ.
-- RUN: Chạy một lần trong Supabase SQL Editor, chọn Without RLS. Có thể chạy lại an toàn.
--      Thêm cột generated sẽ ghi lại bảng students một lần (vài giây với vài nghìn HV).
-- DEPENDS ON: IPU 01 (students).
-- ROLLBACK: supabase/scripts/rollback_058_student_phone_lookup.sql

create or replace function public.ipu_normalized_phone(value text)
returns text
language sql
immutable
parallel safe
set search_path = pg_catalog
as $$
  with digits as (select regexp_replace(coalesce(value, ''), '\D', '', 'g') as d)
  select nullif(
    case
      when d like '0084%' then '0' || substr(d, 5)
      when d like '84%' and length(d) = 11 then '0' || substr(d, 3)
      else d
    end, '')
  from digits;
$$;

alter table public.students
  add column if not exists phone_normalized text
  generated always as (public.ipu_normalized_phone(phone)) stored;

create index if not exists students_phone_normalized_idx
  on public.students (phone_normalized)
  where phone_normalized is not null;
