-- 007: who a partner is, joining a cafe and "My cafes" (docs/spec/03-database.md, Functions > Access
-- helpers, Partner reads and Membership; ADR 0014).
-- Users (9199998000NN, never the persona numbers): 1111... is invited as owner of Pixel Den and Level Up
-- Lounge, 2222... as staff of Pixel Den, 3333... is a player with no cafe, 4444... has an unconfirmed
-- phone, 5555... joins after being invited, 9999... becomes the operator.
-- Seed rows: Pixel Den ...301 (live) / Standard PC ...311; Level Up Lounge ...307 (draft).
begin;
select plan(65);

create function pg_temp.ist_tomorrow(p_time time) returns timestamptz
language sql stable as $$
  select (((now() at time zone 'Asia/Kolkata')::date + 1) + p_time) at time zone 'Asia/Kolkata'
$$;

-- A caller's claims as GoTrue issues them; p_method is how the session was opened.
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

insert into auth.users (id, phone, phone_confirmed_at) values
  ('11111111-1111-4111-8111-111111111111', '919999800001', now()),
  ('22222222-2222-4222-8222-222222222222', '919999800002', now()),
  ('33333333-3333-4333-8333-333333333333', '919999800003', now()),
  ('44444444-4444-4444-8444-444444444444', '919999800004', null),
  ('99999999-9999-4999-8999-999999999999', '919999800009', now());

-- has_phone_number: the same strings as containsPhoneNumber()'s tests in @gog/domain
select is(public.has_phone_number(t), expected, format('has_phone_number(%L) is %s', t, expected))
from (values
  ('Rahul 98765 43210', true),
  ('+91-98765-43210', true),
  ('(080) 2345.678', true),
  ('Booked 2 PCs 7-9 pm', false),
  ('Squad of 5, back at 11:30', false),
  ('', false),
  (null, false)
) as t (t, expected);

-- is_otp_session: how the session was opened, from the token
select set_config('request.jwt.claims', '{"amr":[{"method":"otp","timestamp":0}]}', true);
select ok(public.is_otp_session(), 'a session opened with an SMS code counts');
select set_config('request.jwt.claims', '{"amr":[{"method":"password","timestamp":0}]}', true);
select ok(not public.is_otp_session(), 'a password session does not');
select set_config('request.jwt.claims', '{"role":"authenticated"}', true);
select ok(not public.is_otp_session(), 'nor do claims without amr');
select set_config('request.jwt.claims', '{"amr":"otp"}', true);
select ok(not public.is_otp_session(), 'nor an amr of another shape');
select set_config('request.jwt.claims', '', true);
select ok(not public.is_otp_session(), 'nor no claims at all');

-- is_platform_operator
insert into public.cafe_members (cafe_id, user_id, role)
values ('00000000-0000-4000-8000-000000000302', '99999999-9999-4999-8999-999999999999', 'owner');
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","amr":[{"method":"otp","timestamp":0}]}', true);
select is(public.is_platform_operator(), false, 'without a user nobody is an operator');
select pg_temp.sign_in('9');
select is(public.is_platform_operator(), false, 'a cafe owner is not an operator');
reset role;
insert into public.platform_operators (phone) values ('919999800009'), ('919999800004');
set local role authenticated;
select is(public.is_platform_operator(), true, 'the caller is one once their number is listed');
select pg_temp.sign_in('9', 'password');
select is(public.is_platform_operator(), false, 'not in a session opened with a password');
select pg_temp.sign_in('4');
select is(public.is_platform_operator(), false, 'not with an unconfirmed phone');
select pg_temp.sign_in('9');
reset role;
delete from public.platform_operators where phone = '919999800009';
set local role authenticated;
select is(public.is_platform_operator(), false, 'and no longer once the row is deleted');
reset role;
delete from public.cafe_members where user_id = '99999999-9999-4999-8999-999999999999';
delete from public.platform_operators where phone = '919999800004';

-- A password set before the phone was confirmed is cleared when it is (ADR 0018) ----------------------
insert into auth.users (id, phone, encrypted_password)
values ('66666666-6666-4666-8666-666666666666', '919999800006', 'set-by-someone');
update auth.users set email = 'someone@example.com' where id = '66666666-6666-4666-8666-666666666666';
select is(
  (select encrypted_password from auth.users where id = '66666666-6666-4666-8666-666666666666'),
  'set-by-someone', 'an unconfirmed account keeps its password through other changes'
);
update auth.users set phone_confirmed_at = now() where id = '66666666-6666-4666-8666-666666666666';
select is(
  (select encrypted_password from auth.users where id = '66666666-6666-4666-8666-666666666666'),
  null, 'confirming the phone clears it'
);
select ok(
  (select phone_confirmed_at = now() from auth.users where id = '66666666-6666-4666-8666-666666666666'),
  'and the confirmation is stored'
);
update auth.users set encrypted_password = 'set-by-the-holder' where id = '66666666-6666-4666-8666-666666666666';
update auth.users set phone_confirmed_at = now() + interval '1 minute' where id = '66666666-6666-4666-8666-666666666666';
select is(
  (select encrypted_password from auth.users where id = '66666666-6666-4666-8666-666666666666'),
  'set-by-the-holder', 'a password set after the proof is left alone'
);

-- accept_cafe_invites -------------------------------------------------------------------------------
-- Pending invites for 1111..., 2222..., 4444... and 5555..., who has no account yet; for 3333... only
-- invites that can no longer be accepted.
insert into public.cafe_invites (id, cafe_id, phone, role) values
  ('aaaaaaaa-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000301', '919999800001', 'owner'),
  ('aaaaaaaa-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000307', '919999800001', 'owner'),
  ('aaaaaaaa-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000301', '919999800002', 'staff'),
  ('aaaaaaaa-0000-4000-8000-000000000004', '00000000-0000-4000-8000-000000000301', '919999800004', 'owner'),
  ('aaaaaaaa-0000-4000-8000-000000000005', '00000000-0000-4000-8000-000000000301', '919999800005', 'staff');
insert into public.cafe_invites (cafe_id, phone, role, expires_at, revoked_at) values
  ('00000000-0000-4000-8000-000000000301', '919999800003', 'staff', now(), null),
  ('00000000-0000-4000-8000-000000000302', '919999800003', 'staff', now() + interval '1 day', now());

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok($$select * from public.accept_cafe_invites()$$, '42501', null, 'anon cannot accept invites');
select throws_ok($$select * from public.partner_cafes()$$, '42501', null, 'anon cannot read My cafes');
select throws_ok(
  $$select public.partner_cafe('00000000-0000-4000-8000-000000000301')$$,
  '42501', null, 'anon cannot read a partner cafe'
);

set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated"}', true);
select throws_ok($$select * from public.accept_cafe_invites()$$, 'GG001', null, 'accepting needs a signed-in user');
select throws_ok($$select * from public.partner_cafes()$$, 'GG001', null, 'My cafes needs a signed-in user');
select throws_ok(
  $$select public.partner_cafe('00000000-0000-4000-8000-000000000301')$$,
  'GG001', null, 'a partner cafe needs a signed-in user'
);

select pg_temp.sign_in('1', 'password');
select is_empty($$select * from public.accept_cafe_invites()$$, 'a password session accepts nothing');
select pg_temp.sign_in('4');
select is_empty($$select * from public.accept_cafe_invites()$$, 'an unconfirmed phone accepts nothing');
select pg_temp.sign_in('3');
select is_empty($$select * from public.accept_cafe_invites()$$, 'expired and revoked invites are not accepted');
reset role;
select is_empty(
  $$select 1 from public.cafe_members where user_id in (
      '11111111-1111-4111-8111-111111111111', '33333333-3333-4333-8333-333333333333',
      '44444444-4444-4444-8444-444444444444')$$,
  'and none of the three became a member'
);

set local role authenticated;
select pg_temp.sign_in('1');
select results_eq(
  $$select cafe_id, role::text from public.accept_cafe_invites() order by cafe_id$$,
  $$values ('00000000-0000-4000-8000-000000000301'::uuid, 'owner'),
           ('00000000-0000-4000-8000-000000000307'::uuid, 'owner')$$,
  'both invites for the caller''s number become memberships'
);
select is_empty($$select * from public.accept_cafe_invites()$$, 'a second call returns nothing');
select pg_temp.sign_in('2');
select results_eq(
  $$select cafe_id, role::text from public.accept_cafe_invites()$$,
  $$values ('00000000-0000-4000-8000-000000000301'::uuid, 'staff')$$,
  'an invite gives the role it names, and only to its own number'
);

reset role;
select results_eq(
  $$select id, accepted_at, accepted_by from public.cafe_invites where phone = '919999800002'$$,
  $$values ('aaaaaaaa-0000-4000-8000-000000000003'::uuid, now(), '22222222-2222-4222-8222-222222222222'::uuid)$$,
  'an accepted invite records when and by whom'
);
select results_eq(
  $$select cafe_id, actor_role, action, subject_id, details::text from public.partner_audit_log
    where actor_id = '22222222-2222-4222-8222-222222222222'$$,
  $$values ('00000000-0000-4000-8000-000000000301'::uuid, 'staff', 'accept_invite',
            'aaaaaaaa-0000-4000-8000-000000000003'::uuid, '{"role": "staff"}')$$,
  'and is audited without the number'
);

-- someone whose account is created after the invite
insert into auth.users (id, phone, phone_confirmed_at)
values ('55555555-5555-4555-8555-555555555555', '919999800005', now());
set local role authenticated;
select pg_temp.sign_in('5');
select is((select count(*)::integer from public.accept_cafe_invites()), 1, 'an account made after the invite accepts it');

-- a member invited again keeps the role they have
reset role;
insert into public.cafe_invites (id, cafe_id, phone, role)
values ('aaaaaaaa-0000-4000-8000-000000000006', '00000000-0000-4000-8000-000000000301', '919999800005', 'owner');
set local role authenticated;
select is_empty($$select * from public.accept_cafe_invites()$$, 'an invite to a cafe the caller belongs to returns nothing');
reset role;
select results_eq(
  $$select m.role::text, i.accepted_by, l.actor_role
    from public.cafe_members m
    join public.cafe_invites i on i.id = 'aaaaaaaa-0000-4000-8000-000000000006'
    join public.partner_audit_log l on l.subject_id = i.id
    where m.user_id = '55555555-5555-4555-8555-555555555555'$$,
  $$values ('staff', '55555555-5555-4555-8555-555555555555'::uuid, 'staff')$$,
  'it is used up and audited, and the membership keeps its role'
);

-- require_cafe_role: called directly, as the owner of the functions, because no M1 function refuses a role
select pg_temp.sign_in('1');
select is(
  public.require_cafe_role('00000000-0000-4000-8000-000000000301', array['owner', 'operator']),
  'owner', 'require_cafe_role returns the caller''s role'
);
select pg_temp.sign_in('2');
select throws_ok(
  $$select public.require_cafe_role('00000000-0000-4000-8000-000000000301', array['owner', 'operator'])$$,
  'GG010', null, 'a role that is not allowed is GG010'
);
select pg_temp.sign_in('3');
select throws_ok(
  $$select public.require_cafe_role('00000000-0000-4000-8000-000000000301', array['owner', 'operator'])$$,
  'GG007', null, 'no role at the cafe is GG007'
);

-- partner_cafes -------------------------------------------------------------------------------------
set local role authenticated;
select pg_temp.sign_in('1');
select results_eq(
  $$select slug, name, status::text, area_name, role, app_bookings_enabled from public.partner_cafes()$$,
  $$values ('level-up-btm', 'Level Up Lounge', 'draft', 'BTM Layout', 'owner', false),
           ('pixel-den-koramangala', 'Pixel Den', 'live', 'Koramangala', 'owner', true)$$,
  'an owner sees their cafes by name, the draft included'
);
select pg_temp.sign_in('2');
select results_eq(
  $$select slug, role from public.partner_cafes()$$,
  $$values ('pixel-den-koramangala', 'staff')$$,
  'staff see their cafe as staff'
);
select pg_temp.sign_in('2', 'password');
select is_empty($$select * from public.partner_cafes()$$, 'the same user sees none with a password session');
select pg_temp.sign_in('3');
select is_empty($$select * from public.partner_cafes()$$, 'a player sees none');

reset role;
insert into public.platform_operators (phone) values ('919999800009');
set local role authenticated;
select pg_temp.sign_in('9');
select results_eq(
  $$select count(*)::integer, count(*) filter (where role = 'operator')::integer,
           count(*) filter (where status = 'draft')::integer
    from public.partner_cafes()$$,
  $$values (7, 7, 1)$$,
  'an operator sees all seven cafes as operator, the draft included'
);

-- unacknowledged_count follows a player's booking
create temp table before_count as
select unacknowledged_count as n from public.partner_cafes() where slug = 'pixel-den-koramangala';
select pg_temp.sign_in('3');
create temp table hold as
select * from public.create_booking(
  '00000000-0000-4000-8000-000000000301', '00000000-0000-4000-8000-000000000311',
  pg_temp.ist_tomorrow('12:00'), 60, 2
);
select pg_temp.sign_in('2');
select is(
  (select unacknowledged_count from public.partner_cafes()), (select n from before_count),
  'a hold is not counted'
);
select pg_temp.sign_in('3');
create temp table confirmed as select * from public.confirm_booking((select id from hold));
select pg_temp.sign_in('2');
select is(
  (select unacknowledged_count from public.partner_cafes()), (select n + 1 from before_count),
  'a confirmed app booking is'
);
reset role;
update public.bookings set acknowledged_at = now() where id = (select id from hold);
set local role authenticated;
select is(
  (select unacknowledged_count from public.partner_cafes()), (select n from before_count),
  'until the cafe acknowledges it'
);

-- partner_cafe --------------------------------------------------------------------------------------
select pg_temp.sign_in('1');
create temp table draft as
select public.partner_cafe('00000000-0000-4000-8000-000000000307') as doc;
select results_eq(
  $$select doc ->> 'slug', doc ->> 'status', doc ->> 'role', doc -> 'first_published_at', doc -> 'area' ->> 'slug',
           doc -> 'area' -> 'city_is_live', doc -> 'app_bookings_enabled', doc -> 'app_notice_minutes'
    from draft$$,
  $$values ('level-up-btm', 'draft', 'owner', 'null'::jsonb, 'btm-layout', 'true'::jsonb, 'false'::jsonb, '180'::jsonb)$$,
  'the owner reads the draft with its area, status and settings'
);
select set_eq(
  $$select jsonb_object_keys(doc) from draft$$,
  array[
    'id', 'slug', 'name', 'status', 'first_published_at', 'role', 'area', 'address_line', 'lat', 'lng',
    'description', 'amenities', 'whatsapp', 'maps_url', 'app_bookings_enabled', 'app_bookings_approved_at',
    'suspended_at', 'counter_tested_at', 'app_notice_minutes', 'no_show_grace_minutes', 'images', 'hours',
    'tiers', 'game_ids', 'closures', 'terms'
  ],
  'with exactly the keys the spec lists'
);
select results_eq(
  $$select t ->> 'name', s ->> 'label', (s -> 'is_active')::boolean, (s -> 'is_app_bookable')::boolean
    from draft,
         jsonb_array_elements(doc -> 'tiers') with ordinality as tiers (t, tier_no),
         jsonb_array_elements(t -> 'stations') with ordinality as stations (s, station_no)
    order by tier_no, station_no$$,
  $$values ('Standard PC', 'STD-01', true, true), ('Standard PC', 'STD-02', true, true),
           ('Standard PC', 'STD-03', true, false), ('Standard PC', 'STD-04', true, false),
           ('Standard PC', 'STD-05', true, false), ('Standard PC', 'STD-06', false, false),
           ('PS5', 'PS5-01', true, false), ('PS5', 'PS5-02', true, false)$$,
  'with every station in order, the inactive and unpledged ones included'
);
select is((select doc -> 'hours' -> 0 from draft),
  '{"weekday": 0, "opens_at": "11:00:00", "closes_at": "23:00:00", "is_overnight": false}'::jsonb,
  'with its hours as Postgres writes times'
);
select is(
  (select jsonb_build_array(doc -> 'images', doc -> 'closures', doc -> 'terms', doc -> 'counter_tested_at') from draft),
  '[[], [], null, null]'::jsonb,
  'and with no image, closure, acceptance or counter test yet'
);

-- terms, closures and the counter test, as later milestones will write them
reset role;
insert into public.partner_terms_acceptances (cafe_id, user_id, terms_version, accepted_at) values
  ('00000000-0000-4000-8000-000000000301', '11111111-1111-4111-8111-111111111111', '2026-11-17-draft', now() - interval '2 days'),
  ('00000000-0000-4000-8000-000000000301', '22222222-2222-4222-8222-222222222222', '2026-12-01', now() - interval '1 day');
insert into public.cafe_closures (cafe_id, during, note) values
  ('00000000-0000-4000-8000-000000000301', tstzrange(now() - interval '2 days', now()), 'Over'),
  ('00000000-0000-4000-8000-000000000301', tstzrange(now() + interval '3 days', now() + interval '4 days'), 'Later'),
  ('00000000-0000-4000-8000-000000000301', tstzrange(now() - interval '1 day', now() + interval '1 day'), 'Now');
update public.bookings
set status = 'completed', checked_in_at = now(), closed_at = now()
where id = (select id from hold);
set local role authenticated;
select pg_temp.sign_in('2');
create temp table live as
select public.partner_cafe('00000000-0000-4000-8000-000000000301') as doc;
select is((select doc ->> 'role' from live), 'staff', 'staff read the same document with their own role');
select is((select doc -> 'terms' ->> 'version' from live), '2026-11-17-draft', 'terms counts only an owner''s acceptance');
select results_eq(
  $$select c ->> 'note' from live, jsonb_array_elements(doc -> 'closures') with ordinality as x (c, n) order by n$$,
  $$values ('Now'), ('Later')$$,
  'closures that have ended are left out, the rest come in order'
);
select is(
  (select (doc ->> 'counter_tested_at')::timestamptz from live), now(),
  'counter_tested_at is when a checked-in app booking was completed'
);

select pg_temp.sign_in('9');
select is(
  public.partner_cafe('00000000-0000-4000-8000-000000000307') ->> 'role', 'operator',
  'an operator reads any cafe'
);
select throws_ok(
  $$select public.partner_cafe('00000000-0000-4000-8000-000000000999')$$,
  'GG007', null, 'a cafe that does not exist is GG007, for an operator too'
);
select pg_temp.sign_in('1', 'password');
select throws_ok(
  $$select public.partner_cafe('00000000-0000-4000-8000-000000000307')$$,
  'GG007', null, 'the owner''s own account has no role in a password session'
);
select pg_temp.sign_in('3');
select throws_ok(
  $$select public.partner_cafe('00000000-0000-4000-8000-000000000307')$$,
  'GG007', null, 'a stranger gets GG007 for a draft'
);
select throws_ok(
  $$select public.partner_cafe('00000000-0000-4000-8000-000000000999')$$,
  'GG007', null, 'and the same for an unknown cafe'
);

select * from finish();
rollback;
