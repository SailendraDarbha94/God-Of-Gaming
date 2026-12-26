-- 001: the schema exists as docs/spec/03-database.md describes it.
begin;
select plan(215);

-- Enums
select has_enum('public', 'station_kind', 'enum station_kind exists');
select has_enum('public', 'cafe_status', 'enum cafe_status exists');
select has_enum('public', 'booking_status', 'enum booking_status exists');
select has_enum('public', 'booking_source', 'enum booking_source exists');
select has_enum('public', 'cafe_member_role', 'enum cafe_member_role exists');
select has_enum('public', 'booking_block_kind', 'enum booking_block_kind exists');

-- Tables (19)
select has_table('public', t, format('table %s exists', t))
from unnest(array[
  'cities', 'areas', 'cafes', 'cafe_images', 'cafe_hours', 'station_tiers', 'stations',
  'games', 'cafe_games', 'promotions', 'profiles', 'cafe_members', 'bookings', 'booking_seats',
  'platform_operators', 'cafe_invites', 'partner_terms_acceptances', 'cafe_closures', 'partner_audit_log'
]) as t;

-- Views
select has_view('public', 'cafe_cards', 'view cafe_cards exists');
select has_view('public', 'booking_details', 'view booking_details exists');
select has_view('public', 'my_booking_details', 'view my_booking_details exists');
select has_view('public', 'partner_booking_details', 'view partner_booking_details exists');

-- A cafe sees its bookings without the player (ADR 0017): no user id, no actor ids.
select columns_are(
  'public', 'partner_booking_details',
  array[
    'id', 'cafe_id', 'cafe_name', 'tier_id', 'tier_name', 'tier_kind', 'source', 'block_kind', 'note',
    'status', 'starts_at', 'ends_at', 'seat_count', 'hourly_rate_paise', 'total_paise', 'hold_expires_at',
    'created_at', 'acknowledged_at', 'checked_in_at', 'closed_at', 'cancel_reason',
    'no_show_grace_minutes', 'seats', 'player_count'
  ],
  'partner_booking_details has the counter''s columns and nothing that says who the player is'
);

-- Every view in public is security_invoker, so its readers' policies apply. `create or replace view`
-- replaces a view's options with its own, so a replacement that forgets `with (security_invoker =
-- true)` would read the tables as the view's owner and fail here.
select is_empty(
  $$select c.oid::regclass::text
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind = 'v'
      and not coalesce(c.reloptions @> array['security_invoker=true'], false)$$,
  'every view in public is security_invoker'
);

-- Extensions
select ok(
  exists (select 1 from pg_extension where extname = 'btree_gist'),
  'btree_gist is installed'
);
select ok(
  not exists (select 1 from pg_available_extensions where name = 'pg_cron')
  or exists (select 1 from pg_extension where extname = 'pg_cron'),
  'pg_cron is installed when the server offers it'
);

-- RLS on every table in public
select is_empty(
  $$select tablename from pg_tables where schemaname = 'public' and not rowsecurity$$,
  'row level security is enabled on every table in public'
);

-- The exclusion constraint
select ok(
  exists (
    select 1
    from pg_constraint
    where conrelid = 'public.booking_seats'::regclass and contype = 'x'
  ),
  'booking_seats has an exclusion constraint'
);

-- Overnight hours must close at or before the opening time
delete from public.cafe_hours
where cafe_id = '00000000-0000-4000-8000-000000000301' and weekday = 0;
select throws_ok(
  $$insert into public.cafe_hours (cafe_id, weekday, opens_at, closes_at, is_overnight)
    values ('00000000-0000-4000-8000-000000000301', 0, '10:00', '23:00', true)$$,
  '23514',
  null,
  'an overnight row that closes after it opens is rejected'
);

-- Profiles are created by the auth.users trigger
select has_trigger('auth', 'users', 'on_auth_user_created', 'on_auth_user_created trigger exists');
-- and a password set before the phone was confirmed is cleared by another (ADR 0018)
select has_trigger('auth', 'users', 'on_auth_phone_confirmed', 'on_auth_phone_confirmed trigger exists');

-- Function privileges, the whole matrix (127): Supabase grants every new public function to anon
-- and authenticated by default, so a migration that forgets the revoke would otherwise pass CI.
select ok(
  has_function_privilege(r, f, 'execute') = expected,
  format('%s %s execute on %s', r, case when expected then 'can' else 'cannot' end, f)
)
from (values
  ('anon',          'public.expire_holds()',                                              false),
  ('authenticated', 'public.expire_holds()',                                              false),
  ('anon',          'public.create_booking(uuid, uuid, timestamptz, integer, integer, integer)',    false),
  ('authenticated', 'public.create_booking(uuid, uuid, timestamptz, integer, integer, integer)',    true),
  ('anon',          'public.confirm_booking(uuid)',                                       false),
  ('authenticated', 'public.confirm_booking(uuid)',                                       true),
  ('anon',          'public.cancel_booking(uuid)',                                        false),
  ('authenticated', 'public.cancel_booking(uuid)',                                        true),
  ('anon',          'public.get_availability(uuid, date, integer, integer)',               true),
  ('authenticated', 'public.get_availability(uuid, date, integer, integer)',               true),
  ('public',        'public.get_availability(uuid, date, integer, integer)',               false),
  ('anon',          'public.cafe_open_window(uuid, date)',                                false),
  ('authenticated', 'public.cafe_open_window(uuid, date)',                                false),
  ('anon',          'public.cafe_is_open_during(uuid, timestamptz, timestamptz)',         false),
  ('authenticated', 'public.cafe_is_open_during(uuid, timestamptz, timestamptz)',         false),
  ('anon',          'public.handle_new_user()',                                           false),
  ('authenticated', 'public.handle_new_user()',                                           false),
  ('anon',          'public.set_updated_at()',                                            false),
  ('authenticated', 'public.set_updated_at()',                                            false),
  ('anon',          'public.clear_unproven_password()',                                   false),
  ('authenticated', 'public.clear_unproven_password()',                                   false),
  ('anon',          'public.has_phone_number(text)',                                      false),
  ('authenticated', 'public.has_phone_number(text)',                                      false),
  ('anon',          'public.is_otp_session()',                                            false),
  ('authenticated', 'public.is_otp_session()',                                            false),
  ('anon',          'public.is_platform_operator()',                                      false),
  ('authenticated', 'public.is_platform_operator()',                                      true),
  ('anon',          'public.cafe_role(uuid)',                                             false),
  ('authenticated', 'public.cafe_role(uuid)',                                             false),
  ('anon',          'public.require_cafe_role(uuid, text[])',                             false),
  ('authenticated', 'public.require_cafe_role(uuid, text[])',                             false),
  ('anon',          'public.partner_audit(uuid, text, text, uuid, jsonb)',                false),
  ('authenticated', 'public.partner_audit(uuid, text, text, uuid, jsonb)',                false),
  ('anon',          'public.accept_cafe_invites()',                                       false),
  ('authenticated', 'public.accept_cafe_invites()',                                       true),
  ('anon',          'public.partner_cafes()',                                             false),
  ('authenticated', 'public.partner_cafes()',                                             true),
  ('anon',          'public.partner_cafe(uuid)',                                          false),
  ('authenticated', 'public.partner_cafe(uuid)',                                          true),
  ('anon',          'public.partner_cafe_members(uuid)', false),
  ('authenticated', 'public.partner_cafe_members(uuid)', true),
  ('anon',          'public.partner_cafe_invites(uuid)', false),
  ('authenticated', 'public.partner_cafe_invites(uuid)', true),
  ('anon',          'public.invite_cafe_member(uuid, text, public.cafe_member_role)', false),
  ('authenticated', 'public.invite_cafe_member(uuid, text, public.cafe_member_role)', true),
  ('anon',          'public.revoke_cafe_invite(uuid)', false),
  ('authenticated', 'public.revoke_cafe_invite(uuid)', true),
  ('anon',          'public.remove_cafe_member(uuid, uuid)', false),
  ('authenticated', 'public.remove_cafe_member(uuid, uuid)', true),
  ('anon',          'public.set_cafe_member_role(uuid, uuid, public.cafe_member_role)', false),
  ('authenticated', 'public.set_cafe_member_role(uuid, uuid, public.cafe_member_role)', true),
  ('anon',          'public.check_cafe_basics(text, uuid, text, double precision, double precision)', false),
  ('authenticated', 'public.check_cafe_basics(text, uuid, text, double precision, double precision)', false),
  ('anon',          'public.operator_create_cafe(text, text, uuid, text, double precision, double precision)', false),
  ('authenticated', 'public.operator_create_cafe(text, text, uuid, text, double precision, double precision)', true),
  ('anon',          'public.operator_set_cafe_slug(uuid, text)', false),
  ('authenticated', 'public.operator_set_cafe_slug(uuid, text)', true),
  ('anon',          'public.update_cafe_details(uuid, text, uuid, text, double precision, double precision, text, text[], text, text)', false),
  ('authenticated', 'public.update_cafe_details(uuid, text, uuid, text, double precision, double precision, text, text[], text, text)', true),
  ('anon',          'public.save_station_tier(uuid, public.station_kind, text, integer, integer[], jsonb, smallint, uuid, text)', false),
  ('authenticated', 'public.save_station_tier(uuid, public.station_kind, text, integer, integer[], jsonb, smallint, uuid, text)', true),
  ('anon',          'public.delete_station_tier(uuid)', false),
  ('authenticated', 'public.delete_station_tier(uuid)', true),
  ('anon',          'public.add_stations(uuid, text[])', false),
  ('authenticated', 'public.add_stations(uuid, text[])', true),
  ('anon',          'public.update_station(uuid, text, boolean)', false),
  ('authenticated', 'public.update_station(uuid, text, boolean)', true),
  ('anon',          'public.delete_station(uuid)', false),
  ('authenticated', 'public.delete_station(uuid)', true),
  ('anon',          'public.set_cafe_hours(uuid, jsonb)', false),
  ('authenticated', 'public.set_cafe_hours(uuid, jsonb)', true),
  ('anon',          'public.set_cafe_games(uuid, uuid[])', false),
  ('authenticated', 'public.set_cafe_games(uuid, uuid[])', true),
  ('anon',          'public.accept_partner_terms(uuid, text)', false),
  ('authenticated', 'public.accept_partner_terms(uuid, text)', true),
  ('anon',          'public.set_cafe_status(uuid, public.cafe_status)', false),
  ('authenticated', 'public.set_cafe_status(uuid, public.cafe_status)', true),
  ('anon',          'public.partner_bookings(uuid, timestamptz, timestamptz)', false),
  ('authenticated', 'public.partner_bookings(uuid, timestamptz, timestamptz)', true),
  ('anon',          'public.acknowledge_bookings(uuid, uuid[])', false),
  ('authenticated', 'public.acknowledge_bookings(uuid, uuid[])', true),
  ('anon',          'public.operator_unacknowledged_bookings(integer)', false),
  ('authenticated', 'public.operator_unacknowledged_bookings(integer)', true),
  ('anon',          'public.operator_booker_phone(uuid)', false),
  ('authenticated', 'public.operator_booker_phone(uuid)', true),
  ('anon',          'public.set_app_bookings(uuid, boolean)', false),
  ('authenticated', 'public.set_app_bookings(uuid, boolean)', true),
  ('anon',          'public.operator_approve_app_bookings(uuid, boolean)', false),
  ('authenticated', 'public.operator_approve_app_bookings(uuid, boolean)', true),
  ('anon',          'public.operator_suspend_cafe(uuid, boolean)', false),
  ('authenticated', 'public.operator_suspend_cafe(uuid, boolean)', true),
  ('anon',          'public.set_app_booking_rules(uuid, integer, integer)', false),
  ('authenticated', 'public.set_app_booking_rules(uuid, integer, integer)', true),
  ('anon',          'public.set_station_active(uuid, boolean)', false),
  ('authenticated', 'public.set_station_active(uuid, boolean)', true),
  ('anon',          'public.add_cafe_closure(uuid, timestamptz, timestamptz, text)', false),
  ('authenticated', 'public.add_cafe_closure(uuid, timestamptz, timestamptz, text)', true),
  ('anon',          'public.remove_cafe_closure(uuid)', false),
  ('authenticated', 'public.remove_cafe_closure(uuid)', true),
  ('anon',          'public.create_counter_block(uuid, uuid, integer, public.booking_block_kind, uuid[], integer, timestamptz, text)', false),
  ('authenticated', 'public.create_counter_block(uuid, uuid, integer, public.booking_block_kind, uuid[], integer, timestamptz, text)', true),
  ('anon',          'public.extend_counter_block(uuid, integer)', false),
  ('authenticated', 'public.extend_counter_block(uuid, integer)', true),
  ('anon',          'public.complete_booking(uuid)', false),
  ('authenticated', 'public.complete_booking(uuid)', true),
  ('anon',          'public.cafe_cancel_booking(uuid, text)', false),
  ('authenticated', 'public.cafe_cancel_booking(uuid, text)', true),
  ('anon',          'public.operator_cafe_cancellations(integer)', false),
  ('authenticated', 'public.operator_cafe_cancellations(integer)', true),
  ('anon',          'public.check_in_booking(uuid)', false),
  ('authenticated', 'public.check_in_booking(uuid)', true),
  ('anon',          'public.mark_no_show(uuid)', false),
  ('authenticated', 'public.mark_no_show(uuid)', true),
  ('anon',          'public.move_booking_seat(uuid, uuid, uuid)', false),
  ('authenticated', 'public.move_booking_seat(uuid, uuid, uuid)', true),
  ('anon',          'public.can_write_cafe_image(text)', false),
  ('authenticated', 'public.can_write_cafe_image(text)', true),
  ('anon',          'public.add_cafe_image(uuid, text, text)', false),
  ('authenticated', 'public.add_cafe_image(uuid, text, text)', true),
  ('anon',          'public.remove_cafe_image(uuid)', false),
  ('authenticated', 'public.remove_cafe_image(uuid)', true),
  ('anon',          'public.reorder_cafe_images(uuid, uuid[])', false),
  ('authenticated', 'public.reorder_cafe_images(uuid, uuid[])', true),
  ('anon',          'public.settle_finished_bookings()', false),
  ('authenticated', 'public.settle_finished_bookings()', false),
  ('anon',          'public.delete_my_account()', false),
  ('authenticated', 'public.delete_my_account()', true)
) as t(r, f, expected);

-- Table privileges (4): clients write booking rows only through the functions, and RLS never
-- applies to TRUNCATE, so the write privileges themselves are revoked (migration 122800).
select ok(
  not has_table_privilege('authenticated', 'public.bookings', 'truncate'),
  'authenticated cannot truncate bookings'
);
select ok(
  not has_table_privilege('authenticated', 'public.bookings', 'update'),
  'authenticated cannot update bookings directly'
);
select ok(
  not has_table_privilege('anon', 'public.profiles', 'update'),
  'anon cannot update profiles'
);
select ok(
  has_column_privilege('authenticated', 'public.profiles', 'display_name', 'update'),
  'authenticated keeps the column grant on profiles.display_name'
);

-- Schema-wide (docs/spec/03-database.md, Row Level Security). Supabase's default privileges grant ALL
-- on every new table, view and function in public to anon and authenticated, so a migration that
-- forgets its revoke fails one of these. Column grants such as profiles.display_name are not table
-- privileges and pass.
select is_empty(
  $$select format('%s can %s %s', r.rolname, p.privilege, c.oid::regclass)
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    cross join (values ('anon'), ('authenticated')) as r(rolname)
    cross join (values ('insert'), ('update'), ('delete'), ('truncate')) as p(privilege)
    where n.nspname = 'public'
      and c.relkind in ('r', 'v', 'p')
      and has_table_privilege(r.rolname, c.oid, p.privilege)$$,
  'no table or view in public grants insert, update, delete or truncate to anon or authenticated'
);

-- The functions each client role can execute, extension members left out, as of this milestone
-- (docs/spec/iteration-2/03-database.md, Grants). A new function is added here with its grant.
select is(
  array(
    select p.oid::regprocedure::text
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and has_function_privilege('anon', p.oid, 'execute')
      and not exists (
        select 1
        from pg_depend d
        where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e'
      )
    order by p.oid::regprocedure::text collate "C"
  ),
  array['get_availability(uuid,date,integer,integer)'],
  'anon can execute get_availability and no other function in public'
);
select is(
  array(
    select p.oid::regprocedure::text
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and has_function_privilege('authenticated', p.oid, 'execute')
      and not exists (
        select 1
        from pg_depend d
        where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e'
      )
    order by p.oid::regprocedure::text collate "C"
  ),
  array[
    'accept_cafe_invites()',
    'accept_partner_terms(uuid,text)',
    'acknowledge_bookings(uuid,uuid[])',
    'add_cafe_closure(uuid,timestamp with time zone,timestamp with time zone,text)',
    'add_cafe_image(uuid,text,text)',
    'add_stations(uuid,text[])',
    'cafe_cancel_booking(uuid,text)',
    'can_write_cafe_image(text)',
    'cancel_booking(uuid)',
    'check_in_booking(uuid)',
    'complete_booking(uuid)',
    'confirm_booking(uuid)',
    'create_booking(uuid,uuid,timestamp with time zone,integer,integer,integer)',
    'create_counter_block(uuid,uuid,integer,booking_block_kind,uuid[],integer,timestamp with time zone,text)',
    'delete_my_account()',
    'delete_station(uuid)',
    'delete_station_tier(uuid)',
    'extend_counter_block(uuid,integer)',
    'get_availability(uuid,date,integer,integer)',
    'invite_cafe_member(uuid,text,cafe_member_role)',
    'is_platform_operator()',
    'mark_no_show(uuid)',
    'move_booking_seat(uuid,uuid,uuid)',
    'operator_approve_app_bookings(uuid,boolean)',
    'operator_booker_phone(uuid)',
    'operator_cafe_cancellations(integer)',
    'operator_create_cafe(text,text,uuid,text,double precision,double precision)',
    'operator_set_cafe_slug(uuid,text)',
    'operator_suspend_cafe(uuid,boolean)',
    'operator_unacknowledged_bookings(integer)',
    'partner_bookings(uuid,timestamp with time zone,timestamp with time zone)',
    'partner_cafe(uuid)',
    'partner_cafe_invites(uuid)',
    'partner_cafe_members(uuid)',
    'partner_cafes()',
    'remove_cafe_closure(uuid)',
    'remove_cafe_image(uuid)',
    'remove_cafe_member(uuid,uuid)',
    'reorder_cafe_images(uuid,uuid[])',
    'revoke_cafe_invite(uuid)',
    'save_station_tier(uuid,station_kind,text,integer,integer[],jsonb,smallint,uuid,text)',
    'set_app_booking_rules(uuid,integer,integer)',
    'set_app_bookings(uuid,boolean)',
    'set_cafe_games(uuid,uuid[])',
    'set_cafe_hours(uuid,jsonb)',
    'set_cafe_member_role(uuid,uuid,cafe_member_role)',
    'set_cafe_status(uuid,cafe_status)',
    'set_station_active(uuid,boolean)',
    'update_cafe_details(uuid,text,uuid,text,double precision,double precision,text,text[],text,text)',
    'update_station(uuid,text,boolean)'
  ],
  'authenticated can execute the booking and partner functions and no other function in public'
);

-- The checks of iteration 2's M1 (docs/spec/03-database.md, Tables), as the table owner. Pixel Den is
-- ...301 and its Standard PC tier ...311.

select throws_ok(
  format('update public.station_tiers set specs = %L where id = %L', specs, '00000000-0000-4000-8000-000000000311'),
  '23514', null, format('specs %s is refused', specs)
)
from unnest(array['{"gpu": 4060}', '{"gpu": ["RTX 4060"]}', '{"gpu": {"name": "RTX 4060"}}', '["RTX 4060"]', '"RTX 4060"']) as specs;
select lives_ok(
  $$update public.station_tiers set specs = '{"gpu": "RTX 4060", "room": "Closed room"}'
    where id = '00000000-0000-4000-8000-000000000311'$$,
  'flat specs with string values are accepted'
);

-- Group rates (ADR 0019). PS5 Lounge ...313 is at 15000 paise for one player.
select throws_ok(
  format('update public.station_tiers set group_rates_paise = %L where id = %L', rates, tier_id),
  '23514', null, format('group rates %s are refused: %s', rates, why)
)
from (values
  ('{27000}', '00000000-0000-4000-8000-000000000311', 'players do not share a PC'),
  ('{14999}', '00000000-0000-4000-8000-000000000313', 'two players would cost less than one'),
  ('{27000,26999}', '00000000-0000-4000-8000-000000000313', 'three would cost less than two'),
  ('{27000,37500,37499}', '00000000-0000-4000-8000-000000000313', 'four would cost less than three'),
  ('{27000,37500,48000,60000}', '00000000-0000-4000-8000-000000000313', 'a fifth player'),
  ('{27000,null,48000}', '00000000-0000-4000-8000-000000000313', 'a gap'),
  ('{{27000,37500}}', '00000000-0000-4000-8000-000000000313', 'a list of lists'),
  ('[0:1]={27000,37500}', '00000000-0000-4000-8000-000000000313', 'a list that does not count from one')
) as t (rates, tier_id, why);
select throws_ok(
  $$update public.station_tiers set hourly_rate_paise = 27001 where id = '00000000-0000-4000-8000-000000000313'$$,
  '23514', null, 'the price for one player may not rise above that for two'
);
select lives_ok(
  $$update public.station_tiers set group_rates_paise = '{15000}' where id = '00000000-0000-4000-8000-000000000313'$$,
  'two players may cost as much as one'
);

select throws_ok(
  format('update public.cafes set %s where id = %L', change, '00000000-0000-4000-8000-000000000301'),
  '23514', null, format('cafes: %s is refused', change)
)
from unnest(array[
  'app_notice_minutes = 0', 'app_notice_minutes = 45', 'app_notice_minutes = 1470',
  'no_show_grace_minutes = 4', 'no_show_grace_minutes = 61'
]) as change;

select throws_ok(
  $$insert into public.platform_operators (phone) values ('+919999800001')$$,
  '23514', null, 'an operator''s number is stored as digits only'
);

insert into public.cafe_invites (cafe_id, phone, role)
values ('00000000-0000-4000-8000-000000000301', '919999800001', 'staff');
select throws_ok(
  $$insert into public.cafe_invites (cafe_id, phone, role)
    values ('00000000-0000-4000-8000-000000000301', '919999800001', 'owner')$$,
  '23505', null, 'a cafe has one pending invite per number'
);
select throws_ok(
  $$insert into public.cafe_invites (cafe_id, phone, role)
    values ('00000000-0000-4000-8000-000000000301', '14155550100', 'staff')$$,
  '23514', null, 'an invite needs an Indian mobile number'
);
select throws_ok(
  $$update public.cafe_invites set accepted_at = now(), revoked_at = now() where phone = '919999800001'$$,
  '23514', null, 'an invite is accepted or revoked, not both'
);

select throws_ok(
  $$insert into public.partner_terms_acceptances (cafe_id, terms_version)
    values ('00000000-0000-4000-8000-000000000301', 'v1')$$,
  '23514', null, 'a terms version starts with its date'
);

select throws_ok(
  format('insert into public.cafe_closures (cafe_id, during) values (%L, %s)', '00000000-0000-4000-8000-000000000301', during),
  '23514', null, format('closure %s is refused', during)
)
from unnest(array[
  $r$'empty'$r$,
  $r$tstzrange(now(), null)$r$,
  $r$tstzrange(null, now())$r$,
  $r$tstzrange(now(), 'infinity')$r$,
  $r$tstzrange(now(), now() + interval '14 days 1 minute')$r$
]) as during;
select throws_ok(
  $$insert into public.cafe_closures (cafe_id, during, note)
    values ('00000000-0000-4000-8000-000000000301', tstzrange(now(), now() + interval '1 day'), 'Call 99998 00001')$$,
  '23514', null, 'a closure''s note may not hold a phone number'
);
select lives_ok(
  $$insert into public.cafe_closures (cafe_id, during, note)
    values ('00000000-0000-4000-8000-000000000301', tstzrange(now(), now() + interval '14 days'), 'Repainting')$$,
  'a closure of 14 days is accepted'
);

-- Bookings: a counter block has no player and no price, and only a block may exceed ten seats.
create function pg_temp.insert_booking(
  p_source public.booking_source,
  p_user_id uuid,
  p_block_kind public.booking_block_kind,
  p_seat_count integer,
  p_rate_paise integer default 0,
  p_note text default null,
  p_cancel_reason text default null
) returns void
language sql as $$
  insert into public.bookings (
    cafe_id, tier_id, user_id, status, starts_at, ends_at, seat_count, hourly_rate_paise, cafe_slug,
    cafe_name, tier_name, tier_kind, total_paise, source, block_kind, note, cancel_reason
  ) values (
    '00000000-0000-4000-8000-000000000301', '00000000-0000-4000-8000-000000000311', p_user_id, 'confirmed',
    now() + interval '1 day', now() + interval '1 day 1 hour', p_seat_count, p_rate_paise,
    'pixel-den-koramangala', 'Pixel Den', 'Standard PC', 'pc', p_rate_paise * p_seat_count, p_source,
    p_block_kind, p_note, p_cancel_reason
  )
$$;
insert into auth.users (id, phone, phone_confirmed_at)
values ('11111111-1111-4111-8111-111111111111', '919999800001', now());

select lives_ok(
  $$select pg_temp.insert_booking('counter', null, 'event', 50, p_note => 'Birthday, 7-9 pm')$$,
  'a counter block of 50 seats is accepted'
);
select throws_ok(sql, '23514', null, what)
from (values
  ($$select pg_temp.insert_booking('counter', null, 'event', 51)$$, 'a counter block of 51 seats is refused'),
  ($$select pg_temp.insert_booking('counter', '11111111-1111-4111-8111-111111111111', 'walk_in', 1)$$,
   'a counter block belongs to no player'),
  ($$select pg_temp.insert_booking('counter', null, null, 1)$$, 'a counter block states its kind'),
  ($$select pg_temp.insert_booking('counter', null, 'walk_in', 1, 8000)$$, 'a counter block carries no amount'),
  ($$select pg_temp.insert_booking('counter', null, 'phone', 1, p_note => 'Rahul 99998 00001')$$,
   'a block''s note may not hold a phone number'),
  ($$select pg_temp.insert_booking('app', '11111111-1111-4111-8111-111111111111', 'walk_in', 1, 8000)$$,
   'an app booking has no block kind'),
  ($$select pg_temp.insert_booking('app', '11111111-1111-4111-8111-111111111111', null, 11, 8000)$$,
   'an app booking keeps the limit of ten seats'),
  ($$select pg_temp.insert_booking('app', '11111111-1111-4111-8111-111111111111', null, 1, 8000, p_cancel_reason => 'no')$$,
   'a cancellation reason has at least three characters'),
  ($$select pg_temp.insert_booking('app', '11111111-1111-4111-8111-111111111111', null, 1, 8000, p_cancel_reason => 'Ring +91-99998-00001')$$,
   'and may not hold a phone number')
) as t (sql, what);

select * from finish();
rollback;
