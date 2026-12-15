-- ROLLBACK for IPU 59 — tạo lại ba bảng sao lưu Google Drive (trống). Chạy trong Supabase SQL Editor, chọn Without RLS.
-- Dữ liệu kết nối cũ không khôi phục được; HV phải kết nối lại. Code web và Edge Function lấy lại từ lịch sử git.

create table if not exists public.student_google_drive_connections (
  student_id text primary key references public.students(student_id) on delete cascade,
  refresh_token_ciphertext text not null,
  refresh_token_iv text not null,
  folder_id text,
  folder_name text,
  document_id text,
  document_url text,
  backup_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.student_google_oauth_states (
  state_hash text primary key,
  account_id uuid not null references public.accounts(id) on delete cascade,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists student_google_oauth_states_expiry_idx
  on public.student_google_oauth_states(expires_at);

alter table public.student_google_drive_connections enable row level security;
alter table public.student_google_oauth_states enable row level security;

revoke all on public.student_google_drive_connections from public, anon, authenticated;
revoke all on public.student_google_oauth_states from public, anon, authenticated;
grant all on public.student_google_drive_connections to service_role;
grant all on public.student_google_oauth_states to service_role;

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
