-- QUERY TITLE: IPU 33 — Phát hành Version giáo án
-- PURPOSE: Tách rõ việc soạn Version, phát hành toàn diện/cục bộ, và Save As.
-- Run once after IPU 32.

-- Creating a Version only creates a draft. It never moves a class and never
-- changes the default Version for future classes.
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
  where id = source_revision_id and curriculum_id = target_curriculum_id;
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

  return next_revision_id;
end;
$$;

-- Publishes one drafted Version. A comprehensive publication moves every
-- current class; a local publication moves only the checked classes. In both
-- cases the published Version becomes the default for later classes.
create or replace function public.publish_curriculum_version(
  target_curriculum_id text,
  target_revision_id uuid,
  publication_mode text,
  selected_class_ids text[] default array[]::text[],
  publication_note text default ''
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  class_record record;
  applied_count integer := 0;
begin
  if not (public.has_ipu_role('academic') or public.has_ipu_role('superintendent')) then
    raise exception 'Bạn không có quyền phát hành giáo án.';
  end if;
  if publication_mode not in ('comprehensive', 'local') then
    raise exception 'Hình thức phát hành không hợp lệ.';
  end if;
  if not exists (
    select 1 from public.curriculum_revisions
    where id = target_revision_id and curriculum_id = target_curriculum_id
  ) then
    raise exception 'Version không thuộc giáo án này.';
  end if;
  if publication_mode = 'local' and coalesce(cardinality(selected_class_ids), 0) = 0 then
    raise exception 'Hãy chọn ít nhất một lớp đang học để phát hành cục bộ.';
  end if;

  -- Exactly one Version is the default for classes created later. Old Versions
  -- remain stored and classes not selected for a local release keep their own
  -- existing pointer and class-task copies.
  update public.curriculum_revisions
  set status = 'archived'
  where curriculum_id = target_curriculum_id
    and id <> target_revision_id
    and status = 'published';

  update public.curriculum_revisions
  set status = 'published', published_at = now(), change_note = coalesce(nullif(trim(publication_note), ''), change_note)
  where id = target_revision_id;

  for class_record in
    select class_id
    from public.classes
    where curriculum_id = target_curriculum_id
      and status = 'in_progress'
      and (
        publication_mode = 'comprehensive'
        or class_id = any(coalesce(selected_class_ids, array[]::text[]))
      )
  loop
    perform public.apply_curriculum_revision_to_class(
      class_record.class_id,
      target_revision_id,
      coalesce(publication_note, 'Phát hành Version giáo án')
    );
    applied_count := applied_count + 1;
  end loop;

  return applied_count;
end;
$$;

-- Save As creates a wholly independent curriculum and its first published
-- Version. It never changes the source curriculum or any existing class.
create or replace function public.save_curriculum_as(
  source_curriculum_id text,
  source_revision_id uuid,
  new_curriculum_id text,
  new_curriculum_name text,
  new_level_name text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  source_curriculum public.curricula;
  new_revision_id uuid;
begin
  if not (public.has_ipu_role('academic') or public.has_ipu_role('superintendent')) then
    raise exception 'Bạn không có quyền tạo giáo án mới.';
  end if;
  if coalesce(trim(new_curriculum_id), '') = '' or coalesce(trim(new_curriculum_name), '') = '' then
    raise exception 'Hãy nhập mã và tên giáo án mới.';
  end if;
  if exists (select 1 from public.curricula where curriculum_id = trim(new_curriculum_id)) then
    raise exception 'Mã giáo án mới đã tồn tại.';
  end if;
  select * into source_curriculum from public.curricula where curriculum_id = source_curriculum_id;
  if not found or not exists (
    select 1 from public.curriculum_revisions
    where id = source_revision_id and curriculum_id = source_curriculum_id
  ) then
    raise exception 'Không tìm thấy giáo án hoặc Version nguồn.';
  end if;

  insert into public.curricula(curriculum_id, name, level_name, session_count, active, created_by)
  values (trim(new_curriculum_id), trim(new_curriculum_name), coalesce(nullif(trim(new_level_name), ''), trim(new_curriculum_name)), source_curriculum.session_count, true, auth.uid());

  insert into public.curriculum_revisions(curriculum_id, version_label, status, change_note, created_by, published_at)
  values (trim(new_curriculum_id), '1.0', 'published', 'Tạo từ Save As của ' || source_curriculum_id, auth.uid(), now())
  returning id into new_revision_id;

  insert into public.curriculum_sessions(revision_id, session_number, title)
  select new_revision_id, session_number, title
  from public.curriculum_sessions where revision_id = source_revision_id
  order by session_number;

  insert into public.curriculum_tasks(
    revision_id, task_code, session_number, task_kind, title, short_title,
    instructions_html, resource_url, prompt_image_path, minimum_words,
    requires_teacher_marking, commitment_eligible, submit_deadline_days,
    mark_deadline_days, submit_due_at_course_end, mark_due_at_course_end,
    is_exam, archived_at, task_data
  )
  select new_revision_id, task_code, session_number, task_kind, title, short_title,
    instructions_html, resource_url, prompt_image_path, minimum_words,
    requires_teacher_marking, commitment_eligible, submit_deadline_days,
    mark_deadline_days, submit_due_at_course_end, mark_due_at_course_end,
    is_exam, archived_at, task_data
  from public.curriculum_tasks where revision_id = source_revision_id
  order by session_number, created_at, id;

  return new_revision_id;
end;
$$;

grant execute on function public.create_next_curriculum_revision(text, uuid, text) to authenticated;
grant execute on function public.publish_curriculum_version(text, uuid, text, text[], text) to authenticated;
grant execute on function public.save_curriculum_as(text, uuid, text, text, text) to authenticated;
notify pgrst, 'reload schema';
