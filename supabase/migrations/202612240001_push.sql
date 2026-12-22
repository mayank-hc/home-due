begin;
create table homedue_private.push_subscriptions(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users on delete cascade,
 endpoint_hash text unique not null check(endpoint_hash ~ '^[0-9a-f]{64}$'),
 ciphertext text not null check(length(ciphertext) between 40 and 6000),
 environment text not null check(environment in ('preview','production')),
 created_at timestamptz not null default now()
);
create index device_owner on homedue_private.push_subscriptions(user_id);
create table homedue_private.push_deliveries(
 id uuid primary key default gen_random_uuid(),
 notification_id uuid not null references public.notifications on delete cascade,
 subscription_id uuid not null references homedue_private.push_subscriptions on delete cascade,
 unique(notification_id,subscription_id),
 attempts integer not null default 0,
 state text not null default 'pending' check(state in ('pending','sent','failed')),
 retry_at timestamptz not null default now(),
 lease uuid,
 last_error_code integer
);
create index due_push on homedue_private.push_deliveries(retry_at) where state='pending';
create table homedue_private.push_tickets(
 token_hash text primary key,
 expires_at timestamptz not null
);
alter table homedue_private.push_subscriptions enable row level security;
alter table homedue_private.push_deliveries enable row level security;
alter table homedue_private.push_tickets enable row level security;
revoke all on homedue_private.push_subscriptions,homedue_private.push_deliveries,
 homedue_private.push_tickets from public,anon,authenticated;

create function public.push_device(p_action text,p_hash text,p_env text,p_cipher text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 perform homedue_private.verified_email();
 if p_action='register' then
   perform from auth.users where id=auth.uid() for update;
   if (select count(*) from homedue_private.push_subscriptions where user_id=auth.uid())>=12
     and not exists(select from homedue_private.push_subscriptions where user_id=auth.uid() and endpoint_hash=p_hash)
   then raise exception 'device_limit'; end if;
   insert into homedue_private.push_subscriptions(user_id,endpoint_hash,environment,ciphertext)
   values(auth.uid(),p_hash,p_env,p_cipher)
   on conflict(endpoint_hash) do update set ciphertext=excluded.ciphertext
     where push_subscriptions.user_id=auth.uid() and push_subscriptions.environment=p_env;
   if not found then raise exception 'access_denied'; end if;
 elsif p_action='remove' then
   delete from homedue_private.push_subscriptions where user_id=auth.uid() and endpoint_hash=p_hash and environment=p_env;
 elsif p_action is distinct from 'status' then raise exception 'invalid_change';
 end if;
 return exists(select from homedue_private.push_subscriptions where user_id=auth.uid() and endpoint_hash=p_hash and environment=p_env);
end $$;
revoke all on function public.push_device(text,text,text,text) from public,anon;
grant execute on function public.push_device(text,text,text,text) to authenticated;

create function homedue_private.queue_push() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.deliver_at>=now()-interval '24 hours' then
   insert into homedue_private.push_deliveries(notification_id,subscription_id)
    select new.id,s.id from homedue_private.push_subscriptions s where s.user_id=new.user_id
    on conflict do nothing;
 end if;
 return new;
end $$;
revoke all on function homedue_private.queue_push() from public,anon,authenticated;
create trigger queue_push after insert on public.notifications for each row execute function homedue_private.queue_push();

-- Production needs a short-lived worker ticket. During preview, members can
-- flush only their own queued preview deliveries through an authenticated request.
create function public.process_push(p_action text,p_ticket text,p_id uuid,p_lease uuid,p_code integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=auth.uid();
 env text;
 result jsonb;
begin
 if actor is not null then
   perform homedue_private.verified_email();
   env:='preview';
 else
   if not exists(select from homedue_private.push_tickets where expires_at>now()
     and token_hash=encode(extensions.digest(p_ticket,'sha256'),'hex'))
   then raise exception 'access_denied'; end if;
   env:='production';
 end if;
 if p_action='claim' then
   with ready as (
    select d.id from homedue_private.push_deliveries d
    join homedue_private.push_subscriptions s on s.id=d.subscription_id
    join public.notifications n on n.id=d.notification_id and s.user_id=n.user_id
    where s.environment=env and (actor is null or actor=s.user_id) and n.read_at is null
      and n.deliver_at>=now()-interval '24 hours' and d.state='pending' and d.retry_at<=now() and d.attempts<4
    order by d.retry_at,d.id limit 10 for update of d skip locked
   ), claimed as (
     update homedue_private.push_deliveries d set attempts=attempts+1,lease=gen_random_uuid(),
       retry_at=now()+interval '2 minutes' from ready where d.id=ready.id returning d.id,d.lease
   ) select coalesce(jsonb_agg(to_jsonb(c)),'[]'::jsonb) into result from claimed c;
   return result;
 end if;

 -- Recheck membership, read state and date immediately before sending.
 select jsonb_build_object('cipher',s.ciphertext,'owner',s.user_id,'hash',s.endpoint_hash,
     'notification',n.id,'device',s.id) into result
 from homedue_private.push_deliveries d
 join homedue_private.push_subscriptions s on s.id=d.subscription_id
 join public.notifications n on n.id=d.notification_id and s.user_id=n.user_id
 join public.members m on m.home_id=n.home_id and m.user_id=n.user_id
 join public.occurrences o on n.occurrence_id=o.id and o.home_id=m.home_id
 where d.id=p_id and d.lease=p_lease and d.state='pending' and s.environment=env
   and (actor is null or actor=s.user_id) and d.retry_at>now()
   and (p_action='finish' or (n.read_at is null and o.status='open' and o.due_on=n.due_snapshot))
 for update of d;
 if result is null or p_action='check' then return result; end if;
 if p_action is distinct from 'finish' then raise exception 'invalid_change'; end if;
 if p_code in (404,410) then
    delete from homedue_private.push_subscriptions where id=(result->>'device')::uuid;
 else
    update homedue_private.push_deliveries set lease=null,
      last_error_code=case when p_code<>201 then p_code end,
      state=case when p_code=201 then 'sent'
        when (p_code in (0,408,429) or p_code>=500) and attempts<4 then 'pending' else 'failed' end,
      retry_at=now()+make_interval(mins=>case attempts when 1 then 5 when 2 then 15 else 60 end)
    where id=p_id;
 end if;
 return null;
end $$;
revoke all on function public.process_push(text,text,uuid,uuid,integer) from public;
grant execute on function public.process_push(text,text,uuid,uuid,integer) to authenticated,anon;
commit;
