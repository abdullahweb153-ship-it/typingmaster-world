-- V8 security tests. LOCAL THROWAWAY PostgreSQL ONLY, run with psql (not the Supabase SQL Editor):
--   psql -X -U postgres -d tm_test -v ON_ERROR_STOP=1 -f tests/v8_sql_test.sql
-- Needs tests/sb_stub.sql, then schema, admin_security_hardening, v2, v3, v4, v5, v7, v8.
-- Every change happens in one transaction that is rolled back.
\set ON_ERROR_STOP on
\set ON_ERROR_ROLLBACK off
\encoding UTF8
begin;
set local timezone = 'UTC';
set local standard_conforming_strings = on;

create function pg_temp.guard() returns void language plpgsql as $f$
begin
  if current_database() <> 'tm_test' then raise exception 'Refusing to run: expected the dedicated local database tm_test.'; end if;
  if exists (select 1 from pg_roles where rolname = 'supabase_admin') then raise exception 'Refusing to run: this looks like a Supabase server.'; end if;
end $f$;
select pg_temp.guard();

-- Assertions are recorded; any FAIL makes psql exit with status 1 at the end.
create temporary table v8_test_results (test_name text not null, passed boolean not null, detail text) on commit preserve rows;

create function pg_temp.expect(p_name text, p_sql text, p_msg text) returns void language plpgsql as $f$
declare got text;
begin
  begin
    execute p_sql;
    insert into v8_test_results values (p_name, false, 'statement unexpectedly succeeded');
    raise notice 'FAIL % (accepted)', p_name;
  exception when others then
    got := sqlerrm;
    if got = p_msg then
      insert into v8_test_results values (p_name, true, null);
      raise notice 'PASS %', p_name;
    else
      insert into v8_test_results values (p_name, false, 'expected: ' || p_msg || '; got: ' || got);
      raise notice 'FAIL % (expected: %, got: %)', p_name, p_msg, got;
    end if;
  end;
end $f$;
create function pg_temp.check_that(p_name text, p_ok boolean) returns void language plpgsql as $f$
declare ok boolean := coalesce(p_ok, false);
begin
  insert into v8_test_results values (p_name, ok, case when ok then null else 'condition was false or NULL' end);
  raise notice '% %', case when ok then 'PASS' else 'FAIL' end, p_name;
end $f$;
create function pg_temp.act_as(p uuid) returns void language plpgsql as $f$
begin perform set_config('request.jwt.claim.sub', p::text, true); perform set_config('request.jwt.claims', json_build_object('sub', p)::text, true); end $f$;
-- a call that must succeed: failures are recorded and the remaining tests still run
create function pg_temp.must(p_name text, p_sql text) returns void language plpgsql as $f$
declare got text;
begin
  begin
    execute p_sql;
    insert into v8_test_results values (p_name, true, null);
    raise notice 'PASS %', p_name;
  exception when others then
    got := sqlerrm;
    insert into v8_test_results values (p_name, false, got);
    raise notice 'FAIL % (got: %)', p_name, got;
  end;
end $f$;
-- a fresh attempt that the server believes started p_secs ago
create function pg_temp.attempt(p_kind text, p_ref uuid, p_secs numeric) returns uuid language plpgsql as $f$
declare a uuid := public.tm_attempt_start(p_kind, p_ref);
begin update public.tm_attempts set started_at = clock_timestamp() - make_interval(secs => p_secs) where id = a; return a; end $f$;

do $$
declare u uuid := gen_random_uuid(); o uuid := gen_random_uuid(); wk date := (date_trunc('week', now()) - interval '7 days')::date;
  t uuid; cl uuid; asg uuid; a uuid; pa uuid; c int; n int; ms int; f text; i integer;
  txt text := 'short tournament text here';
  sr constant text := 'select public.tm_submit_result(%L::uuid,''words'',%s,%s,%s,%s,%s)';
  ts constant text := 'select public.tm_tournament_submit(%L::uuid,%L::uuid,%L,%s,%s,%s)';
  rp constant text := 'select public.tm_room_progress(''QZKVT'',%s,%s,%s)';
  bad constant text := 'Result rejected: invalid time or character count.';
  clockmsg constant text := 'Result rejected: faster than the server clock allows.';
begin
  perform pg_temp.guard();   -- same statement as the deletes below, whatever the client settings are
  insert into auth.users (id,email) values (u, u || '@x.test'), (o, o || '@x.test');
  insert into public.tm_players (id,username) values (u,'s8_' || left(u::text, 8)), (o,'o8_' || left(o::text, 8)) on conflict do nothing;
  perform pg_temp.act_as(u);

  -- season: seven dates of one week
  delete from public.tm_season_awards; delete from public.tm_scores;
  insert into public.tm_scores (user_id,mode,wpm,acc,chars,ms,xp,flagged,created_at) values (u,'x',40,95,100,30000,50,false,wk + interval '1 day');
  select coins into c from public.tm_players where id = u;
  for i in 0..6 loop perform public.tm_season_close(wk + i); end loop;
  perform pg_temp.check_that('seven claims pay 200 once', (select coins from public.tm_players where id = u) = c + 200
    and (select count(*) from public.tm_season_awards) = 1);

  perform pg_temp.check_that('server settle does not pay the same week twice', public.tm_season_settle() = 0
    and (select coins from public.tm_players where id = u) = c + 200);
  perform pg_temp.check_that('non-Monday award refused by constraint', exists (select 1 from pg_constraint where conname = 'tm_season_awards_monday'));
  perform pg_temp.expect('non-Monday insert', format('insert into public.tm_season_awards (week_start,user_id,xp,coins) values (%L,%L,1,200)', wk + 1, u),
    'new row for relation "tm_season_awards" violates check constraint "tm_season_awards_monday"');

  foreach f in array array['tm_attempt_start(text,uuid)', 'tm_submit_result(uuid,text,integer,integer,integer,integer,integer)',
    'tm_tournament_submit(uuid,uuid,text,integer,integer,integer)', 'tm_assignment_submit(uuid,uuid,text,integer,integer,integer)', 'tm_room_progress(text,integer,integer,integer)'] loop
    perform pg_temp.check_that('signed-in only: ' || f, has_function_privilege('authenticated', 'public.' || f, 'execute')
      and not has_function_privilege('anon', 'public.' || f, 'execute'));
    perform pg_temp.check_that('definer with safe search_path: ' || f, (select prosecdef and 'search_path=public, pg_temp' = any(proconfig) from pg_proc where oid = ('public.' || f)::regprocedure));
  end loop;
  foreach f in array array['tm_attempts', 'tm_season_awards_reverted'] loop
    perform pg_temp.check_that('RLS on and closed to clients: ' || f, (select relrowsecurity from pg_class where oid = ('public.' || f)::regclass)
      and not has_table_privilege('authenticated', 'public.' || f, 'select,insert,update,delete') and not has_table_privilege('anon', 'public.' || f, 'select,insert,update,delete'));
  end loop;

  foreach f in array array['tm_submit_result(text,integer,integer,integer,integer,integer)', 'tm_tournament_submit(uuid,integer,integer,integer,integer,integer)',
    'tm_assignment_submit(uuid,integer,integer,integer,integer,integer)', 'tm_room_progress_core(text,integer,integer,integer)',
    'tm_attempt_use(uuid,text,uuid,integer,integer)', 'tm_typed_correct(text,text)'] loop
    perform pg_temp.check_that('clients cannot call ' || f, not has_function_privilege('authenticated', 'public.' || f, 'execute')
      and not has_function_privilege('anon', 'public.' || f, 'execute'));
  end loop;

  -- input guards, each on a live attempt so only the guard can reject
  a := pg_temp.attempt('practice', null, 60);
  perform pg_temp.expect('null p_ms', format(sr, a, 100, 100, 100, 100, 'null'), bad);
  perform pg_temp.expect('negative p_ms', format(sr, a, 100, 100, 100, 100, -5), bad);
  perform pg_temp.expect('null p_chars', format(sr, a, 'null', 100, 100, 100, 30000), bad);
  perform pg_temp.expect('negative p_chars', format(sr, a, -1, 0, 0, 0, 30000), bad);

  perform pg_temp.expect('null correct characters', format(sr, a, 100, 'null', 100, 100, 30000), 'Result rejected: numbers do not add up.');
  perform pg_temp.expect('negative correct characters', format(sr, a, 100, -1, 100, 100, 30000), 'Result rejected: numbers do not add up.');
  perform pg_temp.expect('null keystrokes', format(sr, a, 100, 100, 'null', 100, 30000), 'Result rejected: keystroke counts do not add up.');
  perform pg_temp.expect('invalid mode', format('select public.tm_submit_result(%L::uuid,''BAD MODE'',100,100,100,100,30000)', a), 'Invalid mode.');
  perform pg_temp.act_as(o);
  perform pg_temp.expect('another user''s attempt', format(sr, a, 100, 100, 100, 100, 30000), 'Result rejected: no valid attempt.');
  perform pg_temp.act_as(u);
  perform pg_temp.expect('unknown attempt type', 'select public.tm_attempt_start(''hack'')', 'Unknown attempt type.');

  -- server-measured timing: 60 s on the server, 2 s claimed
  perform pg_temp.must('practice result accepted', format(sr, a, 100, 100, 100, 100, 2000));
  select s.ms into ms from public.tm_scores s where user_id = u and mode = 'words';
  perform pg_temp.check_that('practice stores server time (' || ms || ' ms)', ms between 60000 and 70000);
  perform pg_temp.expect('attempt cannot be reused', format(sr, a, 100, 100, 100, 100, 2000), 'Result rejected: no valid attempt.');

  -- each rejection rule on its own
  a := pg_temp.attempt('practice', null, 10);
  perform pg_temp.expect('claimed time alone too long', format(sr, a, 100, 100, 100, 100, 60000), clockmsg);
  a := pg_temp.attempt('practice', null, 1);
  perform pg_temp.expect('character rate alone too high', format(sr, a, 200, 200, 200, 200, 1000), clockmsg);
  a := pg_temp.attempt('practice', null, 7200);
  perform pg_temp.expect('expired attempt', format(sr, a, 100, 100, 100, 100, 30000), 'Result rejected: the attempt has expired.');
  a := pg_temp.attempt('practice', null, 40);
  perform public.tm_attempt_start('practice');
  perform pg_temp.expect('newer attempt retires older', format(sr, a, 100, 100, 100, 100, 30000), 'Result rejected: no valid attempt.');

  -- tournament
  insert into public.tm_tournaments (title,text,starts_at,ends_at) values ('s8', txt, now() - interval '1 min', now() + interval '1 hour') returning id into t;
  pa := pg_temp.attempt('practice', null, 24);
  perform pg_temp.expect('practice attempt rejected by tournament endpoint', format(ts, t, pa, txt, 30, 30, 5000), 'Result rejected: no valid attempt.');
  perform pg_temp.expect('invented attempt', format(ts, t, gen_random_uuid(), txt, 30, 30, 5000), 'Result rejected: no valid attempt.');
  a := pg_temp.attempt('tournament', t, 60);
  perform pg_temp.expect('typed longer than text', format(ts, t, a, repeat('x', 1200), 1250, 1200, 20000), 'Result rejected: longer than the text.');
  perform pg_temp.expect('null typed', format('select public.tm_tournament_submit(%L::uuid,%L::uuid,null,30,30,20000)', t, a), 'Result rejected: longer than the text.');
  a := pg_temp.attempt('tournament', t, 24);   -- fresh attempt: the 60 s one above is only for the length checks
  perform pg_temp.must('tournament result accepted', format(ts, t, a, 'XXXXX' || substr(txt, 6), 30, 26, 2000));
  select correct_chars, e.ms into n, ms from public.tm_tournament_entries e where tournament_id = t and user_id = u;
  perform pg_temp.check_that('server counts correct characters', n = length(txt) - 5);
  perform pg_temp.check_that('tournament stores server time (' || ms || ' ms)', ms between 24000 and 34000);

  -- assignment
  insert into public.tm_classes (teacher,name,code) values (o, 'c8', 'QZKVT2') returning id into cl;
  insert into public.tm_assignments (class_id,title,text) values (cl, 'a8', txt) returning id into asg;
  perform pg_temp.expect('non-member learns nothing', format('select public.tm_assignment_submit(%L::uuid,%L::uuid,%L,30,30,5000)', asg, gen_random_uuid(), repeat('x', 99)), 'Assignment not found.');
  perform pg_temp.expect('non-member cannot start an attempt', format('select public.tm_attempt_start(''assignment'',%L)', asg), 'Assignment not found.');
  insert into public.tm_class_members (class_id,user_id) values (cl, u);
  a := pg_temp.attempt('assignment', asg, 24);
  perform pg_temp.must('assignment result accepted', format('select public.tm_assignment_submit(%L::uuid,%L::uuid,%L,26,26,2000)', asg, a, txt));
  select r.ms into ms from public.tm_assignment_results r where assignment_id = asg and user_id = u;
  perform pg_temp.check_that('assignment stores server time (' || ms || ' ms)', ms between 24000 and 34000);

  -- race: a real running room with this user in it
  insert into public.tm_rooms (code,host,text,status,start_at) values ('QZKVT', u, repeat('abcde ', 40), 'racing', now() - interval '60 seconds');
  insert into public.tm_room_players (code,user_id,username,last_at) values ('QZKVT', u, 's8_' || left(u::text, 8), now() - interval '60 seconds');
  perform pg_temp.must('race call accepted', format(rp, 20, 18, 2));
  perform pg_temp.check_that('valid race progress stored', (select typed = 20 and correct = 18 from public.tm_room_players where code = 'QZKVT' and user_id = u));
  perform pg_temp.expect('race null typed', format(rp, 'null', 0, 0), 'Invalid progress.');
  perform pg_temp.expect('race null errors', format(rp, 25, 20, 'null'), 'Invalid progress.');
  perform pg_temp.expect('race negative', format(rp, -1, 0, 0), 'Invalid progress.');
  perform pg_temp.expect('race typed backwards', format(rp, 10, 10, 2), 'Progress cannot go backwards.');
  perform pg_temp.expect('race correct backwards', format(rp, 25, 10, 2), 'Progress cannot go backwards.');
  update public.tm_room_players set last_at = clock_timestamp() - interval '1 second' where code = 'QZKVT';
  perform pg_temp.expect('race jump too fast', format(rp, 150, 140, 2), 'Progress rejected: too fast.');
  perform pg_temp.act_as(o);
  perform pg_temp.expect('race non-member', format(rp, 5, 5, 0), 'You are not in this room.');

  -- repeated small jumps must not finish a race that started 2 seconds ago
  perform pg_temp.act_as(u);
  insert into public.tm_rooms (code,host,text,status,start_at) values ('QZKVU', u, repeat('abcde ', 40), 'racing', now() - interval '2 seconds');
  insert into public.tm_room_players (code,user_id,username,last_at) values ('QZKVU', u, 'burst', now() - interval '2 seconds');
  begin for i in 1..16 loop perform public.tm_room_progress('QZKVU', i * 15, 0, 0); end loop; exception when others then null; end;
  perform pg_temp.check_that('rapid calls cannot finish a race instantly', (select finished_at is null from public.tm_room_players where code = 'QZKVU' and user_id = u));

  update public.tm_tournaments set ends_at = now() - interval '1 second' where id = t;
  perform pg_temp.expect('closed tournament', format('select public.tm_attempt_start(''tournament'',%L)', t), 'Tournament is not open.');

  -- rate limit
  perform pg_temp.act_as(o);
  begin
    for i in 1..30 loop perform public.tm_attempt_start('practice'); end loop;
    perform pg_temp.check_that('30 attempts allowed', true);
  exception when others then perform pg_temp.check_that('30 attempts allowed', false); end;
  perform pg_temp.expect('31st attempt refused', 'select public.tm_attempt_start(''practice'')', 'Too many attempts – slow down.');
end $$;

-- Fail the psql run if any assertion failed. Disconnecting after this error rolls back the transaction.
do $$
declare n integer; total integer; details text;
begin
  select count(*) filter (where not passed), count(*),
         string_agg(test_name || ': ' || coalesce(detail, 'failed'), '; ' order by test_name) filter (where not passed)
    into n, total, details
    from v8_test_results;
  if n > 0 then
    raise exception 'V8 SQL tests FAILED: % of % assertions. %', n, total, details;
  end if;
  raise notice 'ALL V8 SQL TESTS PASSED: % assertions.', total;
end $$;
rollback;
