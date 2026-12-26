-- Typing Master – V2 online features migration.
-- Run AFTER supabase/schema.sql, once, in Supabase → SQL Editor. Idempotent (safe to re-run). Deletes no data.
-- Adds: server anti-cheat (v2 rules), friends with friend codes, classrooms + assignments, global tournaments,
-- weekly season awards, read-only spectating of race rooms, and scheduled content publishing (run by the server).
-- Same security model as schema.sql: tables are not writable directly; every change goes through a checked function.

-- ============ 1. columns and tables ============
alter table public.tm_scores add column if not exists xp integer not null default 0;
alter table public.tm_scores add column if not exists flagged boolean not null default false;
alter table public.tm_players add column if not exists friend_code text not null default upper(substr(md5(gen_random_uuid()::text), 1, 8));
update public.tm_players set friend_code = upper(substr(md5(gen_random_uuid()::text), 1, 8)) where friend_code is null or friend_code = '';
create unique index if not exists tm_players_friend_code on public.tm_players (friend_code);

create table if not exists public.tm_friendships (
  user_a uuid not null references auth.users(id) on delete cascade,
  user_b uuid not null references auth.users(id) on delete cascade,
  requested_by uuid not null,
  status text not null check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  primary key (user_a, user_b),
  check (user_a < user_b),
  check (requested_by = user_a or requested_by = user_b)
);

create table if not exists public.tm_classes (
  id uuid primary key default gen_random_uuid(),
  teacher uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  code text not null unique check (code ~ '^[A-HJ-NP-Z2-9]{6}$'),
  created_at timestamptz not null default now()
);
create table if not exists public.tm_class_members (
  class_id uuid not null references public.tm_classes(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (class_id, user_id)
);
create table if not exists public.tm_assignments (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.tm_classes(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 60),
  text text not null check (char_length(text) between 20 and 2000),
  due_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.tm_assignment_results (
  assignment_id uuid not null references public.tm_assignments(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  wpm integer not null, acc numeric(5,1) not null, correct_chars integer not null, ms integer not null,
  submitted_at timestamptz not null default now(),
  primary key (assignment_id, user_id)
);

create table if not exists public.tm_tournaments (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 60),
  text text not null check (char_length(text) between 20 and 2000),
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create table if not exists public.tm_tournament_entries (
  tournament_id uuid not null references public.tm_tournaments(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  wpm integer not null, acc numeric(5,1) not null, correct_chars integer not null, ms integer not null,
  submitted_at timestamptz not null default now(),
  primary key (tournament_id, user_id)
);

create table if not exists public.tm_season_awards (
  week_start date primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  xp integer not null, coins integer not null, awarded_at timestamptz not null default now()
);

create table if not exists public.tm_scheduled_publish (
  id uuid primary key default gen_random_uuid(),
  publish_at timestamptz not null,
  data jsonb not null,
  created_by uuid,
  applied_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.tm_friendships enable row level security;
alter table public.tm_classes enable row level security;
alter table public.tm_class_members enable row level security;
alter table public.tm_assignments enable row level security;
alter table public.tm_assignment_results enable row level security;
alter table public.tm_tournaments enable row level security;
alter table public.tm_tournament_entries enable row level security;
alter table public.tm_season_awards enable row level security;
alter table public.tm_scheduled_publish enable row level security;
revoke all on public.tm_friendships, public.tm_classes, public.tm_class_members, public.tm_assignments, public.tm_assignment_results,
  public.tm_tournaments, public.tm_tournament_entries, public.tm_season_awards, public.tm_scheduled_publish from anon, authenticated;

-- ============ 2. helpers ============
-- One set of rules for every timed run (solo results, tournaments, assignments). Raises on impossible numbers.
create or replace function public.tm_check_run(p_chars integer, p_correct_chars integer, p_keys integer, p_correct_keys integer, p_ms integer)
returns numeric language plpgsql immutable set search_path = public as $$
declare v_wpm numeric;
begin
  if p_ms is null or p_ms < 1500 or p_ms > 3600000 then raise exception 'Result rejected: time is outside the allowed range.'; end if;
  if p_chars is null or p_chars < 5 or p_chars > 50000 or p_correct_chars is null or p_correct_chars < 0 or p_correct_chars > p_chars then
    raise exception 'Result rejected: numbers do not add up.'; end if;
  if p_keys is null or p_keys < p_chars or p_correct_keys is null or p_correct_keys < 0 or p_correct_keys > p_keys then
    raise exception 'Result rejected: keystroke counts do not add up.'; end if;
  v_wpm := (p_correct_chars / 5.0) / (p_ms / 60000.0);
  if v_wpm > 250 then raise exception 'Result rejected: speed is not humanly possible.'; end if;
  return v_wpm;
end $$;

-- Anti-cheat flag used for rankings: a perfect run faster than 220 WPM is treated as automated (same rule as the app).
create or replace function public.tm_run_is_suspect(p_wpm numeric, p_acc numeric) returns boolean language sql immutable as $$
  select p_wpm > 220 and p_acc >= 99
$$;

create or replace function public.tm_require_user() returns uuid language plpgsql stable set search_path = public as $$
declare v_uid uuid := auth.uid(); begin
  if v_uid is null then raise exception 'Please sign in first.'; end if; return v_uid; end $$;

create or replace function public.tm_ensure_member(p_class uuid) returns boolean language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); begin
  return exists (select 1 from public.tm_classes c where c.id = p_class and c.teacher = v_uid)
      or exists (select 1 from public.tm_class_members m where m.class_id = p_class and m.user_id = v_uid);
end $$;

-- ============ 3. results: server anti-cheat v2 (same signature as schema.sql, so the app needs no change) ============
create or replace function public.tm_submit_result(p_mode text, p_chars integer, p_correct_chars integer, p_keys integer, p_correct_keys integer, p_ms integer)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public.tm_require_user(); v_wpm numeric; v_acc numeric; v_xp integer; v_coins integer; v_last timestamptz; v_flag boolean; v_today integer;
begin
  if p_mode is null or p_mode !~ '^[a-z0-9_-]{2,20}$' then raise exception 'Invalid mode.'; end if;
  v_wpm := public.tm_check_run(p_chars, p_correct_chars, p_keys, p_correct_keys, p_ms);
  select max(created_at) into v_last from public.tm_scores where user_id = v_uid;
  if v_last is not null and v_last > now() - interval '2 seconds' then raise exception 'Too many results – slow down.'; end if;
  select count(*) into v_today from public.tm_scores where user_id = v_uid and created_at > now() - interval '24 hours';
  if v_today >= 1000 then raise exception 'Daily result limit reached.'; end if;
  v_acc := round(100.0 * p_correct_keys / greatest(p_keys, 1), 1);
  v_flag := public.tm_run_is_suspect(v_wpm, v_acc);
  v_xp := case when v_flag then 0 else round(p_chars * 0.5 * v_acc / 100.0) end;
  v_coins := case when v_flag then 0 else round(p_correct_chars / 5.0 * 0.2) end;
  insert into public.tm_scores (user_id, mode, wpm, acc, chars, ms, xp, flagged) values (v_uid, p_mode, round(v_wpm), v_acc, p_chars, p_ms, v_xp, v_flag);
  update public.tm_players set xp = xp + v_xp, coins = coins + v_coins, games = games + 1,
    best_wpm = case when v_flag then best_wpm else greatest(best_wpm, round(v_wpm)::int) end where id = v_uid;
  return jsonb_build_object('wpm', round(v_wpm), 'acc', v_acc, 'xp', v_xp, 'coins', v_coins, 'flagged', v_flag);
end $$;

-- ============ 4. friends (friend codes; both sides must accept) ============
create or replace function public.tm_my_friend_code() returns text language plpgsql stable security definer set search_path = public as $$
declare v_code text; begin
  select friend_code into v_code from public.tm_players where id = public.tm_require_user();
  return v_code; end $$;

create or replace function public.tm_friend_request(p_code text) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public.tm_require_user(); v_other uuid; v_a uuid; v_b uuid; v_status text;
begin
  select id into v_other from public.tm_players where friend_code = upper(trim(p_code));
  if v_other is null then raise exception 'No player has that friend code.'; end if;
  if v_other = v_uid then raise exception 'That is your own code.'; end if;
  v_a := least(v_uid, v_other); v_b := greatest(v_uid, v_other);
  select status into v_status from public.tm_friendships where user_a = v_a and user_b = v_b;
  if v_status = 'accepted' then return jsonb_build_object('status', 'accepted'); end if;
  if v_status = 'pending' then
    select 'pending' into v_status from public.tm_friendships where user_a = v_a and user_b = v_b and requested_by = v_uid;
    if found then return jsonb_build_object('status', 'pending'); end if;      -- we already asked; wait for them
    -- they asked us first: asking back means yes
    update public.tm_friendships set status = 'accepted' where user_a = v_a and user_b = v_b;
    return jsonb_build_object('status', 'accepted');
  end if;
  insert into public.tm_friendships (user_a, user_b, requested_by, status) values (v_a, v_b, v_uid, 'pending');
  return jsonb_build_object('status', 'pending');
end $$;

create or replace function public.tm_friend_respond(p_other uuid, p_accept boolean) returns boolean language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public.tm_require_user(); v_a uuid := least(v_uid, p_other); v_b uuid := greatest(v_uid, p_other);
begin
  if p_accept then
    update public.tm_friendships set status = 'accepted' where user_a = v_a and user_b = v_b and status = 'pending' and requested_by <> v_uid;
  else
    delete from public.tm_friendships where user_a = v_a and user_b = v_b and status = 'pending' and requested_by <> v_uid;
  end if;
  return found;
end $$;

create or replace function public.tm_friend_remove(p_other uuid) returns boolean language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public.tm_require_user(); begin
  delete from public.tm_friendships where user_a = least(v_uid, p_other) and user_b = greatest(v_uid, p_other);
  return found; end $$;

-- Friends see each other's name and public numbers only (no e-mail, no code).
create or replace function public.tm_friend_list() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := public.tm_require_user();
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', o.id, 'name', o.username, 'games', o.games, 'best_wpm', o.best_wpm,
                                        'status', f.status, 'incoming', f.status = 'pending' and f.requested_by <> v_uid)
                     order by o.username)
    from public.tm_friendships f
    join public.tm_players o on o.id = case when f.user_a = v_uid then f.user_b else f.user_a end
    where f.user_a = v_uid or f.user_b = v_uid), '[]'::jsonb);
end $$;

-- ============ 5. classrooms (teacher creates a class and assignments; students join with a code) ============
create or replace function public.tm_class_create(p_name text) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public.tm_require_user(); v_name text := left(trim(coalesce(p_name, '')), 40); v_code text; v_id uuid; i integer := 0;
begin
  if char_length(v_name) < 1 then raise exception 'Give the class a name.'; end if;
  loop
    v_code := ''; for k in 1..6 loop v_code := v_code || substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1); end loop;
    exit when not exists (select 1 from public.tm_classes where code = v_code);
    i := i + 1; if i > 20 then raise exception 'Could not create a code. Try again.'; end if;
  end loop;
  insert into public.tm_classes (teacher, name, code) values (v_uid, v_name, v_code) returning id into v_id;
  return jsonb_build_object('id', v_id, 'code', v_code, 'name', v_name);
end $$;

create or replace function public.tm_class_join(p_code text) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public.tm_require_user(); c public.tm_classes; begin
  select * into c from public.tm_classes where code = upper(trim(p_code));
  if not found then raise exception 'No class has that code.'; end if;
  if c.teacher = v_uid then raise exception 'You are the teacher of this class.'; end if;
  insert into public.tm_class_members (class_id, user_id) values (c.id, v_uid) on conflict do nothing;
  return jsonb_build_object('id', c.id, 'name', c.name);
end $$;

create or replace function public.tm_class_list() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := public.tm_require_user(); begin
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'code', case when c.teacher = v_uid then c.code end,
                                        'role', case when c.teacher = v_uid then 'teacher' else 'student' end) order by c.created_at)
    from public.tm_classes c
    where c.teacher = v_uid or exists (select 1 from public.tm_class_members m where m.class_id = c.id and m.user_id = v_uid)), '[]'::jsonb);
end $$;

-- Class overview for the teacher and members: each student's best assignment result and how many they finished.
create or replace function public.tm_class_detail(p_class uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := public.tm_require_user(); c public.tm_classes; begin
  if not public.tm_ensure_member(p_class) then raise exception 'You are not in this class.'; end if;
  select * into c from public.tm_classes where id = p_class;
  return jsonb_build_object(
    'id', c.id, 'name', c.name, 'isTeacher', c.teacher = v_uid,
    'code', case when c.teacher = v_uid then c.code end,
    'members', coalesce((select jsonb_agg(jsonb_build_object('name', p.username, 'done', (select count(*) from public.tm_assignment_results r join public.tm_assignments a on a.id = r.assignment_id where a.class_id = p_class and r.user_id = m.user_id),
                                                         'best_wpm', (select max(r.wpm) from public.tm_assignment_results r join public.tm_assignments a on a.id = r.assignment_id where a.class_id = p_class and r.user_id = m.user_id)) order by p.username)
                         from public.tm_class_members m join public.tm_players p on p.id = m.user_id where m.class_id = p_class), '[]'::jsonb),
    'assignments', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'title', a.title, 'due_at', a.due_at,
                                       'done', (select count(*) from public.tm_assignment_results r where r.assignment_id = a.id),
                                       'mine', (select r.wpm from public.tm_assignment_results r where r.assignment_id = a.id and r.user_id = v_uid)) order by a.created_at)
                            from public.tm_assignments a where a.class_id = p_class), '[]'::jsonb));
end $$;

create or replace function public.tm_assignment_create(p_class uuid, p_title text, p_text text, p_due timestamptz) returns uuid language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public.tm_require_user(); v_id uuid; begin
  if not exists (select 1 from public.tm_classes where id = p_class and teacher = v_uid) then raise exception 'Only the teacher can add assignments.'; end if;
  insert into public.tm_assignments (class_id, title, text, due_at) values (p_class, left(trim(p_title), 60), trim(p_text), p_due) returning id into v_id;
  return v_id; end $$;

-- Assignment text is only given to class members.
create or replace function public.tm_assignment_get(p_id uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare a public.tm_assignments; begin
  select * into a from public.tm_assignments where id = p_id;
  if not found or not public.tm_ensure_member(a.class_id) then raise exception 'Assignment not found.'; end if;
  return jsonb_build_object('id', a.id, 'title', a.title, 'text', a.text, 'due_at', a.due_at, 'closed', a.due_at is not null and now() > a.due_at);
end $$;

create or replace function public.tm_assignment_submit(p_id uuid, p_chars integer, p_correct_chars integer, p_keys integer, p_correct_keys integer, p_ms integer)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public.tm_require_user(); a public.tm_assignments; v_wpm numeric; v_acc numeric; v_old integer;
begin
  select * into a from public.tm_assignments where id = p_id;
  if not found or not public.tm_ensure_member(a.class_id) then raise exception 'Assignment not found.'; end if;
  if a.due_at is not null and now() > a.due_at then raise exception 'The due date has passed.'; end if;
  v_wpm := public.tm_check_run(p_chars, p_correct_chars, p_keys, p_correct_keys, p_ms);
  v_acc := round(100.0 * p_correct_keys / greatest(p_keys, 1), 1);
  if public.tm_run_is_suspect(v_wpm, v_acc) then raise exception 'Result rejected: looks automated.'; end if;
  select wpm into v_old from public.tm_assignment_results where assignment_id = p_id and user_id = v_uid;
  if v_old is null or round(v_wpm) > v_old then
    insert into public.tm_assignment_results (assignment_id, user_id, wpm, acc, correct_chars, ms) values (p_id, v_uid, round(v_wpm), v_acc, p_correct_chars, p_ms)
    on conflict (assignment_id, user_id) do update set wpm = excluded.wpm, acc = excluded.acc, correct_chars = excluded.correct_chars, ms = excluded.ms, submitted_at = now();
  end if;
  return jsonb_build_object('wpm', round(v_wpm), 'acc', v_acc, 'best', greatest(coalesce(v_old, 0), round(v_wpm)));
end $$;

-- ============ 6. tournaments (admin schedules them; text is revealed when the window opens) ============
create or replace function public.tm_admin_create_tournament(p_title text, p_text text, p_starts timestamptz, p_ends timestamptz) returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; begin
  if not public.tm_is_admin() then raise exception 'Admins only.'; end if;
  insert into public.tm_tournaments (title, text, starts_at, ends_at, created_by) values (left(trim(p_title), 60), trim(p_text), p_starts, p_ends, auth.uid())
  returning id into v_id; return v_id; end $$;

create or replace function public.tm_tournament_list() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := public.tm_require_user(); begin
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', t.id, 'title', t.title, 'starts_at', t.starts_at, 'ends_at', t.ends_at,
             'state', case when now() < t.starts_at then 'upcoming' when now() <= t.ends_at then 'live' else 'ended' end,
             'text', case when now() >= t.starts_at then t.text end,
             'entries', (select count(*) from public.tm_tournament_entries e where e.tournament_id = t.id),
             'mine', (select e.wpm from public.tm_tournament_entries e where e.tournament_id = t.id and e.user_id = v_uid))
             order by t.starts_at desc)
    from public.tm_tournaments t), '[]'::jsonb);
end $$;

create or replace function public.tm_tournament_submit(p_id uuid, p_chars integer, p_correct_chars integer, p_keys integer, p_correct_keys integer, p_ms integer)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public.tm_require_user(); t public.tm_tournaments; v_wpm numeric; v_acc numeric; v_old integer;
begin
  select * into t from public.tm_tournaments where id = p_id;
  if not found then raise exception 'Tournament not found.'; end if;
  if now() < t.starts_at then raise exception 'The tournament has not started yet.'; end if;
  if now() > t.ends_at then raise exception 'The tournament has ended.'; end if;
  v_wpm := public.tm_check_run(p_chars, p_correct_chars, p_keys, p_correct_keys, p_ms);
  v_acc := round(100.0 * p_correct_keys / greatest(p_keys, 1), 1);
  if public.tm_run_is_suspect(v_wpm, v_acc) then raise exception 'Result rejected: looks automated.'; end if;
  select wpm into v_old from public.tm_tournament_entries where tournament_id = p_id and user_id = v_uid;
  if v_old is null or round(v_wpm) > v_old then
    insert into public.tm_tournament_entries (tournament_id, user_id, wpm, acc, correct_chars, ms) values (p_id, v_uid, round(v_wpm), v_acc, p_correct_chars, p_ms)
    on conflict (tournament_id, user_id) do update set wpm = excluded.wpm, acc = excluded.acc, correct_chars = excluded.correct_chars, ms = excluded.ms, submitted_at = now();
  end if;
  return jsonb_build_object('wpm', round(v_wpm), 'acc', v_acc, 'best', greatest(coalesce(v_old, 0), round(v_wpm)));
end $$;

-- Board: best result per player, highest WPM first, ties go to the earlier finisher.
create or replace function public.tm_tournament_board(p_id uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := public.tm_require_user(); begin
  if not exists (select 1 from public.tm_tournaments where id = p_id) then raise exception 'Tournament not found.'; end if;
  return coalesce((
    select jsonb_agg(x order by (x->>'rank')::int) from (
      select jsonb_build_object('rank', row_number() over (order by e.wpm desc, e.submitted_at), 'name', p.username, 'wpm', e.wpm, 'acc', e.acc, 'me', e.user_id = v_uid) as x,
             row_number() over (order by e.wpm desc, e.submitted_at) as rn
      from public.tm_tournament_entries e join public.tm_players p on p.id = e.user_id where e.tournament_id = p_id
      order by e.wpm desc, e.submitted_at limit 50) s), '[]'::jsonb);
end $$;

-- ============ 7. weekly seasons: ranking by XP (server), top player paid once per week ============
create or replace function public.tm_season_board(p_week date default null) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_from timestamptz := date_trunc('week', coalesce(p_week::timestamp, now())) ; begin
  return coalesce((
    select jsonb_agg(x order by (x->>'xp')::int desc) from (
      select jsonb_build_object('name', p.username, 'xp', sum(s.xp)::int) as x
      from public.tm_scores s join public.tm_players p on p.id = s.user_id
      where s.created_at >= v_from and s.created_at < v_from + interval '7 days' and not s.flagged
      group by p.id, p.username order by sum(s.xp) desc limit 10) q), '[]'::jsonb);
end $$;

-- Pays the top player of a finished week once (100 coins are added to the balance, never more than once).
create or replace function public.tm_season_close(p_week date) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_from timestamptz := date_trunc('week', p_week::timestamp); v_top uuid; v_xp integer; v_award constant integer := 200; begin
  perform public.tm_require_user();
  if now() < v_from + interval '7 days' then return jsonb_build_object('closed', false, 'reason', 'The week is not over yet.'); end if;
  select s.user_id, sum(s.xp)::int into v_top, v_xp from public.tm_scores s
    where s.created_at >= v_from and s.created_at < v_from + interval '7 days' and not s.flagged
    group by s.user_id order by sum(s.xp) desc limit 1;
  if v_top is null or v_xp <= 0 then return jsonb_build_object('closed', false, 'reason', 'No points this week.'); end if;
  insert into public.tm_season_awards (week_start, user_id, xp, coins) values (p_week, v_top, v_xp, v_award) on conflict (week_start) do nothing;
  if found then update public.tm_players set coins = coins + v_award where id = v_top; end if;
  return jsonb_build_object('closed', true, 'winner', v_top = auth.uid(), 'coins', v_award);
end $$;

-- ============ 8. spectating: anyone signed in can watch a room; nothing can be changed ============
create or replace function public.tm_room_spectate(p_code text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r public.tm_rooms; v_status text; begin
  perform public.tm_require_user();
  select * into r from public.tm_rooms where code = upper(trim(p_code));
  if not found then raise exception 'Room not found.'; end if;
  v_status := r.status;
  if v_status = 'countdown' and now() >= r.start_at then v_status := 'racing'; end if;
  return jsonb_build_object('code', r.code, 'status', v_status, 'text', r.text, 'length', char_length(r.text),
    'players', coalesce((select jsonb_agg(jsonb_build_object('name', username, 'typed', typed, 'correct', correct, 'errors', errors, 'wpm', wpm, 'place', place, 'done', finished_at is not null)
                                        order by place nulls last, typed desc, joined_at)
                         from public.tm_room_players where code = r.code), '[]'::jsonb));
end $$;

-- ============ 9. scheduled publishing: the server publishes due content, no page has to stay open ============
create or replace function public.tm_schedule_publish(p_at timestamptz, p_data jsonb) returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; begin
  if not public.tm_is_admin() then raise exception 'Admins only.'; end if;
  if p_at is null or p_at <= now() then raise exception 'Pick a time in the future.'; end if;
  if jsonb_typeof(p_data) <> 'object' or pg_column_size(p_data) > 1000000 then raise exception 'Content must be an object under 1 MB.'; end if;
  insert into public.tm_scheduled_publish (publish_at, data, created_by) values (p_at, p_data, auth.uid()) returning id into v_id;
  return v_id; end $$;

create or replace function public.tm_schedule_list() returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.tm_is_admin() then raise exception 'Admins only.'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'publish_at', publish_at, 'applied_at', applied_at) order by publish_at)
                   from public.tm_scheduled_publish), '[]'::jsonb);
end $$;

create or replace function public.tm_schedule_cancel(p_id uuid) returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not public.tm_is_admin() then raise exception 'Admins only.'; end if;
  delete from public.tm_scheduled_publish where id = p_id and applied_at is null; return found; end $$;

-- Anyone may call it (it only moves content whose time has come). The newest due item wins; older due items are marked applied.
create or replace function public.tm_apply_due_publishes() returns boolean language plpgsql security definer set search_path = public as $$
declare v record; begin
  select * into v from public.tm_scheduled_publish where applied_at is null and publish_at <= now() order by publish_at desc limit 1;
  if not found then return false; end if;
  insert into public.tm_content (id, data, updated_at, updated_by) values ('published', v.data, v.publish_at, v.created_by)
  on conflict (id) do update set data = excluded.data, updated_at = excluded.updated_at, updated_by = excluded.updated_by;
  update public.tm_scheduled_publish set applied_at = now() where applied_at is null and publish_at <= v.publish_at;
  return true; end $$;

-- ============ 10. privileges: nothing is callable by guests except what is public by design ============
do $$
declare f text;
begin
  foreach f in array array[
    'public.tm_check_run(integer,integer,integer,integer,integer)', 'public.tm_run_is_suspect(numeric,numeric)', 'public.tm_require_user()',
    'public.tm_ensure_member(uuid)', 'public.tm_my_friend_code()', 'public.tm_friend_request(text)', 'public.tm_friend_respond(uuid,boolean)',
    'public.tm_friend_remove(uuid)', 'public.tm_friend_list()', 'public.tm_class_create(text)', 'public.tm_class_join(text)', 'public.tm_class_list()',
    'public.tm_class_detail(uuid)', 'public.tm_assignment_create(uuid,text,text,timestamptz)', 'public.tm_assignment_get(uuid)',
    'public.tm_assignment_submit(uuid,integer,integer,integer,integer,integer)', 'public.tm_admin_create_tournament(text,text,timestamptz,timestamptz)',
    'public.tm_tournament_list()', 'public.tm_tournament_submit(uuid,integer,integer,integer,integer,integer)', 'public.tm_tournament_board(uuid)',
    'public.tm_season_board(date)', 'public.tm_season_close(date)', 'public.tm_room_spectate(text)', 'public.tm_schedule_publish(timestamptz,jsonb)',
    'public.tm_schedule_list()', 'public.tm_schedule_cancel(uuid)', 'public.tm_apply_due_publishes()', 'public.tm_submit_result(text,integer,integer,integer,integer,integer)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
  end loop;
  foreach f in array array[
    'public.tm_require_user()', 'public.tm_ensure_member(uuid)', 'public.tm_my_friend_code()', 'public.tm_friend_request(text)', 'public.tm_friend_respond(uuid,boolean)',
    'public.tm_friend_remove(uuid)', 'public.tm_friend_list()', 'public.tm_class_create(text)', 'public.tm_class_join(text)', 'public.tm_class_list()',
    'public.tm_class_detail(uuid)', 'public.tm_assignment_create(uuid,text,text,timestamptz)', 'public.tm_assignment_get(uuid)',
    'public.tm_assignment_submit(uuid,integer,integer,integer,integer,integer)', 'public.tm_admin_create_tournament(text,text,timestamptz,timestamptz)',
    'public.tm_tournament_list()', 'public.tm_tournament_submit(uuid,integer,integer,integer,integer,integer)', 'public.tm_tournament_board(uuid)',
    'public.tm_season_board(date)', 'public.tm_season_close(date)', 'public.tm_room_spectate(text)', 'public.tm_schedule_publish(timestamptz,jsonb)',
    'public.tm_schedule_list()', 'public.tm_schedule_cancel(uuid)', 'public.tm_submit_result(text,integer,integer,integer,integer,integer)'
  ] loop
    execute format('grant execute on function %s to authenticated', f);
  end loop;
  -- public read functions usable without signing in
  execute 'grant execute on function public.tm_apply_due_publishes() to anon, authenticated';
end $$;
