begin;
create extension if not exists pg_net with schema extensions;
-- No permanent bearer credential in source or cron.job. Only wake the production
-- worker for due work. Preview subscriptions never trigger production traffic.
create function homedue_private.wake_push() returns void language plpgsql set search_path='' as $$
declare ticket text;
begin
 delete from homedue_private.push_tickets where expires_at<=now();
 if not exists(
  select from homedue_private.push_deliveries d
  join homedue_private.push_subscriptions s on s.id=d.subscription_id
  join public.notifications n on n.id=d.notification_id and n.user_id=s.user_id
  where s.environment='production' and d.state='pending' and d.attempts<4 and d.retry_at<=now()
   and n.read_at is null and n.deliver_at>=now()-interval '24 hours'
 ) then return; end if;
 ticket:=encode(extensions.gen_random_bytes(32),'hex');
 insert into homedue_private.push_tickets values(encode(extensions.digest(ticket,'sha256'),'hex'),now()+interval '90 seconds');
 perform net.http_post(url:='https://homedue.hostingcultures.com/api/push',
    headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||ticket),
    body:='{}'::jsonb,timeout_milliseconds:=30000);
end $$;
revoke all on function homedue_private.wake_push() from public,anon,authenticated;
select cron.schedule('homedue-push','* * * * *','select homedue_private.wake_push()');
commit;
