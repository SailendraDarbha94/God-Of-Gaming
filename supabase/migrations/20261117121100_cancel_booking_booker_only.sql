-- cancel_booking for the booker only and until the start, and confirm_booking safe for rows without a
-- user (docs/spec/03-database.md, Functions; ADR 0015, ADR 0016). Same signatures, return types and
-- grants as migrations 20261104122300 and 20261104122400.

-- cancel_booking(p_booking_id uuid) returns booking_details
--
-- Contract: the player who booked cancels a held or confirmed booking before it starts: status =
-- cancelled, closed_at and closed_by set, and released_at = now() on its unreleased seats, which frees
-- the stations for the exclusion constraint. From its start a booking is resolved at the counter
-- (check-in, no-show, or the cafe's own cancellation), so a squad cannot free a seat it is sitting at or
-- turn a no-show into a cancellation. A cafe member has no power here; the cafe cancels through its own
-- function, with a reason and an audit row. Rows are never deleted. Race-safe: the row is locked with
-- `for update` before the checks. Security definer; granted to authenticated only.
--
-- Errors (SQLSTATE):
--   GG001  auth.uid() is null
--   GG007  no such booking, or the caller did not make it. `is distinct from`, because `<>` is null for a
--          counter block, whose user_id is null, and plpgsql's `if` would let any caller through
--   GG008  status is not held or confirmed, the squad has checked in, or the start has passed
create or replace function public.cancel_booking(p_booking_id uuid)
returns public.booking_details
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_user_id uuid := auth.uid();
  v_booking public.bookings%rowtype;
  v_result public.booking_details;
begin
  if v_user_id is null then
    raise exception 'authentication required' using errcode = 'GG001';
  end if;

  select * into v_booking from public.bookings where id = p_booking_id for update;
  if not found or v_booking.user_id is distinct from v_user_id then
    raise exception 'booking not found' using errcode = 'GG007';
  end if;

  if v_booking.status not in ('held', 'confirmed') then
    raise exception 'booking cannot be cancelled from its current state' using errcode = 'GG008';
  end if;

  if v_booking.checked_in_at is not null or now() >= v_booking.starts_at then
    raise exception 'booking has started, ask at the counter' using errcode = 'GG008';
  end if;

  update public.bookings
  set status = 'cancelled',
      closed_at = now(),
      closed_by = v_user_id
  where id = p_booking_id;

  update public.booking_seats
  set released_at = now()
  where booking_id = p_booking_id
    and released_at is null;

  select * into strict v_result from public.booking_details where id = p_booking_id;
  return v_result;
end;
$$;

revoke execute on function public.cancel_booking(uuid) from public, anon, authenticated;
grant execute on function public.cancel_booking(uuid) to authenticated;

-- confirm_booking(p_booking_id uuid) returns booking_details
--
-- Contract: unchanged from migration 20261104122300: the booking's owner turns a live hold into a
-- confirmed booking. Only the owner test changes, to `is distinct from`, so a counter block answers GG007
-- like any booking that is not the caller's, and a row without a user can be confirmed by nobody.
--
-- Errors (SQLSTATE):
--   GG001  auth.uid() is null
--   GG007  no such booking, or it does not belong to the caller
--   GG008  status is not held, or the hold has lapsed (hold_expires_at <= now())
create or replace function public.confirm_booking(p_booking_id uuid)
returns public.booking_details
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_user_id uuid := auth.uid();
  v_booking public.bookings%rowtype;
  v_result public.booking_details;
begin
  if v_user_id is null then
    raise exception 'authentication required' using errcode = 'GG001';
  end if;

  select * into v_booking from public.bookings where id = p_booking_id for update;
  if not found or v_booking.user_id is distinct from v_user_id then
    raise exception 'booking not found' using errcode = 'GG007';
  end if;

  if v_booking.status <> 'held'
     or v_booking.hold_expires_at is null
     or v_booking.hold_expires_at <= now() then
    raise exception 'booking is not a live hold' using errcode = 'GG008';
  end if;

  update public.bookings
  set status = 'confirmed',
      hold_expires_at = null
  where id = p_booking_id;

  select * into strict v_result from public.booking_details where id = p_booking_id;
  return v_result;
end;
$$;

revoke execute on function public.confirm_booking(uuid) from public, anon, authenticated;
grant execute on function public.confirm_booking(uuid) to authenticated;

-- Migration 20261117120000 said cancel_booking still accepts a member of the booking's cafe.
comment on table public.cafe_members is
  'Owners and staff of a cafe. A membership opens the partner functions for that cafe and nothing else: no booking is readable or cancellable through the player''s functions (ADR 0017).';
