do $$
declare a uuid := gen_random_uuid(); u uuid := gen_random_uuid(); ok boolean;
begin
  insert into auth.users (id, email) values (a, 'a7@x.test'), (u, 'u7@x.test');
  insert into public.tm_admins (user_id) values (a);
  perform set_config('request.jwt.claim.sub', u::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', u)::text, true);
  perform public.tm_security_record('signed_in');
  begin perform public.tm_security_history(); ok := false; exception when others then ok := sqlerrm = 'Admins only.'; end;
  raise notice '% non-admin cannot read history', case when ok then 'PASS' else 'FAIL' end;
  perform set_config('request.jwt.claim.sub', a::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', a)::text, true);
  perform public.tm_security_record('signed_in'); perform public.tm_security_record('signed_in');
  raise notice '% non-admin sign-in logged as denied', case when exists (select 1 from public.tm_security_log where actor = u and event = 'denied') then 'PASS' else 'FAIL' end;
  raise notice '% repeat within 10s stored once', case when (select count(*) from public.tm_security_log where actor = a) = 1 then 'PASS' else 'FAIL' end;
  begin perform public.tm_security_record('hacked'); ok := false; exception when others then ok := sqlerrm = 'Unknown event.'; end;
  raise notice '% unknown event refused', case when ok then 'PASS' else 'FAIL' end;
  raise notice '% table closed to clients', case when not has_table_privilege('authenticated', 'public.tm_security_log', 'select,insert,update,delete') then 'PASS' else 'FAIL' end;
end $$;
