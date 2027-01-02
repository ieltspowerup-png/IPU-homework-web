-- QUERY TITLE: IPU 16 — Áp dụng giáo án theo từng lớp
-- PURPOSE: Team Aca chọn lớp nào nhận bản giáo án mới mà không ghi đè
--          task GV giao thêm hoặc nội dung GV đã localize riêng cho lớp.
-- RUN: Chạy một lần sau IPU 01–15.

alter table public.class_tasks
  add column if not exists teacher_overridden_at timestamptz;

create table if not exists public.curriculum_rollouts (
  id uuid primary key default gen_random_uuid(),
  curriculum_id text not null references public.curricula(curriculum_id) on delete cascade,
  revision_id uuid not null references public.curriculum_revisions(id) on delete cascade,
  class_id text not null references public.classes(class_id) on delete cascade,
  change_note text not null default '',
  applied_by uuid references public.accounts(id) on delete set null,
  applied_at timestamptz not null default now(),
  unique (revision_id, class_id)
);

alter table public.curriculum_rollouts enable row level security;

drop policy if exists "curriculum rollouts: related staff reads" on public.curriculum_rollouts;
create policy "curriculum rollouts: related staff reads"
on public.curriculum_rollouts for select to authenticated
using (public.is_staff());

drop policy if exists "curriculum rollouts: academic manages" on public.curriculum_rollouts;
create policy "curriculum rollouts: academic manages"
on public.curriculum_rollouts for all to authenticated
using (public.has_ipu_role('academic') or public.has_ipu_role('superintendent'))
with check (public.has_ipu_role('academic') or public.has_ipu_role('superintendent'));

create or replace function public.apply_curriculum_revision_to_class(
  target_class_id text,
  target_revision_id uuid,
  rollout_note text default ''
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  target_curriculum_id text;
begin
  if not (public.has_ipu_role('academic') or public.has_ipu_role('superintendent')) then
    raise exception 'Bạn không có quyền áp dụng giáo án cho lớp.';
  end if;

  select c.curriculum_id into target_curriculum_id
  from public.classes c where c.class_id = target_class_id;
  if target_curriculum_id is null then raise exception 'Không tìm thấy lớp.'; end if;
  if not exists (select 1 from public.curriculum_revisions r where r.id = target_revision_id and r.curriculum_id = target_curriculum_id) then
    raise exception 'Phiên bản giáo án không thuộc level của lớp này.';
  end if;

  -- Master tasks are copied to the selected class. Teacher extras are a
  -- different source and are never touched. A future class-specific override
  -- is also preserved by teacher_overridden_at.
  insert into public.class_tasks (
    class_id, master_task_id, task_code, session_number, source, title,
    short_title, task_kind, instructions_html, resource_url, prompt_image_path,
    minimum_words, requires_teacher_marking, commitment_eligible,
    archived_at, task_data, updated_by
  )
  select
    target_class_id, task.id, task.task_code, task.session_number, 'master', task.title,
    task.short_title, task.task_kind, task.instructions_html, task.resource_url, task.prompt_image_path,
    task.minimum_words, task.requires_teacher_marking, task.commitment_eligible,
    task.archived_at, task.task_data, auth.uid()
  from public.curriculum_tasks task
  where task.revision_id = target_revision_id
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
    updated_by = auth.uid(),
    updated_at = now()
  where public.class_tasks.source = 'master'
    and public.class_tasks.teacher_overridden_at is null;

  -- A task removed from this revision is hidden everywhere, including for
  -- submissions already made. Its history remains intact in submissions.
  update public.class_tasks target
  set archived_at = coalesce(target.archived_at, now()), updated_by = auth.uid(), updated_at = now()
  where target.class_id = target_class_id
    and target.source = 'master'
    and target.master_task_id is not null
    and not exists (
      select 1 from public.curriculum_tasks task
      where task.revision_id = target_revision_id and task.id = target.master_task_id
    );

  update public.classes
  set curriculum_revision_id = target_revision_id, updated_at = now()
  where class_id = target_class_id;

  insert into public.curriculum_rollouts(curriculum_id, revision_id, class_id, change_note, applied_by)
  values (target_curriculum_id, target_revision_id, target_class_id, coalesce(rollout_note, ''), auth.uid())
  on conflict (revision_id, class_id) do update set
    change_note = excluded.change_note, applied_by = excluded.applied_by, applied_at = now();
end;
$$;

grant execute on function public.apply_curriculum_revision_to_class(text, uuid, text) to authenticated;
