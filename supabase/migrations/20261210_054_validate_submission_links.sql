-- QUERY TITLE: IPU 54 — Kiểm tra link bài nộp ở máy chủ
-- PURPOSE: Trước đây chỉ trình duyệt kiểm tra link HV nộp (isGoogleDocsUrl trong prototype.js).
--          Ai gọi thẳng API vẫn lưu được chuỗi bất kỳ (ví dụ "javascript:…") vào
--          submission_versions, rồi GV thấy và bấm vào. Bản này kiểm tra ngay trong database:
--            • submitted_link_url / submitted_video_url: phải là http:// hoặc https://,
--              không có khoảng trắng hay ký tự < > ", dài tối đa 2048 ký tự.
--            • Bài nộp bằng Google Docs (metadata.submissionMethod = 'google_docs'):
--              link phải dạng https://docs.google.com/document/d/<id>…
--            • Chuỗi rỗng / chỉ có khoảng trắng được lưu thành NULL (không có link).
-- RUN: Chạy một lần, chọn Without RLS. Có thể chạy lại an toàn.
--      KHÔNG đổi và KHÔNG kiểm tra lại dữ liệu cũ: trigger chỉ chạy khi thêm phiên bản mới,
--      hoặc khi một câu UPDATE đổi chính cột link. Bài HV đã nộp trước đây giữ nguyên.
-- CHECK (tuỳ chọn, để biết có bao nhiêu link cũ không đạt chuẩn mới — chỉ đọc):
--      select count(*) from public.submission_versions
--      where (nullif(btrim(submitted_link_url), '') is not null
--             and submitted_link_url !~* '^https?://[^[:space:]<>"]+$')
--         or (nullif(btrim(submitted_video_url), '') is not null
--             and submitted_video_url !~* '^https?://[^[:space:]<>"]+$');
-- DEPENDS ON: IPU 01 (bảng submission_versions), IPU 04 (cột metadata jsonb).
-- ROLLBACK: supabase/scripts/rollback_054_validate_submission_links.sql

create or replace function public.validate_submission_version_links()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.submitted_link_url := nullif(btrim(new.submitted_link_url), '');
  new.submitted_video_url := nullif(btrim(new.submitted_video_url), '');

  if new.submitted_link_url is not null then
    if length(new.submitted_link_url) > 2048
       or new.submitted_link_url !~* '^https?://[^[:space:]<>"]+$' then
      raise exception 'Link bài nộp không hợp lệ. Hãy dán link bắt đầu bằng https://.'
        using errcode = '22023';
    end if;
    if coalesce(new.metadata ->> 'submissionMethod', '') = 'google_docs'
       and new.submitted_link_url !~* '^https://docs\.google\.com/document/d/[A-Za-z0-9_-]+([/?#]|$)' then
      raise exception 'Hãy dán link Google Docs hợp lệ dạng docs.google.com/document/d/…/edit.'
        using errcode = '22023';
    end if;
  end if;

  if new.submitted_video_url is not null
     and (length(new.submitted_video_url) > 2048
          or new.submitted_video_url !~* '^https?://[^[:space:]<>"]+$') then
    raise exception 'Link video không hợp lệ. Hãy dán link bắt đầu bằng https://.'
      using errcode = '22023';
  end if;

  return new;
end;
$$;

drop trigger if exists submission_versions_validate_links on public.submission_versions;
create trigger submission_versions_validate_links
before insert or update of submitted_link_url, submitted_video_url
on public.submission_versions
for each row execute function public.validate_submission_version_links();
