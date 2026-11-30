-- QUERY TITLE: IPU 24 — Tạo đăng nhập học viên từ CRM
-- PURPOSE: Khi Tư vấn/Tổng tài tạo học viên trên CRM, tạo đồng thời tài khoản
--          Supabase Auth, accounts, account_roles và liên kết students.account_id.
-- RUN: Chạy một lần sau IPU 01–23, chọn Without RLS trong SQL Editor.

create or replace function public.create_student_login_from_crm(
  p_student_id text,
  p_initial_password text default '123456'
)
returns table(account_id uuid, username text)
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  learner public.students%rowtype;
  learner_account_id uuid;
  login_email text;
begin
  if not (public.has_ipu_role('advisor') or public.has_ipu_role('superintendent')) then
    raise exception 'Bạn không có quyền tạo đăng nhập học viên.';
  end if;

  if coalesce(length(p_initial_password), 0) < 6 then
    raise exception 'Mật khẩu khởi tạo cần tối thiểu 6 ký tự.';
  end if;

  select * into learner
  from public.students
  where student_id = trim(p_student_id)
  for update;

  if not found then
    raise exception 'Không tìm thấy hồ sơ học viên %.', p_student_id;
  end if;

  login_email := lower(trim(learner.student_id)) || '@login.ipu.vn';

  if learner.account_id is not null then
    return query select learner.account_id, learner.student_id;
    return;
  end if;

  select id into learner_account_id
  from auth.users
  where lower(email) = login_email
    and deleted_at is null
  limit 1;

  if learner_account_id is null then
    learner_account_id := gen_random_uuid();

    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at
    ) values (
      '00000000-0000-0000-0000-000000000000'::uuid,
      learner_account_id,
      'authenticated',
      'authenticated',
      login_email,
      crypt(p_initial_password, gen_salt('bf')),
      now(),
      jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email')),
      jsonb_build_object('student_id', learner.student_id, 'full_name', learner.full_name),
      now(), now()
    );

    insert into auth.identities (
      id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
    ) values (
      gen_random_uuid(),
      learner_account_id,
      jsonb_build_object('sub', learner_account_id::text, 'email', login_email, 'email_verified', true),
      'email', learner_account_id::text, now(), now(), now()
    );
  elsif exists (
    select 1 from public.account_roles
    where account_id = learner_account_id and role <> 'student'
  ) then
    raise exception 'Tên đăng nhập % đang thuộc về một tài khoản nhân sự.', learner.student_id;
  end if;

  insert into public.accounts (id, username, display_name, email, active)
  values (learner_account_id, learner.student_id, learner.full_name, login_email, true)
  on conflict (id) do update set
    username = excluded.username,
    display_name = excluded.display_name,
    email = excluded.email,
    active = true,
    updated_at = now();

  insert into public.account_roles (account_id, role)
  values (learner_account_id, 'student')
  on conflict do nothing;

  update public.students
  set account_id = learner_account_id,
      updated_at = now()
  where student_id = learner.student_id;

  return query select learner_account_id, learner.student_id;
end;
$$;

create or replace function public.reset_student_login_password(
  p_student_id text,
  p_new_password text
)
returns void
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  learner_account_id uuid;
begin
  if not (public.has_ipu_role('advisor') or public.has_ipu_role('superintendent')) then
    raise exception 'Bạn không có quyền reset mật khẩu học viên.';
  end if;
  if coalesce(length(p_new_password), 0) < 6 then
    raise exception 'Mật khẩu mới cần tối thiểu 6 ký tự.';
  end if;

  select account_id into learner_account_id
  from public.students
  where student_id = trim(p_student_id);

  if learner_account_id is null then
    raise exception 'Học viên này chưa có tài khoản đăng nhập.';
  end if;

  update auth.users
  set encrypted_password = crypt(p_new_password, gen_salt('bf')),
      updated_at = now()
  where id = learner_account_id;
end;
$$;

grant execute on function public.create_student_login_from_crm(text, text) to authenticated;
grant execute on function public.reset_student_login_password(text, text) to authenticated;

notify pgrst, 'reload schema';
