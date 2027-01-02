-- Quyền tối thiểu của phần đăng nhập. Chạy sau migration (cần public.accounts). Lặp lại được.
grant usage on schema public, auth, ipu_server to ipu_auth;
grant select on auth.users to ipu_auth;
grant update (encrypted_password, last_sign_in_at, updated_at) on auth.users to ipu_auth;
grant select, insert, update, delete on ipu_server.sessions to ipu_auth;
grant select (id, active) on public.accounts to ipu_auth;

-- Kho tệp: tra cấu hình bucket và nơi lưu nội dung khi phục vụ link công khai hoặc link đã ký.
grant usage on schema storage to ipu_auth;
grant select on storage.buckets, storage.objects to ipu_auth;
