-- QUERY TITLE: IPU 44 — Optional Google Drive backup for student submissions
-- PURPOSE: Keep Google OAuth credentials and per-student Docs references server-side.
-- RUN: Applied to the production IPU Supabase project through the Supabase migration API.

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
