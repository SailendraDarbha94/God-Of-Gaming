-- settle_finished_bookings() returns integer
-- (docs/spec/03-database.md, Functions; ADR 0017.)
--
-- Contract: completes what has ended and needs nobody's word for it: app bookings whose squad was checked
-- in, and counter blocks, once extend_counter_block no longer extends them, which is 30 minutes after
-- their end. Both are closed at the time they ended. An app booking that was never checked in stays
-- confirmed, so that the board can ask whether the squad came. Returns the number completed. It also
-- clears the notes of blocks that ended more than 30 days ago, because staff will write who called into
-- them however the field is labelled, and the board never shows rows that old. pg_cron calls it every ten
-- minutes; correctness never depends on it.
-- Security definer; granted to nobody but the owner (service_role keeps its default grant).
-- Errors: none.
create function public.settle_finished_bookings()
returns integer
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_count integer;
begin
  update public.bookings
  set status = 'completed', closed_at = ends_at
  where status = 'confirmed'
    and (
      (checked_in_at is not null and ends_at <= now())
      or (source = 'counter' and ends_at < now() - interval '30 minutes')
    );
  get diagnostics v_count = row_count;

  update public.bookings
  set note = null
  where source = 'counter'
    and note is not null
    and ends_at < now() - interval '30 days';

  return v_count;
end;
$$;

revoke execute on function public.settle_finished_bookings() from public, anon, authenticated;
