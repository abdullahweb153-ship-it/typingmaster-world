-- Admin-security tests (database layer). Run against a local PostgreSQL that has tests/sb_stub.sql + supabase/schema.sql installed.
-- Every line prints PASS or FAIL. Simulates Supabase roles: anon = guest, authenticated = signed-in user (JWT sub = user id).
create schema if not exists t;
create or replace function t.ok(cond boolean, name text) returns void language plpgsql as $$ begin raise notice '% %', case when coalesce(cond, false) then 'PASS' else 'FAIL' end, name; end $$;
create or replace function t.err(q text) returns text language plpgsql as $$ begin execute q; return null; exception when others then return sqlerrm; end $$;
create or replace function t.denied(q text) returns boolean language plpgsql as $$ declare m text; begin execute q; return false; exception when others then m := sqlerrm; return m ilike '%permission denied%' or m ilike '%Admins only%' or m ilike '%row-level security%' or m ilike '%Please sign in%'; end $$;
create or replace function t.as_user(uid uuid) returns void language sql as $$ select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, false); $$;
grant usage on schema t to anon, authenticated; grant execute on all functions in schema t to anon, authenticated;

-- users: an admin, a normal user, and a hostile user who tries to sneak "admin" through sign-up metadata
insert into auth.users (id, email, raw_user_meta_data) values
 ('bbbbbbbb-0000-0000-0000-000000000001', 'boss@test.com',   '{"username":"Boss"}'),
 ('bbbbbbbb-0000-0000-0000-000000000002', 'normal@test.com', '{"username":"Normal"}'),
 ('bbbbbbbb-0000-0000-0000-000000000003', 'evil@test.com',   '{"username":"Evil","role":"admin","is_admin":true,"admin":true}')
on conflict do nothing;
insert into public.tm_admins (user_id) values ('bbbbbbbb-0000-0000-0000-000000000001') on conflict do nothing;
insert into public.tm_content (id, data) values ('published', '{"v":1}'), ('draft-secret', '{"secret":true}') on conflict (id) do update set data = excluded.data;

-- ===== 1. GUEST (not signed in) =====
set role anon; select set_config('request.jwt.claims', '', false);
select t.ok(t.denied('select * from public.tm_admins'), 'S1 guest cannot read tm_admins');
select t.ok(t.denied('insert into public.tm_admins (user_id) values (''bbbbbbbb-0000-0000-0000-000000000003'')'), 'S1 guest cannot insert into tm_admins');
select t.ok(t.denied('select public.tm_is_admin()'), 'S1 guest cannot call tm_is_admin');
select t.ok(t.denied('select * from public.tm_admin_players()'), 'S1 guest cannot list players (admin RPC)');
select t.ok(t.denied('select public.tm_publish_content(''{"hack":1}'')'), 'S1 guest cannot publish content');
select t.ok(t.denied('select public.tm_admin_add(''evil@test.com'')'), 'S1 guest cannot add admins');
select t.ok(coalesce((select count(*) from public.tm_players), 0) = 0 or t.denied('select * from public.tm_players'), 'S1 guest sees no player rows');
select t.ok(coalesce((select count(*) from public.tm_scores), 0) = 0 or t.denied('select * from public.tm_scores'), 'S1 guest sees no raw scores');
select t.ok(coalesce((select count(*) from public.tm_rooms), 0) = 0 or t.denied('select * from public.tm_rooms'), 'S1 guest sees no rooms');
select t.ok((select count(*) from public.tm_content where id = 'draft-secret') = 0, 'S1 guest cannot read non-published content rows');
select t.ok(t.denied('update public.tm_content set data = ''{"hack":1}'' where id = ''published'''), 'S1 guest cannot update published content');
select t.ok(t.denied('delete from public.tm_content'), 'S1 guest cannot delete content');
reset role;

-- ===== 2/4/5. NORMAL signed-in user =====
set role authenticated; select t.as_user('bbbbbbbb-0000-0000-0000-000000000002');
select t.ok(public.tm_is_admin() = false, 'S2 normal user: tm_is_admin() is false');
select t.ok(coalesce((select count(*) from public.tm_admins), 0) = 0 or t.denied('select * from public.tm_admins'), 'S4 normal user cannot read the admin list');
select t.ok(t.denied('select * from public.tm_admin_players()'), 'S4 normal user cannot list all players (admin RPC)');
select t.ok(t.denied('select public.tm_publish_content(''{"hack":1}'')'), 'S4 normal user cannot publish content');
select t.ok(t.denied('select public.tm_admin_add(''normal@test.com'')'), 'S5 normal user cannot make himself admin via tm_admin_add');
select t.ok(t.denied('insert into public.tm_admins (user_id) values (auth.uid())'), 'S5 normal user cannot INSERT himself into tm_admins');
select t.ok(t.denied('update public.tm_admins set user_id = auth.uid()'), 'S5 normal user cannot UPDATE tm_admins');
select t.ok(t.denied('delete from public.tm_admins'), 'S5 normal user cannot DELETE admins');
select t.ok(public.tm_is_admin() = false, 'S5 still not admin after all attempts');
select t.ok(t.denied('insert into public.tm_content (id, data) values (''published'', ''{"hack":1}'')'), 'S4 normal user cannot INSERT content');
select t.ok(t.denied('update public.tm_content set data = ''{"hack":1}'' where id = ''published'''), 'S4 normal user cannot UPDATE content');
select t.ok(t.denied('delete from public.tm_content where id = ''published'''), 'S4 normal user cannot DELETE content');
select t.ok((select count(*) from public.tm_content where id = 'draft-secret') = 0, 'S4 normal user cannot read non-published content');
select t.ok(t.denied('update public.tm_players set coins = 99999, xp = 99999'), 'S5 normal user cannot edit own coins/xp');
select t.ok(t.denied('update public.tm_players set id = ''bbbbbbbb-0000-0000-0000-000000000001'''), 'S5 normal user cannot rewrite player ids');
select t.ok(t.denied('insert into public.tm_players (id, username) values (gen_random_uuid(), ''x'')'), 'S5 normal user cannot insert players');
select t.ok(t.denied('delete from public.tm_players'), 'S5 normal user cannot delete players');
select t.ok((select count(*) from public.tm_players) = 1, 'S4 normal user sees only his own player row');
select t.ok(t.denied('select * from public.tm_scores') or (select count(*) from public.tm_scores) = 0, 'S4 normal user cannot read other raw scores');
select t.ok(t.denied('insert into public.tm_scores (user_id, mode, wpm, acc, chars, ms) values (auth.uid(), ''practice'', 300, 100, 10, 1000)'), 'S4 normal user cannot insert scores directly');
select t.ok(t.denied('insert into public.tm_rooms (code, host, text) values (''ABCDE'', auth.uid(), ''x'')'), 'S4 normal user cannot write rooms directly');
select t.ok(t.err('select set_config(''request.jwt.claims'', ''{"sub":"bbbbbbbb-0000-0000-0000-000000000001","role":"authenticated"}'', false)') is null and public.tm_is_admin() = true, 'INFO: claims are set by Supabase from a signed JWT; a client cannot forge them (the test harness can)');
reset role;

-- ===== hostile sign-up metadata =====
set role authenticated; select t.as_user('bbbbbbbb-0000-0000-0000-000000000003');
select t.ok(public.tm_is_admin() = false, 'S5 sign-up metadata {"role":"admin"} does NOT create an admin');
reset role;

-- ===== 3. AUTHORIZED ADMIN =====
set role authenticated; select t.as_user('bbbbbbbb-0000-0000-0000-000000000001');
select t.ok(public.tm_is_admin() = true, 'S3 admin: tm_is_admin() is true');
select t.ok(t.err('select public.tm_publish_content(''{"v":2}'')') is null, 'S3 admin can publish content');
select t.ok((select count(*) from public.tm_admin_players()) >= 3, 'S3 admin can list players');
select t.ok(t.err('select public.tm_admin_add(''normal@test.com'')') is null, 'S3 admin can add another admin by e-mail');
select t.ok(t.denied('insert into public.tm_admins (user_id) values (''bbbbbbbb-0000-0000-0000-000000000003'')'), 'S3 even admins cannot write tm_admins directly (only via the checked function)');
select t.ok(t.err('select public.tm_publish_content(''[1,2]'')') like '%object%', 'S3 publish rejects non-object content');
reset role;
select t.ok((select data from public.tm_content where id = 'published') = '{"v":2}'::jsonb, 'S3 published content really changed');

-- ===== 6. SIGNED OUT again / removed admin =====
set role anon; select set_config('request.jwt.claims', '', false);
select t.ok(t.denied('select public.tm_publish_content(''{"v":3}'')'), 'S6 after sign-out: cannot publish');
select t.ok(t.denied('select * from public.tm_admin_players()'), 'S6 after sign-out: cannot list players');
reset role;
delete from public.tm_admins where user_id = 'bbbbbbbb-0000-0000-0000-000000000002';
set role authenticated; select t.as_user('bbbbbbbb-0000-0000-0000-000000000002');
select t.ok(public.tm_is_admin() = false and t.denied('select public.tm_publish_content(''{"v":4}'')'), 'S6 an admin who is removed loses access immediately');
reset role;

-- ===== privilege audit (what a browser client could ever reach) =====
select t.ok(not exists (select 1 from information_schema.role_table_grants g where g.table_schema = 'public' and g.table_name like 'tm\_%' and g.grantee in ('anon', 'authenticated') and g.privilege_type in ('INSERT', 'UPDATE', 'DELETE', 'TRUNCATE')), 'AUDIT no INSERT/UPDATE/DELETE/TRUNCATE grants on tm_* tables for anon/authenticated');
select t.ok(not exists (select 1 from information_schema.role_table_grants g where g.table_schema = 'public' and g.table_name = 'tm_admins' and g.grantee in ('anon', 'authenticated')), 'AUDIT anon/authenticated have no privileges at all on tm_admins');
select t.ok(not exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname like 'tm\_%' and c.relkind = 'r' and not c.relrowsecurity), 'AUDIT RLS is enabled on every tm_* table');
select t.ok(not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'tm_admins'), 'AUDIT tm_admins has no RLS policies (deny by default)');
select t.ok(not exists (select 1 from pg_policies where schemaname = 'public' and cmd in ('INSERT', 'UPDATE', 'DELETE', 'ALL')), 'AUDIT no write policies exist anywhere in public');
select t.ok(not has_function_privilege('anon', 'public.tm_publish_content(jsonb)', 'EXECUTE') and not has_function_privilege('anon', 'public.tm_admin_players()', 'EXECUTE') and not has_function_privilege('anon', 'public.tm_admin_add(text)', 'EXECUTE') and not has_function_privilege('anon', 'public.tm_is_admin()', 'EXECUTE'), 'AUDIT guests cannot execute any admin function');
