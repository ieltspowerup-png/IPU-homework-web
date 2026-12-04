-- KIỂM TRA sau khi chạy IPU 50 (không lưu gì: kết quả hiện trong thông báo lỗi có chủ đích).
-- Bước 1: chạy khối này, mong đợi đúng 1 dòng có chữ from_session.
select proname, pg_get_function_arguments(oid) as tham_so
from pg_proc
where pronamespace = 'public'::regnamespace and proname = 'apply_curriculum_revision_to_class';

-- Bước 2: chạy khối này. Nó áp lại đúng Version hiện tại cho 1 lớp rồi tự huỷ.
-- Mong đợi: "bai_buoi_da_hoc_thay_doi = 0" và số bài trước = sau.
do $$
declare
  acc uuid; cls text; rev uuid;
  before_cnt bigint; after_cnt bigint; protected_changed bigint; protected_through integer;
  started timestamptz := clock_timestamp();
begin
  select account_id into acc from public.account_roles where role::text in ('academic','superintendent') limit 1;
  select class_id, curriculum_revision_id into cls, rev
  from public.classes where curriculum_revision_id is not null order by class_id limit 1;
  perform set_config('request.jwt.claims', json_build_object('sub', acc, 'role', 'authenticated')::text, true);

  select greatest(coalesce(c.current_session, 0), coalesce((
    select max(ct.session_number) from public.class_tasks ct
    where ct.class_id = cls and exists (select 1 from public.submissions s where s.class_task_id = ct.id)), 0))
  into protected_through from public.classes c where c.class_id = cls;

  select count(*) into before_cnt from public.class_tasks where class_id = cls;
  perform public.apply_curriculum_revision_to_class(cls, rev, 'kiem tra 050');
  select count(*) into after_cnt from public.class_tasks where class_id = cls;
  select count(*) into protected_changed from public.class_tasks
  where class_id = cls and session_number <= protected_through and updated_at >= started;

  raise exception E'KET QUA KIEM TRA 050 (khong phai loi, khong luu gi):\n Lop thu: %\n So buoi duoc bao ve (<=): %\n So bai truoc = %, sau = %\n bai_buoi_da_hoc_thay_doi = % (dung = 0)',
    cls, protected_through, before_cnt, after_cnt, protected_changed;
end $$;
