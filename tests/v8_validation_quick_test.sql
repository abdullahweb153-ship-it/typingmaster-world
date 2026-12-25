-- Quick V8 input-validation checks. LOCAL THROWAWAY database tm_test only, never Supabase. Rolls back.
--   psql -X -U postgres -d tm_test -v ON_ERROR_STOP=1 -f tests/v8_validation_quick_test.sql
-- Same prerequisites as tests/v8_sql_test.sql, which is the full suite.
\set ON_ERROR_STOP on
begin;
do $$ begin
  if current_database() <> 'tm_test' or exists (select 1 from pg_roles where rolname = 'supabase_admin') then
    raise exception 'Refusing to run: expected the dedicated local database tm_test.';
  end if;
end $$;
do $$
declare u uuid := gen_random_uuid(); a uuid; j jsonb; t uuid;
begin
  insert into auth.users (id,email) values (u,'val@x.test');
  insert into public.tm_players (id,username) values (u,'valprobe') on conflict do nothing;
  perform set_config('request.jwt.claim.sub', u::text, true); perform set_config('request.jwt.claims', json_build_object('sub',u)::text, true);
  a := public.tm_attempt_start('practice'); update public.tm_attempts set started_at = now() - interval '60 seconds' where id = a;
  create temp table c(name text, sql text) on commit drop;
  insert into c values
   ('null p_ms', format('select public.tm_submit_result(%L::uuid,''words'',100,100,100,100,null)', a)),
   ('negative p_ms', format('select public.tm_submit_result(%L::uuid,''words'',100,100,100,100,-5)', a)),
   ('null p_chars', format('select public.tm_submit_result(%L::uuid,''words'',null,100,100,100,30000)', a)),
   ('negative p_chars', format('select public.tm_submit_result(%L::uuid,''words'',-1,0,0,0,30000)', a)),
   ('null text', 'select public.tm_typed_correct(''abc'', null)'),
   ('null typed', 'select public.tm_typed_correct(null, ''abc'')'),
   ('null race typed', 'select public.tm_room_progress(''ZZZZ'',null,0,0)'),
   ('null race errors', 'select public.tm_room_progress(''ZZZZ'',1,1,null)'),
   ('negative race value', 'select public.tm_room_progress(''ZZZZ'',-1,0,0)');
  for j in select to_jsonb(c) from c loop
    begin execute j->>'sql'; raise notice 'FAIL % accepted', j->>'name';
    exception when others then raise notice '% % -> %', case when sqlerrm ~ '(Result rejected|Invalid progress)' then 'PASS' else 'FAIL' end, j->>'name', sqlerrm; end;
  end loop;
  j := public.tm_submit_result(a,'words',100,100,100,100,2000);   -- claims 2 s, server saw 60 s
  raise notice '% practice scored on server time (wpm %)', case when (j->>'wpm')::int = 20 then 'PASS' else 'FAIL' end, j->>'wpm';
  insert into public.tm_tournaments (title,text,starts_at,ends_at) values ('val','abcdefghij abcdefghij abcdefghij',now()-interval '1 min',now()+interval '1 hour') returning id into t;
  a := public.tm_attempt_start('tournament', t); update public.tm_attempts set started_at = now() - interval '24 seconds' where id = a;
  j := public.tm_tournament_submit(t, a, 'abcdefghij abcdefghij abcdefghij', 32, 32, 2000);
  raise notice '% tournament scored on server time (wpm %)', case when (j->>'wpm')::int = 16 then 'PASS' else 'FAIL' end, j->>'wpm';
  a := public.tm_attempt_start('practice'); update public.tm_attempts set started_at = now() - interval '2 hours' where id = a;
  begin perform public.tm_submit_result(a,'words',100,100,100,100,30000); raise notice 'FAIL expired accepted';
  exception when others then raise notice '% expired attempt -> %', case when sqlerrm like '%expired%' then 'PASS' else 'FAIL' end, sqlerrm; end;
  raise notice '% helper not callable by clients', case when not has_function_privilege('authenticated','public.tm_typed_correct(text,text)','execute') then 'PASS' else 'FAIL' end;
end $$;
rollback;
