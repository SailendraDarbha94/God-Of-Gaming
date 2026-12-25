-- Counter blocks and the counter's columns on bookings (docs/spec/03-database.md, Enums and Tables >
-- Bookings; ADR 0015, ADR 0017).
--
-- A counter block is a bookings row with source = 'counter': the cafe takes stations off sale for a
-- walk-in, a phone booking or a repair, through the same booking_seats rows and the same exclusion
-- constraint as an app booking. It belongs to no player, so user_id may now be null; every test against
-- it uses `is distinct from`, never `<>`, which is null for a null user_id.

create type public.booking_block_kind as enum ('walk_in', 'phone', 'other_app', 'maintenance', 'event', 'other');
comment on type public.booking_block_kind is
  'Why a counter block exists: a walk-in, a phone or WhatsApp booking, a booking from another app, a repair, a private event, anything else.';

alter table public.bookings
  alter column user_id drop not null,
  add column block_kind public.booking_block_kind,
  add column note text
    check (note is null or (char_length(note) <= 200 and not public.has_phone_number(note))),
  add column created_by uuid references auth.users (id) on delete set null,
  add column acknowledged_at timestamptz,
  add column acknowledged_by uuid references auth.users (id) on delete set null,
  add column checked_in_at timestamptz,
  add column checked_in_by uuid references auth.users (id) on delete set null,
  add column closed_at timestamptz,
  add column closed_by uuid references auth.users (id) on delete set null,
  add column cancel_reason text
    check (
      cancel_reason is null
      or (char_length(cancel_reason) between 3 and 200 and not public.has_phone_number(cancel_reason))
    ),
  add column no_show_grace_minutes smallint
    check (no_show_grace_minutes is null or no_show_grace_minutes between 5 and 60),
  add constraint bookings_source_shape check (
    (source = 'app' and block_kind is null)
    or (
      source = 'counter'
      and user_id is null
      and block_kind is not null
      and hold_expires_at is null
      and total_paise = 0
      and hourly_rate_paise = 0
      and no_show_grace_minutes is null
    )
  ),
  -- App bookings keep the squad limit of 10; a block can cover a private event.
  drop constraint bookings_seat_count_check,
  add constraint bookings_seat_count_check check (
    seat_count >= 1
    and seat_count <= case when source = 'counter' then 50 else 10 end
  );

comment on table public.bookings is
  'A squad booking, or a counter block (source = counter): seat_count stations of one tier for [starts_at, ends_at). Written only through SQL functions.';
comment on column public.bookings.user_id is
  'The player. Null on a counter block, so compare with `is distinct from`, never `<>`.';
comment on column public.bookings.block_kind is 'Why a counter block exists; null on app bookings.';
comment on column public.bookings.note is 'A counter block''s note; may not hold a phone number (ADR 0017).';
comment on column public.bookings.created_by is 'Who made the counter block; null on app bookings.';
comment on column public.bookings.acknowledged_at is 'When the cafe saw an app booking.';
comment on column public.bookings.checked_in_at is
  'When the squad arrived at the desk; from then on the player cannot cancel.';
comment on column public.bookings.closed_at is
  'When the row became cancelled, no_show or completed; null on expired rows and on rows closed before 20261117120800.';
comment on column public.bookings.cancel_reason is
  'The cafe''s reason for cancelling, shown to the player; null when the player cancelled.';
comment on column public.bookings.no_show_grace_minutes is
  'The cafe''s grace period copied at hold time, so a later change does not move this booking''s no-show window; null on counter blocks and on older rows.';

-- Unacknowledged counts on every read of the board and of partner_cafes().
create index bookings_unacknowledged_idx
  on public.bookings (cafe_id)
  where source = 'app' and acknowledged_at is null;
