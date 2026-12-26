-- What the app may sell of a cafe, beyond the pledges and the hours: the app-bookings switch with the
-- founder's approval and suspension, the notice and grace periods, stations in and out of service, and
-- closures (docs/spec/03-database.md, Functions > App-booking settings and closures; ADR 0016). All
-- security definer, granted to authenticated only. create_booking and get_availability already honour
-- every one of them (migration 20261117121700).

-- set_app_bookings(p_cafe_id uuid, p_enabled boolean) returns void
--
-- Contract: switches the cafe's app bookings off or on; bookings already made stay. Anyone at the cafe may
-- switch them off, because a counter that cannot keep up must be able to stop them. Switching them on is
-- for owner and operator, and needs what appBookingsChecklist() in @gog/domain lists, by the same names:
-- listed, pledged_station (one that is also in service), not_suspended and, for an owner only, approved.
-- An operator needs no approval, so the founder can switch them on for the visit's test booking. Audited
-- `set_app_bookings`.
--
-- Errors (SQLSTATE):
--   GG001  auth.uid() is null
--   GG007  the caller has no role at the cafe, or there is no such cafe
--   GG010  staff switching them on
--   GG011  p_enabled is null
--   GG014  switching on; the message lists what is missing
create function public.set_app_bookings(p_cafe_id uuid, p_enabled boolean)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_role text := public.require_cafe_role(
    p_cafe_id,
    case when p_enabled then array['owner', 'operator'] else array['owner', 'staff', 'operator'] end
  );
  v_cafe public.cafes%rowtype;
  v_missing text[];
begin
  if p_enabled is null then
    raise exception 'enabled: is required' using errcode = 'GG011';
  end if;

  -- Locked, so a suspension or a withdrawn approval at the same moment is either seen here or comes after
  -- and switches them off again.
  select * into strict v_cafe from public.cafes c where c.id = p_cafe_id for no key update;

  if p_enabled then
    v_missing := array(
      select g.item
      from (
        values
          (1, 'listed', v_cafe.status = 'live'),
          (2, 'pledged_station', exists (
            select 1
            from public.stations s
            join public.station_tiers t on t.id = s.tier_id
            where t.cafe_id = p_cafe_id
              and s.is_active
              and s.is_app_bookable
          )),
          (3, 'not_suspended', v_cafe.suspended_at is null),
          (4, 'approved', v_role = 'operator' or v_cafe.app_bookings_approved_at is not null)
      ) as g (n, item, is_met)
      where not g.is_met
      order by g.n
    );
    if cardinality(v_missing) > 0 then
      raise exception 'not ready for app bookings: %', array_to_string(v_missing, ', ')
        using errcode = 'GG014';
    end if;
  end if;

  update public.cafes set app_bookings_enabled = p_enabled where id = p_cafe_id;

  perform public.partner_audit(
    p_cafe_id, v_role, 'set_app_bookings', p_cafe_id, jsonb_build_object('enabled', p_enabled)
  );
end;
$$;

revoke execute on function public.set_app_bookings(uuid, boolean) from public, anon, authenticated;
grant execute on function public.set_app_bookings(uuid, boolean) to authenticated;

-- operator_approve_app_bookings(p_cafe_id uuid, p_approved boolean) returns void
--
-- Contract: approving says that the cafe's counter has passed a test booking, after which its owner can
-- switch app bookings on and off alone. It needs an app booking there that was completed after a check-in,
-- the one partner_cafe returns as counter_tested_at. Approving an approved cafe changes nothing, so the
-- date stays. Withdrawing also switches app bookings off. For operators. Audited `approve_app_bookings`.
--
-- Errors (SQLSTATE):
--   GG001  auth.uid() is null
--   GG007  the caller has no role at the cafe, or there is no such cafe
--   GG010  the caller is an owner or staff
--   GG011  p_approved is null
--   GG014  approving without that booking; the message names counter_test
create function public.operator_approve_app_bookings(p_cafe_id uuid, p_approved boolean)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_role text := public.require_cafe_role(p_cafe_id, array['operator']);
  v_approved_at timestamptz;
begin
  if p_approved is null then
    raise exception 'approved: is required' using errcode = 'GG011';
  end if;

  select c.app_bookings_approved_at into strict v_approved_at
  from public.cafes c
  where c.id = p_cafe_id
  for no key update;

  if p_approved and v_approved_at is not null then
    return;
  end if;
  if p_approved and not exists (
    select 1
    from public.bookings b
    where b.cafe_id = p_cafe_id
      and b.source = 'app'
      and b.status = 'completed'
      and b.checked_in_at is not null
  ) then
    raise exception 'not ready to be approved: counter_test' using errcode = 'GG014';
  end if;

  update public.cafes
  set app_bookings_approved_at = case when p_approved then now() end,
      app_bookings_enabled = app_bookings_enabled and p_approved
  where id = p_cafe_id;

  perform public.partner_audit(
    p_cafe_id, v_role, 'approve_app_bookings', p_cafe_id, jsonb_build_object('approved', p_approved)
  );
end;
$$;

revoke execute on function public.operator_approve_app_bookings(uuid, boolean) from public, anon, authenticated;
grant execute on function public.operator_approve_app_bookings(uuid, boolean) to authenticated;

-- operator_suspend_cafe(p_cafe_id uuid, p_suspended boolean) returns void
--
-- Contract: suspending hides a listed cafe and switches its app bookings off, and until it is lifted
-- nobody can list the cafe (set_cafe_status) or switch them on (set_app_bookings). Lifting leaves the cafe
-- hidden with app bookings off; an owner or operator lists it again. Bookings already made stay, as when an
-- owner hides a cafe, for the founder to keep or cancel. For operators. Audited `suspend` or
-- `lift_suspension`.
--
-- Errors (SQLSTATE):
--   GG001  auth.uid() is null
--   GG007  the caller has no role at the cafe, or there is no such cafe
--   GG008  the cafe is already suspended, or there is no suspension to lift
--   GG010  the caller is an owner or staff
--   GG011  p_suspended is null
create function public.operator_suspend_cafe(p_cafe_id uuid, p_suspended boolean)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_role text := public.require_cafe_role(p_cafe_id, array['operator']);
  v_suspended_at timestamptz;
begin
  if p_suspended is null then
    raise exception 'suspended: is required' using errcode = 'GG011';
  end if;

  select c.suspended_at into strict v_suspended_at
  from public.cafes c
  where c.id = p_cafe_id
  for no key update;
  if p_suspended = (v_suspended_at is not null) then
    raise exception '%', case when p_suspended then 'the cafe is already suspended' else 'the cafe is not suspended' end
      using errcode = 'GG008';
  end if;

  if p_suspended then
    update public.cafes
    set suspended_at = now(),
        app_bookings_enabled = false,
        status = case when status = 'live' then 'paused' else status end
    where id = p_cafe_id;
  else
    update public.cafes set suspended_at = null where id = p_cafe_id;
  end if;

  perform public.partner_audit(
    p_cafe_id, v_role, case when p_suspended then 'suspend' else 'lift_suspension' end, p_cafe_id, '{}'::jsonb
  );
end;
$$;

revoke execute on function public.operator_suspend_cafe(uuid, boolean) from public, anon, authenticated;
grant execute on function public.operator_suspend_cafe(uuid, boolean) to authenticated;

-- set_app_booking_rules(p_cafe_id uuid, p_notice_minutes integer, p_no_show_grace_minutes integer)
--   returns void
--
-- Contract: how soon the app may sell a start, and how late a squad may be before staff can mark a no-show.
-- Bookings already made keep both: the grace period was copied into them when they were held. For owner
-- and operator. Audited `set_app_booking_rules`.
--
-- Errors (SQLSTATE):
--   GG001  auth.uid() is null
--   GG007  the caller has no role at the cafe, or there is no such cafe
--   GG010  the caller is staff
--   GG011  a notice that is not 30 to 1440 minutes in steps of 30, or a grace period not of 5 to 60 minutes
create function public.set_app_booking_rules(
  p_cafe_id uuid,
  p_notice_minutes integer,
  p_no_show_grace_minutes integer
)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_role text := public.require_cafe_role(p_cafe_id, array['owner', 'operator']);
begin
  -- The same rules as the checks on cafes. `is not true`, so a null fails too.
  if (p_notice_minutes between 30 and 1440 and p_notice_minutes % 30 = 0) is not true then
    raise exception 'notice_minutes: must be 30 to 1440, in steps of 30' using errcode = 'GG011';
  end if;
  if (p_no_show_grace_minutes between 5 and 60) is not true then
    raise exception 'no_show_grace_minutes: must be 5 to 60' using errcode = 'GG011';
  end if;

  update public.cafes
  set app_notice_minutes = p_notice_minutes,
      no_show_grace_minutes = p_no_show_grace_minutes
  where id = p_cafe_id;

  perform public.partner_audit(
    p_cafe_id, v_role, 'set_app_booking_rules', p_cafe_id,
    jsonb_build_object('notice_minutes', p_notice_minutes, 'no_show_grace_minutes', p_no_show_grace_minutes)
  );
end;
$$;

revoke execute on function public.set_app_booking_rules(uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.set_app_booking_rules(uuid, integer, integer) to authenticated;

-- set_station_active(p_station_id uuid, p_is_active boolean) returns void
--
-- Contract: takes a station out of service, or puts it back. Refused while an app booking that is
-- confirmed or a live hold, and has not ended, has an unreleased seat on it; a counter block does not
-- keep it in service, because a broken console is often blocked already. It takes the tier lock before it
-- looks, so a hold at the same moment is either seen here or no longer finds the station. For owner, staff
-- and operator. Audited `set_station_active`.
--
-- Errors (SQLSTATE):
--   GG001  auth.uid() is null
--   GG007  no such station, or the caller has no role at its cafe
--   GG011  p_is_active is null
--   GG012  app bookings are on it; the message gives their number and the first start
create function public.set_station_active(p_station_id uuid, p_is_active boolean)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_tier_id uuid;
  v_cafe_id uuid;
  v_role text;
  v_count integer;
  v_first timestamptz;
begin
  if auth.uid() is null then
    raise exception 'authentication required' using errcode = 'GG001';
  end if;

  select s.tier_id, t.cafe_id
  into v_tier_id, v_cafe_id
  from public.stations s
  join public.station_tiers t on t.id = s.tier_id
  where s.id = p_station_id;
  if not found then
    raise exception 'station not found' using errcode = 'GG007';
  end if;
  v_role := public.require_cafe_role(v_cafe_id, array['owner', 'staff', 'operator']);

  if p_is_active is null then
    raise exception 'is_active: is required' using errcode = 'GG011';
  end if;

  perform pg_advisory_xact_lock(hashtext('station_tier'), hashtext(v_tier_id::text));

  if not p_is_active then
    select count(*), min(lower(bs.during))
    into v_count, v_first
    from public.booking_seats bs
    join public.bookings b on b.id = bs.booking_id
    where bs.station_id = p_station_id
      and bs.released_at is null
      and upper(bs.during) > now()
      and b.source = 'app'
      and (b.status = 'confirmed' or (b.status = 'held' and b.hold_expires_at > now()));
    if v_count > 0 then
      raise exception 'station: % app booking(s) are on it, the first from %',
        v_count, to_char(v_first at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI"Z"')
        using errcode = 'GG012';
    end if;
  end if;

  update public.stations set is_active = p_is_active where id = p_station_id;

  perform public.partner_audit(
    v_cafe_id, v_role, 'set_station_active', p_station_id, jsonb_build_object('is_active', p_is_active)
  );
end;
$$;

revoke execute on function public.set_station_active(uuid, boolean) from public, anon, authenticated;
grant execute on function public.set_station_active(uuid, boolean) to authenticated;

-- add_cafe_closure(p_cafe_id uuid, p_starts_at timestamptz, p_ends_at timestamptz, p_note text = null)
--   returns uuid
--
-- Contract: the app sells nothing that overlaps [p_starts_at, p_ends_at), whatever the weekly hours say.
-- Closures may overlap each other, and one that has begun can still be added. Refused when an app booking
-- that is confirmed or a live hold, and has not ended, overlaps it; counter blocks do not matter. It takes
-- every tier lock of the cafe, in tier-id order, before it looks, and create_booking repeats its closure
-- check once it has its own, so a booking made at the same moment is either seen here or refused there. A
-- blank note is none. For owner and operator. Audited `add_closure`, without the note.
--
-- Errors (SQLSTATE):
--   GG001  auth.uid() is null
--   GG007  the caller has no role at the cafe, or there is no such cafe
--   GG010  the caller is staff
--   GG011  it ends before it starts or before now, is longer than 14 days, or its note is longer than 120
--          characters or holds a phone number
--   GG012  app bookings overlap it; the message gives their number
create function public.add_cafe_closure(
  p_cafe_id uuid,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_role text := public.require_cafe_role(p_cafe_id, array['owner', 'operator']);
  v_note text := nullif(btrim(p_note), '');
  v_tier_id uuid;
  v_count integer;
  v_closure_id uuid;
begin
  -- `is not true`, so a null fails too, and an infinite time with the length.
  if (p_ends_at > p_starts_at) is not true then
    raise exception 'ends_at: must be after the start' using errcode = 'GG011';
  end if;
  if p_ends_at <= now() then
    raise exception 'ends_at: must be in the future' using errcode = 'GG011';
  end if;
  if p_ends_at > p_starts_at + interval '14 days' then
    raise exception 'ends_at: must be within 14 days of the start' using errcode = 'GG011';
  end if;
  if char_length(v_note) > 120 then
    raise exception 'note: at most 120 characters' using errcode = 'GG011';
  end if;
  if public.has_phone_number(v_note) then
    raise exception 'note: may not hold a phone number' using errcode = 'GG011';
  end if;

  -- As set_cafe_hours does: the cafe first, so no tier is added in between, then its tiers.
  perform 1 from public.cafes c where c.id = p_cafe_id for no key update;
  for v_tier_id in
    select t.id from public.station_tiers t where t.cafe_id = p_cafe_id order by t.id
  loop
    perform pg_advisory_xact_lock(hashtext('station_tier'), hashtext(v_tier_id::text));
  end loop;

  select count(*)
  into v_count
  from public.bookings b
  where b.cafe_id = p_cafe_id
    and b.source = 'app'
    and (b.status = 'confirmed' or (b.status = 'held' and b.hold_expires_at > now()))
    and b.ends_at > now()
    and b.starts_at < p_ends_at
    and b.ends_at > p_starts_at;
  if v_count > 0 then
    raise exception 'closure: % app booking(s) overlap it', v_count using errcode = 'GG012';
  end if;

  insert into public.cafe_closures (cafe_id, during, note, created_by)
  values (p_cafe_id, tstzrange(p_starts_at, p_ends_at, '[)'), v_note, auth.uid())
  returning id into v_closure_id;

  perform public.partner_audit(
    p_cafe_id, v_role, 'add_closure', v_closure_id,
    jsonb_build_object('starts_at', p_starts_at, 'ends_at', p_ends_at)
  );
  return v_closure_id;
end;
$$;

revoke execute on function public.add_cafe_closure(uuid, timestamptz, timestamptz, text) from public, anon, authenticated;
grant execute on function public.add_cafe_closure(uuid, timestamptz, timestamptz, text) to authenticated;

-- remove_cafe_closure(p_closure_id uuid) returns void
--
-- Contract: takes a closure away, so the app sells its hours again, if the weekly hours allow. For owner
-- and operator. Audited `remove_closure`.
--
-- Errors (SQLSTATE):
--   GG001  auth.uid() is null
--   GG007  no such closure, or the caller has no role at its cafe
--   GG010  the caller is staff
create function public.remove_cafe_closure(p_closure_id uuid)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_cafe_id uuid;
  v_role text;
begin
  if auth.uid() is null then
    raise exception 'authentication required' using errcode = 'GG001';
  end if;

  select c.cafe_id into v_cafe_id from public.cafe_closures c where c.id = p_closure_id for update;
  if not found then
    raise exception 'closure not found' using errcode = 'GG007';
  end if;
  v_role := public.require_cafe_role(v_cafe_id, array['owner', 'operator']);

  delete from public.cafe_closures where id = p_closure_id;

  perform public.partner_audit(v_cafe_id, v_role, 'remove_closure', p_closure_id, '{}'::jsonb);
end;
$$;

revoke execute on function public.remove_cafe_closure(uuid) from public, anon, authenticated;
grant execute on function public.remove_cafe_closure(uuid) to authenticated;
