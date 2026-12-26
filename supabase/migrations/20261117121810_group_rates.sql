-- Prices by the number of players on one station (docs/spec/03-database.md, Tables; ADR 0019). Cafes
-- charge more when two, three or four people share a console, so a tier may state a rate for each. A tier
-- without them has one rate per station, as before.

-- The kinds are those players share. PS4 is `other`.
alter table public.station_tiers
  add column group_rates_paise integer[] not null default '{}',
  add constraint station_tiers_group_rates check (
    cardinality(group_rates_paise) = 0
    or (
      kind in ('ps5', 'xbox', 'switch', 'other')
      and array_ndims(group_rates_paise) = 1
      and array_lower(group_rates_paise, 1) = 1
      and cardinality(group_rates_paise) <= 3
      and array_position(group_rates_paise, null) is null
      -- More players never cost less, so the hourly rate is also the tier's lowest. A comparison with
      -- an element that is not there is null, which a check lets through.
      and hourly_rate_paise <= group_rates_paise[1]
      and group_rates_paise[1] <= group_rates_paise[2]
      and group_rates_paise[2] <= group_rates_paise[3]
    )
  );

comment on column public.station_tiers.hourly_rate_paise is
  'Price per station per hour in integer paise; with group rates, the price for one player.';
comment on column public.station_tiers.group_rates_paise is
  'Price per station per hour for 2, 3 and 4 players on it, in that order; a station takes no more players than it has rates for. Empty when the price does not depend on the players.';

-- What was booked, copied like the hourly rate, so a booking alone says what it costs and why.
alter table public.bookings
  add column player_count smallint,
  add column group_rates_paise integer[] not null default '{}',
  add constraint bookings_player_count check (
    case
      when cardinality(group_rates_paise) = 0 then player_count is null
      else source = 'app'
        and player_count is not null
        and player_count between seat_count and seat_count * (cardinality(group_rates_paise) + 1)
    end
  );

comment on column public.bookings.player_count is
  'How many play in all, over seat_count stations as evenly as they go; null where the price did not depend on it, and on a counter block.';
comment on column public.bookings.group_rates_paise is
  'Copied from the tier at hold time with hourly_rate_paise.';
comment on column public.bookings.total_paise is
  'The sum over the stations of round(rate for the players on it * minutes / 60), computed in numeric; equals the domain quote().';

-- The views name their columns: Postgres expanded `b.*` when it made them, and `create or replace view`
-- only adds columns after the ones there are. It replaces the options too, so the `with` is repeated. The
-- grants stay.
create or replace view public.booking_details
with (security_invoker = true)
as
select
  b.id,
  b.cafe_id,
  b.tier_id,
  b.user_id,
  b.status,
  b.starts_at,
  b.ends_at,
  b.seat_count,
  b.hourly_rate_paise,
  b.cafe_slug,
  b.cafe_name,
  b.tier_name,
  b.tier_kind,
  b.total_paise,
  b.lock_fee_paise,
  b.hold_expires_at,
  b.source,
  b.created_at,
  b.updated_at,
  coalesce(
    (
      select jsonb_agg(
        jsonb_build_object(
          'station_id', bs.station_id,
          'station_label', bs.station_label,
          'released_at', bs.released_at
        )
        order by bs.station_label
      )
      from public.booking_seats bs
      where bs.booking_id = b.id
    ),
    '[]'::jsonb
  ) as seats,
  b.player_count,
  b.group_rates_paise
from public.bookings b;

comment on view public.booking_details is
  'A booking as its player sees it, plus seats: [{station_id, station_label, released_at}] ordered by label.';

create or replace view public.my_booking_details
with (security_invoker = true)
as
select d.*
from public.booking_details d
where d.user_id = (select auth.uid());

-- The desk needs to know how many are coming; the total already says what they were quoted.
create or replace view public.partner_booking_details
with (security_invoker = true)
as
select
  b.id,
  b.cafe_id,
  b.cafe_name,
  b.tier_id,
  b.tier_name,
  b.tier_kind,
  b.source,
  b.block_kind,
  b.note,
  b.status,
  b.starts_at,
  b.ends_at,
  b.seat_count,
  b.hourly_rate_paise,
  b.total_paise,
  b.hold_expires_at,
  b.created_at,
  b.acknowledged_at,
  b.checked_in_at,
  b.closed_at,
  b.cancel_reason,
  b.no_show_grace_minutes,
  coalesce(
    (
      select jsonb_agg(
        jsonb_build_object(
          'station_id', bs.station_id,
          'station_label', bs.station_label,
          'starts_at', lower(bs.during),
          'ends_at', upper(bs.during),
          'released_at', bs.released_at
        )
        order by bs.station_label, lower(bs.during)
      )
      from public.booking_seats bs
      where bs.booking_id = b.id
    ),
    '[]'::jsonb
  ) as seats,
  b.player_count
from public.bookings b;
