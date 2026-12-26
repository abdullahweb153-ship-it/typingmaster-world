do $$
declare u uuid := gen_random_uuid(); c0 int; c1 int;
begin
  insert into auth.users (id, email) values (u, 'u5@x.test');
  insert into public.tm_players (id, username) values (u, 'season5') on conflict (id) do nothing;
  insert into public.tm_scores (user_id, mode, wpm, acc, chars, ms, xp, created_at) values (u, 'test', 40, 95, 200, 60000, 500, date_trunc('week', now()) - interval '3 days');
  select coins into c0 from public.tm_players where id = u;
  raise notice '% settles last week', case when public.tm_season_settle() = 1 then 'PASS' else 'FAIL' end;
  raise notice '% second run pays nothing', case when public.tm_season_settle() = 0 then 'PASS' else 'FAIL' end;
  select coins into c1 from public.tm_players where id = u;
  raise notice '% winner paid exactly once', case when c1 = c0 + 200 then 'PASS' else 'FAIL' end;
  raise notice '% clients cannot call it', case when not has_function_privilege('authenticated', 'public.tm_season_settle()', 'execute') then 'PASS' else 'FAIL' end;
end $$;
