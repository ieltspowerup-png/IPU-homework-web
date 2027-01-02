-- QUERY TITLE: IPU 25 — Xóa vĩnh viễn học viên
-- PURPOSE: Khi Tư vấn/Tổng tài chọn xóa học viên, xóa toàn bộ dữ liệu gắn với
--          Mã HV: CRM, lớp, bài nộp, feedback, điểm, lịch sử, học phí và
--          tài khoản đăng nhập học viên. Không dùng cho thao tác chuyển lớp.
-- RUN: Chạy một lần sau IPU 01–24, chọn Without RLS trong SQL Editor.

create or replace function public.delete_student_permanently(
  p_student_id text
)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  target_student_id text := trim(p_student_id);
  target_account_id uuid;
begin
  -- Browser calls must be authorised. SQL Editor has no end-user JWT and is
  -- only available to the project owner, so it may run one-off cleanup safely.
  if auth.uid() is not null then
    if (public.has_ipu_role('advisor') or public.has_ipu_role('superintendent')) = false then
      raise exception 'Bạn không có quyền xóa vĩnh viễn học viên.';
    end if;
    if public.can_access_student(target_student_id) = false then
      raise exception 'Bạn không có quyền truy cập hồ sơ học viên này.';
    end if;
  end if;

  select account_id into target_account_id
  from public.students
  where student_id = target_student_id
  for update;

  if not found then
    raise exception 'Không tìm thấy học viên %.', target_student_id;
  end if;

  -- These relations intentionally use RESTRICT because they are operational
  -- records. Delete them explicitly so this action is complete and auditable.
  delete from public.course_scores where student_id = target_student_id;
  delete from public.real_exam_attempts where student_id = target_student_id;
  delete from public.submissions where student_id = target_student_id;
  delete from public.enrollments where student_id = target_student_id;
  delete from public.student_class_history where student_id = target_student_id;

  -- The remaining learner-owned records cascade from students, including CRM,
  -- fee payments, exam plans, certificate preferences, feedback versions and
  -- comments through submissions, handover notes and exam assignments.
  delete from public.students where student_id = target_student_id;

  -- A learner login is one-to-one with the learner. Never remove an account
  -- which also holds a staff role, even if a malformed legacy link exists.
  if target_account_id is not null
    and not exists (
      select 1 from public.account_roles
      where account_id = target_account_id and role <> 'student'
    ) then
    delete from auth.users where id = target_account_id;
  end if;
end;
$$;

grant execute on function public.delete_student_permanently(text) to authenticated;

notify pgrst, 'reload schema';
