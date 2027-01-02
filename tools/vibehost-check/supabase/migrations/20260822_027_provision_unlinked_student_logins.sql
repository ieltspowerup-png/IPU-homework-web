-- QUERY TITLE: IPU 27 — Đồng bộ đăng nhập cho học viên hiện có
-- PURPOSE: Tạo/khôi phục đầy đủ Auth → accounts → account_roles → students.account_id
--          cho các học viên đã có hồ sơ nhưng chưa có đăng nhập IPU.
-- EFFECT: Các tài khoản được khôi phục trong lần chạy này nhận mật khẩu 123456.
-- RUN: Chạy một lần sau IPU 24 và IPU 26, chọn Without RLS trong SQL Editor.

create or replace function public.provision_unlinked_student_logins(
  p_initial_password text default '123456'
)
returns table(student_id text, login_email text, account_id uuid, action text)
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  learner public.students%rowtype;
  learner_account_id uuid;
  learner_login_email text;
  was_reclaimed boolean;
begin
  -- SQL Editor runs as the project owner without an end-user JWT, whereas
  -- calls made from the web always have auth.uid(). Allow only that owner
  -- context or an authenticated Advisor/Superintendent.
  if auth.uid() is not null
     and not (public.has_ipu_role('advisor') or public.has_ipu_role('superintendent')) then
    raise exception 'Bạn không có quyền đồng bộ đăng nhập học viên.';
  end if;

  if coalesce(length(p_initial_password), 0) < 6 then
    raise exception 'Mật khẩu khởi tạo cần tối thiểu 6 ký tự.';
  end if;

  for learner in
    select s.* from public.students s where s.account_id is null order by s.student_id
  loop
    learner_login_email := lower(trim(learner.student_id)) || '@login.ipu.vn';
    was_reclaimed := false;

    select id into learner_account_id
    from auth.users
    where lower(email) = learner_login_email
      and deleted_at is null
    limit 1;

    if learner_account_id is null then
      learner_account_id := gen_random_uuid();
      insert into auth.users (
        instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
        raw_app_meta_data, raw_user_meta_data, created_at, updated_at
      ) values (
        '00000000-0000-0000-0000-000000000000'::uuid,
        learner_account_id, 'authenticated', 'authenticated', learner_login_email,
        crypt(p_initial_password, gen_salt('bf')), now(),
        jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email')),
        jsonb_build_object('student_id', learner.student_id, 'full_name', learner.full_name),
        now(), now()
      );
      insert into auth.identities (
        id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
      ) values (
        gen_random_uuid(), learner_account_id,
        jsonb_build_object('sub', learner_account_id::text, 'email', learner_login_email, 'email_verified', true),
        'email', learner_account_id::text, now(), now(), now()
      );
    elsif exists (
      select 1 from public.account_roles where account_id = learner_account_id and role <> 'student'
    ) then
      raise exception 'Mã HV % đang trùng với một tài khoản nhân sự.', learner.student_id;
    else
      was_reclaimed := true;
      update auth.users
      set encrypted_password = crypt(p_initial_password, gen_salt('bf')),
          raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb)
            || jsonb_build_object('student_id', learner.student_id, 'full_name', learner.full_name),
          updated_at = now()
      where id = learner_account_id;
    end if;

    insert into public.accounts (id, username, display_name, email, active)
    values (learner_account_id, learner.student_id, learner.full_name, learner_login_email, true)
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
    set account_id = learner_account_id, updated_at = now()
    where student_id = learner.student_id;

    student_id := learner.student_id;
    login_email := learner_login_email;
    account_id := learner_account_id;
    action := case when was_reclaimed then 'relinked_and_password_reset' else 'created' end;
    return next;
  end loop;
end;
$$;

grant execute on function public.provision_unlinked_student_logins(text) to authenticated;

-- Run once now to provision all existing learner profiles:
select * from public.provision_unlinked_student_logins('123456');

notify pgrst, 'reload schema';
