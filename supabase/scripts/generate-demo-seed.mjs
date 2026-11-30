/*
 * Creates a reviewable SQL seed from the approved demo source.
 * It reads only the static seed declarations before createPrototype(), so it
 * never reads a browser's localStorage or a learner's personal data.
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const siteRoot = path.resolve(here, '..', '..');
const sourcePath = path.join(siteRoot, 'public/app/src/prototype.js');
const outputPath = path.join(siteRoot, 'supabase/seeds/20260804_demo_data.sql');
const source = fs.readFileSync(sourcePath, 'utf8').split('export function createPrototype')[0];
const sandbox = { console };
vm.runInNewContext(`${source}\nglobalThis.__seed = { workbookTasks, preWriteSpeak50Tasks, readingListeningTasks, sessionNames, roster, demoClassRosters };`, sandbox);
const { workbookTasks, preWriteSpeak50Tasks, readingListeningTasks, sessionNames, roster, demoClassRosters } = sandbox.__seed;

const sql = value => value == null ? 'null' : `'${String(value).replaceAll("'", "''")}'`;
const bool = value => value ? 'true' : 'false';
const taskKindFor = task => {
  if (task.taskKind) return task.taskKind;
  const title = `${task.title || ''} ${task.instructions || ''}`.toLowerCase();
  if (title.includes('quizlet')) return 'quizlet';
  if (title.includes('folder')) return 'folder_link';
  if (title.includes('personal portrait') || title.includes('khắc sâu') || title.includes('slide')) return 'document';
  if (task.type === 'rl') return 'reading_listening_score';
  if (task.exam && task.type === 'speaking') return 'final_speaking';
  if (task.exam) return 'final_writing';
  if (task.type === 'wt1') return 'writing_task_1';
  if (task.type === 'wt2') return 'writing_task_2';
  if (task.type === 'speaking') return 'speaking_video';
  return task.type || 'resource_completion';
};
const markingFor = task => typeof task.requiresTeacherMarking === 'boolean'
  ? task.requiresTeacherMarking
  : /quay video|personal portrait|khắc sâu|trong slide|bài tập.*slide/i.test(`${task.title || ''} ${task.instructions || ''}`)
    || task.type === 'wt1' || task.type === 'wt2' || task.type === 'writing';
const statement = rows => rows.length ? `${rows.join(',\n')};\n` : '';

const curricula = [
  { id: 'write-speak-60', name: 'Write Speak 6.0', level: 'Write–Speak 6.0', sessions: 42, version: '1.0' },
  { id: 'pre-write-speak-50', name: 'Pre Write–Speak 5.0', level: 'Pre Writing–Speaking', sessions: 25, version: '1.0' },
];
const masterTasks = [
  ...workbookTasks.map(task => ({ ...task, curriculumId: 'write-speak-60' })),
  ...readingListeningTasks.map(task => ({ ...task, curriculumId: 'write-speak-60' })),
  ...preWriteSpeak50Tasks.map(task => ({ ...task, curriculumId: 'pre-write-speak-50' })),
];
const classRecords = [
  ['class-ws-k12', 'Write–Speak K12', '2026-07-06', '{1,3,5}', 'in_progress', 13, 'Thầy Trí', 'Mai Phương'],
  ['class-ws-k13', 'Write–Speak K13', '2026-07-07', '{2,4,6}', 'in_progress', 11, 'Cô Ngân', 'Mai Phương'],
  ['class-ws-k14', 'Write–Speak K14', '2026-07-08', '{1,3,5}', 'in_progress', 9, 'Thầy Cường', 'Mai Phương'],
  ['class-ws-k15', 'Write–Speak K15', '2026-08-03', '{2,4,6}', 'upcoming', 0, 'Thầy Thành', 'Mai Phương'],
  ['class-ws-k10', 'Write–Speak K10', '2026-02-16', '{1,3,5}', 'completed', 42, 'Thầy Trí', 'Mai Phương'],
];
const demoStatuses = {
  'HV-001': { 's4-video1': 'submitted', 'wt2-tech': 'late', 'teacher-extra-overview': 'submitted', 'teacher-extra-speaking': 'submitted' },
  'HV-002': { 's4-video1': 'late', 'wt1-city': 'submitted', 'teacher-extra-speaking': 'late' },
  'HV-003': { 'wt2-tech': 'submitted', 'wt1-city': 'late', 'teacher-extra-overview': 'submitted' },
  'HV-004': { 's4-video1': 'submitted', 'wt2-tech': 'late' },
  'HV-005': { 's4-video1': 'submitted', 'wt1-city': 'submitted' },
  'HV-006': { 's4-video1': 'late', 'wt2-tech': 'late' },
  'HV-007': { 's4-video1': 'submitted', 'wt1-city': 'submitted', 'wt2-tech': 'submitted' },
  'HV-008': { 's4-video1': 'submitted', 'teacher-extra-speaking': 'late' },
  'HV-009': { 'wt1-city': 'late', 'teacher-extra-overview': 'submitted' },
  'HV-010': { 's4-video1': 'submitted', 'wt2-tech': 'submitted' },
};
const allStudents = [...new Map(Object.values(demoClassRosters).flat().map(student => [student.id, student])).values()];

const lines = [
  '-- QUERY TITLE: IPU 05 — Nạp dữ liệu demo chuẩn',
  '-- PURPOSE: Nạp/cập nhật giáo án, lớp, học viên, task, CRM và dữ liệu mẫu v3.',
  '-- RUN: Có thể chạy lại an toàn sau IPU 04.',
  '-- Generated from the approved IPU demo. Review before running.',
  'begin;',
  '',
  'insert into public.curricula (curriculum_id, name, level_name, session_count, active) values',
  statement(curricula.map(item => `(${sql(item.id)}, ${sql(item.name)}, ${sql(item.level)}, ${item.sessions}, true)`)).replace(/;\n$/, ' on conflict (curriculum_id) do update set name = excluded.name, level_name = excluded.level_name, session_count = excluded.session_count, updated_at = now();\n'),
  'insert into public.curriculum_revisions (curriculum_id, version_label, status, change_note, published_at) values',
  statement(curricula.map(item => `(${sql(item.id)}, ${sql(item.version)}, 'published', 'Seed từ demo IPU đã chốt', now())`)).replace(/;\n$/, ' on conflict (curriculum_id, version_label) do update set status = excluded.status, change_note = excluded.change_note, published_at = excluded.published_at;\n'),
];

for (const curriculum of curricula) {
  const sessionRows = Array.from({ length: curriculum.sessions }, (_, index) => {
    const number = index + 1;
    const title = curriculum.id === 'write-speak-60' ? (sessionNames[number] || `Buổi ${number}`) : 'Chưa đặt tên buổi';
    return `((select id from public.curriculum_revisions where curriculum_id = ${sql(curriculum.id)} and version_label = '1.0'), ${number}, ${sql(title)})`;
  });
  lines.push('insert into public.curriculum_sessions (revision_id, session_number, title) values', statement(sessionRows).replace(/;\n$/, ' on conflict (revision_id, session_number) do update set title = excluded.title;\n'));
}

lines.push('insert into public.curriculum_tasks (revision_id, task_code, session_number, task_kind, title, short_title, instructions_html, resource_url, minimum_words, requires_teacher_marking, commitment_eligible, submit_deadline_days, mark_deadline_days, submit_due_at_course_end, mark_due_at_course_end, is_exam, task_data) values');
lines.push(statement(masterTasks.map(task => {
  const courseEnd = task.type === 'rl';
  const resource = task.resource?.url || task.video || null;
  const taskData = { type: task.type, taskKind: task.taskKind || null, video: task.video || null, examCodes: task.examCodes || null, pathwayOnly: Boolean(task.pathwayOnly) };
  return `((select id from public.curriculum_revisions where curriculum_id = ${sql(task.curriculumId)} and version_label = '1.0'), ${sql(task.id)}, ${task.session}, ${sql(taskKindFor(task))}, ${sql(task.title)}, ${sql(task.shortTitle || task.title)}, ${sql(task.instructions || task.title)}, ${sql(resource)}, ${task.minWords ?? (task.type === 'wt1' ? 150 : task.type === 'wt2' ? 250 : null)}, ${bool(markingFor(task))}, ${bool(task.commitmentEligible ?? true)}, ${courseEnd ? 'null' : '4'}, ${courseEnd ? 'null' : '11'}, ${bool(courseEnd)}, ${bool(courseEnd)}, ${bool(task.exam)}, ${sql(JSON.stringify(taskData))}::jsonb)`;
})).replace(/;\n$/, ' on conflict (revision_id, task_code) do update set title = excluded.title, short_title = excluded.short_title, instructions_html = excluded.instructions_html, resource_url = excluded.resource_url, minimum_words = excluded.minimum_words, requires_teacher_marking = excluded.requires_teacher_marking, commitment_eligible = excluded.commitment_eligible, task_data = excluded.task_data, updated_at = now();\n'));

lines.push('insert into public.classes (class_id, name, curriculum_id, curriculum_revision_id, starts_on, schedule_days, status, current_session, ends_on, learning_status, teacher_name_snapshot, advisor_name_snapshot) values');
lines.push(statement(classRecords.map(([id, name, startsOn, schedule, status, current, teacherName, advisorName]) => `(${sql(id)}, ${sql(name)}, 'write-speak-60', (select id from public.curriculum_revisions where curriculum_id = 'write-speak-60' and version_label = '1.0'), ${sql(startsOn)}, ${sql(schedule)}::smallint[], ${sql(status)}::public.class_status, ${current}, ${status === 'completed' ? "'2026-05-30'" : 'null'}, ${sql(status === 'completed' ? 'Đã kết thúc' : status === 'upcoming' ? 'Sắp khai giảng' : 'Đang học')}, ${sql(teacherName)}, ${sql(advisorName)})`)).replace(/;\n$/, ' on conflict (class_id) do update set name = excluded.name, status = excluded.status, current_session = excluded.current_session, learning_status = excluded.learning_status, teacher_name_snapshot = excluded.teacher_name_snapshot, advisor_name_snapshot = excluded.advisor_name_snapshot, updated_at = now();\n'));

lines.push('insert into public.students (student_id, full_name, email, phone, profile_status, notable_information, commitment_text) values');
lines.push(statement(allStudents.map((student, index) => `(${sql(student.id)}, ${sql(student.name)}, ${sql(`${student.id.toLowerCase()}@ipu.vn`)}, ${sql(`09${String(index + 1).padStart(2, '0')}345678`)}, 'Đang học', ${sql(student.id === 'HV-003' ? 'Cần được nhắc bài sớm; đang cân đối lịch làm việc.' : student.id === 'HV-004' ? 'Đã hẹn trao đổi riêng về tiến độ và cam kết.' : '')}, ${sql(student.id === 'HV-001' ? 'Cam kết đạt IELTS 5.0 khi kết thúc khóa.' : '')})`)).replace(/;\n$/, ' on conflict (student_id) do update set full_name = excluded.full_name, email = excluded.email, phone = excluded.phone, notable_information = excluded.notable_information, commitment_text = excluded.commitment_text, updated_at = now();\n'));

for (const [classId, classRoster] of Object.entries(demoClassRosters)) {
  lines.push('insert into public.enrollments (class_id, student_id, status, category, joined_at) values');
  lines.push(statement(classRoster.map((student, index) => `(${sql(classId)}, ${sql(student.id)}, 'official', ${sql(index % 4 === 0 ? 'learning_path' : 'single_course')}, now())`)).replace(/;\n$/, ' on conflict (class_id, student_id) do update set category = excluded.category, status = excluded.status;\n'));
}
lines.push("insert into public.enrollments (class_id, student_id, status, category, joined_at, left_at) values ('class-ws-k10', 'HV-001', 'completed', 'single_course', '2026-02-16', '2026-05-30') on conflict (class_id, student_id) do nothing;\n");

lines.push("insert into public.class_tasks (class_id, master_task_id, task_code, session_number, source, title, short_title, task_kind, instructions_html, resource_url, prompt_image_path, minimum_words, requires_teacher_marking, commitment_eligible, task_data)\nselect c.class_id, t.id, t.task_code, t.session_number, 'master', t.title, t.short_title, t.task_kind, t.instructions_html, t.resource_url, t.prompt_image_path, t.minimum_words, t.requires_teacher_marking, t.commitment_eligible, t.task_data\nfrom public.classes c join public.curriculum_tasks t on t.revision_id = c.curriculum_revision_id\nwhere c.class_id in ('class-ws-k12', 'class-ws-k13', 'class-ws-k14', 'class-ws-k15', 'class-ws-k10')\non conflict (class_id, task_code) do update set title = excluded.title, short_title = excluded.short_title, instructions_html = excluded.instructions_html, resource_url = excluded.resource_url, minimum_words = excluded.minimum_words, requires_teacher_marking = excluded.requires_teacher_marking, commitment_eligible = excluded.commitment_eligible, task_data = excluded.task_data, updated_at = now();\n");
lines.push("insert into public.class_tasks (class_id, task_code, session_number, source, title, short_title, task_kind, instructions_html, requires_teacher_marking, commitment_eligible) values\n('class-ws-k12', 'teacher-extra-overview', 13, 'teacher_extra', 'Luyện Overview bổ sung · bài giao thêm lớp K12', 'Luyện Overview', 'writing_task_1', 'Viết một đoạn Overview cho biểu đồ đã học trên lớp.', true, false),\n('class-ws-k12', 'teacher-extra-speaking', 13, 'teacher_extra', 'Video Speaking Part 2 · bài giao thêm lớp K12', 'Video Speaking Part 2', 'speaking_video', 'Nộp video Speaking bổ sung theo hướng dẫn của Giáo viên.', true, false)\non conflict (class_id, task_code) do update set title = excluded.title, instructions_html = excluded.instructions_html, updated_at = now();\n");

const submissionRows = Object.entries(demoStatuses).flatMap(([studentId, tasks]) => Object.entries(tasks).map(([taskCode, status]) => `(${sql(studentId)}, ${sql(taskCode)}, ${sql(status)})`));
lines.push('with demo_submission_status(student_id, task_code, status) as (values');
lines.push(`${submissionRows.join(',\n')}\n)\ninsert into public.submissions (class_task_id, student_id, status, submitted_at, last_edited_at, latest_version_number)\nselect task.id, seed.student_id, seed.status::public.submission_status, now() - interval '4 days', now() - interval '4 days', 1\nfrom demo_submission_status seed join public.class_tasks task on task.class_id = 'class-ws-k12' and task.task_code = seed.task_code\non conflict (class_task_id, student_id) do update set status = excluded.status, submitted_at = excluded.submitted_at, last_edited_at = excluded.last_edited_at, latest_version_number = excluded.latest_version_number;\n`);
lines.push("insert into public.feedback (submission_id, teacher_account_id, content_html, published_at)\nselect s.id, null, feedback.content_html, now() - interval '2 days'\nfrom (values\n('HV-001', 'wt2-tech', 'Bài viết có cấu trúc rõ ràng. Hãy chú ý đa dạng cấu trúc câu ở Body 2.'),\n('HV-001', 'teacher-extra-overview', 'Overview đã nêu được xu hướng chính. Hãy bổ sung một phép so sánh nổi bật.'),\n('HV-001', 'teacher-extra-speaking', 'Ý tưởng rõ ràng. Hãy nối ý mượt hơn và chú ý phát âm âm cuối.')\n) as feedback(student_id, task_code, content_html)\njoin public.class_tasks task on task.class_id = 'class-ws-k12' and task.task_code = feedback.task_code\njoin public.submissions s on s.class_task_id = task.id and s.student_id = feedback.student_id\non conflict (submission_id) do update set content_html = excluded.content_html, published_at = excluded.published_at, updated_at = now();\n");
lines.push("insert into public.course_scores (class_id, student_id, score_key, score) values\n('class-ws-k12','HV-001','S2',6.0),('class-ws-k12','HV-001','S3',6.5),('class-ws-k12','HV-001','W31',6.0),('class-ws-k12','HV-001','W32',6.5),('class-ws-k12','HV-001','L1',6.0),('class-ws-k12','HV-001','R1',6.5),\n('class-ws-k12','HV-002','S2',5.5),('class-ws-k12','HV-002','S3',6.0),('class-ws-k12','HV-002','W31',5.5),('class-ws-k12','HV-002','W32',6.0),\n('class-ws-k12','HV-003','S2',5.0),('class-ws-k12','HV-003','S3',5.5),('class-ws-k12','HV-003','W31',5.0),('class-ws-k12','HV-003','W32',5.5),('class-ws-k12','HV-003','L1',5.5),('class-ws-k12','HV-003','R1',5.5),\n('class-ws-k12','HV-004','S2',5.5),('class-ws-k12','HV-004','S3',5.5),('class-ws-k12','HV-004','W31',5.0),('class-ws-k12','HV-004','W32',5.0)\non conflict (class_id, student_id, score_key) do update set score = excluded.score, updated_at = now();\n");
lines.push("insert into public.real_exam_attempts (student_id, exam_date, listening, reading, writing, speaking)\nselect 'HV-001', '2026-05-24', 6.0, 6.5, 6.0, 6.0\nwhere not exists (select 1 from public.real_exam_attempts where student_id = 'HV-001' and exam_date = '2026-05-24' and listening = 6.0 and reading = 6.5 and writing = 6.0 and speaking = 6.0);\n");
lines.push("insert into public.student_crm (student_id, source, status, enrollment_intent, fee_total, fee_paid, next_fee_reminder_on, upsell_due_on, notes)\nselect s.student_id, case when s.student_id = 'HV-011' then 'TikTok' else 'Demo đã chốt' end, case when s.student_id = 'HV-011' then 'Đang tư vấn' else 'Đang học' end, case when s.student_id = 'HV-011' then 'lead' else 'official' end, 4800000, case when s.student_id in ('HV-001','HV-002') then 4800000 else 0 end, case when s.student_id = 'HV-003' then '2026-08-20'::date else null end, '2026-11-01'::date, case when s.student_id = 'HV-011' then 'Đã học thử, cần gọi lại sau buổi 3.' else '' end\nfrom public.students s\non conflict (student_id) do update set source = excluded.source, status = excluded.status, enrollment_intent = excluded.enrollment_intent, fee_total = excluded.fee_total, fee_paid = excluded.fee_paid, next_fee_reminder_on = excluded.next_fee_reminder_on, upsell_due_on = excluded.upsell_due_on, notes = excluded.notes, updated_at = now();\n");
lines.push("insert into public.fee_payments (student_id, class_id, amount, paid_on, note) values\n('HV-001', 'class-ws-k12', 4800000, '2026-07-05', 'Đã thanh toán đủ học phí demo'),\n('HV-002', 'class-ws-k12', 4800000, '2026-07-05', 'Đã thanh toán đủ học phí demo')\non conflict do nothing;\n");
lines.push("insert into public.student_class_history (student_id, class_id, curriculum_id, status, started_on, ended_on) values ('HV-001', 'class-ws-k10', 'write-speak-60', 'completed', '2026-02-16', '2026-05-30') on conflict (student_id, class_id) do nothing;\n");
lines.push("insert into public.teacher_class_history (teacher_name_snapshot, class_id, curriculum_id, status, started_on, ended_on) values ('Thầy Trí', 'class-ws-k10', 'write-speak-60', 'completed', '2026-02-16', '2026-05-30') on conflict (teacher_name_snapshot, class_id) do nothing;\n");
lines.push('commit;');

fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, `${lines.filter(Boolean).join('\n')}\n`);
console.log(`Created ${path.relative(siteRoot, outputPath)} with ${masterTasks.length} master tasks and ${allStudents.length} students.`);
