-- QUERY TITLE: IPU 57 — Máy chủ tự quyết trạng thái nộp bài; HV không tự sửa được
-- PURPOSE: Trước đây trình duyệt của HV tự tính "đúng hạn / trễ" rồi ghi thẳng vào submissions.
--          Policy "submissions: student updates own" cho HV sửa MỌI cột, nên HV có thể gọi API
--          đổi "trễ" thành "đúng hạn", sửa giờ nộp, hay gỡ khoá chấm. Bản này:
--            1) Ngày học của buổi N: dùng class_session_date (IPU 52), cùng cách đếm với web
--               (bỏ ngày nghỉ chung trừ lớp ngoại lệ, nghỉ riêng của lớp, nghỉ phép GV).
--            2) class_task_due_at(bài): hạn nộp của một bài, cùng quy tắc với dueFor() trên web:
--               bài nộp thêm → không có hạn; hạn đặt riêng (submit_due_at) → dùng hạn đó;
--               theo quy định giáo án: ngày học của buổi + số ngày (trống = 0, như web), 23:59 giờ VN;
--               "cuối khoá" → 23:59 ngày học buổi cuối; không có quy định hoặc không có lịch → không có hạn.
--            3) Khi HV (không phải nhân viên) ghi vào submissions:
--               • không được đổi class_task_id, student_id, locked_at, locked_by (báo lỗi);
--               • status, submitted_at, latest_version_number, self_completed_at do máy chủ quyết:
--                 giá trị HV gửi lên bị bỏ qua.
--               • "Tự đánh dấu hoàn thành" chỉ được với bài không cần GV chấm.
--            4) Khi HV thêm một phiên bản (submission_versions): giờ nộp = giờ máy chủ (bỏ qua giờ trình
--               duyệt gửi lên). Sau mỗi phiên bản mới, máy chủ ghi status = 'late' nếu nộp sau hạn,
--               ngược lại 'submitted', cùng submitted_at và latest_version_number.
--          GV / Team Aca / Tư vấn / Tổng tài và Edge Function (service role) KHÔNG bị ảnh hưởng.
--          KHÔNG đổi dữ liệu cũ: chỉ áp dụng cho lần ghi từ nay về sau.
-- RUN: Chạy một lần sau IPU 52 (và IPU 56 nếu có), chọn Without RLS. Có thể chạy lại an toàn.
-- DEPENDS ON: IPU 52 (class_session_date), IPU 03 (is_staff), IPU 07 (curriculum_deadline_rules), IPU 10/11 (lịch nghỉ), IPU 41 (lớp nháp).
-- ROLLBACK: supabase/scripts/rollback_057_server_decides_submission_status.sql

-- 1) Ngày học của buổi N: dùng lại public.class_session_date(lớp, buổi) có sẵn từ IPU 52.

-- 2) Hạn nộp của một bài -----------------------------------------------------------
create or replace function public.class_task_due_at(target_class_task_id uuid)
returns timestamptz
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  task_row public.class_tasks;
  class_row public.classes;
  rule_row public.curriculum_deadline_rules;
  total_sessions integer;
  base_day date;
begin
  select * into task_row from public.class_tasks where id = target_class_task_id;
  if not found or task_row.source = 'student_extra' then return null; end if;
  if task_row.submit_due_at is not null then return task_row.submit_due_at; end if;

  select * into class_row from public.classes where class_id = task_row.class_id;
  if not found then return null; end if;

  select * into rule_row from public.curriculum_deadline_rules r
  where r.curriculum_id = class_row.curriculum_id
    and r.task_kind in (task_row.task_kind, coalesce(task_row.task_data ->> 'type', task_row.task_kind))
  order by (r.task_kind = task_row.task_kind) desc
  limit 1;
  if not found then return null; end if;

  if rule_row.submit_due_at_course_end then
    select coalesce(c.session_count, 42) into total_sessions
    from public.curricula c where c.curriculum_id = class_row.curriculum_id;
    base_day := public.class_session_date(class_row.class_id, coalesce(total_sessions, 42));
    if base_day is null then return null; end if;
    return (base_day + time '23:59') at time zone 'Asia/Ho_Chi_Minh';
  end if;

  base_day := public.class_session_date(class_row.class_id, task_row.session_number);
  if base_day is null then return null; end if;
  return ((base_day + coalesce(rule_row.submit_deadline_days, 0)) + time '23:59')
         at time zone 'Asia/Ho_Chi_Minh';
end;
$$;

grant execute on function public.class_task_due_at(uuid) to authenticated;

-- Ai đang ghi? Học viên = đã đăng nhập, không phải nhân viên, và không phải lệnh nội bộ của máy chủ.
create or replace function public.is_learner_write()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null
     and not public.is_staff()
     and coalesce(current_setting('ipu.trusted_submission_write', true), '') <> 'on';
$$;

-- Trạng thái khi nộp lúc `at_time`: trễ nếu sau hạn, còn lại là đúng hạn (không có hạn = đúng hạn).
create or replace function public.submission_status_at(target_class_task_id uuid, at_time timestamptz)
returns public.submission_status
language sql
stable
security definer
set search_path = public
as $$
  select case
    when public.class_task_due_at(target_class_task_id) is not null
     and at_time > public.class_task_due_at(target_class_task_id) then 'late'::public.submission_status
    else 'submitted'::public.submission_status
  end;
$$;

-- 3) Bảo vệ submissions khi HV ghi -----------------------------------------------------
create or replace function public.protect_learner_submission_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  wants_self_complete boolean;
  needs_marking boolean;
begin
  if not public.is_learner_write() then return new; end if;

  if tg_op = 'UPDATE' then
    if new.class_task_id is distinct from old.class_task_id or new.student_id is distinct from old.student_id then
      raise exception 'Không thể chuyển bài làm sang bài hoặc học viên khác.' using errcode = '42501';
    end if;
    if new.locked_at is distinct from old.locked_at or new.locked_by is distinct from old.locked_by then
      raise exception 'Chỉ giáo viên mới khoá hoặc mở khoá bài để chấm.' using errcode = '42501';
    end if;
    wants_self_complete := old.self_completed_at is null and new.self_completed_at is not null;
    new.status := old.status;
    new.submitted_at := old.submitted_at;
    new.latest_version_number := old.latest_version_number;
    new.self_completed_at := old.self_completed_at;
  else
    wants_self_complete := new.self_completed_at is not null;
    new.status := 'missing';
    new.submitted_at := null;
    new.latest_version_number := 0;
    new.locked_at := null;
    new.locked_by := null;
    new.self_completed_at := null;
  end if;

  if wants_self_complete then
    select t.requires_teacher_marking into needs_marking from public.class_tasks t where t.id = new.class_task_id;
    if not coalesce(needs_marking, true) then
      new.self_completed_at := now();
      new.submitted_at := now();
      new.status := public.submission_status_at(new.class_task_id, now());
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists submissions_protect_learner_write on public.submissions;
create trigger submissions_protect_learner_write
before insert or update on public.submissions
for each row execute function public.protect_learner_submission_write();

-- 4a) Giờ nộp phiên bản = giờ máy chủ khi HV nộp --------------------------------------
create or replace function public.stamp_learner_submission_version()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.is_learner_write() then
    new.submitted_at := now();
    new.created_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists submission_versions_stamp_learner on public.submission_versions;
create trigger submission_versions_stamp_learner
before insert on public.submission_versions
for each row execute function public.stamp_learner_submission_version();

-- 4b) Sau mỗi phiên bản mới: máy chủ ghi trạng thái của bài ------------------------------
create or replace function public.apply_submission_version_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  task_id uuid;
begin
  if new.submitted_at is null then return null; end if;
  select s.class_task_id into task_id from public.submissions s where s.id = new.submission_id;
  perform set_config('ipu.trusted_submission_write', 'on', true);
  update public.submissions s
     set status = public.submission_status_at(task_id, new.submitted_at),
         submitted_at = new.submitted_at,
         latest_version_number = greatest(s.latest_version_number, new.version_number)
   where s.id = new.submission_id;
  perform set_config('ipu.trusted_submission_write', '', true);
  return null;
end;
$$;

drop trigger if exists submission_versions_apply_status on public.submission_versions;
create trigger submission_versions_apply_status
after insert on public.submission_versions
for each row execute function public.apply_submission_version_status();

-- 5) Xoá phiên bản: hàm cũ (IPU 43 bản sửa) tự tính lại trạng thái. Cho phép bước ghi đó
--    (đánh dấu là lệnh nội bộ) và dùng cùng quy tắc hạn nộp ở trên. Phần còn lại giữ nguyên.
create or replace function public.delete_submission_version(p_version_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  target_submission_id uuid;
  target_student_id text;
  target_class_task_id uuid;
  target_locked_at timestamptz;
  remaining_version integer;
  remaining_submitted_at timestamptz;
  due_at timestamptz;
  remaining_count integer;
  has_draft boolean;
begin
  -- Lock only the parent workspace. submission_versions intentionally has no
  -- UPDATE policy; locking that row would make SELECT FOR UPDATE hide it under RLS.
  select s.id, s.student_id, s.class_task_id, s.locked_at
    into target_submission_id, target_student_id, target_class_task_id, target_locked_at
  from public.submissions s
  join public.submission_versions v on v.submission_id = s.id
  where v.id = p_version_id
  for update of s;

  if not found then
    raise exception 'Không tìm thấy Version bài nộp hoặc bạn không có quyền truy cập.';
  end if;

  if public.has_ipu_role('teacher') then
    if not public.can_access_student(target_student_id) then
      raise exception 'Bạn không có quyền xóa bài nộp của học viên này.';
    end if;
  elsif public.has_ipu_role('student') then
    if target_locked_at is not null or not exists (
      select 1 from public.students st
      where st.student_id = target_student_id and st.account_id = auth.uid()
    ) then
      raise exception 'Bạn chỉ có thể xóa Version của mình khi bài chưa bị khóa chấm.';
    end if;
  else
    raise exception 'Vai trò hiện tại không được phép xóa Version bài nộp.';
  end if;

  if exists (
    select 1 from public.feedback f
    where f.submission_version_id = p_version_id
  ) then
    raise exception 'Version này đã có feedback; không thể xóa để bảo vệ nhận xét đã lưu.';
  end if;

  delete from public.submission_versions where id = p_version_id;

  select max(v.version_number), max(v.submitted_at), count(*)::integer
    into remaining_version, remaining_submitted_at, remaining_count
  from public.submission_versions v
  where v.submission_id = target_submission_id;

  -- IPU 57: same deadline rule as everywhere else (explicit deadline or curriculum rule + class schedule).
  due_at := public.class_task_due_at(target_class_task_id);

  select (
    nullif(btrim(coalesce(s.draft_content_html, '')), '') is not null
    or nullif(btrim(coalesce(s.draft_video_url, '')), '') is not null
    or nullif(btrim(coalesce(s.draft_link_url, '')), '') is not null
  ) into has_draft
  from public.submissions s where s.id = target_submission_id;

  -- IPU 57: this status recalculation is the server's own write, not the learner's.
  perform set_config('ipu.trusted_submission_write', 'on', true);
  update public.submissions s
  set latest_version_number = coalesce(remaining_version, 0),
      submitted_at = remaining_submitted_at,
      status = case
        when remaining_version is not null and due_at is not null and remaining_submitted_at > due_at then 'late'::public.submission_status
        when remaining_version is not null then 'submitted'::public.submission_status
        when coalesce(has_draft, false) then 'draft'::public.submission_status
        else 'missing'::public.submission_status
      end
  where s.id = target_submission_id;
  perform set_config('ipu.trusted_submission_write', '', true);

  return jsonb_build_object(
    'submission_id', target_submission_id,
    'remaining_count', coalesce(remaining_count, 0),
    'latest_version_number', coalesce(remaining_version, 0)
  );
exception
  when foreign_key_violation then
    raise exception 'Version này đang có feedback nháp của Giáo viên. Hãy xử lý nháp trước khi xóa.';
end;
$$;

-- Các hàm trigger không cần gọi trực tiếp từ trình duyệt.
revoke all on function public.protect_learner_submission_write() from public, anon, authenticated;
revoke all on function public.stamp_learner_submission_version() from public, anon, authenticated;
revoke all on function public.apply_submission_version_status() from public, anon, authenticated;
