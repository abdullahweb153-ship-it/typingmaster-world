# Typing Master V2 – Final development report

Branch: `feature/typing-master-20-features` (based on `13e9edc`, the starting commit, which is unchanged).
Status: committed locally. **Not pushed and not deployed.** Pushing and deploying need the owner's explicit permission.

## 1. Feature status (20 features)

| # | Feature | Status | Verified by |
|---|---------|--------|-------------|
| 1 | Advanced analytics | Complete (local) | features_test.js, game_test |
| 2 | Smart learning path | Complete (local) | features_test.js, features_ui_test |
| 3 | Global tournaments | Complete; needs live Supabase | v2_sql_test (T1–T11), social_online_test |
| 4 | Custom typing tests | Complete (local) | features_ui_test (share round-trip, import validation) |
| 5 | Classroom mode | Complete; needs live Supabase | v2_sql_test (C1–C15), social_online_test |
| 6 | Friends & social | Complete; needs live Supabase | v2_sql_test (F1–F9), social_online_test |
| 7 | Keyboard heatmap | Complete (local) | features_ui_test |
| 8 | Certificate generator | Complete (local) | features_test.js (rules), features_ui_test (panel) |
| 9 | Multilingual typing | **Partial**: Urdu sentences, RTL layout, Urdu menu labels. Rest of UI still English | features_ui_test (RTL + persistence) |
| 10 | Installable PWA / offline | Complete: service worker shell cache; offline reload tested | features_ui_test (registration, offline reload) |
| 11 | Personal goals | Complete (local) | features_test.js, features_ui_test |
| 12 | Accessibility | Complete (local) | features_ui_test |
| 13 | Ghost replay | Complete (local, last 30 runs) | features_ui_test |
| 14 | Spectator mode | Complete (read-only, polling); needs live Supabase | v2_sql_test (W1–W6), social_online_test |
| 15 | Weekly seasons | Complete: local ranking + server ranking and payout; needs live Supabase for server | features_test.js, v2_sql_test (S1–S6) |
| 16 | Practice playlists | Complete (local) | features_ui_test |
| 17 | Performance comparison | Complete (local) | features_ui_test |
| 18 | Special challenges | Complete (local) | features_ui_test (challenge pass and reward) |
| 19 | Admin content scheduler | Complete: server publishes due content; local schedule runs on opening the Scheduler screen | admin_test (local scheduler), v2_sql_test (P1–P7) |
| 20 | Anti-cheat & score validation | Complete: client checks + server checks on results, tournaments and assignments | features_test.js, v2_sql_test (A1–A9, C11, T-automated) |

Phase 4 and Phase 5 items are covered by the rows above. Deployment preparation is covered in section 5.

## 2. Not complete / known limits (honest list)
- **Live Supabase not verified.** All online features were tested against a local PostgreSQL 16 with a Supabase-compatible
  stub (`tests/sb_stub.sql`) and the real SQL in `supabase/v2_features.sql`. The hosted Supabase service (its own auth, PostgREST
  and default grants) has not been tested. Run the post-deploy checks in section 4 before relying on it.
- **Urdu** (feature 9) is partial: the main menu and Urdu sentences only. A full Urdu translation of every screen was not done.
- **Client-side anti-cheat** can be bypassed on offline or local results. The server rules are the real protection, and only for online features.
- **Local scheduler** (feature 19 without a server) runs only when the admin opens the Scheduler screen in that browser.
- **Seasons on the server** are settled manually: a signed-in player presses "Settle last week" (the payout is once per week). There is no scheduled job, so the server does not settle weeks by itself.
- **Time zones:** server weeks start Monday UTC; device weeks start Monday local time.
- **Admin accounts:** the first admin is still created by hand in SQL (as before).
- No real users, tournaments or results were created. All test data lives in throwaway test databases.

## 3. Migrations (additive, idempotent, nothing deleted)
File: `supabase/v2_features.sql`. Run after `schema.sql`.
- Columns: `tm_scores.xp`, `tm_scores.flagged`, `tm_players.friend_code` (unique index; existing players get codes).
- Tables: `tm_friendships`, `tm_classes`, `tm_class_members`, `tm_assignments`, `tm_assignment_results`, `tm_tournaments`,
  `tm_tournament_entries`, `tm_season_awards`, `tm_scheduled_publish`. All have RLS on and no direct grants for signed-in users or guests.
- Functions (replaced or new): `tm_submit_result` (same signature, stricter), `tm_check_run`, `tm_run_is_suspect`, `tm_require_user`,
  `tm_ensure_member`, friend, class, assignment, tournament, season, spectate, and scheduler functions. Anon may only execute `tm_apply_due_publishes`.
- Rollback: the migration adds, it does not remove. To undo the features, drop the new functions and tables manually. Data in `tm_scores` is kept.

## 4. Post-deploy checks (run once after the migration on the live project)
1. In the SQL Editor run `select count(*) from public.tm_tournaments;` as the owner: it must work (returns 0 on a new project).
2. Sign in as a normal player in the app, open Global Tournaments: the sign-in and list must appear with no error.
3. As an admin, create a test tournament 10 minutes long, check it appears, then delete it in the SQL Editor (`delete from public.tm_tournaments where title = '...'`).
4. Confirm the `supabase/admin_security_audit.sql` rows say OK, then run `supabase/v2_features.sql` checks in `tests/v2_sql_test.sql` against a copy of the project, not the live database.

## 5. Deployment preparation
- `_headers`: `/sw.js` is served with `no-cache`; admin paths and `config.runtime.js` keep their rules.
- Netlify: no build changes. `scripts/build-config.js` still generates `config.runtime.js` from environment variables; no service-role key is used in the browser.
- Service worker cache name is `tm-shell-v4` (bumped in V3). Bump it whenever shell files change.
- No secrets are committed. `config.runtime.js`, `.env` and test outputs are excluded (see `.gitignore`).

## 6. Test results (last full run, `tests/run_all.sh`)
| Suite | Result |
|-------|--------|
| Engine (Node) | 32 passed, 0 failed |
| V2 progress logic (Node) | 36 passed, 0 failed |
| Schema SQL | 44 passed, 0 failed |
| Admin security SQL | 46 passed, 0 failed |
| V2 SQL (`v2_sql_test.sql`) | 73 passed, 0 failed |
| Game UI (browser) | 89 passed, 0 failed |
| V2 UI (browser, incl. offline) | 17 passed, 0 failed |
| Social online (browser, real SQL) | 16 passed, 0 failed |
| Admin panel (browser) | 71 passed, 0 failed |
| Multiplayer (browser, real SQL) | 17 passed, 0 failed |

## 7. Bugs found during this phase (all fixed)
- `tm_season_close` called a function as a bare statement (needs `PERFORM`). Fixed.
- Friend requests: asking a second time returned "accepted" even when the request was still waiting for the other person. Fixed.
- Tournament and assignment ranks sorted as text ("10" before "2"). Fixed with a numeric sort.
- Test-only issues: a leftover role from the previous test section, a grant that re-opened revoked tables, and a race reading a friend code before it loaded.
- Multiplayer test: the generated `config.runtime.js` overrode the test's Supabase config.
- Server anti-cheat correctly rejected a test run typed in under 1.5 s and one above 250 WPM; the test now types at a human pace.

## 8. V3 addendum (client code, tests and setup)

### What was added
- **Verifiable certificates:** signed-in players get a server-issued certificate (`tm_certificate_issue`). The server decides eligibility from its own runs. The PNG prints a verification link. `verify.html` checks any code through `tm_verify_certificate` with the publishable key only.
- **Cloud backup:** profile panel with Save and Restore (`tm_backup_save`, `tm_backup_load`). Restoring asks first. Code: `js/features/cloud.js`.
- **Battle invitations:** Friends screen has "Invite to race" for accepted friends and a "Race invitations" inbox (accept or decline). Accepting joins the room and opens the lobby on it. The lobby also prefills the code box for invitations that need a manual join.
- **Teacher report:** class screen has "Download report (CSV)" for the teacher. Cells that begin with `= + - @` are escaped.
- **Admin module 22 "Online analytics":** platform totals from `tm_admin_stats`. Local mode shows a notice instead.
- **Google sign-in:** "Continue with Google" in both sign-in boxes. Calls `TM.Online.signInGoogle()`.

### Test results (clean full run, `tests/run_all.sh`)
| Suite | Result |
|-------|--------|
| Engine (Node) | 32 passed, 0 failed |
| V2 progress logic (Node) | 36 passed, 0 failed |
| Schema SQL | 44 passed, 0 failed |
| Admin security SQL | 46 passed, 0 failed |
| Game UI (browser) | 89 passed, 0 failed |
| V2 UI (browser, incl. offline) | 17 passed, 0 failed |
| Social online (browser, real SQL) | 16 passed, 0 failed |
| V3 UI (browser, real SQL through the bridge) | 25 passed, 0 failed |
| Admin panel (browser) | 71 passed, 0 failed |
| Multiplayer (browser, real SQL) | 17 passed, 0 failed |
| V2 SQL (`v2_sql_test.sql`) | 73 passed, 0 failed |
| V3 SQL (`v3_sql_test.sql`) | 40 passed, 0 failed |
| **Total** | **506 passed, 0 failed** |

The V3 UI test was also run three times in a row with the same result (25/25 each time).

### Bugs found while building V3 (all fixed)
- The V3 UI test first matched the room code in the invitation list before the join had finished. The test now waits for the lobby ("Waiting room").
- The V3 SQL test used direct table reads from the signed-in role (denied) and a helper that cannot return UUIDs. Both were test bugs; the test now reads IDs through an owner-side helper.
- The V3 SQL test users used the same email addresses as the V2 test users. `on conflict do nothing` skipped the inserts silently and the foreign keys then failed. The V3 test now uses its own email addresses.
- Two icon names do not exist in the bundled set (icons fail silently). Replaced with existing icons.
- The admin browser test expected 21 modules; it now expects 22.
- The admin note first claimed that flagged runs are excluded from all rankings. The SQL only excludes them from seasons and certificates, so the note now says that.
- The local test database server stopped twice during this work (test environment only). It was restarted with the same command as before.

### Setup the site owner must do (not automated, no credentials in the repository)
1. Run `supabase/schema.sql`, then `supabase/v2_features.sql`, then `supabase/v3_features.sql` in the Supabase SQL Editor. All three are idempotent.
2. Google sign-in: enable the Google provider in Supabase Authentication with a Google OAuth client, and set the site URL and redirect allow-list to the deployed address (see README section 11).
3. Check `verify.html` on the deployed site with a real certificate code (for example, through the Profile page of a signed-in player).

### Not verified and not done
- **Not verified against live services:** the hosted Supabase project, the Google provider, and `verify.html` on the real domain. Everything was tested against local PostgreSQL with the same SQL, through a stand-in client and the test bridge.
- **Not done:** push notifications (needs a push service and keys), a complete Urdu translation of every screen, more typing languages, automatic refresh of the tournament board (it still needs a manual reload), and an admin screen to revoke certificates (the column exists; the code is not wired).
- **Known limits:** verification proves only that the server issued the code. Cloud backup is stored as plain data, not encrypted.
