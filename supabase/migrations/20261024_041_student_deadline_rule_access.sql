-- QUERY TITLE: IPU 41 — Học viên xem được hạn nộp theo giáo án của lớp mình
-- PURPOSE: Cho học viên đọc quy tắc deadline chỉ khi có ghi danh vào lớp dùng giáo án đó.
-- RUN: Chạy một lần sau các migration IPU trước đó.

drop policy if exists "deadline rules: enrolled students read" on public.curriculum_deadline_rules;
create policy "deadline rules: enrolled students read"
on public.curriculum_deadline_rules
for select to authenticated
using (
  exists (
    select 1
    from public.classes c
    where c.curriculum_id = curriculum_deadline_rules.curriculum_id
      and public.can_access_class(c.class_id)
  )
);
