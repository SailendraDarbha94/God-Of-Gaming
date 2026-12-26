-- Photo uploads: who may write to the cafe-images bucket, and what it takes
-- (docs/spec/03-database.md, Storage; ADR 0015). The bucket itself is migration 20261104122700.

-- can_write_cafe_image(p_name text) returns boolean
--
-- Contract: whether the caller may put an object of this name into the cafe-images bucket: an operator,
-- and only into a folder named after a cafe, whatever the cafe's status. The policy below calls it as
-- the request's role, under which the cafes policy hides drafts, so the check runs as definer. The
-- folder is compared as text, so a malformed name is refused instead of raising. Granted to
-- authenticated, because the policy needs it.
-- Errors: none.
create function public.can_write_cafe_image(p_name text)
returns boolean
language sql
stable
security definer
set search_path = public, extensions
as $$
  select public.is_platform_operator()
    and exists (select 1 from public.cafes c where c.id::text = split_part(p_name, '/', 1));
$$;

revoke execute on function public.can_write_cafe_image(text) from public, anon, authenticated;
grant execute on function public.can_write_cafe_image(text) to authenticated;

-- The Homebrew shim has no storage schema, so the rest only runs where there is one. There is no update
-- policy: an upload never overwrites. The bucket stays public, so anyone who has a photo's address can
-- open it, a draft's included.
do $$
begin
  if exists (
    select 1
    from information_schema.tables
    where table_schema = 'storage' and table_name = 'buckets'
  ) and exists (
    select 1
    from information_schema.tables
    where table_schema = 'storage' and table_name = 'objects'
  ) then
    update storage.buckets
    set file_size_limit = 5242880, -- 5 MiB
      allowed_mime_types = '{image/jpeg,image/png,image/webp}'
    where id = 'cafe-images';

    create policy "cafe-images: operators upload into a cafe folder"
      on storage.objects
      for insert
      to authenticated
      with check (bucket_id = 'cafe-images' and public.can_write_cafe_image(name));

    create policy "cafe-images: operators delete"
      on storage.objects
      for delete
      to authenticated
      using (bucket_id = 'cafe-images' and (select public.is_platform_operator()));

    -- The Storage API deletes only what the caller can select: without this policy it answers a delete
    -- with success and keeps the file.
    create policy "cafe-images: operators see the files they may delete"
      on storage.objects
      for select
      to authenticated
      using (bucket_id = 'cafe-images' and (select public.is_platform_operator()));
  end if;
end;
$$;
