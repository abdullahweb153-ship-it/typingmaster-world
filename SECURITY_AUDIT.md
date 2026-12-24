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
