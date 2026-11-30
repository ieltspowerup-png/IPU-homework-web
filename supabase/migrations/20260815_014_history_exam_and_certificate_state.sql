-- QUERY TITLE: IPU 15 — Lịch sử lớp, mã đề và trạng thái chứng chỉ
-- PURPOSE: Chuyển các quan hệ lịch sử còn lại từ dữ liệu demo sang Supabase.
-- RUN: Chạy một lần sau IPU 01–14.

-- A short handover/completion note belongs to the learner's immutable class
-- history, not to the browser session that happened to show it.
alter table public.student_class_history
  add column if not exists teacher_summary text not null default '';

create or replace function public.sync_student_class_history()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  course_id text;
  course_start date;
begin
  select curriculum_id, starts_on into course_id, course_start
  from public.classes where class_id = new.class_id;

  insert into public.student_class_history(student_id, class_id, curriculum_id, status, started_on, ended_on)
  values (
    new.student_id, new.class_id, course_id, new.status,
    coalesce(new.joined_at::date, course_start),
    case when new.status in ('removed','completed','transferred') then coalesce(new.left_at::date, current_date) else null end
  )
  on conflict (student_id, class_id) do update set
    status = excluded.status,
    started_on = coalesce(public.student_class_history.started_on, excluded.started_on),
    ended_on = excluded.ended_on;
  return new;
end;
$$;

drop trigger if exists ipu_sync_student_class_history on public.enrollments;
create trigger ipu_sync_student_class_history
after insert or update of status, joined_at, left_at on public.enrollments
for each row execute function public.sync_student_class_history();

create or replace function public.sync_teacher_class_history()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  staff_name text;
begin
  if new.teacher_account_id is null then return new; end if;
  select display_name into staff_name from public.accounts where id = new.teacher_account_id;
  insert into public.teacher_class_history(teacher_account_id, teacher_name_snapshot, class_id, curriculum_id, status, started_on, ended_on)
  values (
    new.teacher_account_id, coalesce(staff_name, 'Giáo viên'), new.class_id, new.curriculum_id,
    new.status, new.starts_on,
    case when new.status in ('completed','cancelled') then coalesce(new.ends_on, current_date) else null end
  )
  on conflict (teacher_name_snapshot, class_id) do update set
    teacher_account_id = excluded.teacher_account_id,
    status = excluded.status,
    started_on = coalesce(public.teacher_class_history.started_on, excluded.started_on),
    ended_on = excluded.ended_on;
  return new;
end;
$$;

drop trigger if exists ipu_sync_teacher_class_history on public.classes;
create trigger ipu_sync_teacher_class_history
after insert or update of teacher_account_id, status, starts_on, ends_on on public.classes
for each row execute function public.sync_teacher_class_history();

-- Backfill the currently active pool once, without overwriting earlier notes.
insert into public.student_class_history(student_id, class_id, curriculum_id, status, started_on, ended_on)
select e.student_id, e.class_id, c.curriculum_id, e.status, coalesce(e.joined_at::date, c.starts_on),
  case when e.status in ('removed','completed','transferred') then coalesce(e.left_at::date, c.ends_on, current_date) else null end
from public.enrollments e join public.classes c on c.class_id = e.class_id
on conflict (student_id, class_id) do nothing;

insert into public.teacher_class_history(teacher_account_id, teacher_name_snapshot, class_id, curriculum_id, status, started_on, ended_on)
select c.teacher_account_id, coalesce(a.display_name, 'Giáo viên'), c.class_id, c.curriculum_id, c.status, c.starts_on,
  case when c.status in ('completed','cancelled') then coalesce(c.ends_on, current_date) else null end
from public.classes c left join public.accounts a on a.id = c.teacher_account_id
where c.teacher_account_id is not null
on conflict (teacher_name_snapshot, class_id) do nothing;

drop policy if exists "history: advisor or superintendent manages" on public.student_class_history;
create policy "history: advisor or superintendent manages"
on public.student_class_history for update to authenticated
using (public.has_ipu_role('advisor') or public.has_ipu_role('superintendent'))
with check (public.has_ipu_role('advisor') or public.has_ipu_role('superintendent'));

drop policy if exists "teacher history: leadership manages" on public.teacher_class_history;
create policy "teacher history: leadership manages"
on public.teacher_class_history for all to authenticated
using (public.has_ipu_role('academic') or public.has_ipu_role('superintendent'))
with check (public.has_ipu_role('academic') or public.has_ipu_role('superintendent'));

drop policy if exists "exam assignments: academic manages" on public.exam_assignments;
create policy "exam assignments: academic manages"
on public.exam_assignments for all to authenticated
using (public.has_ipu_role('academic') or public.has_ipu_role('superintendent'))
with check (public.has_ipu_role('academic') or public.has_ipu_role('superintendent'));

-- Learners may retain their certificate form choices; this is not a generated
-- certificate archive, which the product intentionally does not keep.
create table if not exists public.student_certificate_preferences (
  student_id text not null references public.students(student_id) on delete cascade,
  curriculum_id text not null references public.curricula(curriculum_id) on delete cascade,
  displayed_name text not null default '',
  completion_date date,
  name_size numeric not null default 74,
  updated_at timestamptz not null default now(),
  primary key (student_id, curriculum_id)
);

alter table public.student_certificate_preferences enable row level security;

drop policy if exists "certificate preferences: related users read" on public.student_certificate_preferences;
create policy "certificate preferences: related users read"
on public.student_certificate_preferences for select to authenticated
using (public.can_access_student(student_id));

drop policy if exists "certificate preferences: learner manages own" on public.student_certificate_preferences;
create policy "certificate preferences: learner manages own"
on public.student_certificate_preferences for all to authenticated
using (exists (select 1 from public.students s where s.student_id = student_certificate_preferences.student_id and s.account_id = auth.uid()))
with check (exists (select 1 from public.students s where s.student_id = student_certificate_preferences.student_id and s.account_id = auth.uid()));
