-- QUERY TITLE: IPU 38 — Mẫu phản hồi cá nhân của Giáo viên
-- PURPOSE: Lưu các mẫu rich-text riêng theo từng Giáo viên để chèn nhanh vào
--          feedback, không làm thay đổi bài nộp hay feedback đã xuất bản.
-- RUN: Chạy một lần sau IPU 01–37, chọn Without RLS trong Supabase SQL Editor.
-- DEPENDS ON: IPU 01, IPU 03, IPU 14.

create table if not exists public.teacher_feedback_templates (
  id uuid primary key default gen_random_uuid(),
  teacher_account_id uuid not null references public.accounts(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 120),
  category text not null default 'general' check (category in ('general','writing','speaking')),
  content_html text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists teacher_feedback_templates_owner_updated_idx
  on public.teacher_feedback_templates (teacher_account_id, updated_at desc);

alter table public.teacher_feedback_templates enable row level security;

drop policy if exists "feedback templates: teacher manages own" on public.teacher_feedback_templates;
create policy "feedback templates: teacher manages own"
on public.teacher_feedback_templates for all to authenticated
using (teacher_account_id = auth.uid())
with check (teacher_account_id = auth.uid());

drop trigger if exists teacher_feedback_templates_set_updated_at on public.teacher_feedback_templates;
create trigger teacher_feedback_templates_set_updated_at
before update on public.teacher_feedback_templates
for each row execute function public.set_updated_at();

notify pgrst, 'reload schema';
