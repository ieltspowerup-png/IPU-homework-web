-- QUERY TITLE: IPU 60 — GV đánh dấu "đã chấm" được cho mọi bài nộp bằng Google Docs
-- PURPOSE: IPU 46 chỉ cho lưu "đã chấm" với Writing Task 1/2. Từ 2026-12-04 HV nộp link Google Docs cho cả
--          Personal Portrait, Khắc Sâu Mãi Mãi, bài trong slide, Writing luyện tập, thi cuối khóa Writing…
--          nên GV bấm "đã chấm" ở các bài đó bị database từ chối và bài nằm mãi ở "chờ chấm".
--          Bỏ điều kiện loại bài; vẫn chỉ nhân viên có quyền với HV đó và chỉ bản nộp bằng Google Docs.
-- RUN: Chạy một lần trong SQL Editor. Chọn Without RLS. Có thể chạy lại an toàn. Không đổi dữ liệu.
-- DEPENDS ON: IPU 46, IPU 49.
-- ROLLBACK: supabase/scripts/rollback_060_external_reviews_all_docs_tasks.sql

drop policy if exists "external reviews: related people read" on public.external_submission_reviews;
create policy "external reviews: related people read"
on public.external_submission_reviews for select to authenticated
using (exists (
  select 1
  from public.submission_versions v
  join public.submissions s on s.id = v.submission_id
  where v.id = external_submission_reviews.submission_version_id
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
    where v.id = external_submission_reviews.submission_version_id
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
    where v.id = external_submission_reviews.submission_version_id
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
    where v.id = external_submission_reviews.submission_version_id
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
    where v.id = external_submission_reviews.submission_version_id
      and v.metadata ->> 'submissionMethod' = 'google_docs'
      and public.can_access_student(s.student_id)
  )
);

notify pgrst, 'reload schema';
