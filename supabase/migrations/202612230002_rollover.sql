begin;
alter table public.homes add column rollover_enabled boolean not null default false;
alter table public.items add column anchor_sequence integer not null default 1;
alter table public.occurrences add column estimated boolean not null default false;

create table public.notifications (
 id uuid primary key default gen_random_uuid(),
 home_id uuid not null,
 user_id uuid not null,
 occurrence_id uuid not null references public.occurrences on delete cascade,
 due_snapshot date not null,
 offset_days integer not null check(offset_days in (0,1,7,30)),
 deliver_at timestamptz not null,
 read_at timestamptz,
 foreign key(home_id,user_id) references public.members on delete cascade,
 unique(user_id,occurrence_id,due_snapshot,offset_days)
);
create index inbox_by_member on public.notifications(home_id,user_id,deliver_at desc);
create table homedue_private.daily_runs (
 started_at timestamptz primary key,
 homes_processed integer not null
);
alter table public.notifications enable row level security;
alter table homedue_private.daily_runs enable row level security;
revoke all on public.notifications,homedue_private.daily_runs from public,anon,authenticated;

-- All writers take the same home lock before item locks. Limit backfill per series.
create function homedue_private.sync_due(p_home uuid,p_now timestamptz,p_item uuid default null)
returns void language plpgsql set search_path='' as $$
declare
 local_now timestamp := p_now at time zone 'Asia/Kolkata';
 series public.items%rowtype;
 last_due public.occurrences%rowtype;
 base date;
 steps integer;
 next_due date;
begin
 perform from public.homes where id=p_home and rollover_enabled for update;
 if not found then return; end if;
 for series in select * from public.items where home_id=p_home and interval_count is not null
    and (p_item is null or id=p_item) order by id for update loop
   select * into last_due from public.occurrences where item_id=series.id order by sequence desc limit 1;
   for k in 1..36 loop
     if series.basis='completion' then
       exit when last_due.status<>'done';
       base := (last_due.completed_at at time zone 'Asia/Kolkata')::date;
       steps := series.interval_count;
     else
       exit when last_due.status<>'done' and last_due.due_on>=local_now::date;
       base := series.anchor_date;
       steps := series.interval_count*(last_due.sequence+1-series.anchor_sequence);
     end if;
     next_due := case series.interval_unit
       when 'days' then base+steps
       when 'months' then (base+make_interval(months=>steps))::date
       when 'years' then (base+make_interval(years=>steps))::date end;
     exit when next_due>date '9999-12-31';
     insert into public.occurrences(home_id,item_id,sequence,due_on,amount_paise,estimated)
       values(p_home,series.id,last_due.sequence+1,next_due,last_due.amount_paise,last_due.amount_paise is not null)
       returning * into last_due;
   end loop;
 end loop;

 -- Discard obsolete alerts. Preserve read state when replaying an unchanged schedule.
 delete from public.notifications n using public.occurrences o,public.items i
 where n.home_id=p_home and n.occurrence_id=o.id and i.id=o.item_id
   and (p_item is null or i.id=p_item)
   and (o.status<>'open' or o.due_on<>n.due_snapshot or n.deliver_at<p_now-interval '30 days'
        or (n.offset_days=30 and i.kind not in ('document','insurance')));
 insert into public.notifications(home_id,user_id,occurrence_id,due_snapshot,offset_days,deliver_at)
 select p_home,m.user_id,o.id,o.due_on,alert.days,alert.scheduled at time zone 'Asia/Kolkata'
 from public.occurrences o join public.items i on i.id=o.item_id
 join public.members m on m.home_id=o.home_id
 cross join lateral (
   select days,(o.due_on-days)+time '09:00' as scheduled
   from (values(0),(1),(7),(30)) offsets(days)
   where (days<>30 or i.kind in ('insurance','document'))
     and (o.due_on-days)+time '09:00'<=local_now
   order by days limit 1
 ) alert
 where o.home_id=p_home and o.status='open' and (p_item is null or i.id=p_item)
   and alert.scheduled>=local_now-interval '30 days'
 on conflict do nothing;
end $$;

create function homedue_private.run_daily(p_now timestamptz default now())
returns void language plpgsql set search_path='' as $$
declare h uuid; total integer:=0;
begin
 for h in select id from public.homes where rollover_enabled order by id loop
   perform homedue_private.sync_due(h,p_now);
   total:=total+1;
 end loop;
 delete from homedue_private.daily_runs where started_at<p_now-interval '30 days';
 insert into homedue_private.daily_runs values(p_now,total) on conflict do nothing;
end $$;
revoke all on function homedue_private.run_daily(timestamptz),
 homedue_private.sync_due(uuid,timestamptz,uuid) from public,anon,authenticated;

create function public.enable_rollover(p_home uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform homedue_private.verified_email();
 if not exists(select from public.members where home_id=p_home and user_id=auth.uid() and role='Owner')
 then raise exception 'owner_required'; end if;
 update public.homes set rollover_enabled=true where id=p_home;
 perform homedue_private.sync_due(p_home,now());
end $$;

create function public.mark_reminder_read(p_home uuid,p_notification uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not homedue_private.policy_member(p_home) then raise exception 'access_denied'; end if;
 update public.notifications set read_at=coalesce(read_at,now())
 where home_id=p_home and user_id=auth.uid() and id=p_notification;
 if not found then raise exception 'access_denied'; end if;
end $$;

create or replace function homedue_private.change_item(p_home uuid,p_action text,p_item uuid,p_version integer,p_values jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare
 seq integer:=coalesce((p_values->>'sequence')::integer,1);
 reset_anchor boolean;
 actor_role text;
 current_version integer;
 due date;
 paid_date date;
begin
 perform homedue_private.verified_email();
 select role into actor_role from public.members where home_id=p_home and user_id=auth.uid() for share;
 if actor_role is null or actor_role='Viewer' or (p_action='delete' and actor_role<>'Owner')
 then raise exception 'access_denied'; end if;
 if p_action is null or p_action not in ('create','edit','complete','delete')
 then raise exception 'invalid_item'; end if;
 perform from public.homes where id=p_home and rollover_enabled for update;
 if p_action<>'create' then
   select version into current_version from public.items where home_id=p_home and id=p_item for update;
   if not found or current_version is distinct from p_version then raise exception 'item_changed'; end if;
   if p_action='delete' then
     delete from public.items where home_id=p_home and id=p_item;
     return;
   end if;
 end if;
 if p_action='complete' then
   paid_date:=(p_values->>'paidOn')::date;
   if paid_date>(now() at time zone 'Asia/Kolkata')::date then raise exception 'invalid_item'; end if;
   update public.occurrences set status='done',completed_at=now(),paid_paise=(p_values->>'paid')::bigint,
     paid_on=paid_date,updated_at=now()
     where home_id=p_home and item_id=p_item and sequence=seq and status='open';
   if not found then raise exception 'item_changed'; end if;
   update public.items set version=version+1,updated_at=now() where home_id=p_home and id=p_item;
   perform homedue_private.sync_due(p_home,now(),p_item);
   return;
 end if;
 due:=(p_values->>'due')::date;
 if p_action='create' then
   insert into public.items(id,home_id,created_by,kind,title,subject,anchor_date,interval_count,interval_unit)
   values(p_item,p_home,auth.uid(),p_values->>'kind',btrim(p_values->>'title'),nullif(btrim(p_values->>'subject'),''),
     due,(p_values->>'count')::integer,p_values->>'unit');
   insert into public.occurrences(home_id,item_id,due_on,amount_paise)
   values(p_home,p_item,due,(p_values->>'amount')::bigint);
 else
   -- Earlier dates retain their payment history. Change the schedule at its latest occurrence.
   select o.due_on<>due or i.interval_count is distinct from (p_values->>'count')::integer
       or i.interval_unit is distinct from p_values->>'unit' or i.kind<>p_values->>'kind'
     into reset_anchor from public.items i join public.occurrences o on o.item_id=i.id
     where i.id=p_item and o.sequence=seq
       and not exists(select from public.occurrences newer where newer.item_id=i.id and newer.sequence>seq);
   if not found then raise exception 'item_changed'; end if;
   update public.items set title=btrim(p_values->>'title'),subject=nullif(btrim(p_values->>'subject'),''),
     kind=p_values->>'kind',anchor_date=case when reset_anchor then due else anchor_date end,
     anchor_sequence=case when reset_anchor then seq else anchor_sequence end,interval_count=(p_values->>'count')::integer,
     interval_unit=p_values->>'unit',version=version+1,updated_at=now() where home_id=p_home and id=p_item;
   update public.occurrences set estimated=false,due_on=due,amount_paise=(p_values->>'amount')::bigint,updated_at=now()
     where home_id=p_home and item_id=p_item and sequence=seq;
 end if;
 perform homedue_private.sync_due(p_home,now(),p_item);
end $$;

create or replace function public.due_dashboard(p_home uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 perform homedue_private.verified_email();
 if not exists(select from public.members where home_id=p_home and user_id=auth.uid())
 then raise exception 'access_denied'; end if;
 perform homedue_private.sync_due(p_home,now());
 return jsonb_build_object(
 'enabled',(select rollover_enabled from public.homes where id=p_home),
 'reminders',(select coalesce(jsonb_agg(jsonb_build_object(
    'id',n.id,'title',i.title,'due',o.due_on,'offset',n.offset_days,'read',n.read_at is not null)
    order by (n.read_at is not null),n.deliver_at desc,n.id),'[]'::jsonb)
   from public.notifications n join public.occurrences o on o.id=n.occurrence_id
   join public.items i on i.id=o.item_id
   where n.user_id=auth.uid() and n.home_id=p_home and o.status='open' and o.due_on=n.due_snapshot),
 'items',(select coalesce(jsonb_agg(jsonb_build_object(
   'id',i.id,'version',i.version,'title',i.title,'subject',i.subject,'kind',i.kind,
   'count',i.interval_count,'unit',i.interval_unit,'basis',i.basis,
   'sequence',o.sequence,'estimated',o.estimated,
   'latest',not exists(select from public.occurrences newer where newer.item_id=i.id and newer.sequence>o.sequence),
   'due',o.due_on,'amount',o.amount_paise,'status',o.status,
   'completed',(o.completed_at at time zone 'Asia/Kolkata')::date,
   'paid',o.paid_paise,'paidOn',o.paid_on,
   'insurer',d.insurer,'cover',d.cover_paise)
   order by (o.status='done'),o.due_on,i.id),'[]'::jsonb)
   from public.items i join public.occurrences o on o.home_id=i.home_id and o.item_id=i.id
   left join public.insurance_details d on d.home_id=i.home_id and d.item_id=i.id
   where i.home_id=p_home));
end $$;


revoke all on function public.due_dashboard(uuid),public.enable_rollover(uuid),
 public.mark_reminder_read(uuid,uuid) from public,anon,authenticated;
grant execute on function public.due_dashboard(uuid),public.enable_rollover(uuid),
 public.mark_reminder_read(uuid,uuid) to authenticated;
commit;
