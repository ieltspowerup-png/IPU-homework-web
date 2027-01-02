-- Phần duy nhất cần quyền quản trị cao nhất: extension và role. Lặp lại được.
create extension if not exists pgcrypto;

do $$ begin
  if not exists (select from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
  -- Chủ của bảng và hàm. Như `postgres` trên Supabase: không phải superuser, nên hàm security definer
  -- có lỗi cũng không chiếm được máy database.
  if not exists (select from pg_roles where rolname = 'ipu_owner') then create role ipu_owner nologin createrole bypassrls; end if;
  -- Hai tài khoản máy chủ dùng lúc chạy. Mật khẩu đặt mới mỗi lần khởi động.
  if not exists (select from pg_roles where rolname = 'authenticator') then create role authenticator nologin noinherit; end if;
  if not exists (select from pg_roles where rolname = 'ipu_auth') then create role ipu_auth nologin bypassrls; end if;
end $$;
grant anon, authenticated to authenticator;
grant anon, authenticated, service_role to ipu_owner with admin option;
do $$ begin execute format('grant create on database %I to ipu_owner', current_database()); end $$;
alter schema public owner to ipu_owner;
