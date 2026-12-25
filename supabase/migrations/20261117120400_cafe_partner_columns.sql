-- Partner columns on cafes, stations and station_tiers (docs/spec/03-database.md, Tables > Catalog;
-- ADR 0016). The new columns of a live cafe are public under the existing policies, which is intended:
-- the player app shows the notice and grace periods. Nothing enforces them yet: create_booking and
-- get_availability apply them from milestone M2.

alter table public.cafes
  add column app_bookings_enabled boolean not null default false,
  add column app_notice_minutes smallint not null default 180
    check (app_notice_minutes between 30 and 1440 and app_notice_minutes % 30 = 0),
  add column no_show_grace_minutes smallint not null default 15
    check (no_show_grace_minutes between 5 and 60),
  add column first_published_at timestamptz,
  add column app_bookings_approved_at timestamptz,
  add column suspended_at timestamptz;

comment on column public.cafes.app_bookings_enabled is
  'Whether players can book here in the app. False with status = live means listed only (ADR 0016).';
comment on column public.cafes.app_notice_minutes is
  'No app booking starts sooner than this many minutes from now.';
comment on column public.cafes.no_show_grace_minutes is
  'Minutes after the start before the cafe may mark a no-show; shown to players.';
comment on column public.cafes.first_published_at is
  'Set when the cafe first goes live; from then on the slug is frozen, because links and bookings carry it.';
comment on column public.cafes.app_bookings_approved_at is
  'Set by an operator once the counter has passed a test booking; an owner can switch app bookings on only while it is set.';
comment on column public.cafes.suspended_at is
  'Set by an operator to stop a cafe: while it is set, nobody can list it or switch app bookings on.';

alter table public.stations
  add column is_app_bookable boolean not null default false;

comment on column public.stations.is_app_bookable is
  'The owner''s pledge: this station may be sold in the app (ADR 0016).';

-- `strict`, because in the default lax mode the filter looks inside an array, so {"gpu": ["RTX 4060"]}
-- would pass although the value is not a string. The last argument turns the error strict mode raises
-- on anything but an object into null; the first condition refuses those rows.
alter table public.station_tiers
  add constraint station_tiers_specs_flat check (
    jsonb_typeof(specs) = 'object'
    and not jsonb_path_exists(specs, 'strict $.* ? (@.type() != "string")', '{}', true)
  );
