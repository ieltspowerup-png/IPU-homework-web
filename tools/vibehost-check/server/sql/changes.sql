-- Báo thay đổi cho web (thay realtime của Supabase). Mỗi phạm vi có một số đếm; web hỏi định kỳ, số đổi thì đọc lại
-- dữ liệu qua RLS như thường. Không có nội dung dòng nào đi ra. Chạy sau migration, dưới role ipu_owner, lặp lại được.
--   staff        : nhân sự; tăng theo mọi thay đổi
--   shared       : phần chung học viên cũng đọc (giáo án, lớp, bài của lớp...)
--   s:<mã HV>    : riêng một học viên
create table if not exists ipu_server.changes (scope text primary key, version bigint not null default 0);
insert into ipu_server.changes (scope) values ('staff'), ('shared') on conflict do nothing;
grant select on ipu_server.changes to ipu_auth;

-- Trigger chạy lúc COMMIT (deferred): người hỏi chỉ thấy số mới khi dữ liệu đã đọc được, và khoá dòng đếm chỉ giữ
-- trong chốc lát. Dòng 'staff' luôn khoá đầu tiên nên hai giao dịch không kẹt nhau.
create or replace function ipu_server.note_change() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  now_row jsonb := to_jsonb(case when tg_op = 'DELETE' then old else new end);
  draft text[] := array['draft_content_html', 'draft_video_url', 'draft_link_url', 'draft_elapsed_seconds', 'draft_metadata', 'last_edited_at'];
  student text;
  parent uuid;
  target text;
  done text;
begin
  if current_setting('ipu.migrating', true) = 'on' then return null; end if; -- migrate.mjs tự báo sau khi xong
  if tg_op = 'UPDATE' and to_jsonb(old) = now_row then return null; end if;
  -- Tự lưu nháp mỗi 15 giây không đổi gì trên màn hình người khác.
  if tg_table_name = 'submissions' then
    if tg_op = 'UPDATE' and to_jsonb(old) - draft = now_row - draft then return null; end if;
    if tg_op = 'INSERT' and now_row ->> 'status' = 'missing' and now_row ->> 'submitted_at' is null then return null; end if;
  end if;

  -- Chỉ nhân sự cần biết.
  if tg_table_name in ('student_crm', 'fee_payments', 'teacher_student_handover_notes') then
    target := null;
  elsif now_row ? 'student_id' then
    target := 's:' || (now_row ->> 'student_id');
  elsif now_row ->> 'owner_student_id' is not null then
    target := 's:' || (now_row ->> 'owner_student_id');
  elsif now_row ?| array['submission_id', 'submission_version_id', 'feedback_id'] then
    parent := (now_row ->> 'submission_id')::uuid;
    if parent is null and now_row ? 'submission_version_id' then
      select v.submission_id into parent from public.submission_versions v where v.id = (now_row ->> 'submission_version_id')::uuid;
    end if;
    if parent is null and now_row ? 'feedback_id' then
      select f.submission_id into parent from public.feedback f where f.id = (now_row ->> 'feedback_id')::uuid;
    end if;
    select s.student_id into student from public.submissions s where s.id = parent;
    -- Không còn dòng cha nghĩa là đang xoá dây chuyền: chính dòng cha đã báo cho học viên.
    target := 's:' || student;
  else
    target := 'shared';
  end if;

  -- Mỗi phạm vi chỉ tăng một lần trong một giao dịch.
  foreach target in array array['staff', target] loop
    done := coalesce(current_setting('ipu.changed', true), '');
    if target is not null and position('|' || target || '|' in done) = 0 then
      insert into ipu_server.changes as c (scope, version) values (target, 1)
        on conflict (scope) do update set version = c.version + 1;
      perform set_config('ipu.changed', done || '|' || target || '|', true);
    end if;
  end loop;
  return null;
end;
$$;

-- Gắn vào mọi bảng public, kể cả bảng do migration sau này thêm. Chỉ gắn khi chưa có, để khởi động lại không phải khoá bảng.
-- Bỏ qua: sổ đếm đăng nhập, và nháp/mẫu nhận xét của giáo viên (tự lưu liên tục, không ai cần xem ngay).
do $$
declare
  name text;
begin
  for name in
    select c.relname from pg_class c
     where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
       and c.relname not in ('student_login_attempts', 'teacher_feedback_drafts', 'teacher_feedback_templates')
       and not exists (select 1 from pg_trigger g where g.tgrelid = c.oid and g.tgname = 'ipu_changes')
  loop
    execute format('create constraint trigger ipu_changes after insert or update or delete on public.%I
      deferrable initially deferred for each row execute function ipu_server.note_change()', name);
  end loop;
end $$;
