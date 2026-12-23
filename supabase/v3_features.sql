-- Typing Master – V3 online migration (after schema.sql and v2_features.sql). Idempotent, deletes no data.
-- Adds: verified certificates (issued by the server from real results, public verification page),
-- cloud backup and sync (one save slot per player), direct battle invitations between friends,
-- teacher reports for a class, and admin analytics. Same model as before: RLS on, no direct writes, checked functions.

-- ============ 1. tables ============
create table if not exists public.tm_certificates (
  code text primary key check (code ~ '^[A-HJ-NP-Z2-9]{10}$'),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  wpm integer not null, acc numeric(5,1) not null, games integer not null,
  issued_on date not null default current_date,
  revoked boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists public.tm_backups (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null,
  bytes integer not null,
  updated_at timestamptz not null default now()
);
create table if not exists public.tm_battle_invites (
  id uuid primary key default gen_random_uuid(),
  from_user uuid not null references auth.users(id) on delete cascade,
  to_user uuid not null references auth.users(id) on delete cascade,
  room_code text not null check (room_code ~ '^[A-Z]{5}$'),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  check (from_user <> to_user)
);
create index if not exists tm_battle_invites_to on public.tm_battle_invites (to_user, status);

alter table public.tm_certificates enable row level security;
alter table public.tm_backups enable row level security;
alter table public.tm_battle_invites enable row level security;
revoke all on public.tm_certificates, public.tm_backups, public.tm_battle_invites from anon, authenticated;

-- ============ 2. certificates (server decides eligibility; one active certificate per player) ============
-- Same rule as the app: 10 valid runs with 90%+ accuracy and 100+ characters, one of them at 30 WPM or more.
create or replace function public.tm_certificate_issue(p_name text) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public.tm_require_user(); v_name text := left(trim(coalesce(p_name, '')), 40); v_games integer; v_best integer; v_acc numeric; v_code text; i integer := 0; c public.tm_certificates;
begin
  if char_length(v_name) < 1 then raise exception 'Type the name for the certificate.'; end if;
  select * into c from public.tm_certificates where user_id = v_uid and not revoked;
  if found then return jsonb_build_object('code', c.code, 'name', c.name, 'wpm', c.wpm, 'acc', c.acc, 'issued_on', c.issued_on, 'new', false); end if;
  select count(*), coalesce(max(wpm), 0), round(avg(acc), 1) into v_games, v_best, v_acc
    from public.tm_scores where user_id = v_uid and not flagged and chars >= 100 and acc >= 90;
  if v_games < 10 or v_best < 30 then raise exception 'Not eligible yet: % of 10 qualifying games, best % WPM (need 30).', v_games, v_best; end if;
  loop
    v_code := ''; for k in 1..10 loop v_code := v_code || substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1); end loop;
    exit when not exists (select 1 from public.tm_certificates where code = v_code);
    i := i + 1; if i > 20 then raise exception 'Could not create a code. Try again.'; end if;
  end loop;
  insert into public.tm_certificates (code, user_id, name, wpm, acc, games) values (v_code, v_uid, v_name, v_best, v_acc, v_games);
  return jsonb_build_object('code', v_code, 'name', v_name, 'wpm', v_best, 'acc', v_acc, 'issued_on', current_date, 'new', true);
end $$;

create or replace function public.tm_certificate_mine() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := public.tm_require_user(); begin
  return coalesce((select jsonb_build_object('code', code, 'name', name, 'wpm', wpm, 'acc', acc, 'issued_on', issued_on, 'revoked', revoked)
                   from public.tm_certificates where user_id = v_uid), 'null'::jsonb);
end $$;

-- Public verification: anyone with the code sees only the name, the numbers and the date. Never the account.
create or replace function public.tm_verify_certificate(p_code text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare c public.tm_certificates; begin
  select * into c from public.tm_certificates where code = upper(trim(coalesce(p_code, '')));
  if not found then return jsonb_build_object('valid', false, 'reason', 'No certificate has this code.'); end if;
  if c.revoked then return jsonb_build_object('valid', false, 'reason', 'This certificate was revoked.'); end if;
  return jsonb_build_object('valid', true, 'name', c.name, 'wpm', c.wpm, 'acc', c.acc, 'games', c.games, 'issued_on', c.issued_on);
end $$;

-- ============ 3. cloud backup (one save slot per player; the server never reads inside it) ============
create or replace function public.tm_backup_save(p_data jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public.tm_require_user(); v_bytes integer := pg_column_size(p_data); v_last timestamptz; begin
  if jsonb_typeof(p_data) <> 'object' or not (p_data ? 'players') then raise exception 'This is not a Typing Master backup.'; end if;
  if v_bytes > 2000000 then raise exception 'Backup is larger than 2 MB.'; end if;
  select updated_at into v_last from public.tm_backups where user_id = v_uid;
  if v_last is not null and v_last > now() - interval '10 seconds' then raise exception 'Wait a few seconds before saving again.'; end if;
  insert into public.tm_backups (user_id, data, bytes, updated_at) values (v_uid, p_data, v_bytes, now())
  on conflict (user_id) do update set data = excluded.data, bytes = excluded.bytes, updated_at = excluded.updated_at;
  return jsonb_build_object('saved_at', now(), 'bytes', v_bytes);
end $$;

create or replace function public.tm_backup_load() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := public.tm_require_user(); r public.tm_backups; begin
  select * into r from public.tm_backups where user_id = v_uid;
  if not found then return 'null'::jsonb; end if;
  return jsonb_build_object('saved_at', r.updated_at, 'bytes', r.bytes, 'data', r.data);
end $$;

-- ============ 4. battle invitations (only between accepted friends, only for a room you are in) ============
create or replace function public.tm_battle_invite(p_friend uuid, p_room text) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public.tm_require_user(); v_code text := upper(trim(coalesce(p_room, ''))); v_pending integer;
begin
  if not exists (select 1 from public.tm_friendships where user_a = least(v_uid, p_friend) and user_b = greatest(v_uid, p_friend) and status = 'accepted') then
    raise exception 'You can only invite accepted friends.'; end if;
  if not exists (select 1 from public.tm_room_players where code = v_code and user_id = v_uid) then raise exception 'Create or join the race first.'; end if;
  if not exists (select 1 from public.tm_rooms where code = v_code and status = 'waiting') then raise exception 'That race has already started.'; end if;
  select count(*) into v_pending from public.tm_battle_invites where from_user = v_uid and status = 'pending' and created_at > now() - interval '15 minutes';
  if v_pending >= 5 then raise exception 'Too many open invitations. Wait a few minutes.'; end if;
  insert into public.tm_battle_invites (from_user, to_user, room_code) values (v_uid, p_friend, v_code);
  return jsonb_build_object('sent', true);
end $$;

create or replace function public.tm_battle_inbox() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := public.tm_require_user(); begin
  return coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'from', p.username, 'room', i.room_code, 'at', i.created_at) order by i.created_at desc)
                   from public.tm_battle_invites i join public.tm_players p on p.id = i.from_user
                   where i.to_user = v_uid and i.status = 'pending' and i.created_at > now() - interval '15 minutes'), '[]'::jsonb);
end $$;

create or replace function public.tm_battle_respond(p_id uuid, p_accept boolean) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public.tm_require_user(); i public.tm_battle_invites; begin
  select * into i from public.tm_battle_invites where id = p_id and to_user = v_uid and status = 'pending';
  if not found then raise exception 'This invitation is no longer open.'; end if;
  if i.created_at < now() - interval '15 minutes' then raise exception 'This invitation has expired.'; end if;
  update public.tm_battle_invites set status = case when p_accept then 'accepted' else 'declined' end where id = p_id;
  return jsonb_build_object('room', i.room_code, 'accepted', p_accept);
end $$;

-- ============ 5. teacher report (teacher of the class only) ============
create or replace function public.tm_class_report(p_class uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := public.tm_require_user(); begin
  if not exists (select 1 from public.tm_classes where id = p_class and teacher = v_uid) then raise exception 'Only the teacher can open the report.'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('student', p.username, 'assignment', a.title, 'wpm', r.wpm, 'acc', r.acc, 'submitted_at', r.submitted_at)
                     order by p.username, a.created_at)
    from public.tm_assignments a
    join public.tm_assignment_results r on r.assignment_id = a.id
    join public.tm_players p on p.id = r.user_id
    where a.class_id = p_class), '[]'::jsonb);
end $$;

-- ============ 6. admin analytics (admins only; totals only, no personal data) ============
create or replace function public.tm_admin_stats() returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.tm_is_admin() then raise exception 'Admins only.'; end if;
  return jsonb_build_object(
    'players', (select count(*) from public.tm_players),
    'runs_valid', (select count(*) from public.tm_scores where not flagged),
    'runs_flagged', (select count(*) from public.tm_scores where flagged),
    'active_7d', (select count(distinct user_id) from public.tm_scores where created_at > now() - interval '7 days'),
    'classes', (select count(*) from public.tm_classes),
    'class_members', (select count(*) from public.tm_class_members),
    'tournaments', (select count(*) from public.tm_tournaments),
    'tournament_entries', (select count(*) from public.tm_tournament_entries),
    'certificates', (select count(*) from public.tm_certificates where not revoked),
    'backups', (select count(*) from public.tm_backups),
    'friendships', (select count(*) from public.tm_friendships where status = 'accepted'));
end $$;

-- ============ 7. privileges ============
do $$
declare f text;
begin
  foreach f in array array[
    'public.tm_certificate_issue(text)', 'public.tm_certificate_mine()', 'public.tm_verify_certificate(text)',
    'public.tm_backup_save(jsonb)', 'public.tm_backup_load()', 'public.tm_battle_invite(uuid,text)', 'public.tm_battle_inbox()',
    'public.tm_battle_respond(uuid,boolean)', 'public.tm_class_report(uuid)', 'public.tm_admin_stats()'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
  end loop;
  foreach f in array array[
    'public.tm_certificate_issue(text)', 'public.tm_certificate_mine()', 'public.tm_backup_save(jsonb)', 'public.tm_backup_load()',
    'public.tm_battle_invite(uuid,text)', 'public.tm_battle_inbox()', 'public.tm_battle_respond(uuid,boolean)',
    'public.tm_class_report(uuid)', 'public.tm_admin_stats()'
  ] loop
    execute format('grant execute on function %s to authenticated', f);
  end loop;
  -- the only functions a guest may call: public certificate verification
  execute 'grant execute on function public.tm_verify_certificate(text) to anon, authenticated';
end $$;
