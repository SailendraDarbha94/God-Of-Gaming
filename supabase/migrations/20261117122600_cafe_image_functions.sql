-- The photos of a cafe's listing (docs/spec/03-database.md, Functions > Photos; ADR 0015). The files are
-- in the cafe-images bucket (migration 20261117122500); these write the rows that put them on the
-- listing. The limits are pinned in @gog/domain as LISTING_RULES. For operators. All security definer,
-- granted to authenticated only.

-- add_cafe_image(p_cafe_id uuid, p_url text, p_alt text) returns uuid
--
-- Contract: puts an uploaded photo at the end of the cafe's listing and returns the row's id; the first
-- photo is the cover. p_url is the public address of an object in the cafe's own folder of the bucket.
-- p_alt says what the photo shows, and may be empty. Audited `add_image`.
--
-- Errors (SQLSTATE):
--   GG001  auth.uid() is null
--   GG007  the caller has no role at the cafe, or there is no such cafe
--   GG010  the caller is an owner or staff
--   GG011  an address outside the cafe's folder, or with no photo there; more than 140 characters of
--          p_alt; or the cafe has 12 photos already
create function public.add_cafe_image(p_cafe_id uuid, p_url text, p_alt text)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_role text := public.require_cafe_role(p_cafe_id, array['operator']);
  v_folder text := '/storage/v1/object/public/cafe-images/' || p_cafe_id::text || '/';
  v_last smallint;
  v_count integer;
  v_image_id uuid;
begin
  if (p_url ~ ('^https?://[^/]+' || v_folder || '[A-Za-z0-9._-]{1,128}$')) is not true then
    raise exception 'url: must be a photo in the folder of the cafe' using errcode = 'GG011';
  end if;
  if (char_length(btrim(p_alt)) <= 140) is not true then
    raise exception 'alt: must have at most 140 characters' using errcode = 'GG011';
  end if;
  -- Nested, not joined with `and`: the shim has no storage schema, and naming its table there fails.
  if to_regclass('storage.objects') is not null then
    if not exists (
      select 1
      from storage.objects o
      where o.bucket_id = 'cafe-images'
        and o.name = p_cafe_id::text || '/' || split_part(p_url, v_folder, 2)
    ) then
      raise exception 'url: there is no such photo' using errcode = 'GG011';
    end if;
  end if;

  -- Locked, so two photos added at the same moment neither pass the limit nor take the same place.
  perform 1 from public.cafes c where c.id = p_cafe_id for no key update;
  select count(*), max(i.sort_order) into v_count, v_last
  from public.cafe_images i
  where i.cafe_id = p_cafe_id;
  if v_count >= 12 then
    raise exception 'images: at most 12' using errcode = 'GG011';
  end if;

  insert into public.cafe_images (cafe_id, url, alt, sort_order)
  values (p_cafe_id, p_url, btrim(p_alt), coalesce(v_last + 1, 0))
  returning id into v_image_id;

  perform public.partner_audit(p_cafe_id, v_role, 'add_image', v_image_id, '{}'::jsonb);
  return v_image_id;
end;
$$;

revoke execute on function public.add_cafe_image(uuid, text, text) from public, anon, authenticated;
grant execute on function public.add_cafe_image(uuid, text, text) to authenticated;

-- remove_cafe_image(p_image_id uuid) returns text
--
-- Contract: takes a photo off the listing and returns its address, so that the caller can delete the
-- file: a draft's rows cannot be read to find it. The next photo becomes the cover when this was it.
-- Audited `remove_image`.
--
-- Errors (SQLSTATE):
--   GG001  auth.uid() is null
--   GG007  no such photo, or the caller has no role at its cafe
--   GG010  the caller is an owner or staff
create function public.remove_cafe_image(p_image_id uuid)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_cafe_id uuid;
  v_role text;
  v_url text;
begin
  if auth.uid() is null then
    raise exception 'authentication required' using errcode = 'GG001';
  end if;

  select i.cafe_id into v_cafe_id from public.cafe_images i where i.id = p_image_id;
  if not found then
    raise exception 'photo not found' using errcode = 'GG007';
  end if;
  v_role := public.require_cafe_role(v_cafe_id, array['operator']);

  delete from public.cafe_images i where i.id = p_image_id returning i.url into v_url;
  if not found then
    raise exception 'photo not found' using errcode = 'GG007';
  end if;

  perform public.partner_audit(v_cafe_id, v_role, 'remove_image', p_image_id, '{}'::jsonb);
  return v_url;
end;
$$;

revoke execute on function public.remove_cafe_image(uuid) from public, anon, authenticated;
grant execute on function public.remove_cafe_image(uuid) to authenticated;

-- reorder_cafe_images(p_cafe_id uuid, p_image_ids uuid[]) returns void
--
-- Contract: puts the cafe's photos in the order of p_image_ids, the first being the cover. Audited
-- `reorder_images`.
--
-- Errors (SQLSTATE):
--   GG001  auth.uid() is null
--   GG007  the caller has no role at the cafe, or there is no such cafe
--   GG010  the caller is an owner or staff
--   GG011  p_image_ids is not each of the cafe's photos once, as when one was added in the meantime
create function public.reorder_cafe_images(p_cafe_id uuid, p_image_ids uuid[])
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_role text := public.require_cafe_role(p_cafe_id, array['operator']);
begin
  perform 1 from public.cafes c where c.id = p_cafe_id for no key update;
  if array(select i.id from public.cafe_images i where i.cafe_id = p_cafe_id order by i.id)
    is distinct from array(select n.id from unnest(p_image_ids) as n (id) order by n.id)
  then
    raise exception 'image_ids: must be each photo of the cafe once' using errcode = 'GG011';
  end if;

  -- In two steps, because unique (cafe_id, sort_order) is checked row by row.
  update public.cafe_images i set sort_order = i.sort_order + 1000 where i.cafe_id = p_cafe_id;
  update public.cafe_images i
  set sort_order = array_position(p_image_ids, i.id) - 1
  where i.cafe_id = p_cafe_id;

  perform public.partner_audit(p_cafe_id, v_role, 'reorder_images', p_cafe_id, '{}'::jsonb);
end;
$$;

revoke execute on function public.reorder_cafe_images(uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.reorder_cafe_images(uuid, uuid[]) to authenticated;
