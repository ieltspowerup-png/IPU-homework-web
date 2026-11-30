-- Feedback belongs to one immutable student submission version.  A learner
-- may submit V1, V2, ... and each can receive its own independent feedback.

update public.feedback f
set submission_version_id = latest.id
from (
  select distinct on (submission_id) submission_id, id
  from public.submission_versions
  order by submission_id, version_number desc
) latest
where f.submission_id = latest.submission_id
  and f.submission_version_id is null;

alter table public.feedback
  drop constraint if exists feedback_submission_id_key;

-- A full UNIQUE constraint is required because the client uses
-- `upsert(..., { onConflict: 'submission_version_id' })`. PostgreSQL allows
-- multiple NULLs in a UNIQUE constraint, so legacy feedback without a linked
-- Version remains valid while each linked Version can have one feedback.
alter table public.feedback
  drop constraint if exists feedback_submission_version_id_key;

drop index if exists public.feedback_submission_version_id_key;

alter table public.feedback
  add constraint feedback_submission_version_id_key
  unique (submission_version_id);
