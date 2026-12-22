#!/usr/bin/env bash
# Disposable CI Supabase instance only. Use two independent Postgres connections.
set -euo pipefail
[[ "$GITHUB_ACTIONS" == true ]]
sql() {
  docker exec -i supabase_db_home-due psql -U postgres -d postgres -XqAt -v ON_ERROR_STOP=1
}
sql <<'SQL'
insert into auth.users(id,email,email_confirmed_at) values
('20000000-0000-4000-8000-000000000001','race-owner@example.com',now()),
('20000000-0000-4000-8000-000000000002','race-member@example.com',now());
set role authenticated;
set request.jwt.claim.sub='20000000-0000-4000-8000-000000000001';
select public.invite_member(public.create_home('Race'),'race-member@example.com','Editor',repeat('b',64));
SQL
accept() {
  sql <<'SQL'
begin;
set local role authenticated;
set local request.jwt.claim.sub='20000000-0000-4000-8000-000000000002';
select public.accept_invite(repeat('b',64));
select pg_sleep(1);
commit;
SQL
}
logs=$(mktemp -d)
accept >"$logs/first" 2>&1 & first=$!
accept >"$logs/second" 2>&1 & second=$!
wins=0
if wait "$first"; then wins=$((wins+1)); else grep -q invite_unavailable "$logs/first"; fi
if wait "$second"; then wins=$((wins+1)); else grep -q invite_unavailable "$logs/second"; fi
[[ "$wins" == 1 ]]
