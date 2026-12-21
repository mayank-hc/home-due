create table public.blocked_domains (
  domain text primary key check (domain = lower(domain) and length(domain) between 1 and 253)
);
alter table public.blocked_domains enable row level security;
revoke all on public.blocked_domains from public, anon, authenticated;
grant select on public.blocked_domains to supabase_auth_admin;
create policy auth_reads_domains on public.blocked_domains for select
  to supabase_auth_admin using (true);

create function public.check_signup_domain(event jsonb)
returns jsonb language plpgsql stable security invoker
set search_path = ''
as $$
declare
  address text := lower(btrim(coalesce(event->'user'->>'email', '')));
  candidate text := split_part(address, '@', 2);
begin
  if address !~ '^[^@[:space:]]+@[a-z0-9-]+([.][a-z0-9-]+)+$'
     or length(address) > 254 then
    return jsonb_build_object('error', jsonb_build_object('http_code', 400,
      'message', 'Use a valid email address.'));
  end if;
  if not exists (select 1 from public.blocked_domains where domain = 'mailinator.com') then
    return jsonb_build_object('error', jsonb_build_object('http_code', 503,
      'message', 'Signup is temporarily unavailable.'));
  end if;
  while strpos(candidate, '.') > 0 loop
    if exists (select 1 from public.blocked_domains where domain = candidate) then
      return jsonb_build_object('error', jsonb_build_object('http_code', 403,
        'message', 'Please use a permanent email address.'));
    end if;
    candidate := substr(candidate, strpos(candidate, '.') + 1);
  end loop;
  return '{}'::jsonb;
end
$$;
revoke all on function public.check_signup_domain(jsonb) from public, anon, authenticated;
grant usage on schema public to supabase_auth_admin;
grant execute on function public.check_signup_domain(jsonb) to supabase_auth_admin;
