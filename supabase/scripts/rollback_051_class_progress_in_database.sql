-- ROLLBACK for IPU 51 — bỏ hai hàm tính tiến độ và trả apply_curriculum_revision_to_class() về bản IPU 50.
-- Lưu ý: giá trị classes.current_session đã được sync_class_progress() ghi trước đó vẫn giữ
-- (chỉ tăng, vô hại; web dùng max(giá trị lưu, số tính theo lịch)). Không tự hạ về 0.
-- Chạy trong Supabase SQL Editor, chọn Without RLS.

create or replace function public.apply_curriculum_revision_to_class(
  target_class_id text,
  target_revision_id uuid,
  rollout_note text default '',
  from_session integer default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  target_curriculum_id text;
  class_current_session integer;
  submitted_session integer;
  protected_through integer;
begin
  if not (public.has_ipu_role('academic') or public.has_ipu_role('superintendent')) then
    raise exception 'Bạn không có quyền áp dụng giáo án cho lớp.';
  end if;

  select c.curriculum_id, coalesce(c.current_session, 0)
    into target_curriculum_id, class_current_session
  from public.classes c where c.class_id = target_class_id;
  if target_curriculum_id is null then raise exception 'Không tìm thấy lớp.'; end if;
  if not exists (select 1 from public.curriculum_revisions r where r.id = target_revision_id and r.curriculum_id = target_curriculum_id) then
    raise exception 'Phiên bản giáo án không thuộc level của lớp này.';
  end if;

  -- Buổi lớn nhất đã có học viên nộp bài: coi như đã học, không được đổi.
  select coalesce(max(ct.session_number), 0) into submitted_session
  from public.class_tasks ct
  where ct.class_id = target_class_id
    and exists (select 1 from public.submissions s where s.class_task_id = ct.id);

  protected_through := greatest(
    class_current_session,
    submitted_session,
    coalesce(from_session, 1) - 1,
    0
  );

  -- Chỉ sao chép các bài của buổi chưa học. Bài GV tự thêm (source khác
  -- 'master') không bao giờ bị động tới.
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
    and task.session_number > protected_through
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
    and public.class_tasks.teacher_overridden_at is null
    and public.class_tasks.session_number > protected_through;

  -- Bài của buổi chưa học mà Version mới không còn thì ẩn đi (lịch sử bài nộp
  -- vẫn giữ). Buổi đã học không bị ẩn bài nào.
  update public.class_tasks target
  set archived_at = coalesce(target.archived_at, now()), updated_by = auth.uid(), updated_at = now()
  where target.class_id = target_class_id
    and target.source = 'master'
    and target.master_task_id is not null
    and target.session_number > protected_through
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

grant execute on function public.apply_curriculum_revision_to_class(text, uuid, text, integer) to authenticated;

drop function if exists public.sync_class_progress();
drop function if exists public.class_progress_session(text, date);

notify pgrst, 'reload schema';
