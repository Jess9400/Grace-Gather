set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
select set_config('test.pro','on',true);
do $$declare result jsonb; first_id text; next_id text; begin
 result:=public.study_passage_marks('save','{"kind":"saved","verse":"web:ROM.12.15","reference":"Romans 12:15","body":"Rejoice and weep.","edition":"World English Bible"}');
 first_id:=result->>'id';
 if result ? 'user_id' then raise exception 'owner leaked'; end if;
 result:=public.study_passage_marks('save','{"kind":"saved","verse":"web:ROM.12.15","reference":"Romans 12:15","body":"Rejoice and weep.","edition":"World English Bible"}');
 if result->>'id'<>first_id then raise exception 'duplicate save'; end if;
 perform public.study_passage_marks('save','{"kind":"highlight","verse":"web:ROM.12.15","reference":"Romans 12:15","body":"Rejoice and weep."}');
 result:=public.study_passage_marks('passage','{"verses":["web:ROM.12.15"]}');
 if jsonb_array_length(result)<>2 then raise exception 'kinds not distinct'; end if;
 for n in 1..12 loop
 perform public.study_passage_marks('save',jsonb_build_object('kind','saved','verse','web:MRK.1.'||n,'reference','Mark 1:'||n,'body','Own saved passage '||n));
 end loop;
 result:=public.study_passage_marks('list','{"kind":"saved"}');
 if jsonb_array_length(result)<>11 then raise exception 'page sentinel wrong'; end if;
 first_id:=result->0->>'id';
 result:=public.study_passage_marks('list','{"kind":"saved","offset":10}');
 if jsonb_array_length(result)<>3 or result->0->>'id'=first_id then raise exception 'second page wrong'; end if;
 result:=public.study_passage_marks('list','{"kind":"saved","search":"ROMANS"}');
 if jsonb_array_length(result)<>1 then raise exception 'case search wrong'; end if;
 result:=public.study_passage_marks('list','{"kind":"saved","search":"%"}');
 if jsonb_array_length(result)<>0 then raise exception 'wildcard search leaked'; end if;
 result:=public.study_passage_marks('export','{"kind":"saved"}');
 if jsonb_array_length(result->'rows')<>13 or result->>'snapshot' is null then raise exception 'export wrong'; end if;
 next_id:=result->'rows'->0->>'id';
 result:=public.study_passage_marks('export',jsonb_build_object('kind','saved','cursor',next_id));
 if jsonb_array_length(result->'rows')<>12 then raise exception 'export cursor wrong'; end if;
 begin
  perform public.study_passage_marks('save','{"kind":"wrong","verse":"web:MRK.1.1","reference":"Mark","body":"x"}');
  raise exception 'accepted invalid kind';
 exception when others then if sqlerrm<>'invalid_input' then raise; end if; end;
 begin
  perform public.study_passage_marks('passage','{"verses":{}}');
  raise exception 'accepted bad list';
 exception when others then if sqlerrm<>'invalid_input' then raise; end if; end;
 begin
  perform public.study_passage_marks('save','{"kind":"saved","verse":"web:MRK.1.1","reference":"","body":"x"}');
  raise exception 'accepted empty ref';
 exception when others then if sqlerrm<>'invalid_input' then raise; end if; end;
 -- Expired members keep their own library and may remove items, but cannot add.
 perform set_config('test.pro','off',true);
 result:=public.study_passage_marks('list','{"kind":"highlight"}');
 if jsonb_array_length(result)<>1 then raise exception 'expired read denied'; end if;
 begin
  perform public.study_passage_marks('save','{"kind":"saved","verse":"web:MRK.1.15","reference":"Mark 1:15","body":"x"}');
  raise exception 'free write allowed';
 exception when others then if sqlerrm<>'pro_required' then raise; end if; end;
 perform public.study_passage_marks('remove','{"kind":"highlight","verse":"web:ROM.12.15"}');
 -- Stranger cannot list, export, retrieve, or remove the first user's items.
 perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',true);
 result:=public.study_passage_marks('list','{"kind":"saved"}');
 if result<>'[]'::jsonb then raise exception 'stranger read'; end if;
 result:=public.study_passage_marks('passage','{"verses":["web:ROM.12.15"]}');
 if result<>'[]'::jsonb then raise exception 'stranger passage'; end if;
 result:=public.study_passage_marks('export','{"kind":"saved"}');
 if result->'rows'<>'[]'::jsonb then raise exception 'stranger export'; end if;
 perform public.study_passage_marks('remove','{"kind":"saved","verse":"web:ROM.12.15"}');
 perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
 result:=public.study_passage_marks('passage','{"verses":["web:ROM.12.15"]}');
 if jsonb_array_length(result)<>1 then raise exception 'stranger removed owner row'; end if;
 perform set_config('test.pro','on',true);
 perform set_config('test.suspended','on',true);
 begin
  perform public.study_passage_marks('save','{"kind":"saved","verse":"web:MRK.1.15","reference":"Mark 1:15","body":"x"}');
  raise exception 'suspended write allowed';
 exception when others then if sqlerrm<>'not_allowed' then raise; end if; end;
 perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',true);
 begin
  perform public.study_passage_marks('list','{"kind":"saved"}');
  raise exception 'unverified read allowed';
 exception when others then if sqlerrm<>'sign_in_required' then raise; end if; end;
 perform set_config('request.jwt.claim.sub','',true);
 begin
  perform public.study_passage_marks('list','{"kind":"saved"}');
  raise exception 'signed out read allowed';
 exception when others then if sqlerrm<>'sign_in_required' then raise; end if; end;
 begin
  perform count(*) from private.study_passage_marks;
  raise exception 'direct table read allowed';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$begin
 if has_function_privilege('anon','public.study_passage_marks(text,jsonb)','execute') then raise exception 'anon RPC execute'; end if;
 if has_function_privilege('anon','private.study_passage_marks(text,jsonb)','execute') then raise exception 'anon internal execute'; end if;
 if not (select relrowsecurity from pg_class where oid='private.study_passage_marks'::regclass) then raise exception 'RLS missing'; end if;
end$$;
delete from auth.users where id='00000000-0000-0000-0000-000000000001';
do $$begin if exists(select from private.study_passage_marks) then raise exception 'account deletion did not cascade'; end if;end$$;
rollback;
