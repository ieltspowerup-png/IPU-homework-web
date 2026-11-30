-- QUERY TITLE: IPU 07 — Soạn giáo án & ảnh đề trực tiếp trên web
-- PURPOSE: Cho Team học thuật lưu nội dung task, prompt, link và ảnh Task 1
--          trực tiếp từ giao diện IPU vào Supabase.
-- RUN: Chạy một lần sau IPU 01–06.

create policy "curriculum revisions: academic manages"
on public.curriculum_revisions for all to authenticated
using (public.has_ipu_role('academic') or public.has_ipu_role('superintendent'))
with check (public.has_ipu_role('academic') or public.has_ipu_role('superintendent'));

create policy "curriculum sessions: academic manages"
on public.curriculum_sessions for all to authenticated
using (public.has_ipu_role('academic') or public.has_ipu_role('superintendent'))
with check (public.has_ipu_role('academic') or public.has_ipu_role('superintendent'));

create policy "curriculum tasks: academic manages"
on public.curriculum_tasks for all to authenticated
using (public.has_ipu_role('academic') or public.has_ipu_role('superintendent'))
with check (public.has_ipu_role('academic') or public.has_ipu_role('superintendent'));

create policy "exam papers: academic manages"
on public.exam_papers for all to authenticated
using (public.has_ipu_role('academic') or public.has_ipu_role('superintendent'))
with check (public.has_ipu_role('academic') or public.has_ipu_role('superintendent'));

-- Prompt images are non-sensitive learning materials. The bucket is public
-- for browser rendering; its write access remains restricted to staff above.
insert into storage.buckets (id, name, public)
values ('ipu-curriculum-assets', 'ipu-curriculum-assets', true)
on conflict (id) do update set public = true;

create policy "curriculum assets: academic uploads"
on storage.objects for insert to authenticated
with check (bucket_id = 'ipu-curriculum-assets' and (public.has_ipu_role('academic') or public.has_ipu_role('superintendent')));

create policy "curriculum assets: academic updates"
on storage.objects for update to authenticated
using (bucket_id = 'ipu-curriculum-assets' and (public.has_ipu_role('academic') or public.has_ipu_role('superintendent')))
with check (bucket_id = 'ipu-curriculum-assets' and (public.has_ipu_role('academic') or public.has_ipu_role('superintendent')));

create policy "curriculum assets: academic deletes"
on storage.objects for delete to authenticated
using (bucket_id = 'ipu-curriculum-assets' and (public.has_ipu_role('academic') or public.has_ipu_role('superintendent')));
