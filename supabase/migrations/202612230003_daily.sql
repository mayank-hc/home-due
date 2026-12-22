begin;
create extension if not exists pg_cron;
select cron.schedule('homedue-daily','30 3 * * *','select homedue_private.run_daily()');
commit;
