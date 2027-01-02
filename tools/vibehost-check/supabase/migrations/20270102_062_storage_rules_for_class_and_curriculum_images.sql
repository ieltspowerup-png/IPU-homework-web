-- QUERY TITLE: IPU 62 — Ảnh đề của lớp, ảnh giáo án, và chặn học viên tải tệp vào "Tài liệu của tôi"
-- PURPOSE: 1) IPU 11 viết split_part(name,…) bên trong câu hỏi bảng classes nên `name` là TÊN LỚP, giáo viên
--             không tải được ảnh đề cho lớp mình. Sửa để so với đường dẫn tệp (storage.objects.name).
--          2) Kho ảnh giáo án chưa có luật đọc, nên không ký link, xoá hay ghi đè được. Kho này vốn công khai.
--          3) Kho tài liệu GV chỉ đòi đúng thư mục của mình, nên học viên cũng tải lên được. Thêm điều kiện nhân sự.
-- RUN: Chạy một lần trong SQL Editor. Chọn Without RLS. Có thể chạy lại an toàn. Không đổi dữ liệu.
-- DEPENDS ON: IPU 06, IPU 11, IPU 14.
-- ROLLBACK: supabase/scripts/rollback_062_storage_rules_for_class_and_curriculum_images.sql

drop policy if exists "curriculum assets: class teacher uploads own extra images" on storage.objects;
create policy "curriculum assets: class teacher uploads own extra images"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'ipu-curriculum-assets'
  and split_part(storage.objects.name, '/', 1) = 'class-extra'
  and exists (select 1 from public.classes c
    where c.class_id = split_part(storage.objects.name, '/', 2) and c.teacher_account_id = auth.uid())
);

drop policy if exists "curriculum assets: class teacher updates own extra images" on storage.objects;
create policy "curriculum assets: class teacher updates own extra images"
on storage.objects for update to authenticated
using (
  bucket_id = 'ipu-curriculum-assets'
  and split_part(storage.objects.name, '/', 1) = 'class-extra'
  and exists (select 1 from public.classes c
    where c.class_id = split_part(storage.objects.name, '/', 2) and c.teacher_account_id = auth.uid())
)
with check (
  bucket_id = 'ipu-curriculum-assets'
  and split_part(storage.objects.name, '/', 1) = 'class-extra'
  and exists (select 1 from public.classes c
    where c.class_id = split_part(storage.objects.name, '/', 2) and c.teacher_account_id = auth.uid())
);

drop policy if exists "curriculum assets: signed-in users read" on storage.objects;
create policy "curriculum assets: signed-in users read"
on storage.objects for select to authenticated
using (bucket_id = 'ipu-curriculum-assets');

drop policy if exists "teacher documents storage: owner uploads" on storage.objects;
create policy "teacher documents storage: owner uploads"
on storage.objects for insert to authenticated
with check (bucket_id = 'ipu-teacher-documents' and public.is_staff() and (storage.foldername(name))[1] = auth.uid()::text);
