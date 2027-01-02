-- CRM bulk import may identify a class before its operating details are known.
-- Keep such classes visible as drafts instead of inventing a teacher, curriculum,
-- start date, or schedule that the advisor did not provide.
alter table public.classes
  alter column curriculum_id drop not null,
  alter column starts_on drop not null,
  alter column schedule_days drop not null,
  add column if not exists is_draft boolean not null default false,
  add column if not exists delivery_mode text check (delivery_mode in ('online', 'offline')),
  add column if not exists class_shift smallint check (class_shift in (1, 2));

create or replace function public.validate_class_start_on_schedule()
returns trigger language plpgsql as $$
begin
  if new.starts_on is not null and new.schedule_days is not null
     and not (extract(dow from new.starts_on)::smallint = any(new.schedule_days)) then
    raise exception 'Ngày khai giảng phải thuộc lịch học của lớp để được ghi nhận là Buổi 1.';
  end if;
  if not new.is_draft and (new.curriculum_id is null or new.starts_on is null or new.schedule_days is null) then
    raise exception 'Lớp cần có giáo án, ngày khai giảng và lịch học trước khi mở.';
  end if;
  return new;
end;
$$;

create or replace function public.create_import_class_draft(
  p_class_id text,
  p_name text,
  p_curriculum_id text default null,
  p_revision_id uuid default null,
  p_teacher_account_id uuid default null,
  p_starts_on date default null,
  p_schedule_days smallint[] default null,
  p_delivery_mode text default null,
  p_class_shift smallint default null
)
returns public.classes
language plpgsql
security definer
set search_path = public
as $$
declare
  created_class public.classes;
  teacher_name text;
  advisor_id uuid := case when public.has_ipu_role('advisor') then auth.uid() else null end;
begin
  if not (public.has_ipu_role('advisor') or public.has_ipu_role('superintendent')) then
    raise exception 'Bạn không có quyền tạo lớp.';
  end if;
  if coalesce(trim(p_class_id), '') = '' or coalesce(trim(p_name), '') = '' then
    raise exception 'Tên lớp không được để trống.';
  end if;
  if p_curriculum_id is not null and p_revision_id is not null
     and not exists (select 1 from public.curriculum_revisions where id = p_revision_id and curriculum_id = p_curriculum_id) then
    raise exception 'Phiên bản giáo án không hợp lệ.';
  end if;
  if p_teacher_account_id is not null then
    select a.display_name into teacher_name
    from public.accounts a join public.account_roles ar on ar.account_id = a.id and ar.role = 'teacher'
    where a.id = p_teacher_account_id and a.active = true;
    if teacher_name is null then raise exception 'Giáo viên được chọn không hợp lệ hoặc đã bị khóa.'; end if;
  end if;
  if p_teacher_account_id is not null then
    select a.display_name into teacher_name
    from public.accounts a join public.account_roles ar on ar.account_id = a.id and ar.role = 'teacher'
    where a.id = p_teacher_account_id and a.active = true;
    if teacher_name is null then raise exception 'Giáo viên được chọn không hợp lệ hoặc đã bị khóa.'; end if;
  end if;

  insert into public.classes (
    class_id, name, curriculum_id, curriculum_revision_id, teacher_account_id,
    teacher_name_snapshot, primary_advisor_account_id, starts_on, schedule_days,
    status, is_draft, delivery_mode, class_shift
  ) values (
    trim(p_class_id), trim(p_name), p_curriculum_id, p_revision_id, p_teacher_account_id,
    coalesce(teacher_name, null), advisor_id, p_starts_on, p_schedule_days,
    'upcoming', true, p_delivery_mode, p_class_shift
  ) returning * into created_class;

  if advisor_id is not null then
    insert into public.class_advisor_access(class_id, advisor_account_id, granted_by)
    values (created_class.class_id, advisor_id, auth.uid()) on conflict do nothing;
  end if;

  if p_revision_id is not null then
    insert into public.class_tasks (
      class_id, master_task_id, task_code, session_number, source, title, short_title,
      task_kind, instructions_html, resource_url, prompt_image_path, minimum_words,
      requires_teacher_marking, commitment_eligible, archived_at, task_data, updated_by
    )
    select created_class.class_id, task.id, task.task_code, task.session_number, 'master',
      task.title, task.short_title, task.task_kind, task.instructions_html, task.resource_url,
      task.prompt_image_path, task.minimum_words, task.requires_teacher_marking,
      task.commitment_eligible, task.archived_at, task.task_data, auth.uid()
    from public.curriculum_tasks task where task.revision_id = p_revision_id;
    insert into public.curriculum_rollouts(curriculum_id, revision_id, class_id, change_note, applied_by)
    values (p_curriculum_id, p_revision_id, created_class.class_id, 'Tạo lớp nháp từ CRM import', auth.uid())
    on conflict (revision_id, class_id) do nothing;
  end if;
  return created_class;
end;
$$;

grant execute on function public.create_import_class_draft(text, text, text, uuid, uuid, date, smallint[], text, smallint) to authenticated;

create or replace function public.complete_import_class_draft(
  p_class_id text,
  p_curriculum_id text,
  p_revision_id uuid,
  p_starts_on date,
  p_schedule_days smallint[],
  p_teacher_account_id uuid default null,
  p_delivery_mode text default null,
  p_class_shift smallint default null
)
returns public.classes
language plpgsql
security definer
set search_path = public
as $$
declare
  updated_class public.classes;
  teacher_name text;
begin
  if not (public.has_ipu_role('advisor') or public.has_ipu_role('superintendent')) then
    raise exception 'Bạn không có quyền hoàn thiện lớp.';
  end if;
  if p_starts_on is null or coalesce(cardinality(p_schedule_days), 0) = 0
     or not exists (select 1 from public.curriculum_revisions where id = p_revision_id and curriculum_id = p_curriculum_id) then
    raise exception 'Hãy chọn giáo án, ngày khai giảng và lịch học hợp lệ.';
  end if;
  if p_teacher_account_id is not null then
    select a.display_name into teacher_name from public.accounts a
    join public.account_roles ar on ar.account_id = a.id and ar.role = 'teacher'
    where a.id = p_teacher_account_id and a.active = true;
    if teacher_name is null then raise exception 'Giáo viên được chọn không hợp lệ hoặc đã bị khóa.'; end if;
  end if;
  update public.classes set curriculum_id=p_curriculum_id, curriculum_revision_id=p_revision_id,
    starts_on=p_starts_on, schedule_days=p_schedule_days, teacher_account_id=p_teacher_account_id,
    teacher_name_snapshot=teacher_name, delivery_mode=p_delivery_mode, class_shift=p_class_shift,
    is_draft=false, updated_at=now()
  where class_id=p_class_id and is_draft=true returning * into updated_class;
  if updated_class.class_id is null then raise exception 'Không tìm thấy lớp nháp cần hoàn thiện.'; end if;

  insert into public.class_tasks (
    class_id, master_task_id, task_code, session_number, source, title, short_title,
    task_kind, instructions_html, resource_url, prompt_image_path, minimum_words,
    requires_teacher_marking, commitment_eligible, archived_at, task_data, updated_by
  )
  select updated_class.class_id, task.id, task.task_code, task.session_number, 'master',
    task.title, task.short_title, task.task_kind, task.instructions_html, task.resource_url,
    task.prompt_image_path, task.minimum_words, task.requires_teacher_marking,
    task.commitment_eligible, task.archived_at, task.task_data, auth.uid()
  from public.curriculum_tasks task where task.revision_id = p_revision_id
  on conflict (class_id, task_code) do nothing;
  insert into public.curriculum_rollouts(curriculum_id, revision_id, class_id, change_note, applied_by)
  values (p_curriculum_id, p_revision_id, updated_class.class_id, 'Hoàn thiện lớp nháp CRM import', auth.uid())
  on conflict (revision_id, class_id) do nothing;
  return updated_class;
end;
$$;

grant execute on function public.complete_import_class_draft(text, text, uuid, date, smallint[], uuid, text, smallint) to authenticated;
notify pgrst, 'reload schema';
