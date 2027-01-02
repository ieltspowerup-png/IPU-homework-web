-- QUERY TITLE: IPU 40 — Hòm thư bài nộp thêm của Học viên
-- PURPOSE: Cho Học viên tự tạo bài nộp Writing/Speaking ngoài giáo án để Giáo viên chấm.
-- RUN: Chạy một lần sau IPU 39; chạy trước khi bật luồng web bài nộp thêm.
-- DEPENDS ON: IPU 01–15, IPU 39.

alter table public.class_tasks
  drop constraint if exists class_tasks_source_check;

alter table public.class_tasks
  add constraint class_tasks_source_check
  check (source in ('master', 'teacher_extra', 'student_extra'));

alter table public.class_tasks
  add column if not exists owner_student_id text references public.students(student_id) on delete cascade;

alter table public.class_tasks
  drop constraint if exists class_tasks_student_extra_owner_check;
alter table public.class_tasks
  add constraint class_tasks_student_extra_owner_check
  check ((source = 'student_extra') = (owner_student_id is not null));

create index if not exists class_tasks_student_extra_owner_idx
  on public.class_tasks (class_id, owner_student_id, created_at desc)
  where source = 'student_extra';

drop policy if exists "class tasks: related people read" on public.class_tasks;
create policy "class tasks: related people read"
on public.class_tasks for select to authenticated
using (
  public.can_access_class(class_id)
  and (
    source <> 'student_extra'
    or public.is_staff()
    or owner_student_id in (select s.student_id from public.students s where s.account_id = auth.uid())
  )
);

create or replace function public.create_student_extra_task(
  requested_class_id text,
  requested_task_type text,
  requested_title text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  learner_id text;
  created_task public.class_tasks;
begin
  if auth.uid() is null then
    raise exception 'Vui lòng đăng nhập lại.';
  end if;
  if requested_task_type not in ('wt1', 'wt2', 'speaking') then
    raise exception 'Loại bài nộp thêm không hợp lệ.';
  end if;
  if nullif(btrim(requested_title), '') is null or length(btrim(requested_title)) > 160 then
    raise exception 'Tên bài cần có từ 1 đến 160 ký tự.';
  end if;

  select s.student_id into learner_id
  from public.students s
  join public.enrollments e on e.student_id = s.student_id
  where s.account_id = auth.uid()
    and e.class_id = requested_class_id
    and e.status in ('trial', 'official')
  order by s.student_id
  limit 1;

  if learner_id is null then
    raise exception 'Tài khoản này chưa được ghi danh đang học trong lớp đã chọn.';
  end if;

  insert into public.class_tasks (
    class_id, task_code, session_number, source, owner_student_id,
    title, short_title, task_kind, instructions_html,
    minimum_words, requires_teacher_marking, commitment_eligible,
    submit_due_at, mark_due_at, task_data, updated_by
  ) values (
    requested_class_id, 'extra-' || replace(gen_random_uuid()::text, '-', ''), 1,
    'student_extra', learner_id, btrim(requested_title), btrim(requested_title),
    requested_task_type, '',
    case requested_task_type when 'wt1' then 150 when 'wt2' then 250 else null end,
    true, false, null, null,
    jsonb_build_object('taskKind', requested_task_type, 'type', requested_task_type, 'isExtraInbox', true),
    auth.uid()
  ) returning * into created_task;

  return to_jsonb(created_task);
end;
$$;

revoke all on function public.create_student_extra_task(text, text, text) from public;
grant execute on function public.create_student_extra_task(text, text, text) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ipu-student-extra', 'ipu-student-extra', false, 12582912, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
set public = false, file_size_limit = 12582912,
    allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp'];

drop policy if exists "student extra images: owner and class staff upload" on storage.objects;
create policy "student extra images: owner and class staff upload"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'ipu-student-extra'
  and exists (
    select 1 from public.students s
    join public.enrollments e on e.student_id = s.student_id
    where s.account_id = auth.uid()
      and s.student_id = split_part(name, '/', 2)
      and e.class_id = split_part(name, '/', 1)
      and e.status in ('trial', 'official')
  )
);

drop policy if exists "student extra images: owner and class staff read" on storage.objects;
create policy "student extra images: owner and class staff read"
on storage.objects for select to authenticated
using (
  bucket_id = 'ipu-student-extra'
  and (
    exists (
      select 1 from public.students s
      where s.account_id = auth.uid()
        and s.student_id = split_part(name, '/', 2)
    )
    or (public.is_staff() and public.can_access_class(split_part(name, '/', 1)))
  )
);

comment on column public.class_tasks.owner_student_id is
  'Owner of a private student-created extra submission; null for master and teacher-created class tasks.';
comment on column public.submission_versions.metadata is
  'Version-specific structured submission data; extra inbox versions store promptText, taskType and private imagePaths here.';
