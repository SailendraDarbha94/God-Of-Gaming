-- 008: a cafe's team, listing and publishing (docs/spec/03-database.md, Functions > Membership, Listing
-- and Publishing; ADR 0014, ADR 0015).
-- Users (9199998000NN, never the persona numbers): 1111... owns Pixel Den and Level Up Lounge, 2222... is
-- staff at both, 3333... is a player with no cafe, 5555... is invited later, 9999... is the operator.
-- Seed rows: Pixel Den ...301 (live) / Standard PC ...311, PS5 Lounge ...313; Level Up Lounge ...307
-- (draft) / Standard PC ...371, PS5 ...372; Frame Rate ...302 (live).
begin;
select plan(207);

create function pg_temp.ist_tomorrow(p_time time) returns timestamptz
language sql stable as $$
  select (((now() at time zone 'Asia/Kolkata')::date + 1) + p_time) at time zone 'Asia/Kolkata'
$$;

-- A caller's claims as GoTrue issues them after an SMS code.
create function pg_temp.sign_in(p_digit text) returns text
language sql as $$
  select set_config(
    'request.jwt.claims',
    jsonb_build_object(
      'sub', format('%1$s-%2$s-4%3$s-8%3$s-%4$s',
        repeat(p_digit, 8), repeat(p_digit, 4), repeat(p_digit, 3), repeat(p_digit, 12)),
      'role', 'authenticated',
      'amr', '[{"method": "otp", "timestamp": 0}]'::jsonb
    )::text,
    true
  )
$$;

-- The last audit row's action, as the table's owner reads it.
create function pg_temp.audited(p_action text) returns bigint
language sql security definer as $$
  select count(*) from public.partner_audit_log where action = p_action
$$;

insert into auth.users (id, phone, phone_confirmed_at) values
  ('11111111-1111-4111-8111-111111111111', '919999800001', now()),
  ('22222222-2222-4222-8222-222222222222', '919999800002', now()),
  ('33333333-3333-4333-8333-333333333333', '919999800003', now()),
  ('55555555-5555-4555-8555-555555555555', '919999800005', now()),
  ('99999999-9999-4999-8999-999999999999', '919999800009', now());
insert into public.platform_operators (phone) values ('919999800009');
insert into public.cafe_members (cafe_id, user_id, role, created_at) values
  ('00000000-0000-4000-8000-000000000301', '22222222-2222-4222-8222-222222222222', 'staff', now() - interval '2 days'),
  ('00000000-0000-4000-8000-000000000301', '11111111-1111-4111-8111-111111111111', 'owner', now() - interval '1 day'),
  ('00000000-0000-4000-8000-000000000307', '11111111-1111-4111-8111-111111111111', 'owner', now()),
  ('00000000-0000-4000-8000-000000000307', '22222222-2222-4222-8222-222222222222', 'staff', now());

-- Who may call what ---------------------------------------------------------------------------------
-- One valid call per function. Each is refused before it changes anything: with GG001 without a user,
-- GG007 for a player with no cafe, and GG010 for staff.
create temp table calls (n serial, name text, sql text, stranger text, staff text);
grant select on calls to authenticated;
insert into calls (name, sql, stranger, staff) values
  ('partner_cafe_members', $$select * from public.partner_cafe_members('00000000-0000-4000-8000-000000000301')$$, 'GG007', 'GG010'),
  ('partner_cafe_invites', $$select * from public.partner_cafe_invites('00000000-0000-4000-8000-000000000301')$$, 'GG007', 'GG010'),
  ('invite_cafe_member', $$select public.invite_cafe_member('00000000-0000-4000-8000-000000000301', '+919999800050', 'staff')$$, 'GG007', 'GG010'),
  ('remove_cafe_member', $$select public.remove_cafe_member('00000000-0000-4000-8000-000000000301', '11111111-1111-4111-8111-111111111111')$$, 'GG007', 'GG010'),
  ('set_cafe_member_role', $$select public.set_cafe_member_role('00000000-0000-4000-8000-000000000301', '22222222-2222-4222-8222-222222222222', 'owner')$$, 'GG007', 'GG010'),
  ('operator_create_cafe', $$select public.operator_create_cafe('new-cafe', 'New Cafe', '00000000-0000-4000-8000-000000000101', '1st Main', 12.93, 77.62)$$, 'GG010', 'GG010'),
  ('operator_set_cafe_slug', $$select public.operator_set_cafe_slug('00000000-0000-4000-8000-000000000307', 'level-up')$$, 'GG007', 'GG010'),
  ('update_cafe_details', $$select public.update_cafe_details('00000000-0000-4000-8000-000000000301', 'Pixel Den', '00000000-0000-4000-8000-000000000101', '1st Main', 12.93, 77.62, '', '{}')$$, 'GG007', 'GG010'),
  ('save_station_tier', $$select public.save_station_tier('00000000-0000-4000-8000-000000000301', 'pc', 'Budget PC', 5000, '{}', '{}', 5::smallint)$$, 'GG007', 'GG010'),
  ('delete_station_tier', $$select public.delete_station_tier('00000000-0000-4000-8000-000000000311')$$, 'GG007', 'GG010'),
  ('add_stations', $$select * from public.add_stations('00000000-0000-4000-8000-000000000311', '{STD-90}')$$, 'GG007', 'GG010'),
  ('update_station', $$select public.update_station('00000000-0000-4000-8000-000000031101', 'STD-01', false)$$, 'GG007', 'GG010'),
  ('delete_station', $$select public.delete_station('00000000-0000-4000-8000-000000031101')$$, 'GG007', 'GG010'),
  ('set_cafe_hours', $$select public.set_cafe_hours('00000000-0000-4000-8000-000000000301', '[]')$$, 'GG007', 'GG010'),
  ('set_cafe_games', $$select public.set_cafe_games('00000000-0000-4000-8000-000000000301', '{}')$$, 'GG007', 'GG010'),
  ('accept_partner_terms', $$select public.accept_partner_terms('00000000-0000-4000-8000-000000000301', '2026-11-17-draft')$$, 'GG007', 'GG010'),
  ('set_cafe_status', $$select public.set_cafe_status('00000000-0000-4000-8000-000000000301', 'paused')$$, 'GG007', 'GG010');

set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated"}', true);
select throws_ok(sql, 'GG001', null, name || ' needs a signed-in user') from calls order by n;
select pg_temp.sign_in('3');
select throws_ok(sql, stranger, null, format('%s: a player with no cafe gets %s', name, stranger)) from calls order by n;
select pg_temp.sign_in('2');
select throws_ok(sql, staff, null, format('%s: staff get %s', name, staff)) from calls order by n;

-- The team ------------------------------------------------------------------------------------------
select pg_temp.sign_in('1');
select results_eq(
  $$select user_id, role::text, phone_last4, is_self from public.partner_cafe_members('00000000-0000-4000-8000-000000000301')$$,
  $$values ('11111111-1111-4111-8111-111111111111'::uuid, 'owner', '0001', true),
           ('22222222-2222-4222-8222-222222222222'::uuid, 'staff', '0002', false)$$,
  'an owner sees the members, owners first, by the last four digits'
);

create temp table invite as
select public.invite_cafe_member('00000000-0000-4000-8000-000000000301', '+919999800005', 'staff') as id;
select results_eq(
  $$select invite_id, phone, role::text, expires_at - invited_at
    from public.partner_cafe_invites('00000000-0000-4000-8000-000000000301')
    where phone = '919999800005'$$,
  $$select id, '919999800005', 'staff', interval '14 days' from invite$$,
  'an owner invites a number, listed whole and for 14 days'
);
select throws_ok(
  $$select public.invite_cafe_member('00000000-0000-4000-8000-000000000301', '+919999800005', 'owner')$$,
  'GG012', null, 'a second pending invite to the number is GG012'
);
select throws_ok(
  $$select public.invite_cafe_member('00000000-0000-4000-8000-000000000301', '+919999800002', 'staff')$$,
  'GG012', null, 'an existing member''s number is GG012'
);
select throws_ok(
  format('select public.invite_cafe_member(%L, %L, %L)', '00000000-0000-4000-8000-000000000301', phone, 'staff'),
  'GG011', null, format('inviting %L is GG011', phone)
)
from unnest(array['+9198765', '+14155550100', '9999800099', null]) as phone;
select throws_ok(
  $$select public.invite_cafe_member('00000000-0000-4000-8000-000000000301', '+919999800006', null)$$,
  'GG011', null, 'an invite needs a role'
);
reset role;
select results_eq(
  $$select actor_role, subject_id, details::text from public.partner_audit_log where action = 'invite_member'$$,
  $$select 'owner', id, '{"role": "staff"}' from invite$$,
  'inviting is audited without the number'
);

-- an expired invite does not block the next one
update public.cafe_invites set expires_at = now() where id = (select id from invite);
set local role authenticated;
select is_empty(
  $$select 1 from public.partner_cafe_invites('00000000-0000-4000-8000-000000000301') where phone = '919999800005'$$,
  'an expired invite is not listed'
);
create temp table invite2 as
select public.invite_cafe_member('00000000-0000-4000-8000-000000000301', '+919999800005', 'staff') as id;
select results_eq(
  $$select invite_id from public.partner_cafe_invites('00000000-0000-4000-8000-000000000301') where phone = '919999800005'$$,
  $$select id from invite2$$,
  'and does not block a new one, which alone is listed'
);

-- revoking
select lives_ok($$select public.revoke_cafe_invite((select id from invite2))$$, 'an owner revokes an invite');
select throws_ok($$select public.revoke_cafe_invite((select id from invite2))$$, 'GG008', null, 'but not twice');
select throws_ok(
  $$select public.revoke_cafe_invite('aaaaaaaa-0000-4000-8000-000000000999')$$,
  'GG007', null, 'an unknown invite is GG007'
);
select pg_temp.sign_in('5');
select is_empty($$select * from public.accept_cafe_invites()$$, 'a revoked invite cannot be accepted');
select pg_temp.sign_in('1');
create temp table invite3 as
select public.invite_cafe_member('00000000-0000-4000-8000-000000000301', '+919999800005', 'staff') as id;
select pg_temp.sign_in('2');
select throws_ok($$select public.revoke_cafe_invite((select id from invite3))$$, 'GG010', null, 'staff cannot revoke');
select pg_temp.sign_in('3');
select throws_ok($$select public.revoke_cafe_invite((select id from invite3))$$, 'GG007', null, 'nor can a stranger');
select pg_temp.sign_in('5');
select is(
  (select count(*)::integer from public.accept_cafe_invites()), 1, 'someone already signed in joins with the new invite'
);
select pg_temp.sign_in('1');
select throws_ok($$select public.revoke_cafe_invite((select id from invite3))$$, 'GG008', null, 'an accepted invite cannot be revoked');

-- roles: 5555... goes staff -> owner; then an owner cannot touch another owner, and the operator can
select lives_ok(
  $$select public.set_cafe_member_role('00000000-0000-4000-8000-000000000301', '55555555-5555-4555-8555-555555555555', 'owner')$$,
  'an owner makes staff an owner'
);
select pg_temp.sign_in('5');
select throws_ok(
  $$select public.set_cafe_member_role('00000000-0000-4000-8000-000000000301', '11111111-1111-4111-8111-111111111111', 'staff')$$,
  'GG010', null, 'the new owner cannot demote the first'
);
select throws_ok(
  $$select public.remove_cafe_member('00000000-0000-4000-8000-000000000301', '11111111-1111-4111-8111-111111111111')$$,
  'GG010', null, 'nor remove them'
);
select pg_temp.sign_in('9');
select lives_ok(
  $$select public.set_cafe_member_role('00000000-0000-4000-8000-000000000301', '11111111-1111-4111-8111-111111111111', 'staff')$$,
  'an operator demotes an owner'
);
select throws_ok(
  $$select public.set_cafe_member_role('00000000-0000-4000-8000-000000000301', '55555555-5555-4555-8555-555555555555', 'staff')$$,
  'GG013', null, 'but not the only one left'
);
select throws_ok(
  $$select public.remove_cafe_member('00000000-0000-4000-8000-000000000301', '55555555-5555-4555-8555-555555555555')$$,
  'GG013', null, 'nor removes them'
);
select throws_ok(
  $$select public.set_cafe_member_role('00000000-0000-4000-8000-000000000301', '33333333-3333-4333-8333-333333333333', 'staff')$$,
  'GG007', null, 'someone who is not a member has no role to change'
);
select throws_ok(
  $$select public.set_cafe_member_role('00000000-0000-4000-8000-000000000301', '55555555-5555-4555-8555-555555555555', null)$$,
  'GG011', null, 'a role must be given'
);
select pg_temp.sign_in('5');
select throws_ok(
  $$select public.remove_cafe_member('00000000-0000-4000-8000-000000000301', '55555555-5555-4555-8555-555555555555')$$,
  'GG013', null, 'the last owner cannot leave'
);
select throws_ok(
  $$select public.set_cafe_member_role('00000000-0000-4000-8000-000000000301', '55555555-5555-4555-8555-555555555555', 'staff')$$,
  'GG013', null, 'nor step down'
);
select lives_ok(
  $$select public.set_cafe_member_role('00000000-0000-4000-8000-000000000301', '11111111-1111-4111-8111-111111111111', 'owner')$$,
  'they make another owner first'
);
create temp table role_changes as select pg_temp.audited('set_member_role') as n;
select lives_ok(
  $$select public.set_cafe_member_role('00000000-0000-4000-8000-000000000301', '11111111-1111-4111-8111-111111111111', 'owner')$$,
  'giving a role someone already has is not an error'
);
select is(pg_temp.audited('set_member_role'), (select n from role_changes), 'and is not audited');
select lives_ok(
  $$select public.set_cafe_member_role('00000000-0000-4000-8000-000000000301', '55555555-5555-4555-8555-555555555555', 'staff')$$,
  'then step down'
);

-- removing
select throws_ok(
  $$select public.remove_cafe_member('00000000-0000-4000-8000-000000000301', '22222222-2222-4222-8222-222222222222')$$,
  'GG010', null, 'staff cannot remove other staff'
);
select lives_ok(
  $$select public.remove_cafe_member('00000000-0000-4000-8000-000000000301', '55555555-5555-4555-8555-555555555555')$$,
  'staff leave by removing themselves'
);
select throws_ok(
  $$select public.partner_cafe('00000000-0000-4000-8000-000000000301')$$,
  'GG007', null, 'and the cafe is closed to them at once'
);
select pg_temp.sign_in('1');
select throws_ok(
  $$select public.remove_cafe_member('00000000-0000-4000-8000-000000000301', '55555555-5555-4555-8555-555555555555')$$,
  'GG007', null, 'someone who has left is not a member'
);
select lives_ok(
  $$select public.remove_cafe_member('00000000-0000-4000-8000-000000000301', '22222222-2222-4222-8222-222222222222')$$,
  'an owner removes staff'
);

-- a second owner, whom only the operator removes
reset role;
insert into public.cafe_members (cafe_id, user_id, role) values
  ('00000000-0000-4000-8000-000000000301', '22222222-2222-4222-8222-222222222222', 'staff'),
  ('00000000-0000-4000-8000-000000000301', '55555555-5555-4555-8555-555555555555', 'owner');
set local role authenticated;
select throws_ok(
  $$select public.remove_cafe_member('00000000-0000-4000-8000-000000000301', '55555555-5555-4555-8555-555555555555')$$,
  'GG010', null, 'an owner cannot remove another owner'
);
select pg_temp.sign_in('9');
select lives_ok(
  $$select public.remove_cafe_member('00000000-0000-4000-8000-000000000301', '55555555-5555-4555-8555-555555555555')$$,
  'an operator can'
);

-- Creating a cafe -----------------------------------------------------------------------------------
create temp table created as
select public.operator_create_cafe(
  'warp-zone-hebbal', ' Warp Zone ', '00000000-0000-4000-8000-000000000101', '1st Main', 12.93, 77.62
) as id;
select results_eq(
  $$select doc ->> 'name', doc ->> 'status', doc -> 'app_bookings_enabled', doc -> 'app_notice_minutes',
           doc -> 'no_show_grace_minutes', doc -> 'first_published_at'
    from (select public.partner_cafe((select id from created)) as doc) d$$,
  $$values ('Warp Zone', 'draft', 'false'::jsonb, '180'::jsonb, '15'::jsonb, 'null'::jsonb)$$,
  'an operator creates a draft with the default settings and a trimmed name'
);
select throws_ok(
  $$select public.operator_create_cafe('pixel-den-koramangala', 'Copy', '00000000-0000-4000-8000-000000000101', '1st Main', 12.93, 77.62)$$,
  'GG012', null, 'a slug that is taken is GG012'
);
select throws_ok(sql, 'GG011', null, 'creating a cafe: ' || what || ' is GG011')
from (values
  ($$select public.operator_create_cafe('Not A Slug', 'Copy', '00000000-0000-4000-8000-000000000101', '1st Main', 12.93, 77.62)$$, 'a malformed slug'),
  ($$select public.operator_create_cafe('a', 'Copy', '00000000-0000-4000-8000-000000000101', '1st Main', 12.93, 77.62)$$, 'a slug of one letter'),
  ($$select public.operator_create_cafe('copy', ' C ', '00000000-0000-4000-8000-000000000101', '1st Main', 12.93, 77.62)$$, 'a name of one letter'),
  ($$select public.operator_create_cafe('copy', repeat('x', 81), '00000000-0000-4000-8000-000000000101', '1st Main', 12.93, 77.62)$$, 'a name of 81'),
  ($$select public.operator_create_cafe('copy', 'Copy', '00000000-0000-4000-8000-000000000101', 'ab', 12.93, 77.62)$$, 'a short address'),
  ($$select public.operator_create_cafe('copy', 'Copy', '00000000-0000-4000-8000-000000000999', '1st Main', 12.93, 77.62)$$, 'an unknown area'),
  ($$select public.operator_create_cafe('copy', 'Copy', '00000000-0000-4000-8000-000000000101', '1st Main', 77.62, 12.93)$$, 'swapped coordinates'),
  ($$select public.operator_create_cafe('copy', 'Copy', '00000000-0000-4000-8000-000000000101', '1st Main', null, 77.62)$$, 'a missing latitude')
) as t (sql, what);
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select is_empty($$select 1 from public.cafes where slug = 'warp-zone-hebbal'$$, 'anon does not see the draft');
reset role;
set local role authenticated;
select pg_temp.sign_in('9');
select lives_ok(
  $$select public.operator_set_cafe_slug((select id from created), 'warp-zone')$$,
  'an operator changes a draft''s slug'
);
select throws_ok(
  $$select public.operator_set_cafe_slug((select id from created), 'pixel-den-koramangala')$$,
  'GG012', null, 'but not to one that is taken'
);
select throws_ok(
  $$select public.operator_set_cafe_slug((select id from created), 'warp--zone')$$,
  'GG011', null, 'nor to one that is malformed'
);
select throws_ok(
  $$select public.operator_set_cafe_slug('00000000-0000-4000-8000-000000000301', 'pixel-den')$$,
  'GG008', null, 'a published cafe''s slug is frozen'
);

-- Details -------------------------------------------------------------------------------------------
select pg_temp.sign_in('1');
select lives_ok(
  $$select public.update_cafe_details(
      '00000000-0000-4000-8000-000000000301', 'Pixel Den 2', '00000000-0000-4000-8000-000000000102',
      '12, 5th Block, Koramangala', 12.9352, 77.6245, 'New text', '{ac,rooftop-seating}', '+919999800001',
      'https://maps.app.goo.gl/abc123')$$,
  'an owner replaces the details, a short map link included'
);
reset role;
select is(
  (select details from public.partner_audit_log where action = 'update_details'),
  '{"fields": ["amenities", "area_id", "description", "maps_url", "name", "whatsapp"]}'::jsonb,
  'audited with the names of the fields that changed'
);
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select results_eq(
  $$select name, description, amenities, whatsapp from public.cafes where slug = 'pixel-den-koramangala'$$,
  $$values ('Pixel Den 2', 'New text', '{ac,rooftop-seating}'::text[], '+919999800001')$$,
  'a listed cafe''s change is public at once'
);
reset role;
set local role authenticated;
select pg_temp.sign_in('1');
create function pg_temp.update_details(
  p_description text default '', p_amenities text[] default '{}', p_whatsapp text default null, p_maps_url text default null
) returns void
language sql as $$
  select public.update_cafe_details(
    '00000000-0000-4000-8000-000000000301', 'Pixel Den', '00000000-0000-4000-8000-000000000101',
    '12, 5th Block, Koramangala', 12.9352, 77.6245, p_description, p_amenities, p_whatsapp, p_maps_url)
$$;
select throws_ok(sql, 'GG011', null, 'details: ' || what || ' is GG011')
from (values
  ($$select pg_temp.update_details(p_whatsapp => '+91 98765')$$, 'a WhatsApp number with a space'),
  ($$select pg_temp.update_details(p_maps_url => 'http://maps.google.com/?q=1,2')$$, 'an http map link'),
  ($$select pg_temp.update_details(p_maps_url => 'https://example.com/')$$, 'a link that is not Google Maps'),
  ($$select pg_temp.update_details(p_maps_url => 'https://maps.google.com/' || repeat('x', 500))$$, 'a map link over 500'),
  ($$select pg_temp.update_details(p_amenities => '{Not A Slug}')$$, 'an amenity that is not a slug'),
  ($$select pg_temp.update_details(p_amenities => '{ac,ac}')$$, 'a repeated amenity'),
  ($$select pg_temp.update_details(p_amenities => array[null]::text[])$$, 'an empty amenity'),
  ($$select pg_temp.update_details(p_amenities => array(select 'tag-' || n from generate_series(1, 13) as n))$$, '13 amenities'),
  ($$select pg_temp.update_details(p_description => repeat('x', 1201))$$, 'a description of 1,201')
) as t (sql, what);
select lives_ok($$select pg_temp.update_details()$$, 'an omitted WhatsApp number and map link are accepted');
select results_eq(
  $$select whatsapp, maps_url from public.cafes where slug = 'pixel-den-koramangala'$$,
  $$values (null::text, null::text)$$,
  'and mean none'
);

-- Tiers ---------------------------------------------------------------------------------------------
create temp table tier as
select public.save_station_tier(
  '00000000-0000-4000-8000-000000000301', 'pc', ' Budget PC ', 5000, '{}', '{"gpu": "GTX 1650"}', 3::smallint,
  p_description => '  '
) as id;
select results_eq(
  $$select kind::text, name, description, hourly_rate_paise, specs::text, sort_order::integer
    from public.station_tiers where id = (select id from tier)$$,
  $$values ('pc', 'Budget PC', null::text, 5000, '{"gpu": "GTX 1650"}', 3)$$,
  'an owner creates a tier; a blank description is none'
);
-- a hold at the old rate, then a new rate
select pg_temp.sign_in('3');
create temp table hold as
select * from public.create_booking(
  '00000000-0000-4000-8000-000000000301', '00000000-0000-4000-8000-000000000311',
  pg_temp.ist_tomorrow('12:00'), 60, 2
);
select pg_temp.sign_in('1');
select is(
  public.save_station_tier(
    '00000000-0000-4000-8000-000000000301', 'pc', 'Standard PC', 9000, '{}', '{"gpu": "RTX 4060"}', 0::smallint,
    '00000000-0000-4000-8000-000000000311', 'Everyday PCs'
  ),
  '00000000-0000-4000-8000-000000000311'::uuid,
  'saving with an id updates that tier'
);
reset role;
select results_eq(
  $$select t.hourly_rate_paise, b.hourly_rate_paise, b.total_paise
    from public.bookings b join public.station_tiers t on t.id = b.tier_id
    where b.id = (select id from hold)$$,
  $$values (9000, 8000, 16000)$$,
  'a new rate leaves an existing hold''s rate and total alone'
);
select is(
  (select details from public.partner_audit_log where action = 'save_tier' and subject_id = '00000000-0000-4000-8000-000000000311'),
  '{"old_hourly_rate_paise": 8000, "new_hourly_rate_paise": 9000}'::jsonb,
  'and is audited'
);
set local role authenticated;
create function pg_temp.save_tier(
  p_name text default 'Another PC', p_rate integer default 5000, p_specs jsonb default '{}',
  p_sort_order integer default 4, p_tier_id uuid default null, p_description text default null,
  p_kind public.station_kind default 'pc', p_group_rates integer[] default '{}'
) returns uuid
language sql as $$
  select public.save_station_tier(
    '00000000-0000-4000-8000-000000000301', p_kind, p_name, p_rate, p_group_rates, p_specs, p_sort_order::smallint,
    p_tier_id, p_description)
$$;
select throws_ok($$select pg_temp.save_tier(p_name => 'Budget PC')$$, 'GG012', null, 'a tier''s name is unique in the cafe');
select throws_ok(
  $$select pg_temp.save_tier(p_tier_id => '00000000-0000-4000-8000-000000000321')$$,
  'GG007', null, 'a tier of another cafe is GG007'
);
select throws_ok(sql, 'GG011', null, 'a tier: ' || what || ' is GG011')
from (values
  ($$select pg_temp.save_tier(p_name => 'X')$$, 'a name of one letter'),
  ($$select pg_temp.save_tier(p_rate => 80)$$, 'rupees typed as paise'),
  ($$select pg_temp.save_tier(p_rate => 500001)$$, 'a rate over Rs 5,000'),
  ($$select pg_temp.save_tier(p_description => repeat('x', 301))$$, 'a description of 301'),
  ($$select pg_temp.save_tier(p_sort_order => 100)$$, 'a sort order of 100'),
  ($$select pg_temp.save_tier(p_specs => '{"gpu": 4060}')$$, 'a spec that is a number'),
  ($$select pg_temp.save_tier(p_specs => '{"GPU": "RTX 4060"}')$$, 'a spec key in capitals'),
  ($$select pg_temp.save_tier(p_specs => '{"gpu": " "}')$$, 'a blank spec'),
  ($$select pg_temp.save_tier(p_specs => '["gpu"]')$$, 'specs that are not an object'),
  ($$select pg_temp.save_tier(p_specs => (select jsonb_object_agg('key_' || n, 'x') from generate_series(1, 13) as n))$$, '13 specs'),
  ($$select pg_temp.save_tier(p_kind => 'ps5', p_group_rates => null)$$, 'no list of group rates'),
  ($$select pg_temp.save_tier(p_kind => 'ps5', p_group_rates => '{6000,7000,8000,9000}')$$, 'a rate for five players'),
  ($$select pg_temp.save_tier(p_kind => 'ps5', p_group_rates => '{90}')$$, 'a group rate typed in rupees'),
  ($$select pg_temp.save_tier(p_kind => 'ps5', p_group_rates => '{500001}')$$, 'a group rate over Rs 5,000'),
  ($$select pg_temp.save_tier(p_kind => 'ps5', p_group_rates => '{6000,null,8000}')$$, 'a gap in the group rates'),
  ($$select pg_temp.save_tier(p_kind => 'ps5', p_group_rates => '{4999}')$$, 'two players for less than one'),
  ($$select pg_temp.save_tier(p_kind => 'ps5', p_group_rates => '{8000,7999}')$$, 'three players for less than two')
) as t (sql, what);
select throws_ok(
  format($$select pg_temp.save_tier(p_kind => %L, p_group_rates => '{6000}')$$, kind),
  'GG011', null, format('group rates on %s are GG011', kind)
)
from unnest('{pc,vr,sim_racing}'::text[]) as kind;

-- Group rates (ADR 0019): saved, audited where they change, and what the cafe reads back
create temp table lounge as
select public.save_station_tier(
  '00000000-0000-4000-8000-000000000301', 'ps5', 'PS5 Lounge', 15000, '{27000,36000}', '{"display": "55\" 4K"}',
  2::smallint, '00000000-0000-4000-8000-000000000313'
) as id;
select is(
  (select t -> 'group_rates_paise'
   from jsonb_array_elements(public.partner_cafe('00000000-0000-4000-8000-000000000301') -> 'tiers') as t
   where t ->> 'id' = (select id::text from lounge)),
  '[27000, 36000]'::jsonb,
  'an owner changes the group rates of a console tier'
);
reset role;
select is(
  (select details from public.partner_audit_log
   where action = 'save_tier' and subject_id = '00000000-0000-4000-8000-000000000313'),
  '{"old_group_rates_paise": [27000, 37500, 48000], "new_group_rates_paise": [27000, 36000]}'::jsonb,
  'which is audited, without the hourly rate that stayed'
);
set local role authenticated;

-- Stations ------------------------------------------------------------------------------------------
select is(
  (select count(*)::integer from public.add_stations((select id from tier), '{BUD-01, BUD-02, BUD-03}')), 3,
  'an owner adds three stations'
);
select results_eq(
  $$select label, is_active, is_app_bookable from public.stations where tier_id = (select id from tier) order by label$$,
  $$values ('BUD-01', true, false), ('BUD-02', true, false), ('BUD-03', true, false)$$,
  'in service and not pledged'
);
select throws_ok(
  $$select * from public.add_stations((select id from tier), '{BUD-04, BUD-03}')$$,
  'GG012', null, 'a label the tier already has is GG012'
);
select throws_ok(
  format('select * from public.add_stations((select id from tier), %L::text[])', labels),
  'GG011', null, format('adding %s is GG011', what)
)
from (values
  ('{}', 'no station'), ('{A1, A1}', 'a label twice'), ('{-A1}', 'a label that starts with a hyphen'),
  ('{ABCDEFGHIJKLMNOPQ}', 'a label of 17 characters'),
  ((select array_agg('A' || n)::text from generate_series(1, 51) as n), '51 stations')
) as t (labels, what);
select lives_ok(
  $$select public.update_station((select id from public.stations where label = 'BUD-01'), 'BUD-1A', true)$$,
  'an owner relabels and pledges a station'
);
select throws_ok(
  $$select public.update_station((select id from public.stations where label = 'BUD-02'), 'BUD-03', true)$$,
  'GG012', null, 'but not with another station''s label'
);
select throws_ok(
  $$select public.update_station((select id from public.stations where label = 'BUD-02'), 'BUD_02!', true)$$,
  'GG011', null, 'nor a malformed one'
);

-- a relabel reaches the seats still to come, not the ones that are over
reset role;
insert into public.bookings (
  id, cafe_id, tier_id, user_id, status, starts_at, ends_at, seat_count, hourly_rate_paise, cafe_slug, cafe_name,
  tier_name, tier_kind, total_paise
) values (
  'bbbbbbbb-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000301', '00000000-0000-4000-8000-000000000311',
  '33333333-3333-4333-8333-333333333333', 'confirmed', now() - interval '2 days', now() - interval '47 hours', 1, 8000,
  'pixel-den-koramangala', 'Pixel Den', 'Standard PC', 'pc', 8000
);
insert into public.booking_seats (booking_id, station_id, station_label, during) values (
  'bbbbbbbb-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000031101', 'STD-01',
  tstzrange(now() - interval '2 days', now() - interval '47 hours')
);
set local role authenticated;
select lives_ok(
  $$select public.update_station('00000000-0000-4000-8000-000000031101', 'WINDOW-1', false)$$,
  'a station with a booking on it can be relabelled and its pledge withdrawn'
);
reset role;
select results_eq(
  $$select bs.booking_id = (select id from hold), bs.station_label, b.status::text, bs.released_at is null
    from public.booking_seats bs join public.bookings b on b.id = bs.booking_id
    where bs.station_id = '00000000-0000-4000-8000-000000031101' order by 1$$,
  $$values (false, 'STD-01', 'confirmed', true), (true, 'WINDOW-1', 'held', true)$$,
  'the seat to come has the new label, the past one the old, and the booking stands'
);
set local role authenticated;
select lives_ok(
  $$select public.delete_station((select id from public.stations where label = 'BUD-03'))$$,
  'a station nobody has booked can be deleted'
);
select throws_ok(
  $$select public.delete_station('00000000-0000-4000-8000-000000031101')$$,
  'GG012', null, 'one with a booking cannot'
);
select lives_ok($$select public.delete_station_tier((select id from tier))$$, 'so can a tier nobody has booked');
select is_empty($$select 1 from public.stations where label like 'BUD-%'$$, 'with its stations');
select pg_temp.sign_in('3');
select lives_ok($$select public.cancel_booking((select id from hold))$$, 'the hold is cancelled');
select pg_temp.sign_in('1');
select throws_ok(
  $$select public.delete_station_tier('00000000-0000-4000-8000-000000000311')$$,
  'GG012', null, 'a tier with a cancelled booking stays'
);
select throws_ok(
  $$select public.delete_station_tier('00000000-0000-4000-8000-000000000999')$$, 'GG007', null, 'an unknown tier is GG007'
);
select throws_ok(
  $$select public.delete_station('00000000-0000-4000-8000-000000000999')$$, 'GG007', null, 'and so is an unknown station'
);

-- Hours ---------------------------------------------------------------------------------------------
-- A confirmed booking tomorrow 20:00-22:00, and a week of 11:00-21:00 that would leave it outside.
create function pg_temp.week(p_opens text, p_closes text, p_overnight boolean default false) returns jsonb
language sql immutable as $$
  select jsonb_agg(jsonb_build_object('weekday', d, 'opens_at', p_opens, 'closes_at', p_closes, 'is_overnight', p_overnight))
  from generate_series(0, 6) as d
$$;
select pg_temp.sign_in('3');
create temp table evening as
select * from public.create_booking(
  '00000000-0000-4000-8000-000000000301', '00000000-0000-4000-8000-000000000311',
  pg_temp.ist_tomorrow('20:00'), 120, 1
);
select pg_temp.sign_in('1');
select throws_ok(
  $$select public.set_cafe_hours('00000000-0000-4000-8000-000000000301', pg_temp.week('11:00', '21:00'))$$,
  'GG012', 'hours: 1 app booking(s) would fall outside them', 'hours that leave a live hold outside are GG012'
);
select results_eq(
  $$select weekday::integer, opens_at, closes_at from public.cafe_hours
    where cafe_id = '00000000-0000-4000-8000-000000000301' and weekday in (0, 5) order by weekday$$,
  $$values (0, time '10:00', time '23:00'), (5, time '10:00', time '02:00')$$,
  'and the old hours remain'
);
select lives_ok(
  $$select public.set_cafe_hours('00000000-0000-4000-8000-000000000301', pg_temp.week('11:00', '22:00'))$$,
  'hours that end with the booking are accepted'
);
select results_eq(
  $$select min(starts_at), max(starts_at) from public.get_availability(
      '00000000-0000-4000-8000-000000000313', (now() at time zone 'Asia/Kolkata')::date + 1)$$,
  $$values (pg_temp.ist_tomorrow('11:00'), pg_temp.ist_tomorrow('21:00'))$$,
  'and availability follows them'
);
select pg_temp.sign_in('3');
select lives_ok($$select public.cancel_booking((select id from evening))$$, 'once the booking is cancelled');
select pg_temp.sign_in('1');
select lives_ok(
  $$select public.set_cafe_hours('00000000-0000-4000-8000-000000000301', pg_temp.week('18:00', '02:00', true) - 6)$$,
  'the week can change, overnight and with a day closed'
);
select is(
  (select count(*)::integer from public.cafe_hours where cafe_id = '00000000-0000-4000-8000-000000000301'), 6,
  'a weekday left out is closed'
);
select throws_ok(
  format('select public.set_cafe_hours(%L, %L)', '00000000-0000-4000-8000-000000000301', hours),
  'GG011', null, format('hours: %s is GG011', what)
)
from (values
  ('{}'::jsonb, 'an object'),
  ('[{"weekday": 1, "opens_at": "10:15", "closes_at": "20:00", "is_overnight": false}]', 'a quarter past'),
  ('[{"weekday": 7, "opens_at": "10:00", "closes_at": "20:00", "is_overnight": false}]', 'weekday 7'),
  ('[{"weekday": 1, "opens_at": "10:00", "closes_at": "24:00", "is_overnight": false}]', '24:00'),
  ('[{"weekday": 1, "opens_at": "10:00", "closes_at": "20:00"}]', 'a missing is_overnight'),
  ('[{"weekday": 1, "opens_at": "10:00", "closes_at": "09:00", "is_overnight": false}]', 'a close before the opening'),
  ('[{"weekday": 1, "opens_at": "10:00", "closes_at": "20:00", "is_overnight": true}]', 'an overnight close after it'),
  ('[{"weekday": 1, "opens_at": "10:00", "closes_at": "20:00", "is_overnight": false},
     {"weekday": 1, "opens_at": "10:00", "closes_at": "21:00", "is_overnight": false}]', 'a repeated weekday')
) as t (hours, what);

-- Games ---------------------------------------------------------------------------------------------
select lives_ok(
  $$select public.set_cafe_games('00000000-0000-4000-8000-000000000301',
      array(select id from public.games where slug in ('valorant', 'dota-2')))$$,
  'an owner replaces the games'
);
select results_eq(
  $$select g.slug from public.cafe_games cg join public.games g on g.id = cg.game_id
    where cg.cafe_id = '00000000-0000-4000-8000-000000000301' order by g.slug$$,
  $$values ('dota-2'), ('valorant')$$,
  'and only the new ones remain'
);
select throws_ok(
  $$select public.set_cafe_games('00000000-0000-4000-8000-000000000301', '{00000000-0000-4000-8000-000000000999}')$$,
  'GG011', null, 'an unknown game is GG011'
);

-- Publishing ----------------------------------------------------------------------------------------
-- The operator's new cafe has one station, out of service; Level Up Lounge, the seeded draft, lacks only the
-- terms. Its staff, once an owner, accepted them, which does not count.
reset role;
insert into public.station_tiers (id, cafe_id, kind, name, hourly_rate_paise)
select 'cccccccc-0000-4000-8000-000000000001', id, 'pc', 'Standard PC', 8000 from created;
insert into public.stations (tier_id, label, is_active) values ('cccccccc-0000-4000-8000-000000000001', 'PC-01', false);
insert into public.partner_terms_acceptances (cafe_id, user_id, terms_version)
values ('00000000-0000-4000-8000-000000000307', '22222222-2222-4222-8222-222222222222', '2026-11-17-draft');
set local role authenticated;
select throws_ok(
  $$select public.set_cafe_status('00000000-0000-4000-8000-000000000307', 'live')$$,
  'GG010', null, 'an owner cannot publish a draft'
);
select pg_temp.sign_in('9');
select throws_ok(
  $$select public.set_cafe_status((select id from created), 'live')$$,
  'GG014', 'not ready to be listed: owner_terms, hours, stations', 'publishing an unfinished draft lists what is missing'
);
select throws_ok(
  $$select public.set_cafe_status('00000000-0000-4000-8000-000000000307', 'live')$$,
  'GG014', 'not ready to be listed: owner_terms', 'a draft without an owner''s acceptance is GG014'
);
select throws_ok(
  $$select public.accept_partner_terms('00000000-0000-4000-8000-000000000307', '2026-11-17-draft')$$,
  'GG010', null, 'an operator cannot accept the terms for a cafe'
);
select pg_temp.sign_in('1');
select throws_ok(
  $$select public.accept_partner_terms('00000000-0000-4000-8000-000000000307', 'latest')$$,
  'GG011', null, 'a terms version starts with its date'
);
select lives_ok(
  $$select public.accept_partner_terms('00000000-0000-4000-8000-000000000307', '2026-11-17-draft')$$,
  'an owner accepts the terms'
);
select is(
  public.partner_cafe('00000000-0000-4000-8000-000000000307') -> 'terms' ->> 'version', '2026-11-17-draft',
  'and the cafe shows it'
);
reset role;
update public.cafes set suspended_at = now() where id = '00000000-0000-4000-8000-000000000307';
update public.cities set is_live = false where slug = 'bengaluru';
set local role authenticated;
select pg_temp.sign_in('9');
select throws_ok(
  $$select public.set_cafe_status('00000000-0000-4000-8000-000000000307', 'live')$$,
  'GG014', 'not ready to be listed: live_city, not_suspended', 'a suspended cafe, or one in a city that is not live, is not published'
);
reset role;
update public.cafes set suspended_at = null where id = '00000000-0000-4000-8000-000000000307';
update public.cities set is_live = true where slug = 'bengaluru';
set local role authenticated;
select lives_ok(
  $$select public.set_cafe_status('00000000-0000-4000-8000-000000000307', 'live')$$, 'an operator publishes a ready draft'
);
select throws_ok(
  $$select public.set_cafe_status('00000000-0000-4000-8000-000000000307', 'live')$$, 'GG008', null, 'but not twice'
);
select throws_ok(
  $$select public.set_cafe_status('00000000-0000-4000-8000-000000000307', 'draft')$$,
  'GG008', null, 'and a cafe never returns to draft'
);
select throws_ok(
  $$select public.operator_set_cafe_slug('00000000-0000-4000-8000-000000000307', 'level-up')$$,
  'GG008', null, 'its slug is now frozen'
);
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select results_eq(
  $$select app_bookings_enabled, first_published_at = now() from public.cafes where slug = 'level-up-btm'$$,
  $$values (false, true)$$,
  'anon sees the published cafe, not taking app bookings'
);
reset role;

-- an owner hides the cafe and lists it again; the date of the first publish stays
update public.cafes set first_published_at = timestamptz '2026-11-20 10:00:00+05:30'
where id = '00000000-0000-4000-8000-000000000307';
set local role authenticated;
select pg_temp.sign_in('1');
select lives_ok($$select public.set_cafe_status('00000000-0000-4000-8000-000000000307', 'paused')$$, 'an owner hides the cafe');
reset role;
set local role anon;
select is_empty($$select 1 from public.cafes where slug = 'level-up-btm'$$, 'anon no longer sees it');
select is_empty(
  $$select * from public.get_availability('00000000-0000-4000-8000-000000000371', (now() at time zone 'Asia/Kolkata')::date + 1)$$,
  'nor any free seat there'
);
reset role;
set local role authenticated;
select lives_ok($$select public.set_cafe_status('00000000-0000-4000-8000-000000000307', 'live')$$, 'and lists it again');
select is(
  (select first_published_at from public.cafes where slug = 'level-up-btm'), timestamptz '2026-11-20 10:00:00+05:30',
  'the first publish keeps its date'
);

-- every write above left its row
reset role;
select set_eq(
  $$select distinct action from public.partner_audit_log$$,
  array[
    'accept_invite', 'invite_member', 'revoke_invite', 'remove_member', 'set_member_role', 'create_cafe', 'set_slug',
    'update_details', 'save_tier', 'delete_tier', 'add_stations', 'update_station', 'delete_station', 'set_hours',
    'set_games', 'accept_terms', 'set_status'
  ],
  'every kind of change is audited'
);

select * from finish();
rollback;
