-- V5: weekly seasons settle on the server, with no browser open. Run after v2_features.sql. Safe to re-run.
-- Settles every finished week (last 8) that has no winner yet; the week_start primary key blocks double rewards.
create or replace function public.tm_season_settle() returns integer language plpgsql security definer set search_path = public as $$
declare w timestamptz; v_top uuid; v_xp integer; n integer := 0;
begin
  for i in 1..8 loop
    w := date_trunc('week', now()) - make_interval(weeks => i);
    v_top := null;
    select s.user_id, sum(s.xp)::int into v_top, v_xp from public.tm_scores s
      where s.created_at >= w and s.created_at < w + interval '7 days' and not s.flagged
      group by s.user_id order by sum(s.xp) desc, s.user_id limit 1;
    if v_top is null or v_xp <= 0 then continue; end if;
    insert into public.tm_season_awards (week_start, user_id, xp, coins) values (w::date, v_top, v_xp, 200) on conflict (week_start) do nothing;
    if found then update public.tm_players set coins = coins + 200 where id = v_top; n := n + 1; end if;
  end loop;
  return n;
end $$;
revoke all on function public.tm_season_settle() from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('tm-season-settle', '10 0 * * *', 'select public.tm_season_settle()');
  else
    raise notice 'pg_cron is not available: enable it, then run this file again.';
  end if;
end $$;
-- Rollback: select cron.unschedule('tm-season-settle'); drop function public.tm_season_settle();
