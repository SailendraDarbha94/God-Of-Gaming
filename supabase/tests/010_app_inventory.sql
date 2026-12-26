-- 010: app inventory (docs/spec/iteration-2/03-database.md, pgTAP). M0: my_booking_details and the
-- booker-only bookings policy (ADR 0015, ADR 0017). M2: create_booking and get_availability under the
-- cafe's rules (ADR 0016). M4 adds the app-booking settings, approval, suspension, station service and
-- closures.
-- Users (9199998000NN, never the persona numbers): 1111... and 2222... are players with a hold each at
-- Pixel Den; 3333... is staff at Pixel Den and holds one seat there as a player; 4444... and 5555...
-- book under the cafe's rules.
begin;
select plan(30);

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
-- The rows are set up as the table owner: the functions that write most of them are M4's.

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

select * from finish();
rollback;
