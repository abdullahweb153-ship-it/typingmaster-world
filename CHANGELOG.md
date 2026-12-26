# Changelog

## 2.0.0 – V2 features (branch `feature/typing-master-20-features`, not yet released)

### Added
- **Analytics & progress:** daily report, keyboard heatmap, smart learning path with weak-key drill, personal daily/weekly goals,
  performance comparison (week, month, last 10), certificate generator (PNG, unlocked by real results), weekly season board on the device.
- **Practice:** custom tests with share codes (`TMTEST1.`), practice playlists, five special challenges (coins on first pass),
  ghost replay of your last 30 runs, Urdu practice sentences.
- **Accessibility & language:** high contrast, wider spacing, plain background (no photos or 3D), screen size, Urdu menu with right-to-left layout.
- **Offline:** service worker (`sw.js`) caches the app shell; admin pages and runtime config are never cached.
- **Online (Supabase, `supabase/v2_features.sql`):** global tournaments, classroom (classes, assignments, progress),
  friends with friend codes, read-only spectating of race rooms, weekly season ranking and once-per-week payout,
  server-side scheduled publishing, and server anti-cheat on every timed result.
- **Admin:** module 21 "Scheduler & Tournaments" (online: server schedule and tournament creation; local: browser schedule).
- **V3 (`supabase/v3_features.sql`, additive):** server-issued certificates for signed-in players (eligibility checked by the server),
  public certificate verification page (`verify.html`) and a verification link on the PNG, cloud backup (one slot per account, restore asks first),
  battle invitations between accepted friends (invite, accept, lobby), teacher CSV report of assignment results, admin module 22
  "Online analytics" (platform totals, admin only), and an optional "Continue with Google" sign-in button (needs Supabase provider setup).
- **Tests:** `tests/v3_sql_test.sql` (40 checks) and `tests/v3_ui_test.py` (25 browser checks through the test bridge).

### Changed
- Results now carry keystroke totals, backspace counts, and a timeline, used for analytics, heatmap and replay.
- Suspicious results (perfect runs above 220 WPM) earn no XP or coins and are excluded from rankings.
- `tm_submit_result` keeps its signature. It now also checks timing and daily limits, and stores XP and a flag.
- Admin panel has 22 modules (was 20; module 21 added in V2, module 22 in V3).
- `loadContent` calls `tm_apply_due_publishes` first (best effort).

### Fixed
- Home screen Admin Login link restored (it was missing from the starting commit).
- `tests/run_all.sh` generates the offline runtime config before the browser tests.
- Multiplayer test: the generated `config.runtime.js` now receives the test's Supabase settings (it overrode them before).

### Security
- New tables have row-level security and no direct write grants; all writes go through checked functions.
- Friend codes, class codes and tournament text are only readable through functions that check membership or time windows.
- Admin-only functions are not executable by guests or signed-in non-admins (tested).

### Migrations
- `supabase/v2_features.sql` is additive and idempotent. It adds columns to `tm_scores` (`xp`, `flagged`) and `tm_players` (`friend_code`),
  creates the new tables listed in `docs/V2_FINAL_REPORT.md`, and replaces `tm_submit_result` with the same signature. It deletes nothing.

## V4 (part 1)
- Admin: certificate revoke/restore with reason; revoked players cannot reissue.
- Admin: searchable activity log (content, admins, tournaments, certificates).
- Setup: run `supabase/v4_admin.sql` in the Supabase SQL editor after v3.

## V4 part 2
- Mistake Review screen (Practice tools).
- Weekly seasons settle on the server via pg_cron.

## V4 Part 6
- Admin backup downloads can be encrypted; fixed two failing tests.

## V4 Part 7
Admin login and security history (planned item 6): Complete, Not Live Verified. Run supabase/v7_security_log.sql after v4_admin.sql (rollback: v7_rollback.sql). Online mode records sign-in, sign-out and refused non-admin accounts; wrong passwords are in Supabase Auth logs. Local mode records in this browser only.
No other features changed in this part.
Tests run: admin browser 75 passed, V7 SQL 5 of 5, V4.5 browser, Node suites. Game, V3 UI, features UI, social, multiplayer and older SQL suites were not rerun.

## V4 final
Current feature status, migration order, rollback and limitations: FINAL_RELEASE_NOTES.md.

## Security fixes
Run supabase/v8_security_fixes.sql and see SECURITY_AUDIT.md. Netlify now publishes dist/ (built by scripts/build-config.js).
