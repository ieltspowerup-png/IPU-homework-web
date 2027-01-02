-- QUERY TITLE: IPU 12 — Phân quyền giáo án lớp và task Giáo viên
-- PURPOSE: Giáo viên chỉ có thể quản lý task giao thêm cho chính lớp mình.
-- RUN: Chạy một lần sau IPU 11.

drop policy if exists "class tasks: academic or class teacher manages" on public.class_tasks;
drop policy if exists "class tasks: academic superintendent manage all" on public.class_tasks;
drop policy if exists "class tasks: teacher manages own extras" on public.class_tasks;
drop policy if exists "curriculum assets: class teacher uploads own extra images" on storage.objects;
drop policy if exists "curriculum assets: class teacher updates own extra images" on storage.objects;

create policy "class tasks: academic superintendent manage all"
on public.class_tasks for all to authenticated
using (public.has_ipu_role('academic') or public.has_ipu_role('superintendent'))
with check (public.has_ipu_role('academic') or public.has_ipu_role('superintendent'));

create policy "class tasks: teacher manages own extras"
on public.class_tasks for all to authenticated
using (
  source = 'teacher_extra'
  and exists (
    select 1 from public.classes c
    where c.class_id = class_tasks.class_id
      and c.teacher_account_id = auth.uid()
  )
)
with check (
  source = 'teacher_extra'
  and exists (
    select 1 from public.classes c
    where c.class_id = class_tasks.class_id
      and c.teacher_account_id = auth.uid()
  )
);

-- Teacher-added Task 1 images live below class-extra/<class_id>/ so the
-- access rule can verify that the signed-in teacher owns that class.
create policy "curriculum assets: class teacher uploads own extra images"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'ipu-curriculum-assets'
  and split_part(name, '/', 1) = 'class-extra'
  and exists (
    select 1 from public.classes c
    where c.class_id = split_part(name, '/', 2)
      and c.teacher_account_id = auth.uid()
  )
);

create policy "curriculum assets: class teacher updates own extra images"
on storage.objects for update to authenticated
using (
  bucket_id = 'ipu-curriculum-assets'
  and split_part(name, '/', 1) = 'class-extra'
  and exists (
    select 1 from public.classes c
    where c.class_id = split_part(name, '/', 2)
      and c.teacher_account_id = auth.uid()
  )
)
with check (
  bucket_id = 'ipu-curriculum-assets'
  and split_part(name, '/', 1) = 'class-extra'
  and exists (
    select 1 from public.classes c
    where c.class_id = split_part(name, '/', 2)
      and c.teacher_account_id = auth.uid()
  )
);
