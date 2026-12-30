begin;
do $$
declare j jsonb; e text:='check-'||gen_random_uuid()||'@example.invalid';
begin
 assert not has_function_privilege('anon','public.newsletter_action(text,text,text,uuid)','execute');
 assert not has_function_privilege('authenticated','public.newsletter_action(text,text,text,uuid)','execute');
 j:=public.newsletter_action('subscribe',e,'pt');
 assert j->>'code' is not null;
 assert public.newsletter_action('recipient',e,'pt') is null;
 assert public.newsletter_action('subscribe',e,'pt') is null;
 perform public.newsletter_action('confirm',token=>(j->>'code')::uuid);
 assert public.newsletter_action('recipient',e,'pt') is not null;
 assert public.newsletter_action('recipient',e,'en') is null;
 assert public.newsletter_action('confirm',token=>(j->>'code')::uuid) is null;
 perform public.newsletter_action('unsubscribe',token=>(j->>'remove')::uuid);
 assert public.newsletter_action('recipient',e,'pt') is null;
end;$$;
rollback;
