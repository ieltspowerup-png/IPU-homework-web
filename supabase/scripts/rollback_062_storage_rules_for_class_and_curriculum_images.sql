-- Trả hai luật về đúng như IPU 12, và bỏ luật đọc kho ảnh giáo án.
drop policy if exists "curriculum assets: signed-in users read" on storage.objects;

drop policy if exists "curriculum assets: class teacher uploads own extra images" on storage.objects;
create policy "curriculum assets: class teacher uploads own extra images"
on storage.objects for insert to authenticated
with check (bucket_id = 'ipu-curriculum-assets' and split_part(name, '/', 1) = 'class-extra' and exists (
  select 1 from public.classes c where c.class_id = split_part(name, '/', 2) and c.teacher_account_id = auth.uid()));

drop policy if exists "curriculum assets: class teacher updates own extra images" on storage.objects;
create policy "curriculum assets: class teacher updates own extra images"
on storage.objects for update to authenticated
using (bucket_id = 'ipu-curriculum-assets' and split_part(name, '/', 1) = 'class-extra' and exists (
  select 1 from public.classes c where c.class_id = split_part(name, '/', 2) and c.teacher_account_id = auth.uid()))
with check (bucket_id = 'ipu-curriculum-assets' and split_part(name, '/', 1) = 'class-extra' and exists (
  select 1 from public.classes c where c.class_id = split_part(name, '/', 2) and c.teacher_account_id = auth.uid()));
