-- Run after schema, v2, v3, v4 on the stub database. auth.uid() is set per block.
do $$
declare a uuid := gen_random_uuid(); u uuid := gen_random_uuid(); ok boolean;
begin
  insert into auth.users (id, email) values (a, 'a4@x.test'), (u, 'u4@x.test');
  insert into public.tm_admins (user_id) values (a);
  insert into public.tm_certificates (code, user_id, name, wpm, acc, games) values ('ABCDEFGHJK', u, 'Ali', 40, 95, 10);
  perform set_config('request.jwt.claim.sub', u::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', u)::text, true);
  begin perform public.tm_admin_certificate_set('ABCDEFGHJK', true, 'x'); ok := false; exception when others then ok := sqlerrm = 'Admins only.'; end;
  raise notice '% non-admin cannot revoke', case when ok then 'PASS' else 'FAIL' end;
  begin perform public.tm_admin_logs(''); ok := false; exception when others then ok := sqlerrm = 'Admins only.'; end;
  raise notice '% non-admin cannot read logs', case when ok then 'PASS' else 'FAIL' end;
  perform set_config('request.jwt.claim.sub', a::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', a)::text, true);
  perform public.tm_admin_certificate_set('ABCDEFGHJK', true, 'cheating');
  raise notice '% revoked certificate is invalid', case when not (public.tm_verify_certificate('ABCDEFGHJK')->>'valid')::boolean then 'PASS' else 'FAIL' end;
  raise notice '% revocation is logged', case when public.tm_admin_logs('cheating')->0->>'target' = 'ABCDEFGHJK' then 'PASS' else 'FAIL' end;
  begin insert into public.tm_certificates (code, user_id, name, wpm, acc, games) values ('ABCDEFGHJM', u, 'Ali', 40, 95, 10); ok := false; exception when others then ok := sqlerrm like 'Your certificate was revoked%'; end;
  raise notice '% no reissue after revocation', case when ok then 'PASS' else 'FAIL' end;
  perform public.tm_admin_certificate_set('ABCDEFGHJK', false, 'appeal');
  raise notice '% restore works', case when (public.tm_verify_certificate('ABCDEFGHJK')->>'valid')::boolean then 'PASS' else 'FAIL' end;
end $$;
select case when not has_table_privilege('authenticated', 'public.tm_admin_log', 'select,insert,update,delete') then 'PASS' else 'FAIL' end || ' log table closed to clients';
