begin;
select plan(7);
select ok(not has_table_privilege('authenticated','public.items','delete'),'No direct deletes');
select ok(not has_table_privilege('authenticated','public.occurrences','update'),'No direct updates');
select ok(not has_function_privilege('anon','public.list_items(uuid)','execute'),'No anonymous reads');
insert into auth.users(id,email,email_confirmed_at) values
('30000000-0000-4000-8000-000000000001','items@example.com',now());
set local request.jwt.claim.sub='30000000-0000-4000-8000-000000000001';
do $$begin
 perform set_config('test.home',public.create_home('Item test')::text,true);
 perform public.change_item(current_setting('test.home')::uuid,'create',auth.uid(),0,
 '{"title":"Filter","kind":"service","unit":"months","count":6,"due":"2028-02-29"}');
end$$;
select is(list_items(current_setting('test.home')::uuid)->0->>'basis','completion','Services anchored to completion');
select is(list_items(current_setting('test.home')::uuid)->0->>'due','2028-02-29','First occurrence exists');
select throws_ok($$select change_item(current_setting('test.home')::uuid,'delete',auth.uid(),0,'{}')$$,'P0001','item_changed','Stale delete fails');
select lives_ok($$select change_item(current_setting('test.home')::uuid,'complete',auth.uid(),1,'{}')$$,'Complete without payment');
select * from finish();
rollback;
