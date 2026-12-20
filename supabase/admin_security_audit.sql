-- Typing Master – ADMIN SECURITY AUDIT (read-only: changes nothing). Run in Supabase → SQL Editor and read the "verdict" column.
-- Every row should say OK. "FIX NEEDED" means: run supabase/admin_security_hardening.sql. "CHECK" means: look at it yourself.
select 'A. Row Level Security' as section, c.relname::text as item, case when c.relrowsecurity then 'RLS is ON' else 'RLS is OFF' end as detail,
       case when c.relrowsecurity then 'OK' else 'FIX NEEDED' end as verdict
  from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r'
union all
select 'B. Policies', tablename || ' / ' || policyname, cmd || ' for ' || array_to_string(roles, ',') || ' where ' || coalesce(qual, '(always)'),
       case when cmd <> 'SELECT' then 'FIX NEEDED'
            when tablename in ('tm_admins', 'tm_scores', 'tm_rooms', 'tm_room_players') then 'FIX NEEDED'
            when (tablename = 'tm_players' and policyname = 'read own player') or (tablename = 'tm_content' and policyname = 'read published content') then 'OK'
            else 'CHECK' end
  from pg_policies where schemaname = 'public' and tablename like 'tm\_%'
union all
select 'C. Browser table rights', table_name::text || ' → ' || grantee::text, string_agg(privilege_type, ', ' order by privilege_type),
       case when bool_or(privilege_type in ('INSERT', 'UPDATE', 'DELETE', 'TRUNCATE')) then 'FIX NEEDED'
            when table_name in ('tm_admins', 'tm_scores', 'tm_rooms', 'tm_room_players') then 'FIX NEEDED' else 'OK' end
  from information_schema.role_table_grants where table_schema = 'public' and table_name like 'tm\_%' and grantee in ('anon', 'authenticated') group by table_name, grantee
union all
select 'D. Guests and functions', p.oid::regprocedure::text, case when has_function_privilege('anon', p.oid, 'EXECUTE') then 'guests CAN call it' else 'guests cannot call it' end,
       case when p.proname = 'tm_leaderboard' then 'OK' when has_function_privilege('anon', p.oid, 'EXECUTE') then 'FIX NEEDED' else 'OK' end
  from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'tm\_%'
union all
select 'E. Current admins', u.email::text, 'listed in tm_admins since ' || to_char(a.added_at, 'YYYY-MM-DD'), 'CHECK (must be only people you trust)'
  from public.tm_admins a join auth.users u on u.id = a.user_id
order by 1, 2;
