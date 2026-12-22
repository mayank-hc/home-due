begin;
create table public.items (
 id uuid primary key default gen_random_uuid(),
 home_id uuid not null references public.homes on delete cascade,
 created_by uuid not null references auth.users,
 kind text not null check(kind in ('bill','service','warranty','document','insurance')),
 title text not null check(length(btrim(title)) between 1 and 100 and title !~ '[[:cntrl:]]'),
 subject text check(length(subject) between 1 and 80 and subject !~ '[[:cntrl:]]'),
 anchor_date date not null,
 interval_count integer check(interval_count between 1 and 999),
 interval_unit text check(interval_unit in ('days','months','years')),
 basis text generated always as (case when interval_count is null then null when kind='service' then 'completion' else 'fixed' end) stored,
 version integer not null default 1,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(home_id,id),
 check((interval_count is null)=(interval_unit is null))
);
create table public.occurrences (
 id uuid primary key default gen_random_uuid(),
 home_id uuid not null,
 item_id uuid not null,
 sequence integer not null default 1 check(sequence>0),
 due_on date not null check(due_on between date '1900-01-01' and date '9999-12-31'),
 amount_paise bigint check(amount_paise between 0 and 99999999999999),
 status text not null default 'open' check(status in ('open','done','skipped')),
 completed_at timestamptz,
 paid_on date,
 paid_paise bigint check(paid_paise between 0 and 99999999999999),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(item_id,sequence),
 foreign key(home_id,item_id) references public.items(home_id,id) on delete cascade,
 check((status='done')=(completed_at is not null)),
 check((paid_on is null)=(paid_paise is null)),
 check(paid_on is null or (status='done' and paid_on>=date '1900-01-01'))
);
create index due_by_home on public.occurrences(home_id,status,due_on);
alter table public.items enable row level security;
alter table public.occurrences enable row level security;
-- Default deny. Only the verified and home-scoped functions below can access rows.
revoke all on public.items,public.occurrences from public,anon,authenticated;

create function public.list_items(p_home uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 perform homedue_private.verified_email();
 if not exists(select from public.members where home_id=p_home and user_id=auth.uid())
 then raise exception 'access_denied'; end if;
 return (select coalesce(jsonb_agg(jsonb_build_object(
   'id',i.id,'version',i.version,'title',i.title,'subject',i.subject,'kind',i.kind,
   'count',i.interval_count,'unit',i.interval_unit,'basis',i.basis,
   'due',o.due_on,'amount',o.amount_paise,'status',o.status,
   'completed',(o.completed_at at time zone 'Asia/Kolkata')::date,
   'paid',o.paid_paise,'paidOn',o.paid_on)
   order by (o.status='done'),o.due_on,i.id),'[]'::jsonb)
   from public.items i join public.occurrences o on o.home_id=i.home_id and o.item_id=i.id
   where i.home_id=p_home and o.sequence=1);
end $$;

create function public.change_item(p_home uuid,p_action text,p_item uuid,p_version integer,p_values jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare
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
     where home_id=p_home and item_id=p_item and sequence=1 and status='open';
   if not found then raise exception 'item_changed'; end if;
   update public.items set version=version+1,updated_at=now() where home_id=p_home and id=p_item;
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
   update public.items set title=btrim(p_values->>'title'),subject=nullif(btrim(p_values->>'subject'),''),
     kind=p_values->>'kind',anchor_date=due,interval_count=(p_values->>'count')::integer,
     interval_unit=p_values->>'unit',version=version+1,updated_at=now() where home_id=p_home and id=p_item;
   update public.occurrences set due_on=due,amount_paise=(p_values->>'amount')::bigint,updated_at=now()
     where home_id=p_home and item_id=p_item and sequence=1;
 end if;
end $$;
revoke all on function public.list_items(uuid),public.change_item(uuid,text,uuid,integer,jsonb) from public,anon,authenticated;
grant execute on function public.list_items(uuid),public.change_item(uuid,text,uuid,integer,jsonb) to authenticated;
commit;
