# Typing Master – Ultimate Edition

A complete English typing game and learning platform: 10 game modes, a touch-typing finger system with animated hands, an English course, 100 levels, rewards, a 20-module admin panel and real multiplayer (optional online mode).

**Start:** open `index.html` in Google Chrome. You don't need to install anything or run a server, and it works without internet.

---

## 1. What is inside

| Area | Details |
|---|---|
| Main menu | Logo, Play Now, Game Modes, Learn Typing, Finger Training, Leaderboard, Achievements, Player Profile, Rewards & Shop, Settings, Admin Login. 3D floating keycaps (Three.js) over a NASA “Earth at night” photo. |
| 10 game modes | 1 Typing Practice (words / sentences / paragraphs × Beginner / Intermediate / Advanced) · 2 Word Rain · 3 Typing Racing · 4 Time Attack (30 / 60 / 120 s) · 5 Sentence Challenge · 6 Paragraph Challenge · 7 Endless Typing · 8 Finger Training · 9 Daily Challenge · 10 Multiplayer Race |
| Finger system | QWERTY keyboard with finger colours, two animated hands, next key + finger highlight, Shift-key hint, wrong-finger warnings, per-finger statistics, self-check. Lessons for the home, upper, bottom and number rows, special characters, each hand and each finger. |
| English course | Alphabet, capitals, common words, vocabulary (with meanings and examples), easy sentences, punctuation, numbers, special characters, advanced sentences and paragraphs. Each unit unlocks the next. |
| Player dashboard | Several players per device, profile picture, XP, coins, level, games, average and best WPM, accuracy, typing time, achievements, streaks, history, speed/accuracy chart, best WPM per mode, finger performance. |
| Rewards | 100 levels (curve set by the admin), XP, coins, 18 achievements, daily login rewards, 4 daily missions, performance bonuses, and 5 themes, 5 keyboard designs and 7 car skins to unlock. |
| Admin panel | `admin.html` – 20 modules (see §4). |
| Sound | Key sounds (click / typewriter / soft), correct, wrong, word, level-up, achievement, countdown and generated background music. Volume and mute settings. |
| Data | LocalStorage, export/import backup file, reset. |

### Game mode notes
- **Word Rain:** words fall towards the Earth. Every missed word costs a life. Speed and word length grow with your level, and a combo adds a multiplier. Special words: ⭐ gold (+1 life), 🧊 ice (freezes the rain for 3 s), 💣 bomb (clears the screen).
- **Typing Racing:** pick a track (photo background), a car and a race length. You get a 3-2-1 countdown with lights, a checkered finish line and a results screen.
  - Your car moves with every correct key, and the speed display is your live WPM.
  - Your rivals are clearly labelled: a **computer pace car** (speed set by the admin) and the **ghost of your own best race**. Real people race in mode 10.
- **Endless:** words never stop, and they get harder as your score grows. Every 5 correct words in a row raise the multiplier (up to ×10), and a mistake resets it. Your record is saved.
- **Daily Challenge:** everyone gets the same text on the same day: it is picked by the date, or the admin can schedule a text. Rewards come once per day, and your streak raises them.
- **Multiplayer Race:**
  - You create a private room and get a 5-letter code. Friends join with that code, the host starts, and the server runs the countdown.
  - Everyone types the same text, and a live board shows every player's progress.
  - The server checks all progress, rejecting impossible speeds or going backwards.
  - It needs the online mode (§5). **Without it, the game says so; it never shows fake players.**

## 2. How speed and accuracy are calculated
- **WPM** = (correct characters ÷ 5) ÷ minutes
- **Raw WPM** = (all typed characters ÷ 5) ÷ minutes
- **Accuracy** = correct keystrokes ÷ all keystrokes × 100. A mistake you fix with Backspace still counts as a mistake.
- The timer starts on the first key press and stops when you pause.
- Results faster than 250 WPM or shorter than 5 characters / 1.5 s give no rewards. The server applies the same check.

## 3. About finger detection (honest note)
A normal keyboard cannot tell which **physical finger** pressed a key, so the game never claims to. Instead it:
- shows which finger *should* press every key (standard touch-typing chart);
- warns when you press a key that belongs to a *different* finger (for example "you pressed K – that key belongs to your right middle finger; use your left index for F");
- keeps statistics per finger, meaning the accuracy of the keys each finger is responsible for;
- asks you to rate your own finger use after each lesson.

## 4. Admin panel (`admin.html`)
The Admin Login button opens `admin.html`.
- **First visit:** you create the first admin account (owner). The password needs 8+ characters with a letter and a number. There are **no admin passwords in the code**.
- **Security:**
  - Passwords are stored only as PBKDF2-SHA256 hashes (150,000 rounds, random salt).
  - 2 wrong password attempts lock the login in this browser for 30 seconds.
  - Sessions expire after 30 minutes of inactivity.
  - Every input is validated.
  - Every action is written to an activity log.
  - The panel itself requires login; security does not rely on hiding the button.
  - **No default username or password exists.** In online mode only server-verified admins get in (see §9).
- **Draft → Publish:** all content edits go into a draft. Press **Publish** to make them live for players, or **Discard draft** to undo.

Modules:
1. Dashboard Analytics
2. Player Management (edit coins/XP, reset, delete)
3. Admin Account Management (owners add/remove admins, change password)
4. Game Mode Management (enable/disable, speed, lives, timers, pace car, multipliers)
5. Level Management (number of levels, XP curve, difficulty multipliers)
6. English Words
7. Sentences
8. Paragraphs
9. Finger Lessons
10. Rewards & XP (incl. daily missions and login rewards)
11. Coins Management (give/remove coins, prices)
12. Achievements
13. Daily Challenge (schedule texts per date)
14. Leaderboard Management
15. Game Settings (defaults for new players)
16. Theme & Colour Management (with live preview)
17. Sound & Music
18. Announcements (banner on the home screen)
19. Reports & Statistics (CSV export)
20. Backup & Restore (and reset content to defaults)

> **Important:**
> - **Offline mode:** the admin panel and the published content live in *this browser* (LocalStorage). It protects the panel in this browser, but someone with full access to the computer's browser storage could still change data.
> - **Shared website:** use the online mode. Publishing is then allowed only to accounts in the `tm_admins` table, and the database enforces it (row-level security).

## 5. Online mode (optional, free) – real multiplayer, online leaderboard, server-checked results
1. Create a free project at <https://supabase.com>.
2. In the project, open **SQL Editor** and run `supabase/schema.sql`. It is safe to run twice and deletes no data.
   Then run `supabase/admin_security_hardening.sql` the same way (also safe to run twice), and then `supabase/v2_features.sql` (V2 online features, see §10), and finally `supabase/admin_security_audit.sql` – every row must say OK (see §9).
3. Set these environment variables in Netlify (Site configuration → Environment variables):
   - `SUPABASE_URL` = your Supabase Project URL
   - `SUPABASE_ANON_KEY` = your Supabase **publishable/anon public key**
   Never use the `service_role` or `sb_secret_` key in the browser.
4. Netlify runs `node scripts/build-config.js` during deployment and generates the ignored `config.runtime.js` file. Do not commit `.env` or `config.runtime.js`. For local development, copy `.env.example` to `.env`, add the same two values, then run `node scripts/build-config.js` before serving the site.
5. Sign up once in the game (Player Profile → Online account), then make yourself admin by running this once in the SQL Editor:
   `insert into public.tm_admins (user_id) select id from auth.users where email = 'you@example.com';`
6. Reload. These features now work:

   - Multiplayer rooms
   - The Online tab of the leaderboard
   - Server-checked results
   - Admin sign-in by e-mail, where publishing writes to the `tm_content` table and every player loads it
   - V2: Global Tournaments, Classroom, Friends, Spectate a race, weekly season settlement, and scheduled publishing (see §10)

Without step 3 everything else still works offline.

## 6. Your data
All progress is saved in **LocalStorage of this browser on this device**:
- Another browser, another computer or clearing your browser data does not have it.
- Use **Profile → Export backup** to keep a copy or move it, and **Import backup** to restore it.
- For accounts that follow you across devices, use the online mode.

## 7. Project structure
```
index.html            the game
admin.html            the admin panel
config.js             safe empty defaults; config.runtime.js is generated at deploy time
css/main.css          game styles (themes via CSS variables)
css/admin.css         admin layout
js/data/content.js    default words, sentences, paragraphs, vocabulary, lessons, achievements, unlockables, settings
js/core/              util, store (save system), rewards (levels/XP/coins), engine (typing + WPM), keyboard (+hands),
                      audio-fx (sounds, music, particles), online (Supabase), three-bg (3D menu), icons (Font Awesome bundle)
js/ui/                app (navigation, modal, top bar), screens (menus, profile, shop, settings, learn, finger)
js/modes/             run (practice, time, sentence, paragraph, endless, daily, lessons), rain, race, multi
js/admin/             admin (login, draft/publish, list editor), modules (the 21 modules, incl. Scheduler & Tournaments)
js/features/          progress (ledger, anti-cheat, goals, seasons, certificate rules), tools (analytics, heatmap, path, custom tests,
                      playlists, challenges, replay, accessibility), social (online tournaments, classroom, friends, spectate)
js/vendor/            three.min.js, supabase.js (official libraries, MIT licence)
assets/img/           real photos (see credits)
assets/icons/         Twemoji SVG icons + Font Awesome licence
assets/fonts/         Inter, Orbitron, JetBrains Mono (SIL OFL)
supabase/schema.sql   database tables, row-level security and checked functions
supabase/v2_features.sql  V2 tables and functions: anti-cheat v2, friends, classes, tournaments, seasons, spectating, scheduler
sw.js                 service worker (offline app shell; admin and Supabase never cached)
tests/                automated test scripts and fixtures
```

## 8. Credits and licences
- **Photos** (downloaded from the three.js examples repository on GitHub):
  - Earth at night, Earth and Moon – **NASA** (public domain)
  - Bridge, park, winter park, royal castle at night, Pisa street – **Humus / Emil Persson**, CC BY 3.0
  - Milky Way sky texture – three.js examples
- **Icons:** Font Awesome Free 6 (CC BY 4.0) and Twemoji by Twitter/X and contributors, `jdecked/twemoji` (CC BY 4.0, graphics).
- **Libraries:** three.js r158 (MIT), supabase-js (MIT).
- **Fonts:** Inter, Orbitron and JetBrains Mono (SIL Open Font License).
- **Texts:** all sentences, paragraphs and lessons were written for this game.

## SEO setup

- **Pages:** `index.html` (home, with the H1 "Improve Your Typing Speed with Free Online Typing Games") plus seven original content pages: `typing-practice.html`, `typing-speed-test.html`, `touch-typing-lessons.html`, `finger-placement-guide.html`, `word-rain-game.html`, `typing-racing.html`, `english-typing-learning.html`. Each has one H1, a unique title and description, a canonical URL, Open Graph and Twitter Card tags, FAQ content and JSON-LD (WebPage and FAQPage).
- **Before going live:** replace the placeholder domain `https://example.com` with your real HTTPS domain in `index.html`, the seven pages, `sitemap.xml` and `robots.txt`.
- **Search Console:** add the property, verify ownership with your own method, then submit `https://YOUR-DOMAIN/sitemap.xml`. No verification codes or tracking IDs are included.
- **Analytics:** none is included. Add one only if you want it, with your own ID.
- `admin.html` carries `noindex, nofollow` and is disallowed in `robots.txt`.
- The in-game headings are H2 so the home page has a single H1.


## 9. Admin security (read before going live)
- **The database is the lock, the page is only the door.** Hiding or protecting `admin.html` is never enough on its own: every admin action is enforced inside Supabase (row-level security + functions that first call `tm_is_admin()`). A visitor who opens the panel URL, edits the page or runs commands in the browser console still cannot read admin data or change anything.
- **Browser inspection deterrents are not security.** The game suppresses common right-click and keyboard shortcuts only as a deterrent. A normal website cannot prevent Chrome DevTools, browser menus, View Source, external tools or debugging, and the shortcut implementation cannot guarantee that every browser honors `preventDefault()`. Server authentication, RLS and server validation remain the real protection.
- **Three modes** (decided in `js/admin/admin.js`):
  - *online* – the generated `config.runtime.js` has your Supabase URL + publishable/anon key: only accounts listed in `tm_admins` are let in, and the server is asked on every load, every 30 seconds and before publishing. Local admin accounts and any stored/forged session are refused.
  - *local* – no Supabase AND opened from `file://` or `localhost`: the offline admin for your own computer.
  - *disabled* – no Supabase on a public website: the panel shows "switched off" and nobody can create an admin.
- **Making someone an admin** is only possible (a) in the Supabase SQL Editor: `insert into public.tm_admins (user_id) select id from auth.users where email = 'person@example.com';` or (b) from the panel by an existing admin (Admin Accounts → Online admins). Sign-up data, profile fields and the browser cannot promote anyone.
- **Removing an admin:** `delete from public.tm_admins where user_id = (select id from auth.users where email = 'person@example.com');` – access ends at the next server check (30 s at the latest).
- **Never** put the `service_role` key in `config.js` or in any file you deploy.
- Tests: `tests/admin_security_test.sql` (database, real PostgreSQL) and `tests/admin_security_frontend_test.js` (admin page in a simulated browser: `npm i jsdom@24`).

## 10. V2 features (what works where)

Run `supabase/v2_features.sql` after `schema.sql` (section 5). It is idempotent and deletes no data. Every write goes through a checked
function; tables are not writable directly. Tests for it: `tests/v2_sql_test.sql` (73 checks) and `tests/social_online_test.py`.

| # | Feature | Works without a server | Needs Supabase (v2 migration) |
|---|---------|------------------------|-------------------------------|
| 1 | Advanced analytics | Yes: profile report from your own valid games | – |
| 2 | Smart learning path | Yes: suggested level, weak-key drill, words/sentences/paragraph | – |
| 3 | Global tournaments | No | Yes: admin creates timed events; text shown when the window opens; best result per player; live board |
| 4 | Custom typing tests | Yes: create, play, share code (`TMTEST1.`), import with validation | – |
| 5 | Classroom mode | No | Yes: teacher creates a class and join code; assignments with due dates; student progress |
| 6 | Friends & social | No | Yes: friend codes; both sides accept; names and public numbers only |
| 7 | Keyboard heatmap | Yes: per-key error rates from valid games | – |
| 8 | Certificate generator | Yes: unlocked by real results (10 games at 90%+, one at 30+ WPM); PNG download (not verifiable online) | Yes, when signed in: the server issues a verifiable certificate (`verify.html`) |
| 9 | Multilingual typing | Partly: Urdu sentences, right-to-left layout, Urdu main menu labels. The rest of the interface is still English | – |
| 10 | Installable PWA / offline | Yes: service worker caches the app shell; the game opens with no network | – |
| 11 | Personal goals | Yes: daily and weekly targets | – |
| 12 | Accessibility & customisation | Yes: high contrast, wider spacing, plain background, screen size (Settings) | – |
| 13 | Ghost replay | Yes: replays two of your last 30 runs | – |
| 14 | Spectator mode | No | Yes: read-only view of a race room (polls every 1.5 s) |
| 15 | Weekly seasons | Yes: local ranking on this device, paid once per week | Yes: server ranking by XP; the top player of a finished week is paid once |
| 16 | Practice playlists | Yes: ordered list, completion ticked at 90%+ | – |
| 17 | Performance comparison | Yes: week/month/last-10 comparisons | – |
| 18 | Special challenges | Yes: five challenges, scored from real results, coins paid on first pass | – |
| 19 | Admin content scheduler | Local only: runs when the Scheduler screen opens in that browser | Yes: the server publishes due content itself (`tm_apply_due_publishes`) |
| 20 | Anti-cheat & score validation | Client checks: impossible speed and inconsistent counts earn nothing | Server checks: `tm_check_run` and `tm_run_is_suspect` on every result, tournament, and assignment |

Important limits:
- Anti-cheat is strong only on the server. Offline results are checked on the device, which a determined player can change.
- Server rules: a run must last at least 1.5 s and at most one hour; the correct characters cannot exceed the typed characters; WPM above 250 is rejected; a perfect run above 220 WPM is flagged (not ranked, no XP); at most one result every 2 seconds and 1000 per day.
- Weeks on the server start on Monday in UTC. On this device they start on Monday in local time.
- Spectating and tournaments need an active internet connection. Nothing is faked when the server is missing: those screens say so.
- Friend codes are random 8-character codes. There is no search by name, by design.
- Setting up Supabase is a manual step for the site owner (SQL Editor, environment variables). Nothing in this repository contains a service-role key.

For the complete change list and test results see `CHANGELOG.md` and `docs/V2_FINAL_REPORT.md`. Section 11 covers the V3 additions.

## 11. V3 features (setup and limits)

Run `supabase/v3_features.sql` after `supabase/v2_features.sql`. It is additive and idempotent and deletes no data. Tests:
`tests/v3_sql_test.sql` (40 checks, database layer) and `tests/v3_ui_test.py` (25 browser checks through the test bridge).

| Feature | Works without a server | Needs Supabase (v3 migration) |
|---------|------------------------|-------------------------------|
| Verifiable certificates | No: the PNG is still made on the device, marked as not verifiable | Yes: signed-in players get a server-issued certificate. The server checks its own runs: 10 unflagged runs with 100+ characters and 90%+ accuracy, best WPM 30+. Anyone can check a code at `verify.html`. The PNG prints the link. |
| Cloud backup | Use the file backup (Profile → Download backup) | Yes: one saved copy per account (up to 2 MB, saved at most every 10 s). Restoring asks first and replaces the local progress of the players in the backup. |
| Battle invitations | No | Yes: invite an accepted friend to a race room. Invitations last 15 minutes and at most 5 can be pending per 15 minutes. Accepting joins the room and opens the lobby. |
| Teacher report | No | Yes: the teacher downloads a CSV of assignment results (teacher only). Cells that begin with `= + - @` are escaped. |
| Online analytics (admin) | No | Yes: admin module 22 shows platform totals from the server. Players cannot read them. |
| Google sign-in | No | Yes, after setup (below). |

Setup for Google sign-in (site owner, once):
1. In Supabase, Authentication → Providers → Google: enable it and enter the Google OAuth client ID and secret from Google Cloud.
2. In Supabase, Authentication → URL configuration: set the site URL to your deployed address, and add the same address (with `/` at the end) to the redirect allow-list.
3. Nothing in the repository contains the Google secret. It is entered only in the Supabase dashboard.

Important limits:
- Google sign-in, the live Supabase project and the verification page on the real domain have not been tested against live services. The tests use a local PostgreSQL database with the same SQL and a stand-in client.
- Verification only proves that the server issued a code. A code can be revoked (`tm_certificates.revoked`) but there is no admin screen for it yet.
- Cloud backup stores the same data as the file backup: every player profile on this device and the settings. Only the signed-in account can read its backup. The backup is stored as plain data and is not encrypted.
- Push notifications, a complete Urdu translation of every screen, more typing languages and automatic refresh of the tournament board are not done. The rest of this list is in `docs/V2_FINAL_REPORT.md`.



## V4 setup
Run `supabase/v4_admin.sql` after the V3 migration.

See FEATURES.md, SUPABASE_SETUP.md and TEST_REPORT.md for V4 status.

## V4 Part 6
No new migrations. Encrypted backups need HTTPS, localhost or a local file (Web Crypto). Passphrases cannot be recovered.

## V4 Part 7
Admin login and security history (planned item 6): Complete, Not Live Verified. Run supabase/v7_security_log.sql after v4_admin.sql (rollback: v7_rollback.sql). Online mode records sign-in, sign-out and refused non-admin accounts; wrong passwords are in Supabase Auth logs. Local mode records in this browser only.
No other features changed in this part.
Tests run: admin browser 75 passed, V7 SQL 5 of 5, V4.5 browser, Node suites. Game, V3 UI, features UI, social, multiplayer and older SQL suites were not rerun.

## V4 final
Current feature status, migration order, rollback and limitations: FINAL_RELEASE_NOTES.md.
