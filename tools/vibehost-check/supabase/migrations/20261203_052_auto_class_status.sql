-- QUERY TITLE: IPU 52 — Lớp tự chuyển trạng thái theo lịch (sắp khai giảng → đang học → đã kết thúc)
-- PURPOSE: Trạng thái lớp (classes.status) hiện chỉ do Tư vấn đổi tay nên lớp đã học xong vẫn ghi
--          "upcoming". Bản này thêm:
--            1) class_session_date(class, n)       — ngày diễn ra buổi thứ n theo lịch (đã trừ ngày nghỉ);
--            2) class_status_target(class, grace)  — trạng thái đúng của lớp hôm nay theo lịch;
--            3) sync_class_status(grace_days)      — ghi trạng thái đúng + ends_on + current_session.
-- RULES:
--   • Chỉ xét lớp đang upcoming / in_progress. paused / cancelled / completed KHÔNG bao giờ bị tự động đổi.
--   • Chỉ đi tới: upcoming → in_progress → completed. Không tự lùi.
--   • Hôm nay < ngày khai giảng → upcoming. Đã khai giảng, chưa hết buổi (hoặc chưa qua thời gian chờ) → in_progress.
--   • Hết buổi cuối + grace_days (mặc định 7 ngày) → completed; ends_on = ngày của buổi cuối.
--   • Trạng thái completed KHÔNG chặn HV nộp bài: quyền nộp vẫn theo deadline hiện hành (DB không kiểm tra status khi nộp).
-- RUN: Chạy một lần sau IPU 51, chọn Without RLS trong Supabase SQL Editor. Hàm chưa tự chạy; xem phần cuối file nếu muốn đặt lịch.
-- DEPENDS ON: IPU 51 (class_progress_session).
-- ROLLBACK: supabase/scripts/rollback_052_auto_class_status.sql (bỏ 3 hàm; trạng thái đã ghi vẫn giữ, sửa tay được).

-- Ngày của buổi thứ n theo lịch (null nếu lớp chưa có ngày bắt đầu / lịch học, hoặc buổi đó chưa tới trong 3 năm).
create or replace function public.class_session_date(target_class_id text, session_number integer)
returns date
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  class_row public.classes;
  result date;
begin
  select * into class_row from public.classes where class_id = target_class_id;
  if not found or class_row.starts_on is null or session_number < 1
     or coalesce(array_length(class_row.schedule_days::int[], 1), 0) = 0 then
    return null;
  end if;

  select d.day_value into result
  from (
    select day_ts.day_value::date as day_value,
           row_number() over (order by day_ts.day_value) as rn
    from generate_series(class_row.starts_on, class_row.starts_on + 1095, interval '1 day') as day_ts(day_value)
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
      )
  ) d
  where d.rn = session_number;
  return result;
end;
$$;

grant execute on function public.class_session_date(text, integer) to authenticated;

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

-- (Tuỳ chọn, chỉ khi gói Supabase có pg_cron) chạy tự động mỗi ngày lúc 00:10 giờ Việt Nam (17:10 UTC):
--   select cron.schedule('ipu-sync-class', '10 17 * * *',
--     $cron$ select public.sync_class_progress(); select public.sync_class_status(7); $cron$);
