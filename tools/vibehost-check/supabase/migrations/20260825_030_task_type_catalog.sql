-- QUERY TITLE: IPU 30 — Danh mục loại bài tập dùng chung
-- PURPOSE: Một nguồn chuẩn cho tên hiển thị, mã loại task và giao diện nộp bài.
-- RUN: Chạy một lần sau IPU 01–29.

create table if not exists public.task_type_catalog (
  task_kind text primary key,
  label text not null,
  base_task_kind text not null,
  submission_mode text not null,
  default_requires_teacher_marking boolean not null default false,
  teacher_class_only boolean not null default false,
  active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (task_kind ~ '^[a-z][a-z0-9_]{1,63}$')
);

create trigger task_type_catalog_set_updated_at
before update on public.task_type_catalog
for each row execute function public.set_updated_at();

alter table public.task_type_catalog enable row level security;

create policy "task type catalog: signed-in users read"
on public.task_type_catalog for select to authenticated using (true);

create policy "task type catalog: academic manages"
on public.task_type_catalog for all to authenticated
using (public.has_ipu_role('academic') or public.has_ipu_role('superintendent'))
with check (public.has_ipu_role('academic') or public.has_ipu_role('superintendent'));

insert into public.task_type_catalog
  (task_kind, label, base_task_kind, submission_mode, default_requires_teacher_marking, teacher_class_only)
values
  ('folder', 'Tạo folder / nộp link', 'folder', 'folder_link', false, false),
  ('quizlet', 'Học từ vựng Quizlet', 'quizlet', 'quizlet_completion', false, false),
  ('personal', 'Personal Portrait', 'document', 'document', true, false),
  ('ksmm', 'Khắc Sâu Mãi Mãi', 'document', 'document', true, false),
  ('slides', 'Hoàn thành bài trong slide', 'document', 'document', true, false),
  ('speaking', 'Quay video Speaking', 'speaking', 'speaking_video', true, false),
  ('writing_practice', 'Writing luyện tập', 'writing', 'writing_practice', true, false),
  ('resource', 'Đọc / xem tài liệu', 'resource', 'resource_completion', false, false),
  ('wt1', 'Writing Task 1', 'wt1', 'writing_task_1', true, false),
  ('wt2', 'Writing Task 2', 'wt2', 'writing_task_2', true, false),
  ('rl', 'Luyện Reading – Listening', 'rl', 'rl_score', false, false),
  ('final_writing', 'Thi cuối khóa Writing', 'wt2', 'writing_task_2', true, false),
  ('final_speaking', 'Thi cuối khóa Speaking', 'speaking', 'speaking_video', true, false),
  ('teacher_extra', 'Task do GV tại lớp giao riêng', 'document', 'document', false, true)
on conflict (task_kind) do update set
  label = excluded.label,
  base_task_kind = excluded.base_task_kind,
  submission_mode = excluded.submission_mode,
  default_requires_teacher_marking = excluded.default_requires_teacher_marking,
  teacher_class_only = excluded.teacher_class_only,
  active = true;

-- Normalize values that are unambiguous.  The remaining generic `document`
-- rows stay untouched so Team Aca can classify them deliberately by content.
update public.curriculum_tasks
set task_kind = case lower(trim(task_kind))
  when 'writing task 1' then 'wt1'
  when 'writing_task_1' then 'wt1'
  when 'writing task 2' then 'wt2'
  when 'writing_task_2' then 'wt2'
  when 'folder_link' then 'folder'
  when 'quizlet_completion' then 'quizlet'
  when 'speaking_video' then 'speaking'
  when 'reading_listening_score' then 'rl'
  when 'final_writing' then 'final_writing'
  when 'final_speaking' then 'final_speaking'
  else task_kind
end
where lower(trim(task_kind)) in (
  'writing task 1','writing_task_1','writing task 2','writing_task_2',
  'folder_link','quizlet_completion','speaking_video','reading_listening_score',
  'final_writing','final_speaking'
);

update public.class_tasks
set task_kind = case lower(trim(task_kind))
  when 'writing task 1' then 'wt1'
  when 'writing_task_1' then 'wt1'
  when 'writing task 2' then 'wt2'
  when 'writing_task_2' then 'wt2'
  when 'folder_link' then 'folder'
  when 'quizlet_completion' then 'quizlet'
  when 'speaking_video' then 'speaking'
  when 'reading_listening_score' then 'rl'
  when 'final_writing' then 'final_writing'
  when 'final_speaking' then 'final_speaking'
  else task_kind
end
where lower(trim(task_kind)) in (
  'writing task 1','writing_task_1','writing task 2','writing_task_2',
  'folder_link','quizlet_completion','speaking_video','reading_listening_score',
  'final_writing','final_speaking'
);
