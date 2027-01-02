-- IPU 31 — Gán giáo án và revision cho từng lớp
-- Class ID stays stable. Only its curriculum/revision pointer changes.

create or replace function public.assign_curriculum_revision_to_class(
  target_class_id text,
  target_curriculum_id text,
  target_revision_id uuid,
  rollout_note text default ''
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not (
    public.has_ipu_role('academic')
    or public.has_ipu_role('superintendent')
  ) then
    raise exception 'Bạn không có quyền đổi giáo án của lớp.';
  end if;

  if not exists (
    select 1 from public.curricula
    where curriculum_id = target_curriculum_id
  ) then
    raise exception 'Không tìm thấy giáo án.';
  end if;

  if not exists (
    select 1 from public.curriculum_revisions
    where id = target_revision_id
      and curriculum_id = target_curriculum_id
      and status <> 'archived'
  ) then
    raise exception 'Revision không thuộc giáo án đã chọn hoặc đã được lưu trữ.';
  end if;

  update public.classes
  set curriculum_id = target_curriculum_id,
      updated_at = now()
  where class_id = target_class_id;

  if not found then
    raise exception 'Không tìm thấy lớp.';
  end if;

  perform public.apply_curriculum_revision_to_class(
    target_class_id,
    target_revision_id,
    coalesce(rollout_note, 'Đổi giáo án/revision cho lớp')
  );
end;
$$;

grant execute on function public.assign_curriculum_revision_to_class(text, text, uuid, text)
to authenticated;
