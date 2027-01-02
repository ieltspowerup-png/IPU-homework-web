-- A teacher's feedback is attached to a submission_version, not to a locked
-- workspace.  Learners may therefore draft and submit a later version after
-- an earlier version has been marked.

drop policy if exists "submissions: student updates own before lock" on public.submissions;
create policy "submissions: student updates own"
on public.submissions for update to authenticated
using (exists (
  select 1 from public.students
  where student_id = submissions.student_id and account_id = auth.uid()
))
with check (exists (
  select 1 from public.students
  where student_id = submissions.student_id and account_id = auth.uid()
));

drop policy if exists "versions: owner adds before lock" on public.submission_versions;
create policy "versions: owner adds new version"
on public.submission_versions for insert to authenticated
with check (exists (
  select 1 from public.submissions s
  join public.students st on st.student_id = s.student_id
  where s.id = submission_versions.submission_id and st.account_id = auth.uid()
));
