begin;
create table public.attachments(
 id uuid primary key default gen_random_uuid(),
 home_id uuid not null,
 item_id uuid not null,
 sequence integer not null,
 object_key text not null unique default (gen_random_uuid()::text||'.jpg'),
 bytes integer not null check(bytes between 1 and 2000000),
 uploaded_by uuid not null,
 state text not null default 'pending' check(state in ('pending','ready')),
 created_at timestamptz not null default now(),
 foreign key(home_id,item_id) references public.items(home_id,id) on delete cascade,
 foreign key(item_id,sequence) references public.occurrences(item_id,sequence) on delete cascade
);
create index home_photos on public.attachments(home_id,item_id,sequence);
create table homedue_private.photo_purges(
 object_key text primary key,
 home_id uuid not null,
 bytes integer not null,
 created_at timestamptz not null default now(),
 retry_at timestamptz not null,
 attempts integer not null default 0
);
create table homedue_private.photo_tickets(
 token uuid primary key default gen_random_uuid(),
 actor uuid,
 expires_at timestamptz not null default now()+interval '2 minutes'
);
alter table public.attachments enable row level security;
alter table homedue_private.photo_purges enable row level security;
alter table homedue_private.photo_tickets enable row level security;
revoke all on public.attachments,homedue_private.photo_purges,homedue_private.photo_tickets from public,authenticated,anon;

-- Only the server can mint a short-lived ticket. All member operations below
-- still require the verified caller's JWT, including after a download.
create function public.photo_ticket(p_user uuid) returns uuid
language sql security definer set search_path='' as $$
 insert into homedue_private.photo_tickets(actor) values(p_user) returning token
$$;
revoke all on function public.photo_ticket(uuid) from public,anon,authenticated;
grant execute on function public.photo_ticket(uuid) to service_role;

create function homedue_private.queue_photo_purge() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 insert into homedue_private.photo_purges(object_key,home_id,bytes,retry_at)
 values(old.object_key,old.home_id,old.bytes,
   case when old.state='pending' then greatest(now(),old.created_at+interval '15 minutes') else now() end);
 return old;
end $$;
revoke all on function homedue_private.queue_photo_purge() from public,anon,authenticated;
create trigger photo_purge after delete on public.attachments for each row execute function homedue_private.queue_photo_purge();

-- Prevent an existing photo from becoming associated with an ID or policy.
create function homedue_private.guard_photo_kind() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.kind<>old.kind and exists(select from public.attachments where item_id=old.id)
 then raise exception 'attached_photo'; end if;
 return new;
end $$;
revoke all on function homedue_private.guard_photo_kind() from public,anon,authenticated;
create trigger check_photo_kind before update of kind on public.items for each row execute function homedue_private.guard_photo_kind();

create function public.photo_action(p_ticket uuid,p_action text,p_home uuid,p_item uuid,p_seq integer,p_photo uuid,p_bytes integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare member_role text; file public.attachments%rowtype; used bigint; total bigint;
begin
 perform homedue_private.verified_email();
 if not exists(select from homedue_private.photo_tickets where token=p_ticket and actor=auth.uid() and expires_at>now())
 then raise exception 'access_denied'; end if;
 select role into member_role from public.members where home_id=p_home and user_id=auth.uid() for share;
 if member_role is null or (p_action='remove' and member_role<>'Owner') or
    (p_action in ('can_upload','reserve','finish') and member_role='Viewer')
 then raise exception 'access_denied'; end if;
 perform from public.items i join public.occurrences o on o.item_id=i.id
 where i.id=p_item and i.home_id=p_home and o.sequence=p_seq and i.kind in ('bill','service','warranty') for share of i;
 if not found then raise exception 'access_denied'; end if;
 if p_action='can_upload' then return null;
 elsif p_action='list' then
   return (select coalesce(jsonb_agg(jsonb_build_object('id',id,'bytes',bytes) order by created_at,id),'[]'::jsonb)
    from public.attachments where home_id=p_home and item_id=p_item and sequence=p_seq and state='ready');
 elsif p_action='reserve' then
   -- Serialize quota decisions across homes. Pending uploads and purge debt count.
   perform pg_advisory_xact_lock(812501);
   select coalesce(sum(bytes) filter(where home_id=p_home),0),coalesce(sum(bytes),0) into used,total
   from (select home_id,bytes from public.attachments union all select home_id,bytes from homedue_private.photo_purges) amounts;
   if used+p_bytes>20000000 or total+p_bytes>800000000 then raise exception 'photo_limit'; end if;
   insert into public.attachments(home_id,item_id,sequence,bytes,uploaded_by)
    values(p_home,p_item,p_seq,p_bytes,auth.uid()) returning * into file;
   return jsonb_build_object('id',file.id,'path',file.object_key);
 elsif p_action='finish' then
   update public.attachments set state='ready' where id=p_photo and home_id=p_home and item_id=p_item
     and sequence=p_seq and uploaded_by=auth.uid() and state='pending' and created_at>now()-interval '10 minutes';
 elsif p_action='open' then
   select * into file from public.attachments where id=p_photo and home_id=p_home and item_id=p_item and sequence=p_seq and state='ready';
   if found then return jsonb_build_object('path',file.object_key); end if;
 elsif p_action='remove' then
   delete from public.attachments where id=p_photo and home_id=p_home and item_id=p_item and sequence=p_seq and state='ready';
 else raise exception 'access_denied'; end if;
 if not found then raise exception 'access_denied'; end if;
 return null;
end $$;
revoke all on function public.photo_action(uuid,text,uuid,uuid,integer,uuid,integer) from public,anon;
grant execute on function public.photo_action(uuid,text,uuid,uuid,integer,uuid,integer) to authenticated;

create function public.photo_cleanup(p_done text default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 if p_done is not null then
    delete from homedue_private.photo_purges where object_key=p_done;
    return null;
 end if;
 delete from homedue_private.photo_tickets where expires_at<=now();
 delete from public.attachments where state='pending' and created_at<=now()-interval '15 minutes';
 with batch as (
   select object_key from homedue_private.photo_purges where retry_at<=now()
    order by retry_at limit 20 for update skip locked
 ), leased as (
   update homedue_private.photo_purges q set attempts=attempts+1,retry_at=now()+interval '10 minutes'
   from batch where batch.object_key=q.object_key returning q.object_key
 ) select coalesce(jsonb_agg(object_key),'[]'::jsonb) into result from leased;
 return result;
end $$;
revoke all on function public.photo_cleanup(text) from public,anon,authenticated;
grant execute on function public.photo_cleanup(text) to service_role;
commit;
