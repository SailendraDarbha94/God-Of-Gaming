-- What the counter does on its board: blocks for walk-ins and the rest of its floor, ending and extending
-- them, and cancelling a booking as the cafe; with it, the founder's view of the bookings cafes cancelled
-- (docs/spec/03-database.md, Functions > Counter and Operator; ADR 0016, ADR 0017). All security definer,
-- granted to authenticated only, and all of them return partner_booking_details. A block is a booking
-- with source = counter, so get_availability and create_booking leave its stations out as they are.

-- create_counter_block(p_cafe_id uuid, p_tier_id uuid, p_duration_minutes integer,
--   p_kind booking_block_kind, p_station_ids uuid[] = null, p_seat_count integer = null,
--   p_starts_at timestamptz = null, p_note text = null) returns partner_booking_details
--
-- Contract: takes stations of one tier out of what the app can sell, confirmed at once, with no player and
-- no price. Either the caller names the stations, or gives a number and the database picks free ones, the
-- stations the app does not sell first and then by label. No start means the current minute. It ignores
-- the opening hours, closures, the app-bookings switch and the cafe's status, because the counter knows
-- its own floor, and counts towards nobody's caps. For owner, staff and operator. Audited `create_block`,
-- without the note.
--
-- Errors (SQLSTATE):
--   GG001  auth.uid() is null
--   GG004  a named station is taken then, and the message names the first; or too few are free to pick from
--   GG005  the exclusion constraint fired, so a writer that did not take the tier lock was first
--   GG007  the caller has no role at the cafe, or there is no such cafe
--   GG011  no kind; a tier of another cafe; not exactly one of 1 to 50 different stations and a number from
--          1 to 50; a station that is not an active one of the tier; a duration that is not 15 to 720
--          minutes in steps of 15; a start more than 5 minutes ago or 30 days ahead; a note longer than 200
--          characters or with a phone number
create function public.create_counter_block(
  p_cafe_id uuid,
  p_tier_id uuid,
  p_duration_minutes integer,
  p_kind public.booking_block_kind,
  p_station_ids uuid[] default null,
  p_seat_count integer default null,
  p_starts_at timestamptz default null,
  p_note text default null
)
returns public.partner_booking_details
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_role text := public.require_cafe_role(p_cafe_id, array['owner', 'staff', 'operator']);
  v_note text := nullif(btrim(p_note), '');
  v_starts_at timestamptz := coalesce(p_starts_at, date_trunc('minute', now()));
  v_tier public.station_tiers%rowtype;
  v_cafe public.cafes%rowtype;
  v_during tstzrange;
  v_station_ids uuid[];
  v_busy_label text;
  v_booking_id uuid;
  v_result public.partner_booking_details;
begin
  -- 1. request shape (COUNTER_RULES in @gog/domain pins the same numbers). `is not true`, so nulls fail.
  if p_kind is null then
    raise exception 'kind: is required' using errcode = 'GG011';
  end if;
  select * into v_tier from public.station_tiers t where t.id = p_tier_id and t.cafe_id = p_cafe_id;
  if not found then
    raise exception 'tier: is not one of this cafe' using errcode = 'GG011';
  end if;
  if num_nonnulls(p_station_ids, p_seat_count) <> 1 then
    raise exception 'stations: give either the stations or a number of them' using errcode = 'GG011';
  end if;
  if p_station_ids is not null and (
    cardinality(p_station_ids) between 1 and 50
    and cardinality(p_station_ids) = (select count(distinct s.id) from unnest(p_station_ids) as s (id))
  ) is not true then
    raise exception 'stations: must be 1 to 50 different ones' using errcode = 'GG011';
  end if;
  if p_seat_count not between 1 and 50 then
    raise exception 'seat_count: must be 1 to 50' using errcode = 'GG011';
  end if;
  if (p_duration_minutes between 15 and 720 and p_duration_minutes % 15 = 0) is not true then
    raise exception 'duration_minutes: must be 15 to 720, in steps of 15' using errcode = 'GG011';
  end if;
  if p_starts_at < now() - interval '5 minutes' then
    raise exception 'starts_at: may not be more than 5 minutes ago' using errcode = 'GG011';
  end if;
  if p_starts_at > now() + interval '30 days' then
    raise exception 'starts_at: must be within 30 days' using errcode = 'GG011';
  end if;
  if char_length(v_note) > 200 then
    raise exception 'note: at most 200 characters' using errcode = 'GG011';
  end if;
  if public.has_phone_number(v_note) then
    raise exception 'note: may not hold a phone number' using errcode = 'GG011';
  end if;
  v_during := tstzrange(v_starts_at, v_starts_at + make_interval(mins => p_duration_minutes), '[)');

  -- 2. serialise allocation for this tier until commit or rollback, then free what lapsed holds still
  --    keep, as create_booking does in its step 6a, so that no walk-in waits for the sweeper
  perform pg_advisory_xact_lock(hashtext('station_tier'), hashtext(p_tier_id::text));

  with lapsed as (
    update public.bookings
    set status = 'expired'
    where tier_id = p_tier_id
      and status = 'held'
      and hold_expires_at <= now()
    returning id
  )
  update public.booking_seats
  set released_at = now()
  where released_at is null
    and booking_id in (select id from lapsed);

  -- 3. the stations, under a fresh snapshot
  if p_station_ids is not null then
    if (
      select count(*)
      from public.stations s
      where s.id = any (p_station_ids)
        and s.tier_id = p_tier_id
        and s.is_active
    ) <> cardinality(p_station_ids) then
      raise exception 'stations: each must be a station of this tier that is in service'
        using errcode = 'GG011';
    end if;

    select s.label
    into v_busy_label
    from public.stations s
    where s.id = any (p_station_ids)
      and exists (
        select 1
        from public.booking_seats bs
        where bs.station_id = s.id
          and bs.released_at is null
          and bs.during && v_during
      )
    order by s.label
    limit 1;
    if found then
      raise exception '% is taken then', v_busy_label using errcode = 'GG004';
    end if;
    v_station_ids := p_station_ids;
  else
    v_station_ids := array(
      select s.id
      from public.stations s
      where s.tier_id = p_tier_id
        and s.is_active
        and not exists (
          select 1
          from public.booking_seats bs
          where bs.station_id = s.id
            and bs.released_at is null
            and bs.during && v_during
        )
      order by s.is_app_bookable, s.label
      limit p_seat_count
    );
    if cardinality(v_station_ids) < p_seat_count then
      raise exception 'only % free then', cardinality(v_station_ids) using errcode = 'GG004';
    end if;
  end if;

  -- 4. the block and its seats
  select * into strict v_cafe from public.cafes c where c.id = p_cafe_id;
  begin
    insert into public.bookings (
      cafe_id, tier_id, user_id, status, starts_at, ends_at, seat_count,
      hourly_rate_paise, cafe_slug, cafe_name, tier_name, tier_kind, total_paise, source,
      block_kind, note, created_by, acknowledged_at, acknowledged_by
    )
    values (
      p_cafe_id, p_tier_id, null, 'confirmed', lower(v_during), upper(v_during), cardinality(v_station_ids),
      0, v_cafe.slug, v_cafe.name, v_tier.name, v_tier.kind, 0, 'counter',
      p_kind, v_note, auth.uid(), now(), auth.uid()
    )
    returning id into v_booking_id;

    insert into public.booking_seats (booking_id, station_id, station_label, during)
    select v_booking_id, s.id, s.label, v_during
    from public.stations s
    where s.id = any (v_station_ids);
  exception
    when exclusion_violation then
      raise exception 'seat conflict, please retry' using errcode = 'GG005';
  end;

  -- 5.
  perform public.partner_audit(
    p_cafe_id, v_role, 'create_block', v_booking_id,
    jsonb_build_object(
      'kind', p_kind, 'minutes', p_duration_minutes, 'seat_count', cardinality(v_station_ids)
    )
  );
  select * into strict v_result from public.partner_booking_details d where d.id = v_booking_id;
  return v_result;
end;
$$;

revoke execute on function public.create_counter_block(uuid, uuid, integer, public.booking_block_kind, uuid[], integer, timestamptz, text) from public, anon, authenticated;
grant execute on function public.create_counter_block(uuid, uuid, integer, public.booking_block_kind, uuid[], integer, timestamptz, text) to authenticated;

-- extend_counter_block(p_booking_id uuid, p_minutes integer) returns partner_booking_details
--
-- Contract: moves the end of a block, on every station it still holds, when they are all free for the time
-- added. A block that ended at most 30 minutes ago can still be extended, from its old end, because that is
-- when the counter notices. An app booking is never extended: a block after it keeps the price the squad
-- agreed to. For owner, staff and operator. Audited `extend_block`.
--
-- Errors (SQLSTATE):
--   GG001  auth.uid() is null
--   GG004  a station is taken in the time added; the message names it and when that starts
--   GG005  the exclusion constraint fired, so a writer that did not take the tier lock was first
--   GG007  no such booking, or the caller has no role at its cafe
--   GG008  an app booking, a block that was ended or cancelled, or one that ended more than 30 minutes ago
--   GG011  p_minutes is not 15 to 240 in steps of 15
create function public.extend_counter_block(p_booking_id uuid, p_minutes integer)
returns public.partner_booking_details
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_booking public.bookings%rowtype;
  v_role text;
  v_new_end timestamptz;
  v_label text;
  v_from timestamptz;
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

  if v_booking.source <> 'counter' then
    raise exception 'an app booking is not extended, block the station after it' using errcode = 'GG008';
  end if;
  if v_booking.status <> 'confirmed' then
    raise exception 'the block is %', v_booking.status using errcode = 'GG008';
  end if;
  if v_booking.ends_at < now() - interval '30 minutes' then
    raise exception 'the block ended more than 30 minutes ago' using errcode = 'GG008';
  end if;
  if (p_minutes between 15 and 240 and p_minutes % 15 = 0) is not true then
    raise exception 'minutes: must be 15 to 240, in steps of 15' using errcode = 'GG011';
  end if;
  v_new_end := v_booking.ends_at + make_interval(mins => p_minutes);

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

  select mine.station_label, lower(other.during)
  into v_label, v_from
  from public.booking_seats mine
  join public.booking_seats other
    on other.station_id = mine.station_id
   and other.booking_id <> mine.booking_id
   and other.released_at is null
   and other.during && tstzrange(v_booking.ends_at, v_new_end, '[)')
  where mine.booking_id = p_booking_id
    and mine.released_at is null
  order by lower(other.during), mine.station_label
  limit 1;
  if found then
    raise exception '% is taken from %',
      v_label, to_char(v_from at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI"Z"')
      using errcode = 'GG004';
  end if;

  begin
    update public.booking_seats
    set during = tstzrange(lower(during), v_new_end, '[)')
    where booking_id = p_booking_id
      and released_at is null;
  exception
    when exclusion_violation then
      raise exception 'seat conflict, please retry' using errcode = 'GG005';
  end;
  update public.bookings set ends_at = v_new_end where id = p_booking_id;

  perform public.partner_audit(
    v_booking.cafe_id, v_role, 'extend_block', p_booking_id, jsonb_build_object('minutes', p_minutes)
  );
  select * into strict v_result from public.partner_booking_details d where d.id = p_booking_id;
  return v_result;
end;
$$;

revoke execute on function public.extend_counter_block(uuid, integer) from public, anon, authenticated;
grant execute on function public.extend_counter_block(uuid, integer) to authenticated;

-- complete_booking(p_booking_id uuid) returns partner_booking_details
--
-- Contract: records that the time is over. Before its end this is "end early": the stations it still
-- holds are free from now, and the times stay as they were agreed. An app booking must have been checked
-- in; one whose squad never came is a no-show instead. For owner, staff and operator. Audited `complete`.
--
-- Errors (SQLSTATE):
--   GG001  auth.uid() is null
--   GG007  no such booking, or the caller has no role at its cafe
--   GG008  it is not confirmed, or it is an app booking that was not checked in
create function public.complete_booking(p_booking_id uuid)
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

  if v_booking.status <> 'confirmed' then
    raise exception 'the booking is %', v_booking.status using errcode = 'GG008';
  end if;
  if v_booking.source = 'app' and v_booking.checked_in_at is null then
    raise exception 'the booking was not checked in' using errcode = 'GG008';
  end if;

  update public.bookings
  set status = 'completed', closed_at = now(), closed_by = auth.uid()
  where id = p_booking_id;
  if now() < v_booking.ends_at then
    update public.booking_seats
    set released_at = now()
    where booking_id = p_booking_id
      and released_at is null;
  end if;

  perform public.partner_audit(v_booking.cafe_id, v_role, 'complete', p_booking_id, '{}'::jsonb);
  select * into strict v_result from public.partner_booking_details d where d.id = p_booking_id;
  return v_result;
end;
$$;

revoke execute on function public.complete_booking(uuid) from public, anon, authenticated;
grant execute on function public.complete_booking(uuid) to authenticated;

-- cafe_cancel_booking(p_booking_id uuid, p_reason text = null) returns partner_booking_details
--
-- Contract: the cafe cancels an app booking or a block of its own, and its stations are free at once. The
-- player reads the reason on their booking, so an app booking needs one; a blank reason is none. A hold
-- can be cancelled too, while it is live. cancel_booking stays the booker's. For owner, staff and
-- operator. Audited `cafe_cancel`, without the reason.
--
-- Errors (SQLSTATE):
--   GG001  auth.uid() is null
--   GG007  no such booking, or the caller has no role at its cafe
--   GG008  it is not confirmed or a live hold, was checked in, or has ended
--   GG011  no reason for an app booking, or one that is not 3 to 200 characters or holds a phone number
create function public.cafe_cancel_booking(p_booking_id uuid, p_reason text default null)
returns public.partner_booking_details
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_booking public.bookings%rowtype;
  v_role text;
  v_reason text := nullif(btrim(p_reason), '');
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

  if v_booking.status not in ('held', 'confirmed') then
    raise exception 'the booking is %', v_booking.status using errcode = 'GG008';
  end if;
  if v_booking.status = 'held' and v_booking.hold_expires_at <= now() then
    raise exception 'the hold has expired' using errcode = 'GG008';
  end if;
  if v_booking.checked_in_at is not null then
    raise exception 'the booking was checked in' using errcode = 'GG008';
  end if;
  if v_booking.ends_at <= now() then
    raise exception 'the booking has ended' using errcode = 'GG008';
  end if;

  if v_reason is null and v_booking.source = 'app' then
    raise exception 'reason: is required, the player reads it' using errcode = 'GG011';
  end if;
  if char_length(v_reason) not between 3 and 200 then
    raise exception 'reason: must be 3 to 200 characters' using errcode = 'GG011';
  end if;
  if public.has_phone_number(v_reason) then
    raise exception 'reason: may not hold a phone number' using errcode = 'GG011';
  end if;

  update public.bookings
  set status = 'cancelled', cancel_reason = v_reason, closed_at = now(), closed_by = auth.uid()
  where id = p_booking_id;
  update public.booking_seats
  set released_at = now()
  where booking_id = p_booking_id
    and released_at is null;

  perform public.partner_audit(v_booking.cafe_id, v_role, 'cafe_cancel', p_booking_id, '{}'::jsonb);
  select * into strict v_result from public.partner_booking_details d where d.id = p_booking_id;
  return v_result;
end;
$$;

revoke execute on function public.cafe_cancel_booking(uuid, text) from public, anon, authenticated;
grant execute on function public.cafe_cancel_booking(uuid, text) to authenticated;

-- operator_cafe_cancellations(p_since_hours integer default 24) returns setof partner_booking_details
--
-- Contract: the app bookings that a cafe, not the player, cancelled within that many hours and whose start
-- is still to come or less than an hour ago, soonest first, so that the founder can ring the squad. The
-- cafe's cancellations are the ones with a reason: cancel_booking records none. For operators.
--
-- Errors (SQLSTATE):
--   GG001  auth.uid() is null
--   GG010  the caller is not an operator
--   GG011  p_since_hours is not from 1 to 168
create function public.operator_cafe_cancellations(p_since_hours integer default 24)
returns setof public.partner_booking_details
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
begin
  if auth.uid() is null then
    raise exception 'authentication required' using errcode = 'GG001';
  end if;
  if not public.is_platform_operator() then
    raise exception 'operators only' using errcode = 'GG010';
  end if;
  if (p_since_hours between 1 and 168) is not true then
    raise exception 'hours: must be from 1 to 168' using errcode = 'GG011';
  end if;

  return query
    select d.*
    from public.partner_booking_details d
    where d.source = 'app'
      and d.status = 'cancelled'
      and d.cancel_reason is not null
      and d.closed_at >= now() - make_interval(hours => p_since_hours)
      and d.starts_at > now() - interval '1 hour'
    order by d.starts_at, d.created_at;
end;
$$;

revoke execute on function public.operator_cafe_cancellations(integer) from public, anon, authenticated;
grant execute on function public.operator_cafe_cancellations(integer) to authenticated;
