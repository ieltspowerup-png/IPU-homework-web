-- QUERY TITLE: IPU 53 — Tự chuyển trạng thái lớp nhưng tôn trọng trạng thái Tư vấn đặt tay
-- PURPOSE: Màn hình Tư vấn đặt trạng thái lớp vào cột learning_status (chữ), còn classes.status (enum)
--          là cột IPU 52 tự cập nhật. Hai cột này có thể mâu thuẫn (ví dụ Tư vấn chọn "Tạm dừng"
--          nhưng status vẫn in_progress). Bản này sửa IPU 52:
--            • Lớp mà learning_status là tạm dừng / đã huỷ / đã kết thúc thì tự động KHÔNG đổi trạng thái.
--              (đã huỷ / đã kết thúc: đồng bộ cột status cho khớp.)
--            • Khi tự động đổi status, ghi luôn learning_status cho khớp (in_progress / completed)
--              để web không đọc nhầm nhãn cũ.
-- RUN: Chạy một lần sau IPU 52, chọn Without RLS. Không đổi dữ liệu ngay; dữ liệu chỉ đổi khi sync_class_status() chạy.
-- ROLLBACK: supabase/scripts/rollback_053_class_status_respect_manual.sql (trả về hàm của IPU 52).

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
  manual text;
  total_sessions integer;
  last_day date;
begin
  select * into class_row from public.classes where class_id = target_class_id;
  if not found then return null; end if;
  if class_row.status::text not in ('upcoming', 'in_progress') then
    return class_row.status::text;
  end if;

  manual := lower(btrim(coalesce(class_row.learning_status, '')));
  if manual in ('completed', 'đã kết thúc', 'da ket thuc') then return 'completed'; end if;
  if manual in ('cancelled', 'canceled', 'đã huỷ', 'đã hủy', 'da huy') then return 'cancelled'; end if;
  if manual in ('paused', 'tạm dừng', 'tam dung') then return class_row.status::text; end if;

  if class_row.starts_on is null then return class_row.status::text; end if;
  if class_row.starts_on > today_value then return class_row.status::text; end if;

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
  manual text;
begin
  if auth.uid() is not null
     and not (public.has_ipu_role('academic') or public.has_ipu_role('superintendent') or public.has_ipu_role('advisor')) then
    raise exception 'Bạn không có quyền đồng bộ trạng thái lớp.';
  end if;

  for rec in
    select c.class_id, c.status::text as old_status, c.curriculum_id, c.learning_status,
           public.class_status_target(c.class_id, grace_days) as new_status
    from public.classes c
    where c.status in ('upcoming', 'in_progress')
  loop
    continue when rec.new_status is null or rec.new_status = rec.old_status;
    manual := lower(btrim(coalesce(rec.learning_status, '')));

    if rec.new_status = 'completed' then
      select coalesce(cu.session_count, 42) into total_sessions
      from public.curricula cu where cu.curriculum_id = rec.curriculum_id;
      total_sessions := coalesce(total_sessions, 42);
      last_day := public.class_session_date(rec.class_id, total_sessions);
      update public.classes
      set status = 'completed',
          learning_status = 'completed',
          current_session = greatest(coalesce(current_session, 0), total_sessions),
          ends_on = coalesce(last_day, ends_on),
          updated_at = now()
      where class_id = rec.class_id;
    elsif rec.new_status = 'cancelled' then
      update public.classes
      set status = 'cancelled', updated_at = now()
      where class_id = rec.class_id;
    else
      update public.classes
      set status = rec.new_status::public.class_status,
          learning_status = rec.new_status,
          updated_at = now()
      where class_id = rec.class_id;
    end if;
    changed := changed + 1;
  end loop;

  return changed;
end;
$$;

grant execute on function public.sync_class_status(integer) to authenticated;
