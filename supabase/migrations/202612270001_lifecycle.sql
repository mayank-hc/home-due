begin;
-- No existing records or constraints are rewritten during installation.
create function public.home_lifecycle(p_home uuid,p_action text,p_confirm text,p_target uuid default null)
returns void language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); label text;
begin
 perform homedue_private.verified_email();
 select h.name into label from public.homes h join public.members m on m.home_id=h.id
 where h.id=p_home and h.created_by=actor and m.user_id=actor and m.role='Owner' for update of h,m;
 if not found then raise exception 'owner_required'; end if;
 if p_confirm is distinct from label then raise exception 'confirmation_failed'; end if;
 if p_action='deleteHome' and p_target is null then
   -- Existing cascading keys remove dependent rows. The photo trigger queues object deletion.
   delete from public.homes where id=p_home;
 elsif p_action='transfer' and p_target<>actor then
   perform 1 from public.members m join auth.users u on u.id=m.user_id
    where m.home_id=p_home and m.user_id=p_target and m.role in ('Editor','Viewer')
    and u.email_confirmed_at is not null and u.deleted_at is null
    and (u.banned_until is null or u.banned_until<=now()) for update of m;
   if not found then raise exception 'invalid_change'; end if;
   update public.members set role='Editor' where home_id=p_home and user_id=actor;
   update public.members set role='Owner' where home_id=p_home and user_id=p_target;
   update public.homes set created_by=p_target where id=p_home;
   update public.invitations set revoked_at=now() where home_id=p_home and accepted_at is null and revoked_at is null;
 else raise exception 'invalid_change'; end if;
end $$;

-- Recheck authority after invite_member takes its home lock, including a concurrent transfer.
create function homedue_private.check_inviter() returns trigger language plpgsql set search_path='' as $$
begin
 perform 1 from public.homes where id=new.home_id and created_by=new.invited_by for share;
 if not found then raise exception 'owner_required'; end if;
 return new;
end $$;
create trigger current_inviter before insert on public.invitations for each row execute function homedue_private.check_inviter();

create function public.erase_my_account(p_confirm text) returns void
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); address text;
begin
 perform 1 from auth.users where id=actor for update;
 address:=homedue_private.verified_email();
 if lower(p_confirm) is distinct from address then raise exception 'confirmation_failed'; end if;
 -- Serialize handovers and deletion, even for previously removed authors.
 perform 1 from public.homes h where h.created_by=actor
   or exists(select from public.members m where m.home_id=h.id and m.user_id=actor)
   or exists(select from public.items i where i.home_id=h.id and i.created_by=actor)
   or exists(select from public.attachments a where a.home_id=h.id and a.uploaded_by=actor)
   order by h.id for update;
 if exists(select from public.homes where created_by=actor)
   or exists(select from public.members where user_id=actor and role='Owner')
 then raise exception 'owns_home'; end if;
 -- Keep shared data and transfer required references to its current custodian.
 update public.items i set created_by=h.created_by from public.homes h where i.home_id=h.id and i.created_by=actor;
 delete from public.attachments where uploaded_by=actor and state='pending';
 update public.attachments a set uploaded_by=h.created_by from public.homes h where a.home_id=h.id and a.uploaded_by=actor;
 delete from public.invitations where invited_by=actor or email_hmac=homedue_private.email_tag(address);
 delete from homedue_private.photo_tickets where photo_tickets.actor=auth.uid();
 delete from auth.users where id=auth.uid();
 if not found then raise exception 'verified_account_required'; end if;
end $$;

create table homedue_private.scan_totals(
 month_ist date not null, environment text not null, model text not null, state text not null,
 requests bigint not null, input_tokens bigint not null, cached_tokens bigint not null,
 output_tokens bigint not null, incomplete_usage bigint not null, cost bigint not null,
 primary key(month_ist,environment,model,state)
);
alter table homedue_private.scan_totals enable row level security;
revoke all on homedue_private.scan_totals from public,anon,authenticated;

-- Aggregate in the same transaction as removal, including a user's account cascade.
create function homedue_private.count_removed_scan() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into homedue_private.scan_totals as t values(old.month_ist,old.environment,old.model,old.state,
  1,coalesce(old.input_tokens,0),coalesce(old.cached_tokens,0),coalesce(old.output_tokens,0),
  (old.input_tokens is null or old.output_tokens is null or old.cached_tokens is null)::int,old.cost)
 on conflict(month_ist,environment,model,state) do update set
  requests=t.requests+1,input_tokens=t.input_tokens+excluded.input_tokens,
  cached_tokens=t.cached_tokens+excluded.cached_tokens,output_tokens=t.output_tokens+excluded.output_tokens,
  incomplete_usage=t.incomplete_usage+excluded.incomplete_usage,cost=t.cost+excluded.cost;
 return old;
end $$;
create trigger tally_scan after delete on homedue_private.scan_events
 for each row execute function homedue_private.count_removed_scan();

create function homedue_private.expire_invitations() returns void language sql security definer set search_path='' as $$
 delete from public.invitations where expires_at<=now()-interval '30 days'
$$;
create function homedue_private.rollup_scans() returns void language plpgsql security definer set search_path='' as $$
begin
 delete from homedue_private.scan_events where coalesce(settled_at,started_at)<=now()-interval '90 days';
 delete from homedue_private.scan_months where month_ist<homedue_private.scan_month(now()-interval '90 days');
end $$;
revoke all on function homedue_private.expire_invitations(),homedue_private.rollup_scans(),
 homedue_private.check_inviter(),homedue_private.count_removed_scan(),
 public.home_lifecycle(uuid,text,text,uuid),public.erase_my_account(text) from public,anon,authenticated;
grant execute on function public.home_lifecycle(uuid,text,text,uuid),public.erase_my_account(text) to authenticated;
commit;
