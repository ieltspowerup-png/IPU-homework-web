-- Track that a Writing Task 1/2 Google Docs submission was graded externally.
-- This is intentionally separate from public.feedback: no IPU feedback is published.
create table if not exists public.external_submission_reviews (
  submission_version_id uuid primary key
    references public.submission_versions(id) on delete cascade,
  teacher_account_id uuid not null
    references public.accounts(id) on delete cascade,
  reviewed_at timestamptz not null default now()
);

alter table public.external_submission_reviews enable row level security;
revoke all on public.external_submission_reviews from anon;
grant select, insert, update, delete on public.external_submission_reviews to authenticated;

drop policy if exists "external reviews: related people read" on public.external_submission_reviews;
create policy "external reviews: related people read"
on public.external_submission_reviews for select to authenticated
using (exists (
  select 1
  from public.submission_versions v
  join public.submissions s on s.id = v.submission_id
  join public.class_tasks t on t.id = s.class_task_id
  where v.id = external_submission_reviews.submission_version_id
    and t.task_kind in ('wt1', 'wt2')
    and v.metadata ->> 'submissionMethod' = 'google_docs'
    and public.can_access_student(s.student_id)
));

drop policy if exists "external reviews: staff creates for accessible students" on public.external_submission_reviews;
create policy "external reviews: staff creates for accessible students"
on public.external_submission_reviews for insert to authenticated
with check (
  public.is_staff()
  and teacher_account_id = auth.uid()
  and exists (
    select 1
    from public.submission_versions v
    join public.submissions s on s.id = v.submission_id
    join public.class_tasks t on t.id = s.class_task_id
    where v.id = external_submission_reviews.submission_version_id
      and t.task_kind in ('wt1', 'wt2')
      and v.metadata ->> 'submissionMethod' = 'google_docs'
      and public.can_access_student(s.student_id)
  )
);

drop policy if exists "external reviews: staff updates accessible students" on public.external_submission_reviews;
create policy "external reviews: staff updates accessible students"
on public.external_submission_reviews for update to authenticated
using (
  public.is_staff()
  and exists (
    select 1
    from public.submission_versions v
    join public.submissions s on s.id = v.submission_id
    join public.class_tasks t on t.id = s.class_task_id
    where v.id = external_submission_reviews.submission_version_id
      and t.task_kind in ('wt1', 'wt2')
      and v.metadata ->> 'submissionMethod' = 'google_docs'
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
    join public.class_tasks t on t.id = s.class_task_id
    where v.id = external_submission_reviews.submission_version_id
      and t.task_kind in ('wt1', 'wt2')
      and v.metadata ->> 'submissionMethod' = 'google_docs'
      and public.can_access_student(s.student_id)
  )
);

drop policy if exists "external reviews: staff deletes for accessible students" on public.external_submission_reviews;
create policy "external reviews: staff deletes for accessible students"
on public.external_submission_reviews for delete to authenticated
using (
  public.is_staff()
  and exists (
    select 1
    from public.submission_versions v
    join public.submissions s on s.id = v.submission_id
    join public.class_tasks t on t.id = s.class_task_id
    where v.id = external_submission_reviews.submission_version_id
      and t.task_kind in ('wt1', 'wt2')
      and v.metadata ->> 'submissionMethod' = 'google_docs'
      and public.can_access_student(s.student_id)
  )
);

notify pgrst, 'reload schema';
