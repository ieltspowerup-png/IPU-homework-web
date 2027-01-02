-- QUERY TITLE: IPU 04 — Trường dữ liệu demo hoàn chỉnh
-- PURPOSE: Thêm các trường v3 cần cho dữ liệu lớp, task, CRM và feedback.
-- RUN: Có thể chạy lại an toàn sau IPU 01–03.
-- IPU – IELTS Power Up
-- Completes fields required by the approved v3 demo before its data is made
-- the shared Supabase source of truth. Safe to run once after migrations 001–003.

alter table public.classes
  add column if not exists learning_status text not null default 'Đang học',
  add column if not exists teacher_name_snapshot text,
  add column if not exists advisor_name_snapshot text;

alter table public.curriculum_tasks
  add column if not exists task_data jsonb not null default '{}'::jsonb;

alter table public.class_tasks
  add column if not exists task_data jsonb not null default '{}'::jsonb;

alter table public.submission_versions
  add column if not exists elapsed_seconds integer check (elapsed_seconds is null or elapsed_seconds >= 0),
  add column if not exists metadata jsonb not null default '{}'::jsonb;

alter table public.feedback
  add column if not exists audio_feedback_path text,
  add column if not exists metadata jsonb not null default '{}'::jsonb;

alter table public.feedback_comments
  add column if not exists anchor_data jsonb not null default '{}'::jsonb;

alter table public.student_crm
  add column if not exists next_fee_reminder_on date,
  add column if not exists archived_at timestamptz;

create index if not exists student_crm_fee_reminder_idx
  on public.student_crm(next_fee_reminder_on)
  where archived_at is null;

comment on column public.curriculum_tasks.task_data is
  'Task-specific configuration: video prompts, editor template, exam codes, etc.';
comment on column public.submission_versions.elapsed_seconds is
  'Time spent in the Writing editor for this exact saved version.';
comment on column public.classes.learning_status is
  'Advisor-managed display status for the class, independent of the technical lifecycle enum.';
