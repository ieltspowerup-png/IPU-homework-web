-- Quyền tối thiểu của phần đăng nhập. Chạy sau migration (cần public.accounts). Lặp lại được.
grant usage on schema public, auth, ipu_server to ipu_auth;
grant select on auth.users to ipu_auth;
grant update (encrypted_password, last_sign_in_at, updated_at) on auth.users to ipu_auth;
grant select, insert, update, delete on ipu_server.sessions to ipu_auth;
grant select (id, active) on public.accounts to ipu_auth;

-- Ba chức năng máy chủ (tạo, sửa, xoá tài khoản; đăng nhập học viên). Kiểm người gọi trong server/src/functions.mjs.
grant insert, delete on auth.users to ipu_auth;
grant update (email, email_confirmed_at, raw_user_meta_data, banned_until, deleted_at) on auth.users to ipu_auth;
grant select, insert, update on public.accounts to ipu_auth;
grant select, insert, delete on public.account_roles to ipu_auth;
grant select (student_id, full_name, phone, account_id), update (account_id) on public.students to ipu_auth;

-- Kho tệp: tra cấu hình bucket và nơi lưu nội dung khi phục vụ link công khai hoặc link đã ký.
grant usage on schema storage to ipu_auth;
grant select on storage.buckets, storage.objects to ipu_auth;
