-- QUERY TITLE: IPU 14 — Tài liệu Giáo viên, folder lớp và template chứng chỉ
-- PURPOSE: Chuyển kho tài liệu, folder chia sẻ lớp và PDF chứng chỉ từ phiên
--          trình duyệt sang Supabase Database + Storage.
-- RUN: Chạy một lần sau IPU 13.

insert into storage.buckets (id, name, public)
values
  ('ipu-teacher-documents', 'ipu-teacher-documents', false),
  ('ipu-certificate-templates', 'ipu-certificate-templates', false)
on conflict (id) do update set public = excluded.public;

create or replace function public.can_read_shared_folder(requested_folder_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.teacher_document_folders f
    where f.id = requested_folder_id and (
      f.teacher_account_id = auth.uid()
      or public.has_ipu_role('superintendent')
      or exists (
        select 1 from public.class_resource_shares share
        join public.enrollments enrollment on enrollment.class_id = share.class_id
        where share.folder_id = f.id
          and enrollment.student_id in (select student_id from public.students where account_id = auth.uid())
          and enrollment.status = 'official'
      )
      or (public.is_staff() and exists (
        select 1 from public.class_resource_shares share
        where share.folder_id = f.id and public.can_access_class(share.class_id)
      ))
    )
  );
$$;

grant execute on function public.can_read_shared_folder(uuid) to authenticated;

create policy "documents: shared folder readers"
on public.teacher_document_folders for select to authenticated
using (public.can_read_shared_folder(id));

create policy "documents: shared file readers"
on public.teacher_documents for select to authenticated
using (public.can_read_shared_folder(folder_id));

create policy "shared folders: teacher manages own class shares"
on public.class_resource_shares for all to authenticated
using (
  public.has_ipu_role('superintendent') or exists (
    select 1 from public.classes c join public.teacher_document_folders f on f.id = class_resource_shares.folder_id
    where c.class_id = class_resource_shares.class_id and c.teacher_account_id = auth.uid() and f.teacher_account_id = auth.uid()
  )
)
with check (
  public.has_ipu_role('superintendent') or exists (
    select 1 from public.classes c join public.teacher_document_folders f on f.id = class_resource_shares.folder_id
    where c.class_id = class_resource_shares.class_id and c.teacher_account_id = auth.uid() and f.teacher_account_id = auth.uid()
  )
);

create policy "teacher documents storage: owner uploads"
on storage.objects for insert to authenticated
with check (bucket_id = 'ipu-teacher-documents' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "teacher documents storage: owner updates"
on storage.objects for update to authenticated
using (bucket_id = 'ipu-teacher-documents' and (storage.foldername(name))[1] = auth.uid()::text)
with check (bucket_id = 'ipu-teacher-documents' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "teacher documents storage: authorized readers"
on storage.objects for select to authenticated
using (bucket_id = 'ipu-teacher-documents' and exists (
  select 1 from public.teacher_documents document
  where document.storage_path = name and public.can_read_shared_folder(document.folder_id)
));

create policy "teacher documents storage: owner deletes"
on storage.objects for delete to authenticated
using (bucket_id = 'ipu-teacher-documents' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "certificate templates storage: leadership uploads"
on storage.objects for insert to authenticated
with check (bucket_id = 'ipu-certificate-templates' and (public.has_ipu_role('advisor') or public.has_ipu_role('superintendent')));

create policy "certificate templates storage: leadership updates"
on storage.objects for update to authenticated
using (bucket_id = 'ipu-certificate-templates' and (public.has_ipu_role('advisor') or public.has_ipu_role('superintendent')))
with check (bucket_id = 'ipu-certificate-templates' and (public.has_ipu_role('advisor') or public.has_ipu_role('superintendent')));

create policy "certificate templates storage: signed-in readers"
on storage.objects for select to authenticated
using (bucket_id = 'ipu-certificate-templates');

create policy "certificate templates storage: leadership deletes"
on storage.objects for delete to authenticated
using (bucket_id = 'ipu-certificate-templates' and (public.has_ipu_role('advisor') or public.has_ipu_role('superintendent')));
