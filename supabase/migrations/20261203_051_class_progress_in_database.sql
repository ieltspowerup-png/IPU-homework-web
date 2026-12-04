-- QUERY TITLE: IPU 51 — Database tự biết lớp đang học tới buổi nào
-- PURPOSE: Cột classes.current_session không ai cập nhật (luôn 0) trong khi web tự tính
--          buổi hiện tại từ lịch (classProgressSession trong prototype.js). Bản này đưa
--          đúng cách tính đó vào database để mọi hàm phía server dùng chung một nguồn:
--            1) class_progress_session(class, hôm_nay)  — tính buổi hiện tại theo lịch;
--            2) sync_class_progress()                   — ghi con số đó vào current_session;
--            3) apply_curriculum_revision_to_class()    — mốc bảo vệ nay gồm cả buổi theo lịch.
--          KHÔNG đổi trạng thái lớp (upcoming/in_progress/...) và không đổi dữ liệu nào khác.
-- RUN: Chạy một lần sau IPU 01–50, chọn Without RLS trong Supabase SQL Editor.
-- DEPENDS ON: IPU 01 (classes, class_calendar_entries), IPU 11 (exception_class_ids), IPU 50.
-- ROLLBACK: supabase/scripts/rollback_051_class_progress_in_database.sql
-- NOTE: Cách tính giống hệt web:
--   • Đếm các ngày từ ngày bắt đầu đến hôm nay (giờ Việt Nam, tính cả hôm nay) mà thứ trong tuần
--     nằm trong schedule_days và không bị chặn bởi: nghỉ chung (trừ lớp ngoại lệ), nghỉ riêng của
--     lớp, nghỉ phép của giáo viên phụ trách (cả lớp này hoặc mọi lớp của GV).
--   • Kết quả = min(tổng buổi, max(current_session đã lưu, số buổi đếm được)).
--   • Lớp đã huỷ/kết thúc/tạm dừng, hoặc chưa tới ngày bắt đầu: chỉ trả về current_session đã lưu.

create or replace function public.class_progress_session(
  target_class_id text,
  today_value date default ((now() at time zone 'Asia/Ho_Chi_Minh')::date)
)
returns integer
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  class_row public.classes;
  total_sessions integer;
  stored_session integer;
  lifecycle text;
  elapsed integer;
begin
  select * into class_row from public.classes where class_id = target_class_id;
  if not found then return 0; end if;

  select coalesce(c.session_count, 42) into total_sessions
  from public.curricula c where c.curriculum_id = class_row.curriculum_id;
  total_sessions := coalesce(total_sessions, 42);
  stored_session := greatest(coalesce(class_row.current_session, 0), 0);

  lifecycle := lower(btrim(coalesce(class_row.status::text, class_row.learning_status, '')));
  if lifecycle in ('paused', 'tạm dừng', 'tam dung', 'cancelled', 'canceled', 'đã huỷ', 'đã hủy', 'completed', 'đã kết thúc') then
    return least(total_sessions, stored_session);
  end if;
  if class_row.starts_on is null or class_row.starts_on > today_value then
    return least(total_sessions, stored_session);
  end if;

  select count(*) into elapsed
  from generate_series(class_row.starts_on, today_value, interval '1 day') as day_ts(day_value)
  where extract(dow from day_ts.day_value)::int = any (class_row.schedule_days::int[])
    and not exists (
      select 1 from public.class_calendar_entries e
      where day_ts.day_value::date between e.starts_on and e.ends_on
        and (
          (e.scope = 'global' and not (coalesce(e.exception_class_ids, '[]'::jsonb) ? class_row.class_id))
          or (e.scope = 'class' and e.class_id = class_row.class_id)
          or (e.scope = 'teacher_leave'
              and e.teacher_account_id is not null
              and e.teacher_account_id = class_row.teacher_account_id
              and (e.class_id is null or e.class_id = class_row.class_id))
        )
    );

  return least(total_sessions, greatest(stored_session, least(elapsed, total_sessions)));
end;
$$;

grant execute on function public.class_progress_session(text, date) to authenticated;

-- Ghi buổi hiện tại tính theo lịch vào current_session cho các lớp chưa đóng.
-- Chỉ tăng (greatest), không bao giờ hạ; không đổi trạng thái lớp.
create or replace function public.sync_class_progress()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  changed integer;
begin
  if auth.uid() is not null
     and not (public.has_ipu_role('academic') or public.has_ipu_role('superintendent') or public.has_ipu_role('advisor')) then
    raise exception 'Bạn không có quyền đồng bộ tiến độ lớp.';
  end if;
  update public.classes c
  set current_session = p.progress, updated_at = now()
  from (
    select class_id, public.class_progress_session(class_id) as progress
    from public.classes
    where status in ('upcoming', 'in_progress')
  ) p
  where c.class_id = p.class_id and p.progress > coalesce(c.current_session, 0);
  get diagnostics changed = row_count;
  return changed;
end;
$$;

grant execute on function public.sync_class_progress() to authenticated;

-- IPU 50 + mốc theo lịch: buổi nào đã diễn ra theo lịch cũng được bảo vệ, không cần chờ có bài nộp.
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
  scheduled_session integer;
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

  scheduled_session := public.class_progress_session(target_class_id);

  select coalesce(max(ct.session_number), 0) into submitted_session
  from public.class_tasks ct
  where ct.class_id = target_class_id
    and exists (select 1 from public.submissions s where s.class_task_id = ct.id);

  protected_through := greatest(
    class_current_session,
    scheduled_session,
    submitted_session,
    coalesce(from_session, 1) - 1,
    0
  );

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

notify pgrst, 'reload schema';
