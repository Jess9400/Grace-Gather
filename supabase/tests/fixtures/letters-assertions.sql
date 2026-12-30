do $$
declare u uuid:=gen_random_uuid(); g uuid:=gen_random_uuid(); e text:='proof@example.invalid'; r jsonb; z text;
begin
 select name into z from pg_timezone_names where extract(hour from now() at time zone name)=9 and extract(minute from now() at time zone name)=extract(minute from now()) limit 1;
 assert z is not null;
 assert not has_function_privilege('authenticated','public.letter_claim(boolean)','execute');
 insert into auth.users(id,email,email_confirmed_at) values(u,e,now());
 perform public.letter_options(u,null,array['letters','pause','gather','study'],'pt',z);
 r:=public.letter_claim();
 assert r->>'kind'='welcome';
 assert public.letter_claim() is null;
 update private.newsletter set series_start=(now() at time zone z)::date where email=e;
 assert public.letter_claim()->>'kind'='study';
 insert into public.gatherings(id,host_id,starts_at,status,visibility,language) values(g,u,now()+interval '14 minutes','published','public','pt');
 assert public.letter_claim()->>'kind'='soon';
 assert public.letter_claim() is null;
 update private.newsletter set last_visit=now()-interval '7 days' where email=e;
 update private.letter_log set claimed=now()-interval '2 days' where owner=(r->>'remove')::uuid;
 assert public.letter_claim()->>'kind'='week';
 assert public.letter_current((r->>'remove')::uuid,now(),'week');
 insert into private.member_time_zones(user_id,time_zone) values (u,z) on conflict do nothing;
 assert (select last_visit=now() from private.newsletter where email=e);
 assert not public.letter_current((r->>'remove')::uuid,now(),'week');
 assert public.letter_reminders(u);
 begin
  perform public.letter_options(null,(r->>'remove')::uuid,array['offers'],null,null);
  raise exception 'unexpected grant';
 exception when others then assert sqlerrm='invalid preferences'; end;
 perform public.letter_options(u,null,array['letters','offers'],'pt',z);
 assert not public.letter_reminders(u);
 update private.letter_log set claimed=now()-interval '2 days' where owner=(r->>'remove')::uuid;
 insert into private.letter_calendar(slug,kind,local_date,approved)
 values('founder','founding',(now() at time zone z)::date,true);
 assert public.letter_claim() is null;
 assert public.letter_claim(true)->>'kind'='founding';
 update private.letter_log set claimed=now()-interval '2 days' where owner=(r->>'remove')::uuid;
 insert into private.letter_calendar(slug,kind,local_date,approved)
 values('note','founders',(now() at time zone z)::date,true);
 assert public.letter_claim() is null;
 update private.letter_log set claimed=now()-interval '8 days' where owner=(r->>'remove')::uuid;
 assert public.letter_claim()->>'kind'='founders';
 perform public.newsletter_action('unsubscribe',token=>(r->>'remove')::uuid);
 assert public.letter_claim() is null;
 assert not public.letter_current((r->>'remove')::uuid,now(),'week');
end;$$;
