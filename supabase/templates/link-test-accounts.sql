-- IPU test-account linking template
-- 1. Create the two users first in Supabase Authentication > Users.
-- 2. Replace the two placeholder UUIDs below, then run this query once.
-- 3. This file creates only a test Teacher and the demo student HV-001.

begin;

insert into public.accounts (id, username, display_name, email, active)
values
  ('REPLACE-WITH-THAY-TRI-AUTH-UUID', 'teacher-tri', 'Thầy Trí', 'tri@ipu.vn', true),
  ('REPLACE-WITH-HV-001-AUTH-UUID', 'HV-001', 'Minh Anh', 'hv-001@login.ipu.vn', true)
on conflict (id) do update set
  username = excluded.username,
  display_name = excluded.display_name,
  email = excluded.email,
  active = excluded.active,
  updated_at = now();

insert into public.account_roles (account_id, role)
values
  ('REPLACE-WITH-THAY-TRI-AUTH-UUID', 'teacher'),
  ('REPLACE-WITH-HV-001-AUTH-UUID', 'student')
on conflict do nothing;

update public.students
set account_id = 'REPLACE-WITH-HV-001-AUTH-UUID', updated_at = now()
where student_id = 'HV-001';

update public.classes
set teacher_account_id = 'REPLACE-WITH-THAY-TRI-AUTH-UUID', updated_at = now()
where class_id = 'class-ws-k12';

commit;
