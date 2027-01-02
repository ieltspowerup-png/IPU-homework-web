-- Persistent visual-priority flag for learners who require extra care.
alter table public.students
  add column if not exists needs_special_attention boolean not null default false;

comment on column public.students.needs_special_attention is
  'True when teachers and advisors should see this learner highlighted while marking submissions.';
