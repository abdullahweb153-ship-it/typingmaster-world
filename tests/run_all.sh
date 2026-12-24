#!/bin/bash
# Runs every automated test. Needs: Node 18+, Python 3 + Playwright, Google Chrome (/usr/bin/google-chrome),
# and PostgreSQL 16 listening on socket /tmp/pg port 5433 for the SQL + multiplayer tests (set PGHOST/PGPORT to change).
cd "$(dirname "$0")"; rm -f summary.txt
node ../scripts/build-config.js >/dev/null 2>&1   # offline runtime config (gitignored), as Netlify generates it at deploy
P="psql -h ${PGHOST:-/tmp/pg} -p ${PGPORT:-5433} -U ${PGUSER:-postgres}"
echo "Engine (node):      $(node engine_test.js | tail -1)" >> summary.txt
echo "Publish allowlist:  $(node publish_allowlist_test.js | tail -1)" >> summary.txt
echo "V2 features (node): $(node features_test.js | tail -1)" >> summary.txt
$P -q -c "drop database if exists tm_sql with (force)" -c "create database tm_sql" 2>/dev/null
$P -d tm_sql -q -f sb_stub.sql >/dev/null 2>&1; $P -d tm_sql -q -v ON_ERROR_STOP=1 -f ../supabase/schema.sql >/dev/null 2>&1 && $P -d tm_sql -q -v ON_ERROR_STOP=1 -f ../supabase/schema.sql >/dev/null 2>&1 || echo "SCHEMA INSTALL FAILED" >> summary.txt
$P -d tm_sql -q -f sql_test.sql 2>&1 | grep -E "PASS|FAIL|ERROR" | sed 's/.*NOTICE:  //' > sql_out.txt
echo "SQL (schema x2):    $(grep -c '^PASS' sql_out.txt) passed, $(grep -c -E '^FAIL|ERROR' sql_out.txt) failed" >> summary.txt
$P -d tm_sql -q -v ON_ERROR_STOP=1 -f ../supabase/admin_security_hardening.sql >/dev/null 2>&1 || echo "HARDENING FAILED" >> summary.txt
$P -d tm_sql -q -f admin_security_test.sql 2>&1 | grep -E "PASS|FAIL" | sed 's/.*NOTICE:  //' > out_admin_security_sql.txt
echo "Admin security SQL:  $(grep -c '^PASS' out_admin_security_sql.txt) passed, $(grep -c '^FAIL' out_admin_security_sql.txt) failed" >> summary.txt
[ -d node_modules/jsdom ] && node admin_security_frontend_test.js 2>&1 | grep -E "^(PASS|FAIL|FRONT)" > out_admin_security_frontend.txt && echo "Admin security page: $(tail -1 out_admin_security_frontend.txt)" >> summary.txt
[ -d ../node_modules/jsdom ] || [ -d node_modules/jsdom ] && echo "V4.4 backup+Urdu:   $(node v4p4_test.js | grep -c PASS) of 2 passed" >> summary.txt
for t in game_test features_ui_test social_online_test v3_ui_test admin_test multiplayer_test; do timeout 900 python3 $t.py > out_$t.txt 2>&1; echo "$t: $(grep -E 'passed' out_$t.txt | tail -1)" >> summary.txt; done
# V2 database layer: fresh database with stub + schema + v2 migration, then the V2 SQL tests
$P -c "drop database if exists tm_v2 with (force)" -c "create database tm_v2" 2>/dev/null
$P -d tm_v2 -q -f sb_stub.sql >/dev/null 2>&1; $P -d tm_v2 -q -v ON_ERROR_STOP=1 -f ../supabase/schema.sql >/dev/null 2>&1 || echo "SCHEMA FAILED (v2)" >> summary.txt
$P -d tm_v2 -q -v ON_ERROR_STOP=1 -f ../supabase/v2_features.sql >/dev/null 2>&1 || echo "V2 MIGRATION FAILED" >> summary.txt
$P -d tm_v2 -q -f v2_sql_test.sql 2>&1 | grep -E "PASS|FAIL" | sed 's/.*NOTICE:  //' > out_v2_sql.txt
echo "V2 SQL:             $(grep -c '^PASS' out_v2_sql.txt) passed, $(grep -c '^FAIL' out_v2_sql.txt) failed" >> summary.txt
$P -d tm_v2 -q -v ON_ERROR_STOP=1 -f ../supabase/v3_features.sql >/dev/null 2>&1 || echo "V3 MIGRATION FAILED" >> summary.txt
$P -d tm_v2 -q -f v3_sql_test.sql 2>&1 | grep -E "PASS|FAIL|ERROR" | sed 's/.*NOTICE:  //' > out_v3_sql.txt
echo "V3 SQL:             $(grep -c '^PASS' out_v3_sql.txt) passed, $(grep -c -E '^FAIL|ERROR' out_v3_sql.txt) failed" >> summary.txt
$P -d tm_v2 -q -v ON_ERROR_STOP=1 -f ../supabase/v4_admin.sql >/dev/null 2>&1 || echo "V4 MIGRATION FAILED"
echo "V4 SQL:             $($P -d tm_v2 -At -f v4_sql_test.sql 2>&1 | grep -c PASS) of 7 passed" >> summary.txt
# V5 seasons. With pg_cron preloaded, cron.database_name must be tm_v2.
$P -d tm_v2 -q -v ON_ERROR_STOP=1 -f ../supabase/v5_seasons.sql >/dev/null 2>&1 || echo "V5 MIGRATION FAILED" >> summary.txt
$P -d tm_v2 -q -c "delete from public.tm_season_awards; delete from public.tm_scores"   # throwaway db: isolate V5
$P -d tm_v2 -q -f v5_sql_test.sql 2>&1 | grep -E "PASS|FAIL|ERROR" | sed 's/.*NOTICE:  //' > out_v5_sql.txt
echo "V5 SQL:             $(grep -c '^PASS' out_v5_sql.txt) passed, $(grep -c -E '^FAIL|ERROR' out_v5_sql.txt) failed" >> summary.txt
echo "V4.5 browser:       $(timeout 120 python3 v4p5_browser_test.py 2>&1 | tail -1)" >> summary.txt
$P -d tm_v2 -q -v ON_ERROR_STOP=1 -f ../supabase/v7_security_log.sql >/dev/null 2>&1 || echo "V7 MIGRATION FAILED" >> summary.txt
echo "V7 SQL:             $($P -d tm_v2 -f v7_sql_test.sql 2>&1 | grep -c PASS) of 5 passed" >> summary.txt
$P -d tm_v2 -q -v ON_ERROR_STOP=1 -f ../supabase/v8_security_fixes.sql >/dev/null 2>&1 || echo "V8 MIGRATION FAILED" >> summary.txt
echo "V8 security SQL:    $($P -d tm_v2 -f v8_sql_test.sql 2>&1 | grep -c PASS) of 10 passed" >> summary.txt
echo "Security browser:   $(timeout 120 python3 security_fix_test.py 2>&1 | tail -1)" >> summary.txt
echo "Practice timer:     $(timeout 120 python3 practice_timer_test.py 2>&1 | tail -1)" >> summary.txt
cat summary.txt
