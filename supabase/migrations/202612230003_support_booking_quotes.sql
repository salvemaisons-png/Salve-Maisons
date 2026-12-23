alter table public.bookings
  alter column amount_ngn drop not null,
  drop constraint if exists bookings_amount_ngn_check,
  add column if not exists listed_price text;

comment on column public.bookings.amount_ngn is
  'Exact numeric price where known; null when the listed service has multiple durations or requires a custom quote.';

comment on column public.bookings.listed_price is
  'Price label shown to the customer when they submitted the booking request.';
