# V4 part 2 test run
Passed: engine 32/32, features 36/36, mistake capture test, V4 SQL 7/7, V5 SQL 4/4.
Not run: browser, multiplayer and page tests (Google Chrome not available), older SQL suites, mobile/desktop layout, offline.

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
## V4 Part 5 test run (local, Chromium, PostgreSQL 16)
Node: engine 32, V2 features 36, security_frontend, mistakes, v4p4: pass.
SQL: schema 44, admin security 46, V2 73, V3 40, V4 7/7, V5 4: pass.
Browser: game 89, features UI 17, social 16, V3 UI 25, multiplayer 17, V4.5 8: pass.
FAILING: admin_test (70 passed, 1 failed: "22 admin modules" count check; it also fails on 17915bb).
admin_security_frontend_test.js stops with a harness TypeError, here and on 17915bb.
The full run_all.sh exceeded the 290s tool limit, so suites were run in batches.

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

## Final run (V4 final branch)
| Suite | Passed |
|---|---|
| Engine / V2 features | 32 / 36 |
| SQL schema / admin security / V2 / V3 | 44 / 46 / 73 / 40 |
| SQL V4 / V5 / V7 | 7 / 4 / 5 |
| Game / admin / features UI | 89 / 75 / 17 |
| V3 UI / social / multiplayer / Urdu-RTL-backup | 25 / 16 / 17 / 8 |
| Admin security front-end / browser deterrents | 18 / 9 |

Encryption and mistake tests also passed. Run in batches (game test detached). Not run: live Supabase, Firefox, Safari, real devices.

## Security fixes run (local Chromium and PostgreSQL 16)
SQL: schema 44, admin security 46, V2 73, V3 40, V4 7, V5 4, V7 5, V8 9: all passed.
Browser: game 89, admin 75, features UI 17, V3 UI 25, social 16, multiplayer 17, V4.5 8, security regression 11: all passed.
Node: engine 32, V2 features 36, V4.4, mistakes, security front-end 9, admin security front-end 18: passed.
Not run: live Supabase, Netlify build, Firefox, Safari, real phones. Suites ran in batches.
Test changes: multiplayer, social and V3 UI tests now load v8; two calls updated to the new attempt-based functions.

## Practice timer fix run
Passed: SQL schema 44, admin security 46, V2 73, V3 40, V4 7, V5 4, V7 5, V8 10. Browser: game 89, admin 75, features UI 17, V3 UI 25, social 16, multiplayer 17, V4.5 8, security 11, practice timer 14. Node: engine 32, V2 features 36, V4.4, mistakes, security front-end 9, admin security front-end 18.
Failed in final run: none. During work: V3 UI failed because tests/bridge.py picked an arbitrary overload (fixed in the bridge).
Not run: live Supabase, Netlify, Firefox, Safari, real devices. Suites ran in batches. Word Rain submission is tested against a fake server; a full race submission is not.

Final verification: all suites above rerun; practice timer 14 passed (adds a Word Rain submission check after idle time). Fresh migration with v8 applied twice on local PostgreSQL: passed.

## Publishing allowlist fix
scripts/build-config.js now publishes an explicit list of root files and only expected file types from css/, js/ and assets/. It fails if a required file is missing.
Passed: publish allowlist 19, security browser 11, engine 32, V2 features 36, mistakes, V4.4 2, security front-end 9, admin security front-end 18; 10 pages of dist/ loaded under the CSP with no errors.
Not run: SQL, game and other browser suites (no changes to the code they cover), live Netlify build, live Supabase.
