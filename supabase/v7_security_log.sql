-- Admin login / security history. Run after v4_admin.sql. Safe to re-run.
create table if not exists public.tm_security_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor uuid not null, email text not null default '', event text not null);
alter table public.tm_security_log enable row level security;   -- no policies: functions only
revoke all on public.tm_security_log from anon, authenticated;

create or replace function public.tm_security_record(p_event text) returns void
language plpgsql security definer set search_path = public as $$
declare ev text := p_event;
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  if ev is null or ev not in ('signed_in', 'signed_out') then raise exception 'Unknown event.'; end if;
  if not public.tm_is_admin() then ev := 'denied'; end if;
  if exists (select 1 from tm_security_log where actor = auth.uid() and event = ev and at > now() - interval '10 seconds') then return; end if;
  insert into tm_security_log (actor, email, event)
    values (auth.uid(), coalesce((select u.email from auth.users u where u.id = auth.uid()), ''), ev);
end $$;

create or replace function public.tm_security_history() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.tm_is_admin() then raise exception 'Admins only.'; end if;
  return coalesce((select jsonb_agg(x order by x.id desc) from
    (select id, at, email, event from tm_security_log order by id desc limit 200) x), '[]'::jsonb);
end $$;
revoke all on function public.tm_security_record(text), public.tm_security_history() from public, anon;
grant execute on function public.tm_security_record(text), public.tm_security_history() to authenticated;
