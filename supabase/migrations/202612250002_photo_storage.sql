begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('home-photos','home-photos',false,2000000,array['image/jpeg']);
-- Even if another permissive policy is added, this bucket remains server-only.
create policy server_only_photos on storage.objects as restrictive for all to anon,authenticated
 using(bucket_id<>'home-photos') with check(bucket_id<>'home-photos');

create function public.consume_cleanup_ticket(p_token uuid) returns boolean
language sql security definer set search_path='' as $$
 delete from homedue_private.photo_tickets where actor is null and token=p_token and expires_at>now() returning true
$$;
revoke all on function public.consume_cleanup_ticket(uuid) from public,authenticated,anon;
grant execute on function public.consume_cleanup_ticket(uuid) to service_role;

create function homedue_private.wake_photo_cleanup() returns void
language plpgsql set search_path='' as $$
declare ticket uuid;
begin
 delete from homedue_private.photo_tickets where expires_at<=now();
 delete from public.attachments where state='pending' and created_at<=now()-interval '15 minutes';
 if exists(select from homedue_private.photo_purges where created_at<now()-interval '24 hours')
 then raise warning 'HomeDue photo cleanup overdue'; end if;
 if not exists(select from homedue_private.photo_purges where retry_at<=now()) then return; end if;
 insert into homedue_private.photo_tickets(actor) values(null) returning token into ticket;
 perform net.http_post(url:='https://homedue.hostingcultures.com/api/photos/cleanup',
    headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||ticket::text),
    body:='{}'::jsonb,timeout_milliseconds:=30000);
end $$;
revoke all on function homedue_private.wake_photo_cleanup() from public,anon,authenticated;
select cron.schedule('homedue-photo-cleanup','*/10 * * * *','select homedue_private.wake_photo_cleanup()');
commit;
