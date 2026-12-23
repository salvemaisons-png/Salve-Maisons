create extension if not exists pgcrypto;

create type public.booking_status as enum (
  'pending_payment',
  'paid',
  'confirmed',
  'completed',
  'cancelled',
  'payment_failed'
);

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  customer_name text not null check (char_length(customer_name) between 2 and 120),
  customer_phone text not null check (char_length(customer_phone) between 5 and 40),
  customer_email text,
  item_type text not null check (item_type in ('service', 'package')),
  item_id text not null,
  item_name text not null,
  amount_ngn integer not null check (amount_ngn > 0),
  preferred_date date not null,
  preferred_time time not null,
  service_address text not null,
  customer_notes text,
  status public.booking_status not null default 'pending_payment',
  bachs_checkout_id text unique,
  bachs_payment_id text unique,
  paid_at timestamptz,
  confirmed_at timestamptz,
  completed_at timestamptz,
  admin_notes text
);

create index bookings_created_at_idx on public.bookings (created_at desc);
create index bookings_status_date_idx on public.bookings (status, preferred_date);

alter table public.bookings enable row level security;

revoke all on table public.bookings from anon, authenticated;

comment on table public.bookings is
  'Private booking records. Access only through trusted server-side operations using the Supabase service role; never expose that key in the browser.';
