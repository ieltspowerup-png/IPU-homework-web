-- QUERY TITLE: IPU 11 — Ngày nghỉ chung và lớp ngoại lệ
-- PURPOSE: Lưu ngày nghỉ toàn hệ thống, các lớp vẫn học xuyên ngày nghỉ,
--          ngày nghỉ riêng lớp và nghỉ phép Giáo viên trên Supabase.
-- RUN: Chạy một lần sau IPU 10.
-- SAFE TO RE-RUN: Có.

alter table public.class_calendar_entries
  add column if not exists exception_class_ids jsonb not null default '[]'::jsonb;

comment on column public.class_calendar_entries.exception_class_ids is
  'Danh sách class_id ngoại lệ cho scope global: các lớp vẫn học trong ngày nghỉ chung.';
