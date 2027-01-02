-- Trả luật đọc tệp về đúng như IPU 14 (kèm lỗi so với tên hiển thị).
drop policy if exists "teacher documents storage: authorized readers" on storage.objects;
create policy "teacher documents storage: authorized readers"
on storage.objects for select to authenticated
using (bucket_id = 'ipu-teacher-documents' and exists (
  select 1 from public.teacher_documents document
  where document.storage_path = document.name and public.can_read_shared_folder(document.folder_id)
));
