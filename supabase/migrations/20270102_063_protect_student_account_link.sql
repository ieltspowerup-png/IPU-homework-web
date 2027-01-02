-- QUERY TITLE: IPU 63 — Chặn chiếm tài khoản nhân sự qua hồ sơ học viên
-- PURPOSE: Tư vấn được sửa hồ sơ học viên nên đổi được students.account_id sang tài khoản bất kỳ (kể cả Tổng tài),
--          rồi đặt lại mật khẩu của tài khoản đó. Từ nay người đăng nhập trên web, trừ Tổng tài, không đổi được
--          liên kết này; và thu quyền gọi hàm cũ reset_student_login_password (web không dùng, thay bằng Edge
--          Function ipu-student-login). Edge Function (service role) và các hàm SQL security definer không bị chặn.
-- RUN: Chạy một lần trong SQL Editor. Chọn Without RLS. Có thể chạy lại an toàn. Không đổi dữ liệu.
-- DEPENDS ON: IPU 03, IPU 24.
-- ROLLBACK: supabase/scripts/rollback_063_protect_student_account_link.sql

-- Phải là security invoker: current_user cho biết lệnh đến thẳng từ trình duyệt hay từ hàm của máy chủ.
create or replace function public.protect_student_account_link()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if current_user in ('anon', 'authenticated')
     and new.account_id is distinct from (case when tg_op = 'UPDATE' then old.account_id end)
     and not public.has_ipu_role('superintendent') then
    raise exception 'Chỉ Tổng tài được đổi liên kết tài khoản đăng nhập của học viên.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists students_protect_account_link on public.students;
create trigger students_protect_account_link
before insert or update of account_id on public.students
for each row execute function public.protect_student_account_link();

revoke execute on function public.reset_student_login_password(text, text) from public, anon, authenticated;

notify pgrst, 'reload schema';
