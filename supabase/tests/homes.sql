begin;
select plan(12);
insert into auth.users(id,email,email_confirmed_at) values
('10000000-0000-4000-8000-000000000001','first@example.com',now()),
('10000000-0000-4000-8000-000000000002','second@example.com',now());
select ok(not has_table_privilege('authenticated','public.members','update'),'No direct role edits');
select ok(not has_table_privilege('authenticated','public.invitations','select'),'Private invitations');
select ok(not has_function_privilege('anon','public.home_list()','execute'),'No anonymous access');
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000001';
do $$begin perform set_config('test.home',public.create_home('Test')::text,true);end$$;
select is(home_list()->0->>'role','Owner','Creator is Owner');
select throws_ok($$select manage_member(current_setting('test.home')::uuid,auth.uid(),'Viewer')$$,'P0001','invalid_change','Owner protected');
do $$begin perform invite_member(current_setting('test.home')::uuid,'second@example.com','Viewer',repeat('a',64));end$$;
select throws_ok($$select accept_invite(repeat('a',64))$$,'P0001','invite_unavailable','Wrong address');
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000002';
select is(home_list(),'[]'::jsonb,'Invitation alone grants nothing');
select is(accept_invite(repeat('a',64)),current_setting('test.home')::uuid,'Accept once');
select throws_ok($$select accept_invite(repeat('a',64))$$,'P0001','invite_unavailable','No replay');
select throws_ok($$select manage_member(current_setting('test.home')::uuid,auth.uid(),'Editor')$$,'P0001','owner_required','No self-promotion');
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000001';
select lives_ok($$select manage_member(current_setting('test.home')::uuid,'10000000-0000-4000-8000-000000000002','remove')$$,'Owner can remove');
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000002';
select is(home_list(),'[]'::jsonb,'Removal takes effect immediately');
select * from finish();
rollback;
