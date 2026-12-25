-- partner_booking_details (docs/spec/03-database.md, Views; ADR 0017). The one shape a cafe sees bookings
-- in: what the counter needs, and nothing that says who the player is. No user_id, no actor ids, nothing
-- from profiles.
--
-- Clients never read it directly: select is revoked with the writes, so the partner functions, which
-- check the caller's role at the cafe, are the only way in. A function may still return this row type.
create view public.partner_booking_details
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
  ) as seats
from public.bookings b;

comment on view public.partner_booking_details is
  'A booking as its cafe sees it, without the player: the return type of the partner booking functions. Not readable by clients.';

revoke select, insert, update, delete, truncate, references, trigger
  on public.partner_booking_details
  from anon, authenticated;
