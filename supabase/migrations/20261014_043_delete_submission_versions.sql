-- Let learners remove their own unlocked submissions and teachers remove
-- submissions belonging to students they can access. Published feedback and
-- saved teacher drafts must never be silently detached or cascaded away.

alter table public.teacher_feedback_drafts
  drop constraint if exists teacher_feedback_drafts_submission_version_id_fkey;
alter table public.teacher_feedback_drafts
  add constraint teacher_feedback_drafts_submission_version_id_fkey
  foreign key (submission_version_id)
  references public.submission_versions(id) on delete restrict;

drop policy if exists "versions: owner or teacher deletes" on public.submission_versions;
create policy "versions: owner or teacher deletes"
on public.submission_versions for delete to authenticated
using (exists (
  select 1
  from public.submissions s
  where s.id = submission_versions.submission_id
    and (
      (public.has_ipu_role('teacher') and public.can_access_student(s.student_id))
      or (
        public.has_ipu_role('student')
        and s.locked_at is null
        and exists (
          select 1 from public.students st
          where st.student_id = s.student_id and st.account_id = auth.uid()
        )
      )
    )
));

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
  select v.submission_id, s.student_id, s.class_task_id, s.locked_at
    into target_submission_id, target_student_id, target_class_task_id, target_locked_at
  from public.submission_versions v
  join public.submissions s on s.id = v.submission_id
  where v.id = p_version_id
  for update of v, s;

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

revoke all on function public.delete_submission_version(uuid) from public, anon;
grant execute on function public.delete_submission_version(uuid) to authenticated;
