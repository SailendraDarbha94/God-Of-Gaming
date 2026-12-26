-- 010: app inventory (docs/spec/iteration-2/03-database.md, pgTAP). M0: my_booking_details and the
-- booker-only bookings policy (ADR 0015, ADR 0017). M2: create_booking and get_availability under the
-- cafe's rules (ADR 0016). M4: the functions that set them, for the app-booking switch, approval,
-- suspension, the rules, station service and closures.
-- Users (9199998000NN, never the persona numbers): 1111... and 2222... are players with a hold each at
-- Pixel Den; 3333... is staff at Pixel Den and holds one seat there as a player; 4444... and 5555...
-- book under the cafe's rules; 6666... owns Pixel Den and 9999... is the operator.
begin;
select plan(129);

create function pg_temp.ist_tomorrow(p_time time) returns timestamptz
language sql stable as $$
  select (((now() at time zone 'Asia/Kolkata')::date + 1) + p_time) at time zone 'Asia/Kolkata'
$$;

-- Each caller's claims, as GoTrue issues them after an SMS code (`amr` method otp).
create function pg_temp.claims(p_sub uuid) returns text
language sql immutable as $$
  select jsonb_build_object(
    'sub', p_sub,
    'role', 'authenticated',
    'amr', jsonb_build_array(jsonb_build_object('method', 'otp', 'timestamp', 0))
  )::text
$$;

insert into auth.users (id, phone, phone_confirmed_at) values
  ('11111111-1111-4111-8111-111111111111', '919999800001', now()),
  ('22222222-2222-4222-8222-222222222222', '919999800002', now()),
  ('33333333-3333-4333-8333-333333333333', '919999800003', now()),
  ('44444444-4444-4444-8444-444444444444', '919999800004', now()),
  ('55555555-5555-4555-8555-555555555555', '919999800005', now());

insert into public.cafe_members (cafe_id, user_id, role)
values ('00000000-0000-4000-8000-000000000301', '33333333-3333-4333-8333-333333333333', 'staff');

-- One hold each on Pixel Den's Standard PC tier, tomorrow.
set local role authenticated;
select set_config('request.jwt.claims', pg_temp.claims('11111111-1111-4111-8111-111111111111'), true);
create temp table player1_hold as
select * from public.create_booking(
  '00000000-0000-4000-8000-000000000301', '00000000-0000-4000-8000-000000000311',
  pg_temp.ist_tomorrow('12:00'), 60, 2
);
select set_config('request.jwt.claims', pg_temp.claims('22222222-2222-4222-8222-222222222222'), true);
create temp table player2_hold as
select * from public.create_booking(
  '00000000-0000-4000-8000-000000000301', '00000000-0000-4000-8000-000000000311',
  pg_temp.ist_tomorrow('14:00'), 60, 1
);
select set_config('request.jwt.claims', pg_temp.claims('33333333-3333-4333-8333-333333333333'), true);
create temp table staff_hold as
select * from public.create_booking(
  '00000000-0000-4000-8000-000000000301', '00000000-0000-4000-8000-000000000311',
  pg_temp.ist_tomorrow('16:00'), 60, 1
);
reset role;

select policies_are(
  'public', 'bookings', array['bookings: the booker can read'],
  'bookings has one policy, the booker''s own rows'
);

-- The staff member of Pixel Den sees their own booking there and no other player's.
set local role authenticated;
select set_config('request.jwt.claims', pg_temp.claims('33333333-3333-4333-8333-333333333333'), true);
select results_eq(
  $$select id from public.bookings$$,
  $$select id from staff_hold$$,
  'a member of Pixel Den reads only their own booking from bookings'
);
select results_eq(
  $$select id from public.booking_details$$,
  $$select id from staff_hold$$,
  'and from booking_details'
);
select results_eq(
  $$select distinct booking_id from public.booking_seats$$,
  $$select id from staff_hold$$,
  'and only their own seats from booking_seats'
);
select results_eq(
  $$select id from public.my_booking_details$$,
  $$select id from staff_hold$$,
  'and only their own booking from my_booking_details'
);
select is_empty(
  $$select 1 from public.booking_details
    where id in (select id from player1_hold union all select id from player2_hold)$$,
  'no other player''s Pixel Den booking is readable by the member, by id'
);
select is_empty(
  $$select 1 from public.booking_details where user_id <> '33333333-3333-4333-8333-333333333333'$$,
  'no booking_details row carries another user''s id'
);

-- A player's "My bookings" is their own booking, with its seats.
select set_config('request.jwt.claims', pg_temp.claims('11111111-1111-4111-8111-111111111111'), true);
select results_eq(
  $$select id from public.my_booking_details$$,
  $$select id from player1_hold$$,
  'my_booking_details lists the caller''s own booking'
);
select is(
  (select jsonb_array_length(seats) from public.my_booking_details),
  2,
  'with both of its seats'
);

-- The view filters by itself, not only through the policy: as the table owner (RLS bypassed), a
-- caller's claims still select only that caller's rows.
reset role;
select set_config('request.jwt.claims', pg_temp.claims('22222222-2222-4222-8222-222222222222'), true);
select results_eq(
  $$select id from public.my_booking_details$$,
  $$select id from player2_hold$$,
  'my_booking_details filters to auth.uid() even where RLS does not apply'
);

-- Signed out: nothing.
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select is_empty($$select 1 from public.my_booking_details$$, 'anon reads nothing from my_booking_details');
reset role;

-- Writes are revoked; reads stay granted (RLS and the filter apply).
select ok(
  not has_table_privilege('authenticated', 'public.my_booking_details', 'insert')
  and not has_table_privilege('authenticated', 'public.my_booking_details', 'update')
  and not has_table_privilege('authenticated', 'public.my_booking_details', 'delete'),
  'authenticated cannot write my_booking_details'
);
select ok(
  has_table_privilege('authenticated', 'public.my_booking_details', 'select'),
  'authenticated can select my_booking_details'
);

-- The cafe's rules for app bookings --------------------------------------------------------------
-- The rows are set up as the table owner. The functions that write them follow, further down.

-- The switch. Respawn Room ...303, Standard PC ...331.
update public.cafes set app_bookings_enabled = false where id = '00000000-0000-4000-8000-000000000303';
select is_empty(
  $$select 1 from public.get_availability(
      '00000000-0000-4000-8000-000000000331', (now() at time zone 'Asia/Kolkata')::date + 1)$$,
  'a live cafe with app bookings off has no availability rows'
);
set local role authenticated;
select set_config('request.jwt.claims', pg_temp.claims('44444444-4444-4444-8444-444444444444'), true);
select throws_ok(
  $$select public.create_booking(
      '00000000-0000-4000-8000-000000000303', '00000000-0000-4000-8000-000000000331',
      pg_temp.ist_tomorrow('12:00'), 60, 1)$$,
  'GG006', 'cafe is not taking app bookings', 'and a hold there is GG006'
);
reset role;

-- The notice. Side Quest ...305, PS5 ...351 (6 stations), open round the clock and asking for three
-- hours, so that the edge falls in opening hours whenever this runs. Thirty-minute sessions never cross
-- the midnight between two days' windows.
update public.cafes set app_notice_minutes = 180 where id = '00000000-0000-4000-8000-000000000305';
update public.cafe_hours
set opens_at = '00:00', closes_at = '00:00', is_overnight = true
where cafe_id = '00000000-0000-4000-8000-000000000305';

create temp table notice_edge as
select to_timestamp(ceil(extract(epoch from now() + interval '180 minutes') / 1800) * 1800) as first_start;
grant select on notice_edge to authenticated;

set local role authenticated;
select throws_ok(
  $$select public.create_booking(
      '00000000-0000-4000-8000-000000000305', '00000000-0000-4000-8000-000000000351',
      (select first_start - interval '30 minutes' from notice_edge), 30, 1)$$,
  'GG002', 'start must be at least 180 minutes from now', 'a start inside the cafe''s notice is GG002'
);
select lives_ok(
  $$select public.create_booking(
      '00000000-0000-4000-8000-000000000305', '00000000-0000-4000-8000-000000000351',
      (select first_start from notice_edge), 30, 1)$$,
  'the first start outside it is accepted'
);
reset role;

create function pg_temp.free_seats(p_tier uuid, p_start timestamptz, p_minutes integer) returns integer
language sql stable as $$
  select a.free_seats
  from public.get_availability(p_tier, (p_start at time zone 'Asia/Kolkata')::date, p_minutes) a
  where a.starts_at = p_start
$$;
select is(
  pg_temp.free_seats('00000000-0000-4000-8000-000000000351',
                     (select first_start - interval '30 minutes' from notice_edge), 30),
  0,
  'a start inside the notice has no free seats'
);
select is(
  pg_temp.free_seats('00000000-0000-4000-8000-000000000351', (select first_start from notice_edge), 30),
  5,
  'the first start outside it has all but the one just held'
);

-- Closures. Overclock Lounge ...304, Elite PC ...341 (10 stations), closed tomorrow 14:00-16:00.
insert into public.cafe_closures (cafe_id, during)
values ('00000000-0000-4000-8000-000000000304',
        tstzrange(pg_temp.ist_tomorrow('14:00'), pg_temp.ist_tomorrow('16:00'), '[)'));
update public.cafes set no_show_grace_minutes = 25 where id = '00000000-0000-4000-8000-000000000304';

set local role authenticated;
select throws_ok(
  $$select public.create_booking(
      '00000000-0000-4000-8000-000000000304', '00000000-0000-4000-8000-000000000341',
      pg_temp.ist_tomorrow('13:30'), 60, 1)$$,
  'GG003', 'the cafe is closed then', 'a session that runs into a closure is GG003'
);
create temp table before_closure as
select * from public.create_booking(
  '00000000-0000-4000-8000-000000000304', '00000000-0000-4000-8000-000000000341',
  pg_temp.ist_tomorrow('13:00'), 60, 1
);
reset role;
select is(
  (select status::text from before_closure), 'held',
  'a session that ends as the closure starts is accepted'
);
select results_eq(
  $$select to_char(starts_at at time zone 'Asia/Kolkata', 'HH24:MI'), free_seats
    from public.get_availability(
      '00000000-0000-4000-8000-000000000341', (now() at time zone 'Asia/Kolkata')::date + 1)
    where starts_at between pg_temp.ist_tomorrow('13:00') and pg_temp.ist_tomorrow('16:00')$$,
  $$values ('13:00', 9), ('13:30', 0), ('14:00', 0), ('14:30', 0), ('15:00', 0), ('15:30', 0), ('16:00', 10)$$,
  'slots that overlap the closure have no free seats, and those that touch it keep theirs'
);
select is(
  pg_temp.free_seats('00000000-0000-4000-8000-000000000311', pg_temp.ist_tomorrow('15:00'), 60),
  12,
  'another cafe is not closed by it'
);
set local role authenticated;
select lives_ok(
  $$select public.create_booking(
      '00000000-0000-4000-8000-000000000301', '00000000-0000-4000-8000-000000000311',
      pg_temp.ist_tomorrow('15:00'), 60, 1)$$,
  'and takes a hold in those hours'
);
reset role;

-- The grace period, copied at hold time.
update public.cafes set no_show_grace_minutes = 10 where id = '00000000-0000-4000-8000-000000000304';
select is(
  (select no_show_grace_minutes::integer from public.bookings where id = (select id from before_closure)),
  25,
  'a booking keeps the grace period the cafe had when it was made'
);

-- Pledges. Frame Rate ...302, Pro PC ...321 (16 stations): PRO-01 to PRO-13 are not offered to the app.
-- PRO-14 is pledged but out of service, which leaves PRO-15 and PRO-16.
update public.stations
set is_app_bookable = false
where tier_id = '00000000-0000-4000-8000-000000000321' and label <= 'PRO-13';
update public.stations
set is_active = false
where tier_id = '00000000-0000-4000-8000-000000000321' and label = 'PRO-14';
select is(
  pg_temp.free_seats('00000000-0000-4000-8000-000000000321', pg_temp.ist_tomorrow('12:00'), 60),
  2,
  'only active pledged stations count as free'
);
set local role authenticated;
select set_config('request.jwt.claims', pg_temp.claims('55555555-5555-4555-8555-555555555555'), true);
select throws_ok(
  $$select public.create_booking(
      '00000000-0000-4000-8000-000000000302', '00000000-0000-4000-8000-000000000321',
      pg_temp.ist_tomorrow('12:00'), 60, 3)$$,
  'GG004', null, 'more seats than are pledged is GG004, however many stand idle'
);
select results_eq(
  $$select seat ->> 'station_label'
    from public.create_booking(
           '00000000-0000-4000-8000-000000000302', '00000000-0000-4000-8000-000000000321',
           pg_temp.ist_tomorrow('12:00'), 60, 2) b,
         jsonb_array_elements(b.seats) seat
    order by 1$$,
  $$values ('PRO-15'), ('PRO-16')$$,
  'a hold gets the pledged stations and never an unpledged one'
);
reset role;

-- A counter block on STG-01 of Clutch Arena's stage (10 stations) takes its seat off sale.
insert into public.bookings (
  id, cafe_id, tier_id, user_id, status, starts_at, ends_at, seat_count, hourly_rate_paise,
  cafe_slug, cafe_name, tier_name, tier_kind, total_paise, source, block_kind
) values (
  '00000000-0000-4000-8000-0000000009c1', '00000000-0000-4000-8000-000000000306',
  '00000000-0000-4000-8000-000000000362', null, 'confirmed',
  pg_temp.ist_tomorrow('18:00'), pg_temp.ist_tomorrow('20:00'), 1, 0,
  'clutch-arena-marathahalli', 'Clutch Arena', 'Stage PC', 'pc', 0, 'counter', 'walk_in'
);
insert into public.booking_seats (booking_id, station_id, station_label, during)
values ('00000000-0000-4000-8000-0000000009c1', '00000000-0000-4000-8000-000000036201', 'STG-01',
        tstzrange(pg_temp.ist_tomorrow('18:00'), pg_temp.ist_tomorrow('20:00'), '[)'));
select is(
  pg_temp.free_seats('00000000-0000-4000-8000-000000000362', pg_temp.ist_tomorrow('19:00'), 60),
  9,
  'a counter block''s seat is not free'
);
set local role authenticated;
select throws_ok(
  $$select public.create_booking(
      '00000000-0000-4000-8000-000000000306', '00000000-0000-4000-8000-000000000362',
      pg_temp.ist_tomorrow('19:00'), 60, 10)$$,
  'GG004', null, 'and cannot be booked over'
);
reset role;

-- The functions that set the rules ---------------------------------------------------------------
-- All at Pixel Den ...301, whose Standard PC tier ...311 has the stations ...31101 to ...31112, seeded
-- approved and with app bookings on.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('66666666-6666-4666-8666-666666666666', '919999800006', now()),
  ('99999999-9999-4999-8999-999999999999', '919999800009', now());
insert into public.platform_operators (phone) values ('919999800009');
insert into public.cafe_members (cafe_id, user_id, role)
values ('00000000-0000-4000-8000-000000000301', '66666666-6666-4666-8666-666666666666', 'owner');
insert into public.partner_terms_acceptances (cafe_id, user_id, terms_version)
values ('00000000-0000-4000-8000-000000000301', '66666666-6666-4666-8666-666666666666', '2026-11-01');
insert into public.cafe_closures (id, cafe_id, during)
values ('00000000-0000-4000-8000-0000000009e1', '00000000-0000-4000-8000-000000000301',
        tstzrange(pg_temp.ist_tomorrow('00:00') + interval '20 days',
                  pg_temp.ist_tomorrow('00:00') + interval '21 days', '[)'));

create function pg_temp.sign_in(p_digit text) returns text
language sql as $$
  select set_config(
    'request.jwt.claims',
    pg_temp.claims(format('%1$s-%2$s-4%3$s-8%3$s-%4$s',
      repeat(p_digit, 8), repeat(p_digit, 4), repeat(p_digit, 3), repeat(p_digit, 12))::uuid),
    true
  )
$$;
create function pg_temp.cafe() returns public.cafes
language sql stable security definer as $$
  select c from public.cafes c where c.id = '00000000-0000-4000-8000-000000000301'
$$;
-- A player's try at one Standard PC tomorrow evening.
create function pg_temp.hold(p_time time) returns uuid
language sql as $$
  select id from public.create_booking(
    '00000000-0000-4000-8000-000000000301', '00000000-0000-4000-8000-000000000311',
    pg_temp.ist_tomorrow(p_time), 60, 1)
$$;

create temp table calls (n serial, name text, args text, staff text, owner text);
grant select on calls to authenticated;
insert into calls (name, args, staff, owner) values
  ('set_app_bookings', $$'00000000-0000-4000-8000-000000000301', true$$, 'GG010', null),
  ('operator_approve_app_bookings', $$'00000000-0000-4000-8000-000000000301', true$$, 'GG010', 'GG010'),
  ('operator_suspend_cafe', $$'00000000-0000-4000-8000-000000000301', true$$, 'GG010', 'GG010'),
  ('set_app_booking_rules', $$'00000000-0000-4000-8000-000000000301', 60, 15$$, 'GG010', null),
  ('set_station_active', $$'00000000-0000-4000-8000-000000031112', true$$, null, null),
  ('add_cafe_closure', $$'00000000-0000-4000-8000-000000000301', now(), now() + interval '1 minute'$$, 'GG010', null),
  ('remove_cafe_closure', $$'00000000-0000-4000-8000-0000000009e1'$$, 'GG010', null);

set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated"}', true);
select throws_ok(format('select public.%s(%s)', name, args), 'GG001', null, name || ' needs a signed-in caller')
from calls order by n;
select pg_temp.sign_in('4');
select throws_ok(format('select public.%s(%s)', name, args), 'GG007', null, name || ' tells a stranger there is no such cafe')
from calls order by n;
select pg_temp.sign_in('3');
select throws_ok(format('select public.%s(%s)', name, args), staff, null, name || ' refuses staff')
from calls where staff is not null order by n;
select pg_temp.sign_in('6');
select throws_ok(format('select public.%s(%s)', name, args), owner, null, name || ' refuses an owner')
from calls where owner is not null order by n;

-- set_app_bookings.
select pg_temp.sign_in('3');
select lives_ok(
  $$select public.set_app_bookings('00000000-0000-4000-8000-000000000301', false)$$, 'staff switch app bookings off'
);
select is_empty(
  $$select 1 from public.get_availability(
      '00000000-0000-4000-8000-000000000311', (now() at time zone 'Asia/Kolkata')::date + 1)$$,
  'and the app has nothing to sell there'
);
select pg_temp.sign_in('5');
select throws_ok($$select pg_temp.hold('18:00')$$, 'GG006', null, 'not to a player who had the page open either');
select pg_temp.sign_in('3');
select is(
  (select count(*) from public.my_booking_details where status = 'held'), 1::bigint,
  'the bookings already made stay'
);
select throws_ok(
  $$select public.set_app_bookings('00000000-0000-4000-8000-000000000301', null)$$, 'GG011', null, 'on or off, not neither'
);
select pg_temp.sign_in('6');
select lives_ok(
  $$select public.set_app_bookings('00000000-0000-4000-8000-000000000301', true)$$,
  'the owner of an approved cafe switches them on'
);
select ok((pg_temp.cafe()).app_bookings_enabled, 'and they are on');

-- operator_approve_app_bookings. The test booking is player 1's hold, moved to yesterday.
select pg_temp.sign_in('9');
select lives_ok(
  $$select public.operator_approve_app_bookings('00000000-0000-4000-8000-000000000301', true)$$,
  'approving an approved cafe is no error'
);
select is(
  (pg_temp.cafe()).app_bookings_approved_at, timestamptz '2026-11-04 10:00:00+05:30', 'and keeps the first date'
);
select lives_ok(
  $$select public.operator_approve_app_bookings('00000000-0000-4000-8000-000000000301', false)$$,
  'the operator withdraws an approval'
);
select is(
  (select array[c.app_bookings_approved_at is null, c.app_bookings_enabled] from pg_temp.cafe() as c),
  array[true, false],
  'which switches app bookings off as well'
);
select pg_temp.sign_in('6');
select throws_ok(
  $$select public.set_app_bookings('00000000-0000-4000-8000-000000000301', true)$$,
  'GG014', 'not ready for app bookings: approved', 'an owner cannot switch them on without it'
);
select pg_temp.sign_in('9');
select lives_ok(
  $$select public.set_app_bookings('00000000-0000-4000-8000-000000000301', true)$$,
  'an operator can, for the test booking of the visit'
);
select throws_ok(
  $$select public.operator_approve_app_bookings('00000000-0000-4000-8000-000000000301', true)$$,
  'GG014', 'not ready to be approved: counter_test', 'approving needs that test booking'
);
reset role;
update public.booking_seats
set released_at = now()
where booking_id = (select id from player1_hold);
update public.bookings
set status = 'completed', hold_expires_at = null, starts_at = now() - interval '1 day',
  ends_at = now() - interval '23 hours'
where id = (select id from player1_hold);
set local role authenticated;
select throws_ok(
  $$select public.operator_approve_app_bookings('00000000-0000-4000-8000-000000000301', true)$$,
  'GG014', 'not ready to be approved: counter_test', 'and that its squad was checked in'
);
reset role;
update public.bookings set checked_in_at = now() - interval '1 day' where id = (select id from player1_hold);
set local role authenticated;
select lives_ok(
  $$select public.operator_approve_app_bookings('00000000-0000-4000-8000-000000000301', true)$$,
  'after which it goes through'
);
select is((pg_temp.cafe()).app_bookings_approved_at, now(), 'from now');
select throws_ok(
  $$select public.operator_approve_app_bookings('00000000-0000-4000-8000-000000000301', null)$$,
  'GG011', null, 'approved or not, not neither'
);
select pg_temp.sign_in('6');
select lives_ok(
  format('select public.set_app_bookings(%L, %s)', '00000000-0000-4000-8000-000000000301', enabled),
  format('the owner switches app bookings (%s) alone from then on', enabled)
)
from unnest(array['false', 'true']) as enabled;

-- set_app_bookings lists everything that is missing.
reset role;
update public.cafes
set status = 'paused', app_bookings_approved_at = null, app_bookings_enabled = false
where id = '00000000-0000-4000-8000-000000000301';
create temp table pledged as
select s.id
from public.stations s
join public.station_tiers t on t.id = s.tier_id
where t.cafe_id = '00000000-0000-4000-8000-000000000301' and s.is_app_bookable;
update public.stations set is_app_bookable = false where id in (select id from pledged);
set local role authenticated;
select throws_ok(
  $$select public.set_app_bookings('00000000-0000-4000-8000-000000000301', true)$$,
  'GG014', 'not ready for app bookings: listed, pledged_station, approved',
  'a hidden cafe with nothing pledged and no approval hears all three'
);
select pg_temp.sign_in('9');
select throws_ok(
  $$select public.set_app_bookings('00000000-0000-4000-8000-000000000301', true)$$,
  'GG014', 'not ready for app bookings: listed, pledged_station', 'an operator only the two that hold for everyone'
);
reset role;
update public.stations set is_app_bookable = true, is_active = false where id in (select id from pledged);
update public.cafes
set status = 'live', app_bookings_approved_at = now()
where id = '00000000-0000-4000-8000-000000000301';
set local role authenticated;
select throws_ok(
  $$select public.set_app_bookings('00000000-0000-4000-8000-000000000301', true)$$,
  'GG014', 'not ready for app bookings: pledged_station', 'a pledged station that is out of service is none'
);
reset role;
update public.stations set is_active = true where id in (select id from pledged);
update public.cafes set app_bookings_enabled = true where id = '00000000-0000-4000-8000-000000000301';

-- operator_suspend_cafe.
set local role authenticated;
select throws_ok(
  $$select public.operator_suspend_cafe('00000000-0000-4000-8000-000000000301', false)$$,
  'GG008', null, 'there is no suspension to lift'
);
select throws_ok(
  $$select public.operator_suspend_cafe('00000000-0000-4000-8000-000000000301', null)$$,
  'GG011', null, 'suspended or not, not neither'
);
select lives_ok(
  $$select public.operator_suspend_cafe('00000000-0000-4000-8000-000000000301', true)$$, 'the operator suspends a cafe'
);
select is(
  (select array[c.status::text, c.app_bookings_enabled::text, (c.suspended_at = now())::text] from pg_temp.cafe() as c),
  array['paused', 'false', 'true'],
  'which hides it and switches its app bookings off'
);
select throws_ok(
  $$select public.operator_suspend_cafe('00000000-0000-4000-8000-000000000301', true)$$,
  'GG008', null, 'once'
);
select pg_temp.sign_in('5');
select throws_ok($$select pg_temp.hold('18:00')$$, 'GG006', null, 'a player cannot book there');
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select is_empty(
  $$select 1 from public.cafes where id = '00000000-0000-4000-8000-000000000301'$$, 'nor see it'
);
set local role authenticated;
select pg_temp.sign_in('6');
select throws_ok(
  $$select public.set_cafe_status('00000000-0000-4000-8000-000000000301', 'live')$$,
  'GG014', 'not ready to be listed: not_suspended', 'its owner cannot list it again'
);
select throws_ok(
  $$select public.set_app_bookings('00000000-0000-4000-8000-000000000301', true)$$,
  'GG014', 'not ready for app bookings: listed, not_suspended', 'nor switch app bookings on'
);
select pg_temp.sign_in('9');
select lives_ok(
  $$select public.operator_suspend_cafe('00000000-0000-4000-8000-000000000301', false)$$, 'the operator lifts it'
);
select is(
  (select array[c.status::text, c.app_bookings_enabled::text, (c.suspended_at is null)::text] from pg_temp.cafe() as c),
  array['paused', 'false', 'true'],
  'which leaves the cafe hidden with app bookings off'
);
select pg_temp.sign_in('6');
select lives_ok(
  $$select public.set_cafe_status('00000000-0000-4000-8000-000000000301', 'live')$$, 'until its owner lists it'
);
select lives_ok(
  $$select public.set_app_bookings('00000000-0000-4000-8000-000000000301', true)$$, 'and switches them on'
);

-- set_app_booking_rules. Pixel Den is open round the clock here, so that 90 minutes ahead is in its hours.
reset role;
update public.cafe_hours
set opens_at = '00:00', closes_at = '00:00', is_overnight = true
where cafe_id = '00000000-0000-4000-8000-000000000301';
create temp table soon as
select to_timestamp(ceil(extract(epoch from now() + interval '60 minutes') / 1800) * 1800) as at;
grant select on soon to authenticated;
set local role authenticated;
select lives_ok(
  $$select public.set_app_booking_rules('00000000-0000-4000-8000-000000000301', 120, 20)$$,
  'the owner asks for two hours'' notice and 20 minutes'' grace'
);
select is(
  (select array[c.app_notice_minutes, c.no_show_grace_minutes]::integer[] from pg_temp.cafe() as c),
  array[120, 20], 'and has them'
);
select is(
  pg_temp.free_seats('00000000-0000-4000-8000-000000000311', (select at from soon), 30), 0,
  'a start within 90 minutes then has no free seats'
);
select throws_ok(
  $$select public.create_booking('00000000-0000-4000-8000-000000000301',
      '00000000-0000-4000-8000-000000000311', (select at from soon), 30, 1)$$,
  'GG002', 'start must be at least 120 minutes from now', 'and cannot be held'
);
select throws_ok(
  format('select public.set_app_booking_rules(%L, %s)', '00000000-0000-4000-8000-000000000301', rules),
  'GG011', null, format('a notice and grace of (%s) are refused', rules)
)
from unnest(array['45, 15', '0, 15', '1470, 15', 'null, 15', '60, 4', '60, 61', '60, null']) as rules;

-- set_station_active. Three holds made above are on STD-01 tomorrow, from 14:00, 15:00 and 16:00.
select pg_temp.sign_in('3');
select is(
  pg_temp.free_seats('00000000-0000-4000-8000-000000000311', pg_temp.ist_tomorrow('20:00'), 60), 12,
  'twelve stations are free tomorrow evening'
);
select lives_ok(
  $$select public.set_station_active('00000000-0000-4000-8000-000000031112', false)$$,
  'staff take a free station out of service'
);
select is(
  pg_temp.free_seats('00000000-0000-4000-8000-000000000311', pg_temp.ist_tomorrow('20:00'), 60), 11,
  'which leaves one fewer'
);
select throws_ok(
  $$select public.set_station_active('00000000-0000-4000-8000-000000031101', false)$$,
  'GG012',
  (select format('station: %s app booking(s) are on it, the first from %s', 3,
     to_char(pg_temp.ist_tomorrow('14:00') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI"Z"'))),
  'not one with app bookings, and the message says how many and from when'
);
select throws_ok(
  $$select public.set_station_active('00000000-0000-4000-8000-000000031112', null)$$, 'GG011', null, 'in or out, not neither'
);
select throws_ok(
  $$select public.set_station_active(gen_random_uuid(), false)$$, 'GG007', null, 'an unknown station is not found'
);
select lives_ok(
  $$select public.cafe_cancel_booking(b.id, 'STD-01 is broken')
    from public.partner_bookings('00000000-0000-4000-8000-000000000301', now(), now() + interval '2 days') as b
    where b.status = 'held' and b.seats -> 0 ->> 'station_label' = 'STD-01'$$,
  'once the cafe has cancelled them'
);
select lives_ok(
  $$select public.create_counter_block('00000000-0000-4000-8000-000000000301',
      '00000000-0000-4000-8000-000000000311', 60, 'maintenance',
      array['00000000-0000-4000-8000-000000031101']::uuid[], p_starts_at => pg_temp.ist_tomorrow('14:00'))$$,
  'and even with a block on it'
);
select lives_ok(
  $$select public.set_station_active('00000000-0000-4000-8000-000000031101', false)$$, 'the station goes out of service'
);
select lives_ok(
  format('select public.set_station_active(%L, true)', id), 'and a station comes back'
)
from unnest(array['00000000-0000-4000-8000-000000031101', '00000000-0000-4000-8000-000000031112']) as id;

-- add_cafe_closure and remove_cafe_closure, tomorrow from 18:00 to 20:00, with a confirmed booking from
-- 21:00.
select pg_temp.sign_in('5');
create temp table evening as select pg_temp.hold('21:00') as id;
select lives_ok($$select public.confirm_booking((select id from evening))$$, 'a player books tomorrow at 21:00');
select pg_temp.sign_in('6');
create temp table closure as
select public.add_cafe_closure(
  '00000000-0000-4000-8000-000000000301', pg_temp.ist_tomorrow('18:00'), pg_temp.ist_tomorrow('20:00'), ' Private party '
) as id;
select is(
  (select array_agg(pg_temp.free_seats('00000000-0000-4000-8000-000000000311', pg_temp.ist_tomorrow(t), 60) order by t)
   from unnest(array['17:00', '17:30', '19:30', '20:00']::time[]) as t),
  array[12, 0, 0, 12],
  'the owner''s closure takes the slots it overlaps off sale'
);
select pg_temp.sign_in('5');
select throws_ok($$select pg_temp.hold('18:00')$$, 'GG003', null, 'and none of them can be held');
select pg_temp.sign_in('6');
select throws_ok(
  $$select public.add_cafe_closure('00000000-0000-4000-8000-000000000301',
      pg_temp.ist_tomorrow('20:30'), pg_temp.ist_tomorrow('21:30'))$$,
  'GG012', 'closure: 1 app booking(s) overlap it', 'a closure over an app booking is refused, with their number'
);
select lives_ok(
  $$select public.add_cafe_closure('00000000-0000-4000-8000-000000000301',
      pg_temp.ist_tomorrow('19:00'), pg_temp.ist_tomorrow('21:00'))$$,
  'one that ends as the booking starts is not, nor one that overlaps another closure'
);
select throws_ok(
  format('select public.add_cafe_closure(%L, %s)', '00000000-0000-4000-8000-000000000301', args),
  'GG011', null, why || ' is refused'
)
from (values
  ('now() + interval ''1 day'', now() + interval ''1 day''', 'a closure of no length'),
  ('now() + interval ''2 days'', now() + interval ''1 day''', 'one that ends before it starts'),
  ('now() - interval ''2 days'', now()', 'one that is over'),
  ('now(), now() + interval ''14 days 1 minute''', 'one of more than 14 days'),
  ('now(), ''infinity''', 'one without an end'),
  ('null, now() + interval ''1 day''', 'one without a start'),
  ('now(), now() + interval ''1 hour'', repeat(''x'', 121)', 'a note of 121 characters'),
  ('now(), now() + interval ''1 hour'', ''Ask Rahul, 98765 43210''', 'a phone number in the note')
) as t (args, why);
select results_eq(
  $$select closure ->> 'note'
    from jsonb_array_elements(public.partner_cafe('00000000-0000-4000-8000-000000000301') -> 'closures') as closure
    where (closure ->> 'id')::uuid = (select id from closure)$$,
  $$values ('Private party')$$,
  'the partner app reads it back, trimmed'
);
select lives_ok($$select public.remove_cafe_closure((select id from closure))$$, 'the owner removes the closure');
select is(
  pg_temp.free_seats('00000000-0000-4000-8000-000000000311', pg_temp.ist_tomorrow('18:00'), 60), 12,
  'and its slots come back'
);
select throws_ok(
  $$select public.remove_cafe_closure((select id from closure))$$, 'GG007', null, 'a closure is removed once'
);

-- What the audit log keeps of the owner's and the operator's part.
reset role;
select is(
  (select array_agg(distinct action order by action)
   from public.partner_audit_log
   where cafe_id = '00000000-0000-4000-8000-000000000301' and created_at = now()),
  array['add_closure', 'approve_app_bookings', 'cafe_cancel', 'create_block', 'lift_suspension', 'remove_closure',
    'set_app_booking_rules', 'set_app_bookings', 'set_station_active', 'set_status', 'suspend'],
  'every one of these changes is audited'
);
select is_empty(
  $$select 1 from public.partner_audit_log where details::text ilike '%party%' or details::text ilike '%broken%'$$,
  'without the note or the reason'
);

select * from finish();
rollback;
