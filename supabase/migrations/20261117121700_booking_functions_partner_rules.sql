-- create_booking and get_availability under the partner's rules (docs/spec/03-database.md, Functions;
-- ADR 0016). Same signatures, return types and grants as migrations 20261104122200 and 20261104122100.

-- create_booking(p_cafe_id uuid, p_tier_id uuid, p_starts_at timestamptz, p_duration_minutes int,
--                p_seat_count int) returns booking_details
--
-- Contract: as in migration 20261104122200, for a cafe that takes app bookings: the start respects the
-- cafe's own notice, the session avoids its closures, only pledged stations are allocated, and the
-- booking copies the grace period the player was shown, so a later change does not move its no-show
-- window. Hours and closures are checked twice, before and after the tier lock.
-- Security definer; granted to authenticated only.
--
-- Errors (SQLSTATE):
--   GG001  auth.uid() is null
--   GG002  duration not a multiple of 30 in [30, 360]; seats not in [1, 10]; start not on a
--          30-minute boundary; start < now() + 5 minutes, < now() + the cafe's app_notice_minutes, or
--          > now() + 30 days (message says which)
--   GG006  cafe not live, not taking app bookings, or tier does not belong to the cafe
--   GG003  [start, end) is outside the cafe's opening hours, or overlaps one of its closures
--   GG009  the caller already has 3 live holds, or 10 upcoming bookings (confirmed or live held)
--   GG004  fewer than p_seat_count free pledged stations
--   GG005  exclusion constraint fired (seat conflict under concurrency); safe to retry once
--
-- Concurrency: unchanged. The user lock comes before the tier lock, and the exclusion constraint on
-- booking_seats remains the final guard for any writer that does not take the tier lock.
create or replace function public.create_booking(
  p_cafe_id uuid,
  p_tier_id uuid,
  p_starts_at timestamptz,
  p_duration_minutes integer,
  p_seat_count integer
)
returns public.booking_details
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_user_id uuid := auth.uid();
  v_cafe public.cafes%rowtype;
  v_tier public.station_tiers%rowtype;
  v_ends_at timestamptz;
  v_during tstzrange;
  v_station_ids uuid[];
  v_total_paise integer;
  v_booking_id uuid;
  v_result public.booking_details;
begin
  -- 1. caller
  if v_user_id is null then
    raise exception 'authentication required' using errcode = 'GG001';
  end if;

  -- 2. request shape (BOOKING_RULES in @gog/domain pins the same numbers)
  if p_duration_minutes is null
     or p_duration_minutes < 30
     or p_duration_minutes > 360
     or p_duration_minutes % 30 <> 0 then
    raise exception 'duration must be a multiple of 30 minutes between 30 and 360'
      using errcode = 'GG002';
  end if;

  if p_seat_count is null or p_seat_count < 1 or p_seat_count > 10 then
    raise exception 'seat count must be between 1 and 10' using errcode = 'GG002';
  end if;

  -- IST is +05:30, so 30-minute boundaries coincide in IST and UTC.
  if p_starts_at is null or mod(extract(epoch from p_starts_at), 1800) <> 0 then
    raise exception 'start must be on a 30-minute boundary' using errcode = 'GG002';
  end if;

  if p_starts_at < now() + interval '5 minutes' then
    raise exception 'start must be at least 5 minutes from now' using errcode = 'GG002';
  end if;

  if p_starts_at > now() + interval '30 days' then
    raise exception 'start must be within 30 days' using errcode = 'GG002';
  end if;

  v_ends_at := p_starts_at + make_interval(mins => p_duration_minutes);
  v_during := tstzrange(p_starts_at, v_ends_at, '[)');

  -- 3. cafe and tier
  select * into v_cafe from public.cafes where id = p_cafe_id;
  if not found or v_cafe.status <> 'live' then
    raise exception 'cafe is not bookable' using errcode = 'GG006';
  end if;

  if not v_cafe.app_bookings_enabled then
    raise exception 'cafe is not taking app bookings' using errcode = 'GG006';
  end if;

  select * into v_tier from public.station_tiers where id = p_tier_id and cafe_id = p_cafe_id;
  if not found then
    raise exception 'tier does not belong to this cafe' using errcode = 'GG006';
  end if;

  -- 3b. the cafe's own notice, on top of the five-minute floor of step 2
  if p_starts_at < now() + make_interval(mins => v_cafe.app_notice_minutes) then
    raise exception 'start must be at least % minutes from now', v_cafe.app_notice_minutes
      using errcode = 'GG002';
  end if;

  -- 4. opening hours
  if not public.cafe_is_open_during(p_cafe_id, p_starts_at, v_ends_at) then
    raise exception 'outside opening hours' using errcode = 'GG003';
  end if;

  -- 4b. closures
  if exists (
    select 1
    from public.cafe_closures c
    where c.cafe_id = p_cafe_id
      and c.during && v_during
  ) then
    raise exception 'the cafe is closed then' using errcode = 'GG003';
  end if;

  -- 5. per-caller caps (BOOKING_RULES.maxLiveHolds / maxUpcomingBookings in @gog/domain pin the
  --    same numbers). The user lock serialises the counts with the insert below; a lapsed hold
  --    counts for neither, so a player never has to wait for the sweeper.
  perform pg_advisory_xact_lock(hashtext('booking_user'), hashtext(v_user_id::text));

  if (select count(*)
      from public.bookings
      where user_id = v_user_id
        and status = 'held'
        and hold_expires_at > now()) >= 3 then
    raise exception 'too many live holds, confirm or cancel one first' using errcode = 'GG009';
  end if;

  if (select count(*)
      from public.bookings
      where user_id = v_user_id
        and starts_at > now()
        and (status = 'confirmed' or (status = 'held' and hold_expires_at > now()))) >= 10 then
    raise exception 'too many upcoming bookings' using errcode = 'GG009';
  end if;

  -- 6. serialise allocation for this tier until commit or rollback
  perform pg_advisory_xact_lock(hashtext('station_tier'), hashtext(p_tier_id::text));

  -- 4 and 4b again, in statements of their own: hours or a closure committed while this call waited for
  -- the lock are visible now. Whoever changes them takes the same lock before looking for bookings, so
  -- either the booking or the change is refused.
  if not public.cafe_is_open_during(p_cafe_id, p_starts_at, v_ends_at) then
    raise exception 'outside opening hours' using errcode = 'GG003';
  end if;

  if exists (
    select 1
    from public.cafe_closures c
    where c.cafe_id = p_cafe_id
      and c.during && v_during
  ) then
    raise exception 'the cafe is closed then' using errcode = 'GG003';
  end if;

  -- 6a. lazy expiry: holds of this tier that lapsed free their seats now (pg_cron is only a sweeper)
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

  -- 6b. free pledged stations under a fresh snapshot (a new statement sees everything the previous
  --     lock holder committed)
  select array_agg(id order by label)
  into v_station_ids
  from (
    select s.id, s.label
    from public.stations s
    where s.tier_id = p_tier_id
      and s.is_active
      and s.is_app_bookable
      and not exists (
        select 1
        from public.booking_seats bs
        where bs.station_id = s.id
          and bs.released_at is null
          and bs.during && v_during
      )
    order by s.label
    limit p_seat_count
  ) t;

  if coalesce(array_length(v_station_ids, 1), 0) < p_seat_count then
    raise exception 'not enough free seats' using errcode = 'GG004';
  end if;

  -- 7. the booking and its seats. Numeric division and round(): integer `/` truncates and
  --    round(integer) is a no-op, which would disagree with the TypeScript quote by a paise.
  v_total_paise := (round((v_tier.hourly_rate_paise::numeric * p_duration_minutes) / 60))::integer
                   * p_seat_count;

  begin
    insert into public.bookings (
      cafe_id, tier_id, user_id, status, starts_at, ends_at, seat_count,
      hourly_rate_paise, cafe_slug, cafe_name, tier_name, tier_kind,
      total_paise, hold_expires_at, source, no_show_grace_minutes
    )
    values (
      p_cafe_id, p_tier_id, v_user_id, 'held', p_starts_at, v_ends_at, p_seat_count,
      v_tier.hourly_rate_paise, v_cafe.slug, v_cafe.name, v_tier.name, v_tier.kind,
      v_total_paise, now() + interval '10 minutes', 'app', v_cafe.no_show_grace_minutes
    )
    returning id into v_booking_id;

    insert into public.booking_seats (booking_id, station_id, station_label, during)
    select v_booking_id, s.id, s.label, v_during
    from public.stations s
    where s.id = any (v_station_ids);
  exception
    when exclusion_violation then
      -- 8. safety net for writers that do not take the tier lock
      raise exception 'seat conflict, please retry' using errcode = 'GG005';
  end;

  -- 9.
  select * into strict v_result from public.booking_details where id = v_booking_id;
  return v_result;
end;
$$;

revoke execute on function public.create_booking(uuid, uuid, timestamptz, integer, integer) from public, anon, authenticated;
grant execute on function public.create_booking(uuid, uuid, timestamptz, integer, integer) to authenticated;

-- get_availability(p_tier_id uuid, p_day date, p_duration_minutes int = 60, p_step_minutes int = 30)
--   returns table (starts_at timestamptz, free_seats int)
--
-- Contract: as in migration 20261104122100, one row per candidate start of the opening day p_day (IST).
-- free_seats counts the tier's active, pledged stations with no unreleased seat over the slot, the
-- seats of counter blocks included, so it is what create_booking could allocate. It is 0 for a start
-- inside the cafe's notice, past starts included, and for a slot that overlaps a closure.
-- Returns zero rows, never an error, when the tier does not exist, the cafe is not live or not taking
-- app bookings, or the cafe has no cafe_hours row for that weekday.
-- Security definer because booking_seats is not readable by the public. Granted to anon and
-- authenticated.
-- Errors: GG002 when p_duration_minutes or p_step_minutes is not a positive number.
create or replace function public.get_availability(
  p_tier_id uuid,
  p_day date,
  p_duration_minutes integer default 60,
  p_step_minutes integer default 30
)
returns table (starts_at timestamptz, free_seats integer)
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_cafe_id uuid;
  v_earliest timestamptz;
  v_window tstzrange;
  v_duration interval;
  v_step interval;
begin
  if coalesce(p_duration_minutes, 0) < 1 or coalesce(p_step_minutes, 0) < 1 then
    raise exception 'duration and step must be positive numbers of minutes' using errcode = 'GG002';
  end if;

  select t.cafe_id, now() + make_interval(mins => c.app_notice_minutes)
  into v_cafe_id, v_earliest
  from public.station_tiers t
  join public.cafes c on c.id = t.cafe_id
  where t.id = p_tier_id
    and c.status = 'live'
    and c.app_bookings_enabled;

  if not found then
    return;
  end if;

  v_window := public.cafe_open_window(v_cafe_id, p_day);
  if v_window is null then
    return;
  end if;

  v_duration := make_interval(mins => p_duration_minutes);
  v_step := make_interval(mins => p_step_minutes);

  return query
    select
      g.slot_start,
      case
        when g.slot_start < v_earliest then 0
        when exists (
          select 1
          from public.cafe_closures k
          where k.cafe_id = v_cafe_id
            and k.during && tstzrange(g.slot_start, g.slot_start + v_duration, '[)')
        ) then 0
        else (
          select count(*)::integer
          from public.stations s
          where s.tier_id = p_tier_id
            and s.is_active
            and s.is_app_bookable
            and not exists (
              select 1
              from public.booking_seats bs
              join public.bookings b on b.id = bs.booking_id
              where bs.station_id = s.id
                and bs.released_at is null
                and bs.during && tstzrange(g.slot_start, g.slot_start + v_duration, '[)')
                and not (b.status = 'held' and b.hold_expires_at <= now())
            )
        )
      end
    from generate_series(lower(v_window), upper(v_window) - v_duration, v_step) as g (slot_start)
    order by g.slot_start;
end;
$$;

revoke execute on function public.get_availability(uuid, date, integer, integer) from public, anon, authenticated;
grant execute on function public.get_availability(uuid, date, integer, integer) to anon, authenticated;
