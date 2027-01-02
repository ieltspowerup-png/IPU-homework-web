-- QUERY TITLE: IPU 17 — Phiên bản giáo án thật
-- PURPOSE: Mỗi đợt Aca cập nhật giáo án tạo revision độc lập trước khi sửa.
--          Các lớp hiện hành chỉ đổi revision khi được chọn rollout.
-- RUN: Chạy một lần sau IPU 01–16.

create or replace function public.create_next_curriculum_revision(
  target_curriculum_id text,
  source_revision_id uuid,
  change_note_value text default ''
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  next_revision_id uuid;
  next_label text;
begin
  if not (public.has_ipu_role('academic') or public.has_ipu_role('superintendent')) then
    raise exception 'Bạn không có quyền tạo phiên bản giáo án.';
  end if;
  if not exists (
    select 1 from public.curriculum_revisions
    where id = source_revision_id and curriculum_id = target_curriculum_id
  ) then
    raise exception 'Không tìm thấy phiên bản nguồn của giáo án.';
  end if;

  next_label := 'Cập nhật ' || to_char(now() at time zone 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD HH24:MI');
  if exists (select 1 from public.curriculum_revisions where curriculum_id = target_curriculum_id and version_label = next_label) then
    next_label := next_label || ' #' || substr(gen_random_uuid()::text, 1, 4);
  end if;

  insert into public.curriculum_revisions(curriculum_id, version_label, status, change_note, created_by, published_at)
  values (target_curriculum_id, next_label, 'draft', coalesce(change_note_value, ''), auth.uid(), null)
  returning id into next_revision_id;

  insert into public.curriculum_sessions(revision_id, session_number, title)
  select next_revision_id, session_number, title
  from public.curriculum_sessions where revision_id = source_revision_id;

  insert into public.curriculum_tasks(
    revision_id, task_code, session_number, task_kind, title, short_title,
    instructions_html, resource_url, prompt_image_path, minimum_words,
    requires_teacher_marking, commitment_eligible, submit_deadline_days,
    mark_deadline_days, submit_due_at_course_end, mark_due_at_course_end,
    is_exam, archived_at, task_data
  )
  select
    next_revision_id, task_code, session_number, task_kind, title, short_title,
    instructions_html, resource_url, prompt_image_path, minimum_words,
    requires_teacher_marking, commitment_eligible, submit_deadline_days,
    mark_deadline_days, submit_due_at_course_end, mark_due_at_course_end,
    is_exam, archived_at, task_data
  from public.curriculum_tasks where revision_id = source_revision_id;

  -- Only one published revision is the default for future classes. Existing
  -- classes still hold their own curriculum_revision_id until rollout.
  update public.curriculum_revisions set status = 'archived'
  where id = source_revision_id and status = 'published';
  update public.curriculum_revisions set status = 'published', published_at = now()
  where id = next_revision_id;

  return next_revision_id;
end;
$$;

grant execute on function public.create_next_curriculum_revision(text, uuid, text) to authenticated;
