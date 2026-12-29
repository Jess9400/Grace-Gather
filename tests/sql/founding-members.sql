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
