-- QUERY TITLE: IPU 37 — Pool học viên dùng chung cho Team Tư vấn
-- PURPOSE: Mọi tài khoản có role Tư vấn viên cùng xem và quản lý toàn bộ
--          học viên, CRM và lớp học. Giáo viên, Team học thuật và học viên
--          vẫn giữ phạm vi quyền hiện có.
-- RUN: Chạy một lần sau IPU 01–36, chọn Without RLS trong Supabase SQL Editor.
-- DEPENDS ON: IPU 03, IPU 13, IPU 23.

create or replace function public.can_access_class(requested_class_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    public.has_ipu_role('superintendent')
    or public.has_ipu_role('academic')
    or public.has_ipu_role('advisor')
    or exists (
      select 1 from public.classes c
      where c.class_id = requested_class_id and c.teacher_account_id = auth.uid()
    )
    or exists (
      select 1
      from public.enrollments e
      join public.students s on s.student_id = e.student_id
      where e.class_id = requested_class_id
        and s.account_id = auth.uid()
        and e.status in ('trial', 'official', 'completed')
    );
$$;

create or replace function public.can_access_student(requested_student_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    exists (
      select 1 from public.students
      where student_id = requested_student_id and account_id = auth.uid()
    )
    or public.has_ipu_role('superintendent')
    or public.has_ipu_role('academic')
    or public.has_ipu_role('advisor')
    or exists (
      select 1 from public.enrollments e
      where e.student_id = requested_student_id
        and public.can_access_class(e.class_id)
    );
$$;

grant execute on function public.can_access_class(text) to authenticated;
grant execute on function public.can_access_student(text) to authenticated;

notify pgrst, 'reload schema';
