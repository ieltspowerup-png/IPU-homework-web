-- Trả luật đọc ghi chú bàn giao về như IPU 07 (học viên trong lớp đọc được ghi chú về bạn cùng lớp).
drop policy if exists "handover notes: related people read" on public.teacher_student_handover_notes;
create policy "handover notes: related people read" on public.teacher_student_handover_notes
for select to authenticated using (public.can_access_class(class_id));
