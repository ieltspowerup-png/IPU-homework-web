-- QUERY TITLE: IPU 13 — CRM tạo học viên và quyền truy cập tư vấn
-- PURPOSE: Tư vấn tạo hồ sơ CRM, quản lý học viên chưa xếp lớp và theo dõi
--          đúng các hồ sơ được phân công.
-- RUN: Chạy một lần sau IPU 12.

create policy "students: advisor or superintendent creates CRM records"
on public.students for insert to authenticated
with check (public.has_ipu_role('advisor') or public.has_ipu_role('superintendent'));

create or replace function public.can_access_student(requested_student_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    exists (select 1 from public.students where student_id = requested_student_id and account_id = auth.uid())
    or public.has_ipu_role('superintendent')
    or public.has_ipu_role('academic')
    or exists (
      select 1 from public.student_crm crm
      where crm.student_id = requested_student_id
        and crm.advisor_account_id = auth.uid()
    )
    or exists (
      select 1 from public.enrollments e
      where e.student_id = requested_student_id and public.can_access_class(e.class_id)
    );
$$;

grant execute on function public.can_access_student(text) to authenticated;

create or replace function public.create_crm_student(
  p_student_id text,
  p_full_name text,
  p_phone text default null,
  p_email text default null,
  p_source text default null,
  p_crm_status text default 'Đang tư vấn',
  p_enrollment_intent text default 'lead',
  p_class_id text default null,
  p_fee_total numeric default 0,
  p_next_fee_reminder_on date default null
)
returns public.students
language plpgsql
security invoker
set search_path = public
as $$
declare
  created_student public.students;
begin
  if not (public.has_ipu_role('advisor') or public.has_ipu_role('superintendent')) then
    raise exception 'Bạn không có quyền tạo hồ sơ CRM.';
  end if;

  insert into public.students (student_id, full_name, phone, email, profile_status)
  values (p_student_id, p_full_name, nullif(p_phone, ''), nullif(p_email, ''), p_crm_status)
  returning * into created_student;

  insert into public.student_crm (
    student_id, source, status, enrollment_intent, advisor_account_id,
    fee_total, fee_paid, next_fee_reminder_on
  ) values (
    p_student_id, nullif(p_source, ''), p_crm_status, p_enrollment_intent,
    auth.uid(), coalesce(p_fee_total, 0), 0, p_next_fee_reminder_on
  );

  if p_class_id is not null and p_class_id <> '' then
    insert into public.enrollments (class_id, student_id, status, category)
    values (
      p_class_id, p_student_id,
      case when p_enrollment_intent = 'trial' then 'trial'::public.enrollment_status else 'official'::public.enrollment_status end,
      'single_course'
    );
  end if;

  return created_student;
end;
$$;

grant execute on function public.create_crm_student(text, text, text, text, text, text, text, text, numeric, date) to authenticated;

create or replace function public.assign_crm_student_to_class(
  p_student_id text,
  p_class_id text default null,
  p_enrollment_intent text default 'official'
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if not (public.has_ipu_role('advisor') or public.has_ipu_role('superintendent')) then
    raise exception 'Bạn không có quyền xếp lớp học viên.';
  end if;

  update public.enrollments
  set status = 'transferred', left_at = now(), removal_reason = 'Chuyển lớp'
  where student_id = p_student_id
    and status in ('trial', 'official')
    and (p_class_id is null or class_id <> p_class_id);

  if p_class_id is not null and p_class_id <> '' then
    insert into public.enrollments (class_id, student_id, status, category)
    values (
      p_class_id, p_student_id,
      case when p_enrollment_intent = 'trial' then 'trial'::public.enrollment_status else 'official'::public.enrollment_status end,
      'single_course'
    )
    on conflict (class_id, student_id) do update
    set status = excluded.status, left_at = null, removal_reason = null, removal_note = null;
  end if;
end;
$$;

grant execute on function public.assign_crm_student_to_class(text, text, text) to authenticated;
