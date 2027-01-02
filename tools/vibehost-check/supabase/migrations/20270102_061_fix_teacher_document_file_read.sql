-- QUERY TITLE: IPU 61 — Đọc được tệp trong "Tài liệu của tôi" và folder lớp
-- PURPOSE: Luật đọc tệp ở IPU 14 viết `document.storage_path = name`; Postgres hiểu `name` là tên hiển thị của
--          tài liệu (cột teacher_documents.name) chứ không phải đường dẫn tệp, nên tệp đã tải lên không mở được.
--          Sửa để so với đường dẫn tệp (storage.objects.name). Ai được đọc vẫn như cũ (theo folder).
-- RUN: Chạy một lần trong SQL Editor. Chọn Without RLS. Có thể chạy lại an toàn. Không đổi dữ liệu.
-- DEPENDS ON: IPU 14.
-- ROLLBACK: supabase/scripts/rollback_061_fix_teacher_document_file_read.sql

drop policy if exists "teacher documents storage: authorized readers" on storage.objects;
create policy "teacher documents storage: authorized readers"
on storage.objects for select to authenticated
using (bucket_id = 'ipu-teacher-documents' and exists (
  select 1 from public.teacher_documents document
  where document.storage_path = storage.objects.name and public.can_read_shared_folder(document.folder_id)
));
