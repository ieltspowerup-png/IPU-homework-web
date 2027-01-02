-- Ngày khai giảng luôn là ngày của Buổi 1 thực tế.
create or replace function public.validate_class_start_on_schedule()
returns trigger language plpgsql as $$
begin
  if not (extract(dow from new.starts_on)::smallint = any(new.schedule_days)) then
    raise exception 'Ngày khai giảng phải thuộc lịch học của lớp để được ghi nhận là Buổi 1.';
  end if;
  return new;
end;
$$;

drop trigger if exists classes_validate_start_on_schedule on public.classes;
create trigger classes_validate_start_on_schedule
before insert or update of starts_on, schedule_days on public.classes
for each row execute function public.validate_class_start_on_schedule();
