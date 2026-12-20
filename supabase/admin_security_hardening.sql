-- Typing Master – ADMIN SECURITY HARDENING (run once in Supabase → SQL Editor, AFTER schema.sql).
-- Safe to run more than once. Deletes NO data (no table is dropped, no row is touched).
--
-- What it guarantees afterwards:
--   * Browsers (anon = guests, authenticated = signed-in users) can NEVER write to any tm_* table directly.
--   * Nobody except the checked functions can read tm_admins, tm_scores, tm_rooms, tm_room_players.
--   * A player can read only HIS OWN row in tm_players; everyone can read only the row id = 'published' in tm_content.
--   * Every admin action (publish content, list players, add an admin) runs inside a function that first checks tm_is_admin().
--   * There is no way to become an admin from the browser: tm_admins can only be changed in the SQL Editor (service role / postgres).
-- It replaces any extra / too-open policy that may have been added by hand on these six tables.
begin;

alter table public.tm_players      enable row level security;
alter table public.tm_admins       enable row level security;
alter table public.tm_scores       enable row level security;
alter table public.tm_content      enable row level security;
alter table public.tm_rooms        enable row level security;
alter table public.tm_room_players enable row level security;

-- 1) Remove EVERY existing policy on these tables (the game only reaches them through the checked functions), then add back the two read-only ones.
do $$
declare r record;
begin
  for r in select schemaname, tablename, policyname from pg_policies
           where schemaname = 'public' and tablename in ('tm_players', 'tm_admins', 'tm_scores', 'tm_content', 'tm_rooms', 'tm_room_players')
  loop
    execute format('drop policy %I on %I.%I', r.policyname, r.schemaname, r.tablename);
  end loop;
end $$;
create policy "read own player"        on public.tm_players for select to authenticated using (id = auth.uid());
create policy "read published content" on public.tm_content for select to anon, authenticated using (id = 'published');

-- 2) Table privileges: take everything away from the browser roles, then give back only what the two policies above need.
revoke all on public.tm_players, public.tm_admins, public.tm_scores, public.tm_content, public.tm_rooms, public.tm_room_players from anon, authenticated;
grant select on public.tm_players to authenticated;
grant select on public.tm_content to anon, authenticated;
do $$ begin
  if exists (select 1 from pg_class where relname = 'tm_scores_id_seq' and relnamespace = 'public'::regnamespace) then
    execute 'revoke all on sequence public.tm_scores_id_seq from anon, authenticated';
  end if;
end $$;

-- 3) Function privileges: guests can only read the leaderboard; signed-in users get the game functions; admin checks happen INSIDE the functions.
revoke all on function public.tm_on_signup() from public, anon, authenticated;
revoke all on function public.tm_submit_result(text, integer, integer, integer, integer, integer), public.tm_publish_content(jsonb), public.tm_admin_players(), public.tm_admin_add(text),
  public.tm_room_state(text), public.tm_room_create(text), public.tm_room_join(text), public.tm_room_start(text), public.tm_room_progress(text, integer, integer, integer),
  public.tm_room_leave(text), public.tm_is_admin(), public.tm_leaderboard(text) from public, anon, authenticated;
grant execute on function public.tm_submit_result(text, integer, integer, integer, integer, integer), public.tm_publish_content(jsonb), public.tm_admin_players(), public.tm_admin_add(text),
  public.tm_room_state(text), public.tm_room_create(text), public.tm_room_join(text), public.tm_room_start(text), public.tm_room_progress(text, integer, integer, integer),
  public.tm_room_leave(text), public.tm_is_admin() to authenticated;
grant execute on function public.tm_leaderboard(text) to anon, authenticated;

-- 4) Defence in depth: even if somebody later grants write access by mistake, a browser role still cannot change tm_admins –
--    except through tm_admin_add(), which first checks that the caller is an admin.
create or replace function public.tm_admins_guard() returns trigger language plpgsql security invoker set search_path = public as $$
declare v_role text := coalesce(nullif(nullif(current_setting('request.jwt.claims', true), '')::json->>'role', ''), current_user);
begin
  if v_role in ('anon', 'authenticated') and coalesce(current_setting('tm.admin_add', true), '') <> 'on' then
    raise exception 'tm_admins can only be changed from the SQL Editor.';
  end if;
  return coalesce(new, old);
end $$;
drop trigger if exists tm_admins_guard on public.tm_admins;
create trigger tm_admins_guard before insert or update or delete on public.tm_admins for each row execute function public.tm_admins_guard();
create or replace function public.tm_admin_add(p_email text) returns boolean language plpgsql security definer set search_path = public, auth as $$
declare v_id uuid;
begin
  if not public.tm_is_admin() then raise exception 'Admins only.'; end if;
  select id into v_id from auth.users where lower(email) = lower(trim(p_email));
  if v_id is null then raise exception 'No account with that e-mail. Ask the person to sign up first.'; end if;
  perform set_config('tm.admin_add', 'on', true);   -- lets the guard trigger know this insert comes from the checked function
  insert into public.tm_admins (user_id) values (v_id) on conflict do nothing; return true;
end $$;
revoke all on function public.tm_admins_guard() from public, anon, authenticated;
revoke all on function public.tm_admin_add(text) from public, anon; grant execute on function public.tm_admin_add(text) to authenticated;

commit;
-- Next: run supabase/admin_security_audit.sql – every row should say OK (or CHECK for the admin list).
