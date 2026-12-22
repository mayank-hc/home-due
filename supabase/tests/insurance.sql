begin;
select plan(7);
select ok(not has_table_privilege('authenticated','public.insurance_details','update'),'No direct writes');
select ok(not has_function_privilege('anon','public.read_policy(uuid,uuid,integer)','execute'),'No anonymous reveal');
select ok(not has_function_privilege('authenticated','homedue_private.change_item(uuid,text,uuid,integer,jsonb)','execute'),'No bypass of item wrapper');
insert into auth.users(id,email,email_confirmed_at) values
('50000000-0000-4000-8000-000000000001','owner5@example.com',now()),
('50000000-0000-4000-8000-000000000002','other5@example.com',now());
set local request.jwt.claim.sub='50000000-0000-4000-8000-000000000001';
do $$begin
 perform set_config('test.home',public.create_home('Test policy')::text,true);
 perform public.change_item(current_setting('test.home')::uuid,'create',auth.uid(),0,
  jsonb_build_object('kind','insurance','title','Sample','due','2029-01-01','amount',7100000,
    'insurer','Example','cover',50000000,'policyCipher',repeat('p',44),'peopleCipher',repeat('n',44),'keyVersion',1));
end$$;
select is(list_items(current_setting('test.home')::uuid)->0->>'amount','7100000','Premium once');
select is(list_items(current_setting('test.home')::uuid)->0->>'cover','50000000','Separate cover');
set local role authenticated;
select is((select count(*)::int from public.insurance_details),1,'Owner can read ciphertext');
set local request.jwt.claim.sub='50000000-0000-4000-8000-000000000002';
select is((select count(*)::int from public.insurance_details),0,'RLS hides policy from outsider');
reset role;
select * from finish();
rollback;
