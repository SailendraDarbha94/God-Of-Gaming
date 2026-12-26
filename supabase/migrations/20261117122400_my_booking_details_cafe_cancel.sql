-- my_booking_details tells a player why the cafe cancelled (docs/spec/03-database.md, Views; ADR 0016).
-- cancel_booking records no reason, so this is null when the player cancelled. booking_details stays as it
-- is: the three functions that return it answer the player's own steps, none of which is the cafe's.
--
-- `create or replace view` keeps the grants, adds columns only at the end and replaces the options with
-- its own, so the `with` is repeated.
create or replace view public.my_booking_details
with (security_invoker = true)
as
select d.*, b.cancel_reason as cafe_cancel_reason
from public.booking_details d
join public.bookings b on b.id = d.id
where d.user_id = (select auth.uid());

comment on view public.my_booking_details is
  'The signed-in user''s rows of booking_details, with the cafe''s reason where the cafe cancelled: what "My bookings" lists (listMine).';
