-- QUERY TITLE: IPU 45 — Track Google Drive backup per submission version
-- PURPOSE: Make retries idempotent and let students see backup status.
-- RUN: Applied to the production IPU Supabase project through the Supabase migration API.

create table if not exists public.student_google_drive_backups (
  version_id uuid primary key references public.submission_versions(id) on delete cascade,
  student_id text not null references public.students(student_id) on delete cascade,
  document_id text,
  tab_id text,
  status text not null default 'pending' check (status in ('pending', 'complete', 'failed')),
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists student_google_drive_backups_student_idx
  on public.student_google_drive_backups(student_id, created_at desc);

alter table public.student_google_drive_backups enable row level security;
revoke all on public.student_google_drive_backups from public, anon, authenticated;
grant all on public.student_google_drive_backups to service_role;
