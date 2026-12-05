-- Run on an empty disposable PostgreSQL instance with psql -v ON_ERROR_STOP=1.
begin;
create role anon;
create role authenticated;
create role service_role;
create schema auth;
create schema private;
grant usage on schema auth,private to authenticated,service_role;
create table auth.users(id uuid primary key, email_confirmed_at timestamptz, phone_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$
select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
create table private.staff(user_id uuid primary key);
create table private.suspensions(user_id uuid primary key);
create function private.is_staff() returns boolean language sql stable as $$
select exists(select 1 from private.staff where user_id=auth.uid()) $$;
create function private.can_participate() returns boolean language sql stable as $$
select auth.uid() is not null and not exists(select 1 from private.suspensions where user_id=auth.uid()) $$;
create table public.blocks(user_id uuid, blocked_user_id uuid);
create table private.friend_directory(user_id uuid primary key, name text, discoverable boolean);
create table private.friend_links(sender uuid, recipient uuid, status text default 'pending', updated_at timestamptz default now());
create table private.friend_blocks(actor uuid, target uuid, primary key(actor,target));
create table private.activity_notices(
  recipient uuid, kind text, target text, source text, is_read boolean default false, created_at timestamptz default now()
);
create table private.member_push_queue(id uuid);
create table private.ai_consent(user_id uuid primary key);
create function public.ai_community_permission_for(p_user uuid) returns boolean language sql stable as $$
select exists(select 1 from private.ai_consent where user_id=p_user) $$;
\ir ../../../supabase/migrations/20261104180000_community_discussions.sql
\ir ../../../supabase/migrations/20261110100000_group_chats.sql
\ir ../../../supabase/migrations/20261204120000_week_together.sql
\ir ../../../supabase/migrations/20261205120000_week_polish.sql

insert into auth.users(id,email_confirmed_at)
select format('10000000-0000-4000-8000-00000000000%s',n)::uuid,now() from generate_series(1,5) n;
insert into private.group_chats(id,slug,title,description,open)
values('20000000-0000-4000-8000-000000000001','test-group','{}','{}',false);
insert into private.week_groups(id,topic,language,starts_on,status,chat_id,ends_at)
values('30000000-0000-4000-8000-000000000001','lonely','en',current_date,'open',
 '20000000-0000-4000-8000-000000000001',now()+interval '1 day');
insert into private.week_members(group_id,user_id)
select '30000000-0000-4000-8000-000000000001',id from auth.users order by id limit 2;
insert into private.friend_directory(user_id,name,discoverable)
select id,'Test friend',false from auth.users;
insert into private.staff(user_id) values
 ('10000000-0000-4000-8000-000000000003'),('10000000-0000-4000-8000-000000000004');
insert into private.group_messages(chat_id,sender,body)
values('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Older message');

\ir ../../../supabase/migrations/20261205140610_people_activity_and_group_moderation.sql
insert into public.community_posts(id, author, alias, title, body, status)
values('40000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','Reader','Public topic','Welcome','approved');
insert into public.community_posts(id, author, parent, alias, body, status)
values('40000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001',
 '40000000-0000-4000-8000-000000000001','Reader','Public comment','approved');
insert into private.activity_notices(recipient,kind,target,source) values
 ('10000000-0000-4000-8000-000000000002','discussion_reply','40000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000002'),
 ('10000000-0000-4000-8000-000000000002','study_comment','other-target','shared:other-source');

select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
set role authenticated;
select set_config('test.group_post',public.week_together('send_for_review','{"body":"A new answer"}')->>'id',true);
do $$ begin
  assert exists(select 1 from jsonb_array_elements(public.week_together('messages')) m where m->>'id'=current_setting('test.group_post') and (m->>'pending')::boolean), 'author sees pending';
  assert not has_function_privilege(current_user,'public.group_auto_candidate(uuid,uuid)','execute');
  assert not has_function_privilege('anon','public.people_activity()','execute');
end $$;

select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
do $$ begin
  assert jsonb_array_length(public.week_together('messages'))=1, 'existing messages remain visible and new pending ones are hidden';
  assert (public.people_activity()->>'group')::int=0;
  assert (public.people_activity()->>'comments')::int=1;
  assert (public.people_activity()->>'groupReview')::int=0;
end $$;

set role service_role;
do $$ begin
  assert public.group_auto_candidate(current_setting('test.group_post')::uuid,'10000000-0000-4000-8000-000000000001') is null, 'consent is required';
end $$;
reset role;
insert into private.ai_consent values('10000000-0000-4000-8000-000000000001');
set role service_role;
do $$ begin
  assert public.group_auto_candidate(current_setting('test.group_post')::uuid,'10000000-0000-4000-8000-000000000002') is null, 'another member cannot screen it';
  assert public.group_auto_candidate(current_setting('test.group_post')::uuid,'10000000-0000-4000-8000-000000000001')='{"body":"A new answer"}', 'only message text sent';
  assert public.group_auto_result(current_setting('test.group_post')::uuid,'10000000-0000-4000-8000-000000000001',false,array['needs_context'])='held';
end $$;

set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
do $$ begin
  assert (public.people_activity()->>'groupReview')::int=1;
  assert jsonb_array_length(public.group_chat_command('pending_reviews'))=1;
  perform public.group_chat_command('review_message',jsonb_build_object('id',current_setting('test.group_post'),'approve',true));
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000004',true);
do $$ begin
  assert (public.people_activity()->>'groupReview')::int=0, 'second moderator gets same result';
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000005',true);
do $$ begin
  assert (public.people_activity()->>'group')::int=0, 'unjoined member cannot see private group activity';
  assert public.people_mark_read('group',array[current_setting('test.group_post')::uuid],null)=0;
  begin
    perform public.group_chat_command('report',jsonb_build_object('message',current_setting('test.group_post'),'reason','test'));
    raise exception 'outsider report unexpectedly succeeded';
  exception when raise_exception then
    if sqlerrm<>'forbidden' then raise; end if;
  end;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
do $$ begin
  assert (public.people_activity()->>'group')::int=1, 'late approval creates unread';
  assert jsonb_array_length(public.week_together('messages'))=2;
  assert public.people_mark_read('group',array[current_setting('test.group_post')::uuid],null)=1;
  assert public.people_mark_read('group',array[current_setting('test.group_post')::uuid],null)=0;
  assert (public.people_activity()->>'group')::int=0;
  assert (public.people_activity()->>'comments')::int=1, 'opening the group leaves discussion unread';
  assert public.people_mark_read('discussion',array['40000000-0000-4000-8000-000000000002'::uuid],'40000000-0000-4000-8000-000000000001')=1;
  assert (public.people_activity()->>'comments')::int=0;
  perform public.group_chat_command('report',jsonb_build_object('message',current_setting('test.group_post'),'reason','test report'));
  assert jsonb_array_length(public.week_together('messages'))=1, 'report hides that message for its reporter';
end $$;

select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select set_config('test.clean_post',public.week_together('send','{"body":"A second answer"}')->>'id',true);
set role service_role;
do $$ begin
  assert public.group_auto_result(current_setting('test.clean_post')::uuid,'10000000-0000-4000-8000-000000000001',true,'{}')='approved';
  assert public.group_auto_result(current_setting('test.clean_post')::uuid,'10000000-0000-4000-8000-000000000001',false,array['needs_context'])='unchanged', 'a stale worker cannot change a decision';
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
do $$ begin
  assert (public.people_activity()->>'group')::int=1, 'an approved message is visible and counted once';
end $$;
rollback;
