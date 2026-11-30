-- QUERY TITLE: IPU 36 — Cập nhật task giáo án theo phạm vi và thời điểm
-- PURPOSE: Lưu một thay đổi task một lần, rồi áp dụng đúng lớp đã chọn mà
--          không tạo lại class_tasks.id (submission/version/feedback an toàn).
-- RUN AFTER: IPU 35.

create table if not exists public.curriculum_task_updates (
  id uuid primary key default gen_random_uuid(),
  curriculum_id text not null references public.curricula(curriculum_id) on delete cascade,
  curriculum_task_id uuid not null references public.curriculum_tasks(id) on delete restrict,
  task_code text not null,
  payload jsonb not null,
  target_scope text not null check (target_scope in ('eligible', 'all_active', 'selected')),
  target_class_ids text[] not null default array[]::text[],
  include_past_sessions boolean not null default false,
  effective_at timestamptz not null default now(),
  note text not null default '',
  status text not null default 'scheduled' check (status in ('scheduled', 'applied', 'cancelled')),
  affected_classes integer not null default 0,
  created_by uuid references public.accounts(id) on delete set null,
  created_at timestamptz not null default now(),
  applied_at timestamptz
);

create index if not exists idx_curriculum_task_updates_due
  on public.curriculum_task_updates (status, effective_at)
  where status = 'scheduled';

create index if not exists idx_curriculum_task_updates_curriculum
  on public.curriculum_task_updates (curriculum_id, created_at desc);

alter table public.curriculum_task_updates enable row level security;

drop policy if exists "curriculum task updates: staff reads" on public.curriculum_task_updates;
create policy "curriculum task updates: staff reads"
on public.curriculum_task_updates for select to authenticated
using (public.is_staff());

drop policy if exists "curriculum task updates: academic manages" on public.curriculum_task_updates;
create policy "curriculum task updates: academic manages"
on public.curriculum_task_updates for all to authenticated
using (public.has_ipu_role('academic') or public.has_ipu_role('superintendent'))
with check (public.has_ipu_role('academic') or public.has_ipu_role('superintendent'));

-- This function changes a class task in place.  The ON CONFLICT path keeps
-- class_tasks.id unchanged, which is the ID referenced by submissions,
-- submission_versions, feedback and feedback_comments.
create or replace function public.apply_curriculum_task_update(target_update_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  change_record public.curriculum_task_updates;
  class_record record;
  applied_count integer := 0;
  session_to_apply integer;
  changed_rows integer;
begin
  -- auth.uid() is null only for a database scheduler. Normal browser calls
  -- must still be made by Academic/Superintendent.
  if auth.uid() is not null
     and not (public.has_ipu_role('academic') or public.has_ipu_role('superintendent')) then
    raise exception 'Bạn không có quyền áp dụng cập nhật giáo án.';
  end if;

  select * into change_record
  from public.curriculum_task_updates
  where id = target_update_id
  for update;
  if not found then raise exception 'Không tìm thấy cập nhật giáo án.'; end if;
  if change_record.status <> 'scheduled' then
    return jsonb_build_object('status', change_record.status, 'affected_classes', change_record.affected_classes);
  end if;
  if change_record.effective_at > now() then
    return jsonb_build_object('status', 'scheduled', 'affected_classes', 0);
  end if;

  session_to_apply := coalesce((change_record.payload ->> 'session_number')::integer, 0);
  if session_to_apply < 1 then raise exception 'Dữ liệu Buổi của cập nhật không hợp lệ.'; end if;

  for class_record in
    select c.class_id
    from public.classes c
    where c.curriculum_id = change_record.curriculum_id
      and c.status in ('upcoming', 'in_progress')
      and case change_record.target_scope
        when 'eligible' then c.current_session < session_to_apply
        when 'all_active' then true
        when 'selected' then c.class_id = any(change_record.target_class_ids)
        else false
      end
      and (
        change_record.target_scope <> 'selected'
        or change_record.include_past_sessions
        or c.current_session < session_to_apply
      )
  loop
    insert into public.class_tasks (
      class_id, master_task_id, task_code, session_number, source, title,
      short_title, task_kind, instructions_html, resource_url, prompt_image_path,
      minimum_words, requires_teacher_marking, commitment_eligible, archived_at,
      task_data, updated_by
    ) values (
      class_record.class_id, change_record.curriculum_task_id, change_record.task_code,
      session_to_apply, 'master',
      coalesce(change_record.payload ->> 'title', ''),
      nullif(change_record.payload ->> 'short_title', ''),
      coalesce(change_record.payload ->> 'task_kind', 'resource'),
      coalesce(change_record.payload ->> 'instructions_html', ''),
      nullif(change_record.payload ->> 'resource_url', ''),
      nullif(change_record.payload ->> 'prompt_image_path', ''),
      nullif(change_record.payload ->> 'minimum_words', '')::integer,
      coalesce((change_record.payload ->> 'requires_teacher_marking')::boolean, false),
      coalesce((change_record.payload ->> 'commitment_eligible')::boolean, false),
      nullif(change_record.payload ->> 'archived_at', '')::timestamptz,
      coalesce(change_record.payload -> 'task_data', '{}'::jsonb), auth.uid()
    )
    on conflict (class_id, task_code) do update set
      master_task_id = excluded.master_task_id,
      session_number = excluded.session_number,
      title = excluded.title,
      short_title = excluded.short_title,
      task_kind = excluded.task_kind,
      instructions_html = excluded.instructions_html,
      resource_url = excluded.resource_url,
      prompt_image_path = excluded.prompt_image_path,
      minimum_words = excluded.minimum_words,
      requires_teacher_marking = excluded.requires_teacher_marking,
      commitment_eligible = excluded.commitment_eligible,
      archived_at = excluded.archived_at,
      task_data = excluded.task_data,
      updated_by = auth.uid(), updated_at = now()
    where public.class_tasks.source = 'master'
      and public.class_tasks.teacher_overridden_at is null;
    get diagnostics changed_rows = row_count;
    applied_count := applied_count + changed_rows;
  end loop;

  update public.curriculum_task_updates
  set status = 'applied', affected_classes = applied_count, applied_at = now()
  where id = change_record.id;

  return jsonb_build_object('status', 'applied', 'affected_classes', applied_count);
end;
$$;

create or replace function public.queue_curriculum_task_update(
  target_curriculum_id text,
  target_curriculum_task_id uuid,
  target_task_code text,
  update_payload jsonb,
  target_scope text,
  target_class_ids text[] default array[]::text[],
  include_past_sessions boolean default false,
  effective_at_value timestamptz default now(),
  update_note text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  new_update_id uuid;
begin
  if not (public.has_ipu_role('academic') or public.has_ipu_role('superintendent')) then
    raise exception 'Bạn không có quyền lên lịch cập nhật giáo án.';
  end if;
  if target_scope not in ('eligible', 'all_active', 'selected') then
    raise exception 'Phạm vi áp dụng không hợp lệ.';
  end if;
  if target_scope = 'selected' and coalesce(cardinality(target_class_ids), 0) = 0 then
    raise exception 'Hãy chọn ít nhất một lớp.';
  end if;
  if not exists (
    select 1 from public.curriculum_tasks task
    join public.curriculum_revisions revision on revision.id = task.revision_id
    where task.id = target_curriculum_task_id
      and revision.curriculum_id = target_curriculum_id
      and task.task_code = target_task_code
  ) then
    raise exception 'Task không thuộc giáo án đang chọn.';
  end if;

  insert into public.curriculum_task_updates (
    curriculum_id, curriculum_task_id, task_code, payload, target_scope,
    target_class_ids, include_past_sessions, effective_at, note, created_by
  ) values (
    target_curriculum_id, target_curriculum_task_id, target_task_code,
    update_payload, target_scope, coalesce(target_class_ids, array[]::text[]),
    coalesce(include_past_sessions, false), coalesce(effective_at_value, now()),
    coalesce(update_note, ''), auth.uid()
  ) returning id into new_update_id;

  if effective_at_value <= now() then
    return public.apply_curriculum_task_update(new_update_id);
  end if;
  return jsonb_build_object('id', new_update_id, 'status', 'scheduled', 'affected_classes', 0);
end;
$$;

create or replace function public.apply_due_curriculum_task_updates()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  change_record record;
  count_applied integer := 0;
begin
  for change_record in
    select id from public.curriculum_task_updates
    where status = 'scheduled' and effective_at <= now()
    order by effective_at, created_at
    for update skip locked
  loop
    perform public.apply_curriculum_task_update(change_record.id);
    count_applied := count_applied + 1;
  end loop;
  return count_applied;
end;
$$;

grant execute on function public.queue_curriculum_task_update(text, uuid, text, jsonb, text, text[], boolean, timestamptz, text) to authenticated;
grant execute on function public.apply_curriculum_task_update(uuid) to authenticated;
grant execute on function public.apply_due_curriculum_task_updates() to authenticated;

-- To make future-dated updates automatic, add this one Schedule in Supabase
-- Dashboard → Database → Cron Jobs (every minute):
--   select public.apply_due_curriculum_task_updates();
notify pgrst, 'reload schema';
