-- QUERY TITLE: IPU 23 — Phân Tư vấn viên và Giáo viên khi tạo lớp từ CRM
-- PURPOSE: Lớp mới phải có rõ Tư vấn viên phụ trách và Giáo viên phụ trách.
-- RUN: Chạy một lần sau IPU 19–22, chọn Without RLS.

create or replace function public.list_assignable_advisors()
returns table(account_id uuid, display_name text)
language sql
security definer
set search_path = public
as $$
  select a.id, a.display_name
  from public.accounts a
  join public.account_roles ar on ar.account_id = a.id and ar.role = 'advisor'
  where a.active = true
    and (public.has_ipu_role('advisor') or public.has_ipu_role('superintendent'))
  order by a.display_name;
$$;

grant execute on function public.list_assignable_advisors() to authenticated;

create or replace function public.create_class_from_crm(
  p_class_id text,
  p_name text,
  p_curriculum_id text,
  p_revision_id uuid,
  p_teacher_account_id uuid,
  p_advisor_account_id uuid,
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
  if p_teacher_account_id is null or p_advisor_account_id is null then
    raise exception 'Lớp mới cần có Giáo viên và Tư vấn viên phụ trách.';
  end if;
  if not exists (select 1 from public.curriculum_revisions where id = p_revision_id and curriculum_id = p_curriculum_id) then
    raise exception 'Phiên bản giáo án không hợp lệ.';
  end if;
  select a.display_name into teacher_name
  from public.accounts a join public.account_roles ar on ar.account_id = a.id and ar.role = 'teacher'
  where a.id = p_teacher_account_id and a.active = true;
  if teacher_name is null then
    raise exception 'Giáo viên được chọn không hợp lệ hoặc đã bị khóa.';
  end if;
  if not exists (
    select 1 from public.accounts a join public.account_roles ar on ar.account_id = a.id and ar.role = 'advisor'
    where a.id = p_advisor_account_id and a.active = true
  ) then
    raise exception 'Tư vấn viên được chọn không hợp lệ hoặc đã bị khóa.';
  end if;

  insert into public.classes (
    class_id, name, curriculum_id, curriculum_revision_id, teacher_account_id,
    teacher_name_snapshot, primary_advisor_account_id, starts_on, schedule_days, status
  ) values (
    trim(p_class_id), trim(p_name), p_curriculum_id, p_revision_id, p_teacher_account_id,
    teacher_name, p_advisor_account_id, p_starts_on, p_schedule_days, 'upcoming'
  ) returning * into created_class;

  insert into public.class_advisor_access(class_id, advisor_account_id, granted_by)
  values (created_class.class_id, p_advisor_account_id, auth.uid()) on conflict do nothing;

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

grant execute on function public.create_class_from_crm(text, text, text, uuid, uuid, uuid, date, smallint[]) to authenticated;

create or replace function public.create_crm_student(
  p_student_id text,
  p_full_name text,
  p_phone text default null,
  p_email text default null,
  p_source text default null,
  p_crm_status text default 'Đang tư vấn',
  p_enrollment_intent text default 'lead',
  p_class_id text default null,
  p_advisor_account_id uuid default null,
  p_fee_total numeric default 0,
  p_next_fee_reminder_on date default null
)
returns public.students
language plpgsql
security definer
set search_path = public
as $$
declare
  created_student public.students;
  advisor_id uuid := coalesce(p_advisor_account_id, auth.uid());
begin
  if not (public.has_ipu_role('advisor') or public.has_ipu_role('superintendent')) then
    raise exception 'Bạn không có quyền tạo hồ sơ CRM.';
  end if;
  if advisor_id is not null and not exists (
    select 1 from public.accounts a join public.account_roles ar on ar.account_id = a.id and ar.role = 'advisor'
    where a.id = advisor_id and a.active = true
  ) then
    raise exception 'Tư vấn viên được chọn không hợp lệ hoặc đã bị khóa.';
  end if;

  insert into public.students (student_id, full_name, phone, email, profile_status)
  values (p_student_id, p_full_name, nullif(p_phone, ''), nullif(p_email, ''), p_crm_status)
  returning * into created_student;

  insert into public.student_crm (
    student_id, source, status, enrollment_intent, advisor_account_id,
    fee_total, fee_paid, next_fee_reminder_on
  ) values (
    p_student_id, nullif(p_source, ''), p_crm_status, p_enrollment_intent,
    advisor_id, coalesce(p_fee_total, 0), 0, p_next_fee_reminder_on
  );

  if p_class_id is not null and p_class_id <> '' then
    insert into public.enrollments (class_id, student_id, status, category)
    values (p_class_id, p_student_id,
      case when p_enrollment_intent = 'trial' then 'trial'::public.enrollment_status else 'official'::public.enrollment_status end,
      'single_course');
  end if;
  return created_student;
end;
$$;

grant execute on function public.create_crm_student(text, text, text, text, text, text, text, text, uuid, numeric, date) to authenticated;
notify pgrst, 'reload schema';
