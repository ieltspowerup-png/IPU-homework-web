-- Persist the advisor's completion of the pre-course-end care reminder.
-- Existing class-management RLS policies grant this field through classes.
alter table public.classes
  add column if not exists upsell_cared_at timestamptz,
  add column if not exists upsell_cared_by uuid references public.accounts(id) on delete set null;
