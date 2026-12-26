-- V3 database tests (test database only). Requires sb_stub.sql, schema.sql, v2_features.sql, v3_features.sql.
-- Every line prints PASS or FAIL. Roles: anon = guest, authenticated = signed-in user.
-- t.su() and t.backdate() are TEST HELPERS that run as the database owner; they are never part of the app.
create schema if not exists t;
create or replace function t.ok(cond boolean, name text) returns void language plpgsql as $$ begin raise notice '% %', case when coalesce(cond, false) then 'PASS' else 'FAIL' end, name; end $$;
create or replace function t.j(q text) returns jsonb language plpgsql as $$ declare r jsonb; begin execute q into r; return r; exception when others then return jsonb_build_object('error', sqlerrm); end $$;
create or replace function t.s(q text) returns text language plpgsql as $$ declare r text; begin execute q into r; return r; exception when others then return 'ERROR: ' || sqlerrm; end $$;
create or replace function t.denied(q text) returns boolean language plpgsql as $$ declare m text; begin execute q; return false; exception when others then m := sqlerrm; return m ilike '%permission denied%' or m ilike '%admins only%' or m ilike '%sign in%' or m ilike '%only the teacher%'; end $$;
create or replace function t.as_user(uid uuid) returns void language sql as $$ select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, false); $$;
create or replace function t.as_guest() returns void language sql as $$ select set_config('request.jwt.claims', '', false); $$;
create or replace function t.su(q text) returns void language plpgsql security definer set search_path = public, t as $$ begin execute q; end $$;
create or replace function t.backdate() returns void language sql security definer set search_path = public as $$ update public.tm_scores set created_at = created_at - interval '1 hour' $$;
grant usage on schema t to anon, authenticated;
grant execute on all functions in schema t to anon, authenticated;
create or replace function t.owner_text(q text) returns text language plpgsql security definer set search_path = public, t as $$ declare r text; begin execute q into r; return r; end $$;
grant execute on function t.owner_text(text) to anon, authenticated;

-- ===== fixtures =====
insert into auth.users (id, email, raw_user_meta_data) values
 ('eeeeeeee-0000-0000-0000-000000000001', 'v3-ali@test.com',   '{"username":"Ali"}'),
 ('eeeeeeee-0000-0000-0000-000000000003', 'v3-sam@test.com',   '{"username":"Sam"}'),
 ('eeeeeeee-0000-0000-0000-000000000004', 'v3-omar@test.com',  '{"username":"Omar"}'),
 ('eeeeeeee-0000-0000-0000-000000000005', 'v3-fizza@test.com', '{"username":"Fizza"}')
on conflict do nothing;
insert into public.tm_admins (user_id) values ('eeeeeeee-0000-0000-0000-000000000001') on conflict do nothing;
-- Sam: 10 valid qualifying runs (90%+ accuracy, 100+ chars, 35 WPM); Omar: 10 runs that are all flagged
insert into public.tm_scores (user_id, mode, wpm, acc, chars, ms, xp, flagged, created_at)
select 'eeeeeeee-0000-0000-0000-000000000003', 'practice', 35, 95, 200, 60000, 10, false, now() - (g || ' hours')::interval from generate_series(1, 10) g;
insert into public.tm_scores (user_id, mode, wpm, acc, chars, ms, xp, flagged, created_at)
select 'eeeeeeee-0000-0000-0000-000000000004', 'practice', 240, 100, 1200, 60000, 0, true, now() - (g || ' hours')::interval from generate_series(1, 10) g;

-- ===== 1. CERTIFICATES =====
select t.as_user('eeeeeeee-0000-0000-0000-000000000003');
select t.j('select public.tm_certificate_issue(''Sam Ali'')')::text as cert1 \gset
select t.ok((:'cert1'::jsonb->>'new')::boolean and length(:'cert1'::jsonb->>'code') = 10, 'K1 eligible player gets a 10-character certificate code');
select t.ok((t.j('select public.tm_certificate_issue(''Someone Else'')')->>'code') = (:'cert1'::jsonb->>'code'), 'K2 asking again returns the same certificate (no duplicates)');
select t.ok(t.j('select public.tm_certificate_issue(''   '')')->>'error' like '%Type the name%', 'K3 an empty name is refused');
select t.as_user('eeeeeeee-0000-0000-0000-000000000004');
select t.ok(t.j('select public.tm_certificate_issue(''Omar'')')->>'error' like '%Not eligible%', 'K4 flagged runs never count towards a certificate');
select t.as_user('eeeeeeee-0000-0000-0000-000000000001');
select t.ok(t.j('select public.tm_certificate_issue(''Ali'')')->>'error' like '%Not eligible%', 'K5 a player with no games is not eligible');
select t.as_guest();
select t.ok(t.denied('select public.tm_certificate_issue(''Guest'')'), 'K6 guests cannot issue certificates');
select t.ok((t.j(format('select public.tm_verify_certificate(%L)', :'cert1'::jsonb->>'code'))->>'valid')::boolean, 'K7 anyone can verify a certificate code');
select t.ok(not (t.j(format('select public.tm_verify_certificate(%L)', :'cert1'::jsonb->>'code')) ? 'user_id'), 'K8 verification never reveals the account');
select t.ok((t.j('select public.tm_verify_certificate(''ZZZZZZZZZZ'')')->>'valid')::boolean = false, 'K9 unknown code is shown as not valid');
select t.ok(t.denied('select public.tm_certificate_mine()'), 'K10 guests cannot read their own certificate record');
reset role; select t.su(format('update public.tm_certificates set revoked = true where code = %L', :'cert1'::jsonb->>'code'));
set role anon; select t.as_guest();
select t.ok((t.j(format('select public.tm_verify_certificate(%L)', :'cert1'::jsonb->>'code'))->>'reason') like '%revoked%', 'K11 a revoked certificate no longer verifies');

-- ===== 2. CLOUD BACKUP =====
reset role; set role authenticated; select t.as_user('eeeeeeee-0000-0000-0000-000000000003');
select t.ok(t.j('select public.tm_backup_save(''{"x":1}'')')->>'error' like '%not a Typing Master backup%', 'B1 an object without players is refused');
select t.ok((t.j('select public.tm_backup_save(''{"players":[{"name":"Sam","coins":5}]}'')')->>'bytes')::int > 0, 'B2 a valid backup is saved');
select t.ok(t.j('select public.tm_backup_save(''{"players":[]}'')')->>'error' like '%Wait a few seconds%', 'B3 saving twice in a row is rate limited');
reset role; select t.su('update public.tm_backups set updated_at = now() - interval ''1 minute'''); set role authenticated; select t.as_user('eeeeeeee-0000-0000-0000-000000000003');
select t.ok((t.j('select public.tm_backup_load()')->'data'->'players'->0->>'name') = 'Sam', 'B4 the backup loads back unchanged');
select t.as_user('eeeeeeee-0000-0000-0000-000000000004');
select t.ok(t.j('select public.tm_backup_load()') = 'null'::jsonb, 'B5 another player sees only their own backup (none here)');
select t.ok(t.denied('select * from public.tm_backups'), 'B6 backups cannot be read directly');
set role anon; select t.as_guest();
select t.ok(t.denied('select public.tm_backup_save(''{"players":[]}'')'), 'B7 guests cannot save backups');

-- ===== 3. BATTLE INVITATIONS =====
-- owner-side lookup (runs as the database owner); tests may use it to fetch IDs that the signed-in role cannot read
reset role; insert into public.tm_friendships (user_a, user_b, requested_by, status) values (least('eeeeeeee-0000-0000-0000-000000000003'::uuid, 'eeeeeeee-0000-0000-0000-000000000005'::uuid), greatest('eeeeeeee-0000-0000-0000-000000000003'::uuid, 'eeeeeeee-0000-0000-0000-000000000005'::uuid), 'eeeeeeee-0000-0000-0000-000000000003', 'accepted') on conflict do nothing;
set role authenticated; select t.as_user('eeeeeeee-0000-0000-0000-000000000003');
select (r->>'code') as room from (select public.tm_room_create('The quick brown fox jumps over the lazy dog for a battle.') r) x \gset
select t.ok(t.j(format('select public.tm_battle_invite(%L, %L)', 'eeeeeeee-0000-0000-0000-000000000004', :'room'))->>'error' like '%accepted friends%', 'I1 you can only invite accepted friends');
select t.ok((t.j(format('select public.tm_battle_invite(%L, %L)', 'eeeeeeee-0000-0000-0000-000000000005', 'ZZZZZ'))->>'error') like '%Create or join%', 'I2 you cannot invite to a race you are not in');
select t.ok((t.j(format('select public.tm_battle_invite(%L, %L)', 'eeeeeeee-0000-0000-0000-000000000005', :'room'))->>'sent')::boolean, 'I3 an accepted friend receives an invitation');
select t.as_user('eeeeeeee-0000-0000-0000-000000000005');
select t.ok(jsonb_array_length(t.j('select public.tm_battle_inbox()')) = 1 and (t.j('select public.tm_battle_inbox()')->0->>'room') = :'room', 'I4 the invitee sees the room code in the inbox');
select t.owner_text('select id::text from public.tm_battle_invites order by created_at desc limit 1') as inv \gset
select t.ok((t.j(format('select public.tm_battle_respond(%L, true)', :'inv')))->>'room' = :'room', 'I5 accepting returns the race room');
select t.ok(t.j('select public.tm_battle_inbox()') = '[]'::jsonb, 'I6 an answered invitation leaves the inbox');
select t.ok(t.j(format('select public.tm_battle_respond(%L, true)', :'inv'))->>'error' like '%no longer open%', 'I7 an invitation can only be answered once');
select t.as_user('eeeeeeee-0000-0000-0000-000000000004');
select t.ok(t.j('select public.tm_battle_inbox()') = '[]'::jsonb, 'I8 other players do not see your invitations');

-- ===== 4. TEACHER REPORT =====
select t.as_user('eeeeeeee-0000-0000-0000-000000000001');
select (r->>'id') as cid, (r->>'code') as ccode from (select public.tm_class_create('Grade 6') r) x \gset
select t.ok(:'ccode' ~ '^[A-Z0-9]{5,8}$', 'R0 teacher creates a class with a join code');
select t.s(format('select public.tm_assignment_create(%L::uuid, ''Report drill'', %L, now() + interval ''1 day'')', :'cid', 'The quick brown fox jumps over the lazy dog every single morning.')) as aerr \gset
select t.ok(:'aerr' ~ '^[0-9a-f-]{36}$', 'R0b teacher creates an assignment');
select t.as_user('eeeeeeee-0000-0000-0000-000000000003');
select t.ok(t.j(format('select public.tm_class_join(%L)', :'ccode'))->>'name' = 'Grade 6', 'R1 student joins the class');
select t.owner_text(format('select id::text from public.tm_assignments where class_id = %L limit 1', :'cid')) as asg \gset
select t.ok((t.j(format('select public.tm_assignment_submit(%L::uuid, 100, 96, 100, 96, 60000)', :'asg'))->>'wpm') is not null, 'R2 student submits an assignment');
select t.as_user('eeeeeeee-0000-0000-0000-000000000001');
select t.ok(jsonb_array_length(t.j(format('select public.tm_class_report(%L::uuid)', :'cid'))) = 1, 'R3 teacher sees one report row');
select t.ok((t.j(format('select public.tm_class_report(%L::uuid)', :'cid'))->0->>'student') = 'Sam', 'R4 report names the student');
select t.as_user('eeeeeeee-0000-0000-0000-000000000003');
select t.ok(t.denied(format('select public.tm_class_report(%L::uuid)', :'cid')), 'R5 students cannot open the teacher report');

-- ===== 5. ADMIN ANALYTICS =====
select t.as_user('eeeeeeee-0000-0000-0000-000000000001');
select t.ok((t.j('select public.tm_admin_stats()')->>'players')::int >= 4, 'A1 admin sees platform totals');
select t.ok((t.j('select public.tm_admin_stats()')->>'runs_flagged')::int >= 10, 'A2 totals include flagged runs for review');
select t.as_user('eeeeeeee-0000-0000-0000-000000000003');
select t.ok(t.denied('select public.tm_admin_stats()'), 'A3 players cannot read platform totals');
select t.ok(not has_table_privilege('authenticated', 'public.tm_certificates', 'SELECT'), 'P1 certificates have no direct table access');
select t.ok(not has_table_privilege('anon', 'public.tm_battle_invites', 'SELECT'), 'P2 battle invitations have no direct table access');
select t.ok(not has_function_privilege('anon', 'public.tm_admin_stats()', 'EXECUTE'), 'P3 guests cannot execute admin analytics');
select t.ok(has_function_privilege('anon', 'public.tm_verify_certificate(text)', 'EXECUTE'), 'P4 guests can execute public certificate verification only');
