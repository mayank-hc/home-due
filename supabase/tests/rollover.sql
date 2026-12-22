begin;
select plan(6);
select ok(not has_table_privilege('authenticated','public.notifications','select'),'No direct inbox reads');
select ok(not has_table_privilege('authenticated','public.notifications','insert'),'No forged reminders');
select ok(not has_function_privilege('anon','public.due_dashboard(uuid)','execute'),'No anonymous dashboard');
select ok(not has_function_privilege('authenticated','homedue_private.run_daily(timestamptz)','execute'),'Worker is private');
select is((select count(*)::int from cron.job where jobname='homedue-daily' and active
 and schedule='30 3 * * *' and command='select homedue_private.run_daily()'),1,'One daily 9 am IST job');
select lives_ok('select homedue_private.run_daily()','Can process a quiet day');
select * from finish();
rollback;
