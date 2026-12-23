-- V4: certificate revocation + admin activity log. Run after schema.sql, v2_features.sql, v3_features.sql. Safe to re-run.
create table if not exists public.tm_admin_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor uuid, action text not null, target text not null default '', detail text not null default ''
);
alter table public.tm_admin_log enable row level security;
revoke all on public.tm_admin_log from anon, authenticated;

create or replace function public.tm_log_change() returns trigger language plpgsql security definer set search_path = public as $$
declare r jsonb := to_jsonb(case when tg_op = 'DELETE' then old else new end);
begin
  insert into public.tm_admin_log (actor, action, target)
  values (auth.uid(), lower(tg_op) || ' ' || tg_table_name, coalesce(r->>'id', r->>'user_id', ''));
  return null;
end $$;
do $$ declare t text; begin
  foreach t in array array['tm_content', 'tm_admins', 'tm_tournaments'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists tm_log on public.%I', t);
      execute format('create trigger tm_log after insert or update or delete on public.%I for each row execute function public.tm_log_change()', t);
    end if;
  end loop;
end $$;

-- A revoked player must not get a fresh certificate (V3 failed here with a raw unique-key error).
create or replace function public.tm_certificate_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.tm_certificates where user_id = new.user_id and revoked) then
    raise exception 'Your certificate was revoked. Please contact an admin.';
  end if;
  return new;
end $$;
drop trigger if exists tm_certificate_guard on public.tm_certificates;
create trigger tm_certificate_guard before insert on public.tm_certificates for each row execute function public.tm_certificate_guard();

create or replace function public.tm_admin_certificates(p_search text default '') returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.tm_is_admin() then raise exception 'Admins only.'; end if;
  return coalesce((select jsonb_agg(x order by x.created_at desc) from (
    select code, name, wpm, acc, issued_on, revoked, created_at from public.tm_certificates
    where strpos(lower(code || ' ' || name), lower(trim(coalesce(p_search, '')))) > 0
    order by created_at desc limit 100) x), '[]'::jsonb);
end $$;

create or replace function public.tm_admin_certificate_set(p_code text, p_revoked boolean, p_reason text) returns boolean language plpgsql security definer set search_path = public as $$
declare v_reason text := left(trim(coalesce(p_reason, '')), 200);
begin
  if not public.tm_is_admin() then raise exception 'Admins only.'; end if;
  if p_revoked is null or v_reason = '' then raise exception 'Give a reason.'; end if;
  update public.tm_certificates set revoked = p_revoked where code = p_code and revoked <> p_revoked;
  if not found then raise exception 'Certificate not found, or already in that state.'; end if;
  insert into public.tm_admin_log (actor, action, target, detail)
  values (auth.uid(), case when p_revoked then 'revoke certificate' else 'restore certificate' end, p_code, v_reason);
  return true;
end $$;

create or replace function public.tm_admin_logs(p_search text default '') returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.tm_is_admin() then raise exception 'Admins only.'; end if;
  return coalesce((select jsonb_agg(x order by x.id desc) from (
    select id, at, actor, action, target, detail from public.tm_admin_log
    where strpos(lower(action || ' ' || target || ' ' || detail), lower(trim(coalesce(p_search, '')))) > 0
    order by id desc limit 200) x), '[]'::jsonb);
end $$;

revoke all on function public.tm_log_change(), public.tm_certificate_guard() from public, anon, authenticated;
revoke all on function public.tm_admin_certificates(text), public.tm_admin_certificate_set(text, boolean, text), public.tm_admin_logs(text) from public, anon;
grant execute on function public.tm_admin_certificates(text), public.tm_admin_certificate_set(text, boolean, text), public.tm_admin_logs(text) to authenticated;
