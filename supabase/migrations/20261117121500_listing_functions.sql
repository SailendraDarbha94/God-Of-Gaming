-- Creating and editing a cafe's listing: its details, tiers, stations, hours and games
-- (docs/spec/03-database.md, Functions > Listing; ADR 0015). The limits are the rules table of
-- docs/spec/iteration-2/03-database.md, pinned in @gog/domain as LISTING_RULES; a GG011 message starts
-- with the field it is about. Names, addresses, labels and descriptions are stored without the spaces
-- around them. All security definer, granted to authenticated only, except the check just below.

-- check_cafe_basics(p_name text, p_area_id uuid, p_address_line text, p_lat, p_lng double precision)
--   returns void
--
-- Contract: the rules operator_create_cafe and update_cafe_details share: name 2-80 characters, address
-- 3-200, coordinates inside India's bounding box (latitude 6-37.5, longitude 68-97.5), and an area that
-- exists. Security invoker; granted to nobody.
--
-- Errors (SQLSTATE):
--   GG011  one of them is not met; the message starts with name, address, lat, lng or area
create function public.check_cafe_basics(
  p_name text,
  p_area_id uuid,
  p_address_line text,
  p_lat double precision,
  p_lng double precision
)
returns void
language plpgsql
stable
set search_path = public, extensions
as $$
begin
  -- `is not true`, so a null fails too.
  if (char_length(btrim(p_name)) between 2 and 80) is not true then
    raise exception 'name: must have 2 to 80 characters' using errcode = 'GG011';
  end if;
  if (char_length(btrim(p_address_line)) between 3 and 200) is not true then
    raise exception 'address: must have 3 to 200 characters' using errcode = 'GG011';
  end if;
  if (p_lat between 6 and 37.5) is not true then
    raise exception 'lat: must be between 6 and 37.5' using errcode = 'GG011';
  end if;
  if (p_lng between 68 and 97.5) is not true then
    raise exception 'lng: must be between 68 and 97.5' using errcode = 'GG011';
  end if;
  if not exists (select 1 from public.areas a where a.id = p_area_id) then
    raise exception 'area: no such area' using errcode = 'GG011';
  end if;
end;
$$;

revoke execute on function public.check_cafe_basics(text, uuid, text, double precision, double precision) from public, anon, authenticated;

-- operator_create_cafe(p_slug text, p_name text, p_area_id uuid, p_address_line text,
--                      p_lat double precision, p_lng double precision) returns uuid
--
-- Contract: creates a draft cafe, which only operators and its future members see, and returns its id.
-- App bookings start off, with the default notice and grace periods. For operators. Audited
-- `create_cafe`.
--
-- Errors (SQLSTATE):
--   GG001  auth.uid() is null
--   GG010  the caller is not an operator
--   GG011  the slug's format, or check_cafe_basics
--   GG012  another cafe has the slug
create function public.operator_create_cafe(
  p_slug text,
  p_name text,
  p_area_id uuid,
  p_address_line text,
  p_lat double precision,
  p_lng double precision
)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_cafe_id uuid;
begin
  if auth.uid() is null then
    raise exception 'authentication required' using errcode = 'GG001';
  end if;
  if not public.is_platform_operator() then
    raise exception 'operators only' using errcode = 'GG010';
  end if;

  -- The same rule as the check on cafes.slug.
  if (p_slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' and length(p_slug) between 2 and 64) is not true then
    raise exception 'slug: must be 2 to 64 lower-case letters, digits and single hyphens' using errcode = 'GG011';
  end if;
  perform public.check_cafe_basics(p_name, p_area_id, p_address_line, p_lat, p_lng);

  begin
    insert into public.cafes (slug, name, area_id, address_line, lat, lng)
    values (p_slug, btrim(p_name), p_area_id, btrim(p_address_line), p_lat, p_lng)
    returning id into v_cafe_id;
  exception
    when unique_violation then
      raise exception 'slug: another cafe has it' using errcode = 'GG012';
  end;

  perform public.partner_audit(v_cafe_id, 'operator', 'create_cafe', v_cafe_id, '{}'::jsonb);
  return v_cafe_id;
end;
$$;

revoke execute on function public.operator_create_cafe(text, text, uuid, text, double precision, double precision) from public, anon, authenticated;
grant execute on function public.operator_create_cafe(text, text, uuid, text, double precision, double precision) to authenticated;

-- operator_set_cafe_slug(p_cafe_id uuid, p_slug text) returns void
--
-- Contract: changes the slug of a cafe that has never been published. From the first publish it is
-- frozen, because links and bookings carry it. For operators. Audited `set_slug`.
--
-- Errors (SQLSTATE):
--   GG001  auth.uid() is null
--   GG007  the caller has no role at the cafe, or there is no such cafe
--   GG008  the cafe has been published
--   GG010  the caller is an owner or staff
--   GG011  the slug's format
--   GG012  another cafe has the slug
create function public.operator_set_cafe_slug(p_cafe_id uuid, p_slug text)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_role text := public.require_cafe_role(p_cafe_id, array['operator']);
  v_published_at timestamptz;
begin
  if (p_slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' and length(p_slug) between 2 and 64) is not true then
    raise exception 'slug: must be 2 to 64 lower-case letters, digits and single hyphens' using errcode = 'GG011';
  end if;

  -- Locked, so a publish at the same moment either comes first and freezes the slug, or waits.
  select c.first_published_at into strict v_published_at
  from public.cafes c
  where c.id = p_cafe_id
  for no key update;
  if v_published_at is not null then
    raise exception 'the slug is frozen once the cafe has been published' using errcode = 'GG008';
  end if;

  begin
    update public.cafes set slug = p_slug where id = p_cafe_id;
  exception
    when unique_violation then
      raise exception 'slug: another cafe has it' using errcode = 'GG012';
  end;

  perform public.partner_audit(p_cafe_id, v_role, 'set_slug', p_cafe_id, '{}'::jsonb);
end;
$$;

revoke execute on function public.operator_set_cafe_slug(uuid, text) from public, anon, authenticated;
grant execute on function public.operator_set_cafe_slug(uuid, text) to authenticated;

-- update_cafe_details(p_cafe_id uuid, p_name text, p_area_id uuid, p_address_line text,
--   p_lat double precision, p_lng double precision, p_description text, p_amenities text[],
--   p_whatsapp text = null, p_maps_url text = null) returns void
--
-- Contract: replaces every detail of the listing; an omitted WhatsApp number or map link means none. On
-- a listed cafe the change is public at once. Bookings already made keep the cafe name copied when they
-- were held. The map link must be a Google Maps one, because the website and the player app open it. For
-- owner and operator. Audited `update_details` with the names of the fields that changed.
--
-- Errors (SQLSTATE):
--   GG001  auth.uid() is null
--   GG007  the caller has no role at the cafe, or there is no such cafe
--   GG010  the caller is staff
--   GG011  check_cafe_basics; description over 1,200 characters; more than 12 amenities, or one that is
--          repeated or not a slug; a WhatsApp number that is not E.164; a map link of another kind
create function public.update_cafe_details(
  p_cafe_id uuid,
  p_name text,
  p_area_id uuid,
  p_address_line text,
  p_lat double precision,
  p_lng double precision,
  p_description text,
  p_amenities text[],
  p_whatsapp text default null,
  p_maps_url text default null
)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_role text := public.require_cafe_role(p_cafe_id, array['owner', 'operator']);
  v_before public.cafes%rowtype;
  v_after public.cafes%rowtype;
begin
  perform public.check_cafe_basics(p_name, p_area_id, p_address_line, p_lat, p_lng);
  if (char_length(btrim(p_description)) <= 1200) is not true then
    raise exception 'description: must have at most 1200 characters' using errcode = 'GG011';
  end if;
  if (cardinality(p_amenities) <= 12) is not true then
    raise exception 'amenities: at most 12' using errcode = 'GG011';
  end if;
  if exists (
    select 1
    from unnest(p_amenities) as a (tag)
    where (a.tag ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' and length(a.tag) between 2 and 64) is not true
  ) then
    raise exception 'amenities: each must be a slug' using errcode = 'GG011';
  end if;
  if (select count(distinct a.tag) from unnest(p_amenities) as a (tag)) < cardinality(p_amenities) then
    raise exception 'amenities: none may repeat' using errcode = 'GG011';
  end if;
  if p_whatsapp !~ '^\+[1-9]\d{6,14}$' then
    raise exception 'whatsapp: must be a number with its country code, such as +91…' using errcode = 'GG011';
  end if;
  if char_length(p_maps_url) > 500 or not (
    starts_with(p_maps_url, 'https://maps.app.goo.gl/')
    or starts_with(p_maps_url, 'https://goo.gl/maps/')
    or starts_with(p_maps_url, 'https://maps.google.com/')
    or starts_with(p_maps_url, 'https://www.google.com/maps')
    or starts_with(p_maps_url, 'https://google.com/maps')
  ) then
    raise exception 'maps_url: must be a Google Maps link of at most 500 characters' using errcode = 'GG011';
  end if;

  select * into strict v_before from public.cafes c where c.id = p_cafe_id for no key update;

  update public.cafes c
  set name = btrim(p_name),
      area_id = p_area_id,
      address_line = btrim(p_address_line),
      lat = p_lat,
      lng = p_lng,
      description = btrim(p_description),
      amenities = p_amenities,
      whatsapp = p_whatsapp,
      maps_url = p_maps_url
  where c.id = p_cafe_id
  returning * into v_after;

  perform public.partner_audit(
    p_cafe_id, v_role, 'update_details', p_cafe_id,
    jsonb_build_object(
      'fields',
      (
        select coalesce(jsonb_agg(b.key order by b.key), '[]'::jsonb)
        from jsonb_each(to_jsonb(v_before)) as b
        join jsonb_each(to_jsonb(v_after)) as a on a.key = b.key
        where a.value <> b.value
          and b.key <> 'updated_at'
      )
    )
  );
end;
$$;

revoke execute on function public.update_cafe_details(uuid, text, uuid, text, double precision, double precision, text, text[], text, text) from public, anon, authenticated;
grant execute on function public.update_cafe_details(uuid, text, uuid, text, double precision, double precision, text, text[], text, text) to authenticated;

-- save_station_tier(p_cafe_id uuid, p_kind station_kind, p_name text, p_hourly_rate_paise integer,
--   p_specs jsonb, p_sort_order smallint, p_tier_id uuid = null, p_description text = null) returns uuid
--
-- Contract: creates a tier when p_tier_id is null, otherwise replaces every field of that tier, and
-- returns its id. A new rate applies to new holds only: a booking keeps the rate copied when it was held.
-- For owner and operator. Audited `save_tier`, with the old and new rate when it changed.
--
-- Errors (SQLSTATE):
--   GG001  auth.uid() is null
--   GG007  the caller has no role at the cafe, there is no such cafe, or the tier is not in it
--   GG010  the caller is staff
--   GG011  no kind; name not 2-40 characters; rate outside 1,000-500,000 paise; description over 300;
--          sort order outside 0-99; specs not an object of at most 12 keys (^[a-z][a-z0-9_]{0,31}$)
--          with string values of 1-60 characters
--   GG012  another tier of the cafe has the name
create function public.save_station_tier(
  p_cafe_id uuid,
  p_kind public.station_kind,
  p_name text,
  p_hourly_rate_paise integer,
  p_specs jsonb,
  p_sort_order smallint,
  p_tier_id uuid default null,
  p_description text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_role text := public.require_cafe_role(p_cafe_id, array['owner', 'operator']);
  v_description text := nullif(btrim(p_description), '');
  v_old_rate_paise integer;
  v_tier_id uuid;
begin
  if p_kind is null then
    raise exception 'kind: is required' using errcode = 'GG011';
  end if;
  if (char_length(btrim(p_name)) between 2 and 40) is not true then
    raise exception 'name: must have 2 to 40 characters' using errcode = 'GG011';
  end if;
  if (p_hourly_rate_paise between 1000 and 500000) is not true then
    raise exception 'hourly_rate_paise: must be 1000 to 500000 (Rs 10 to Rs 5,000)' using errcode = 'GG011';
  end if;
  if char_length(v_description) > 300 then
    raise exception 'description: must have at most 300 characters' using errcode = 'GG011';
  end if;
  if (p_sort_order between 0 and 99) is not true then
    raise exception 'sort_order: must be 0 to 99' using errcode = 'GG011';
  end if;
  if jsonb_typeof(p_specs) is distinct from 'object' then
    raise exception 'specs: must be an object' using errcode = 'GG011';
  end if;
  if (select count(*) from jsonb_object_keys(p_specs)) > 12 then
    raise exception 'specs: at most 12' using errcode = 'GG011';
  end if;
  if exists (
    select 1
    from jsonb_each(p_specs) as s
    where s.key !~ '^[a-z][a-z0-9_]{0,31}$'
       or jsonb_typeof(s.value) <> 'string'
       or char_length(s.value #>> '{}') not between 1 and 60
       or btrim(s.value #>> '{}') = ''
  ) then
    raise exception 'specs: each needs a lower-case key and 1 to 60 characters of text' using errcode = 'GG011';
  end if;

  if p_tier_id is not null then
    select t.hourly_rate_paise
    into v_old_rate_paise
    from public.station_tiers t
    where t.id = p_tier_id
      and t.cafe_id = p_cafe_id
    for no key update;
    if not found then
      raise exception 'tier not found' using errcode = 'GG007';
    end if;
  end if;

  begin
    if p_tier_id is null then
      insert into public.station_tiers (
        cafe_id, kind, name, description, hourly_rate_paise, specs, sort_order
      )
      values (
        p_cafe_id, p_kind, btrim(p_name), v_description, p_hourly_rate_paise, p_specs, p_sort_order
      )
      returning id into v_tier_id;
    else
      update public.station_tiers
      set kind = p_kind,
          name = btrim(p_name),
          description = v_description,
          hourly_rate_paise = p_hourly_rate_paise,
          specs = p_specs,
          sort_order = p_sort_order
      where id = p_tier_id;
      v_tier_id := p_tier_id;
    end if;
  exception
    when unique_violation then
      raise exception 'name: another tier of the cafe has it' using errcode = 'GG012';
  end;

  perform public.partner_audit(
    p_cafe_id, v_role, 'save_tier', v_tier_id,
    case
      when v_old_rate_paise <> p_hourly_rate_paise then jsonb_build_object(
        'old_hourly_rate_paise', v_old_rate_paise,
        'new_hourly_rate_paise', p_hourly_rate_paise
      )
      else '{}'::jsonb
    end
  );
  return v_tier_id;
end;
$$;

revoke execute on function public.save_station_tier(uuid, public.station_kind, text, integer, jsonb, smallint, uuid, text) from public, anon, authenticated;
grant execute on function public.save_station_tier(uuid, public.station_kind, text, integer, jsonb, smallint, uuid, text) to authenticated;

-- delete_station_tier(p_tier_id uuid) returns void
--
-- Contract: deletes a tier nobody has ever booked, with its stations. A tier with any booking stays,
-- cancelled ones included, because its history does; its stations can be taken out of service instead.
-- Takes the tier lock create_booking allocates under, so a hold being made is seen. For owner and
-- operator. Audited `delete_tier`.
--
-- Errors (SQLSTATE):
--   GG001  auth.uid() is null
--   GG007  no such tier, or the caller has no role at its cafe
--   GG010  the caller is staff
--   GG012  a booking references the tier
create function public.delete_station_tier(p_tier_id uuid)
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

  select t.cafe_id into v_cafe_id from public.station_tiers t where t.id = p_tier_id;
  if not found then
    raise exception 'tier not found' using errcode = 'GG007';
  end if;
  v_role := public.require_cafe_role(v_cafe_id, array['owner', 'operator']);

  perform pg_advisory_xact_lock(hashtext('station_tier'), hashtext(p_tier_id::text));

  if exists (select 1 from public.bookings b where b.tier_id = p_tier_id) then
    raise exception 'the tier has bookings' using errcode = 'GG012';
  end if;

  delete from public.station_tiers where id = p_tier_id;

  perform public.partner_audit(v_cafe_id, v_role, 'delete_tier', p_tier_id, '{}'::jsonb);
end;
$$;

revoke execute on function public.delete_station_tier(uuid) from public, anon, authenticated;
grant execute on function public.delete_station_tier(uuid) to authenticated;

-- add_stations(p_tier_id uuid, p_labels text[]) returns setof uuid
--
-- Contract: adds one station per label, in service and not pledged to the app, and returns their ids in
-- the labels' order. For owner and operator. Audited `add_stations` with the ids.
--
-- Errors (SQLSTATE):
--   GG001  auth.uid() is null
--   GG007  no such tier, or the caller has no role at its cafe
--   GG010  the caller is staff
--   GG011  not 1 to 50 labels, a label outside ^[A-Za-z0-9][A-Za-z0-9 ._-]{0,15}$, or one repeated
--   GG012  the tier already has a station with one of the labels
create function public.add_stations(p_tier_id uuid, p_labels text[])
returns setof uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_cafe_id uuid;
  v_role text;
  v_labels text[];
  v_ids uuid[];
begin
  if auth.uid() is null then
    raise exception 'authentication required' using errcode = 'GG001';
  end if;

  select t.cafe_id into v_cafe_id from public.station_tiers t where t.id = p_tier_id;
  if not found then
    raise exception 'tier not found' using errcode = 'GG007';
  end if;
  v_role := public.require_cafe_role(v_cafe_id, array['owner', 'operator']);

  if (cardinality(p_labels) between 1 and 50) is not true then
    raise exception 'labels: 1 to 50 at a time' using errcode = 'GG011';
  end if;
  v_labels := array(select btrim(l.label) from unnest(p_labels) with ordinality as l (label, n) order by l.n);
  if exists (
    select 1
    from unnest(v_labels) as l (label)
    where (l.label ~ '^[A-Za-z0-9][A-Za-z0-9 ._-]{0,15}$') is not true
  ) then
    raise exception 'labels: 1 to 16 letters, digits, spaces, dots, hyphens and underscores each'
      using errcode = 'GG011';
  end if;
  if (select count(distinct l.label) from unnest(v_labels) as l (label)) < cardinality(v_labels) then
    raise exception 'labels: none may repeat' using errcode = 'GG011';
  end if;

  v_ids := array(select gen_random_uuid() from generate_subscripts(v_labels, 1));
  begin
    insert into public.stations (id, tier_id, label)
    select v_ids[n], p_tier_id, v_labels[n]
    from generate_subscripts(v_labels, 1) as n;
  exception
    when unique_violation then
      raise exception 'labels: the tier already has one of them' using errcode = 'GG012';
  end;

  perform public.partner_audit(
    v_cafe_id, v_role, 'add_stations', p_tier_id, jsonb_build_object('station_ids', to_jsonb(v_ids))
  );
  return query select unnest(v_ids);
end;
$$;

revoke execute on function public.add_stations(uuid, text[]) from public, anon, authenticated;
grant execute on function public.add_stations(uuid, text[]) to authenticated;

-- update_station(p_station_id uuid, p_label text, p_is_app_bookable boolean) returns void
--
-- Contract: relabels a station and pledges it to the app or withdraws the pledge. Withdrawing is always
-- allowed: app bookings already on the station stay valid, and only new sales stop. A new label is also
-- written to the station's unreleased seats that have not ended, so the desk and the player see the label
-- that is on the floor; past seats keep the old one. Takes the tier lock, so a hold being made copies
-- either the old label before this rewrites it, or the new one. For owner and operator. Audited
-- `update_station` with the pledge.
--
-- Errors (SQLSTATE):
--   GG001  auth.uid() is null
--   GG007  no such station, or the caller has no role at its cafe
--   GG010  the caller is staff
--   GG011  a label outside ^[A-Za-z0-9][A-Za-z0-9 ._-]{0,15}$, or no pledge given
--   GG012  another station of the tier has the label
create function public.update_station(p_station_id uuid, p_label text, p_is_app_bookable boolean)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_tier_id uuid;
  v_cafe_id uuid;
  v_role text;
  v_label text := btrim(p_label);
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
  v_role := public.require_cafe_role(v_cafe_id, array['owner', 'operator']);

  if (v_label ~ '^[A-Za-z0-9][A-Za-z0-9 ._-]{0,15}$') is not true then
    raise exception 'label: 1 to 16 letters, digits, spaces, dots, hyphens and underscores'
      using errcode = 'GG011';
  end if;
  if p_is_app_bookable is null then
    raise exception 'is_app_bookable: is required' using errcode = 'GG011';
  end if;

  perform pg_advisory_xact_lock(hashtext('station_tier'), hashtext(v_tier_id::text));

  begin
    update public.stations
    set label = v_label,
        is_app_bookable = p_is_app_bookable
    where id = p_station_id;
  exception
    when unique_violation then
      raise exception 'label: another station of the tier has it' using errcode = 'GG012';
  end;

  update public.booking_seats
  set station_label = v_label
  where station_id = p_station_id
    and released_at is null
    and upper(during) > now()
    and station_label <> v_label;

  perform public.partner_audit(
    v_cafe_id, v_role, 'update_station', p_station_id,
    jsonb_build_object('is_app_bookable', p_is_app_bookable)
  );
end;
$$;

revoke execute on function public.update_station(uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.update_station(uuid, text, boolean) to authenticated;

-- delete_station(p_station_id uuid) returns void
--
-- Contract: deletes a station nobody has ever booked. One with any seat in its history stays. Takes the
-- tier lock: without it a hold could pick the station, lose it before writing its seats, and end up with
-- fewer seats than it charges for. For owner and operator. Audited `delete_station`.
--
-- Errors (SQLSTATE):
--   GG001  auth.uid() is null
--   GG007  no such station, or the caller has no role at its cafe
--   GG010  the caller is staff
--   GG012  a booking's seat references the station
create function public.delete_station(p_station_id uuid)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_tier_id uuid;
  v_cafe_id uuid;
  v_role text;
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
  v_role := public.require_cafe_role(v_cafe_id, array['owner', 'operator']);

  perform pg_advisory_xact_lock(hashtext('station_tier'), hashtext(v_tier_id::text));

  if exists (select 1 from public.booking_seats bs where bs.station_id = p_station_id) then
    raise exception 'the station has bookings' using errcode = 'GG012';
  end if;

  delete from public.stations where id = p_station_id;

  perform public.partner_audit(v_cafe_id, v_role, 'delete_station', p_station_id, '{}'::jsonb);
end;
$$;

revoke execute on function public.delete_station(uuid) from public, anon, authenticated;
grant execute on function public.delete_station(uuid) to authenticated;

-- set_cafe_hours(p_cafe_id uuid, p_hours jsonb) returns void
--
-- Contract: replaces the weekly hours. p_hours is an array of at most seven objects
-- {"weekday": 0-6, "opens_at": "HH:MM", "closes_at": "HH:MM", "is_overnight": boolean}; a weekday that is
-- missing is closed. Times are on the hour or the half hour, so app slots stay on the 30-minute grid.
-- Refused when an app booking that is confirmed or a live hold, and has not ended, would no longer be
-- inside the opening hours. It takes every tier lock of the cafe, in tier-id order, before it looks, and
-- create_booking repeats its hours check once it has its own, so a booking made at the same moment is
-- either seen here or refused there. For owner and operator. Audited `set_hours`.
--
-- Errors (SQLSTATE):
--   GG001  auth.uid() is null
--   GG007  the caller has no role at the cafe, or there is no such cafe
--   GG010  the caller is staff
--   GG011  not an array of at most seven, a malformed element, a repeated weekday, minutes other than 00
--          or 30, or a close that does not fit is_overnight
--   GG012  app bookings would fall outside the new hours; the message gives their number
create function public.set_cafe_hours(p_cafe_id uuid, p_hours jsonb)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_role text := public.require_cafe_role(p_cafe_id, array['owner', 'operator']);
  v_tier_id uuid;
  v_count integer;
begin
  if jsonb_typeof(p_hours) is distinct from 'array' then
    raise exception 'hours: must be an array' using errcode = 'GG011';
  end if;
  if jsonb_array_length(p_hours) > 7 then
    raise exception 'hours: at most one row per weekday' using errcode = 'GG011';
  end if;
  -- The shape first: the casts below rely on it.
  if exists (
    select 1
    from jsonb_array_elements(p_hours) as h (item)
    where (
      jsonb_typeof(h.item) = 'object'
      and h.item ->> 'weekday' ~ '^[0-6]$'
      and h.item ->> 'opens_at' ~ '^([01][0-9]|2[0-3]):(00|30)$'
      and h.item ->> 'closes_at' ~ '^([01][0-9]|2[0-3]):(00|30)$'
      and jsonb_typeof(h.item -> 'is_overnight') = 'boolean'
    ) is not true
  ) then
    raise exception 'hours: each needs a weekday (0-6), opens_at and closes_at on the half hour, and is_overnight'
      using errcode = 'GG011';
  end if;
  if (select count(distinct h.item ->> 'weekday') from jsonb_array_elements(p_hours) as h (item))
     < jsonb_array_length(p_hours) then
    raise exception 'hours: a weekday is repeated' using errcode = 'GG011';
  end if;
  -- The same rule as cafe_hours_close_after_open.
  if exists (
    select 1
    from jsonb_array_elements(p_hours) as h (item)
    where case
      when (h.item -> 'is_overnight')::boolean
        then (h.item ->> 'closes_at')::time > (h.item ->> 'opens_at')::time
      else (h.item ->> 'closes_at')::time <= (h.item ->> 'opens_at')::time
    end
  ) then
    raise exception 'hours: a day closes after it opens, or at or before that time when it is overnight'
      using errcode = 'GG011';
  end if;

  -- Two saves of one cafe queue here, whether or not it has a tier to lock.
  perform 1 from public.cafes c where c.id = p_cafe_id for no key update;

  for v_tier_id in
    select t.id from public.station_tiers t where t.cafe_id = p_cafe_id order by t.id
  loop
    perform pg_advisory_xact_lock(hashtext('station_tier'), hashtext(v_tier_id::text));
  end loop;

  delete from public.cafe_hours h where h.cafe_id = p_cafe_id;
  insert into public.cafe_hours (cafe_id, weekday, opens_at, closes_at, is_overnight)
  select
    p_cafe_id,
    (h.item ->> 'weekday')::smallint,
    (h.item ->> 'opens_at')::time,
    (h.item ->> 'closes_at')::time,
    (h.item -> 'is_overnight')::boolean
  from jsonb_array_elements(p_hours) as h (item);

  select count(*)
  into v_count
  from public.bookings b
  where b.cafe_id = p_cafe_id
    and b.source = 'app'
    and (b.status = 'confirmed' or (b.status = 'held' and b.hold_expires_at > now()))
    and b.ends_at > now()
    and not public.cafe_is_open_during(p_cafe_id, b.starts_at, b.ends_at);
  if v_count > 0 then
    raise exception 'hours: % app booking(s) would fall outside them', v_count using errcode = 'GG012';
  end if;

  perform public.partner_audit(p_cafe_id, v_role, 'set_hours', p_cafe_id, '{}'::jsonb);
end;
$$;

revoke execute on function public.set_cafe_hours(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.set_cafe_hours(uuid, jsonb) to authenticated;

-- set_cafe_games(p_cafe_id uuid, p_game_ids uuid[]) returns void
--
-- Contract: replaces the list of games the cafe offers; an id given twice counts once. For owner and
-- operator. Audited `set_games`.
--
-- Errors (SQLSTATE):
--   GG001  auth.uid() is null
--   GG007  the caller has no role at the cafe, or there is no such cafe
--   GG010  the caller is staff
--   GG011  no array, more than 60 games, or an id that is not a game
create function public.set_cafe_games(p_cafe_id uuid, p_game_ids uuid[])
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_role text := public.require_cafe_role(p_cafe_id, array['owner', 'operator']);
  v_game_ids uuid[];
begin
  if p_game_ids is null then
    raise exception 'game_ids: is required' using errcode = 'GG011';
  end if;
  v_game_ids := array(select distinct g.id from unnest(p_game_ids) as g (id));
  if cardinality(v_game_ids) > 60 then
    raise exception 'game_ids: at most 60' using errcode = 'GG011';
  end if;
  if (select count(*) from public.games g where g.id = any (v_game_ids)) < cardinality(v_game_ids) then
    raise exception 'game_ids: no such game' using errcode = 'GG011';
  end if;

  -- Two saves of one cafe queue here.
  perform 1 from public.cafes c where c.id = p_cafe_id for no key update;

  delete from public.cafe_games g where g.cafe_id = p_cafe_id;
  insert into public.cafe_games (cafe_id, game_id)
  select p_cafe_id, g.id from unnest(v_game_ids) as g (id);

  perform public.partner_audit(
    p_cafe_id, v_role, 'set_games', p_cafe_id, jsonb_build_object('count', cardinality(v_game_ids))
  );
end;
$$;

revoke execute on function public.set_cafe_games(uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.set_cafe_games(uuid, uuid[]) to authenticated;
