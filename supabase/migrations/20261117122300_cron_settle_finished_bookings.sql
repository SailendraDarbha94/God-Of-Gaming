-- Schedule the sweeper of finished bookings (docs/spec/03-database.md, Cron), as migration
-- 20261104122600 schedules the one for holds: only where pg_cron is installed.
do $do$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule(
      'settle-finished-bookings', '*/10 * * * *', $$select public.settle_finished_bookings()$$
    );
  end if;
end;
$do$;
