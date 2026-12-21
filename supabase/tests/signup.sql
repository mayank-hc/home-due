begin;
select plan(3);
set local role supabase_auth_admin;
select is(public.check_signup_domain('{"user":{"email":"a@Sub.MAILINATOR.com"}}')->'error'->>'http_code','403','reject disposable subdomain');
select is(public.check_signup_domain('{"user":{"email":"test@gmail.com"}}'),'{}'::jsonb,'allow regular address');
reset role;
select ok(not has_function_privilege('anon','public.check_signup_domain(jsonb)','execute'),'hook not exposed');
select * from finish();
rollback;
