-- 012: photos (docs/spec/03-database.md, Storage and Functions > Photos; ADR 0015): who may upload to the
-- cafe-images bucket, and the functions that put a photo on a cafe's listing.
-- Users (9199998000NN, never the persona numbers): 1111... owns Pixel Den and Level Up Lounge, 2222... is
-- staff at both, 3333... is a player with no cafe, 9999... is the operator.
-- Seed rows: Pixel Den ...301 (live), with photos ...511 to ...513; Level Up Lounge ...307, a draft with
-- none.
-- The Homebrew shim has no storage schema: the cases that need one skip there. Deleting a file is tried
-- through the Storage API by the contract suite, because the schema refuses a direct delete.
begin;
select plan(55);

-- A caller's claims as GoTrue issues them; `p_method` is how the session was opened.
create function pg_temp.sign_in(p_digit text, p_method text default 'otp') returns text
language sql as $$
  select set_config(
    'request.jwt.claims',
    jsonb_build_object(
      'sub', format('%1$s-%2$s-4%3$s-8%3$s-%4$s',
        repeat(p_digit, 8), repeat(p_digit, 4), repeat(p_digit, 3), repeat(p_digit, 12)),
      'role', 'authenticated',
      'amr', jsonb_build_array(jsonb_build_object('method', p_method, 'timestamp', 0))
    )::text,
    true
  )
$$;

create function pg_temp.audited(p_action text) returns bigint
language sql security definer as $$
  select count(*) from public.partner_audit_log where action = p_action
$$;

-- The address of a file in a cafe's folder; `p_cafe` is the end of the cafe's id.
create function pg_temp.photo_url(p_cafe text, p_file text) returns text
language sql immutable as $$
  select format(
    'http://127.0.0.1:54321/storage/v1/object/public/cafe-images/00000000-0000-4000-8000-000000000%s/%s',
    p_cafe, p_file
  )
$$;

-- What a cafe shows, in order, as the table's owner reads it: the files' names, and the rows' ids.
create function pg_temp.photos(p_cafe text) returns text[]
language sql stable security definer as $$
  select array_agg(split_part(i.url, '/', -1) order by i.sort_order)
  from public.cafe_images i
  where i.cafe_id = format('00000000-0000-4000-8000-000000000%s', p_cafe)::uuid
$$;

create function pg_temp.image_ids(p_cafe text) returns uuid[]
language sql stable security definer as $$
  select array_agg(i.id order by i.sort_order)
  from public.cafe_images i
  where i.cafe_id = format('00000000-0000-4000-8000-000000000%s', p_cafe)::uuid
$$;

-- An upload as the Storage API writes it, under the caller's own role and policies.
create function pg_temp.upload(p_name text, p_bucket text default 'cafe-images') returns void
language plpgsql as $$
begin
  insert into storage.objects (bucket_id, name) values (p_bucket, p_name);
end;
$$;

-- A file that is there already, whoever put it there; nothing to do on the shim.
create function pg_temp.has_file(p_name text) returns void
language plpgsql security definer as $$
begin
  if to_regclass('storage.objects') is not null then
    insert into storage.objects (bucket_id, name) values ('cafe-images', p_name);
  end if;
end;
$$;

insert into auth.users (id, phone, phone_confirmed_at) values
  ('11111111-1111-4111-8111-111111111111', '919999800001', now()),
  ('22222222-2222-4222-8222-222222222222', '919999800002', now()),
  ('33333333-3333-4333-8333-333333333333', '919999800003', now()),
  ('99999999-9999-4999-8999-999999999999', '919999800009', now());
insert into public.platform_operators (phone) values ('919999800009');
insert into public.cafe_members (cafe_id, user_id, role) values
  ('00000000-0000-4000-8000-000000000301', '11111111-1111-4111-8111-111111111111', 'owner'),
  ('00000000-0000-4000-8000-000000000301', '22222222-2222-4222-8222-222222222222', 'staff'),
  ('00000000-0000-4000-8000-000000000307', '11111111-1111-4111-8111-111111111111', 'owner'),
  ('00000000-0000-4000-8000-000000000307', '22222222-2222-4222-8222-222222222222', 'staff');

-- can_write_cafe_image ------------------------------------------------------------------------------
set local role authenticated;
select pg_temp.sign_in('9');
select is(public.can_write_cafe_image(name), expected, what)
from (values
  ('00000000-0000-4000-8000-000000000307/a.jpg', true, 'an operator may upload into the folder of a draft'),
  ('00000000-0000-4000-8000-000000000301/a.jpg', true, 'and into the folder of a listed cafe'),
  ('00000000-0000-4000-8000-000000000999/a.jpg', false, 'but not into the folder of no cafe'),
  ('a.jpg', false, 'nor outside a folder'),
  ('not-a-uuid/a.jpg', false, 'nor into a folder that is no id, which is refused and not an error'),
  ('/00000000-0000-4000-8000-000000000307/a.jpg', false, 'nor under an empty folder'),
  (null, false, 'nor without a name')
) as t (name, expected, what);
select pg_temp.sign_in('9', 'password');
select ok(
  not public.can_write_cafe_image('00000000-0000-4000-8000-000000000307/a.jpg'),
  'an operator who signed in with a password may not upload'
);
select pg_temp.sign_in('1');
select ok(not public.can_write_cafe_image('00000000-0000-4000-8000-000000000307/a.jpg'), 'an owner may not upload');
select pg_temp.sign_in('2');
select ok(not public.can_write_cafe_image('00000000-0000-4000-8000-000000000307/a.jpg'), 'staff may not upload');
select pg_temp.sign_in('3');
select ok(not public.can_write_cafe_image('00000000-0000-4000-8000-000000000307/a.jpg'), 'a player may not upload');

-- The bucket and its policies -------------------------------------------------------------------------
reset role;
create temp table storage_results (n serial, line text);
grant all on storage_results to authenticated, anon;
grant usage on sequence storage_results_n_seq to authenticated, anon;
do $$
begin
  if to_regclass('storage.objects') is null then
    insert into storage_results (line) select skip('no storage schema here', 13);
    return;
  end if;

  insert into storage_results (line)
  select is(
    (select array[public::text, file_size_limit::text, allowed_mime_types::text]
     from storage.buckets where id = 'cafe-images'),
    array['true', '5242880', '{image/jpeg,image/png,image/webp}'],
    'the bucket is public and takes JPEG, PNG and WebP up to 5 MiB'
  );

  set local role authenticated;
  perform pg_temp.sign_in('9');
  insert into storage_results (line)
  select lives_ok(
    $sql$select pg_temp.upload('00000000-0000-4000-8000-000000000307/operator.jpg')$sql$,
    'an operator uploads into the folder of the draft'
  );
  insert into storage_results (line)
  select throws_ok(sql, '42501', null, what)
  from (values
    ($sql$select pg_temp.upload('00000000-0000-4000-8000-000000000999/a.jpg')$sql$,
     'the folder of no cafe is refused'),
    ($sql$select pg_temp.upload('a.jpg')$sql$, 'a file outside a folder is refused'),
    ($sql$select pg_temp.upload('00000000-0000-4000-8000-000000000307/a.jpg', 'another-bucket')$sql$,
     'another bucket is refused')
  ) as t (sql, what);
  update storage.objects set name = '00000000-0000-4000-8000-000000000307/renamed.jpg' where bucket_id = 'cafe-images';
  insert into storage_results (line)
  select is(
    (select count(*) from storage.objects where bucket_id = 'cafe-images'), 1::bigint,
    'an operator can select the file, which the Storage API needs to delete it'
  );

  perform pg_temp.sign_in('9', 'password');
  insert into storage_results (line)
  select throws_ok(
    $sql$select pg_temp.upload('00000000-0000-4000-8000-000000000307/b.jpg')$sql$, '42501', null,
    'an operator who signed in with a password is refused'
  );
  perform pg_temp.sign_in('1');
  insert into storage_results (line)
  select throws_ok(
    $sql$select pg_temp.upload('00000000-0000-4000-8000-000000000307/b.jpg')$sql$, '42501', null,
    'the owner of the cafe is refused'
  );
  perform pg_temp.sign_in('2');
  insert into storage_results (line)
  select throws_ok(
    $sql$select pg_temp.upload('00000000-0000-4000-8000-000000000307/b.jpg')$sql$, '42501', null,
    'its staff are refused'
  );
  insert into storage_results (line)
  select is(
    (select count(*) from storage.objects), 0::bigint, 'and see no file, so the Storage API deletes none for them'
  );
  perform pg_temp.sign_in('3');
  insert into storage_results (line)
  select throws_ok(
    $sql$select pg_temp.upload('00000000-0000-4000-8000-000000000307/b.jpg')$sql$, '42501', null,
    'a player is refused'
  );
  set local role anon;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  insert into storage_results (line)
  select throws_ok(
    $sql$select pg_temp.upload('00000000-0000-4000-8000-000000000307/b.jpg')$sql$, '42501', null,
    'someone signed out is refused'
  );

  reset role;
  insert into storage_results (line)
  select is(
    (select array_agg(o.name) from storage.objects o where o.bucket_id = 'cafe-images'),
    array['00000000-0000-4000-8000-000000000307/operator.jpg'],
    'only the operator''s file is there, under the name it was given'
  );
end;
$$;
reset role;
select line from storage_results order by n;

-- Who may call the functions --------------------------------------------------------------------------
create temp table calls (n serial, name text, sql text);
grant select on calls to authenticated;
insert into calls (name, sql) values
  ('add_cafe_image', $$select public.add_cafe_image('00000000-0000-4000-8000-000000000301', 'https://x', '')$$),
  ('remove_cafe_image', $$select public.remove_cafe_image('00000000-0000-4000-8000-000000000511')$$),
  ('reorder_cafe_images', $$select public.reorder_cafe_images('00000000-0000-4000-8000-000000000301', '{}')$$);

set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated"}', true);
select throws_ok(sql, 'GG001', null, name || ' needs a signed-in user') from calls order by n;
select pg_temp.sign_in('3');
select throws_ok(sql, 'GG007', null, name || ' tells a player nothing') from calls order by n;
select pg_temp.sign_in('2');
select throws_ok(sql, 'GG010', null, name || ' is not for staff') from calls order by n;
select pg_temp.sign_in('1');
select throws_ok(sql, 'GG010', null, name || ' is not for an owner') from calls order by n;

-- add_cafe_image --------------------------------------------------------------------------------------
select pg_temp.sign_in('9');
select throws_ok(sql, 'GG011', null, what)
from (values
  (format('select public.add_cafe_image(%L, %L, %L)', '00000000-0000-4000-8000-000000000307',
     pg_temp.photo_url('301', 'a.jpg'), ''), 'a photo in the folder of another cafe is refused'),
  (format('select public.add_cafe_image(%L, %L, %L)', '00000000-0000-4000-8000-000000000307',
     'https://example.com/a.jpg', ''), 'an address outside the bucket is refused'),
  (format('select public.add_cafe_image(%L, %L, %L)', '00000000-0000-4000-8000-000000000307',
     pg_temp.photo_url('307', 'a.jpg?download='), ''), 'an address with a query is refused'),
  (format('select public.add_cafe_image(%L, %L, %L)', '00000000-0000-4000-8000-000000000307',
     pg_temp.photo_url('307', repeat('a', 129)), ''), 'a file name of 129 characters is refused'),
  (format('select public.add_cafe_image(%L, null, %L)', '00000000-0000-4000-8000-000000000307', ''),
     'no address is refused'),
  (format('select public.add_cafe_image(%L, %L, %L)', '00000000-0000-4000-8000-000000000307',
     pg_temp.photo_url('307', 'a.jpg'), repeat('a', 141)), 'a description of 141 characters is refused')
) as t (sql, what);

select case
  when to_regclass('storage.objects') is null then skip('no storage schema here', 1)
  else throws_ok(
    format('select public.add_cafe_image(%L, %L, %L)', '00000000-0000-4000-8000-000000000307',
      pg_temp.photo_url('307', 'never-uploaded.jpg'), ''),
    'GG011', null, 'an address with no photo behind it is refused')
end;

select pg_temp.has_file(format('00000000-0000-4000-8000-000000000307/%s.jpg', lpad(n::text, 2, '0')))
from generate_series(1, 13) as n;
select lives_ok(
  format('select public.add_cafe_image(%L, %L, %L)', '00000000-0000-4000-8000-000000000307',
    pg_temp.photo_url('307', lpad(n::text, 2, '0') || '.jpg'), repeat('a', 140)),
  format('photo %s goes on the listing', n)
)
from generate_series(1, 2) as n;
select is(
  (select array_agg(i ->> 'sort_order') from jsonb_array_elements(
    public.partner_cafe('00000000-0000-4000-8000-000000000307') -> 'images') as i),
  array['0', '1'], 'each new photo goes to the end, the first being the cover'
);

-- reorder_cafe_images -----------------------------------------------------------------------------------
select public.reorder_cafe_images(
  '00000000-0000-4000-8000-000000000307',
  array[(pg_temp.image_ids('307'))[2], (pg_temp.image_ids('307'))[1]]
);
select is(pg_temp.photos('307'), array['02.jpg', '01.jpg'], 'reordering swaps the cover');
select throws_ok(sql, 'GG011', null, what)
from (values
  (format('select public.reorder_cafe_images(%L, %L)', '00000000-0000-4000-8000-000000000307',
     (pg_temp.image_ids('307'))[1:1]), 'an order that leaves a photo out is refused'),
  (format('select public.reorder_cafe_images(%L, %L)', '00000000-0000-4000-8000-000000000307',
     pg_temp.image_ids('307') || (pg_temp.image_ids('307'))[1:1]), 'an order with one twice is refused'),
  (format('select public.reorder_cafe_images(%L, %L)', '00000000-0000-4000-8000-000000000307',
     pg_temp.image_ids('301')), 'the photos of another cafe are refused')
) as t (sql, what);

-- Twelve at most ------------------------------------------------------------------------------------------
select public.add_cafe_image('00000000-0000-4000-8000-000000000307',
  pg_temp.photo_url('307', lpad(n::text, 2, '0') || '.jpg'), '')
from generate_series(3, 12) as n;
select throws_ok(
  format('select public.add_cafe_image(%L, %L, %L)', '00000000-0000-4000-8000-000000000307',
    pg_temp.photo_url('307', '13.jpg'), ''),
  'GG011', null, 'a 13th photo is refused'
);

-- remove_cafe_image -----------------------------------------------------------------------------------------
select is(
  public.remove_cafe_image((pg_temp.image_ids('307'))[1]), pg_temp.photo_url('307', '02.jpg'),
  'removing the cover returns its address'
);
select is((pg_temp.photos('307'))[1], '01.jpg', 'and the next photo is the cover');
select throws_ok(
  $$select public.remove_cafe_image('00000000-0000-4000-8000-000000000999')$$,
  'GG007', null, 'a photo that is not there is refused'
);
select is(
  array[pg_temp.audited('add_image'), pg_temp.audited('reorder_images'), pg_temp.audited('remove_image')],
  array[12, 1, 1]::bigint[], 'every change is audited, and no refusal is'
);

select * from finish();
rollback;
