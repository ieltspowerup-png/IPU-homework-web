-- ROLLBACK for IPU 57 — trình duyệt lại tự ghi trạng thái nộp bài như trước. Chạy trong Supabase SQL Editor, chọn Without RLS.
-- Không đổi dữ liệu: chỉ gỡ trigger và hàm. Lưu ý: sau khi gỡ, HV lại có thể tự sửa trạng thái bài qua API.

-- Trả delete_submission_version về bản trước IPU 57 (từ 20261014165219_fix_submission_version_delete_lock.sql).
create or replace function public.delete_submission_version(p_version_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  target_submission_id uuid;
  target_student_id text;
  target_class_task_id uuid;
  target_locked_at timestamptz;
  remaining_version integer;
  remaining_submitted_at timestamptz;
  due_at timestamptz;
  remaining_count integer;
  has_draft boolean;
begin
  -- Lock only the parent workspace. submission_versions intentionally has no
  -- UPDATE policy; locking that row would make SELECT FOR UPDATE hide it under RLS.
  select s.id, s.student_id, s.class_task_id, s.locked_at
    into target_submission_id, target_student_id, target_class_task_id, target_locked_at
  from public.submissions s
  join public.submission_versions v on v.submission_id = s.id
  where v.id = p_version_id
  for update of s;

  if not found then
    raise exception 'Không tìm thấy Version bài nộp hoặc bạn không có quyền truy cập.';
  end if;

  if public.has_ipu_role('teacher') then
    if not public.can_access_student(target_student_id) then
      raise exception 'Bạn không có quyền xóa bài nộp của học viên này.';
    end if;
  elsif public.has_ipu_role('student') then
    if target_locked_at is not null or not exists (
      select 1 from public.students st
      where st.student_id = target_student_id and st.account_id = auth.uid()
    ) then
      raise exception 'Bạn chỉ có thể xóa Version của mình khi bài chưa bị khóa chấm.';
    end if;
  else
    raise exception 'Vai trò hiện tại không được phép xóa Version bài nộp.';
  end if;

  if exists (
    select 1 from public.feedback f
    where f.submission_version_id = p_version_id
  ) then
    raise exception 'Version này đã có feedback; không thể xóa để bảo vệ nhận xét đã lưu.';
  end if;

  delete from public.submission_versions where id = p_version_id;

  select max(v.version_number), max(v.submitted_at), count(*)::integer
    into remaining_version, remaining_submitted_at, remaining_count
  from public.submission_versions v
  where v.submission_id = target_submission_id;

  select ct.submit_due_at into due_at
  from public.class_tasks ct where ct.id = target_class_task_id;

  select (
    nullif(btrim(coalesce(s.draft_content_html, '')), '') is not null
    or nullif(btrim(coalesce(s.draft_video_url, '')), '') is not null
    or nullif(btrim(coalesce(s.draft_link_url, '')), '') is not null
  ) into has_draft
  from public.submissions s where s.id = target_submission_id;

  update public.submissions s
  set latest_version_number = coalesce(remaining_version, 0),
      submitted_at = remaining_submitted_at,
      status = case
        when remaining_version is not null and due_at is not null and remaining_submitted_at > due_at then 'late'::public.submission_status
        when remaining_version is not null then 'submitted'::public.submission_status
        when coalesce(has_draft, false) then 'draft'::public.submission_status
        else 'missing'::public.submission_status
      end
  where s.id = target_submission_id;

  return jsonb_build_object(
    'submission_id', target_submission_id,
    'remaining_count', coalesce(remaining_count, 0),
    'latest_version_number', coalesce(remaining_version, 0)
  );
exception
  when foreign_key_violation then
    raise exception 'Version này đang có feedback nháp của Giáo viên. Hãy xử lý nháp trước khi xóa.';
end;
$$;

drop trigger if exists submission_versions_apply_status on public.submission_versions;
drop trigger if exists submission_versions_stamp_learner on public.submission_versions;
drop trigger if exists submissions_protect_learner_write on public.submissions;
drop function if exists public.apply_submission_version_status();
drop function if exists public.stamp_learner_submission_version();
drop function if exists public.protect_learner_submission_write();
drop function if exists public.submission_status_at(uuid, timestamptz);
drop function if exists public.is_learner_write();
drop function if exists public.class_task_due_at(uuid);
