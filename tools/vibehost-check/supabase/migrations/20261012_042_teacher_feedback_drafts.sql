-- Store unpublished teacher feedback per submission Version and teacher.
-- Drafts remain separate from public feedback so learners cannot see unfinished work.
create table if not exists public.teacher_feedback_drafts (
  submission_version_id uuid not null references public.submission_versions(id) on delete cascade,
  teacher_account_id uuid not null references public.accounts(id) on delete cascade,
  content_html text not null default '',
  criteria text[] not null default '{}',
  comments jsonb not null default '[]'::jsonb check (jsonb_typeof(comments) = 'array'),
  updated_at timestamptz not null default now(),
  primary key (submission_version_id, teacher_account_id)
);

create index if not exists teacher_feedback_drafts_teacher_updated_idx
  on public.teacher_feedback_drafts (teacher_account_id, updated_at desc);

alter table public.teacher_feedback_drafts enable row level security;

drop policy if exists "feedback drafts: staff manages accessible versions" on public.teacher_feedback_drafts;
create policy "feedback drafts: staff manages accessible versions"
on public.teacher_feedback_drafts for all to authenticated
using (
  public.is_staff()
  and teacher_account_id = auth.uid()
  and exists (
    select 1
    from public.submission_versions v
    join public.submissions s on s.id = v.submission_id
    where v.id = teacher_feedback_drafts.submission_version_id
      and public.can_access_student(s.student_id)
  )
)
with check (
  public.is_staff()
  and teacher_account_id = auth.uid()
  and exists (
    select 1
    from public.submission_versions v
    join public.submissions s on s.id = v.submission_id
    where v.id = teacher_feedback_drafts.submission_version_id
      and public.can_access_student(s.student_id)
  )
);

notify pgrst, 'reload schema';
