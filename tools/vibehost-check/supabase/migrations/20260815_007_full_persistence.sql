-- QUERY TITLE: IPU 08 — Lưu dữ liệu nghiệp vụ hoàn toàn trên Supabase
-- PURPOSE: Hoàn thiện bảng/cột và RLS cho mọi thao tác lưu từ web IPU.
-- RUN: Chạy một lần sau IPU 01–07.

create table if not exists public.curriculum_deadline_rules (
  curriculum_id text not null references public.curricula(curriculum_id) on delete cascade,
  task_kind text not null,
  submit_deadline_days integer,
  mark_deadline_days integer,
  submit_due_at_course_end boolean not null default false,
  mark_due_at_course_end boolean not null default false,
  updated_by uuid references public.accounts(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (curriculum_id, task_kind)
);

create table if not exists public.student_exam_plans (
  student_id text primary key references public.students(student_id) on delete cascade,
  planned_exam_on date,
  updated_by uuid references public.accounts(id) on delete set null,
  updated_at timestamptz not null default now()
);

create table if not exists public.teacher_student_handover_notes (
  class_id text not null references public.classes(class_id) on delete cascade,
  student_id text not null references public.students(student_id) on delete cascade,
  note text not null default '',
  updated_by uuid references public.accounts(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (class_id, student_id)
);

alter table public.curriculum_deadline_rules enable row level security;
alter table public.student_exam_plans enable row level security;
alter table public.teacher_student_handover_notes enable row level security;

drop policy if exists "deadline rules: staff reads" on public.curriculum_deadline_rules;
drop policy if exists "deadline rules: academic manages" on public.curriculum_deadline_rules;
drop policy if exists "exam plans: related people read" on public.student_exam_plans;
drop policy if exists "exam plans: teacher advisor superintendent manage" on public.student_exam_plans;
drop policy if exists "handover notes: related people read" on public.teacher_student_handover_notes;
drop policy if exists "handover notes: class teacher manages" on public.teacher_student_handover_notes;
drop policy if exists "feedback comments: staff manages" on public.feedback_comments;
drop policy if exists "feedback criteria: staff manages" on public.feedback_focus_criteria;
drop policy if exists "calendar: related people read" on public.class_calendar_entries;
drop policy if exists "calendar: advisor teacher superintendent manage" on public.class_calendar_entries;

create policy "deadline rules: staff reads" on public.curriculum_deadline_rules
for select to authenticated using (public.is_staff());
create policy "deadline rules: academic manages" on public.curriculum_deadline_rules
for all to authenticated
using (public.has_ipu_role('academic') or public.has_ipu_role('superintendent'))
with check (public.has_ipu_role('academic') or public.has_ipu_role('superintendent'));

create policy "exam plans: related people read" on public.student_exam_plans
for select to authenticated using (public.can_access_student(student_id));
create policy "exam plans: teacher advisor superintendent manage" on public.student_exam_plans
for all to authenticated
using (public.has_ipu_role('teacher') or public.has_ipu_role('advisor') or public.has_ipu_role('superintendent'))
with check (public.has_ipu_role('teacher') or public.has_ipu_role('advisor') or public.has_ipu_role('superintendent'));

create policy "handover notes: related people read" on public.teacher_student_handover_notes
for select to authenticated using (public.can_access_class(class_id));
create policy "handover notes: class teacher manages" on public.teacher_student_handover_notes
for all to authenticated
using (exists (select 1 from public.classes c where c.class_id = teacher_student_handover_notes.class_id and c.teacher_account_id = auth.uid()) or public.has_ipu_role('superintendent'))
with check (exists (select 1 from public.classes c where c.class_id = teacher_student_handover_notes.class_id and c.teacher_account_id = auth.uid()) or public.has_ipu_role('superintendent'));

-- Existing read policies intentionally did not grant comment writes. Feedback
-- is now a complete publishing workflow, so relevant staff may create/update
-- comments and focus criteria.
create policy "feedback comments: staff manages" on public.feedback_comments
for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "feedback criteria: staff manages" on public.feedback_focus_criteria
for all to authenticated using (public.is_staff()) with check (public.is_staff());

create policy "calendar: related people read" on public.class_calendar_entries
for select to authenticated using (scope = 'global' or public.can_access_class(class_id) or teacher_account_id = auth.uid());
create policy "calendar: advisor teacher superintendent manage" on public.class_calendar_entries
for all to authenticated
using (public.has_ipu_role('advisor') or public.has_ipu_role('teacher') or public.has_ipu_role('superintendent'))
with check (public.has_ipu_role('advisor') or public.has_ipu_role('teacher') or public.has_ipu_role('superintendent'));
