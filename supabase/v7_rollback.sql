-- Rollback of v7_security_log.sql (deletes the security history).
drop function if exists public.tm_security_record(text), public.tm_security_history();
drop table if exists public.tm_security_log;
