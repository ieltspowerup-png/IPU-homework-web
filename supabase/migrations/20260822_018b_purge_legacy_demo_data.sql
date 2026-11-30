-- QUERY TITLE: IPU 18B — Xoá dữ liệu vận hành demo
-- Chạy đúng file này trong Supabase SQL Editor > Without RLS.
-- Không có BEGIN, bảng tạm hay DO block.
-- Giữ nguyên hai giáo án chính thức Write Speak 6.0 và Pre Write–Speak 5.0.

-- Bài nộp và feedback của học viên/lớp demo.
delete from public.feedback_focus_criteria where feedback_id in (
  select f.id from public.feedback f join public.submissions s on s.id = f.submission_id
  where s.student_id ~ '^HV-(00[1-9]|0[12][0-9]|03[0-4])$'
     or s.class_task_id in (select id from public.class_tasks where class_id in ('class-ws-k10','class-ws-k12','class-ws-k13','class-ws-k14','class-ws-k15'))
);
delete from public.feedback_comments where feedback_id in (
  select f.id from public.feedback f join public.submissions s on s.id = f.submission_id
  where s.student_id ~ '^HV-(00[1-9]|0[12][0-9]|03[0-4])$'
     or s.class_task_id in (select id from public.class_tasks where class_id in ('class-ws-k10','class-ws-k12','class-ws-k13','class-ws-k14','class-ws-k15'))
);
delete from public.feedback where submission_id in (
  select id from public.submissions
  where student_id ~ '^HV-(00[1-9]|0[12][0-9]|03[0-4])$'
     or class_task_id in (select id from public.class_tasks where class_id in ('class-ws-k10','class-ws-k12','class-ws-k13','class-ws-k14','class-ws-k15'))
);
delete from public.submission_versions where submission_id in (
  select id from public.submissions
  where student_id ~ '^HV-(00[1-9]|0[12][0-9]|03[0-4])$'
     or class_task_id in (select id from public.class_tasks where class_id in ('class-ws-k10','class-ws-k12','class-ws-k13','class-ws-k14','class-ws-k15'))
);
delete from public.submissions where student_id ~ '^HV-(00[1-9]|0[12][0-9]|03[0-4])$'
  or class_task_id in (select id from public.class_tasks where class_id in ('class-ws-k10','class-ws-k12','class-ws-k13','class-ws-k14','class-ws-k15'));

-- Hồ sơ nghiệp vụ demo.
delete from public.exam_assignments where student_id ~ '^HV-(00[1-9]|0[12][0-9]|03[0-4])$'
  or class_task_id in (select id from public.class_tasks where class_id in ('class-ws-k10','class-ws-k12','class-ws-k13','class-ws-k14','class-ws-k15'));
delete from public.student_certificate_preferences where student_id ~ '^HV-(00[1-9]|0[12][0-9]|03[0-4])$';
delete from public.course_scores where student_id ~ '^HV-(00[1-9]|0[12][0-9]|03[0-4])$'
  or class_id in ('class-ws-k10','class-ws-k12','class-ws-k13','class-ws-k14','class-ws-k15');
delete from public.real_exam_attempts where student_id ~ '^HV-(00[1-9]|0[12][0-9]|03[0-4])$';
delete from public.fee_payments where student_id ~ '^HV-(00[1-9]|0[12][0-9]|03[0-4])$'
  or class_id in ('class-ws-k10','class-ws-k12','class-ws-k13','class-ws-k14','class-ws-k15');
delete from public.student_exam_plans where student_id ~ '^HV-(00[1-9]|0[12][0-9]|03[0-4])$';
delete from public.teacher_student_handover_notes where student_id ~ '^HV-(00[1-9]|0[12][0-9]|03[0-4])$'
  or class_id in ('class-ws-k10','class-ws-k12','class-ws-k13','class-ws-k14','class-ws-k15');
delete from public.student_crm where student_id ~ '^HV-(00[1-9]|0[12][0-9]|03[0-4])$';
delete from public.student_class_history where student_id ~ '^HV-(00[1-9]|0[12][0-9]|03[0-4])$'
  or class_id in ('class-ws-k10','class-ws-k12','class-ws-k13','class-ws-k14','class-ws-k15');
delete from public.teacher_class_history where class_id in ('class-ws-k10','class-ws-k12','class-ws-k13','class-ws-k14','class-ws-k15');

-- Lớp demo và các liên kết của lớp.
delete from public.class_resource_shares where class_id in ('class-ws-k10','class-ws-k12','class-ws-k13','class-ws-k14','class-ws-k15');
delete from public.class_calendar_entries where class_id in ('class-ws-k10','class-ws-k12','class-ws-k13','class-ws-k14','class-ws-k15');
delete from public.class_advisor_access where class_id in ('class-ws-k10','class-ws-k12','class-ws-k13','class-ws-k14','class-ws-k15');
delete from public.curriculum_rollouts where class_id in ('class-ws-k10','class-ws-k12','class-ws-k13','class-ws-k14','class-ws-k15');
delete from public.enrollments where class_id in ('class-ws-k10','class-ws-k12','class-ws-k13','class-ws-k14','class-ws-k15')
  or student_id ~ '^HV-(00[1-9]|0[12][0-9]|03[0-4])$';
delete from public.class_tasks where class_id in ('class-ws-k10','class-ws-k12','class-ws-k13','class-ws-k14','class-ws-k15');
delete from public.classes where class_id in ('class-ws-k10','class-ws-k12','class-ws-k13','class-ws-k14','class-ws-k15');

-- Demo learner logins, then their student profiles. Staff accounts are not touched.
delete from auth.users where id in (
  select id from public.accounts
  where username ~ '^HV-(00[1-9]|0[12][0-9]|03[0-4])$'
     or lower(coalesce(email,'')) ~ '^hv-(00[1-9]|0[12][0-9]|03[0-4])@login\\.ipu\\.vn$'
);
delete from public.students where student_id ~ '^HV-(00[1-9]|0[12][0-9]|03[0-4])$';

-- Expected after this run: no HV-001…HV-034 and no class-ws-k10/k12/k13/k14/k15.
