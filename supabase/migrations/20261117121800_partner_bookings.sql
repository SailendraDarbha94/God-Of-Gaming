-- What the counter board reads, the acknowledgement of app bookings, and the founder's view of the ones
-- nobody has acknowledged (docs/spec/03-database.md, Functions > Counter and Operator; ADR 0016, ADR
-- 0017). All security definer, granted to authenticated only. The three reads return
-- partner_booking_details, so none of them says who the player is; operator_booker_phone is the one
-- way to a number, and it is audited.

-- partner_bookings(p_cafe_id uuid, p_from timestamptz, p_to timestamptz)
--   returns setof partner_booking_details
--
-- Contract: the cafe's bookings and counter blocks, of any status, whose [starts_at, ends_at) overlaps
-- [p_from, p_to), together with its confirmed app bookings that nobody has acknowledged and that have
-- not ended, whenever they start: a player can book further ahead than the board looks, and such a
-- booking must still reach the board's banner. Ordered by start, then by when it was made. For owners,
-- staff and operators.
--
-- Errors (SQLSTATE):
--   GG001  auth.uid() is null
--   GG007  the caller has no role at the cafe, or there is no such cafe
--   GG011  the range is empty, open-ended or longer than 8 days
create function public.partner_bookings(p_cafe_id uuid, p_from timestamptz, p_to timestamptz)
returns setof public.partner_booking_details
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
begin
  perform public.require_cafe_role(p_cafe_id, array['owner', 'staff', 'operator']);

  -- `is not true`, so a null fails too.
  if (p_from < p_to and p_to - p_from <= interval '8 days') is not true then
    raise exception 'range: must be longer than nothing and at most 8 days' using errcode = 'GG011';
  end if;

  return query
    select d.*
    from public.partner_booking_details d
    where d.cafe_id = p_cafe_id
      and (
        (d.starts_at < p_to and d.ends_at > p_from)
        or (
          d.source = 'app'
          and d.status = 'confirmed'
          and d.acknowledged_at is null
          and d.ends_at > now()
        )
      )
    order by d.starts_at, d.created_at;
end;
$$;

revoke execute on function public.partner_bookings(uuid, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.partner_bookings(uuid, timestamptz, timestamptz) to authenticated;

-- acknowledge_bookings(p_cafe_id uuid, p_booking_ids uuid[]) returns integer
--
-- Contract: records that the cafe has seen these app bookings of its own, and returns how many of them
-- were new to it. Ids of other cafes, of counter blocks and of bookings already acknowledged change
-- nothing. For owners and staff only: an operator looking at the board must not stand in for the cafe's
-- own people. Not audited, because the two columns are the record.
--
-- Errors (SQLSTATE):
--   GG001  auth.uid() is null
--   GG007  the caller has no role at the cafe, or there is no such cafe
--   GG010  the caller is an operator
--   GG011  no list, or more than 100 ids
create function public.acknowledge_bookings(p_cafe_id uuid, p_booking_ids uuid[])
returns integer
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_count integer;
begin
  perform public.require_cafe_role(p_cafe_id, array['owner', 'staff']);

  if (cardinality(p_booking_ids) <= 100) is not true then
    raise exception 'bookings: must be a list of at most 100 ids' using errcode = 'GG011';
  end if;

  update public.bookings b
  set acknowledged_at = now(), acknowledged_by = auth.uid()
  where b.cafe_id = p_cafe_id
    and b.id = any (p_booking_ids)
    and b.source = 'app'
    and b.acknowledged_at is null;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke execute on function public.acknowledge_bookings(uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.acknowledge_bookings(uuid, uuid[]) to authenticated;

-- operator_unacknowledged_bookings(p_older_than_minutes integer default 10)
--   returns setof partner_booking_details
--
-- Contract: the confirmed app bookings at any cafe that nobody there has acknowledged, that were made at
-- least that many minutes ago and that have not ended, soonest first. created_at is when the player
-- began the hold, up to ten minutes before they confirmed it. For operators.
--
-- Errors (SQLSTATE):
--   GG001  auth.uid() is null
--   GG010  the caller is not an operator
--   GG011  p_older_than_minutes is not from 0 to 1440
create function public.operator_unacknowledged_bookings(p_older_than_minutes integer default 10)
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
  if (p_older_than_minutes between 0 and 1440) is not true then
    raise exception 'minutes: must be from 0 to 1440' using errcode = 'GG011';
  end if;

  return query
    select d.*
    from public.partner_booking_details d
    where d.source = 'app'
      and d.status = 'confirmed'
      and d.acknowledged_at is null
      and d.ends_at > now()
      and d.created_at <= now() - make_interval(mins => p_older_than_minutes)
    order by d.starts_at, d.created_at;
end;
$$;

revoke execute on function public.operator_unacknowledged_bookings(integer) from public, anon, authenticated;
grant execute on function public.operator_unacknowledged_bookings(integer) to authenticated;

-- operator_booker_phone(p_booking_id uuid) returns text
--
-- Contract: the booker's phone number, as the digits GoTrue stores, so that the founder can ring a squad
-- about a booking that is still to come or has just been. For operators. Audited `view_booker_phone`
-- with the booking as its subject, never the number.
--
-- Errors (SQLSTATE):
--   GG001  auth.uid() is null
--   GG007  no such booking, or its booker has no number, as once their account is gone
--   GG008  a counter block, which has no booker, or a booking that ended 24 hours ago or more
--   GG010  the caller is not an operator
create function public.operator_booker_phone(p_booking_id uuid)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_booking public.bookings%rowtype;
  v_phone text;
begin
  if auth.uid() is null then
    raise exception 'authentication required' using errcode = 'GG001';
  end if;
  if not public.is_platform_operator() then
    raise exception 'operators only' using errcode = 'GG010';
  end if;

  select * into v_booking from public.bookings b where b.id = p_booking_id;
  if not found then
    raise exception 'booking not found' using errcode = 'GG007';
  end if;
  if v_booking.source <> 'app' then
    raise exception 'a counter block has no booker' using errcode = 'GG008';
  end if;
  if v_booking.ends_at <= now() - interval '24 hours' then
    raise exception 'the booking ended more than 24 hours ago' using errcode = 'GG008';
  end if;

  select u.phone into v_phone from auth.users u where u.id = v_booking.user_id;
  if v_phone is null then
    raise exception 'the booker has no phone number' using errcode = 'GG007';
  end if;

  perform public.partner_audit(v_booking.cafe_id, 'operator', 'view_booker_phone', v_booking.id, '{}'::jsonb);
  return v_phone;
end;
$$;

revoke execute on function public.operator_booker_phone(uuid) from public, anon, authenticated;
grant execute on function public.operator_booker_phone(uuid) to authenticated;
