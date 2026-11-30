-- QUERY TITLE: IPU 02 — Lịch sử lớp & mã đề thi
-- PURPOSE: Lưu lịch sử học/dạy và phân mã đề thi cho từng học viên.
-- RUN: Chạy một lần sau IPU 01.
-- IPU – IELTS Power Up
-- Adds durable history that must outlive a class transfer or course completion.

create table public.student_class_history (
  id uuid primary key default gen_random_uuid(),
  student_id text not null references public.students(student_id) on delete cascade,
  class_id text not null references public.classes(class_id) on delete restrict,
  curriculum_id text not null references public.curricula(curriculum_id) on delete restrict,
  status public.enrollment_status not null,
  started_on date,
  ended_on date,
  created_at timestamptz not null default now(),
  unique (student_id, class_id)
);

create table public.teacher_class_history (
  id uuid primary key default gen_random_uuid(),
  teacher_account_id uuid references public.accounts(id) on delete set null,
  teacher_name_snapshot text not null,
  class_id text not null references public.classes(class_id) on delete restrict,
  curriculum_id text not null references public.curricula(curriculum_id) on delete restrict,
  status public.class_status not null,
  started_on date,
  ended_on date,
  created_at timestamptz not null default now(),
  unique (teacher_name_snapshot, class_id)
);

create table public.exam_assignments (
  student_id text not null references public.students(student_id) on delete cascade,
  class_task_id uuid not null references public.class_tasks(id) on delete cascade,
  exam_paper_id uuid not null references public.exam_papers(id) on delete restrict,
  assigned_at timestamptz not null default now(),
  primary key (student_id, class_task_id)
);

create index student_class_history_student_idx on public.student_class_history(student_id, ended_on desc);
create index teacher_class_history_class_idx on public.teacher_class_history(class_id);

alter table public.student_class_history enable row level security;
alter table public.teacher_class_history enable row level security;
alter table public.exam_assignments enable row level security;
