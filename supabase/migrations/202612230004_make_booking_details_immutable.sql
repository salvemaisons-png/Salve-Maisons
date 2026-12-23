create or replace function public.prevent_booking_detail_changes()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if row(
    new.created_at,
    new.customer_name,
    new.customer_phone,
    new.customer_email,
    new.item_type,
    new.item_id,
    new.item_name,
    new.amount_ngn,
    new.listed_price,
    new.preferred_date,
    new.preferred_time,
    new.service_address,
    new.customer_notes
  ) is distinct from row(
    old.created_at,
    old.customer_name,
    old.customer_phone,
    old.customer_email,
    old.item_type,
    old.item_id,
    old.item_name,
    old.amount_ngn,
    old.listed_price,
    old.preferred_date,
    old.preferred_time,
    old.service_address,
    old.customer_notes
  ) then
    raise exception 'Submitted booking details are immutable';
  end if;

  return new;
end;
$$;

create trigger bookings_prevent_detail_changes
before update on public.bookings
for each row
execute function public.prevent_booking_detail_changes();

comment on function public.prevent_booking_detail_changes() is
  'Prevents edits to submitted booking details while allowing payment and workflow fields to change.';
