-- 011: the visit at the counter (docs/spec/03-database.md, Functions > Counter; ADR 0016, ADR 0017):
-- checking a squad in, marking a no-show, moving a station, the sweeper of finished bookings, and the
-- cafe's reason in the player's own bookings.
-- Users (9199998000NN, never the persona numbers): 1111... is a player, 3333... is staff at Pixel Den,
-- 5555... owns Pixel Den, 9999... is the operator.
-- Seed rows: Pixel Den ...301, whose PS5 Lounge ...313 has four stations, ...31301 to ...31304.
begin;
select plan(88);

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

insert into auth.users (id, phone, phone_confirmed_at) values
  ('11111111-1111-4111-8111-111111111111', '919999800001', now()),
  ('33333333-3333-4333-8333-333333333333', '919999800003', now()),
  ('55555555-5555-4555-8555-555555555555', '919999800005', now()),
  ('99999999-9999-4999-8999-999999999999', '919999800009', now());
insert into public.platform_operators (phone) values ('919999800009');
insert into public.cafe_members (cafe_id, user_id, role) values
  ('00000000-0000-4000-8000-000000000301', '33333333-3333-4333-8333-333333333333', 'staff'),
  ('00000000-0000-4000-8000-000000000301', '55555555-5555-4555-8555-555555555555', 'owner');

-- A hall with a station for each booking below, so that no two of them meet unless a case wants it.
insert into public.station_tiers (id, cafe_id, kind, name, hourly_rate_paise)
values ('00000000-0000-4000-8000-0000000009a1', '00000000-0000-4000-8000-000000000301', 'pc', 'Hall', 5000);
insert into public.stations (id, tier_id, label)
select format('00000000-0000-4000-8000-0000009a1%s', lpad(n::text, 3, '0'))::uuid,
  '00000000-0000-4000-8000-0000000009a1', 'H-' || lpad(n::text, 2, '0')
from generate_series(1, 99) as n;
create function pg_temp.station(p_number integer) returns uuid
language sql immutable strict as $$ select format('00000000-0000-4000-8000-0000009a1%s', lpad(p_number::text, 3, '0'))::uuid $$;
create function pg_temp.id_of(p_name text) returns uuid
language sql immutable as $$ select md5(p_name)::uuid $$;

-- An hour in the hall, written as the functions would have left it and by name, so that each case reads.
create sequence pg_temp.next_station;
create function pg_temp.book(
  p_name text,
  p_starts_in interval,
  p_block public.booking_block_kind default null,
  p_status public.booking_status default 'confirmed',
  p_checked_in boolean default false,
  p_grace integer default 15,
  p_station integer default nextval('pg_temp.next_station')::integer
) returns void
language sql as $$
  insert into public.bookings (
    id, cafe_id, tier_id, user_id, status, starts_at, ends_at, seat_count, hourly_rate_paise, cafe_slug,
    cafe_name, tier_name, tier_kind, total_paise, source, block_kind, hold_expires_at, checked_in_at,
    no_show_grace_minutes
  )
  select
    pg_temp.id_of(p_name), c.id, t.id,
    case when p_block is null then '11111111-1111-4111-8111-111111111111'::uuid end,
    p_status, now() + p_starts_in, now() + p_starts_in + interval '1 hour', 1,
    case when p_block is null then t.hourly_rate_paise else 0 end, c.slug, c.name, t.name, t.kind,
    case when p_block is null then t.hourly_rate_paise else 0 end,
    case when p_block is null then 'app' else 'counter' end::public.booking_source, p_block,
    case when p_status = 'held' then now() + interval '5 minutes' end,
    case when p_checked_in then now() + p_starts_in end,
    case when p_block is null then p_grace end
  from public.cafes c
  join public.station_tiers t on t.cafe_id = c.id
  where t.id = '00000000-0000-4000-8000-0000000009a1';

  insert into public.booking_seats (booking_id, station_id, station_label, during)
  select b.id, s.id, s.label, tstzrange(b.starts_at, b.ends_at, '[)')
  from public.bookings b
  join public.stations s on s.id = pg_temp.station(p_station)
  where b.id = pg_temp.id_of(p_name)
$$;
-- The seats of a booking: label, start and end in minutes from now, and whether it still keeps its station.
create function pg_temp.seats(p_name text) returns text[]
language sql stable as $$
  select array_agg(
    format('%s %s to %s%s', station_label,
      round(extract(epoch from lower(during) - now()) / 60),
      round(extract(epoch from upper(during) - now()) / 60),
      case when released_at is not null then ' released' else '' end)
    order by station_label
  )
  from public.booking_seats
  where booking_id = pg_temp.id_of(p_name)
$$;
create function pg_temp.status_of(p_name text) returns text
language sql stable as $$ select status::text from public.bookings where id = pg_temp.id_of(p_name) $$;

-- Who may call what ---------------------------------------------------------------------------------
-- A booking for each caller to act on: 1 is its player, 5 the owner, 9 the operator.
select pg_temp.book('arrived by ' || digit, interval '-20 minutes'),
  pg_temp.book('missed by ' || digit, interval '-20 minutes'),
  pg_temp.book('moved by ' || digit, interval '-20 minutes', p_station => 70 + digit::integer)
from unnest(array['1', '5', '9']) as digit;
create temp table calls (n serial, name text, sql text);
grant select on calls to authenticated;
insert into calls (name, sql) values
  ('check_in_booking', $$select public.check_in_booking(md5('arrived by ' || left(auth.uid()::text, 1))::uuid)$$),
  ('mark_no_show', $$select public.mark_no_show(md5('missed by ' || left(auth.uid()::text, 1))::uuid)$$),
  ('move_booking_seat', $$select public.move_booking_seat(
      md5('moved by ' || left(auth.uid()::text, 1))::uuid,
      pg_temp.station(70 + left(auth.uid()::text, 1)::integer),
      pg_temp.station(80 + left(auth.uid()::text, 1)::integer)
    )$$);

set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated"}', true);
select throws_ok(sql, 'GG001', null, name || ' needs a signed-in caller') from calls order by n;
select pg_temp.sign_in('1');
select throws_ok(sql, 'GG007', null, name || ' does not find the booking for the player who made it')
from calls order by n;
select pg_temp.sign_in('5');
select lives_ok(sql, name || ' answers an owner') from calls order by n;
select pg_temp.sign_in('9');
select lives_ok(sql, name || ' answers the operator') from calls order by n;
select pg_temp.sign_in('3');
select throws_ok(sql, 'GG007', null, name || ' does not find a booking that does not exist')
from (values
  ('check_in_booking', $$select public.check_in_booking(gen_random_uuid())$$),
  ('mark_no_show', $$select public.mark_no_show(gen_random_uuid())$$),
  ('move_booking_seat', $$select public.move_booking_seat(gen_random_uuid(), pg_temp.station(1), pg_temp.station(2))$$)
) as unknown (name, sql);
reset role;
select results_eq(
  $$select action, actor_role, details - 'from_station_id' - 'to_station_id'
    from public.partner_audit_log
    where cafe_id = '00000000-0000-4000-8000-000000000301'
    order by action, actor_role$$,
  $$values ('check_in', 'operator', '{}'::jsonb), ('check_in', 'owner', '{}'),
      ('move_seat', 'operator', '{}'), ('move_seat', 'owner', '{}'),
      ('no_show', 'operator', '{}'), ('no_show', 'owner', '{}')$$,
  'each of them is one audit row, and a refused call is none'
);

-- check_in_booking ----------------------------------------------------------------------------------
select pg_temp.book('in 40 minutes', interval '40 minutes');
select pg_temp.book('in 31 minutes', interval '31 minutes');
select pg_temp.book('in 30 minutes', interval '30 minutes');
select pg_temp.book('in 20 minutes', interval '20 minutes');
select pg_temp.book('seen before', interval '-5 minutes');
update public.bookings
set acknowledged_at = now() - interval '1 hour', acknowledged_by = '55555555-5555-4555-8555-555555555555'
where id = pg_temp.id_of('seen before');
select pg_temp.book('a walk-in', interval '-50 minutes', p_block => 'walk_in');
select pg_temp.book('a hold', interval '-50 minutes', p_status => 'held');
select pg_temp.book('a cancelled one', interval '-50 minutes', p_status => 'cancelled');
select pg_temp.book('nearly a day old', interval '-24 hours -59 minutes');
select pg_temp.book('a day old', interval '-25 hours');
create function pg_temp.check_in(p_name text) returns public.partner_booking_details
language sql as $$ select public.check_in_booking(pg_temp.id_of(p_name)) $$;

set local role authenticated;
select pg_temp.sign_in('3');
select throws_ok(
  format('select pg_temp.check_in(%L)', name), 'GG008', null, format('%s before the start is too early', name)
)
from unnest(array['in 40 minutes', 'in 31 minutes']) as name;
select lives_ok($$select pg_temp.check_in('in 30 minutes')$$, 'check-in opens 30 minutes before the start');
select results_eq(
  $$select status::text, checked_in_at, acknowledged_at, closed_at from pg_temp.check_in('in 20 minutes')$$,
  $$values ('confirmed', now(), now(), null::timestamptz)$$,
  'a squad is checked in 20 minutes early, which acknowledges the booking too'
);
select throws_ok(
  $$select pg_temp.check_in('in 20 minutes')$$, 'GG008', null, 'a second check-in is refused'
);
select lives_ok($$select pg_temp.check_in('seen before')$$, 'a booking that was seen before is checked in');
select throws_ok(
  format('select pg_temp.check_in(%L)', name), 'GG008', null, format('%s is not checked in', name)
)
from unnest(array['a walk-in', 'a hold', 'a cancelled one', 'a day old']) as name;
select lives_ok(
  $$select pg_temp.check_in('nearly a day old')$$, 'a check-in can be recorded until 24 hours after the end'
);
select is(
  (public.complete_booking(pg_temp.id_of('in 20 minutes'))).status::text, 'completed',
  'a squad that was checked in is completed'
);
reset role;
select results_eq(
  $$select checked_in_by, acknowledged_by, acknowledged_at
    from public.bookings
    where id in (pg_temp.id_of('in 30 minutes'), pg_temp.id_of('seen before'))
    order by starts_at$$,
  $$values
      ('33333333-3333-4333-8333-333333333333'::uuid, '55555555-5555-4555-8555-555555555555'::uuid, now() - interval '1 hour'),
      ('33333333-3333-4333-8333-333333333333', '33333333-3333-4333-8333-333333333333', now())$$,
  'the booking keeps who checked the squad in, and who saw it first'
);

-- mark_no_show --------------------------------------------------------------------------------------
-- The cafe gives five minutes now. Only a booking without a grace period of its own goes by that.
update public.cafes set no_show_grace_minutes = 5 where id = '00000000-0000-4000-8000-000000000301';
select pg_temp.book('14 minutes late', interval '-14 minutes');
select pg_temp.book('15 minutes late', interval '-15 minutes', p_station => 90);
select pg_temp.book('29 of its 30 minutes late', interval '-29 minutes', p_grace => 30);
select pg_temp.book('4 minutes late, from before', interval '-4 minutes', p_grace => null);
select pg_temp.book('5 minutes late, from before', interval '-5 minutes', p_grace => null);
select pg_temp.book('here already', interval '-20 minutes', p_checked_in => true);
select pg_temp.book('another day old', interval '-25 hours');
select pg_temp.book('nearly another day old', interval '-24 hours -59 minutes');
create function pg_temp.no_show(p_name text) returns public.partner_booking_details
language sql as $$ select public.mark_no_show(pg_temp.id_of(p_name)) $$;

set local role authenticated;
select throws_ok(
  format('select pg_temp.no_show(%L)', name), 'GG008', null, format('%s, a squad may still come', name)
)
from unnest(array[
  '14 minutes late', '29 of its 30 minutes late', '4 minutes late, from before', 'in 40 minutes'
]) as name;
select throws_ok(
  $$select public.create_counter_block('00000000-0000-4000-8000-000000000301',
      '00000000-0000-4000-8000-0000000009a1', 30, 'walk_in', array[pg_temp.station(90)])$$,
  'GG004', null, 'until then the booking keeps its station from a walk-in'
);
select results_eq(
  $$select status::text, closed_at, checked_in_at from pg_temp.no_show('15 minutes late')$$,
  $$values ('no_show', now(), null::timestamptz)$$,
  'once the grace period is over it is a no-show'
);
select lives_ok(
  $$select public.create_counter_block('00000000-0000-4000-8000-000000000301',
      '00000000-0000-4000-8000-0000000009a1', 30, 'walk_in', array[pg_temp.station(90)])$$,
  'and a walk-in takes its station'
);
select lives_ok(
  $$select pg_temp.no_show('5 minutes late, from before')$$,
  'a booking without a grace period of its own goes by the cafe''s'
);
select throws_ok(
  format('select pg_temp.no_show(%L)', name), 'GG008', null, format('%s is no no-show', name)
)
from unnest(array[
  '15 minutes late', 'here already', 'a walk-in', 'a hold', 'a cancelled one', 'another day old'
]) as name;
select lives_ok(
  $$select pg_temp.no_show('nearly another day old')$$, 'a no-show can be recorded until 24 hours after the end'
);
select throws_ok($$select pg_temp.check_in('15 minutes late')$$, 'GG008', null, 'a no-show is not checked in');
reset role;
select is(
  (select closed_by from public.bookings where id = pg_temp.id_of('15 minutes late')),
  '33333333-3333-4333-8333-333333333333'::uuid, 'the booking keeps who said so'
);

-- move_booking_seat ---------------------------------------------------------------------------------
-- Stations 100 and up: the bookings stand on 100 to 109, and 110 on are where they go.
insert into public.stations (id, tier_id, label, is_app_bookable)
select pg_temp.station(n), '00000000-0000-4000-8000-0000000009a1', 'H-' || n, n = 111
from generate_series(100, 125) as n;
select pg_temp.book('in two hours', interval '2 hours', p_station => 101);
select pg_temp.book('under way', interval '-20 minutes', p_checked_in => true, p_station => 102);
select pg_temp.book('starting now', interval '0', p_station => 103);
select pg_temp.book('next on 115', interval '30 minutes', p_station => 115);
select pg_temp.book('just over on 116', interval '-1 hour', p_station => 116);
select pg_temp.book('a hold on 117', interval '10 minutes', p_status => 'held', p_station => 117);
update public.bookings set hold_expires_at = now() where id = pg_temp.id_of('a hold on 117');
update public.stations set is_active = false where id = pg_temp.station(118);
create function pg_temp.move(p_name text, p_from integer, p_to integer) returns public.partner_booking_details
language sql as $$
  select public.move_booking_seat(pg_temp.id_of(p_name), pg_temp.station(p_from), pg_temp.station(p_to))
$$;
-- A block in the hall from p_in minutes ahead.
create function pg_temp.block(p_stations integer[], p_minutes integer, p_in integer default 0)
returns public.partner_booking_details
language sql as $$
  select public.create_counter_block(
    '00000000-0000-4000-8000-000000000301', '00000000-0000-4000-8000-0000000009a1', p_minutes, 'event',
    array(select pg_temp.station(n) from unnest(p_stations) as n),
    p_starts_at => now() + make_interval(mins => p_in)
  )
$$;

-- 101 cannot go out of service while it holds a booking to come.
set local role authenticated;
select throws_ok(
  $$select public.set_station_active(pg_temp.station(101), false)$$,
  'GG012', null, 'a station with a booking to come stays in service'
);
select results_eq(
  $$select status::text, seat_count::integer, total_paise, jsonb_array_length(seats),
      seats -> 0 ->> 'station_label', (seats -> 0 ->> 'starts_at')::timestamptz
    from pg_temp.move('in two hours', 101, 110)$$,
  $$values ('confirmed', 1, 5000, 1, 'H-110', now() + interval '2 hours')$$,
  'a booking to come has one seat still, on the new station, for the same money'
);
select lives_ok(
  $$select pg_temp.block(array[101], 60, 120)$$, 'the station it left takes a block for that time'
);
select lives_ok(
  $$select public.set_station_active(pg_temp.station(101), false)$$, 'and can go out of service'
);
select pg_temp.sign_in('1');
select is(
  (select seats -> 0 ->> 'station_label' from public.my_booking_details where id = pg_temp.id_of('in two hours')),
  'H-110', 'the player reads the new station'
);
select pg_temp.sign_in('3');
select lives_ok(
  $$select pg_temp.move('under way', 102, 111)$$, 'a squad that is playing moves too'
);
select lives_ok($$select pg_temp.block(array[102], 30)$$, 'and the station it left is free at once');
select lives_ok($$select pg_temp.move('starting now', 103, 112)$$, 'as does one whose time starts now');
reset role;
select is(pg_temp.seats('in two hours'), array['H-110 120 to 180'], 'a seat to come moved as it was');
select is(
  pg_temp.seats('under way'), array['H-102 -20 to 40 released', 'H-111 0 to 40'],
  'a seat in use ends now, and another covers the time that is left'
);
select is(
  pg_temp.seats('starting now'), array['H-103 0 to 60 released', 'H-112 0 to 60'],
  'from the first minute on'
);

set local role authenticated;
select throws_ok(
  $$select pg_temp.move('under way', 111, 115)$$, 'GG004', 'H-115 is taken then',
  'a station that is booked later in that time is taken'
);
select throws_ok(
  format('select pg_temp.move(%L, %s, %s)', 'under way', from_station, to_station),
  'GG011', null, why || ' is refused'
)
from (values
  ('111', '102', 'a station the squad left'),
  ('111', '111', 'the station it is on'),
  ('102', '113', 'moving from a station it left'),
  ('115', '113', 'moving from another booking''s station'),
  ('null', '113', 'no station to move from'),
  ('111', 'null', 'no station to move to'),
  ('111', '118', 'a station out of service')
) as t (from_station, to_station, why);
select throws_ok(
  $$select public.move_booking_seat(
      pg_temp.id_of('under way'), pg_temp.station(111), '00000000-0000-4000-8000-000000031301'
    )$$,
  'GG011', null, 'a station of another tier is refused'
);
select lives_ok(
  $$select pg_temp.move('under way', 111, 116)$$, 'a station whose booking ends now is free'
);
select lives_ok(
  $$select pg_temp.move('starting now', 112, 117)$$, 'and so is one that only a lapsed hold was keeping'
);
select throws_ok(
  format('select pg_temp.move(%L, 1, 113)', name), 'GG008', null, format('%s does not move', name)
)
from unnest(array['a hold', 'a cancelled one', 'just over on 116', '15 minutes late']) as name;

-- A block of two stations: one moves, and what comes after goes by where it stands now.
create temp table made as select (pg_temp.block(array[120, 121], 60)).id;
select lives_ok(
  $$select public.move_booking_seat((select id from made), pg_temp.station(120), pg_temp.station(122))$$,
  'a block moves as well, one station at a time'
);
select lives_ok($$select pg_temp.block(array[120], 120)$$, 'someone else takes the station it left');
select lives_ok(
  $$select public.extend_counter_block((select id from made), 30)$$,
  'extending it looks only at the stations it has now'
);
select is(
  (
    select array_agg(format('%s %s', seat ->> 'station_label', (seat ->> 'ends_at')::timestamptz - now()) order by seat ->> 'station_label')
    from public.partner_bookings('00000000-0000-4000-8000-000000000301', now(), now() + interval '1 hour') as b,
      jsonb_array_elements(b.seats) as seat
    where b.id = (select id from made)
  ),
  array['H-120 01:00:00', 'H-121 01:30:00', 'H-122 01:30:00'],
  'and so does the board, which reads each seat''s own times'
);
reset role;
select is(pg_temp.status_of('a hold on 117'), 'expired', 'the lapsed hold expired on the way');
select results_eq(
  $$select details from public.partner_audit_log
    where action = 'move_seat' and subject_id = pg_temp.id_of('in two hours')$$,
  $$select jsonb_build_object('from_station_id', pg_temp.station(101), 'to_station_id', pg_temp.station(110))$$,
  'the audit row says from which station and to which'
);

-- settle_finished_bookings --------------------------------------------------------------------------
-- Once for what the cases above left over, so that the count below is of these alone.
select ok(public.settle_finished_bookings() >= 0, 'the sweeper runs');
select pg_temp.book('played', interval '-2 hours', p_checked_in => true);
select pg_temp.book('never came', interval '-2 hours');
select pg_temp.book('still playing', interval '-30 minutes', p_checked_in => true);
select pg_temp.book('an old block', interval '-31 days -1 hour', p_block => 'phone');
select pg_temp.book('yesterday''s block', interval '-1 day', p_block => 'phone');
select pg_temp.book('a block 31 minutes over', interval '-91 minutes', p_block => 'walk_in');
select pg_temp.book('a block 30 minutes over', interval '-90 minutes', p_block => 'walk_in');
update public.bookings set note = 'Rahul, squad of 4'
where id in (pg_temp.id_of('an old block'), pg_temp.id_of('yesterday''s block'));
select is(public.settle_finished_bookings(), 4, 'it completes three blocks and a squad that was checked in');
select results_eq(
  $$select status::text, closed_at = ends_at, closed_by, note
    from public.bookings
    where id in (
      pg_temp.id_of('an old block'), pg_temp.id_of('yesterday''s block'), pg_temp.id_of('played'),
      pg_temp.id_of('a block 31 minutes over')
    )
    order by starts_at$$,
  $$values ('completed', true, null::uuid, null::text), ('completed', true, null, 'Rahul, squad of 4'),
      ('completed', true, null, null), ('completed', true, null, null)$$,
  'closed when they ended, and the note goes from the block that ended 31 days ago only'
);
select is(pg_temp.status_of('never came'), 'confirmed', 'a squad nobody checked in is left for staff to answer');
select is(pg_temp.status_of('still playing'), 'confirmed', 'and so is one that is still playing');
set local role authenticated;
select lives_ok(
  $$select public.extend_counter_block(pg_temp.id_of('a block 30 minutes over'), 45)$$,
  'and a block for as long as the counter can still extend it'
);
reset role;
select is(public.settle_finished_bookings(), 0, 'a second run finds nothing');

-- my_booking_details --------------------------------------------------------------------------------
select pg_temp.book('cancelled by the cafe', interval '4 hours');
select pg_temp.book('cancelled by the player', interval '5 hours');
set local role authenticated;
select lives_ok(
  $$select public.cafe_cancel_booking(pg_temp.id_of('cancelled by the cafe'), 'The power is out')$$,
  'the cafe cancels a booking with a reason'
);
select pg_temp.sign_in('1');
select lives_ok(
  $$select public.cancel_booking(pg_temp.id_of('cancelled by the player'))$$, 'the player cancels another'
);
select results_eq(
  $$select status::text, cafe_cancel_reason
    from public.my_booking_details
    where id in (pg_temp.id_of('cancelled by the cafe'), pg_temp.id_of('cancelled by the player'))
    order by starts_at$$,
  $$values ('cancelled', 'The power is out'), ('cancelled', null::text)$$,
  'the player reads the cafe''s reason, and none on what they cancelled themselves'
);

select * from finish();
rollback;
