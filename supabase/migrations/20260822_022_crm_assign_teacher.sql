-- QUERY TITLE: IPU 22 — Phân giáo viên khi Tư vấn tạo lớp từ CRM
-- PURPOSE: Cho Tư vấn chọn giáo viên IPU đang hoạt động và lưu đúng teacher_account_id.
-- RUN: Chạy một lần sau IPU 01–21, chọn Without RLS.

create or replace function public.list_assignable_teachers()
returns table(account_id uuid, display_name text)
language sql
security definer
set search_path = public
as $$
  select a.id, a.display_name
  from public.accounts a
  join public.account_roles ar on ar.account_id = a.id and ar.role = 'teacher'
  where a.active = true
    and (public.has_ipu_role('advisor') or public.has_ipu_role('superintendent'))
  order by a.display_name;
$$;

grant execute on function public.list_assignable_teachers() to authenticated;

create or replace function public.create_class_from_crm(
  p_class_id text,
  p_name text,
  p_curriculum_id text,
  p_revision_id uuid,
  p_teacher_account_id uuid,
  p_starts_on date,
  p_schedule_days smallint[] default array[1,3,5]::smallint[]
)
returns public.classes
language plpgsql
security definer
set search_path = public
as $$
declare
  created_class public.classes;
  teacher_name text;
begin
  if not (public.has_ipu_role('advisor') or public.has_ipu_role('superintendent')) then
    raise exception 'Bạn không có quyền tạo lớp.';
  end if;
  if coalesce(trim(p_class_id), '') = '' or coalesce(trim(p_name), '') = '' or p_starts_on is null then
    raise exception 'Mã lớp, tên lớp và ngày khai giảng là bắt buộc.';
  end if;
  if not exists (select 1 from public.curriculum_revisions where id = p_revision_id and curriculum_id = p_curriculum_id) then
    raise exception 'Phiên bản giáo án không hợp lệ.';
  end if;
  if p_teacher_account_id is not null then
    select a.display_name into teacher_name
    from public.accounts a join public.account_roles ar on ar.account_id=a.id and ar.role='teacher'
    where a.id=p_teacher_account_id and a.active=true;
    if teacher_name is null then raise exception 'Giáo viên được chọn không hợp lệ hoặc đã bị khóa.'; end if;
  end if;

  insert into public.classes (
    class_id, name, curriculum_id, curriculum_revision_id, teacher_account_id,
    teacher_name_snapshot, primary_advisor_account_id, starts_on, schedule_days, status
  ) values (
    trim(p_class_id), trim(p_name), p_curriculum_id, p_revision_id, p_teacher_account_id,
    teacher_name, auth.uid(), p_starts_on, p_schedule_days, 'upcoming'
  ) returning * into created_class;

  insert into public.class_advisor_access(class_id, advisor_account_id, granted_by)
  values (created_class.class_id, auth.uid(), auth.uid()) on conflict do nothing;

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
  values (p_curriculum_id, p_revision_id, created_class.class_id, 'Tạo lớp từ CRM', auth.uid())
  on conflict (revision_id, class_id) do nothing;
  return created_class;
end;
$$;

grant execute on function public.create_class_from_crm(text, text, text, uuid, uuid, date, smallint[]) to authenticated;
notify pgrst, 'reload schema';
