-- QUERY TITLE: IPU 06 — Liên kết giáo viên, tư vấn & lớp
-- PURPOSE: Gắn nhân viên có sẵn vào đúng lớp qua tên hiển thị.
-- RUN: Có thể chạy lại an toàn sau khi tạo tài khoản nhân viên.
-- IPU – IELTS Power Up
-- Run after staff accounts have been created in the Tổng tài screen.
-- It links the approved demo classes by the employee display name, so no
-- password, Auth UUID, or service-role key is ever placed in this file.

update public.classes c
set teacher_account_id = a.id,
    updated_at = now()
from public.accounts a
join public.account_roles r on r.account_id = a.id and r.role = 'teacher'
where c.teacher_name_snapshot is not null
  and lower(trim(a.display_name)) = lower(trim(c.teacher_name_snapshot));

update public.classes c
set primary_advisor_account_id = a.id,
    updated_at = now()
from public.accounts a
join public.account_roles r on r.account_id = a.id and r.role = 'advisor'
where c.advisor_name_snapshot is not null
  and lower(trim(a.display_name)) = lower(trim(c.advisor_name_snapshot));

insert into public.class_advisor_access (class_id, advisor_account_id)
select c.class_id, c.primary_advisor_account_id
from public.classes c
where c.primary_advisor_account_id is not null
on conflict (class_id, advisor_account_id) do nothing;

-- Check any employee display name that did not match exactly before relying
-- on teacher/advisor-specific class access.
select c.class_id, c.name, c.teacher_name_snapshot, c.advisor_name_snapshot,
       c.teacher_account_id, c.primary_advisor_account_id
from public.classes c
order by c.starts_on;
