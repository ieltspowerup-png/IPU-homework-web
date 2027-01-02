-- QUERY TITLE: IPU 01 — Nền tảng dữ liệu
-- PURPOSE: Tạo cấu trúc dữ liệu lõi cho toàn bộ IPU.
-- RUN: Chạy một lần duy nhất trên project Supabase mới.
-- IPU – IELTS Power Up
-- Initial production schema. Run this file in Supabase SQL Editor as the
-- project owner. It deliberately enables RLS but does not grant browser
-- access yet: role-based policies are added together with real sign-in.

create extension if not exists pgcrypto;

create type public.ipu_role as enum ('student', 'teacher', 'academic', 'advisor', 'superintendent');
create type public.class_status as enum ('upcoming', 'in_progress', 'completed', 'cancelled');
create type public.enrollment_status as enum ('trial', 'official', 'removed', 'completed', 'transferred');
create type public.submission_status as enum ('draft', 'submitted', 'late', 'missing', 'not_applicable');
create type public.payment_status as enum ('pending', 'partial', 'paid', 'overdue');

create table public.accounts (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique,
  display_name text not null,
  email text unique,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.account_roles (
  account_id uuid not null references public.accounts(id) on delete cascade,
  role public.ipu_role not null,
  primary key (account_id, role)
);

create table public.students (
  student_id text primary key,
  account_id uuid unique references public.accounts(id) on delete set null,
  full_name text not null,
  email text,
  phone text,
  profile_status text not null default 'active',
  notable_information text not null default '',
  commitment_text text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.curricula (
  curriculum_id text primary key,
  name text not null,
  level_name text not null,
  session_count integer not null check (session_count > 0),
  active boolean not null default true,
  created_by uuid references public.accounts(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.curriculum_revisions (
  id uuid primary key default gen_random_uuid(),
  curriculum_id text not null references public.curricula(curriculum_id) on delete cascade,
  version_label text not null,
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  change_note text not null default '',
  created_by uuid references public.accounts(id) on delete set null,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  unique (curriculum_id, version_label)
);

create table public.curriculum_sessions (
  id uuid primary key default gen_random_uuid(),
  revision_id uuid not null references public.curriculum_revisions(id) on delete cascade,
  session_number integer not null check (session_number > 0),
  title text not null,
  unique (revision_id, session_number)
);

create table public.curriculum_tasks (
  id uuid primary key default gen_random_uuid(),
  revision_id uuid not null references public.curriculum_revisions(id) on delete cascade,
  task_code text not null,
  session_number integer not null check (session_number > 0),
  task_kind text not null,
  title text not null,
  short_title text,
  instructions_html text not null default '',
  resource_url text,
  prompt_image_path text,
  minimum_words integer,
  requires_teacher_marking boolean not null default false,
  commitment_eligible boolean not null default false,
  submit_deadline_days integer,
  mark_deadline_days integer,
  submit_due_at_course_end boolean not null default false,
  mark_due_at_course_end boolean not null default false,
  is_exam boolean not null default false,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (revision_id, task_code)
);

create table public.exam_papers (
  id uuid primary key default gen_random_uuid(),
  curriculum_task_id uuid not null references public.curriculum_tasks(id) on delete cascade,
  paper_code text not null,
  title text not null,
  task_one_prompt text,
  task_two_prompt text,
  task_one_image_path text,
  active boolean not null default true,
  unique (curriculum_task_id, paper_code)
);

create table public.classes (
  class_id text primary key,
  name text not null,
  curriculum_id text not null references public.curricula(curriculum_id),
  curriculum_revision_id uuid references public.curriculum_revisions(id),
  teacher_account_id uuid references public.accounts(id) on delete set null,
  primary_advisor_account_id uuid references public.accounts(id) on delete set null,
  starts_on date not null,
  schedule_days smallint[] not null check (cardinality(schedule_days) > 0),
  status public.class_status not null default 'upcoming',
  current_session integer not null default 0,
  ends_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.class_advisor_access (
  class_id text not null references public.classes(class_id) on delete cascade,
  advisor_account_id uuid not null references public.accounts(id) on delete cascade,
  granted_by uuid references public.accounts(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (class_id, advisor_account_id)
);

create table public.class_calendar_entries (
  id uuid primary key default gen_random_uuid(),
  scope text not null check (scope in ('global', 'class', 'teacher_leave')),
  class_id text references public.classes(class_id) on delete cascade,
  teacher_account_id uuid references public.accounts(id) on delete cascade,
  starts_on date not null,
  ends_on date not null check (ends_on >= starts_on),
  title text not null,
  created_by uuid references public.accounts(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.enrollments (
  id uuid primary key default gen_random_uuid(),
  class_id text not null references public.classes(class_id) on delete cascade,
  student_id text not null references public.students(student_id) on delete restrict,
  status public.enrollment_status not null default 'official',
  category text not null default 'single_course' check (category in ('single_course', 'learning_path')),
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  removal_reason text,
  removal_note text,
  unique (class_id, student_id)
);

create table public.class_tasks (
  id uuid primary key default gen_random_uuid(),
  class_id text not null references public.classes(class_id) on delete cascade,
  master_task_id uuid references public.curriculum_tasks(id) on delete set null,
  task_code text not null,
  session_number integer not null check (session_number > 0),
  source text not null check (source in ('master', 'teacher_extra')),
  title text not null,
  short_title text,
  task_kind text not null,
  instructions_html text not null default '',
  resource_url text,
  prompt_image_path text,
  minimum_words integer,
  requires_teacher_marking boolean not null default false,
  commitment_eligible boolean not null default false,
  submit_due_at timestamptz,
  mark_due_at timestamptz,
  archived_at timestamptz,
  updated_by uuid references public.accounts(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (class_id, task_code)
);

create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  class_task_id uuid not null references public.class_tasks(id) on delete restrict,
  student_id text not null references public.students(student_id) on delete restrict,
  status public.submission_status not null default 'missing',
  submitted_at timestamptz,
  last_edited_at timestamptz,
  locked_at timestamptz,
  locked_by uuid references public.accounts(id) on delete set null,
  latest_version_number integer not null default 0,
  self_completed_at timestamptz,
  unique (class_task_id, student_id)
);

create table public.submission_versions (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions(id) on delete cascade,
  version_number integer not null check (version_number > 0),
  content_html text,
  submitted_video_url text,
  submitted_link_url text,
  duration_seconds integer,
  submitted_at timestamptz,
  created_at timestamptz not null default now(),
  unique (submission_id, version_number)
);

create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null unique references public.submissions(id) on delete cascade,
  submission_version_id uuid references public.submission_versions(id) on delete set null,
  teacher_account_id uuid references public.accounts(id) on delete set null,
  content_html text not null default '',
  published_at timestamptz,
  updated_at timestamptz not null default now()
);

create table public.feedback_comments (
  id uuid primary key default gen_random_uuid(),
  feedback_id uuid not null references public.feedback(id) on delete cascade,
  selected_text text,
  comment_text text not null,
  highlight_color text,
  created_at timestamptz not null default now()
);

create table public.feedback_focus_criteria (
  feedback_id uuid not null references public.feedback(id) on delete cascade,
  criterion text not null,
  primary key (feedback_id, criterion)
);

create table public.course_scores (
  id uuid primary key default gen_random_uuid(),
  class_id text not null references public.classes(class_id) on delete cascade,
  student_id text not null references public.students(student_id) on delete restrict,
  score_key text not null,
  score numeric(3,1),
  updated_by uuid references public.accounts(id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (class_id, student_id, score_key)
);

create table public.real_exam_attempts (
  id uuid primary key default gen_random_uuid(),
  student_id text not null references public.students(student_id) on delete restrict,
  exam_date date not null,
  listening numeric(3,1),
  reading numeric(3,1),
  writing numeric(3,1),
  speaking numeric(3,1),
  recorded_by uuid references public.accounts(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.student_crm (
  student_id text primary key references public.students(student_id) on delete cascade,
  source text,
  status text not null default 'Đang tư vấn',
  enrollment_intent text not null default 'lead',
  advisor_account_id uuid references public.accounts(id) on delete set null,
  fee_total numeric(12,0) not null default 0,
  fee_paid numeric(12,0) not null default 0,
  upsell_due_on date,
  notes text not null default '',
  updated_at timestamptz not null default now()
);

create table public.fee_payments (
  id uuid primary key default gen_random_uuid(),
  student_id text not null references public.students(student_id) on delete cascade,
  class_id text references public.classes(class_id) on delete set null,
  amount numeric(12,0) not null check (amount > 0),
  paid_on date not null,
  note text not null default '',
  recorded_by uuid references public.accounts(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.teacher_document_folders (
  id uuid primary key default gen_random_uuid(),
  teacher_account_id uuid not null references public.accounts(id) on delete cascade,
  parent_id uuid references public.teacher_document_folders(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now()
);

create table public.teacher_documents (
  id uuid primary key default gen_random_uuid(),
  folder_id uuid not null references public.teacher_document_folders(id) on delete cascade,
  name text not null,
  source_kind text not null check (source_kind in ('uploaded_file', 'external_link')),
  mime_type text,
  storage_path text,
  external_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.class_resource_shares (
  class_id text not null references public.classes(class_id) on delete cascade,
  folder_id uuid not null references public.teacher_document_folders(id) on delete cascade,
  shared_by uuid references public.accounts(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (class_id, folder_id)
);

create table public.certificate_templates (
  id uuid primary key default gen_random_uuid(),
  curriculum_id text not null unique references public.curricula(curriculum_id) on delete cascade,
  name text not null,
  front_storage_path text not null,
  back_storage_path text not null,
  name_field jsonb not null default '{}'::jsonb,
  completion_date_field jsonb not null default '{}'::jsonb,
  updated_by uuid references public.accounts(id) on delete set null,
  updated_at timestamptz not null default now()
);

create index class_enrollments_student_idx on public.enrollments(student_id);
create index class_tasks_class_session_idx on public.class_tasks(class_id, session_number);
create index submissions_student_idx on public.submissions(student_id);
create index submissions_task_idx on public.submissions(class_task_id);
create index versions_submission_idx on public.submission_versions(submission_id, version_number desc);
create index course_scores_student_idx on public.course_scores(student_id);
create index real_exam_student_date_idx on public.real_exam_attempts(student_id, exam_date desc);
create index calendar_class_date_idx on public.class_calendar_entries(class_id, starts_on);

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger accounts_set_updated_at before update on public.accounts
for each row execute procedure public.set_updated_at();
create trigger students_set_updated_at before update on public.students
for each row execute procedure public.set_updated_at();
create trigger curricula_set_updated_at before update on public.curricula
for each row execute procedure public.set_updated_at();
create trigger curriculum_tasks_set_updated_at before update on public.curriculum_tasks
for each row execute procedure public.set_updated_at();
create trigger classes_set_updated_at before update on public.classes
for each row execute procedure public.set_updated_at();
create trigger class_tasks_set_updated_at before update on public.class_tasks
for each row execute procedure public.set_updated_at();
create trigger teacher_documents_set_updated_at before update on public.teacher_documents
for each row execute procedure public.set_updated_at();

alter table public.accounts enable row level security;
alter table public.account_roles enable row level security;
alter table public.students enable row level security;
alter table public.curricula enable row level security;
alter table public.curriculum_revisions enable row level security;
alter table public.curriculum_sessions enable row level security;
alter table public.curriculum_tasks enable row level security;
alter table public.exam_papers enable row level security;
alter table public.classes enable row level security;
alter table public.class_advisor_access enable row level security;
alter table public.class_calendar_entries enable row level security;
alter table public.enrollments enable row level security;
alter table public.class_tasks enable row level security;
alter table public.submissions enable row level security;
alter table public.submission_versions enable row level security;
alter table public.feedback enable row level security;
alter table public.feedback_comments enable row level security;
alter table public.feedback_focus_criteria enable row level security;
alter table public.course_scores enable row level security;
alter table public.real_exam_attempts enable row level security;
alter table public.student_crm enable row level security;
alter table public.fee_payments enable row level security;
alter table public.teacher_document_folders enable row level security;
alter table public.teacher_documents enable row level security;
alter table public.class_resource_shares enable row level security;
alter table public.certificate_templates enable row level security;

comment on schema public is 'IPU source of truth. RLS policies must be added alongside Supabase Auth before browser reads/writes are enabled.';
