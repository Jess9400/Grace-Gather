-- Run after activity_context_fixture.sql and the context migration, in a
-- disposable database. No real member data is used.
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',false);
do $$declare result jsonb; begin
 result:=public.activity_snapshot_v4();
 assert jsonb_array_length(result->'items')=4;
 assert result->'items'->0->>'name'='Taya';
 assert result->'items'->0->>'plan'='2';
 assert result->'items'->0->>'event'='invited';
 assert result->'items'->1->>'event'='accepted';
 assert result->'items'->2->>'event'='comment';
 assert result->'items'->2->>'plan'='0','Legacy invitation lost its plan';
 assert not (result->'items'->3 ? 'name'),'Anonymous confession author exposed';
 begin perform public.story_set_excerpt('story','https://christianfaithstories.org/wp-content/uploads/2026/08/a.pdf','No client write'); raise exception 'Client wrote editorial content'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','30000000-0000-0000-0000-000000000003',false);
do $$begin assert jsonb_array_length(public.activity_snapshot_v4()->'items')=0,'Third user saw someone else’s plan activity'; end $$;
reset role;
update private.activity_notices set visible=false where kind like 'study_%';
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',false);
do $$begin assert jsonb_array_length(public.activity_snapshot_v4()->'items')=1,'v4 revived activity removed by authorization'; end $$;
reset role;
set role anon;
do $$begin
 begin perform public.activity_snapshot_v4(); raise exception 'Anonymous snapshot access allowed'; exception when insufficient_privilege then null; end;
end $$;
reset role;
set role service_role;
select public.story_set_excerpt('story','https://christianfaithstories.org/wp-content/uploads/2026/08/a.pdf','The actual story opening.');
select public.story_set_excerpt('story','https://christianfaithstories.org/wp-content/uploads/2026/08/other.pdf','Wrong source');
select public.story_set_excerpt('story','https://christianfaithstories.org/wp-content/uploads/2026/08/a.pdf','Do not replace an existing real summary');
reset role;
do $$begin
 assert (select data->'summary'->>'en'='The actual story opening.' and data->'summary'->>'pt'='Existing translation' and data->'title'->>'en'='Story' from public.content_items where id='story'),'Excerpt overwrote other content or accepted a mismatched source';
end $$;
select 'Notification context privacy and source-specific editorial updates passed' as result;
