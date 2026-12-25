-- partner_terms_acceptances (docs/spec/03-database.md, Tables > Partners). One row per acceptance of the
-- partner terms by an owner; history is kept. The paper copy signed at the visit is the primary record.

create table public.partner_terms_acceptances (
  id uuid primary key default gen_random_uuid(),
  cafe_id uuid not null references public.cafes (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  terms_version text not null check (terms_version ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}(-[a-z0-9]+)*$'),
  accepted_at timestamptz not null default now()
);

comment on table public.partner_terms_acceptances is
  'Who accepted which version of the partner terms for a cafe, and when. The signed paper copy is the primary record.';
comment on column public.partner_terms_acceptances.terms_version is
  'The date of the text, with an optional suffix: 2026-11-17-draft.';

create index partner_terms_acceptances_cafe_id_idx on public.partner_terms_acceptances (cafe_id);

-- No policy: clients read zero rows.
alter table public.partner_terms_acceptances enable row level security;

revoke insert, update, delete, truncate, references, trigger
  on public.partner_terms_acceptances
  from anon, authenticated;
