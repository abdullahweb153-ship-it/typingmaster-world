# Security audit: fixes for B1-B4

| Finding | State | Proof |
|---|---|---|
| B1 script from restored backup | Fixed | security_fix_test.py |
| B2 season reward claimed repeatedly | Fixed; duplicates reversed | v8_sql_test.sql; repair run on 7 seeded duplicates (1400 -> 200 coins, manual check) |
| B3 invented tournament result | Count and timing inventions rejected | v8_sql_test.sql, social_online_test.py |
| B4 practice, assignment, race | Hardened, not cheat-proof | v8_sql_test.sql (practice); multiplayer and V3 UI tests cover normal use. No dedicated test rejects a too-fast race update. |
| CSP and published files | Added | security_fix_test.py (local server, not Netlify) |

## Remaining risks
- A script can fetch an attempt and send the real text at a believable speed. Browser typing cannot fully prevent this.
- Practice results are still client counts, bounded by server time. Certificates rely on them.
- Race "correct characters" is still client-reported.
- Forged scores already stored are not removed.
- HTML insertion was spot-checked, not reviewed line by line. The CSP is the backstop, and applies only where `_headers` is honoured.
- Nothing verified on live Supabase or Netlify.

## Applying
1. Back up the database. Run `v8_security_fixes.sql` after v2_features.sql and v5_seasons.sql.
2. Deploy the new client at the same time: old cached clients cannot submit results, and the new client needs v8.
3. If an earlier SQL file is re-run, run v8 again.

Rollback: restore the database backup and the previous client. Reversed awards are listed in `tm_season_awards_reverted`.

## Practice timer fix and SQL review
- The practice attempt now starts on the first typed character (run, race, multiplayer, Word Rain), once per round. Leaving a screen abandons it. Proof: tests/practice_timer_test.py.
- Fixed in review: unused attempts could be stockpiled and aged. A new attempt now retires the previous one of the same kind (v8_sql_test.sql).
- Checked on local PostgreSQL with Supabase-style default grants: all public tables have RLS; v8 re-runs without errors; old count-based functions stay blocked.
- Anonymous users can execute tm_apply_due_publishes, tm_leaderboard, tm_verify_certificate (intended) and tm_typed_correct (a pure comparison, no data access).
- Re-running v2_features.sql re-opens the old functions until v8 is run again (confirmed).

### Migration order
1 schema.sql, 2 admin_security_hardening.sql, 3 v2_features.sql, 4 v3_features.sql, 5 v4_admin.sql, 6 v5_seasons.sql (needs pg_cron), 7 v7_security_log.sql, 8 v8_security_fixes.sql. There is no v6 file.

### Applying safely
1. Use a separate test project first. Back up the database.
2. New project: run all eight in order. Existing project: run only the files you have not applied yet, in order. Do not re-run schema.sql (it restores an older tm_submit_result).
3. Before v8, list weeks that will be reversed:
   `select date_trunc('week', week_start) wk, count(*) from tm_season_awards group by 1 having count(*) > 1;`
4. Run each file in the SQL editor and stop at the first error. v8 is one transaction.
5. Publish the new client at the same time as v8.
6. Check this returns false: `select has_function_privilege('authenticated','public.tm_tournament_submit(uuid,integer,integer,integer,integer,integer)','execute');`

### Remaining risks
- One attempt can still be left idle and then used for an invented practice result, up to 250 WPM and one hour.
- Practice counts and race accuracy are client-reported; a bot can send the real text at a believable speed.
- Playing in two tabs: the newer round retires the older one, which is then not recorded online.
- If the attempt request is delayed more than about 3 seconds, a short round can be rejected (kept on the device).
- Previously stored cheated scores remain. CSP depends on the host honouring _headers.
- Untested: live Supabase, pg_cron there, Netlify build, Firefox, Safari, real phones and touch keyboards. Not production-verified.
