begin;
create table public.insurance_details (
 home_id uuid not null,
 item_id uuid not null,
 insurer text not null check(length(btrim(insurer)) between 1 and 100),
 cover_paise bigint not null check(cover_paise between 1 and 99999999999999),
 policy_ciphertext text not null check(length(policy_ciphertext) between 40 and 1024),
 covered_people_ciphertext text not null check(length(covered_people_ciphertext) between 40 and 4096),
 key_version integer not null check(key_version=1),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 primary key(home_id,item_id),
 foreign key(home_id,item_id) references public.items(home_id,id) on delete cascade
);
alter table public.insurance_details enable row level security;
revoke all on public.insurance_details from public,anon,authenticated;

create or replace function public.list_items(p_home uuid) returns jsonb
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
   'paid',o.paid_paise,'paidOn',o.paid_on,
   'insurer',d.insurer,'cover',d.cover_paise)
   order by (o.status='done'),o.due_on,i.id),'[]'::jsonb)
   from public.items i join public.occurrences o on o.home_id=i.home_id and o.item_id=i.id
   left join public.insurance_details d on d.home_id=i.home_id and d.item_id=i.id
   where i.home_id=p_home and o.sequence=1);
end $$;


-- Keep the original checks, locks and version handling inside the same transaction.
alter function public.change_item(uuid,text,uuid,integer,jsonb) set schema homedue_private;
revoke all on function homedue_private.change_item(uuid,text,uuid,integer,jsonb) from authenticated,anon,public;
create function public.change_item(p_home uuid,p_action text,p_item uuid,p_version integer,p_values jsonb)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform homedue_private.change_item(p_home,p_action,p_item,p_version,p_values);
 if p_action not in ('create','edit') then return; end if;
 if p_values->>'kind' <> 'insurance' then
   if exists(select from public.insurance_details where home_id=p_home and item_id=p_item)
   then raise exception 'protected_policy'; end if;
   return;
 end if;
 -- Older clients can still save a dated insurance item without details.
 if not (p_values ? 'insurer') then return; end if;
 if p_action='edit' then
   update public.insurance_details set insurer=p_values->>'insurer',cover_paise=(p_values->>'cover')::bigint,
     policy_ciphertext=coalesce(p_values->>'policyCipher',policy_ciphertext),
     covered_people_ciphertext=coalesce(p_values->>'peopleCipher',covered_people_ciphertext),
     updated_at=now() where home_id=p_home and item_id=p_item;
   if found then return; end if;
 end if;
 insert into public.insurance_details(home_id,item_id,insurer,cover_paise,policy_ciphertext,covered_people_ciphertext,key_version)
 values(p_home,p_item,p_values->>'insurer',(p_values->>'cover')::bigint,
   p_values->>'policyCipher',p_values->>'peopleCipher',(p_values->>'keyVersion')::integer);
end $$;

-- An invoker read passes through RLS even when called outside the app.
create function homedue_private.policy_member(p_home uuid)
returns boolean language plpgsql stable security definer set search_path='' as $$
begin
 perform homedue_private.verified_email();
 return exists(select from public.members where home_id=p_home and user_id=auth.uid());
end $$;
revoke all on function homedue_private.policy_member(uuid) from public,anon;
grant execute on function homedue_private.policy_member(uuid) to authenticated;
create policy member_ciphertext on public.insurance_details for select to authenticated
 using (homedue_private.policy_member(home_id));
grant select on public.insurance_details to authenticated;

create function public.read_policy(p_home uuid,p_item uuid,p_version integer)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare result jsonb;
begin
 select jsonb_build_object('policy',d.policy_ciphertext,'people',d.covered_people_ciphertext,'version',d.key_version)
 into result from public.insurance_details d
 where d.home_id=p_home and d.item_id=p_item and exists(
   select from jsonb_array_elements(public.list_items(p_home)) i
   where (i->>'id')::uuid=p_item and (i->>'version')::integer=p_version and i->>'kind'='insurance'
 );
 if not found then raise exception 'access_denied'; end if;
 return result;
end $$;
revoke all on function public.change_item(uuid,text,uuid,integer,jsonb),public.read_policy(uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.change_item(uuid,text,uuid,integer,jsonb),public.read_policy(uuid,uuid,integer) to authenticated;
-- An older database must never accept an insurance save as a date-only item.
create function public.save_insurance(p_home uuid,p_action text,p_item uuid,p_version integer,p_values jsonb)
returns void language plpgsql security invoker set search_path='' as $$
begin
 if p_action not in ('create','edit') or p_values->>'kind' is distinct from 'insurance'
    or p_values->>'insurer' is null then raise exception 'invalid_item'; end if;
 perform public.change_item(p_home,p_action,p_item,p_version,p_values);
end $$;
revoke all on function public.save_insurance(uuid,text,uuid,integer,jsonb) from public,anon;
grant execute on function public.save_insurance(uuid,text,uuid,integer,jsonb) to authenticated;
commit;
