-- 009: the counter (docs/spec/03-database.md, Functions > Counter and Operator; ADR 0016, ADR 0017).
-- M3: what the board reads, acknowledging app bookings, and the operator's reads. M4 adds counter
-- blocks, completing and cancelling.
-- Users (9199998000NN, never the persona numbers): 1111... and 2222... are players, 3333... is staff at
-- Pixel Den, 4444... owns Frame Rate, 5555... owns Pixel Den, 9999... is the operator.
-- Seed rows: Pixel Den ...301 / Standard PC ...311; Frame Rate ...302, with its first tier.
begin;
select plan(49);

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
  ('operator_booker_phone', $$select public.operator_booker_phone(md5('soon')::uuid)$$, 'GG010', 'GG010', null);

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

select * from finish();
rollback;
