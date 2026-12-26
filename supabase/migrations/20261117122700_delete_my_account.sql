-- delete_my_account() returns void
-- (docs/spec/03-database.md, Functions > Account; ADR 0011, ADR 0017.)
--
-- Contract: deletes the caller's account, for good, in one transaction. Cancels what cancel_booking would
-- still let them cancel (their live holds, and confirmed bookings that have not started and are not
-- checked in) and releases those seats; takes their user id off all their bookings, which stay with the
-- cafes; ends their memberships; deletes the cafe invitations addressed to their number; and deletes the
-- auth.users row. Its foreign keys then remove the profile and the sign-in sessions and set the actor
-- columns to null, closed_by of the bookings cancelled here among them, so it is not written. Those
-- bookings have no cancel_reason either: a cafe sees them as cancelled by the player.
--
-- One account serves the player app and the partner app (ADR 0013), so this ends both. An access token
-- outlives its account by up to an hour. It opens nothing, and calling this again with one changes
-- nothing, so an app that lost the first answer can repeat the call. The number can sign up afresh.
-- Not audited: no actor is left to record. Security definer, because clients can write none of these
-- tables; granted to authenticated only.
--
-- Errors (SQLSTATE):
--   GG001  auth.uid() is null
--   GG013  the caller is the only owner of a cafe, which must be handed over first; nothing is changed
--
-- Locks: the user lock of create_booking, so no hold is made meanwhile, and then the owner rows of the
-- caller's cafes before they are counted, as remove_cafe_member locks them, so two owners going at the
-- same moment cannot both pass. No tier lock.
create function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'authentication required' using errcode = 'GG001';
  end if;

  perform pg_advisory_xact_lock(hashtext('booking_user'), hashtext(v_user_id::text));

  -- Before the owners are counted, so a pending invitation cannot make the caller one afterwards. Only for
  -- a confirmed number: an account proves nothing about one it has not confirmed (ADR 0014).
  delete from public.cafe_invites i
  using auth.users u
  where u.id = v_user_id
    and u.phone_confirmed_at is not null
    and i.phone = u.phone;

  perform 1
  from public.cafe_members m
  where m.role = 'owner'
    and m.cafe_id in (
      select mine.cafe_id
      from public.cafe_members mine
      where mine.user_id = v_user_id
        and mine.role = 'owner'
    )
  order by m.cafe_id, m.user_id
  for update;

  if exists (
    select 1
    from public.cafe_members mine
    where mine.user_id = v_user_id
      and mine.role = 'owner'
      and not exists (
        select 1
        from public.cafe_members other
        where other.cafe_id = mine.cafe_id
          and other.role = 'owner'
          and other.user_id <> v_user_id
      )
  ) then
    raise exception 'the only owner of a cafe must hand it over first' using errcode = 'GG013';
  end if;

  with cancelled as (
    update public.bookings
    set status = 'cancelled',
        closed_at = now()
    where user_id = v_user_id
      and (
        (status = 'held' and hold_expires_at > now())
        or (status = 'confirmed' and starts_at > now() and checked_in_at is null)
      )
    returning id
  )
  update public.booking_seats
  set released_at = now()
  where released_at is null
    and booking_id in (select id from cancelled);

  update public.bookings
  set user_id = null
  where user_id = v_user_id;

  delete from public.cafe_members where user_id = v_user_id;

  delete from auth.users where id = v_user_id;
end;
$$;

revoke execute on function public.delete_my_account() from public, anon, authenticated;
grant execute on function public.delete_my_account() to authenticated;

comment on column public.bookings.user_id is
  'The player. Null on a counter block, and on an app booking whose player deleted their account, so compare with `is distinct from`, never `<>`, and tell a block by its source.';
