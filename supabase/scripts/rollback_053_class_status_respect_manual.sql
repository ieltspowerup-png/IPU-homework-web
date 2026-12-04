-- ROLLBACK for IPU 53 — trả hai hàm về bản IPU 52 (không xét learning_status). Chạy trong Supabase SQL Editor, chọn Without RLS.

-- Trạng thái đúng của lớp hôm nay. Trả về trạng thái hiện tại nếu không được phép tự đổi.
create or replace function public.class_status_target(
  target_class_id text,
  grace_days integer default 7,
  today_value date default ((now() at time zone 'Asia/Ho_Chi_Minh')::date)
)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  class_row public.classes;
  total_sessions integer;
  last_day date;
begin
  select * into class_row from public.classes where class_id = target_class_id;
  if not found then return null; end if;
  if class_row.status::text not in ('upcoming', 'in_progress') then
    return class_row.status::text;
  end if;
  if class_row.starts_on is null then return class_row.status::text; end if;
  if class_row.starts_on > today_value then return class_row.status::text; end if; -- không tự lùi về upcoming

  select coalesce(c.session_count, 42) into total_sessions
  from public.curricula c where c.curriculum_id = class_row.curriculum_id;
  total_sessions := coalesce(total_sessions, 42);

  last_day := public.class_session_date(target_class_id, total_sessions);
  if last_day is not null and today_value >= last_day + greatest(coalesce(grace_days, 7), 0) then
    return 'completed';
  end if;
  return 'in_progress';
end;
$$;

grant execute on function public.class_status_target(text, integer, date) to authenticated;

-- Ghi trạng thái đúng cho mọi lớp upcoming/in_progress. Trả về số lớp đã đổi.
create or replace function public.sync_class_status(grace_days integer default 7)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  changed integer := 0;
  rec record;
  total_sessions integer;
  last_day date;
begin
  if auth.uid() is not null
     and not (public.has_ipu_role('academic') or public.has_ipu_role('superintendent') or public.has_ipu_role('advisor')) then
    raise exception 'Bạn không có quyền đồng bộ trạng thái lớp.';
  end if;

  for rec in
    select c.class_id, c.status::text as old_status, c.curriculum_id,
           public.class_status_target(c.class_id, grace_days) as new_status
    from public.classes c
    where c.status in ('upcoming', 'in_progress')
  loop
    continue when rec.new_status is null or rec.new_status = rec.old_status;

    if rec.new_status = 'completed' then
      select coalesce(cu.session_count, 42) into total_sessions
      from public.curricula cu where cu.curriculum_id = rec.curriculum_id;
      total_sessions := coalesce(total_sessions, 42);
      last_day := public.class_session_date(rec.class_id, total_sessions);
      update public.classes
      set status = 'completed',
          current_session = greatest(coalesce(current_session, 0), total_sessions),
          ends_on = coalesce(last_day, ends_on),
          updated_at = now()
      where class_id = rec.class_id;
    else
      update public.classes
      set status = rec.new_status::public.class_status, updated_at = now()
      where class_id = rec.class_id;
    end if;
    changed := changed + 1;
  end loop;

  return changed;
end;
$$;

grant execute on function public.sync_class_status(integer) to authenticated;

