-- Run with psql -X -v ON_ERROR_STOP=1 against an EMPTY disposable database only.
begin;
create role anon;
create role authenticated;
create role service_role;
create schema auth;
create schema private;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;
create table private.pro_entitlements(user_id uuid, active boolean, expires_at timestamptz);
create table private.staff(user_id uuid,role text);
create function private.pro_admin(uuid) returns boolean language sql as $$select false$$;
create function private.membership_status() returns jsonb language sql as $$select '{"plan":"free","entries":3}'::jsonb$$;
create function public.membership_status() returns jsonb language sql as $$select private.membership_status()$$;
\ir ../../supabase/migrations/20261229120000_founding_members.sql
\ir ../../supabase/migrations/20261230000100_apple_founders.sql
savepoint apple_test;
do $$
declare u uuid:=gen_random_uuid(); v uuid:=gen_random_uuid();
begin
 insert into auth.users values(u),(v);
 assert not has_function_privilege('authenticated','public.sync_apple_founder(uuid,text,boolean,timestamptz)','execute');
 assert not has_function_privilege('authenticated','public.apple_founder_availability(uuid,boolean,boolean)','execute');
 assert public.apple_founder_availability(u,true,true);
 assert public.sync_apple_founder(u,'sandbox',true,now()-interval '4 seconds');
 assert private.has_pro(u);
 assert (select count(*)=0 from private.founding_orders);
 assert not public.sync_apple_founder(u,null,false,now()-interval '3 seconds');
 assert public.apple_founder_availability(u,true,false);
 assert public.apple_founder_availability(u,true,false);
 assert (select count(*)=1 from private.founding_orders);
 assert public.sync_apple_founder(u,'purchase',false,now()-interval '2 seconds');
 assert public.sync_apple_founder(u,'purchase',false,now()-interval '1 second');
 assert private.has_pro(u);
 assert not public.sync_apple_founder(u,null,false,now());
 assert not public.sync_apple_founder(u,'purchase',false,now()-interval '2 seconds');
 assert not private.has_pro(u);
 assert (select count(slot)=1 from private.founding_orders);
 perform public.founding_reserve(v);
 assert not public.apple_founder_availability(v,true,false);
end $$;
rollback to apple_test;
do $$
declare
 u uuid:=gen_random_uuid(); other_id uuid:=gen_random_uuid(); r uuid; replacement uuid; tmp uuid;
begin
 assert not has_function_privilege('authenticated','public.founding_reserve(uuid)','execute');
 assert not has_function_privilege('anon','public.founding_transition(uuid,text,text,text)','execute');
 assert not has_table_privilege('authenticated','private.founding_orders','select');
 insert into auth.users values(u),(other_id);
 perform set_config('test.uid',u::text,true);
 r:=(public.founding_reserve(u)->>'id')::uuid;
 assert (public.founding_reserve(u)->>'id')::uuid=r;
 assert not private.has_pro(u);
 perform public.founding_transition(r,'cs_one',null,'attach');
 perform public.founding_transition(r,'cs_one','pi_one','paid');
 perform public.founding_transition(r,'cs_one','pi_one','paid');
 assert private.has_pro(u);
 assert public.membership_status() @> '{"founder":true,"plan":"pro","expiresAt":null,"entries":3}';
 assert public.founding_reserve(u)->>'status'='already_pro';
 insert into private.pro_entitlements values (u,false,null);
 assert private.has_pro(u);
 perform public.founding_transition(r,'cs_one','pi_one','revoked');
 perform public.founding_transition(r,'cs_one','pi_one','paid');
 assert not private.has_pro(u);
 assert public.membership_status() @> '{"founder":false}';
 update private.pro_entitlements set active=true,expires_at=now()+interval '1 day' where user_id=u;
 assert private.has_pro(u);
 assert public.founding_reserve(u)->>'status'='already_pro';
 delete from auth.users where id=u;
 for i in 2..100 loop
   tmp:=gen_random_uuid();
   insert into auth.users values(tmp);
   r:=(public.founding_reserve(tmp)->>'id')::uuid;
   assert r is not null;
 end loop;
 assert public.founding_reserve(other_id)->>'status'='full';
 assert not public.apple_founder_availability(other_id,true,false);
 perform public.founding_transition(r,'cs_timeout',null,'expired');
 replacement:=(public.founding_reserve(other_id)->>'id')::uuid;
 assert replacement is not null;
 perform public.founding_transition(replacement,'cs_second',null,'attach');
 perform public.founding_transition(replacement,'cs_second','pi_second','revoked');
 perform public.founding_transition(replacement,'cs_second','pi_second','paid');
 assert not private.has_pro(other_id);
 assert (select count(slot) from private.founding_orders)=100;
end $$;
rollback;
