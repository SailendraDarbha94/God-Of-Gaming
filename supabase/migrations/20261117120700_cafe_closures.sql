-- cafe_closures (docs/spec/03-database.md, Tables > Partners; ADR 0016). Dated exceptions to the weekly
-- cafe_hours: a holiday, a private event, a power cut. Closures of one cafe may overlap each other.

create table public.cafe_closures (
  id uuid primary key default gen_random_uuid(),
  cafe_id uuid not null references public.cafes (id) on delete cascade,
  -- The infinity checks matter: an unbounded range has a null length, and a null check passes.
  during tstzrange not null check (
    not isempty(during)
    and not lower_inf(during)
    and not upper_inf(during)
    and upper(during) - lower(during) <= interval '14 days'
  ),
  note text check (note is null or (char_length(note) <= 120 and not public.has_phone_number(note))),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

comment on table public.cafe_closures is
  'When a cafe is closed despite its weekly hours: during = [starts, ends), at most 14 days.';
comment on column public.cafe_closures.note is 'For the cafe''s own people; may not hold a phone number.';

create index cafe_closures_cafe_id_idx on public.cafe_closures (cafe_id);

-- No policy: clients read zero rows.
alter table public.cafe_closures enable row level security;

revoke insert, update, delete, truncate, references, trigger
  on public.cafe_closures
  from anon, authenticated;
