begin;
select plan(6);
-- The Supabase CLI runner cannot assume the managed Auth role.
select ok(has_function_privilege('supabase_auth_admin','public.check_signup_domain(jsonb)','execute'),'Auth can call the hook');
select ok(has_table_privilege('supabase_auth_admin','public.blocked_domains','select'),'Auth can read domains');
select ok(exists (
  select 1 from pg_policies where schemaname = 'public' and tablename = 'blocked_domains'
    and policyname = 'auth_reads_domains' and cmd = 'SELECT' and 'supabase_auth_admin' = any(roles)
), 'Auth has a domain read policy');
select is(public.check_signup_domain('{"user":{"email":"a@Sub.MAILINATOR.com"}}')->'error'->>'http_code','403','reject disposable subdomain');
select is(public.check_signup_domain('{"user":{"email":"test@gmail.com"}}'),'{}'::jsonb,'allow regular address');
select ok(not has_function_privilege('anon','public.check_signup_domain(jsonb)','execute'),'hook not exposed');
select * from finish();
rollback;
