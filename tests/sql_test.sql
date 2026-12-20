-- SQL tests for supabase/schema.sql (run against a local PostgreSQL with tests/sb_stub.sql, see tests/run_all.sh)
create schema if not exists t;
create or replace function t.ok(cond boolean, name text) returns void language plpgsql as $$ begin raise notice '% %', case when coalesce(cond, false) then 'PASS' else 'FAIL' end, name; end $$;
create or replace function t.err(q text) returns text language plpgsql as $$ begin execute q; return null; exception when others then return sqlerrm; end $$;
create or replace function t.as_user(uid uuid) returns void language sql as $$ select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, false); $$;
grant usage on schema t to anon, authenticated; grant execute on all functions in schema t to anon, authenticated;

insert into auth.users (id, email, raw_user_meta_data) values
 ('aaaaaaaa-0000-0000-0000-000000000001', 'ali@test.com', '{"username":"Ali"}'),
 ('aaaaaaaa-0000-0000-0000-000000000002', 'sara@test.com', '{"username":"Sara"}'),
 ('aaaaaaaa-0000-0000-0000-000000000003', 'omar@test.com', '{}');
select t.ok((select count(*) from public.tm_players) = 3 and (select username from public.tm_players where id = 'aaaaaaaa-0000-0000-0000-000000000003') = 'Player', 'sign-up creates player rows (default name Player)');
insert into public.tm_admins (user_id) values ('aaaaaaaa-0000-0000-0000-000000000001');

-- anonymous visitors
set role anon; select set_config('request.jwt.claims', '', false);
select t.ok(t.err('select public.tm_submit_result(''practice'',100,90,100,90,60000)') like '%permission denied%', 'anon cannot submit results');
select t.ok(t.err('select public.tm_room_create(''hello there this is a race text'')') like '%permission denied%', 'anon cannot create rooms');
select t.ok(t.err('select * from public.tm_leaderboard(''all'')') is null, 'anon can read the leaderboard');
select t.ok(t.err('insert into public.tm_content (id, data) values (''published'', ''{}'')') like '%permission denied%', 'anon cannot write content');
reset role;

-- results are re-checked on the server
set role authenticated; select t.as_user('aaaaaaaa-0000-0000-0000-000000000002');
select t.ok((public.tm_submit_result('practice', 250, 240, 260, 240, 60000)->>'wpm')::int = 48, 'server calculates WPM itself (240/5 per minute = 48)');
select t.ok(t.err('select public.tm_submit_result(''practice'', 250, 240, 260, 240, 60000)') like '%slow down%', 'rate limit: one result per 2 seconds');
reset role; update public.tm_scores set created_at = now() - interval '1 minute'; set role authenticated; select t.as_user('aaaaaaaa-0000-0000-0000-000000000002');
select t.ok(t.err('select public.tm_submit_result(''practice'', 2000, 2000, 2000, 2000, 10000)') like '%not humanly possible%', 'impossible speed (2400 WPM) rejected');
select t.ok(t.err('select public.tm_submit_result(''practice'', 100, 120, 100, 90, 60000)') like '%do not add up%', 'more correct chars than chars rejected');
select t.ok(t.err('select public.tm_submit_result(''drop table'', 100, 90, 100, 90, 60000)') like '%Invalid mode%', 'invalid mode name rejected');
select t.ok(t.err('select public.tm_submit_result(''practice'', 100, 90, 100, 90, 500)') like '%do not add up%', 'too-short run rejected');
select t.ok((select xp from public.tm_players where id = auth.uid()) > 0 and (select games from public.tm_players where id = auth.uid()) = 1 and (select best_wpm from public.tm_players where id = auth.uid()) = 48, 'player XP / games / best updated by the server');
select t.ok(t.err('update public.tm_players set coins = 999999 where id = auth.uid()') like '%permission denied%', 'players cannot edit their own coins');
select t.ok(t.err('insert into public.tm_scores (user_id, mode, wpm, acc, chars, ms) values (auth.uid(), ''practice'', 300, 100, 10, 1000)') like '%permission denied%', 'players cannot insert fake scores');
select t.ok((select count(*) from public.tm_leaderboard('practice') where username = 'Sara' and best_wpm = 48) = 1, 'leaderboard shows the checked score');
select t.ok((select count(*) from public.tm_players) = 1, 'players can only read their own player row');

-- admin
select t.ok(public.tm_is_admin() = false, 'Sara is not an admin');
select t.ok(t.err('select public.tm_publish_content(''{"a":1}'')') like '%Admins only%', 'non-admin cannot publish content');
select t.ok(t.err('select * from public.tm_admin_players()') like '%Admins only%', 'non-admin cannot list players');
select t.ok(t.err('select public.tm_admin_add(''sara@test.com'')') like '%Admins only%', 'non-admin cannot add admins');
select t.as_user('aaaaaaaa-0000-0000-0000-000000000001');
select t.ok(public.tm_is_admin(), 'Ali is admin');
select t.ok(public.tm_publish_content('{"words":{"beginner":["galaxy"]}}') is not null, 'admin publishes content');
select t.ok(t.err('select public.tm_publish_content(''[1,2]'')') like '%must be an object%', 'content must be an object');
select t.ok((select count(*) from public.tm_admin_players()) = 3, 'admin lists all players');
select t.ok(t.err('select public.tm_admin_add(''nobody@test.com'')') like '%No account%', 'admin add: unknown e-mail');
select t.ok(public.tm_admin_add('omar@test.com'), 'admin adds Omar as admin');
set role anon; select set_config('request.jwt.claims', '', false);
select t.ok((select data->'words'->'beginner'->>0 from public.tm_content where id = 'published') = 'galaxy', 'everyone can read published content');
reset role;

-- multiplayer rooms
set role authenticated; select t.as_user('aaaaaaaa-0000-0000-0000-000000000002');
select t.ok(t.err('select public.tm_room_create(''too short'')') like '%20%', 'race text must be 20+ characters');
create temp table rc as select public.tm_room_create('The quick brown fox jumps over the lazy dog.') as s; grant select on rc to authenticated;
select t.ok((select s->>'code' from rc) ~ '^[A-Z]{5}$' and (select s->>'status' from rc) = 'waiting' and (select (s->>'isHost')::boolean from rc), 'Sara creates a room with a 5-letter code');
select t.ok(t.err('select public.tm_room_start((select s->>''code'' from rc))') like '%at least one more player%', 'cannot start alone');
select t.as_user('aaaaaaaa-0000-0000-0000-000000000003');
select t.ok(t.err('select public.tm_room_state((select s->>''code'' from rc))') like '%not in this room%', 'outsiders cannot see the room');
select t.ok(t.err('select public.tm_room_join(''ZZZZZ'')') like '%not found%', 'wrong code refused');
select t.ok(jsonb_array_length(public.tm_room_join(lower((select s->>'code' from rc)))->'players') = 2, 'Omar joins with the code (case-insensitive)');
select t.ok(t.err('select public.tm_room_start((select s->>''code'' from rc))') like '%Only the host%', 'only the host can start');
select t.ok((public.tm_room_progress((select s->>'code' from rc), 10, 10, 0)->>'status') = 'waiting', 'progress ignored before the race starts');
select t.as_user('aaaaaaaa-0000-0000-0000-000000000002');
select t.ok((public.tm_room_start((select s->>'code' from rc))->>'status') = 'countdown', 'host starts: 5 s countdown');
reset role; update public.tm_rooms set start_at = now() - interval '30 seconds'; set role authenticated; select t.as_user('aaaaaaaa-0000-0000-0000-000000000001');
select t.ok(t.err('select public.tm_room_join((select s->>''code'' from rc))') like '%already started%', 'cannot join a started race');
select t.as_user('aaaaaaaa-0000-0000-0000-000000000002');
select t.ok((public.tm_room_progress((select s->>'code' from rc), 20, 20, 1)->>'status') = 'racing', 'progress accepted while racing');
select t.ok(t.err('select public.tm_room_progress((select s->>''code'' from rc), 99, 10, 0)') like '%Invalid progress%', 'progress beyond the text rejected');
select t.ok(t.err('select public.tm_room_progress((select s->>''code'' from rc), 10, 12, 0)') like '%Invalid progress%', 'correct > typed rejected');
create temp table fin as select public.tm_room_progress((select s->>'code' from rc), 44, 44, 1) as s; grant select on fin to authenticated;
select t.ok((select (p->>'place')::int from fin, jsonb_array_elements(s->'players') p where (p->>'me')::boolean) = 1 and (select (p->>'wpm')::int from fin, jsonb_array_elements(s->'players') p where (p->>'me')::boolean) between 15 and 20, 'Sara finishes 1st with a server-calculated WPM');
select t.as_user('aaaaaaaa-0000-0000-0000-000000000003');
reset role; update public.tm_rooms set start_at = now() - interval '1 second'; set role authenticated; select t.as_user('aaaaaaaa-0000-0000-0000-000000000003');
select t.ok(t.err('select public.tm_room_progress((select s->>''code'' from rc), 44, 44, 0)') like '%too fast%', 'finishing 44 chars in 1 s (>300 WPM) rejected');
reset role; update public.tm_rooms set start_at = now() - interval '40 seconds'; set role authenticated; select t.as_user('aaaaaaaa-0000-0000-0000-000000000003');
create temp table fin2 as select public.tm_room_progress((select s->>'code' from rc), 44, 40, 4) as s; grant select on fin2 to authenticated;
select t.ok((select s->>'status' from fin2) = 'finished' and (select (p->>'place')::int from fin2, jsonb_array_elements(s->'players') p where (p->>'me')::boolean) = 2, 'Omar finishes 2nd -> race finished');
select t.ok(public.tm_room_leave((select s->>'code' from rc)), 'leave room');
