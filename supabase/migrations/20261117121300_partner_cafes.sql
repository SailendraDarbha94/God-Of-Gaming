-- partner_cafes and partner_cafe (docs/spec/03-database.md, Functions > Partner reads; ADR 0015). A
-- cafe's own people read it here, whatever its status; the public policies stay "live rows only".

-- partner_cafes() returns table (cafe_id, slug, name, status, area_name, role, app_bookings_enabled,
--   unacknowledged_count)
--
-- Contract: "My cafes". An operator gets every cafe with role 'operator'; anyone else gets the cafes they
-- are a member of, with that role, and nobody gets a row unless the session was opened with an SMS code.
-- unacknowledged_count is the cafe's confirmed app bookings that nobody there has acknowledged and that
-- have not ended, whatever their start. Ordered by name. Security definer; granted to authenticated only.
--
-- Errors (SQLSTATE):
--   GG001  auth.uid() is null
create function public.partner_cafes()
returns table (
  cafe_id uuid,
  slug text,
  name text,
  status public.cafe_status,
  area_name text,
  role text,
  app_bookings_enabled boolean,
  unacknowledged_count integer
)
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_user_id uuid := auth.uid();
  v_is_operator boolean := public.is_platform_operator();
begin
  if v_user_id is null then
    raise exception 'authentication required' using errcode = 'GG001';
  end if;

  if not public.is_otp_session() then
    return;
  end if;

  return query
    select
      c.id,
      c.slug,
      c.name,
      c.status,
      a.name,
      case when v_is_operator then 'operator' else m.role::text end,
      c.app_bookings_enabled,
      (
        select count(*)::integer
        from public.bookings b
        where b.cafe_id = c.id
          and b.source = 'app'
          and b.acknowledged_at is null
          and b.status = 'confirmed'
          and b.ends_at > now()
      )
    from public.cafes c
    join public.areas a on a.id = c.area_id
    left join public.cafe_members m on m.cafe_id = c.id and m.user_id = v_user_id
    where v_is_operator or m.user_id is not null
    order by c.name, c.slug;
end;
$$;

revoke execute on function public.partner_cafes() from public, anon, authenticated;
grant execute on function public.partner_cafes() to authenticated;

-- partner_cafe(p_cafe_id uuid) returns jsonb
--
-- Contract: one cafe as its own people see it, whatever its status, with every tier and every station,
-- inactive and unpledged ones included. For owner, staff and operator. The document's keys are listed in
-- docs/spec/03-database.md; times are Postgres's own text forms. Images are ordered by sort_order, hours
-- by weekday, tiers by sort_order then name, stations by label. `closures` leaves out those that have
-- ended. `terms` is the latest acceptance by someone who is an owner now, or null. `counter_tested_at` is
-- when the cafe last completed an app booking it had checked in (the visit's test booking), or null.
-- Security definer; granted to authenticated only.
--
-- Errors (SQLSTATE):
--   GG001  auth.uid() is null
--   GG007  the caller has no role at the cafe, or there is no such cafe
create function public.partner_cafe(p_cafe_id uuid)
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
