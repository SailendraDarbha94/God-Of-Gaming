-- Group rates in the listing functions (docs/spec/03-database.md, Functions > Listing and Partner; ADR
-- 0019). save_station_tier gains a parameter, so the function of migration 20261117121500 is dropped and
-- made again with the same grants; partner_cafe keeps its signature.

drop function public.save_station_tier(uuid, public.station_kind, text, integer, jsonb, smallint, uuid, text);

-- save_station_tier(p_cafe_id uuid, p_kind station_kind, p_name text, p_hourly_rate_paise integer,
--   p_group_rates_paise integer[], p_specs jsonb, p_sort_order smallint, p_tier_id uuid = null,
--   p_description text = null) returns uuid
--
-- Contract: creates a tier when p_tier_id is null, otherwise replaces every field of that tier, and
-- returns its id. p_group_rates_paise holds the rates for 2, 3 and 4 players on one station, from 2 up and
-- without gaps; with any of them p_hourly_rate_paise is the rate for one player, and `{}` means one rate
-- whoever plays. New rates apply to new holds only: a booking keeps those copied when it was held. For
-- owner and operator. Audited `save_tier`, with the old and new rates that changed.
--
-- Errors (SQLSTATE):
--   GG001  auth.uid() is null
--   GG007  the caller has no role at the cafe, there is no such cafe, or the tier is not in it
--   GG010  the caller is staff
--   GG011  no kind; name not 2-40 characters; a rate outside 1,000-500,000 paise; no list of group rates,
--          more than 3, any on a kind players do not share (pc, vr, sim_racing), or one below the rate for
--          one player fewer; description over 300; sort order outside 0-99; specs not an object of at
--          most 12 keys (^[a-z][a-z0-9_]{0,31}$) with string values of 1-60 characters
--   GG012  another tier of the cafe has the name
create function public.save_station_tier(
  p_cafe_id uuid,
  p_kind public.station_kind,
  p_name text,
  p_hourly_rate_paise integer,
  p_group_rates_paise integer[],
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
  v_old public.station_tiers%rowtype;
  v_changes jsonb := '{}';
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
  if (cardinality(p_group_rates_paise) <= 3) is not true then
    raise exception 'group_rates_paise: must be a list of at most 3, for 2, 3 and 4 players' using errcode = 'GG011';
  end if;
  if cardinality(p_group_rates_paise) > 0 and p_kind not in ('ps5', 'xbox', 'switch', 'other') then
    raise exception 'group_rates_paise: players share a console, not a station of this kind' using errcode = 'GG011';
  end if;
  if exists (
    select 1
    from unnest(p_group_rates_paise) as g (rate)
    where (g.rate between 1000 and 500000) is not true
  ) then
    raise exception 'group_rates_paise: each must be 1000 to 500000 (Rs 10 to Rs 5,000)' using errcode = 'GG011';
  end if;
  if exists (
    select 1
    from unnest(
      array_prepend(p_hourly_rate_paise, p_group_rates_paise),
      p_group_rates_paise
    ) as g (rate, rate_with_one_more)
    where g.rate_with_one_more < g.rate
  ) then
    raise exception 'group_rates_paise: more players may not cost less' using errcode = 'GG011';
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
    select t.*
    into v_old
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
        cafe_id, kind, name, description, hourly_rate_paise, group_rates_paise, specs, sort_order
      )
      values (
        p_cafe_id, p_kind, btrim(p_name), v_description, p_hourly_rate_paise, p_group_rates_paise, p_specs,
        p_sort_order
      )
      returning id into v_tier_id;
    else
      update public.station_tiers
      set kind = p_kind,
          name = btrim(p_name),
          description = v_description,
          hourly_rate_paise = p_hourly_rate_paise,
          group_rates_paise = p_group_rates_paise,
          specs = p_specs,
          sort_order = p_sort_order
      where id = p_tier_id;
      v_tier_id := p_tier_id;
    end if;
  exception
    when unique_violation then
      raise exception 'name: another tier of the cafe has it' using errcode = 'GG012';
  end;

  if v_old.hourly_rate_paise <> p_hourly_rate_paise then
    v_changes := v_changes || jsonb_build_object(
      'old_hourly_rate_paise', v_old.hourly_rate_paise,
      'new_hourly_rate_paise', p_hourly_rate_paise
    );
  end if;
  if v_old.group_rates_paise <> p_group_rates_paise then
    v_changes := v_changes || jsonb_build_object(
      'old_group_rates_paise', v_old.group_rates_paise,
      'new_group_rates_paise', p_group_rates_paise
    );
  end if;
  perform public.partner_audit(p_cafe_id, v_role, 'save_tier', v_tier_id, v_changes);
  return v_tier_id;
end;
$$;

revoke execute on function public.save_station_tier(uuid, public.station_kind, text, integer, integer[], jsonb, smallint, uuid, text) from public, anon, authenticated;
grant execute on function public.save_station_tier(uuid, public.station_kind, text, integer, integer[], jsonb, smallint, uuid, text) to authenticated;

-- partner_cafe(p_cafe_id uuid) returns jsonb
--
-- Contract: as in migration 20261117121300, and each tier has its `group_rates_paise`.
--
-- Errors (SQLSTATE):
--   GG001  auth.uid() is null
--   GG007  the caller has no role at the cafe, or there is no such cafe
create or replace function public.partner_cafe(p_cafe_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_role text := public.require_cafe_role(p_cafe_id, array['owner', 'staff', 'operator']);
  v_cafe jsonb;
begin
  select jsonb_build_object(
    'id', c.id,
    'slug', c.slug,
    'name', c.name,
    'status', c.status,
    'first_published_at', c.first_published_at,
    'role', v_role,
    'area', jsonb_build_object(
      'id', a.id,
      'slug', a.slug,
      'name', a.name,
      'city_slug', ci.slug,
      'city_name', ci.name,
      'city_is_live', ci.is_live
    ),
    'address_line', c.address_line,
    'lat', c.lat,
    'lng', c.lng,
    'description', c.description,
    'amenities', c.amenities,
    'whatsapp', c.whatsapp,
    'maps_url', c.maps_url,
    'app_bookings_enabled', c.app_bookings_enabled,
    'app_bookings_approved_at', c.app_bookings_approved_at,
    'suspended_at', c.suspended_at,
    'counter_tested_at', (
      select max(b.closed_at)
      from public.bookings b
      where b.cafe_id = c.id
        and b.source = 'app'
        and b.status = 'completed'
        and b.checked_in_at is not null
    ),
    'app_notice_minutes', c.app_notice_minutes,
    'no_show_grace_minutes', c.no_show_grace_minutes,
    'images', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object('id', i.id, 'url', i.url, 'alt', i.alt, 'sort_order', i.sort_order)
          order by i.sort_order
        )
        from public.cafe_images i
        where i.cafe_id = c.id
      ),
      '[]'::jsonb
    ),
    'hours', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'weekday', h.weekday,
            'opens_at', h.opens_at,
            'closes_at', h.closes_at,
            'is_overnight', h.is_overnight
          )
          order by h.weekday
        )
        from public.cafe_hours h
        where h.cafe_id = c.id
      ),
      '[]'::jsonb
    ),
    'tiers', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'id', t.id,
            'kind', t.kind,
            'name', t.name,
            'description', t.description,
            'hourly_rate_paise', t.hourly_rate_paise,
            'group_rates_paise', t.group_rates_paise,
            'specs', t.specs,
            'sort_order', t.sort_order,
            'stations', coalesce(
              (
                select jsonb_agg(
                  jsonb_build_object(
                    'id', s.id,
                    'label', s.label,
                    'is_active', s.is_active,
                    'is_app_bookable', s.is_app_bookable
                  )
                  order by s.label
                )
                from public.stations s
                where s.tier_id = t.id
              ),
              '[]'::jsonb
            )
          )
          order by t.sort_order, t.name
        )
        from public.station_tiers t
        where t.cafe_id = c.id
      ),
      '[]'::jsonb
    ),
    'game_ids', coalesce(
      (
        select jsonb_agg(g.game_id order by g.game_id)
        from public.cafe_games g
        where g.cafe_id = c.id
      ),
      '[]'::jsonb
    ),
    'closures', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'id', x.id,
            'starts_at', lower(x.during),
            'ends_at', upper(x.during),
            'note', x.note
          )
          order by lower(x.during), x.id
        )
        from public.cafe_closures x
        where x.cafe_id = c.id
          and upper(x.during) > now()
      ),
      '[]'::jsonb
    ),
    'terms', (
      select jsonb_build_object('version', p.terms_version, 'accepted_at', p.accepted_at)
      from public.partner_terms_acceptances p
      join public.cafe_members o
        on o.cafe_id = p.cafe_id and o.user_id = p.user_id and o.role = 'owner'
      where p.cafe_id = c.id
      order by p.accepted_at desc
      limit 1
    )
  )
  into strict v_cafe
  from public.cafes c
  join public.areas a on a.id = c.area_id
  join public.cities ci on ci.id = a.city_id
  where c.id = p_cafe_id;

  return v_cafe;
end;
$$;

revoke execute on function public.partner_cafe(uuid) from public, anon, authenticated;
grant execute on function public.partner_cafe(uuid) to authenticated;
