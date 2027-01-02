-- QUERY TITLE: IPU 09 — Bài làm nháp, phiên bản nộp và khoá chấm bài
-- PURPOSE: Lưu toàn bộ thao tác làm bài của Học viên trực tiếp trên Supabase.
-- RUN: Chạy một lần sau IPU 01–08.
-- SAFE TO RE-RUN: Có. Các cột chỉ được thêm khi chưa tồn tại.

alter table public.submissions
  add column if not exists draft_content_html text,
  add column if not exists draft_video_url text,
  add column if not exists draft_link_url text,
  add column if not exists draft_elapsed_seconds integer,
  add column if not exists draft_metadata jsonb not null default '{}'::jsonb,
  add column if not exists self_completed_at timestamptz,
  add column if not exists last_edited_at timestamptz,
  add column if not exists locked_at timestamptz,
  add column if not exists locked_by uuid references public.accounts(id) on delete set null;

-- Exactly one submission workspace belongs to one learner for one localised
-- class task. This pair prevents work and feedback from crossing between
-- different learners or classes.
create unique index if not exists submissions_one_workspace_per_student_task
  on public.submissions (student_id, class_task_id);

create index if not exists submission_versions_submission_number_idx
  on public.submission_versions (submission_id, version_number desc);
