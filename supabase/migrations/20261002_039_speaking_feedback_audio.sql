-- QUERY TITLE: IPU 39 — Ghi âm feedback Speaking
-- PURPOSE: Lưu audio feedback riêng theo feedback đã xuất bản và cấp quyền nghe an toàn cho học viên liên quan.
-- RUN: Chạy một lần sau IPU 10.
-- DEPENDS ON: IPU 03, IPU 10.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ipu-speaking-feedback', 'ipu-speaking-feedback', false, 20971520, array['audio/webm', 'audio/ogg', 'audio/mp4'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create table if not exists public.speaking_feedback_audio (
  feedback_id uuid primary key references public.feedback(id) on delete cascade,
  storage_path text not null unique,
  mime_type text not null default 'audio/webm',
  duration_seconds integer check (duration_seconds is null or duration_seconds >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.speaking_feedback_audio enable row level security;
grant select, insert, update, delete on public.speaking_feedback_audio to authenticated;

drop policy if exists "speaking feedback audio: related people read metadata" on public.speaking_feedback_audio;
create policy "speaking feedback audio: related people read metadata"
on public.speaking_feedback_audio for select to authenticated
using (exists (
  select 1 from public.feedback f
  join public.submissions s on s.id = f.submission_id
  where f.id = speaking_feedback_audio.feedback_id
    and f.published_at is not null
    and public.can_access_student(s.student_id)
));

drop policy if exists "speaking feedback audio: staff manages metadata" on public.speaking_feedback_audio;
create policy "speaking feedback audio: staff manages metadata"
on public.speaking_feedback_audio for all to authenticated
using (public.is_staff())
with check (public.is_staff());

drop policy if exists "speaking feedback audio storage: staff uploads own objects" on storage.objects;
create policy "speaking feedback audio storage: staff uploads own objects"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'ipu-speaking-feedback'
  and (storage.foldername(name))[1] = auth.uid()::text
  and public.is_staff()
);

drop policy if exists "speaking feedback audio storage: related people read" on storage.objects;
create policy "speaking feedback audio storage: related people read"
on storage.objects for select to authenticated
using (
  bucket_id = 'ipu-speaking-feedback'
  and exists (
    select 1 from public.speaking_feedback_audio a
    join public.feedback f on f.id = a.feedback_id
    join public.submissions s on s.id = f.submission_id
    where a.storage_path = storage.objects.name
      and f.published_at is not null
      and public.can_access_student(s.student_id)
  )
);

drop policy if exists "speaking feedback audio storage: staff deletes own objects" on storage.objects;
create policy "speaking feedback audio storage: staff deletes own objects"
on storage.objects for delete to authenticated
using (
  bucket_id = 'ipu-speaking-feedback'
  and (storage.foldername(name))[1] = auth.uid()::text
  and public.is_staff()
);

drop trigger if exists speaking_feedback_audio_set_updated_at on public.speaking_feedback_audio;
create trigger speaking_feedback_audio_set_updated_at
before update on public.speaking_feedback_audio
for each row execute function public.set_updated_at();
