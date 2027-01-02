-- QUERY TITLE: IPU 49 — Học viên chỉ đọc dữ liệu của chính mình
-- PURPOSE: Đóng lỗ hổng cho phép học viên đọc bài nộp, feedback, điểm và hồ sơ
--          của bạn cùng lớp. Hàm can_access_student() trước đây cho phép mọi
--          học viên đang học chung lớp; sau bản này chỉ còn:
--            1) chính học viên đó,
--            2) Superintendent / Academic / Advisor (giữ nguyên như IPU 37),
--            3) giáo viên đang phụ trách lớp mà học viên đó ghi danh.
-- RUN: Chạy một lần sau IPU 01–48, chọn Without RLS trong Supabase SQL Editor.
-- DEPENDS ON: IPU 03, IPU 12, IPU 37.
-- ROLLBACK: supabase/scripts/rollback_049_learner_own_data_only.sql
-- NOTE: Hàm được thay tại chỗ (cùng chữ ký), nên mọi policy và RPC đang dùng
--       can_access_student() tự động áp dụng quy tắc mới. Không đổi
--       can_access_class() nên dữ liệu cấp lớp (lớp, task của lớp, lịch) giữ nguyên.

create or replace function public.can_access_student(requested_student_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    exists (
      select 1 from public.students
      where student_id = requested_student_id and account_id = auth.uid()
    )
    or public.has_ipu_role('superintendent')
    or public.has_ipu_role('academic')
    or public.has_ipu_role('advisor')
    or exists (
      select 1
      from public.enrollments e
      join public.classes c on c.class_id = e.class_id
      where e.student_id = requested_student_id
        and c.teacher_account_id = auth.uid()
    );
$$;

grant execute on function public.can_access_student(text) to authenticated;

notify pgrst, 'reload schema';
