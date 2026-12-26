-- 013: delete_my_account (docs/spec/03-database.md, Functions > Account; ADR 0011, ADR 0017).
-- Users (9199998000NN, never the persona numbers): 1111... is the player who goes, 2222... another player,
-- 3333... is staff at Pixel Den, 4444... and 5555... own Pixel Den, 6666... registered a number without
-- confirming it.
-- Seed rows: Pixel Den ...301 (live) / Standard PC ...311; Level Up Lounge ...307 (draft).
begin;
select plan(32);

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
  ('66666666-6666-4666-8666-666666666666', '919999800006', null);
insert into public.cafe_members (cafe_id, user_id, role) values
  ('00000000-0000-4000-8000-000000000301', '33333333-3333-4333-8333-333333333333', 'staff'),
  ('00000000-0000-4000-8000-000000000301', '44444444-4444-4444-8444-444444444444', 'owner');

-- Bookings at Pixel Den, one station and one seat each, written as the functions would have left them and
-- by name, so that each case reads.
create function pg_temp.id_of(p_name text) returns uuid
language sql immutable as $$ select md5(p_name)::uuid $$;

create function pg_temp.book(
  p_name text,
  p_station integer,
  p_starts_in interval,
  p_status public.booking_status,
  p_hold_left interval default null,
  p_user_id uuid default '11111111-1111-4111-8111-111111111111'
) returns void
language sql as $$
  insert into public.bookings (
    id, cafe_id, tier_id, user_id, status, starts_at, ends_at, seat_count, hourly_rate_paise, cafe_slug,
    cafe_name, tier_name, tier_kind, total_paise, hold_expires_at
  )
  select
    pg_temp.id_of(p_name), c.id, t.id, p_user_id, p_status, now() + p_starts_in,
    now() + p_starts_in + interval '1 hour', 1, t.hourly_rate_paise, c.slug, c.name, t.name, t.kind,
    t.hourly_rate_paise, now() + p_hold_left
  from public.cafes c
  join public.station_tiers t on t.cafe_id = c.id
  where t.id = '00000000-0000-4000-8000-000000000311';

  insert into public.booking_seats (booking_id, station_id, station_label, during)
  select b.id, s.id, s.label, tstzrange(b.starts_at, b.ends_at, '[)')
  from public.bookings b
  join public.stations s on s.tier_id = b.tier_id
  where b.id = pg_temp.id_of(p_name)
  order by s.label
  offset p_station - 1
  limit 1
$$;

select pg_temp.book('live hold', 1, '1 day', 'held', '5 minutes');
-- A hold lasts ten minutes and may begin five minutes before the start.
select pg_temp.book('hold past its start', 2, '-1 minute', 'held', '4 minutes');
select pg_temp.book('future', 3, '1 day', 'confirmed');
select pg_temp.book('at the desk', 4, '10 minutes', 'confirmed');
select pg_temp.book('playing', 5, '-20 minutes', 'confirmed');
select pg_temp.book('past', 1, '-7 days', 'completed');
select pg_temp.book('someone else''s', 6, '1 day', 'confirmed', null, '22222222-2222-4222-8222-222222222222');
update public.bookings set checked_in_at = now() where id = pg_temp.id_of('at the desk');
update public.bookings
set acknowledged_at = now(), acknowledged_by = '33333333-3333-4333-8333-333333333333'
where id = pg_temp.id_of('future');

insert into public.cafe_invites (cafe_id, phone, role, invited_by, accepted_at, accepted_by) values
  ('00000000-0000-4000-8000-000000000301', '919999800003', 'staff', '44444444-4444-4444-8444-444444444444',
    now(), '33333333-3333-4333-8333-333333333333');
insert into public.cafe_invites (cafe_id, phone, role, invited_by) values
  ('00000000-0000-4000-8000-000000000307', '919999800003', 'staff', '44444444-4444-4444-8444-444444444444'),
  ('00000000-0000-4000-8000-000000000301', '919999800006', 'staff', '44444444-4444-4444-8444-444444444444');
insert into public.partner_audit_log (cafe_id, actor_id, actor_role, action) values
  ('00000000-0000-4000-8000-000000000301', '33333333-3333-4333-8333-333333333333', 'staff', 'pgtap');
insert into public.partner_terms_acceptances (cafe_id, user_id, terms_version) values
  ('00000000-0000-4000-8000-000000000301', '44444444-4444-4444-8444-444444444444', '2026-11-17-pgtap');

-- Who may call it.
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok('select public.delete_my_account()', '42501', null, 'anon cannot call it');
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated"}', true);
select throws_ok('select public.delete_my_account()', 'GG001', null, 'a caller without a user is GG001');

-- A player.
select pg_temp.sign_in('1');
select lives_ok('select public.delete_my_account()', 'a player deletes their account');
select is_empty('select 1 from public.my_booking_details', 'and lists no booking with the token they still have');
select lives_ok('select public.delete_my_account()', 'calling it again changes nothing and is no error');
reset role;

select is_empty(
  $$select 1 from auth.users where id = '11111111-1111-4111-8111-111111111111'$$,
  'the auth user is gone'
);
select is_empty(
  $$select 1 from public.profiles where id = '11111111-1111-4111-8111-111111111111'$$,
  'and the profile with it'
);
select results_eq(
  $$select n.name, b.status::text, bs.released_at is not null, b.closed_at is not null
    from (values (1, 'live hold'), (2, 'hold past its start'), (3, 'future'), (4, 'at the desk'),
      (5, 'playing'), (6, 'past')) as n (no, name)
    join public.bookings b on b.id = pg_temp.id_of(n.name)
    join public.booking_seats bs on bs.booking_id = b.id
    order by n.no$$,
  $$values
    ('live hold', 'cancelled', true, true),
    ('hold past its start', 'cancelled', true, true),
    ('future', 'cancelled', true, true),
    ('at the desk', 'confirmed', false, false),
    ('playing', 'confirmed', false, false),
    ('past', 'completed', false, false)$$,
  'live holds and bookings still to come are cancelled and free their seats; the rest stay as they were'
);
select is(
  (select count(*)::integer from public.bookings
   where user_id is null and source = 'app' and id in (
     select pg_temp.id_of(name)
     from unnest(array['live hold', 'hold past its start', 'future', 'at the desk', 'playing', 'past']) as name)),
  6,
  'all six keep their rows without a user'
);
select is_empty(
  $$select 1 from public.bookings where status = 'cancelled' and (cancel_reason is not null or closed_by is not null)$$,
  'a booking cancelled this way has no reason from a cafe and names nobody'
);
select results_eq(
  $$select user_id, status::text from public.bookings where id = pg_temp.id_of('someone else''s')$$,
  $$values ('22222222-2222-4222-8222-222222222222'::uuid, 'confirmed')$$,
  'another player''s booking is untouched'
);

-- What the cafe sees of it.
set local role authenticated;
select pg_temp.sign_in('3');
select results_eq(
  $$select status::text, cancel_reason
    from public.partner_bookings('00000000-0000-4000-8000-000000000301', now(), now() + interval '2 days')
    where id = pg_temp.id_of('future')$$,
  $$values ('cancelled', null::text)$$,
  'the board still shows the booking, cancelled and with no reason from the cafe'
);
select throws_ok(
  $$select public.cancel_booking(pg_temp.id_of('playing'))$$,
  'GG007', null, 'a booking without a user is nobody''s to cancel as the player'
);

-- The only owner of a cafe.
select pg_temp.sign_in('4');
select throws_ok(
  'select public.delete_my_account()', 'GG013', null, 'the only owner of a cafe is refused'
);
reset role;
select isnt_empty(
  $$select 1 from auth.users where id = '44444444-4444-4444-8444-444444444444'$$,
  'and still has the account'
);
select isnt_empty(
  $$select 1 from public.cafe_members where user_id = '44444444-4444-4444-8444-444444444444' and role = 'owner'$$,
  'and the cafe its owner'
);

-- A member of staff.
set local role authenticated;
select pg_temp.sign_in('3');
select lives_ok('select public.delete_my_account()', 'a member of staff deletes their account');
select throws_ok(
  $$select * from public.partner_bookings('00000000-0000-4000-8000-000000000301', now(), now() + interval '1 day')$$,
  'GG007', null, 'and the token they still have opens no cafe'
);
select is_empty('select * from public.accept_cafe_invites()', 'nor accepts an invitation');
reset role;
select is_empty(
  $$select 1 from public.cafe_members where user_id = '33333333-3333-4333-8333-333333333333'$$,
  'the membership is gone'
);
select is_empty(
  $$select 1 from public.cafe_invites where phone = '919999800003'$$,
  'and so are the invitations to their number, accepted or pending'
);
select results_eq(
  $$select actor_id, actor_role from public.partner_audit_log where action = 'pgtap'$$,
  $$values (null::uuid, 'staff')$$,
  'what they did for the cafe stays in the audit log without them'
);
select results_eq(
  $$select acknowledged_by, acknowledged_at is not null from public.bookings where id = pg_temp.id_of('future')$$,
  $$values (null::uuid, true)$$,
  'and so does a booking they acknowledged'
);

-- An account that never confirmed its number.
set local role authenticated;
select pg_temp.sign_in('6');
select lives_ok('select public.delete_my_account()', 'an account with an unconfirmed number can go');
reset role;
select isnt_empty(
  $$select 1 from public.cafe_invites where phone = '919999800006'$$,
  'but takes no invitation with it, because it never proved the number'
);

-- One of two owners, and then the last.
insert into public.cafe_members (cafe_id, user_id, role)
values ('00000000-0000-4000-8000-000000000301', '55555555-5555-4555-8555-555555555555', 'owner');
set local role authenticated;
select pg_temp.sign_in('4');
select lives_ok('select public.delete_my_account()', 'an owner goes while another owner remains');
select pg_temp.sign_in('5');
select throws_ok(
  'select public.delete_my_account()', 'GG013', null, 'who is then the only one and is refused'
);
reset role;
select results_eq(
  $$select user_id from public.cafe_members
    where cafe_id = '00000000-0000-4000-8000-000000000301' and role = 'owner'$$,
  $$values ('55555555-5555-4555-8555-555555555555'::uuid)$$,
  'the cafe keeps the other owner'
);
select results_eq(
  $$select user_id from public.partner_terms_acceptances where terms_version = '2026-11-17-pgtap'$$,
  $$values (null::uuid)$$,
  'and the record that its terms were accepted, without who'
);
select isnt_empty(
  $$select 1 from public.cafe_invites where phone = '919999800006' and invited_by is null$$,
  'and the invitations the owner sent'
);

-- The number again.
insert into auth.users (id, phone, phone_confirmed_at)
values ('77777777-7777-4777-8777-777777777777', '919999800001', now());
select isnt_empty(
  $$select 1 from public.profiles where id = '77777777-7777-4777-8777-777777777777' and phone = '919999800001'$$,
  'the same number signs up afresh'
);
set local role authenticated;
select pg_temp.sign_in('7');
select is_empty('select 1 from public.my_booking_details', 'and has none of the earlier bookings');
reset role;

select * from finish();
rollback;
