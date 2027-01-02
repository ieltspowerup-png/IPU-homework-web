-- QUERY TITLE: IPU 64 — Ghi chú bàn giao chỉ nhân sự đọc
-- PURPOSE: Luật đọc cũ dùng can_access_class, nên học viên đọc được ghi chú giáo viên viết về bạn cùng lớp.
--          Từ nay chỉ nhân sự (có quyền với lớp) đọc được. Màn hình học viên không hiển thị bảng này.
-- RUN: Máy chủ riêng tự chạy khi khởi động. Nếu chạy tay: SQL Editor, chọn Without RLS, chạy lại được. Không đổi dữ liệu.
-- DEPENDS ON: IPU 07.
-- ROLLBACK: supabase/scripts/rollback_064_handover_notes_staff_only.sql

drop policy if exists "handover notes: related people read" on public.teacher_student_handover_notes;
create policy "handover notes: related people read" on public.teacher_student_handover_notes
for select to authenticated using (public.is_staff() and public.can_access_class(class_id));
