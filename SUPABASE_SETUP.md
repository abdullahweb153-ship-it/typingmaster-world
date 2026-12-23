# Run order (SQL Editor)
schema.sql, admin_security_hardening.sql, v2_features.sql, v3_features.sql, v4_admin.sql, v5_seasons.sql
Enable the pg_cron extension (Database > Extensions) before v5_seasons.sql.
Rollback for v5 is in the last line of that file.
