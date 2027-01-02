-- Store teacher corrections made from the whole-class progress matrix.
-- Null values mean "use the automatically derived status".
create table if not exists public.class_task_progress_overrides (
  class_task_id uuid not null references public.class_tasks(id) on delete cascade,
  student_id text not null references public.students(student_id) on delete cascade,
  submission_status public.submission_status,
  marking_status text check (marking_status is null or marking_status in ('pending', 'marked')),
  teacher_account_id uuid not null references public.accounts(id) on delete cascade,
  marked_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (class_task_id, student_id)
);

alter table public.class_task_progress_overrides enable row level security;
revoke all on public.class_task_progress_overrides from anon;
grant select, insert, update, delete on public.class_task_progress_overrides to authenticated;

drop policy if exists "progress overrides: related people read" on public.class_task_progress_overrides;
create policy "progress overrides: related people read"
on public.class_task_progress_overrides for select to authenticated
using (public.can_access_student(student_id));

drop policy if exists "progress overrides: staff create" on public.class_task_progress_overrides;
create policy "progress overrides: staff create"
on public.class_task_progress_overrides for insert to authenticated
with check (
  public.is_staff()
  and teacher_account_id = auth.uid()
  and public.can_access_student(student_id)
  and exists (select 1 from public.class_tasks t where t.id = class_task_id)
);

drop policy if exists "progress overrides: staff update" on public.class_task_progress_overrides;
create policy "progress overrides: staff update"
on public.class_task_progress_overrides for update to authenticated
using (public.is_staff() and public.can_access_student(student_id))
with check (
  public.is_staff()
  and teacher_account_id = auth.uid()
  and public.can_access_student(student_id)
  and exists (select 1 from public.class_tasks t where t.id = class_task_id)
);

drop policy if exists "progress overrides: staff delete" on public.class_task_progress_overrides;
create policy "progress overrides: staff delete"
on public.class_task_progress_overrides for delete to authenticated
using (public.is_staff() and public.can_access_student(student_id));

notify pgrst, 'reload schema';
