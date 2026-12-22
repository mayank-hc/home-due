begin;
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create schema homedue_private;
revoke all on schema homedue_private from public, anon, authenticated;

create table homedue_private.invite_key (
  singleton boolean primary key default true check (singleton),
  secret bytea not null default extensions.gen_random_bytes(32)
);
alter table homedue_private.invite_key enable row level security;
insert into homedue_private.invite_key default values;
revoke all on homedue_private.invite_key from public, anon, authenticated;

create table public.homes (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 60 and name !~ '[[:cntrl:]]'),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  timezone text not null default 'Asia/Kolkata'
);
create table public.members (
  home_id uuid not null references public.homes on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  role text not null check (role in ('Owner','Editor','Viewer')),
  joined_at timestamptz not null default now(),
  primary key (home_id,user_id)
);
create unique index one_owner on public.members(home_id) where role='Owner';
create index member_homes on public.members(user_id,home_id);
create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  home_id uuid not null references public.homes on delete cascade,
  email_hmac bytea not null,
  email_hint text not null,
  role text not null check (role in ('Editor','Viewer')),
  token_hash bytea unique not null,
  invited_by uuid not null references auth.users on delete restrict,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now()+interval '48 hours',
  accepted_at timestamptz,
  revoked_at timestamptz
);
create unique index pending_email on public.invitations(home_id,email_hmac)
  where accepted_at is null and revoked_at is null;
create index invitation_limits on public.invitations(invited_by,created_at);
alter table public.homes enable row level security;
alter table public.members enable row level security;
alter table public.invitations enable row level security;
-- No direct client table access. Only the scoped functions below can bypass RLS.
revoke all on public.homes,public.members,public.invitations from public,anon,authenticated;

create function homedue_private.verified_email() returns text
language plpgsql stable set search_path = '' as $$
declare address text;
begin
  select lower(btrim(email)) into address from auth.users
    where id=auth.uid() and email_confirmed_at is not null and deleted_at is null
      and (banned_until is null or banned_until<=now());
  if address is null or public.check_signup_domain(jsonb_build_object('user',jsonb_build_object('email',address))) ? 'error' then
    raise exception 'verified_account_required';
  end if;
  return address;
end $$;

create function homedue_private.email_tag(address text) returns bytea
language sql stable set search_path = '' as $$
  select extensions.hmac(convert_to(lower(btrim(address)),'UTF8'), secret, 'sha256')
  from homedue_private.invite_key
$$;

create function public.home_list() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform homedue_private.verified_email();
  return (select coalesce(jsonb_agg(jsonb_build_object(
    'id',h.id,'name',h.name,'role',me.role,
    'members',(select jsonb_agg(jsonb_build_object(
        'id',m.user_id,'role',m.role,'self',m.user_id=auth.uid(),
        'label',case when me.role='Owner' or m.user_id=auth.uid() then u.email
          else left(u.email,1)||'***@'||split_part(u.email,'@',2) end
      ) order by (m.role='Owner') desc,m.joined_at,m.user_id)
      from public.members m join auth.users u on u.id=m.user_id where m.home_id=h.id),
    'pending',case when me.role='Owner' then coalesce((
      select jsonb_agg(jsonb_build_object('id',i.id,'hint',i.email_hint,'role',i.role,'expires',i.expires_at)
        order by i.created_at)
      from public.invitations i where i.home_id=h.id and i.accepted_at is null
        and i.revoked_at is null and i.expires_at>now()),'[]'::jsonb) else '[]'::jsonb end
    ) order by h.created_at,h.id),'[]'::jsonb)
    from public.homes h join public.members me on me.home_id=h.id and me.user_id=auth.uid());
end $$;

create function public.create_home(p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare new_home uuid;
begin
  perform homedue_private.verified_email();
  insert into public.homes(name,created_by) values (btrim(p_name),auth.uid()) returning id into new_home;
  insert into public.members(home_id,user_id,role) values(new_home,auth.uid(),'Owner');
  return new_home;
end $$;

create function public.invite_member(p_home uuid,p_email text,p_role text,p_token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  actor text := homedue_private.verified_email();
  address text := lower(btrim(p_email));
  tag bytea := homedue_private.email_tag(address);
  invitation uuid;
begin
  if not exists(select 1 from public.homes where id=p_home and created_by=auth.uid()) then
    raise exception 'owner_required';
  end if;
  if address is null or address=actor or p_role not in ('Viewer','Editor')
     or p_token !~ '^[a-f0-9]{64}$'
     or public.check_signup_domain(jsonb_build_object('user',jsonb_build_object('email',address))) ? 'error'
  then raise exception 'invalid_invitation'; end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,1));
  if (select count(*) from public.invitations where invited_by=auth.uid() and created_at>now()-interval '1 hour')>=10
    then raise exception 'invite_limit'; end if;
  perform 1 from public.homes where id=p_home for update;
  if exists(select 1 from public.members m join auth.users u on u.id=m.user_id
    where m.home_id=p_home and lower(u.email)=address) then raise exception 'already_member'; end if;
  update public.invitations set revoked_at=now() where home_id=p_home and email_hmac=tag
    and accepted_at is null and revoked_at is null and expires_at<=now();
  if exists(select 1 from public.invitations where home_id=p_home and email_hmac=tag
    and accepted_at is null and revoked_at is null) then raise exception 'already_invited'; end if;
  insert into public.invitations(home_id,email_hmac,email_hint,role,token_hash,invited_by)
    values(p_home,tag,left(address,1)||'***@'||split_part(address,'@',2),p_role,
           extensions.digest(p_token,'sha256'),auth.uid()) returning id into invitation;
  return invitation;
end $$;

create function public.accept_invite(p_token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  address text := homedue_private.verified_email();
  invitation public.invitations;
begin
  select * into invitation from public.invitations where token_hash=extensions.digest(p_token,'sha256')
    and email_hmac=homedue_private.email_tag(address) and accepted_at is null
    and revoked_at is null and expires_at>clock_timestamp() for update;
  if not found or invitation.expires_at<=clock_timestamp() then raise exception 'invite_unavailable'; end if;
  insert into public.members(home_id,user_id,role) values(invitation.home_id,auth.uid(),invitation.role);
  update public.invitations set accepted_at=now() where id=invitation.id;
  return invitation.home_id;
end $$;

create function public.manage_member(p_home uuid,p_target uuid,p_action text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform homedue_private.verified_email();
  perform 1 from public.homes where id=p_home and created_by=auth.uid() for update;
  if not found then raise exception 'owner_required'; end if;
  if p_action='revoke' then
    update public.invitations set revoked_at=now() where id=p_target and home_id=p_home
      and accepted_at is null and revoked_at is null;
  elsif p_action='remove' then
    delete from public.members where home_id=p_home and user_id=p_target and role<>'Owner';
  elsif p_action in ('Editor','Viewer') then
    update public.members set role=p_action where home_id=p_home and user_id=p_target and role<>'Owner';
  else raise exception 'invalid_change'; end if;
  if not found then raise exception 'invalid_change'; end if;
end $$;

revoke all on all functions in schema homedue_private from public,anon,authenticated;
revoke all on function public.home_list(), public.create_home(text), public.invite_member(uuid,text,text,text),
  public.accept_invite(text), public.manage_member(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.home_list(), public.create_home(text), public.invite_member(uuid,text,text,text),
  public.accept_invite(text), public.manage_member(uuid,uuid,text) to authenticated;
commit;
