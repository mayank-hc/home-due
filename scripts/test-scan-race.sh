#!/usr/bin/env bash
# Disposable CI only. Test quota contention using independent connections.
set -euo pipefail
[[ "$GITHUB_ACTIONS" == true ]]
sql() {
  docker exec -i supabase_db_home-due psql -U postgres -d postgres -XqAt -v ON_ERROR_STOP=1
}
sql <<'SQL'
insert into auth.users(id,email,email_confirmed_at) values
('90000000-0000-4000-8000-000000000001','scan1@example.com',now()),
('90000000-0000-4000-8000-000000000002','scan2@example.com',now()),
('90000000-0000-4000-8000-000000000003','scan3@example.com',now());
insert into homedue_private.scan_workers values('preview',extensions.digest('fixture','sha256'),11);
set role authenticated;
set request.jwt.claim.sub='90000000-0000-4000-8000-000000000001';
select create_home('One');
select create_home('Two');
set request.jwt.claim.sub='90000000-0000-4000-8000-000000000002';
select create_home('Three');
set request.jwt.claim.sub='90000000-0000-4000-8000-000000000003';
select create_home('Four');
SQL
attempt(){
 sql <<SQL
set role authenticated;
set request.jwt.claim.sub='90000000-0000-4000-8000-00000000000$1';
select bill_scan((home_list()->$2->>'id')::uuid,'dispatch',gen_random_uuid(),'fixture',null);
SQL
}
logs=$(mktemp -d)
pids=()
for i in {1..11}; do
 attempt 1 "$((i%2))" >"$logs/$i" 2>&1 & pids+=($!)
done
wins=0
for i in "${!pids[@]}"; do
 if wait "${pids[i]}"; then wins=$((wins+1)); else grep -q scan_limit "$logs/$((i+1))"; fi
done
[[ "$wins" == 10 ]]
attempt 2 0 >"$logs/a" 2>&1 & a=$!
attempt 3 0 >"$logs/b" 2>&1 & b=$!
wins=0
if wait "$a"; then wins=$((wins+1)); else grep -q budget_limit "$logs/a"; fi
if wait "$b"; then wins=$((wins+1)); else grep -q budget_limit "$logs/b"; fi
[[ "$wins" == 1 ]]
[[ "$(sql <<<"select count(*) from homedue_private.scan_events where cost=0")" == 11 ]]
