-- partner_audit_log (docs/spec/03-database.md, Tables > Partners; ADR 0015). Written by
-- partner_audit() from the partner functions; no app reads it in this iteration.

create table public.partner_audit_log (
  id uuid primary key default gen_random_uuid(),
  cafe_id uuid references public.cafes (id) on delete cascade,
  actor_id uuid references auth.users (id) on delete set null,
  actor_role text not null check (actor_role in ('owner', 'staff', 'operator')),
  action text not null,
  subject_id uuid,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);

comment on table public.partner_audit_log is
  'What cafe members and operators changed, one row per audited action. Written only by partner_audit().';
comment on column public.partner_audit_log.cafe_id is 'Null for an action without a cafe.';
comment on column public.partner_audit_log.subject_id is
  'The row the action was about (a booking, invite, tier, ...); no foreign key, so the entry outlives it.';
comment on column public.partner_audit_log.details is
  'Field names and ids only: never a phone number, never free text a person typed.';

create index partner_audit_log_cafe_id_created_at_idx on public.partner_audit_log (cafe_id, created_at desc);

-- No policy: clients read zero rows.
alter table public.partner_audit_log enable row level security;

revoke insert, update, delete, truncate, references, trigger
  on public.partner_audit_log
  from anon, authenticated;
