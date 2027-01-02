-- QUERY TITLE: IPU 03 — Đăng nhập & phân quyền
-- PURPOSE: Bật RLS và phân quyền theo role/từng lớp của IPU.
-- RUN: Chạy một lần sau IPU 01–02 và khi đã có tài khoản Auth đầu tiên.
-- IPU – IELTS Power Up
-- Authentication and authorization foundation.
-- Run after the core and history migrations. It grants no anonymous access.

create or replace function public.has_ipu_role(requested_role public.ipu_role)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.account_roles
    where account_id = auth.uid() and role = requested_role
  );
$$;

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.account_roles
    where account_id = auth.uid()
      and role in ('teacher', 'academic', 'advisor', 'superintendent')
  );
$$;

create or replace function public.can_access_class(requested_class_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    public.has_ipu_role('superintendent')
    or public.has_ipu_role('academic')
    or exists (
      select 1 from public.classes c
      where c.class_id = requested_class_id and c.teacher_account_id = auth.uid()
    )
    or exists (
      select 1 from public.classes c
      where c.class_id = requested_class_id and c.primary_advisor_account_id = auth.uid()
    )
    or exists (
      select 1 from public.class_advisor_access a
      where a.class_id = requested_class_id and a.advisor_account_id = auth.uid()
    )
    or exists (
      select 1
      from public.enrollments e
      join public.students s on s.student_id = e.student_id
      where e.class_id = requested_class_id and s.account_id = auth.uid()
        and e.status in ('trial', 'official', 'completed')
    );
$$;

create or replace function public.can_access_student(requested_student_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    exists (select 1 from public.students where student_id = requested_student_id and account_id = auth.uid())
    or public.has_ipu_role('superintendent')
    or public.has_ipu_role('academic')
    or exists (
      select 1 from public.enrollments e
      where e.student_id = requested_student_id and public.can_access_class(e.class_id)
    );
$$;

grant execute on function public.has_ipu_role(public.ipu_role) to authenticated;
grant execute on function public.is_staff() to authenticated;
grant execute on function public.can_access_class(text) to authenticated;
grant execute on function public.can_access_student(text) to authenticated;

create policy "accounts: user reads own, superintendent manages"
on public.accounts for select to authenticated
using (id = auth.uid() or public.has_ipu_role('superintendent'));
create policy "accounts: superintendent updates"
on public.accounts for update to authenticated
using (public.has_ipu_role('superintendent'))
with check (public.has_ipu_role('superintendent'));

create policy "roles: user reads own, superintendent manages"
on public.account_roles for select to authenticated
using (account_id = auth.uid() or public.has_ipu_role('superintendent'));

create policy "students: only related people"
on public.students for select to authenticated
using (public.can_access_student(student_id));
create policy "students: advisor or superintendent updates"
on public.students for update to authenticated
using (public.has_ipu_role('superintendent') or public.has_ipu_role('advisor'))
with check (public.has_ipu_role('superintendent') or public.has_ipu_role('advisor'));

create policy "curricula: signed-in users read"
on public.curricula for select to authenticated using (true);
create policy "curricula: academic manages"
on public.curricula for all to authenticated
using (public.has_ipu_role('academic') or public.has_ipu_role('superintendent'))
with check (public.has_ipu_role('academic') or public.has_ipu_role('superintendent'));
create policy "curriculum revisions: signed-in users read"
on public.curriculum_revisions for select to authenticated using (true);
create policy "curriculum sessions: signed-in users read"
on public.curriculum_sessions for select to authenticated using (true);
create policy "curriculum tasks: signed-in users read"
on public.curriculum_tasks for select to authenticated using (true);
create policy "exam papers: staff reads, students assigned only"
on public.exam_papers for select to authenticated
using (public.is_staff() or exists (
  select 1 from public.exam_assignments a
  join public.students s on s.student_id = a.student_id
  where a.exam_paper_id = exam_papers.id and s.account_id = auth.uid()
));

create policy "classes: related people read"
on public.classes for select to authenticated using (public.can_access_class(class_id));
create policy "classes: advisor or superintendent manages"
on public.classes for all to authenticated
using (public.has_ipu_role('advisor') or public.has_ipu_role('superintendent'))
with check (public.has_ipu_role('advisor') or public.has_ipu_role('superintendent'));
create policy "enrollments: related people read"
on public.enrollments for select to authenticated using (public.can_access_class(class_id));
create policy "enrollments: advisor or superintendent manages"
on public.enrollments for all to authenticated
using (public.has_ipu_role('advisor') or public.has_ipu_role('superintendent'))
with check (public.has_ipu_role('advisor') or public.has_ipu_role('superintendent'));
create policy "class tasks: related people read"
on public.class_tasks for select to authenticated using (public.can_access_class(class_id));
create policy "class tasks: academic or class teacher manages"
on public.class_tasks for all to authenticated
using (public.has_ipu_role('academic') or public.has_ipu_role('superintendent') or exists (
  select 1 from public.classes c where c.class_id = class_tasks.class_id and c.teacher_account_id = auth.uid()
))
with check (public.has_ipu_role('academic') or public.has_ipu_role('superintendent') or exists (
  select 1 from public.classes c where c.class_id = class_tasks.class_id and c.teacher_account_id = auth.uid()
));

create policy "submissions: owner and relevant staff read"
on public.submissions for select to authenticated using (public.can_access_student(student_id));
create policy "submissions: student creates own"
on public.submissions for insert to authenticated
with check (exists (select 1 from public.students where student_id = submissions.student_id and account_id = auth.uid()));
create policy "submissions: student updates own before lock"
on public.submissions for update to authenticated
using (exists (select 1 from public.students where student_id = submissions.student_id and account_id = auth.uid()) and locked_at is null)
with check (exists (select 1 from public.students where student_id = submissions.student_id and account_id = auth.uid()));
create policy "versions: owner and relevant staff read"
on public.submission_versions for select to authenticated using (exists (
  select 1 from public.submissions s where s.id = submission_versions.submission_id and public.can_access_student(s.student_id)
));
create policy "versions: owner adds before lock"
on public.submission_versions for insert to authenticated
with check (exists (
  select 1 from public.submissions s join public.students st on st.student_id = s.student_id
  where s.id = submission_versions.submission_id and st.account_id = auth.uid() and s.locked_at is null
));

create policy "feedback: owner and relevant staff read"
on public.feedback for select to authenticated using (exists (
  select 1 from public.submissions s where s.id = feedback.submission_id and public.can_access_student(s.student_id)
));
create policy "feedback: staff publishes"
on public.feedback for all to authenticated
using (public.is_staff()) with check (public.is_staff());
create policy "feedback comments: feedback readers read"
on public.feedback_comments for select to authenticated using (exists (
  select 1 from public.feedback f join public.submissions s on s.id = f.submission_id
  where f.id = feedback_comments.feedback_id and public.can_access_student(s.student_id)
));
create policy "feedback criteria: feedback readers read"
on public.feedback_focus_criteria for select to authenticated using (exists (
  select 1 from public.feedback f join public.submissions s on s.id = f.submission_id
  where f.id = feedback_focus_criteria.feedback_id and public.can_access_student(s.student_id)
));

create policy "scores: related people read"
on public.course_scores for select to authenticated using (public.can_access_student(student_id));
create policy "scores: staff updates"
on public.course_scores for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "real exams: related people read"
on public.real_exam_attempts for select to authenticated using (public.can_access_student(student_id));
create policy "real exams: advisor or superintendent records"
on public.real_exam_attempts for insert to authenticated with check (public.has_ipu_role('advisor') or public.has_ipu_role('superintendent'));

create policy "crm: advisor and superintendent only"
on public.student_crm for all to authenticated
using (public.has_ipu_role('advisor') or public.has_ipu_role('superintendent'))
with check (public.has_ipu_role('advisor') or public.has_ipu_role('superintendent'));
create policy "fee payments: advisor and superintendent only"
on public.fee_payments for all to authenticated
using (public.has_ipu_role('advisor') or public.has_ipu_role('superintendent'))
with check (public.has_ipu_role('advisor') or public.has_ipu_role('superintendent'));

create policy "documents: owner teacher only"
on public.teacher_document_folders for all to authenticated
using (teacher_account_id = auth.uid() or public.has_ipu_role('superintendent'))
with check (teacher_account_id = auth.uid() or public.has_ipu_role('superintendent'));
create policy "documents: folder owner only"
on public.teacher_documents for all to authenticated
using (exists (select 1 from public.teacher_document_folders f where f.id = teacher_documents.folder_id and f.teacher_account_id = auth.uid()))
with check (exists (select 1 from public.teacher_document_folders f where f.id = teacher_documents.folder_id and f.teacher_account_id = auth.uid()));
create policy "shared folders: related class users read"
on public.class_resource_shares for select to authenticated using (public.can_access_class(class_id));
create policy "certificate templates: signed-in users read"
on public.certificate_templates for select to authenticated using (true);
create policy "certificate templates: advisor or superintendent manages"
on public.certificate_templates for all to authenticated
using (public.has_ipu_role('advisor') or public.has_ipu_role('superintendent'))
with check (public.has_ipu_role('advisor') or public.has_ipu_role('superintendent'));

create policy "history: related people read"
on public.student_class_history for select to authenticated using (public.can_access_student(student_id));
create policy "teacher history: teacher or leadership reads"
on public.teacher_class_history for select to authenticated using (teacher_account_id = auth.uid() or public.has_ipu_role('academic') or public.has_ipu_role('superintendent'));
create policy "exam assignment: assigned student or staff reads"
on public.exam_assignments for select to authenticated using (public.is_staff() or exists (
  select 1 from public.students s where s.student_id = exam_assignments.student_id and s.account_id = auth.uid()
));
