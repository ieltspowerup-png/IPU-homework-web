# Supabase handoff for IPU

This folder is the clean database handoff for the approved IPU demo. It is not
connected to the public demo yet, so it cannot alter the demo accidentally.

For the exact human-readable query names to use in Supabase SQL Editor, see
`QUERY_INDEX.md`.

## What has been prepared

`migrations/20260804_001_ipu_core.sql` creates the shared source of truth for:

- employee accounts and their permitted roles;
- students identified by `student_id` / Mã HV;
- curricula, revisions, sessions, master tasks and exam codes;
- classes, class-local tasks, enrolments and holiday schedules;
- submissions, immutable submission versions, published feedback and comments;
- course scores and permanent real-exam history;
- CRM, fee records, teacher documents, shared resource folders and certificates.

The migration enables Row Level Security by default. This is deliberate: no
anonymous visitor can read a learner's work before IPU has real authentication
and role policies.

`migrations/20260804_002_history_and_exam_assignments.sql` adds student/teacher
class history and the per-student exam-paper assignment required by the final
Writing flow.

`seeds/20260804_demo_data.sql` is the reviewed, repeatable seed generated from
the approved demo. It contains the two curricula, 130 master tasks, five demo
class records (including one historical class), 34 students, enrolments, the
K12 class-local additions, selected submissions/feedback, current course scores
and one permanent real-exam record.

`migrations/20260804_003_auth_and_rls.sql` prepares Supabase Auth mapping and
the first role-aware Row Level Security policies. Students sign in visibly with
their Mã HV and password; internally the browser converts it to a reserved
IPU login email, while staff sign in using their real email.

`templates/link-test-accounts.sql` is a deliberately non-runnable template for
linking the first Teacher and Student test accounts after Supabase Auth creates
their UUIDs.

## First one-time action in Supabase

1. Open the IPU project, then **SQL Editor**.
2. Create a new query and run `20260804_002_history_and_exam_assignments.sql`.
3. Create another query and run `migrations/20260814_004_live_demo_fields.sql`.
4. Create another query and run `seeds/20260804_demo_data.sql`.
5. After creating the four Teacher and Advisor staff accounts with their final
   display names, run `migrations/20260814_005_link_demo_staff.sql` once.
6. A successful result creates the shared demo data without making it public.
7. Do not run `20260804_003_auth_and_rls.sql` until the first employee/student
   Auth accounts are ready to be linked. Once RLS is enabled, the current demo
   must have completed its API connection before it can read the protected data.

Do not put the service-role/secret key into the web application or a chat. The
anon/publishable key is used only after real browser sign-in and RLS policies
are implemented.

## Migration order from this demo

1. Configure Supabase Auth for employee and student accounts.
2. Add role-specific RLS policies on the server.
3. Replace the demo's browser-only storage with API calls in small verified
   areas, starting with read-only curriculum/class data, then submissions and
   feedback.

The public demo remains a design reference until step 5 is complete. Browser
`localStorage` is not a shared source of truth and will not be copied blindly
into production.
