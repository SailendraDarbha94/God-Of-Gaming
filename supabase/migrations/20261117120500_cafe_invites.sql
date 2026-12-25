-- cafe_invites (docs/spec/03-database.md, Tables > Partners). An invitation to join a cafe, addressed to
-- a phone number; accept_cafe_invites() turns it into a cafe_members row when that number signs in.

create table public.cafe_invites (
  id uuid primary key default gen_random_uuid(),
  cafe_id uuid not null references public.cafes (id) on delete cascade,
  phone text not null check (phone ~ '^91[6-9][0-9]{9}$'),
  role public.cafe_member_role not null,
  invited_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  accepted_at timestamptz,
  accepted_by uuid references auth.users (id) on delete set null,
  revoked_at timestamptz,
  revoked_by uuid references auth.users (id) on delete set null,
  constraint cafe_invites_one_outcome check (accepted_at is null or revoked_at is null)
);

comment on table public.cafe_invites is
  'Invitations to join a cafe, by phone number. Pending = not accepted, not revoked and not expired.';
comment on column public.cafe_invites.phone is
  'An Indian mobile number as digits without +, the form GoTrue stores in auth.users.phone.';

-- One open invitation per cafe and number. An index predicate cannot call now(), so an expired invite
-- keeps its slot until invite_cafe_member (M2) revokes it.
create unique index cafe_invites_pending_key
  on public.cafe_invites (cafe_id, phone)
  where accepted_at is null and revoked_at is null;

-- accept_cafe_invites() looks up by phone.
create index cafe_invites_pending_phone_idx
  on public.cafe_invites (phone)
  where accepted_at is null and revoked_at is null;

-- No policy: clients read zero rows.
alter table public.cafe_invites enable row level security;

revoke insert, update, delete, truncate, references, trigger
  on public.cafe_invites
  from anon, authenticated;
