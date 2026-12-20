-- Typing Master – Supabase schema (optional online mode).
-- Run once in Supabase → SQL Editor. Safe to run again (idempotent). Deletes no data.
-- Provides: player profiles, server-checked results + leaderboard, admin roles, published content and real multiplayer race rooms.

-- ============ tables ============
create table if not exists public.tm_players (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null default 'Player' check (char_length(username) between 1 and 20),
  xp integer not null default 0, coins integer not null default 0, games integer not null default 0, best_wpm integer not null default 0,
  created_at timestamptz not null default now()
);
create table if not exists public.tm_admins (user_id uuid primary key references auth.users(id) on delete cascade, added_at timestamptz not null default now());
create table if not exists public.tm_scores (
  id bigserial primary key, user_id uuid not null references auth.users(id) on delete cascade, mode text not null check (char_length(mode) <= 20),
  wpm integer not null, acc numeric(5,1) not null, chars integer not null, ms integer not null, created_at timestamptz not null default now()
);
create index if not exists tm_scores_mode_wpm on public.tm_scores (mode, wpm desc);
create index if not exists tm_scores_user_time on public.tm_scores (user_id, created_at desc);
create table if not exists public.tm_content (id text primary key, data jsonb not null, updated_at timestamptz not null default now(), updated_by uuid);
create table if not exists public.tm_rooms (
  code text primary key check (code ~ '^[A-Z]{5}$'), host uuid not null references auth.users(id) on delete cascade, text text not null,
  status text not null default 'waiting' check (status in ('waiting', 'countdown', 'racing', 'finished')),
  start_at timestamptz, max_players integer not null default 6, created_at timestamptz not null default now()
);
create table if not exists public.tm_room_players (
  code text not null references public.tm_rooms(code) on delete cascade, user_id uuid not null references auth.users(id) on delete cascade,
  username text not null, typed integer not null default 0, correct integer not null default 0, errors integer not null default 0,
  finished_at timestamptz, wpm integer, place integer, joined_at timestamptz not null default now(), last_at timestamptz not null default now(),
  primary key (code, user_id)
);

-- ============ row level security: no direct writes, everything goes through the checked functions below ============
alter table public.tm_players enable row level security;
alter table public.tm_admins enable row level security;
alter table public.tm_scores enable row level security;
alter table public.tm_content enable row level security;
alter table public.tm_rooms enable row level security;
alter table public.tm_room_players enable row level security;
drop policy if exists "read own player" on public.tm_players;
create policy "read own player" on public.tm_players for select to authenticated using (id = auth.uid());
drop policy if exists "read published content" on public.tm_content;
create policy "read published content" on public.tm_content for select to anon, authenticated using (id = 'published');
revoke insert, update, delete on public.tm_players, public.tm_admins, public.tm_scores, public.tm_content, public.tm_rooms, public.tm_room_players from anon, authenticated;

-- new sign-ups get a player row
create or replace function public.tm_on_signup() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.tm_players (id, username)
  values (new.id, left(coalesce(nullif(trim(new.raw_user_meta_data->>'username'), ''), 'Player'), 20))
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists tm_on_signup on auth.users;
create trigger tm_on_signup after insert on auth.users for each row execute function public.tm_on_signup();

create or replace function public.tm_is_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.tm_admins where user_id = auth.uid());
$$;

-- ============ results (server re-checks every number) ============
create or replace function public.tm_submit_result(p_mode text, p_chars integer, p_correct_chars integer, p_keys integer, p_correct_keys integer, p_ms integer)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_wpm numeric; v_acc numeric; v_xp integer; v_coins integer; v_last timestamptz;
begin
  if v_uid is null then raise exception 'Please sign in first.'; end if;
  if p_mode is null or p_mode !~ '^[a-z0-9_-]{2,20}$' then raise exception 'Invalid mode.'; end if;
  if p_ms < 1500 or p_ms > 3600000 or p_chars < 5 or p_chars > 50000 or p_correct_chars < 0 or p_correct_chars > p_chars
     or p_keys < p_chars - 0 or p_correct_keys < 0 or p_correct_keys > p_keys then raise exception 'Result rejected: numbers do not add up.'; end if;
  select max(created_at) into v_last from public.tm_scores where user_id = v_uid;
  if v_last is not null and v_last > now() - interval '2 seconds' then raise exception 'Too many results – slow down.'; end if;
  v_wpm := (p_correct_chars / 5.0) / (p_ms / 60000.0);
  v_acc := round(100.0 * p_correct_keys / greatest(p_keys, 1), 1);
  if v_wpm > 250 then raise exception 'Result rejected: speed is not humanly possible.'; end if;
  v_xp := round(p_chars * 0.5 * v_acc / 100.0); v_coins := round(p_correct_chars / 5.0 * 0.2);
  insert into public.tm_scores (user_id, mode, wpm, acc, chars, ms) values (v_uid, p_mode, round(v_wpm), v_acc, p_chars, p_ms);
  update public.tm_players set xp = xp + v_xp, coins = coins + v_coins, games = games + 1, best_wpm = greatest(best_wpm, round(v_wpm)::int) where id = v_uid;
  return jsonb_build_object('wpm', round(v_wpm), 'acc', v_acc, 'xp', v_xp, 'coins', v_coins);
end $$;

create or replace function public.tm_leaderboard(p_mode text default 'all')
returns table (username text, best_wpm integer, acc numeric, games bigint) language sql stable security definer set search_path = public as $$
  select p.username, max(s.wpm)::int, round(avg(s.acc), 1), count(*)
  from public.tm_scores s join public.tm_players p on p.id = s.user_id
  where p_mode = 'all' or s.mode = p_mode
  group by p.id, p.username order by 2 desc, 3 desc limit 50;
$$;

-- ============ admin ============
create or replace function public.tm_publish_content(p_data jsonb) returns timestamptz language plpgsql security definer set search_path = public as $$
declare v_now timestamptz := now();
begin
  if not public.tm_is_admin() then raise exception 'Admins only.'; end if;
  if jsonb_typeof(p_data) <> 'object' or pg_column_size(p_data) > 1000000 then raise exception 'Content must be an object under 1 MB.'; end if;
  insert into public.tm_content (id, data, updated_at, updated_by) values ('published', p_data, v_now, auth.uid())
  on conflict (id) do update set data = excluded.data, updated_at = excluded.updated_at, updated_by = excluded.updated_by;
  return v_now;
end $$;
create or replace function public.tm_admin_players() returns table (id uuid, username text, xp integer, coins integer, games integer, best_wpm integer, created_at timestamptz)
language plpgsql security definer set search_path = public as $$
begin
  if not public.tm_is_admin() then raise exception 'Admins only.'; end if;
  return query select p.id, p.username, p.xp, p.coins, p.games, p.best_wpm, p.created_at from public.tm_players p order by p.created_at desc limit 500;
end $$;
create or replace function public.tm_admin_add(p_email text) returns boolean language plpgsql security definer set search_path = public, auth as $$
declare v_id uuid;
begin
  if not public.tm_is_admin() then raise exception 'Admins only.'; end if;
  select id into v_id from auth.users where lower(email) = lower(trim(p_email));
  if v_id is null then raise exception 'No account with that e-mail. Ask the person to sign up first.'; end if;
  insert into public.tm_admins (user_id) values (v_id) on conflict do nothing; return true;
end $$;

-- ============ multiplayer race rooms ============
create or replace function public.tm_room_state(p_code text) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); r public.tm_rooms; v_players jsonb;
begin
  select * into r from public.tm_rooms where code = upper(p_code);
  if not found then raise exception 'Room not found.'; end if;
  if not exists (select 1 from public.tm_room_players where code = r.code and user_id = v_uid) then raise exception 'You are not in this room.'; end if;
  if r.status = 'countdown' and now() >= r.start_at then update public.tm_rooms set status = 'racing' where code = r.code; r.status := 'racing'; end if;
  if r.status = 'racing' and (not exists (select 1 from public.tm_room_players where code = r.code and finished_at is null) or now() > r.start_at + interval '10 minutes') then
    update public.tm_rooms set status = 'finished' where code = r.code; r.status := 'finished';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', user_id, 'name', username, 'typed', typed, 'correct', correct, 'errors', errors, 'wpm', wpm, 'place', place,
           'done', finished_at is not null, 'me', user_id = v_uid, 'host', user_id = r.host) order by place nulls last, typed desc, joined_at), '[]'::jsonb)
    into v_players from public.tm_room_players where code = r.code;
  return jsonb_build_object('code', r.code, 'status', r.status, 'text', r.text, 'length', char_length(r.text), 'startIn', case when r.start_at is null then null else extract(epoch from (r.start_at - now())) end,
    'isHost', r.host = v_uid, 'players', v_players, 'max', r.max_players);
end $$;

create or replace function public.tm_room_create(p_text text) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_code text; v_name text; i integer := 0;
begin
  if v_uid is null then raise exception 'Please sign in first.'; end if;
  if p_text is null or char_length(p_text) < 20 or char_length(p_text) > 2000 or p_text !~ '^[ -~]+$' then raise exception 'Race text must be 20–2000 normal characters.'; end if;
  delete from public.tm_rooms where created_at < now() - interval '2 hours';
  loop
    v_code := ''; for j in 1..5 loop v_code := v_code || chr(65 + floor(random() * 26)::int); end loop;
    exit when not exists (select 1 from public.tm_rooms where code = v_code); i := i + 1; if i > 20 then raise exception 'Try again.'; end if;
  end loop;
  select username into v_name from public.tm_players where id = v_uid;
  insert into public.tm_rooms (code, host, text) values (v_code, v_uid, p_text);
  insert into public.tm_room_players (code, user_id, username) values (v_code, v_uid, coalesce(v_name, 'Player'));
  return public.tm_room_state(v_code);
end $$;

create or replace function public.tm_room_join(p_code text) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); r public.tm_rooms; v_name text;
begin
  if v_uid is null then raise exception 'Please sign in first.'; end if;
  select * into r from public.tm_rooms where code = upper(trim(p_code));
  if not found then raise exception 'Room not found. Check the code.'; end if;
  if exists (select 1 from public.tm_room_players where code = r.code and user_id = v_uid) then return public.tm_room_state(r.code); end if;
  if r.status <> 'waiting' then raise exception 'This race has already started.'; end if;
  if (select count(*) from public.tm_room_players where code = r.code) >= r.max_players then raise exception 'This room is full.'; end if;
  select username into v_name from public.tm_players where id = v_uid;
  insert into public.tm_room_players (code, user_id, username) values (r.code, v_uid, coalesce(v_name, 'Player'));
  return public.tm_room_state(r.code);
end $$;

create or replace function public.tm_room_start(p_code text) returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.tm_rooms;
begin
  select * into r from public.tm_rooms where code = upper(p_code);
  if not found then raise exception 'Room not found.'; end if;
  if r.host <> auth.uid() then raise exception 'Only the host can start the race.'; end if;
  if r.status <> 'waiting' then raise exception 'The race has already started.'; end if;
  if (select count(*) from public.tm_room_players where code = r.code) < 2 then raise exception 'Wait for at least one more player.'; end if;
  update public.tm_rooms set status = 'countdown', start_at = now() + interval '5 seconds' where code = r.code;
  return public.tm_room_state(r.code);
end $$;

create or replace function public.tm_room_progress(p_code text, p_typed integer, p_correct integer, p_errors integer) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); r public.tm_rooms; pl public.tm_room_players; v_min numeric; v_len integer; v_place integer;
begin
  select * into r from public.tm_rooms where code = upper(p_code);
  if not found then raise exception 'Room not found.'; end if;
  select * into pl from public.tm_room_players where code = r.code and user_id = v_uid;
  if not found then raise exception 'You are not in this room.'; end if;
  if r.status = 'countdown' and now() >= r.start_at then update public.tm_rooms set status = 'racing' where code = r.code; r.status := 'racing'; end if;
  if r.status <> 'racing' then return public.tm_room_state(r.code); end if;
  v_len := char_length(r.text);
  if pl.finished_at is not null then return public.tm_room_state(r.code); end if;
  if p_typed < 0 or p_typed > v_len or p_correct < 0 or p_correct > p_typed or p_errors < 0 then raise exception 'Invalid progress.'; end if;
  if p_typed < pl.typed or p_correct < pl.correct then raise exception 'Progress cannot go backwards.'; end if;
  v_min := greatest(extract(epoch from (now() - r.start_at)) / 60.0, 0.001);
  if (p_correct / 5.0) / v_min > 300 and p_correct > 25 then raise exception 'Progress rejected: too fast.'; end if;
  update public.tm_room_players set typed = greatest(typed, p_typed), correct = greatest(correct, p_correct), errors = greatest(errors, p_errors), last_at = now() where code = r.code and user_id = v_uid;
  if p_typed >= v_len then
    select count(*) + 1 into v_place from public.tm_room_players where code = r.code and finished_at is not null;
    update public.tm_room_players set finished_at = now(), place = v_place, wpm = round((p_correct / 5.0) / v_min) where code = r.code and user_id = v_uid;
  end if;
  return public.tm_room_state(r.code);
end $$;

create or replace function public.tm_room_leave(p_code text) returns boolean language plpgsql security definer set search_path = public as $$
declare r public.tm_rooms;
begin
  select * into r from public.tm_rooms where code = upper(p_code); if not found then return true; end if;
  if r.host = auth.uid() and r.status = 'waiting' then delete from public.tm_rooms where code = r.code; return true; end if;
  delete from public.tm_room_players where code = r.code and user_id = auth.uid(); return true;
end $$;

-- ============ permissions ============
revoke all on function public.tm_on_signup() from public, anon, authenticated;
revoke all on function public.tm_submit_result(text, integer, integer, integer, integer, integer), public.tm_publish_content(jsonb), public.tm_admin_players(), public.tm_admin_add(text),
  public.tm_room_state(text), public.tm_room_create(text), public.tm_room_join(text), public.tm_room_start(text), public.tm_room_progress(text, integer, integer, integer),
  public.tm_room_leave(text), public.tm_is_admin(), public.tm_leaderboard(text) from public, anon;
grant execute on function public.tm_submit_result(text, integer, integer, integer, integer, integer), public.tm_publish_content(jsonb), public.tm_admin_players(), public.tm_admin_add(text),
  public.tm_room_state(text), public.tm_room_create(text), public.tm_room_join(text), public.tm_room_start(text), public.tm_room_progress(text, integer, integer, integer),
  public.tm_room_leave(text), public.tm_is_admin() to authenticated;
grant execute on function public.tm_leaderboard(text) to anon, authenticated;

-- First admin: after you sign up in the game, run this once with YOUR e-mail:
--   insert into public.tm_admins (user_id) select id from auth.users where email = 'you@example.com';
