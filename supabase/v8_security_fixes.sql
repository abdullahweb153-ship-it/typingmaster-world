-- Security fixes B2-B4. Run after v2_features.sql (and v5_seasons.sql). Safe to re-run.
-- Re-running an earlier migration can re-grant the old functions: run this file again afterwards.
begin;
-- stop early with a clear message if the earlier migrations are missing (the transaction then changes nothing)
do $$ begin
  if to_regprocedure('public.tm_season_close(date)') is null
     or to_regprocedure('public.tm_season_settle()') is null
     or to_regprocedure('public.tm_submit_result(text,integer,integer,integer,integer,integer)') is null
     or to_regprocedure('public.tm_tournament_submit(uuid,integer,integer,integer,integer,integer)') is null
     or to_regprocedure('public.tm_assignment_submit(uuid,integer,integer,integer,integer,integer)') is null
     or (to_regprocedure('public.tm_room_progress_core(text,integer,integer,integer)') is null
         and to_regprocedure('public.tm_room_progress(text,integer,integer,integer)') is null)
     or to_regclass('public.tm_season_awards') is null
     or to_regclass('public.tm_players') is null
     or to_regclass('public.tm_scores') is null
     or to_regclass('public.tm_tournaments') is null
     or to_regclass('public.tm_assignments') is null
     or to_regclass('public.tm_classes') is null
     or to_regclass('public.tm_rooms') is null
     or to_regclass('public.tm_room_players') is null then
    raise exception 'v8 prerequisites missing: apply schema, hardening, v2, v3, v4, and v5 before v8.';
  end if;
end $$;
-- B2: one reward per calendar week
create table if not exists public.tm_season_awards_reverted (week_start date, user_id uuid, xp integer, coins integer, reverted_at timestamptz default now());
alter table public.tm_season_awards_reverted enable row level security;
revoke all on public.tm_season_awards_reverted from anon, authenticated;
with ranked as (
  select week_start,
         row_number() over (
           partition by date_trunc('week', week_start::timestamp)
           order by week_start
         ) rn
  from public.tm_season_awards
),
gone as (
  delete from public.tm_season_awards a
  using ranked r
  where a.week_start = r.week_start
    and r.rn > 1
  returning a.week_start, a.user_id, a.xp, a.coins
)
insert into public.tm_season_awards_reverted
  (week_start, user_id, xp, coins)
select week_start, user_id, xp, coins
from gone;
update public.tm_season_awards set week_start = date_trunc('week', week_start::timestamp)::date where extract(isodow from week_start) <> 1;
alter table public.tm_season_awards drop constraint if exists tm_season_awards_monday;
alter table public.tm_season_awards add constraint tm_season_awards_monday check (extract(isodow from week_start) = 1);
do $$ declare d text := pg_get_functiondef('public.tm_season_close(date)'::regprocedure);
begin
  if position('-- monday' in d) = 0 then
    execute regexp_replace(
  d,
  '\mbegin\M',
  E'begin\n  p_week := date_trunc(''week'', p_week::timestamp)::date; -- monday\n',
  'i'
);
  end if;
end $$;

-- B3/B4: server-issued, single-use attempts
create table if not exists public.tm_attempts (id uuid primary key default gen_random_uuid(), user_id uuid not null, kind text not null, ref uuid,
  started_at timestamptz not null default clock_timestamp(), used_at timestamptz);
create index if not exists tm_attempts_user on public.tm_attempts (user_id, started_at);
alter table public.tm_attempts enable row level security;
revoke all on public.tm_attempts from anon, authenticated;

create or replace function public.tm_attempt_start(p_kind text, p_ref uuid default null) returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := public.tm_require_user(); v uuid;
begin
  if p_kind is null or p_kind not in ('practice','tournament','assignment') then raise exception 'Unknown attempt type.'; end if;
  if p_kind = 'tournament' and not exists (select 1 from tm_tournaments where id = p_ref and now() between starts_at and ends_at) then raise exception 'Tournament is not open.'; end if;
  if p_kind = 'assignment' and not exists (select 1 from tm_assignments a where a.id = p_ref and public.tm_ensure_member(a.class_id)) then raise exception 'Assignment not found.'; end if;
  if (select count(*) from tm_attempts where user_id = v_uid and started_at > now() - interval '1 minute') >= 30 then raise exception 'Too many attempts – slow down.'; end if;
  -- one live attempt per kind: attempts cannot be stockpiled and aged (they still count towards the rate limit)
  update tm_attempts set used_at = clock_timestamp() where user_id = v_uid and kind = p_kind and ref is not distinct from p_ref and used_at is null;
  delete from tm_attempts where user_id = v_uid and started_at < now() - interval '1 day';
  insert into tm_attempts (user_id, kind, ref) values (v_uid, p_kind, p_ref) returning id into v;
  return v;
end $$;

-- marks the attempt used and returns the server-measured milliseconds
create or replace function public.tm_attempt_use(p_attempt uuid, p_kind text, p_ref uuid, p_ms integer, p_chars integer) returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare v_start timestamptz; v_ms numeric;
begin
  -- SECURITY: a NULL makes every later comparison NULL, which would skip the check. Reject explicitly.
  if p_ms is null or p_ms <= 0 or p_chars is null or p_chars < 0 or p_chars > 50000 then
    raise exception 'Result rejected: invalid time or character count.';
  end if;
  -- single use: the conditional update locks the row, so two parallel submissions cannot both succeed
  update tm_attempts set used_at = clock_timestamp() where id = p_attempt and user_id = auth.uid() and kind = p_kind and ref is not distinct from p_ref and used_at is null returning started_at into v_start;
  if v_start is null then raise exception 'Result rejected: no valid attempt.'; end if;
  v_ms := extract(epoch from (clock_timestamp() - v_start)) * 1000;
  -- SECURITY: elapsed time comes only from server timestamps. p_ms is just a consistency check.
  -- Old attempts are refused, not capped: capping the time would raise the calculated speed.
  if v_ms > 3600000 then raise exception 'Result rejected: the attempt has expired.'; end if;
  if p_ms > v_ms + 3000 or p_chars > v_ms / 1000 * 25 + 20 then raise exception 'Result rejected: faster than the server clock allows.'; end if;
  return v_ms::int;
end $$;

create or replace function public.tm_submit_result(p_attempt uuid, p_mode text, p_chars integer, p_correct_chars integer, p_keys integer, p_correct_keys integer, p_ms integer)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_ms integer;
begin
  v_ms := public.tm_attempt_use(p_attempt, 'practice', null, p_ms, p_chars);
  -- SECURITY: score with the server-measured time, never with the client's p_ms
  return public.tm_submit_result(p_mode, p_chars, p_correct_chars, p_keys, p_correct_keys, v_ms);
end $$;

-- tournament and assignment: the server counts correct characters against its own text
create or replace function public.tm_typed_correct(p_typed text, p_text text) returns integer language plpgsql immutable as $$
begin
  -- SECURITY: with a NULL text the length comparison is NULL and would not reject anything
  if p_text is null then raise exception 'Result rejected: text not found.'; end if;
  if p_typed is null or char_length(p_typed) > char_length(p_text) then raise exception 'Result rejected: longer than the text.'; end if;
  return (select count(*) from generate_series(1, char_length(p_typed)) i where substr(p_typed, i, 1) = substr(p_text, i, 1));
end $$;
create or replace function public.tm_tournament_submit(p_id uuid, p_attempt uuid, p_typed text, p_keys integer, p_correct_keys integer, p_ms integer)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_c integer; v_ms integer; v_text text;
begin
  -- Preserve the specific NULL-input rejection without looking up tournament text.
  if p_typed is null then raise exception 'Result rejected: longer than the text.'; end if;
  -- Validate and consume the matching server-issued attempt before reading protected tournament text.
  v_ms := public.tm_attempt_use(p_attempt, 'tournament', p_id, p_ms, char_length(p_typed));
  select t.text into v_text from public.tm_tournaments t where t.id = p_id;
  if not found then raise exception 'Result rejected: text not found.'; end if;
  v_c := public.tm_typed_correct(p_typed, v_text);
  return public.tm_tournament_submit(p_id, char_length(p_typed), v_c, p_keys, p_correct_keys, v_ms);   -- SECURITY: server time only
end $$;
create or replace function public.tm_assignment_submit(p_id uuid, p_attempt uuid, p_typed text, p_keys integer, p_correct_keys integer, p_ms integer)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_c integer; v_ms integer;
begin
  -- SECURITY: check membership before touching the text, so errors reveal nothing about other classes
  if not exists (
    select 1
    from public.tm_assignments a
    where a.id = p_id
      and public.tm_ensure_member(a.class_id)
  ) then
    raise exception 'Assignment not found.';
  end if;

  if p_typed is null then
    raise exception 'Result rejected: longer than the text.';
  end if;

  v_ms := public.tm_attempt_use(
    p_attempt, 'assignment', p_id, p_ms, char_length(p_typed)
  );

  v_c := public.tm_typed_correct(
    p_typed,
    (select text from public.tm_assignments where id = p_id)
  );
  return public.tm_assignment_submit(p_id, char_length(p_typed), v_c, p_keys, p_correct_keys, v_ms);   -- SECURITY: server time only
end $$;

-- race rooms: limit how fast progress may grow between updates
do $$ begin
  if to_regprocedure('public.tm_room_progress_core(text,integer,integer,integer)') is null then
    alter function public.tm_room_progress(text,integer,integer,integer) rename to tm_room_progress_core;
  end if;
end $$;
create or replace function public.tm_room_progress(p_code text, p_typed integer, p_correct integer, p_errors integer) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare x record;
begin
  -- SECURITY: NULLs pass every comparison in the core function, so reject them (and negatives) here
  if p_code is null or p_typed is null or p_correct is null or p_errors is null or p_typed < 0 or p_correct < 0 or p_errors < 0 or p_correct > p_typed then
    raise exception 'Invalid progress.';
  end if;
  select pl.typed, pl.correct, pl.finished_at, r.status, greatest(coalesce(pl.last_at, r.start_at), r.start_at) as since, r.start_at into x from tm_room_players pl join tm_rooms r on r.code = pl.code
    where pl.code = upper(p_code) and pl.user_id = auth.uid() and r.start_at <= now() for update of pl;
  -- same rule as the core function, only while this player is still racing
  if found and x.finished_at is null and x.status in ('countdown', 'racing') and (p_typed < x.typed or p_correct < x.correct) then
    raise exception 'Progress cannot go backwards.';
  end if;
  if found and p_typed - x.typed > extract(epoch from (clock_timestamp() - x.since)) * 25 + 15 then raise exception 'Progress rejected: too fast.'; end if;
  -- SECURITY: also cap total progress from the race start, so many small calls cannot add up
  if found and p_typed > extract(epoch from (clock_timestamp() - x.start_at)) * 25 + 15 then raise exception 'Progress rejected: too fast.'; end if;
  return public.tm_room_progress_core(p_code, p_typed, p_correct, p_errors);
end $$;

-- only the checked entry points stay callable
revoke all on function public.tm_submit_result(text,integer,integer,integer,integer,integer), public.tm_tournament_submit(uuid,integer,integer,integer,integer,integer),
  public.tm_assignment_submit(uuid,integer,integer,integer,integer,integer), public.tm_room_progress_core(text,integer,integer,integer),
  public.tm_attempt_use(uuid,text,uuid,integer,integer), public.tm_typed_correct(text,text) from public, anon, authenticated;
revoke all on function public.tm_attempt_start(text,uuid), public.tm_submit_result(uuid,text,integer,integer,integer,integer,integer),
  public.tm_tournament_submit(uuid,uuid,text,integer,integer,integer), public.tm_assignment_submit(uuid,uuid,text,integer,integer,integer),
  public.tm_room_progress(text,integer,integer,integer) from public, anon;
grant execute on function public.tm_attempt_start(text,uuid), public.tm_submit_result(uuid,text,integer,integer,integer,integer,integer),
  public.tm_tournament_submit(uuid,uuid,text,integer,integer,integer), public.tm_assignment_submit(uuid,uuid,text,integer,integer,integer),
  public.tm_room_progress(text,integer,integer,integer) to authenticated;
commit;
