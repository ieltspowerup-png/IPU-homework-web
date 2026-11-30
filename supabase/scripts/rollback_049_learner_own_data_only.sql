-- ROLLBACK for IPU 49 — khôi phục can_access_student() về bản IPU 37
-- (học viên đọc được dữ liệu bạn cùng lớp). Chỉ chạy nếu bản 49 chặn nhầm.
-- Chạy trong Supabase SQL Editor, chọn Without RLS.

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

grant execute on function public.can_access_student(text) to authenticated;

notify pgrst, 'reload schema';
