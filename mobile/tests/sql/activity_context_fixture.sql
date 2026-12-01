-- Isolated database fixture, never a production migration. v3 is the existing
-- authorization boundary; this fixture returns only the caller's allowed rows.
create role anon;
create role authenticated;
create role service_role;
create schema private;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid;$$;
create table private.activity_notices(id uuid primary key,recipient uuid,actor uuid,kind text,target text,source text,is_read boolean default false,visible boolean default true);
create table private.friend_directory(user_id uuid primary key,name text);
create table private.study_reading_groups(id uuid primary key,plan integer);
create table private.study_plan_invites(id uuid primary key,plan integer);
create table public.content_items(id text primary key,kind text,published boolean,data jsonb);
revoke all on all tables in schema private from public,anon,authenticated;
grant usage on schema auth,private,public to authenticated;
grant usage on schema public to service_role;
create function private.activity_snapshot_v3() returns jsonb language sql stable security definer set search_path='' as $$
select jsonb_build_object('items',coalesce(jsonb_agg(jsonb_build_object('id',id,'kind',kind,'target',target,'is_read',is_read) order by id),'[]'), 'unread',count(*)) from private.activity_notices where recipient=auth.uid() and visible;
$$;
revoke all on function private.activity_snapshot_v3() from public,anon;
grant execute on function private.activity_snapshot_v3() to authenticated;
insert into private.friend_directory values('20000000-0000-0000-0000-000000000002','Taya');
insert into private.study_reading_groups values('40000000-0000-0000-0000-000000000004',2);
insert into private.study_plan_invites values('50000000-0000-0000-0000-000000000005',0);
insert into private.activity_notices(id,recipient,actor,kind,target,source) values
('60000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002','study_invitation','40000000-0000-0000-0000-000000000004','peer:time'),
('60000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002','study_invitation','40000000-0000-0000-0000-000000000004','peer:accepted:time'),
('60000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002','study_comment','50000000-0000-0000-0000-000000000005','comment-id'),
('60000000-0000-0000-0000-000000000004','10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002','confession_reply','private-confession','reply-id');
insert into public.content_items values('story','feed',true,'{"origin":"publisher","url":"https://christianfaithstories.org/wp-content/uploads/2026/08/a.pdf","summary":{"pt":"Existing translation"},"title":{"en":"Story"}}');
