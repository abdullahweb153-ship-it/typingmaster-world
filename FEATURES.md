# Feature status (V4 part 2). "Earlier" = built in an earlier version and not re-audited in this round.
| Features | Status |
|---|---|
| 1-8, 10-20 (original) | Earlier; online parts Not Live Verified |
| 9, 21 Urdu / RTL | Partial |
| 22 Push notifications | Missing |
| 23 Live tournaments | Partial |
| 24 Certificate management | Partial (no verification history), Not Live Verified |
| 25 Encrypted backup | Partial (cloud backup exists; no client-side encryption) |
| 26 Automatic seasons | Server settlement done; needs pg_cron, Not Live Verified |
| 27-29 Campaigns, languages, mobile | Not completed |
| 30 Admin logs | Partial (no login history) |
| 37 Mistake review | Done; screen not browser tested |
| 31-36, 38-40 | Not done as new V4 work; existing overlap not audited |

## V4 Part 3
- V5 SQL tests added to tests/run_all.sh; all SQL suites pass on local PostgreSQL 16.
- pg_cron: tested locally (job registered; a temporary 5-second probe job ran successfully). Not verified on a live Supabase project.
- Browser and multiplayer tests not run (Google Chrome unavailable). Mistake Review screen still has no browser test.
- Tasks 1-10 (Urdu/RTL, push, encrypted backup, tournaments, certificate history, login history, mobile, scheduler, features 31-40): no changes in this part.

## V4 Part 4
- 25 Encrypted backup: cloud backup is encrypted in the browser (AES-256-GCM, PBKDF2). Older unencrypted cloud copies still restore and stay unencrypted until saved again. File download backup is not encrypted. Not Live Verified.
- 9, 21 Urdu / RTL: still Partial. Common buttons, headings and labels translate; paragraphs, messages, placeholders, composed labels and the admin panel remain English. RTL layout not browser verified.

## V4 Part 5 status
| Task | Status |
|---|---|
| 1 Urdu everywhere | Partial (unchanged from Part 4) |
| 2 RTL | Partial: direction and 375px Settings width tested only |
| 3 Push notification center | Not done in this part |
| 4 Encrypted backup download | Done for player backup (optional passphrase); admin backup is not encrypted |
| 5 Live tournament updates | Not done in this part |
| 6 Certificate verification history | Not done in this part |
| 7 Admin login/security history | Not done in this part |
| 8 Mobile gaming | Not done in this part (width check only) |
| 9 Scheduler automation | Not done in this part |
| 10 Features 31-40 | Not done in this part |

No new database migrations.

## V4 Part 6
| Item | Status |
|---|---|
| Admin test and security harness failures | Complete (stale test setup) |
| Admin backup encryption | Complete, Not Live Verified (required when admin accounts are included) |
| Urdu, RTL | Partial |
| Mobile gaming, scheduler automation, tournaments | Partial / unchanged in this part |
| Push notifications, certificate history, admin login history | Missing |
| Features 31-40 | Not audited or changed in this part |

Tests: game 89, admin 74, V3 UI 25, features UI 17, social 16, multiplayer 17, V4.5 8, admin security front-end 18, node suites, V2-V5 SQL: pass. Schema and admin security SQL not rerun (no SQL changes). Dev dependency: jsdom@24.

## V4 Part 7
Admin login and security history (planned item 6): Complete, Not Live Verified. Run supabase/v7_security_log.sql after v4_admin.sql (rollback: v7_rollback.sql). Online mode records sign-in, sign-out and refused non-admin accounts; wrong passwords are in Supabase Auth logs. Local mode records in this browser only.
No other features changed in this part.
Tests run: admin browser 75 passed, V7 SQL 5 of 5, V4.5 browser, Node suites. Game, V3 UI, features UI, social, multiplayer and older SQL suites were not rerun.

## V4 final
Current feature status, migration order, rollback and limitations: FINAL_RELEASE_NOTES.md.
