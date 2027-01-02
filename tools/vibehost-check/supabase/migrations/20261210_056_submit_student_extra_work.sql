-- QUERY TITLE: IPU 56 — Gửi bài nộp thêm trong một bước
-- PURPOSE: Trước đây web gửi bài nộp thêm bằng hai lệnh riêng: create_student_extra_task (tạo bài)
--          rồi ghi submissions + submission_versions (nộp bài). Nếu lệnh thứ hai lỗi (mạng, link
--          sai…), bài đã tạo vẫn nằm lại trong hòm thư của HV mà không có bài nộp ("task mồ côi").
--          Hàm submit_student_extra_work làm cả ba việc trong MỘT giao dịch: lỗi ở bất kỳ bước nào
--          thì không có gì được lưu.
--            • Kiểm tra giống create_student_extra_task: đã đăng nhập, đúng loại bài, tên 1–160 ký tự,
--              HV đang học (trial/official) trong lớp.
--            • Writing (wt1/wt2) bắt buộc có link; Speaking bắt buộc có link video.
--              Định dạng link do trigger của IPU 54 kiểm tra (nếu đã chạy IPU 54).
--            • Bài nộp thêm không có hạn nộp, nên trạng thái luôn là 'submitted' (giống web hiện tại).
-- RUN: Chạy một lần sau IPU 40, chọn Without RLS. Có thể chạy lại an toàn. Không đổi dữ liệu cũ.
--      Web tự dùng hàm này nếu có; nếu chưa chạy migration, web vẫn gửi theo cách cũ (hai bước).
-- DEPENDS ON: IPU 04 (cột draft_* / metadata), IPU 40 (bài nộp thêm). Nên chạy IPU 54 trước.
-- ROLLBACK: supabase/scripts/rollback_056_submit_student_extra_work.sql

create or replace function public.submit_student_extra_work(
  requested_class_id text,
  requested_task_type text,
  requested_title text,
  requested_link_url text default null,
  requested_video_url text default null,
  requested_metadata jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  learner_id text;
  link_url text := nullif(btrim(requested_link_url), '');
  video_url text := nullif(btrim(requested_video_url), '');
  submitted_time timestamptz := now();
  created_task public.class_tasks;
  created_submission public.submissions;
  created_version public.submission_versions;
begin
  if auth.uid() is null then
    raise exception 'Vui lòng đăng nhập lại.';
  end if;
  if requested_task_type not in ('wt1', 'wt2', 'speaking') then
    raise exception 'Loại bài nộp thêm không hợp lệ.';
  end if;
  if nullif(btrim(requested_title), '') is null or length(btrim(requested_title)) > 160 then
    raise exception 'Tên bài cần có từ 1 đến 160 ký tự.';
  end if;
  if requested_task_type in ('wt1', 'wt2') and link_url is null then
    raise exception 'Hãy dán link Google Docs của bài làm.';
  end if;
  if requested_task_type = 'speaking' and video_url is null then
    raise exception 'Hãy dán link video Speaking của bạn.';
  end if;

  select s.student_id into learner_id
  from public.students s
  join public.enrollments e on e.student_id = s.student_id
  where s.account_id = auth.uid()
    and e.class_id = requested_class_id
    and e.status in ('trial', 'official')
  order by s.student_id
  limit 1;

  if learner_id is null then
    raise exception 'Tài khoản này chưa được ghi danh đang học trong lớp đã chọn.';
  end if;

  -- Same task row as create_student_extra_task (IPU 40).
  insert into public.class_tasks (
    class_id, task_code, session_number, source, owner_student_id,
    title, short_title, task_kind, instructions_html,
    minimum_words, requires_teacher_marking, commitment_eligible,
    submit_due_at, mark_due_at, task_data, updated_by
  ) values (
    requested_class_id, 'extra-' || replace(gen_random_uuid()::text, '-', ''), 1,
    'student_extra', learner_id, btrim(requested_title), btrim(requested_title),
    requested_task_type, '',
    case requested_task_type when 'wt1' then 150 when 'wt2' then 250 else null end,
    true, false, null, null,
    jsonb_build_object('taskKind', requested_task_type, 'type', requested_task_type, 'isExtraInbox', true),
    auth.uid()
  ) returning * into created_task;

  insert into public.submissions (
    class_task_id, student_id, status, submitted_at, last_edited_at, latest_version_number,
    draft_content_html, draft_video_url, draft_link_url, draft_elapsed_seconds, draft_metadata
  ) values (
    created_task.id, learner_id, 'submitted', submitted_time, submitted_time, 1,
    null, video_url, link_url, 0, coalesce(requested_metadata, '{}'::jsonb)
  ) returning * into created_submission;

  insert into public.submission_versions (
    submission_id, version_number, content_html, submitted_video_url, submitted_link_url,
    elapsed_seconds, duration_seconds, submitted_at, metadata
  ) values (
    created_submission.id, 1, null, video_url, link_url,
    0, 0, submitted_time, coalesce(requested_metadata, '{}'::jsonb)
  ) returning * into created_version;

  -- Read the row again: from IPU 57 on, the server sets status and version
  -- count itself when a version is added.
  select * into created_submission from public.submissions where id = created_submission.id;

  return jsonb_build_object(
    'task', to_jsonb(created_task),
    'submission', to_jsonb(created_submission),
    'version', to_jsonb(created_version)
  );
end;
$$;

revoke all on function public.submit_student_extra_work(text, text, text, text, text, jsonb) from public;
grant execute on function public.submit_student_extra_work(text, text, text, text, text, jsonb) to authenticated;
