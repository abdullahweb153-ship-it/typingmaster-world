# Deployment
Back up the database, run the SQL in SUPABASE_SETUP.md, then deploy the site as before. Nothing has been deployed.

## V4 Part 6
No new migrations. Encrypted backups need HTTPS, localhost or a local file (Web Crypto). Passphrases cannot be recovered.

## V4 Part 7
Admin login and security history (planned item 6): Complete, Not Live Verified. Run supabase/v7_security_log.sql after v4_admin.sql (rollback: v7_rollback.sql). Online mode records sign-in, sign-out and refused non-admin accounts; wrong passwords are in Supabase Auth logs. Local mode records in this browser only.
No other features changed in this part.
Tests run: admin browser 75 passed, V7 SQL 5 of 5, V4.5 browser, Node suites. Game, V3 UI, features UI, social, multiplayer and older SQL suites were not rerun.

## V4 final
Current feature status, migration order, rollback and limitations: FINAL_RELEASE_NOTES.md.

## Security fixes
Run supabase/v8_security_fixes.sql and see SECURITY_AUDIT.md. Netlify now publishes dist/ (built by scripts/build-config.js).
