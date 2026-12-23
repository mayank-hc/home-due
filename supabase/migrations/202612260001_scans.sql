begin;
-- No deployment is enabled by this migration. A separately verified unbilled
-- project requires a server token hash and an explicit shared free request limit.
create table homedue_private.scan_workers(
 environment text primary key check(environment in ('preview','production')),
 token_hash bytea unique not null check(octet_length(token_hash)=32),
 free_limit integer not null check(free_limit between 1 and 1000000)
);
create table homedue_private.scan_months(
 user_id uuid not null references auth.users on delete cascade,
 month_ist date not null,
 used integer not null check(used between 0 and 10),
 primary key(user_id,month_ist)
);
create table homedue_private.ai_months(
 month_ist date primary key,
 used integer not null check(used>=0),
 cap integer not null default 0 check(cap=0),
 spent integer not null default 0 check(spent=0)
);
create table homedue_private.scan_events(
 user_id uuid not null references auth.users on delete cascade,
 home_id uuid not null,
 request_key uuid not null,
 month_ist date not null,
 environment text not null,
 state text not null default 'dispatched' check(state in ('dispatched','success','failed','limited','timeout')),
 model text not null default 'gemini-3.8-flash',
 price_version text not null default 'free-v1',
 cost integer not null default 0 check(cost=0),
 input_tokens integer check(input_tokens>=0),
 cached_tokens integer check(cached_tokens>=0),
 output_tokens integer check(output_tokens>=0),
 started_at timestamptz not null default clock_timestamp(),
 settled_at timestamptz,
 primary key(user_id,request_key)
);
alter table homedue_private.scan_workers enable row level security;
alter table homedue_private.scan_months enable row level security;
alter table homedue_private.ai_months enable row level security;
alter table homedue_private.scan_events enable row level security;
revoke all on homedue_private.scan_workers,homedue_private.scan_months,homedue_private.ai_months,homedue_private.scan_events from anon,authenticated,public;

create function homedue_private.scan_month(p_time timestamptz) returns date
language sql immutable set search_path='' as $$
 select date_trunc('month',p_time at time zone 'Asia/Kolkata')::date
$$;
revoke all on function homedue_private.scan_month(timestamptz) from public,anon,authenticated;

-- Reserve and debit in one short transaction immediately before dispatch.
-- No persistent holds or client-side refunds. Failed attempts remain charged.
create function public.bill_scan(p_home uuid,p_action text,p_key uuid,p_token text,p_usage jsonb)
returns integer language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=auth.uid();
 worker homedue_private.scan_workers%rowtype;
 period date;
 count_used integer;
begin
 perform homedue_private.verified_email();
 select * into worker from homedue_private.scan_workers where token_hash=extensions.digest(p_token,'sha256');
 if not found then raise exception 'scan_disabled'; end if;
 if p_action='settle' then
   update homedue_private.scan_events set state=p_usage->>'state',input_tokens=(p_usage->>'input')::integer,
    cached_tokens=(p_usage->>'cached')::integer,output_tokens=(p_usage->>'output')::integer,settled_at=clock_timestamp()
   where user_id=actor and request_key=p_key and home_id=p_home and state='dispatched' and environment=worker.environment
     and p_usage->>'state' in ('success','failed','limited','timeout');
   if not found then raise exception 'invalid_scan'; end if;
   return 0;
 end if;
 perform from public.members where home_id=p_home and user_id=actor and role in ('Owner','Editor') for share;
 if not found then raise exception 'access_denied'; end if;
 if p_action='status' then
   return 10-coalesce((select used from homedue_private.scan_months where user_id=actor
     and month_ist=homedue_private.scan_month(clock_timestamp())),0);
 end if;
 if p_action is distinct from 'dispatch' or p_key is null then raise exception 'invalid_scan'; end if;
 -- Take the pilot-wide lock before sampling IST, including when a request
 -- queued just before midnight resumes in the next month.
 perform pg_advisory_xact_lock(912601);
 period:=homedue_private.scan_month(clock_timestamp());
 insert into homedue_private.scan_events(user_id,home_id,month_ist,request_key,environment)
 values(actor,p_home,period,p_key,worker.environment) on conflict do nothing;
 if not found then raise exception 'scan_replayed'; end if;
 insert into homedue_private.scan_months as m(user_id,month_ist,used) values(actor,period,1)
 on conflict(user_id,month_ist) do update set used=m.used+1 where m.used<10 returning used into count_used;
 if not found then raise exception 'scan_limit'; end if;
 insert into homedue_private.ai_months as a(month_ist,used) values(period,1)
 on conflict(month_ist) do update set used=a.used+1 where a.used<worker.free_limit;
 if not found then raise exception 'budget_limit'; end if;
 return 10-count_used;
end $$;
revoke all on function public.bill_scan(uuid,text,uuid,text,jsonb) from public,anon;
grant execute on function public.bill_scan(uuid,text,uuid,text,jsonb) to authenticated;
commit;
