-- platform_operators, is_otp_session() and is_platform_operator() (docs/spec/03-database.md, Tables >
-- Partners and Functions > Access helpers; ADR 0014).

create table public.platform_operators (
  phone text primary key check (phone ~ '^[1-9][0-9]{6,14}$'),
  created_at timestamptz not null default now()
);

comment on table public.platform_operators is
  'The people who run the platform: owner powers at every cafe and a few of their own (ADR 0014). Rows are added and removed by hand; no migration, seed or other committed file inserts one.';
comment on column public.platform_operators.phone is
  'Digits without +, exactly as GoTrue stores auth.users.phone.';

-- No policy: only the security-definer functions read it.
alter table public.platform_operators enable row level security;

revoke insert, update, delete, truncate, references, trigger
  on public.platform_operators
  from anon, authenticated;

-- is_otp_session() returns boolean
--
-- Contract: true when the caller's access token says its session was opened with an SMS code. GoTrue
-- records the sign-in method on the session and repeats it in every refreshed token, as
-- `amr: [{"method": "otp", "timestamp": ...}]`. False for any other method, for claims without `amr`
-- and without claims. Every partner role check goes through it: someone who does not hold a SIM can
-- register its number with a password before the holder's first sign-in, and the holder's later code
-- sign-in confirms that same account and keeps the password, so the account proves nothing and only the
-- session does (ADR 0014). Security invoker; granted to nobody (the definer functions call it).
-- Errors: none.
create function public.is_otp_session()
returns boolean
language sql
stable
set search_path = public, extensions
as $$
  select coalesce(auth.jwt() -> 'amr', '[]'::jsonb) @> '[{"method": "otp"}]'::jsonb
$$;

revoke execute on function public.is_otp_session() from public, anon, authenticated;

-- is_platform_operator() returns boolean
--
-- Contract: whether the caller is an operator: a session opened with an SMS code, on an account whose
-- phone is confirmed and listed in platform_operators. It answers only for the caller, and it reads the
-- table on every call, so adding or deleting a row applies to the caller's next request. False without
-- a session. Security definer because clients cannot read platform_operators or auth.users. Granted to
-- authenticated.
-- Errors: none.
create function public.is_platform_operator()
returns boolean
language sql
stable
security definer
set search_path = public, extensions
as $$
  select public.is_otp_session()
    and exists (
      select 1
      from public.platform_operators o
      join auth.users u on u.phone = o.phone
      where u.id = (select auth.uid())
        and u.phone_confirmed_at is not null
    )
$$;

revoke execute on function public.is_platform_operator() from public, anon, authenticated;
grant execute on function public.is_platform_operator() to authenticated;
