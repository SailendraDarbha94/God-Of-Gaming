-- 009: the counter (docs/spec/03-database.md, Functions > Counter and Operator; ADR 0016, ADR 0017).
-- M3: what the board reads, acknowledging app bookings, and the operator's reads. M4: counter blocks,
-- completing, cancelling as the cafe, and the operator's list of those cancellations.
-- Users (9199998000NN, never the persona numbers): 1111... and 2222... are players, 3333... is staff at
-- Pixel Den, 4444... owns Frame Rate, 5555... owns Pixel Den, 9999... is the operator.
-- Seed rows: Pixel Den ...301 / Standard PC ...311; Frame Rate ...302, with its first tier.
begin;
select plan(153);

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
  ('22222222-2222-4222-8222-222222222222', '919999800002', now()),
  ('33333333-3333-4333-8333-333333333333', '919999800003', now()),
  ('44444444-4444-4444-8444-444444444444', '919999800004', now()),
  ('55555555-5555-4555-8555-555555555555', '919999800005', now()),
  ('99999999-9999-4999-8999-999999999999', '919999800009', now());
insert into public.platform_operators (phone) values ('919999800009');
insert into public.cafe_members (cafe_id, user_id, role) values
  ('00000000-0000-4000-8000-000000000301', '33333333-3333-4333-8333-333333333333', 'staff'),
  ('00000000-0000-4000-8000-000000000301', '55555555-5555-4555-8555-555555555555', 'owner'),
  ('00000000-0000-4000-8000-000000000302', '44444444-4444-4444-8444-444444444444', 'owner');

-- The bookings, written as the functions would have left them and by name, so that each case reads.
-- Seats matter to one case only, so only that booking has one.
create function pg_temp.id_of(p_name text) returns uuid
language sql immutable as $$ select md5(p_name)::uuid $$;

create function pg_temp.book(
  p_name text,
  p_starts_in interval,
  p_status public.booking_status default 'confirmed',
  p_cafe_id uuid default '00000000-0000-4000-8000-000000000301',
  p_made_ago interval default interval '1 hour',
  p_acknowledged boolean default false,
  p_block public.booking_block_kind default null
) returns void
language sql as $$
  insert into public.bookings (
    id, cafe_id, tier_id, user_id, status, starts_at, ends_at, seat_count, hourly_rate_paise, cafe_slug,
    cafe_name, tier_name, tier_kind, total_paise, created_at, acknowledged_at, source, block_kind,
    hold_expires_at
  )
  select
    pg_temp.id_of(p_name), c.id, t.id,
    case when p_block is null then '11111111-1111-4111-8111-111111111111'::uuid end,
    p_status, now() + p_starts_in, now() + p_starts_in + interval '1 hour', 1,
    case when p_block is null then t.hourly_rate_paise else 0 end, c.slug, c.name, t.name, t.kind,
    case when p_block is null then t.hourly_rate_paise else 0 end, now() - p_made_ago,
    case when p_acknowledged then now() - p_made_ago end,
    case when p_block is null then 'app' else 'counter' end::public.booking_source, p_block,
    case when p_status = 'held' then now() + interval '5 minutes' end
  from public.cafes c
  join lateral (
    select * from public.station_tiers where cafe_id = c.id order by sort_order limit 1
  ) t on true
  where c.id = p_cafe_id
$$;

select pg_temp.book('soon', interval '2 hours');
select pg_temp.book('running', interval '-30 minutes', p_acknowledged => true);
select pg_temp.book('block', interval '3 hours', p_block => 'walk_in');
select pg_temp.book('held', interval '4 hours', p_status => 'held');
select pg_temp.book('cancelled', interval '5 hours', p_status => 'cancelled');
select pg_temp.book('ended', interval '-3 hours');
select pg_temp.book('far', interval '13 days');
select pg_temp.book('far block', interval '13 days 1 hour', p_block => 'event');
select pg_temp.book('far held', interval '13 days 2 hours', p_status => 'held');
select pg_temp.book('far cancelled', interval '13 days 3 hours', p_status => 'cancelled');
select pg_temp.book('fresh', interval '6 hours', p_made_ago => interval '2 minutes');
select pg_temp.book('elsewhere', interval '2 hours', p_cafe_id => '00000000-0000-4000-8000-000000000302');
select pg_temp.book('two days ago', interval '-49 hours');
-- One block for each caller below to extend, one to end and one to cancel.
select pg_temp.book(verb || ' by ' || digit, interval '-10 minutes', p_block => 'walk_in')
from unnest(array['extended', 'ended', 'cancelled']) as verb, unnest(array['1', '5', '9']) as digit;
insert into public.booking_seats (booking_id, station_id, station_label, during)
select b.id, '00000000-0000-4000-8000-000000031101', 'STD-01', tstzrange(b.starts_at, b.ends_at)
from public.bookings b
where b.id = pg_temp.id_of('soon');

-- The names of the rows a read returned, in its order.
create function pg_temp.names(p_ids uuid[]) returns text[]
language sql stable as $$
  select array(
    select n
    from unnest(p_ids) with ordinality as r(id, i)
    join unnest(array[
      'soon', 'running', 'block', 'held', 'cancelled', 'ended', 'far', 'far block', 'far held',
      'far cancelled', 'fresh', 'elsewhere', 'two days ago'
    ]) as n on pg_temp.id_of(n) = r.id
    order by i
  )
$$;
create function pg_temp.board(p_from interval, p_to interval) returns text[]
language sql stable as $$
  select pg_temp.names(array(
    select b.id
    from public.partner_bookings('00000000-0000-4000-8000-000000000301', now() + p_from, now() + p_to) as b
  ))
$$;
create function pg_temp.unacknowledged(p_minutes integer) returns text[]
language sql stable as $$
  select pg_temp.names(array(select b.id from public.operator_unacknowledged_bookings(p_minutes) as b))
$$;

-- Who may call what ---------------------------------------------------------------------------------
create temp table calls (n serial, name text, sql text, stranger text, member text, operator text);
grant select on calls to authenticated;
insert into calls (name, sql, stranger, member, operator) values
  ('partner_bookings', $$select * from public.partner_bookings('00000000-0000-4000-8000-000000000301', now(), now() + interval '1 day')$$, 'GG007', null, null),
  ('acknowledge_bookings', $$select public.acknowledge_bookings('00000000-0000-4000-8000-000000000301', '{}')$$, 'GG007', null, 'GG010'),
  ('operator_unacknowledged_bookings', $$select * from public.operator_unacknowledged_bookings()$$, 'GG010', 'GG010', null),
  ('operator_booker_phone', $$select public.operator_booker_phone(md5('soon')::uuid)$$, 'GG010', 'GG010', null),
  ('create_counter_block', $$select public.create_counter_block('00000000-0000-4000-8000-000000000301', '00000000-0000-4000-8000-000000000312', 30, 'walk_in', p_seat_count => 1)$$, 'GG007', null, null),
  ('extend_counter_block', $$select public.extend_counter_block(md5('extended by ' || left(auth.uid()::text, 1))::uuid, 15)$$, 'GG007', null, null),
  ('complete_booking', $$select public.complete_booking(md5('ended by ' || left(auth.uid()::text, 1))::uuid)$$, 'GG007', null, null),
  ('cafe_cancel_booking', $$select public.cafe_cancel_booking(md5('cancelled by ' || left(auth.uid()::text, 1))::uuid)$$, 'GG007', null, null),
  ('operator_cafe_cancellations', $$select * from public.operator_cafe_cancellations()$$, 'GG010', 'GG010', null);

set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated"}', true);
select throws_ok(sql, 'GG001', null, name || ' needs a signed-in caller') from calls order by n;
select pg_temp.sign_in('1');
select throws_ok(sql, stranger, null, name || ' refuses the player who booked with ' || stranger)
from calls order by n;
select pg_temp.sign_in('5');
select throws_ok(sql, member, null, name || ' refuses an owner with ' || member)
from calls where member is not null order by n;
select lives_ok(sql, name || ' answers an owner') from calls where member is null order by n;
select pg_temp.sign_in('9');
select throws_ok(sql, operator, null, name || ' refuses the operator with ' || operator)
from calls where operator is not null order by n;
select lives_ok(sql, name || ' answers the operator')
from calls where operator is null and name <> 'operator_booker_phone' order by n;

-- partner_bookings ----------------------------------------------------------------------------------
select pg_temp.sign_in('3');
select is(
  pg_temp.board(interval '-1 hour', interval '1 day'),
  array['running', 'soon', 'block', 'held', 'cancelled', 'fresh', 'far'],
  'staff see every booking and block that overlaps the range, whatever its status, and a booking 13 days ahead that nobody has acknowledged'
);
select is(
  pg_temp.board(interval '2 hours 30 minutes', interval '3 hours'),
  array['soon', 'fresh', 'far'],
  'a booking under way when the range starts is in it, a block that starts as it ends is not, and unacknowledged ones always are'
);
select is(
  pg_temp.board(interval '-4 hours', interval '-1 hour'),
  array['ended', 'soon', 'fresh', 'far'],
  'an unacknowledged booking that has ended is only in its own range'
);
select is(
  (
    select array[seats -> 0 ->> 'station_label', jsonb_array_length(seats)::text, source::text, cafe_name]
    from public.partner_bookings('00000000-0000-4000-8000-000000000301', now(), now() + interval '1 day')
    where id = pg_temp.id_of('soon')
  ),
  array['STD-01', '1', 'app', 'Pixel Den'],
  'a row carries its seats'
);
select is_empty(
  $$select key
    from public.partner_bookings('00000000-0000-4000-8000-000000000301', now(), now() + interval '1 day') as b,
      jsonb_object_keys(to_jsonb(b)) as key
    where key in ('user_id', 'phone', 'display_name') or key like '%\_by'$$,
  'and nothing that says who the player is'
);
select throws_ok(
  format('select * from public.partner_bookings(%L, %s)', '00000000-0000-4000-8000-000000000301', range),
  'GG011', null, format('the range (%s) is refused', range)
)
from unnest(array[
  $$now(), now() + interval '9 days'$$, 'now(), now()', $$now(), now() - interval '1 hour'$$,
  'null, now()', 'now(), null'
]) as range;
select lives_ok(
  $$select * from public.partner_bookings('00000000-0000-4000-8000-000000000301', now(), now() + interval '8 days')$$,
  'eight days are allowed'
);
select pg_temp.sign_in('4');
select throws_ok(
  $$select * from public.partner_bookings('00000000-0000-4000-8000-000000000301', now(), now() + interval '1 day')$$,
  'GG007', null, 'a member of another cafe is told there is no such cafe'
);

-- operator_unacknowledged_bookings, before anyone acknowledges ----------------------------------------
select pg_temp.sign_in('9');
select is(
  pg_temp.names(array(select id from public.operator_unacknowledged_bookings() order by starts_at, cafe_name desc)),
  array['soon', 'elsewhere', 'far'],
  'the operator sees the confirmed app bookings of every cafe that nobody acknowledged within ten minutes'
);
select is(
  (select array_agg(n order by n) from unnest(pg_temp.unacknowledged(0)) as n),
  array['elsewhere', 'far', 'fresh', 'soon'],
  'from the first minute when asked for zero'
);
select is(pg_temp.unacknowledged(61), array[]::text[], 'and none when all are newer than asked');
select throws_ok(
  format('select * from public.operator_unacknowledged_bookings(%s)', minutes),
  'GG011', null, format('%s minutes is refused', minutes)
)
from unnest(array['-1', '1441', 'null']) as minutes;

-- acknowledge_bookings ------------------------------------------------------------------------------
select pg_temp.sign_in('3');
select is(
  public.acknowledge_bookings(
    '00000000-0000-4000-8000-000000000301',
    array[pg_temp.id_of('soon'), pg_temp.id_of('far'), pg_temp.id_of('elsewhere'), pg_temp.id_of('block'),
      pg_temp.id_of('running'), pg_temp.id_of('no such booking')]
  ),
  2,
  'staff acknowledge two bookings; another cafe''s, a block, one already seen and an unknown id do not count'
);
select is(
  public.acknowledge_bookings(
    '00000000-0000-4000-8000-000000000301', array[pg_temp.id_of('soon'), pg_temp.id_of('far')]
  ),
  0,
  'a second time changes nothing'
);
select is(
  pg_temp.board(interval '0', interval '1 hour'),
  array['running', 'fresh'],
  'an acknowledged booking 13 days ahead leaves the board'
);
select throws_ok(
  $$select public.acknowledge_bookings(
      '00000000-0000-4000-8000-000000000301', array(select gen_random_uuid() from generate_series(1, 101))
    )$$,
  'GG011', null, '101 ids are refused'
);
select throws_ok(
  $$select public.acknowledge_bookings('00000000-0000-4000-8000-000000000301', null)$$,
  'GG011', null, 'and so is no list'
);
reset role;
select results_eq(
  $$select acknowledged_by from public.bookings where id in (md5('soon')::uuid, md5('far')::uuid) and acknowledged_at = now()$$,
  $$values ('33333333-3333-4333-8333-333333333333'::uuid), ('33333333-3333-4333-8333-333333333333'::uuid)$$,
  'the bookings keep when they were acknowledged and by whom'
);
select is(
  (select acknowledged_at from public.bookings where id = pg_temp.id_of('elsewhere')),
  null,
  'another cafe''s booking is untouched'
);
set local role authenticated;
select pg_temp.sign_in('9');
select is(pg_temp.unacknowledged(10), array['elsewhere'], 'an acknowledged booking leaves the operator''s list');

-- operator_booker_phone -----------------------------------------------------------------------------
select is(
  public.operator_booker_phone(pg_temp.id_of('soon')), '919999800001', 'the operator gets the booker''s digits'
);
select lives_ok(
  $$select public.operator_booker_phone(md5('ended')::uuid)$$, 'and those of a booking that ended two hours ago'
);
select throws_ok(
  $$select public.operator_booker_phone(md5('two days ago')::uuid)$$,
  'GG008', null, 'not of one that ended two days ago'
);
select throws_ok(
  $$select public.operator_booker_phone(md5('block')::uuid)$$, 'GG008', null, 'nor of a counter block'
);
select throws_ok(
  $$select public.operator_booker_phone(gen_random_uuid())$$, 'GG007', null, 'nor of a booking that does not exist'
);
reset role;
update public.bookings set user_id = null where id = pg_temp.id_of('fresh');
set local role authenticated;
select throws_ok(
  $$select public.operator_booker_phone(md5('fresh')::uuid)$$,
  'GG007', null, 'nor of a booking whose player is gone'
);
reset role;
select results_eq(
  $$select cafe_id, actor_id, actor_role, subject_id, details::text
    from public.partner_audit_log where action = 'view_booker_phone' and subject_id = md5('soon')::uuid$$,
  $$values ('00000000-0000-4000-8000-000000000301'::uuid, '99999999-9999-4999-8999-999999999999'::uuid,
      'operator', md5('soon')::uuid, '{}')$$,
  'each look is one audit row, without the number'
);
select is(
  (select count(*) from public.partner_audit_log where action = 'view_booker_phone'),
  2::bigint,
  'and a refused look is none'
);

-- create_counter_block ------------------------------------------------------------------------------
-- Pixel Den's PS5 Lounge ...313: four pledged stations, ...31301 to ...31304. It is open round the clock
-- here, with half an hour's notice, so that the app's next start falls in a walk-in of 90 minutes whenever
-- this runs.
update public.cafes set app_notice_minutes = 30 where id = '00000000-0000-4000-8000-000000000301';
update public.cafe_hours
set opens_at = '00:00', closes_at = '00:00', is_overnight = true
where cafe_id = '00000000-0000-4000-8000-000000000301';

create temp table next_start as
select to_timestamp(ceil(extract(epoch from now() + interval '30 minutes') / 1800) * 1800) as at;
-- The blocks made below, by name.
create temp table made (name text primary key, block public.partner_booking_details);
grant select on next_start to authenticated;
grant select, insert on made to authenticated;

create function pg_temp.station(p_number integer) returns uuid
language sql immutable as $$ select format('00000000-0000-4000-8000-0000000313%s', lpad(p_number::text, 2, '0'))::uuid $$;
create function pg_temp.free_seats(p_start timestamptz) returns integer
language sql stable as $$
  select a.free_seats
  from public.get_availability(
    '00000000-0000-4000-8000-000000000313', (p_start at time zone 'Asia/Kolkata')::date, 30, 1
  ) a
  where a.starts_at = p_start
$$;
-- A block in the PS5 Lounge.
create function pg_temp.block(
  p_stations integer[] default null,
  p_count integer default null,
  p_minutes integer default 60,
  p_starts_at timestamptz default null,
  p_kind public.booking_block_kind default 'walk_in',
  p_note text default null,
  p_tier uuid default '00000000-0000-4000-8000-000000000313',
  p_cafe uuid default '00000000-0000-4000-8000-000000000301'
) returns public.partner_booking_details
language sql as $$
  select public.create_counter_block(
    p_cafe, p_tier, p_minutes, p_kind,
    case when p_stations is not null then array(select pg_temp.station(n) from unnest(p_stations) as n) end,
    p_count, p_starts_at, p_note
  )
$$;
create function pg_temp.labels(p_block public.partner_booking_details) returns text
language sql immutable as $$
  select string_agg(seat ->> 'station_label', ' ' order by seat ->> 'station_label')
  from jsonb_array_elements(p_block.seats) as seat
$$;

set local role authenticated;
select pg_temp.sign_in('3');
select is(pg_temp.free_seats((select at from next_start)), 4, 'the app could sell all four consoles');
insert into made select 'walk-in', pg_temp.block(array[1], p_minutes => 90, p_note => '  Two pads  ');
select results_eq(
  $$select (block).source::text, (block).block_kind::text, (block).status::text, (block).starts_at,
      (block).ends_at, (block).seat_count::integer, (block).total_paise, (block).note, pg_temp.labels(block)
    from made where name = 'walk-in'$$,
  $$values ('counter', 'walk_in', 'confirmed', date_trunc('minute', now()),
      date_trunc('minute', now()) + interval '90 minutes', 1, 0, 'Two pads', 'PS5-01')$$,
  'staff block a station for a walk-in, from this minute, at no price'
);
select is(pg_temp.free_seats((select at from next_start)), 3, 'which leaves the app one console fewer');
select pg_temp.sign_in('2');
select throws_ok(
  $$select public.create_booking('00000000-0000-4000-8000-000000000301',
      '00000000-0000-4000-8000-000000000313', (select at from next_start), 30, 4, 4)$$,
  'GG004', null, 'a player cannot have all four'
);
select is_empty(
  $$select 1 from public.my_booking_details$$, 'the block is in nobody''s own bookings'
);
select throws_ok(
  format('select public.%I(%L)', f, (select (block).id from made where name = 'walk-in')),
  'GG007', null, format('%s by a player does not find the block', f)
)
from unnest(array['cancel_booking', 'confirm_booking']) as f;
select pg_temp.sign_in('3');
select throws_ok(
  format('select public.%I(%L)', f, (select (block).id from made where name = 'walk-in')),
  'GG007', null, format('nor does %s by the cafe''s own staff', f)
)
from unnest(array['cancel_booking', 'confirm_booking']) as f;
reset role;
select results_eq(
  $$select b.user_id, b.created_by, b.acknowledged_by, b.status::text,
      (select count(*) from public.booking_seats s where s.booking_id = b.id and s.released_at is null)
    from public.bookings b where b.id = (select (block).id from made where name = 'walk-in')$$,
  $$values (null::uuid, '33333333-3333-4333-8333-333333333333'::uuid,
      '33333333-3333-4333-8333-333333333333'::uuid, 'confirmed', 1::bigint)$$,
  'the row says who made it, has no player, and keeps its seat'
);

-- PS5-04 is not offered to the app, so a pick starts there.
update public.stations set is_app_bookable = false where id = pg_temp.station(4);
set local role authenticated;
select throws_ok(
  $$select pg_temp.block(array[2, 1])$$, 'GG004', 'PS5-01 is taken then', 'a taken station is named'
);
select is(pg_temp.labels(pg_temp.block(p_count => 1, p_minutes => 90)), 'PS5-04', 'the database picks the station the app does not sell first');
select is(pg_temp.labels(pg_temp.block(p_count => 1, p_minutes => 90)), 'PS5-02', 'and then by label');
select throws_ok($$select pg_temp.block(p_count => 2)$$, 'GG004', 'only 1 free then', 'too few to pick from');
select lives_ok(
  $$select pg_temp.block(p_count => 4, p_starts_at => now() + interval '30 days', p_kind => 'event')$$,
  'a block can start 30 days ahead'
);
select lives_ok(
  $$select pg_temp.block(array[3], p_starts_at => now() - interval '5 minutes', p_minutes => 15)$$,
  'or five minutes ago'
);

-- A hold that lapsed is freed for a walk-in at once.
reset role;
select pg_temp.book('lapsed', interval '20 minutes', p_status => 'held');
update public.bookings
set tier_id = '00000000-0000-4000-8000-000000000313', hold_expires_at = now() - interval '1 minute'
where id = pg_temp.id_of('lapsed');
insert into public.booking_seats (booking_id, station_id, station_label, during)
select b.id, pg_temp.station(3), 'PS5-03', tstzrange(b.starts_at, b.ends_at)
from public.bookings b where b.id = pg_temp.id_of('lapsed');
set local role authenticated;
select lives_ok($$select pg_temp.block(array[3], p_starts_at => now() + interval '15 minutes')$$, 'a lapsed hold does not stop a block');
reset role;
select is(
  (select status::text from public.bookings where id = pg_temp.id_of('lapsed')), 'expired', 'it expires instead'
);

-- What is refused. The hall has 51 stations, for the largest block.
insert into public.station_tiers (id, cafe_id, kind, name, hourly_rate_paise)
values ('00000000-0000-4000-8000-0000000009a1', '00000000-0000-4000-8000-000000000301', 'pc', 'Hall', 5000);
insert into public.stations (tier_id, label)
select '00000000-0000-4000-8000-0000000009a1', 'H-' || lpad(n::text, 2, '0') from generate_series(1, 51) as n;
update public.stations set is_active = false where id = pg_temp.station(4);
set local role authenticated;
select throws_ok('select pg_temp.block(' || args || ')', 'GG011', null, why || ' is refused')
from (values
  ('array[4], p_starts_at => now() + interval ''2 days''', 'a station out of service'),
  ('null', 'neither stations nor a number'),
  ('array[2], 1', 'both'),
  ('''{}''::integer[]', 'an empty list of stations'),
  ('array[2, 2]', 'the same station twice'),
  ('array[99]', 'a station that does not exist'),
  ('array[2], p_tier => ''00000000-0000-4000-8000-000000000312''', 'a station of another tier'),
  ('p_count => 1, p_tier => ''00000000-0000-4000-8000-000000000321''', 'a tier of another cafe'),
  ('p_count => 0', 'no station'),
  ('p_count => 51, p_tier => ''00000000-0000-4000-8000-0000000009a1''', '51 stations'),
  ('p_count => 1, p_minutes => 0', 'no time'),
  ('p_count => 1, p_minutes => 20', '20 minutes'),
  ('p_count => 1, p_minutes => 735', 'more than 12 hours'),
  ('p_count => 1, p_minutes => null', 'a missing duration'),
  ('p_count => 1, p_kind => null', 'a missing kind'),
  ('p_count => 1, p_starts_at => now() - interval ''10 minutes''', 'a start ten minutes ago'),
  ('p_count => 1, p_starts_at => now() + interval ''30 days 1 minute''', 'a start more than 30 days ahead'),
  ('p_count => 1, p_note => ''Rahul 98765 43210''', 'a phone number in the note'),
  ('p_count => 1, p_note => repeat(''x'', 201)', 'a note of 201 characters')
) as t (args, why);
select is(
  (pg_temp.block(p_count => 50, p_tier => '00000000-0000-4000-8000-0000000009a1')).seat_count::integer,
  50, '50 stations are allowed'
);
select pg_temp.sign_in('4');
select throws_ok(
  $$select pg_temp.block(p_count => 1)$$, 'GG007', null, 'a member of another cafe is told there is no such cafe'
);
-- Level Up Lounge ...307 is a draft with app bookings off.
select pg_temp.sign_in('9');
select lives_ok(
  $$select pg_temp.block(p_count => 1, p_cafe => '00000000-0000-4000-8000-000000000307',
      p_tier => '00000000-0000-4000-8000-000000000371')$$,
  'a cafe that is not listed blocks its stations too'
);

-- extend_counter_block ------------------------------------------------------------------------------
-- A day ahead on the PS5 Lounge: a block from 12:00 to 13:00 on PS5-01 and PS5-02, and a player's booking
-- on PS5-02 from 14:00.
create function pg_temp.tomorrow(p_time time) returns timestamptz
language sql stable as $$
  select (((now() at time zone 'Asia/Kolkata')::date + 1) + p_time) at time zone 'Asia/Kolkata'
$$;
select pg_temp.sign_in('3');
insert into made select 'league', pg_temp.block(array[1, 2], p_starts_at => pg_temp.tomorrow('12:00'), p_kind => 'event');
reset role;
select pg_temp.book('after the league', interval '1 day');
update public.bookings
set tier_id = '00000000-0000-4000-8000-000000000313', starts_at = pg_temp.tomorrow('14:00'),
  ends_at = pg_temp.tomorrow('15:00')
where id = pg_temp.id_of('after the league');
insert into public.booking_seats (booking_id, station_id, station_label, during)
select b.id, pg_temp.station(2), 'PS5-02', tstzrange(b.starts_at, b.ends_at)
from public.bookings b where b.id = pg_temp.id_of('after the league');
set local role authenticated;
create function pg_temp.extend(p_name text, p_minutes integer) returns public.partner_booking_details
language sql as $$
  select public.extend_counter_block(
    coalesce((select (block).id from made where name = p_name), pg_temp.id_of(p_name)), p_minutes
  )
$$;

select is(pg_temp.free_seats(pg_temp.tomorrow('13:00')), 3, 'the app sells the slot after a block');
select is(
  (pg_temp.extend('league', 60)).ends_at, pg_temp.tomorrow('14:00'), 'a block is extended by an hour'
);
select is(pg_temp.free_seats(pg_temp.tomorrow('13:00')), 1, 'which takes that slot off sale on both its stations');
select throws_ok(
  $$select pg_temp.extend('league', 15)$$, 'GG004',
  'PS5-02 is taken from ' || to_char(pg_temp.tomorrow('14:00') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI"Z"'),
  'it cannot run into an app booking, and the message says which station and from when'
);
select throws_ok($$select pg_temp.extend('after the league', 15)$$, 'GG008', null, 'an app booking is not extended');
select throws_ok(
  format('select pg_temp.extend(%L, %s)', 'league', minutes), 'GG011', null, format('%s minutes is refused', minutes)
)
from unnest(array['0', '20', '255', 'null']) as minutes;
select throws_ok($$select pg_temp.extend('ended by 5', 15)$$, 'GG008', null, 'a block that was ended is not extended');
reset role;
select pg_temp.book('just over', interval '-90 minutes', p_block => 'walk_in');
select pg_temp.book('long over', interval '-91 minutes', p_block => 'walk_in');
set local role authenticated;
select lives_ok($$select pg_temp.extend('just over', 45)$$, 'one that ran out 30 minutes ago still is');
select throws_ok($$select pg_temp.extend('long over', 45)$$, 'GG008', null, 'and one that ran out before that is not');

-- complete_booking ----------------------------------------------------------------------------------
select is(pg_temp.free_seats((select at from next_start)), 0, 'the lounge is full');
select is(
  (public.complete_booking((select (block).id from made where name = 'walk-in'))).status::text,
  'completed', 'staff end the walk-in early'
);
select is(pg_temp.free_seats((select at from next_start)), 1, 'and its console is on sale again');
select pg_temp.sign_in('2');
select is(
  (
    select seat ->> 'station_label'
    from public.create_booking('00000000-0000-4000-8000-000000000301',
        '00000000-0000-4000-8000-000000000313', (select at from next_start), 30, 1, 1) as b,
      jsonb_array_elements(b.seats) as seat
  ),
  'PS5-01', 'so a player can hold it'
);
select pg_temp.sign_in('3');
select throws_ok(
  $$select public.complete_booking((select (block).id from made where name = 'walk-in'))$$,
  'GG008', null, 'a block is ended once'
);
select throws_ok(
  $$select public.complete_booking(md5('soon')::uuid)$$,
  'GG008', null, 'an app booking that was not checked in is not completed'
);
reset role;
update public.bookings set checked_in_at = now() where id in (pg_temp.id_of('running'), pg_temp.id_of('ended'));
insert into public.booking_seats (booking_id, station_id, station_label, during)
select b.id, '00000000-0000-4000-8000-000000031102', 'STD-02', tstzrange(b.starts_at, b.ends_at)
from public.bookings b where b.id in (pg_temp.id_of('running'), pg_temp.id_of('ended'));
set local role authenticated;
select is(
  (
    select array[status::text, (closed_at = now())::text, (seats -> 0 ->> 'released_at' is not null)::text]
    from public.complete_booking(pg_temp.id_of('running'))
  ),
  array['completed', 'true', 'true'],
  'one that was is, and before its end that frees its station'
);
select is(
  (select seats -> 0 ->> 'released_at' from public.complete_booking(pg_temp.id_of('ended'))),
  null, 'after its end there is nothing to free'
);

-- cafe_cancel_booking -------------------------------------------------------------------------------
select throws_ok(
  format('select public.cafe_cancel_booking(%L, %s)', pg_temp.id_of('soon'), reason),
  'GG011', null, format('%s is no reason for a player', left(reason, 30))
)
from unnest(array['null', '''  ''', '''no''', '''Ring me on 98765 43210''', 'repeat(''x'', 201)']) as reason;
select is(
  (
    select array[status::text, cancel_reason, (closed_at = now())::text, (seats -> 0 ->> 'released_at' is not null)::text]
    from public.cafe_cancel_booking(pg_temp.id_of('soon'), ' The power is out ')
  ),
  array['cancelled', 'The power is out', 'true', 'true'],
  'staff cancel a player''s booking with a reason, which frees its station'
);
select throws_ok(
  format('select public.cafe_cancel_booking(%L, %L)', pg_temp.id_of(name), 'The power is out'), 'GG008', null, why
)
from (values
  ('soon', 'a cancelled booking is not cancelled again'),
  ('running', 'nor is a completed one'),
  ('two days ago', 'nor one that has ended'),
  ('lapsed', 'nor a hold that has expired')
) as t (name, why);
reset role;
select pg_temp.book('checked in', interval '-5 minutes');
update public.bookings set checked_in_at = now() where id = pg_temp.id_of('checked in');
select pg_temp.book('lapsing', interval '7 hours', p_status => 'held');
update public.bookings set hold_expires_at = now() where id = pg_temp.id_of('lapsing');
set local role authenticated;
select throws_ok(
  format('select public.cafe_cancel_booking(%L, %L)', pg_temp.id_of(name), 'The power is out'), 'GG008', null, why
)
from (values
  ('checked in', 'nor one whose squad is at the stations'),
  ('lapsing', 'nor a hold that has lapsed and that nothing has swept yet')
) as t (name, why);
select is(
  (public.cafe_cancel_booking(pg_temp.id_of('held'), 'The power is out')).status::text,
  'cancelled', 'a live hold is cancelled like a booking'
);
select results_eq(
  $$select status::text, cancel_reason
    from public.cafe_cancel_booking((select (block).id from made where name = 'league'), '  ')$$,
  $$values ('cancelled', null::text)$$,
  'a block needs no reason, and a blank one is none'
);
select throws_ok(
  $$select public.cafe_cancel_booking(md5('block')::uuid, 'Rahul 98765 43210')$$,
  'GG011', null, 'but one that is given follows the same rules'
);
select pg_temp.sign_in('4');
select throws_ok(
  format('select public.%s', call), 'GG007', null, format('%s is refused at another cafe', split_part(call, '(', 1))
)
from unnest(array[
  $$extend_counter_block(md5('block')::uuid, 15)$$, $$complete_booking(md5('block')::uuid)$$,
  $$cafe_cancel_booking(md5('block')::uuid)$$
]) as call;

-- operator_cafe_cancellations -----------------------------------------------------------------------
reset role;
select pg_temp.book('called off late', interval '-2 hours', p_status => 'cancelled');
select pg_temp.book('called off long ago', interval '8 hours', p_status => 'cancelled');
update public.bookings
set cancel_reason = 'The power is out',
  closed_at = case when id = pg_temp.id_of('called off late') then now() else now() - interval '25 hours' end
where id in (pg_temp.id_of('called off late'), pg_temp.id_of('called off long ago'));
create function pg_temp.called_off(p_hours integer) returns uuid[]
language sql stable as $$ select array(select id from public.operator_cafe_cancellations(p_hours)) $$;
set local role authenticated;
select pg_temp.sign_in('9');
select is(
  pg_temp.called_off(24), array[pg_temp.id_of('soon'), pg_temp.id_of('held')],
  'the operator sees what a cafe cancelled: not a block, a player''s own, or one that began two hours ago'
);
select is(
  pg_temp.called_off(25),
  array[pg_temp.id_of('soon'), pg_temp.id_of('held'), pg_temp.id_of('called off long ago')],
  'and as far back as asked'
);
select throws_ok(
  format('select * from public.operator_cafe_cancellations(%s)', hours), 'GG011', null, format('%s hours is refused', hours)
)
from unnest(array['0', '169', 'null']) as hours;
reset role;
select results_eq(
  $$select action, actor_role, details::text from public.partner_audit_log
    where actor_id = '33333333-3333-4333-8333-333333333333'
      and subject_id in (
        (select (block).id from made where name = 'walk-in'), (select (block).id from made where name = 'league'),
        md5('soon')::uuid
      )
    order by action, details::text$$,
  $$values
    ('cafe_cancel', 'staff', '{}'), ('cafe_cancel', 'staff', '{}'), ('complete', 'staff', '{}'),
    ('create_block', 'staff', '{"kind": "event", "minutes": 60, "seat_count": 2}'),
    ('create_block', 'staff', '{"kind": "walk_in", "minutes": 90, "seat_count": 1}'),
    ('extend_block', 'staff', '{"minutes": 60}')$$,
  'each of these is audited, without the note or the reason'
);

select * from finish();
rollback;
