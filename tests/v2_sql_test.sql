-- V2 database tests (test database only). Requires: tests/sb_stub.sql, supabase/schema.sql, supabase/v2_features.sql installed.
-- Every line prints PASS or FAIL. Roles: anon = guest, authenticated = signed-in user (JWT sub = user id).
-- t.su() and t.backdate() are TEST HELPERS that run as the database owner; they are never part of the app.
create schema if not exists t;
create or replace function t.ok(cond boolean, name text) returns void language plpgsql as $$ begin raise notice '% %', case when coalesce(cond, false) then 'PASS' else 'FAIL' end, name; end $$;
-- run a query that returns jsonb; errors come back as {"error": "..."} so negative tests can read the message
create or replace function t.j(q text) returns jsonb language plpgsql as $$ declare r jsonb; begin execute q into r; return r; exception when others then return jsonb_build_object('error', sqlerrm); end $$;
create or replace function t.s(q text) returns text language plpgsql as $$ declare r text; begin execute q into r; return r; exception when others then return 'ERROR: ' || sqlerrm; end $$;
create or replace function t.denied(q text) returns boolean language plpgsql as $$ declare m text; begin execute q; return false; exception when others then m := sqlerrm; return m ilike '%permission denied%' or m ilike '%admins only%' or m ilike '%sign in%' or m ilike '%not in this%' or m ilike '%not found%'; end $$;
create or replace function t.as_user(uid uuid) returns void language sql as $$ select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, false); $$;
create or replace function t.as_guest() returns void language sql as $$ select set_config('request.jwt.claims', '', false); $$;
create or replace function t.su(q text) returns void language plpgsql security definer set search_path = public, t as $$ begin execute q; end $$;
create or replace function t.backdate() returns void language sql security definer set search_path = public as $$ update public.tm_scores set created_at = created_at - interval '1 hour' $$;
grant usage on schema t to anon, authenticated;
grant execute on all functions in schema t to anon, authenticated;

-- ===== fixtures (superuser) =====
insert into auth.users (id, email, raw_user_meta_data) values
 ('cccccccc-0000-0000-0000-000000000001', 'boss@test.com',  '{"username":"Boss"}'),
 ('cccccccc-0000-0000-0000-000000000002', 'tina@test.com',  '{"username":"Tina"}'),
 ('cccccccc-0000-0000-0000-000000000003', 'sam@test.com',   '{"username":"Sam"}'),
 ('cccccccc-0000-0000-0000-000000000004', 'omar@test.com',  '{"username":"Omar"}'),
 ('cccccccc-0000-0000-0000-000000000005', 'fizza@test.com', '{"username":"Fizza"}')
on conflict do nothing;
insert into public.tm_admins (user_id) values ('cccccccc-0000-0000-0000-000000000001') on conflict do nothing;
insert into public.tm_content (id, data) values ('published', '{"v":1}') on conflict (id) do update set data = excluded.data;

-- ===== 1. ANTI-CHEAT on results (Sam) =====
set role authenticated; select t.as_user('cccccccc-0000-0000-0000-000000000003');
select t.j('select public.tm_submit_result(''practice'', 100, 96, 100, 96, 60000)')::text as honest \gset
select t.ok((:'honest'::jsonb->>'flagged') = 'false' and (:'honest'::jsonb->>'xp')::int > 0, 'A1 honest run is accepted, not flagged, and earns XP');
reset role; select t.backdate(); set role authenticated;
select t.ok((t.j('select public.tm_submit_result(''practice'', 1200, 1200, 1200, 1200, 60000)')->>'flagged') = 'true', 'A2 perfect run faster than 220 WPM is flagged');
reset role; select t.backdate(); set role authenticated;
select t.ok(t.j('select public.tm_submit_result(''practice'', 2000, 2000, 2000, 2000, 60000)')->>'error' like '%humanly possible%', 'A3 impossible speed (400 WPM) is rejected');
select t.ok(t.j('select public.tm_submit_result(''practice'', 100, 120, 100, 100, 60000)')->>'error' like '%do not add up%', 'A4 correct chars above total chars is rejected');
select t.ok(t.j('select public.tm_submit_result(''practice'', 100, 96, 100, 96, 900)')->>'error' like '%time is outside%', 'A5 implausibly short run is rejected');
select t.j('select public.tm_submit_result(''practice'', 100, 96, 100, 96, 60000)')::text as first_run \gset
select t.ok(t.j('select public.tm_submit_result(''practice'', 100, 96, 100, 96, 60000)')->>'error' like '%slow down%', 'A6 two results within 2 seconds are rejected');
select t.ok(t.denied('update public.tm_players set coins = 999999 where true'), 'A7 players cannot write their own coins directly');
select t.ok(t.denied('insert into public.tm_scores (user_id, mode, wpm, acc, chars, ms) values (auth.uid(), ''x'', 999, 100, 5, 1500)'), 'A8 scores cannot be inserted directly');
-- flagged run earns nothing and does not change best WPM
reset role; set role authenticated;
select t.ok((select best_wpm from public.tm_players where id = 'cccccccc-0000-0000-0000-000000000003') < 200, 'A9 flagged run does not raise the public best WPM');

reset role; select t.ok((select count(*) from public.tm_scores where flagged and user_id = 'cccccccc-0000-0000-0000-000000000003') = 1, 'A2b flagged run is stored for review');
set role authenticated;

-- ===== 2. FRIENDS =====
set role authenticated; select t.as_user('cccccccc-0000-0000-0000-000000000005');
select public.tm_my_friend_code() as fizza_code \gset
select t.as_user('cccccccc-0000-0000-0000-000000000003');
select t.ok((t.j(format('select public.tm_friend_request(%L)', :'fizza_code'))->>'status') = 'pending', 'F1 friend request is pending until the other side accepts');
select t.ok(t.j('select public.tm_friend_request(public.tm_my_friend_code())')->>'error' like '%own code%', 'F2 you cannot befriend yourself');
select t.ok(t.j('select public.tm_friend_request(''ZZZZZZZZ'')')->>'error' like '%No player%', 'F3 unknown friend code is refused');
select t.as_user('cccccccc-0000-0000-0000-000000000005');
select t.ok((t.j('select public.tm_friend_list()')->0->>'incoming')::boolean, 'F4 the other player sees the incoming request');
select t.ok(public.tm_friend_respond('cccccccc-0000-0000-0000-000000000003', true), 'F5 accepting makes the friendship active');
select t.ok((t.j('select public.tm_friend_list()')->0->>'status') = 'accepted', 'F6 accepted friend shows as accepted');
select t.as_user('cccccccc-0000-0000-0000-000000000004');
select t.ok(jsonb_array_length(public.tm_friend_list()) = 0, 'F7 strangers do not see the friend list of others');
select t.as_user('cccccccc-0000-0000-0000-000000000003');
select t.ok(public.tm_friend_remove('cccccccc-0000-0000-0000-000000000005'), 'F8 a friend can be removed');
select t.ok(t.denied('select * from public.tm_friendships'), 'F9 friendships cannot be read directly');

-- ===== 3. CLASSROOMS and ASSIGNMENTS =====
select t.as_user('cccccccc-0000-0000-0000-000000000002');
select public.tm_class_create('Grade 5') as cls \gset
select (:'cls'::jsonb)->>'code' as ccode \gset
select (:'cls'::jsonb)->>'id' as cid \gset
select t.ok(length(:'ccode') = 6, 'C1 class gets a six-letter join code');
select t.ok((t.j(format('select public.tm_class_join(%L)', :'ccode'))->>'error') like '%teacher of this class%', 'C2 teacher cannot join their own class as a student');
select t.as_user('cccccccc-0000-0000-0000-000000000003');
select t.ok((t.j(format('select public.tm_class_join(%L)', :'ccode'))->>'name') = 'Grade 5', 'C3 student joins with the code');
select t.ok((t.j(format('select public.tm_class_detail(%L)', :'cid'))->>'isTeacher') = 'false', 'C4 members can see their class detail');
select t.as_user('cccccccc-0000-0000-0000-000000000004');
select t.ok((t.j(format('select public.tm_class_detail(%L)', :'cid'))->>'error') like '%not in this class%', 'C5 outsiders cannot see a class');
select t.ok((t.j(format('select public.tm_class_join(%L)', 'ZZZZZZ'))->>'error') like '%No class%', 'C6 wrong class code is refused');
select t.as_user('cccccccc-0000-0000-0000-000000000002');
select public.tm_assignment_create(:'cid', 'Week 1 drill', 'The quick brown fox jumps over the lazy dog every morning.', now() + interval '1 day') as asg \gset
select t.as_user('cccccccc-0000-0000-0000-000000000003');
select t.ok((t.j(format('select public.tm_assignment_get(%L)', :'asg'))->>'text') like 'The quick brown fox%', 'C7 member gets the assignment text');
select t.as_user('cccccccc-0000-0000-0000-000000000004');
select t.ok((t.j(format('select public.tm_assignment_get(%L)', :'asg'))->>'error') like '%not found%', 'C8 outsider cannot read the assignment text');
select t.ok((t.j(format('select public.tm_assignment_create(%L, ''x'', ''twenty characters of text here'', null)', :'cid'))->>'error') like '%Only the teacher%', 'C9 students cannot add assignments');
select t.as_user('cccccccc-0000-0000-0000-000000000003');
select t.ok((t.j(format('select public.tm_assignment_submit(%L, 100, 96, 100, 96, 60000)', :'asg'))->>'wpm')::int > 0, 'C10 member submits an assignment result');
select t.ok((t.j(format('select public.tm_assignment_submit(%L, 1200, 1200, 1200, 1200, 60000)', :'asg'))->>'error') like '%automated%', 'C11 assignment results are checked for automation too');
select t.ok((t.j(format('select public.tm_assignment_submit(%L, 40, 40, 40, 40, 30000)', :'asg'))->>'best')::int >= 19, 'C12 a slower retry keeps the best result');
select t.as_user('cccccccc-0000-0000-0000-000000000002');
select t.ok((t.j(format('select public.tm_class_detail(%L)', :'cid'))->'members'->0->>'done')::int = 1, 'C13 teacher sees each student''s progress');
select t.ok((t.j(format('select public.tm_class_detail(%L)', :'cid'))->>'code') = :'ccode', 'C14 teacher sees the join code');
reset role; select t.su(format('update public.tm_assignments set due_at = now() - interval ''1 minute'' where id = %L', :'asg')); set role authenticated;
select t.as_user('cccccccc-0000-0000-0000-000000000003');
select t.ok((t.j(format('select public.tm_assignment_submit(%L, 100, 96, 100, 96, 60000)', :'asg'))->>'error') like '%due date%', 'C15 submissions are closed after the due date');

-- ===== 4. TOURNAMENTS =====
select t.as_user('cccccccc-0000-0000-0000-000000000003');
select t.ok(t.denied('select public.tm_admin_create_tournament(''x'', ''twenty characters of text here.'', now(), now() + interval ''1 hour'')'), 'T1 only admins create tournaments');
select t.as_user('cccccccc-0000-0000-0000-000000000001');
select public.tm_admin_create_tournament('Live cup', 'The quick brown fox jumps over the lazy dog again and again.', now() - interval '1 hour', now() + interval '1 hour') as live \gset
select public.tm_admin_create_tournament('Next cup', 'Another practice text that starts later in the day for everyone.', now() + interval '1 hour', now() + interval '2 hours') as later \gset
select public.tm_admin_create_tournament('Old cup', 'An old practice text that ended before this very moment.', now() - interval '2 hours', now() - interval '1 hour') as old \gset
select t.ok((select count(*) from jsonb_array_elements(t.j('select public.tm_tournament_list()'))) = 3, 'T2 admin sees all three tournaments');
select t.as_user('cccccccc-0000-0000-0000-000000000003');
select t.ok((select count(*) from jsonb_array_elements(t.j('select public.tm_tournament_list()')) x where x->>'state' = 'upcoming' and x->>'text' is null) = 1, 'T3 text of an upcoming tournament is hidden');
select t.ok((select count(*) from jsonb_array_elements(t.j('select public.tm_tournament_list()')) x where x->>'state' = 'live' and x->>'text' like 'The quick%') = 1, 'T4 text of a live tournament is shown');
select t.ok((t.j(format('select public.tm_tournament_submit(%L, 100, 96, 100, 96, 60000)', :'later'))->>'error') like '%not started%', 'T5 cannot submit before the start');
select t.ok((t.j(format('select public.tm_tournament_submit(%L, 100, 96, 100, 96, 60000)', :'old'))->>'error') like '%ended%', 'T6 cannot submit after the end');
select t.ok((t.j(format('select public.tm_tournament_submit(%L, 100, 96, 100, 96, 60000)', :'live'))->>'wpm')::int > 0, 'T7 live submission is accepted');
select t.as_user('cccccccc-0000-0000-0000-000000000005');
select t.ok((t.j(format('select public.tm_tournament_submit(%L, 1000, 1000, 1000, 1000, 60000)', :'live'))->>'wpm')::int = 200, 'T8 faster player submits 200 WPM');
select t.ok((t.j(format('select public.tm_tournament_board(%L)', :'live'))->0->>'name') = 'Fizza', 'T9 board ranks the fastest player first');
select t.ok((t.j(format('select public.tm_tournament_board(%L)', :'live'))->1->>'name') = 'Sam', 'T10 board lists the next player second');
select t.ok((t.j(format('select public.tm_tournament_board(%L)', :'live'))->0->>'me')::boolean, 'T11 board marks your own row');

-- ===== 5. SEASONS (weekly XP, top player paid once) =====
reset role;
insert into public.tm_scores (user_id, mode, wpm, acc, chars, ms, xp, created_at) values
  ('cccccccc-0000-0000-0000-000000000005', 'practice', 60, 98, 300, 60000, 50, date_trunc('week', now()) - interval '2 days'),
  ('cccccccc-0000-0000-0000-000000000003', 'practice', 40, 95, 200, 60000, 20, date_trunc('week', now()) - interval '2 days');
select t.as_user('cccccccc-0000-0000-0000-000000000003');
select t.ok((select (x->>'name') from jsonb_array_elements(public.tm_season_board((date_trunc('week', now()) - interval '7 days')::date)) x limit 1) = 'Fizza', 'S1 season board ranks by XP for last week');
select t.ok((public.tm_season_close((date_trunc('week', now()) - interval '7 days')::date)->>'closed')::boolean, 'S2 a finished week can be closed');
select t.ok((public.tm_season_close((date_trunc('week', now()) - interval '7 days')::date)->>'closed')::boolean, 'S3 closing again is harmless');
select t.ok((public.tm_season_close(date_trunc('week', now())::date)->>'closed')::boolean = false, 'S4 the current week cannot be closed yet');
reset role;
select t.ok((select count(*) from public.tm_season_awards) = 1, 'S5 the season award is recorded once');
select t.ok((select coins from public.tm_players where id = 'cccccccc-0000-0000-0000-000000000005') >= 200, 'S6 the winner received the season coins');

-- ===== 6. SPECTATING =====
select t.as_user('cccccccc-0000-0000-0000-000000000003');
select (public.tm_room_create('The quick brown fox jumps over the lazy dog today.')->>'code') as rcode \gset
select t.as_user('cccccccc-0000-0000-0000-000000000004');
select t.ok((t.j(format('select public.tm_room_spectate(%L)', :'rcode'))->>'status') = 'waiting', 'W1 anyone signed in can watch a room');
select t.ok(jsonb_array_length(t.j(format('select public.tm_room_spectate(%L)', :'rcode'))->'players') = 1, 'W2 spectator sees the players');
select t.ok((t.j('select public.tm_room_spectate(''QQQQQ'')')->>'error') like '%not found%', 'W3 unknown room is refused');
reset role; select t.as_guest(); select t.ok(t.denied(format('select public.tm_room_spectate(%L)', :'rcode')), 'W5 no session cannot spectate');
set role anon; select t.as_guest();
select t.ok(t.denied(format('select public.tm_room_spectate(%L)', :'rcode')), 'W6 guests cannot spectate (anon role)');

-- ===== 7. SCHEDULED PUBLISHING (server-side) =====
reset role; set role authenticated;
select t.as_user('cccccccc-0000-0000-0000-000000000001');
select public.tm_schedule_publish(now() + interval '1 day', '{"v":2}') as sched \gset
select t.ok(jsonb_array_length(public.tm_schedule_list()) = 1, 'P1 admin sees the scheduled item');
select t.as_user('cccccccc-0000-0000-0000-000000000003');
select t.ok(t.denied('select public.tm_schedule_publish(now() + interval ''1 day'', ''{"v":9}'')'), 'P2 non-admins cannot schedule content');
select t.ok(t.denied('select public.tm_schedule_list()'), 'P3 non-admins cannot list schedules');
select t.ok(t.denied('select * from public.tm_scheduled_publish'), 'P4 schedule table cannot be read directly');
set role anon; select t.as_guest();
select t.ok(t.s('select public.tm_apply_due_publishes()::text') = 'false', 'P5 nothing is published before the time');
reset role; select t.su(format('update public.tm_scheduled_publish set publish_at = now() - interval ''1 minute'' where id = %L', :'sched'));
set role anon; select t.as_guest();
select t.ok(t.s('select public.tm_apply_due_publishes()::text') = 'true', 'P6 due content is published by the server');
select t.ok((select data->>'v' from public.tm_content where id = 'published') = '2', 'P7 the published content is the scheduled version');

-- ===== 8. GUESTS AND PRIVILEGES =====
set role anon; select t.as_guest();
select t.ok(t.denied('select public.tm_submit_result(''practice'', 100, 96, 100, 96, 60000)'), 'G1 guest cannot submit results');
select t.ok(t.denied('select public.tm_friend_list()'), 'G2 guest cannot read friends');
select t.ok(t.denied('select public.tm_class_create(''x'')'), 'G3 guest cannot create classes');
select t.ok(t.denied('select public.tm_schedule_publish(now() + interval ''1 day'', ''{}'')'), 'G4 guest cannot schedule content');
select t.ok(t.denied('select public.tm_admin_create_tournament(''x'', ''twenty characters of text here.'', now(), now() + interval ''1 hour'')'), 'G5 guest cannot create tournaments');
select t.ok(t.denied('select public.tm_tournament_list()'), 'G6 guest cannot list tournaments');
reset role;
select t.ok(not has_table_privilege('authenticated', 'public.tm_tournaments', 'INSERT'), 'G7 signed-in users have no direct insert on tournaments');
select t.ok(not has_table_privilege('authenticated', 'public.tm_class_members', 'INSERT'), 'G8 signed-in users have no direct insert on class members');
select t.ok(not has_table_privilege('anon', 'public.tm_friendships', 'SELECT'), 'G9 guests cannot read friendships');
select t.ok(not has_function_privilege('anon', 'public.tm_submit_result(text,integer,integer,integer,integer,integer)', 'EXECUTE'), 'G10 guests cannot execute the result function');
