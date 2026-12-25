-- 004: confirm_booking, cancel_booking and expire_holds (docs/spec/03-database.md, Functions).
-- Users: 1111... (player), 2222... (another player), 3333... (owner of Pixel Den).
-- Seed rows: Pixel Den ...301 / Standard PC ...311; Overclock Lounge ...304 / VR Bay ...342
-- (2 stations).
begin;
select plan(30);

create function pg_temp.ist_tomorrow(p_time time) returns timestamptz
language sql stable as $$
  select (((now() at time zone 'Asia/Kolkata')::date + 1) + p_time) at time zone 'Asia/Kolkata'
$$;

insert into auth.users (id, phone) values
  ('11111111-1111-4111-8111-111111111111', '919999900001'),
  ('22222222-2222-4222-8222-222222222222', '919999900002'),
  ('33333333-3333-4333-8333-333333333333', '919999900003');

insert into public.cafe_members (cafe_id, user_id, role)
values ('00000000-0000-4000-8000-000000000301', '33333333-3333-4333-8333-333333333333', 'owner');

set local role authenticated;

-- no sub claim
select set_config('request.jwt.claims', '{"role":"authenticated"}', true);
select throws_ok(
  $$select public.confirm_booking('00000000-0000-4000-8000-000000000000')$$,
  'GG001', null, 'confirm requires a signed-in user'
);
select throws_ok(
  $$select public.cancel_booking('00000000-0000-4000-8000-000000000000')$$,
  'GG001', null, 'cancel requires a signed-in user'
);

-- user 1 holds two seats
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
create temp table hold1 as
select * from public.create_booking(
  '00000000-0000-4000-8000-000000000301', '00000000-0000-4000-8000-000000000311',
  pg_temp.ist_tomorrow('12:00'), 60, 1
);

select throws_ok(
  $$select public.confirm_booking('00000000-0000-4000-8000-000000000000')$$,
  'GG007', null, 'confirming an unknown booking is GG007'
);

-- user 2 cannot confirm it
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);
select throws_ok(
  $$select public.confirm_booking((select id from hold1))$$,
  'GG007', null, 'another user cannot confirm the hold'
);

-- the owner can
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
create temp table confirmed1 as select * from public.confirm_booking((select id from hold1));
select is((select status::text from confirmed1), 'confirmed', 'the owner confirms the hold');
select ok((select hold_expires_at is null from confirmed1), 'a confirmed booking has no hold expiry');
select throws_ok(
  $$select public.confirm_booking((select id from hold1))$$,
  'GG008', null, 'confirming twice is GG008'
);
select is(
  (select status::text from public.cancel_booking((select id from hold1))),
  'cancelled',
  'the owner cancels a confirmed booking'
);

-- expire_holds(): the only lapsed hold at this point
create temp table hold_sweep as
select * from public.create_booking(
  '00000000-0000-4000-8000-000000000301', '00000000-0000-4000-8000-000000000311',
  pg_temp.ist_tomorrow('18:00'), 60, 2
);
reset role;
update public.bookings set hold_expires_at = now() - interval '1 minute' where id = (select id from hold_sweep);
select is(public.expire_holds(), 1, 'expire_holds() expires the one lapsed hold and returns 1');
select is(
  (select status::text from public.bookings where id = (select id from hold_sweep)),
  'expired',
  'the lapsed hold is expired'
);
select is(
  (select count(*)::integer from public.booking_seats
   where booking_id = (select id from hold_sweep) and released_at is null),
  0,
  'its seats are released'
);
select is(public.expire_holds(), 0, 'a second sweep finds nothing');

-- a lapsed hold cannot be confirmed
set local role authenticated;
create temp table hold2 as
select * from public.create_booking(
  '00000000-0000-4000-8000-000000000301', '00000000-0000-4000-8000-000000000311',
  pg_temp.ist_tomorrow('14:00'), 60, 1
);
reset role;
update public.bookings set hold_expires_at = now() - interval '1 minute' where id = (select id from hold2);
set local role authenticated;
select throws_ok(
  $$select public.confirm_booking((select id from hold2))$$,
  'GG008', null, 'a lapsed hold cannot be confirmed'
);

-- cancel releases seats: the VR bay has two stations
create temp table hold3 as
select * from public.create_booking(
  '00000000-0000-4000-8000-000000000304', '00000000-0000-4000-8000-000000000342',
  pg_temp.ist_tomorrow('12:00'), 60, 2
);
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);
select throws_ok(
  $$select public.create_booking('00000000-0000-4000-8000-000000000304', '00000000-0000-4000-8000-000000000342',
                                 pg_temp.ist_tomorrow('12:00'), 60, 1)$$,
  'GG004', null, 'the VR bay is full while the hold stands'
);
select throws_ok(
  $$select public.cancel_booking((select id from hold3))$$,
  'GG007', null, 'an unrelated user cannot cancel it'
);
-- user 3 is a member of Pixel Den, not of Overclock Lounge
select set_config('request.jwt.claims', '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated"}', true);
select throws_ok(
  $$select public.cancel_booking((select id from hold3))$$,
  'GG007', null, 'a member of another cafe cannot cancel it'
);

select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
create temp table cancelled3 as select * from public.cancel_booking((select id from hold3));
select is((select status::text from cancelled3), 'cancelled', 'the owner cancels the hold');
select is(
  (select count(*)::integer from jsonb_array_elements((select seats from cancelled3)) as e
   where e ->> 'released_at' is null),
  0,
  'cancel releases every seat'
);
select throws_ok(
  $$select public.cancel_booking((select id from hold3))$$,
  'GG008', null, 'cancelling a cancelled booking is GG008'
);

select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);
select lives_ok(
  $$select public.create_booking('00000000-0000-4000-8000-000000000304', '00000000-0000-4000-8000-000000000342',
                                 pg_temp.ist_tomorrow('12:00'), 60, 2)$$,
  'the slot is bookable again after the cancel'
);

-- a cancellation records when and by whom
reset role;
select results_eq(
  $$select closed_at, closed_by from public.bookings where id = (select id from hold3)$$,
  $$select now(), '11111111-1111-4111-8111-111111111111'::uuid$$,
  'cancel sets closed_at and closed_by'
);
set local role authenticated;

-- a member of the booking's own cafe has no power in the player's functions (ADR 0017)
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
create temp table hold4 as
select * from public.create_booking(
  '00000000-0000-4000-8000-000000000301', '00000000-0000-4000-8000-000000000311',
  pg_temp.ist_tomorrow('16:00'), 60, 1
);
create temp table confirmed4 as select * from public.confirm_booking((select id from hold4));
select set_config('request.jwt.claims', '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated"}', true);
select throws_ok(
  $$select public.cancel_booking((select id from hold4))$$,
  'GG007', null, 'a member of the cafe cannot cancel a player''s booking there'
);

-- the booker cancels until the start, not from it, and not once the squad is checked in
reset role;
update public.bookings set starts_at = now(), ends_at = now() + interval '1 hour' where id = (select id from hold4);
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
select throws_ok(
  $$select public.cancel_booking((select id from hold4))$$,
  'GG008', null, 'the booker cannot cancel from the start'
);
reset role;
update public.bookings
set starts_at = now() + interval '1 minute', checked_in_at = now()
where id = (select id from hold4);
set local role authenticated;
select throws_ok(
  $$select public.cancel_booking((select id from hold4))$$,
  'GG008', null, 'the booker cannot cancel a checked-in booking'
);
reset role;
update public.bookings set checked_in_at = null where id = (select id from hold4);
set local role authenticated;
select is(
  (select status::text from public.cancel_booking((select id from hold4))),
  'cancelled',
  'the booker still cancels a minute before the start'
);

-- A counter block belongs to nobody, so nobody can confirm or cancel it here, whoever holds its id. Its
-- user_id is null: a test with `<>` would be null and let every caller through.
reset role;
create temp table block as
with inserted as (
  insert into public.bookings (
    cafe_id, tier_id, status, starts_at, ends_at, seat_count, hourly_rate_paise, cafe_slug, cafe_name,
    tier_name, tier_kind, total_paise, source, block_kind
  ) values (
    '00000000-0000-4000-8000-000000000301', '00000000-0000-4000-8000-000000000311', 'confirmed',
    pg_temp.ist_tomorrow('20:00'), pg_temp.ist_tomorrow('21:00'), 1, 0, 'pixel-den-koramangala', 'Pixel Den',
    'Standard PC', 'pc', 0, 'counter', 'walk_in'
  )
  returning id, starts_at, ends_at
)
select * from inserted;
insert into public.booking_seats (booking_id, station_id, station_label, during)
select id, '00000000-0000-4000-8000-000000031112', 'STD-12', tstzrange(starts_at, ends_at, '[)') from block;
grant select on block to authenticated;
set local role authenticated;

select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);
select throws_ok(
  $$select public.cancel_booking((select id from block))$$,
  'GG007', null, 'a stranger cannot cancel a counter block'
);
select throws_ok(
  $$select public.confirm_booking((select id from block))$$,
  'GG007', null, 'nor confirm one'
);
select set_config('request.jwt.claims', '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated"}', true);
select throws_ok(
  $$select public.cancel_booking((select id from block))$$,
  'GG007', null, 'the cafe''s own people cannot cancel a counter block here either'
);
select throws_ok(
  $$select public.confirm_booking((select id from block))$$,
  'GG007', null, 'nor confirm one'
);
reset role;
select results_eq(
  $$select b.status::text, s.released_at
    from public.bookings b join public.booking_seats s on s.booking_id = b.id
    where b.id = (select id from block)$$,
  $$values ('confirmed'::text, null::timestamptz)$$,
  'the block stays confirmed and its seat unreleased'
);

select * from finish();
rollback;
