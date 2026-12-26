-- V9: certificate functions also return the stored games count for the new design.
-- Run after v8_security_fixes.sql. Safe to re-run. Changes no tables and no data.
create or replace function public.tm_certificate_issue(p_name text) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public.tm_require_user(); v_name text := left(trim(coalesce(p_name, '')), 40); v_games integer; v_best integer; v_acc numeric; v_code text; i integer := 0; c public.tm_certificates;
begin
  if char_length(v_name) < 1 then raise exception 'Type the name for the certificate.'; end if;
  select * into c from public.tm_certificates where user_id = v_uid and not revoked;
  if found then return jsonb_build_object('code', c.code, 'name', c.name, 'wpm', c.wpm, 'acc', c.acc, 'games', c.games, 'issued_on', c.issued_on, 'new', false); end if;
  select count(*), coalesce(max(wpm), 0), round(avg(acc), 1) into v_games, v_best, v_acc
    from public.tm_scores where user_id = v_uid and not flagged and chars >= 100 and acc >= 90;
  if v_games < 10 or v_best < 30 then raise exception 'Not eligible yet: % of 10 qualifying games, best % WPM (need 30).', v_games, v_best; end if;
  loop
    v_code := ''; for k in 1..10 loop v_code := v_code || substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1); end loop;
    exit when not exists (select 1 from public.tm_certificates where code = v_code);
    i := i + 1; if i > 20 then raise exception 'Could not create a code. Try again.'; end if;
  end loop;
  insert into public.tm_certificates (code, user_id, name, wpm, acc, games) values (v_code, v_uid, v_name, v_best, v_acc, v_games);
  return jsonb_build_object('code', v_code, 'name', v_name, 'wpm', v_best, 'acc', v_acc, 'games', v_games, 'issued_on', current_date, 'new', true);
end $$;

create or replace function public.tm_certificate_mine() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := public.tm_require_user(); begin
  return coalesce((select jsonb_build_object('code', code, 'name', name, 'wpm', wpm, 'acc', acc, 'games', games, 'issued_on', issued_on, 'revoked', revoked)
                   from public.tm_certificates where user_id = v_uid), 'null'::jsonb);
end $$;

create or replace function public.tm_admin_certificates(p_search text default '') returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.tm_is_admin() then raise exception 'Admins only.'; end if;
  return coalesce((select jsonb_agg(x order by x.created_at desc) from (
    select code, name, wpm, acc, games, issued_on, revoked, created_at from public.tm_certificates
    where strpos(lower(code || ' ' || name), lower(trim(coalesce(p_search, '')))) > 0
    order by created_at desc limit 100) x), '[]'::jsonb);
end $$;
