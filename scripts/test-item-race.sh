#!/usr/bin/env bash
# Disposable CI Supabase instance only. Use two independent Postgres connections.
set -euo pipefail
[[ "$GITHUB_ACTIONS" == true ]]
sql() {
  docker exec -i supabase_db_home-due psql -U postgres -d postgres -XqAt -v ON_ERROR_STOP=1
}
sql <<'SQL'
insert into auth.users(id,email,email_confirmed_at) values
('40000000-0000-4000-8000-000000000001','edit@example.com',now());
set role authenticated;
set request.jwt.claim.sub='40000000-0000-4000-8000-000000000001';
select public.change_item(public.create_home('Concurrent edits'),'create',auth.uid(),0,
 '{"title":"Original","kind":"bill","due":"2027-01-01"}');
SQL
edit() {
  sql <<'SQL'
begin;
set local role authenticated;
set local request.jwt.claim.sub='40000000-0000-4000-8000-000000000001';
select public.change_item((public.home_list()->0->>'id')::uuid,'edit',auth.uid(),1,
 '{"title":"Updated","kind":"bill","due":"2027-01-02"}');
select pg_sleep(1);
commit;
SQL
}
logs=$(mktemp -d)
edit >"$logs/first" 2>&1 & first=$!
edit >"$logs/second" 2>&1 & second=$!
wins=0
if wait "$first"; then wins=$((wins+1)); else grep -q item_changed "$logs/first"; fi
if wait "$second"; then wins=$((wins+1)); else grep -q item_changed "$logs/second"; fi
[[ "$wins" == 1 ]]
