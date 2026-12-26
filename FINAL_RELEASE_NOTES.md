# Typing Master V4: release notes

## Feature audit
Based on the existing automated tests and limited code checks, not a line-by-line review. NLV = Not Live Verified (needs a live Supabase project or real devices).

| # | Feature | Status |
|---|---|---|
| 1, 2, 4 | Analytics, learning path, custom tests | COMPLETE |
| 7, 11, 12, 13 | Heatmap, goals, accessibility, ghost replay | COMPLETE |
| 16, 17, 18 | Playlists, comparison, special challenges | COMPLETE |
| 3, 5, 6, 8 | Tournaments, classroom, friends, certificates | NOT LIVE VERIFIED |
| 14, 15, 19, 20 | Spectator, seasons, scheduler, anti-cheat | NOT LIVE VERIFIED |
| 9, 21 | Multilingual, Urdu/RTL | PARTIAL: many messages and the admin panel are English |
| 10 | PWA / offline | NOT LIVE VERIFIED: offline use not tested in a real browser session |
| 22 | Push notifications | MISSING |
| 23 | Live tournament updates | PARTIAL: no automatic board refresh added |
| 24 | Certificate management | PARTIAL: revoke exists, no verification history |
| 25, 26 | Encrypted backup, automatic seasons | NOT LIVE VERIFIED |
| 27 | Campaigns | MISSING |
| 28, 29 | Extra languages, mobile gaming | PARTIAL |
| 30 | Admin logs and login history | NOT LIVE VERIFIED |
| 37 | Mistake review | PARTIAL: screen has no browser test |
| 31-36, 38-40 | No definition found in the project | NOT ASSESSED |

## Supabase migrations, in order
1. schema.sql
2. admin_security_hardening.sql
3. v2_features.sql
4. v3_features.sql
5. v4_admin.sql
6. v5_seasons.sql (needs pg_cron)
7. v7_security_log.sql

admin_security_audit.sql is a read-only check, not a migration (confirm before running).

## Configuration and deployment
Set the Supabase URL and anon key as described in DEPLOYMENT.md and SUPABASE_SETUP.md. Never put a service-role key in the site.

## Rollback
Back up the database first. Code: redeploy the previous build or check out 13e9edc / an earlier branch. Database: v7_rollback.sql removes the security log. Earlier migrations have no rollback script; restore from the database backup.

## Known limitations
Missing and partial items above. Tested only in Chromium with a local PostgreSQL stub of Supabase; Firefox, Safari and real phones were not tested.
