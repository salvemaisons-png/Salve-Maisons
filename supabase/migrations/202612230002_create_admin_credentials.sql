create table public.admin_credentials (
  id smallint primary key check (id = 1),
  password_hash text not null,
  failed_attempts integer not null default 0 check (failed_attempts >= 0),
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.admin_credentials enable row level security;
revoke all on table public.admin_credentials from anon, authenticated;

comment on table public.admin_credentials is
  'Private password hash and login lockout state for the single Salve Maison admin account. Accessible only by trusted server-side operations.';
