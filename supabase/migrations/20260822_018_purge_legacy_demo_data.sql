-- QUERY TITLE: IPU 18 — Xoá sạch dữ liệu demo cũ
-- PURPOSE: Xoá dữ liệu vận hành seed demo IPU 05: học viên, lớp, bài nộp,
-- feedback, CRM, điểm và lịch sử. Write Speak 6.0 và Pre Write–Speak 5.0
-- là giáo án chính thức nên được GIỮ NGUYÊN, kể cả revision và task.
-- RUN: Chạy MỘT LẦN trong Supabase SQL Editor, chọn Without RLS.
--
-- IMPORTANT: Không thể hoàn tác. Query chỉ nhắm các ID demo đã biết,
-- không có lệnh xoá cả bảng. Không dùng bảng tạm để tương thích tốt hơn
-- với SQL Editor của Supabase.

do $purge$
declare
  demo_students text[] := array(
    select 'HV-' || lpad(series::text, 3, '0')
    from generate_series(1, 34) as series
  );
  demo_classes text[] := array[
    'class-ws-k10', 'class-ws-k12', 'class-ws-k13',
    'class-ws-k14', 'class-ws-k15'
  ];
  demo_auth_accounts uuid[];
begin
  select coalesce(array_agg(a.id), '{}'::uuid[])
  into demo_auth_accounts
  from public.accounts a
  where a.username = any(demo_students)
     or lower(coalesce(a.email, '')) = any(
       array(select lower(student_id || '@login.ipu.vn') from unnest(demo_students) as student_id)
     );

  -- Leaf data: remove first to satisfy restrictive foreign-key relationships.
  delete from public.student_certificate_preferences where student_id = any(demo_students);

  delete from public.exam_assignments
  where student_id = any(demo_students)
     or class_task_id in (select id from public.class_tasks where class_id = any(demo_classes));

  delete from public.feedback_focus_criteria
  where feedback_id in (
    select f.id from public.feedback f
    join public.submissions s on s.id = f.submission_id
    where s.student_id = any(demo_students)
       or s.class_task_id in (select id from public.class_tasks where class_id = any(demo_classes))
  );

  delete from public.feedback_comments
  where feedback_id in (
    select f.id from public.feedback f
    join public.submissions s on s.id = f.submission_id
    where s.student_id = any(demo_students)
       or s.class_task_id in (select id from public.class_tasks where class_id = any(demo_classes))
  );

  delete from public.feedback
  where submission_id in (
    select s.id from public.submissions s
    where s.student_id = any(demo_students)
       or s.class_task_id in (select id from public.class_tasks where class_id = any(demo_classes))
  );

  delete from public.submission_versions
  where submission_id in (
    select s.id from public.submissions s
    where s.student_id = any(demo_students)
       or s.class_task_id in (select id from public.class_tasks where class_id = any(demo_classes))
  );

  delete from public.submissions
  where student_id = any(demo_students)
     or class_task_id in (select id from public.class_tasks where class_id = any(demo_classes));

  delete from public.course_scores
  where student_id = any(demo_students) or class_id = any(demo_classes);
  delete from public.real_exam_attempts where student_id = any(demo_students);
  delete from public.fee_payments where student_id = any(demo_students) or class_id = any(demo_classes);
  delete from public.student_exam_plans where student_id = any(demo_students);
  delete from public.teacher_student_handover_notes where student_id = any(demo_students) or class_id = any(demo_classes);
  delete from public.student_crm where student_id = any(demo_students);
  delete from public.student_class_history where student_id = any(demo_students) or class_id = any(demo_classes);
  delete from public.teacher_class_history where class_id = any(demo_classes);
  delete from public.class_resource_shares where class_id = any(demo_classes);
  delete from public.class_calendar_entries where class_id = any(demo_classes);
  delete from public.class_advisor_access where class_id = any(demo_classes);
  delete from public.curriculum_rollouts where class_id = any(demo_classes);
  delete from public.enrollments where class_id = any(demo_classes) or student_id = any(demo_students);
  delete from public.class_tasks where class_id = any(demo_classes);
  delete from public.classes where class_id = any(demo_classes);
  delete from public.students where student_id = any(demo_students);

  -- Remove only test learner accounts that match the legacy HV-001…HV-034 set.
  delete from public.account_roles where account_id = any(demo_auth_accounts);
  delete from public.accounts where id = any(demo_auth_accounts);
  delete from auth.users where id = any(demo_auth_accounts);
end
$purge$;

-- Storage files are not touched here. Delete old files only through Supabase
-- Storage after checking that no official task currently references them.
