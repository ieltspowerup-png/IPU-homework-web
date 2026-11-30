-- IPU 32 — Curriculum versions
-- Keeps the existing revision table and foreign keys intact, but standardises
-- the user-facing labels as stable sequential Versions: 1.0, 1.1, 1.2, ...

with ordered_versions as (
  select
    id,
    '1.' || (row_number() over (
      partition by curriculum_id
      order by created_at asc, id asc
    ) - 1)::text as next_label
  from public.curriculum_revisions
)
update public.curriculum_revisions as revision
set version_label = ordered_versions.next_label
from ordered_versions
where revision.id = ordered_versions.id
  and revision.version_label is distinct from ordered_versions.next_label;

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
  source_revision public.curriculum_revisions;
  next_revision_id uuid;
  next_minor integer;
  next_label text;
begin
  if not (public.has_ipu_role('academic') or public.has_ipu_role('superintendent')) then
    raise exception 'Bạn không có quyền tạo Version giáo án.';
  end if;

  select * into source_revision
  from public.curriculum_revisions
  where id = source_revision_id
    and curriculum_id = target_curriculum_id;

  if not found then
    raise exception 'Không tìm thấy Version nguồn của giáo án.';
  end if;

  select coalesce(max((regexp_match(version_label, '^1[.]([0-9]+)$'))[1]::integer), -1) + 1
  into next_minor
  from public.curriculum_revisions
  where curriculum_id = target_curriculum_id;
  next_label := '1.' || next_minor::text;

  insert into public.curriculum_revisions(
    curriculum_id, version_label, status, change_note, created_by, published_at
  ) values (
    target_curriculum_id, next_label, 'draft', coalesce(change_note_value, ''), auth.uid(), null
  ) returning id into next_revision_id;

  insert into public.curriculum_sessions(revision_id, session_number, title)
  select next_revision_id, session_number, title
  from public.curriculum_sessions
  where revision_id = source_revision.id
  order by session_number;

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
  from public.curriculum_tasks
  where revision_id = source_revision.id
  order by session_number, created_at, id;

  update public.curriculum_revisions
  set status = 'archived'
  where id = source_revision.id and status = 'published';

  update public.curriculum_revisions
  set status = 'published', published_at = now()
  where id = next_revision_id;

  return next_revision_id;
end;
$$;

grant execute on function public.create_next_curriculum_revision(text, uuid, text) to authenticated;
