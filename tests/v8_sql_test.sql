do $$
declare u uuid := gen_random_uuid(); wk date := (date_trunc('week', now()) - interval '7 days')::date; t uuid; a uuid; c int; n int;
  txt text := 'short tournament text here'; ok boolean;
begin
  insert into auth.users (id,email) values (u,'s8@x.test');
  insert into public.tm_players (id,username) values (u,'s8probe') on conflict do nothing;
  delete from public.tm_season_awards; delete from public.tm_scores;
  insert into public.tm_scores (user_id,mode,wpm,acc,chars,ms,xp,flagged,created_at) values (u,'x',40,95,100,30000,50,false,wk + interval '1 day');
  perform set_config('request.jwt.claim.sub', u::text, true); perform set_config('request.jwt.claims', json_build_object('sub',u)::text, true);
  select coins into c from public.tm_players where id=u;
  for i in 0..6 loop perform public.tm_season_close(wk + i); end loop;
  raise notice '% seven claims pay 200 once', case when (select coins from public.tm_players where id=u) = c + 200 then 'PASS' else 'FAIL' end;
  insert into public.tm_tournaments (title,text,starts_at,ends_at) values ('s8',txt,now()-interval '1 min',now()+interval '1 hour') returning id into t;
  raise notice '% old count-based submit not callable', case when not has_function_privilege('authenticated','public.tm_tournament_submit(uuid,integer,integer,integer,integer,integer)','execute')
    and not has_function_privilege('authenticated','public.tm_submit_result(text,integer,integer,integer,integer,integer)','execute') then 'PASS' else 'FAIL' end;
  begin perform public.tm_tournament_submit(t, gen_random_uuid(), txt, 30, 30, 5000); ok := false; exception when others then ok := sqlerrm like '%no valid attempt%'; end;
  raise notice '% invented attempt rejected', case when ok then 'PASS' else 'FAIL' end;
  a := public.tm_attempt_start('tournament', t);
  begin perform public.tm_tournament_submit(t, a, repeat('x',1200), 1250, 1200, 60000); ok := false; exception when others then ok := sqlerrm like '%longer than the text%'; end;
  raise notice '% 1200 characters on a short text rejected', case when ok then 'PASS' else 'FAIL' end;
  begin perform public.tm_tournament_submit(t, a, txt, 30, 30, 60000); ok := false; exception when others then ok := sqlerrm like '%server clock%'; end;
  raise notice '% time longer than the server saw is rejected', case when ok then 'PASS' else 'FAIL' end;
  update public.tm_attempts set started_at = now() - interval '12 seconds' where id = a;
  perform public.tm_tournament_submit(t, a, 'XXXXX' || substr(txt, 6), 30, 26, 10000);
  select correct_chars into n from public.tm_tournament_entries where tournament_id=t and user_id=u;
  raise notice '% server counts correct characters itself', case when n = length(txt) - 5 then 'PASS' else 'FAIL' end;
  begin perform public.tm_tournament_submit(t, a, txt, 30, 30, 10000); ok := false; exception when others then ok := sqlerrm like '%no valid attempt%'; end;
  raise notice '% attempt cannot be reused', case when ok then 'PASS' else 'FAIL' end;
  a := public.tm_attempt_start('practice');
  update public.tm_attempts set started_at = now() - interval '40 seconds' where id = a;
  perform public.tm_attempt_start('practice');
  begin perform public.tm_submit_result(a, 'words', 100, 100, 100, 100, 30000); ok := false; exception when others then ok := sqlerrm like '%no valid attempt%'; end;
  raise notice '% a newer attempt retires the older one', case when ok then 'PASS' else 'FAIL' end;
  a := public.tm_attempt_start('practice');
  begin perform public.tm_submit_result(a, 'words', 1000, 1000, 1000, 1000, 2000); ok := false; exception when others then ok := sqlerrm like '%server clock%'; end;
  raise notice '% invented practice result rejected', case when ok then 'PASS' else 'FAIL' end;
  begin for i in 1..31 loop perform public.tm_attempt_start('practice'); end loop; ok := false; exception when others then ok := sqlerrm like '%slow down%'; end;
  raise notice '% attempt rate limited', case when ok then 'PASS' else 'FAIL' end;
end $$;
