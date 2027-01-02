-- QUERY TITLE: IPU 28 — Khôi phục đăng nhập cho học viên hiện có
-- PURPOSE: Một lần duy nhất để sửa các hồ sơ học viên đã có trong students
--          nhưng chưa có chuỗi đăng nhập Auth → accounts → account_roles.
-- PASSWORD: Tài khoản được tạo/khôi phục trong lần chạy này nhận 123456.
-- RUN: Chạy trong Supabase SQL Editor, chọn Without RLS.
-- NOTE: IPU 28 thay thế cho IPU 27; không cần chạy lại IPU 27.

do $ipu_repair$
declare
  learner record;
  learner_account_id uuid;
  learner_login_email text;
begin
  for learner in
    select s.student_id, s.full_name
    from public.students s
    where s.account_id is null
    order by s.student_id
  loop
    learner_login_email := lower(trim(learner.student_id)) || '@login.ipu.vn';

    select u.id
    into learner_account_id
    from auth.users u
    where lower(u.email) = learner_login_email
      and u.deleted_at is null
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
        learner_login_email,
        crypt('123456', gen_salt('bf')),
        now(),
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
    else
      update auth.users
      set encrypted_password = crypt('123456', gen_salt('bf')),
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
    values (learner_account_id, 'student'::public.ipu_role)
    on conflict do nothing;

    update public.students
    set account_id = learner_account_id,
        updated_at = now()
    where student_id = learner.student_id;
  end loop;
end;
$ipu_repair$;

notify pgrst, 'reload schema';
