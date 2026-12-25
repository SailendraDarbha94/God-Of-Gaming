-- Accepting the partner terms, and publishing, hiding and relisting a cafe (docs/spec/03-database.md,
-- Functions > Publishing; ADR 0014, ADR 0016). Both security definer, granted to authenticated only.

-- accept_partner_terms(p_cafe_id uuid, p_terms_version text) returns void
--
-- Contract: records that this owner has checked the cafe's listing and accepts this version of the
-- partner terms. For owners only: an operator cannot accept for a cafe. One row per acceptance, and the
-- history is kept. Audited `accept_terms`.
--
-- Errors (SQLSTATE):
--   GG001  auth.uid() is null
--   GG007  the caller has no role at the cafe, or there is no such cafe
--   GG010  the caller is staff or an operator
--   GG011  the version is not a date with an optional suffix, such as 2026-11-17-draft
create function public.accept_partner_terms(p_cafe_id uuid, p_terms_version text)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_role text := public.require_cafe_role(p_cafe_id, array['owner']);
  v_acceptance_id uuid;
begin
  -- The same rule as the check on partner_terms_acceptances.terms_version.
  if (p_terms_version ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}(-[a-z0-9]+)*$') is not true then
    raise exception 'terms_version: must start with its date' using errcode = 'GG011';
  end if;

  insert into public.partner_terms_acceptances (cafe_id, user_id, terms_version)
  values (p_cafe_id, auth.uid(), p_terms_version)
  returning id into v_acceptance_id;

  perform public.partner_audit(
    p_cafe_id, v_role, 'accept_terms', v_acceptance_id, jsonb_build_object('version', p_terms_version)
  );
end;
$$;

revoke execute on function public.accept_partner_terms(uuid, text) from public, anon, authenticated;
grant execute on function public.accept_partner_terms(uuid, text) to authenticated;

-- set_cafe_status(p_cafe_id uuid, p_status cafe_status) returns void
--
-- Contract: publishes, hides or relists a cafe.
--   draft  -> live    operator only; passes the publish gate; sets first_published_at, freezing the slug
--   live   -> paused  owner or operator; always allowed. Bookings already made stay in place
--   paused -> live    owner or operator; passes the publish gate
-- Anything else is refused: a cafe never returns to draft. The publish gate lists every missing item by
-- the names publishChecklist() in @gog/domain uses: owner_terms (an acceptance by someone who is an owner
-- now), hours (at least one weekday), stations (a tier with an active station), live_city, and
-- not_suspended, so a cafe an operator stopped cannot list itself again. Publishing leaves app bookings
-- as they are, which for a new cafe is off. Audited `set_status`.
--
-- Errors (SQLSTATE):
--   GG001  auth.uid() is null
--   GG007  the caller has no role at the cafe, or there is no such cafe
--   GG008  the transition does not exist, or the cafe already has the status
--   GG010  the caller is staff, or an owner publishing a draft
--   GG014  the publish gate; the message lists what is missing
create function public.set_cafe_status(p_cafe_id uuid, p_status public.cafe_status)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_role text := public.require_cafe_role(p_cafe_id, array['owner', 'operator']);
  v_cafe public.cafes%rowtype;
  v_missing text[];
begin
  select * into strict v_cafe from public.cafes c where c.id = p_cafe_id for no key update;

  if (
    (v_cafe.status = 'draft' and p_status = 'live')
    or (v_cafe.status = 'live' and p_status = 'paused')
    or (v_cafe.status = 'paused' and p_status = 'live')
  ) is not true then
    raise exception 'a % cafe cannot become %', v_cafe.status, coalesce(p_status::text, 'null')
      using errcode = 'GG008';
  end if;
  if v_cafe.status = 'draft' and v_role <> 'operator' then
    raise exception 'only an operator publishes a cafe' using errcode = 'GG010';
  end if;

  if p_status = 'live' then
    v_missing := array(
      select g.item
      from (
        values
          (1, 'owner_terms', exists (
            select 1
            from public.partner_terms_acceptances p
            join public.cafe_members m on m.cafe_id = p.cafe_id and m.user_id = p.user_id
            where p.cafe_id = p_cafe_id
              and m.role = 'owner'
          )),
          (2, 'hours', exists (select 1 from public.cafe_hours h where h.cafe_id = p_cafe_id)),
          (3, 'stations', exists (
            select 1
            from public.stations s
            join public.station_tiers t on t.id = s.tier_id
            where t.cafe_id = p_cafe_id
              and s.is_active
          )),
          (4, 'live_city', exists (
            select 1
            from public.areas a
            join public.cities ci on ci.id = a.city_id
            where a.id = v_cafe.area_id
              and ci.is_live
          )),
          (5, 'not_suspended', v_cafe.suspended_at is null)
      ) as g (n, item, is_met)
      where not g.is_met
      order by g.n
    );
    if cardinality(v_missing) > 0 then
      raise exception 'not ready to be listed: %', array_to_string(v_missing, ', ') using errcode = 'GG014';
    end if;
  end if;

  update public.cafes
  set status = p_status,
      first_published_at = case
        when p_status = 'live' then coalesce(first_published_at, now())
        else first_published_at
      end
  where id = p_cafe_id;

  perform public.partner_audit(
    p_cafe_id, v_role, 'set_status', p_cafe_id,
    jsonb_build_object('from', v_cafe.status, 'to', p_status)
  );
end;
$$;

revoke execute on function public.set_cafe_status(uuid, public.cafe_status) from public, anon, authenticated;
grant execute on function public.set_cafe_status(uuid, public.cafe_status) to authenticated;
