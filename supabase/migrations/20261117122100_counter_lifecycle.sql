-- The visit at the counter: a squad arrives, does not come, or changes stations (docs/spec/03-database.md,
-- Functions > Counter; ADR 0016, ADR 0017). complete_booking, which ends it, came with the blocks. All
-- security definer, granted to authenticated only, and all of them return partner_booking_details.

-- check_in_booking(p_booking_id uuid) returns partner_booking_details
--
-- Contract: records that the squad of an app booking is at the desk, from 30 minutes before its start. It
-- can still be recorded up to 24 hours after the end, for a busy evening. Checking in also acknowledges
-- the booking, if nobody had: the cafe has clearly seen it. For owner, staff and operator. Audited
-- `check_in`.
--
-- Errors (SQLSTATE):
--   GG001  auth.uid() is null
--   GG007  no such booking, or the caller has no role at its cafe
--   GG008  a counter block; it is not confirmed; it was checked in before; more than 30 minutes before its
--          start; or it ended 24 hours ago or more
create function public.check_in_booking(p_booking_id uuid)
returns public.partner_booking_details
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_booking public.bookings%rowtype;
  v_role text;
  v_result public.partner_booking_details;
begin
  if auth.uid() is null then
    raise exception 'authentication required' using errcode = 'GG001';
  end if;

  select * into v_booking from public.bookings b where b.id = p_booking_id for update;
  if not found then
    raise exception 'booking not found' using errcode = 'GG007';
  end if;
  v_role := public.require_cafe_role(v_booking.cafe_id, array['owner', 'staff', 'operator']);

  if v_booking.source <> 'app' then
    raise exception 'a counter block is not checked in' using errcode = 'GG008';
  end if;
  if v_booking.status <> 'confirmed' then
    raise exception 'the booking is %', v_booking.status using errcode = 'GG008';
  end if;
  if v_booking.checked_in_at is not null then
    raise exception 'the booking was already checked in' using errcode = 'GG008';
  end if;
  if now() < v_booking.starts_at - interval '30 minutes' then
    raise exception 'check-in opens 30 minutes before the start' using errcode = 'GG008';
  end if;
  if v_booking.ends_at <= now() - interval '24 hours' then
    raise exception 'the booking ended more than 24 hours ago' using errcode = 'GG008';
  end if;

  -- Both acknowledged columns, or neither: whoever saw the booking first stays on it.
  update public.bookings
  set checked_in_at = now(),
      checked_in_by = auth.uid(),
      acknowledged_at = coalesce(acknowledged_at, now()),
      acknowledged_by = case when acknowledged_at is null then auth.uid() else acknowledged_by end
  where id = p_booking_id;

  perform public.partner_audit(v_booking.cafe_id, v_role, 'check_in', p_booking_id, '{}'::jsonb);
  select * into strict v_result from public.partner_booking_details d where d.id = p_booking_id;
  return v_result;
end;
$$;

revoke execute on function public.check_in_booking(uuid) from public, anon, authenticated;
grant execute on function public.check_in_booking(uuid) to authenticated;

-- mark_no_show(p_booking_id uuid) returns partner_booking_details
--
-- Contract: records that the squad of an app booking never came, once the grace period after its start is
-- over, and frees its stations at once. The grace period is the one the player was shown when booking; a
-- booking made before bookings kept one goes by the cafe's. Possible up to 24 hours after the end. For
-- owner, staff and operator. Audited `no_show`.
--
-- Errors (SQLSTATE):
--   GG001  auth.uid() is null
--   GG007  no such booking, or the caller has no role at its cafe
--   GG008  a counter block; it is not confirmed; it was checked in; its grace period is not over; or it
--          ended 24 hours ago or more
create function public.mark_no_show(p_booking_id uuid)
returns public.partner_booking_details
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_booking public.bookings%rowtype;
  v_role text;
  v_grace_minutes integer;
  v_result public.partner_booking_details;
begin
  if auth.uid() is null then
    raise exception 'authentication required' using errcode = 'GG001';
  end if;

  select * into v_booking from public.bookings b where b.id = p_booking_id for update;
  if not found then
    raise exception 'booking not found' using errcode = 'GG007';
  end if;
  v_role := public.require_cafe_role(v_booking.cafe_id, array['owner', 'staff', 'operator']);

  if v_booking.source <> 'app' then
    raise exception 'a counter block has no squad to miss' using errcode = 'GG008';
  end if;
  if v_booking.status <> 'confirmed' then
    raise exception 'the booking is %', v_booking.status using errcode = 'GG008';
  end if;
  if v_booking.checked_in_at is not null then
    raise exception 'the booking was checked in' using errcode = 'GG008';
  end if;
  select coalesce(v_booking.no_show_grace_minutes, c.no_show_grace_minutes)
  into strict v_grace_minutes
  from public.cafes c
  where c.id = v_booking.cafe_id;
  if now() < v_booking.starts_at + make_interval(mins => v_grace_minutes) then
    raise exception 'the squad has % minutes after the start to come', v_grace_minutes
      using errcode = 'GG008';
  end if;
  if v_booking.ends_at <= now() - interval '24 hours' then
    raise exception 'the booking ended more than 24 hours ago' using errcode = 'GG008';
  end if;

  update public.bookings
  set status = 'no_show', closed_at = now(), closed_by = auth.uid()
  where id = p_booking_id;
  update public.booking_seats
  set released_at = now()
  where booking_id = p_booking_id
    and released_at is null;

  perform public.partner_audit(v_booking.cafe_id, v_role, 'no_show', p_booking_id, '{}'::jsonb);
  select * into strict v_result from public.partner_booking_details d where d.id = p_booking_id;
  return v_result;
end;
$$;

revoke execute on function public.mark_no_show(uuid) from public, anon, authenticated;
grant execute on function public.mark_no_show(uuid) to authenticated;

-- move_booking_seat(p_booking_id uuid, p_from_station_id uuid, p_to_station_id uuid)
--   returns partner_booking_details
--
-- Contract: moves one station of a booking or block to another of its tier, for the time that is left.
-- Before the start the seat itself moves. Once it has started, the old seat ends now and a new one begins,
-- so the record keeps where the squad was. The new station may be one that the app does not sell. The
-- price does not change. For owner, staff and operator. Audited `move_seat`.
--
-- Errors (SQLSTATE):
--   GG001  auth.uid() is null
--   GG004  the new station is taken in that time; the message names it
--   GG005  the exclusion constraint fired, so a writer that did not take the tier lock was first
--   GG007  no such booking, or the caller has no role at its cafe
--   GG008  it is not confirmed, or it has ended
--   GG011  the booking does not hold p_from_station_id, or p_to_station_id is not a station of its tier in
--          service, or is one the booking has been on
--
-- Locks: the booking's row and then the tier, as extend_counter_block takes them. The new station is
-- looked at under the tier lock, which set_station_active takes as well.
create function public.move_booking_seat(
  p_booking_id uuid,
  p_from_station_id uuid,
  p_to_station_id uuid
)
returns public.partner_booking_details
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_booking public.bookings%rowtype;
  v_role text;
  v_seat public.booking_seats%rowtype;
  v_label text;
  v_during tstzrange;
  v_result public.partner_booking_details;
begin
  if auth.uid() is null then
    raise exception 'authentication required' using errcode = 'GG001';
  end if;

  select * into v_booking from public.bookings b where b.id = p_booking_id for update;
  if not found then
    raise exception 'booking not found' using errcode = 'GG007';
  end if;
  v_role := public.require_cafe_role(v_booking.cafe_id, array['owner', 'staff', 'operator']);

  if v_booking.status <> 'confirmed' then
    raise exception 'the booking is %', v_booking.status using errcode = 'GG008';
  end if;
  if v_booking.ends_at <= now() then
    raise exception 'the booking has ended' using errcode = 'GG008';
  end if;

  -- The tier lock and the lapsed holds, as in create_counter_block.
  perform pg_advisory_xact_lock(hashtext('station_tier'), hashtext(v_booking.tier_id::text));

  with lapsed as (
    update public.bookings
    set status = 'expired'
    where tier_id = v_booking.tier_id
      and status = 'held'
      and hold_expires_at <= now()
    returning id
  )
  update public.booking_seats
  set released_at = now()
  where released_at is null
    and booking_id in (select id from lapsed);

  select *
  into v_seat
  from public.booking_seats bs
  where bs.booking_id = p_booking_id
    and bs.station_id = p_from_station_id
    and bs.released_at is null;
  if not found then
    raise exception 'from_station: is not one the booking holds' using errcode = 'GG011';
  end if;
  select s.label
  into v_label
  from public.stations s
  where s.id = p_to_station_id
    and s.tier_id = v_booking.tier_id
    and s.is_active;
  if not found then
    raise exception 'to_station: must be a station of this tier that is in service'
      using errcode = 'GG011';
  end if;
  -- booking_seats is unique on booking and station, so a squad cannot go back to one it left.
  if exists (
    select 1
    from public.booking_seats bs
    where bs.booking_id = p_booking_id
      and bs.station_id = p_to_station_id
  ) then
    raise exception 'to_station: the booking has been on % already', v_label using errcode = 'GG011';
  end if;

  v_during := tstzrange(greatest(lower(v_seat.during), now()), upper(v_seat.during), '[)');
  if exists (
    select 1
    from public.booking_seats bs
    where bs.station_id = p_to_station_id
      and bs.released_at is null
      and bs.during && v_during
  ) then
    raise exception '% is taken then', v_label using errcode = 'GG004';
  end if;

  begin
    if lower(v_seat.during) > now() then
      update public.booking_seats
      set station_id = p_to_station_id, station_label = v_label
      where id = v_seat.id;
    else
      update public.booking_seats set released_at = now() where id = v_seat.id;
      insert into public.booking_seats (booking_id, station_id, station_label, during)
      values (p_booking_id, p_to_station_id, v_label, v_during);
    end if;
  exception
    when exclusion_violation then
      raise exception 'seat conflict, please retry' using errcode = 'GG005';
  end;

  perform public.partner_audit(
    v_booking.cafe_id, v_role, 'move_seat', p_booking_id,
    jsonb_build_object('from_station_id', p_from_station_id, 'to_station_id', p_to_station_id)
  );
  select * into strict v_result from public.partner_booking_details d where d.id = p_booking_id;
  return v_result;
end;
$$;

revoke execute on function public.move_booking_seat(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.move_booking_seat(uuid, uuid, uuid) to authenticated;
