-- Disposable database only. Requires the anon/authenticated test roles.
create schema auth; create schema private;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid;$$;
create table private.friend_directory(user_id uuid primary key,name text);
create table private.friend_blocks(actor uuid,target uuid);
create table private.suspensions(user_id uuid);
create table private.study_plan_invites(id uuid primary key,inviter uuid,invitee uuid,plan integer,status text);
create table private.study_reading_groups(id uuid primary key,plan integer);
create table private.study_reading_members(group_id uuid,user_id uuid,status text);
create table private.study_group_notes(id uuid primary key default gen_random_uuid(),group_id uuid,author uuid,body text);
create table private.study_shared_notes(id uuid primary key default gen_random_uuid(),invitation uuid,author uuid,body text);
create table private.activity_notices(id uuid primary key default gen_random_uuid(),recipient uuid,actor uuid,kind text,target text,source text,is_read boolean default false,created_at timestamptz default now(),unique(recipient,kind,target,source));
create table private.test_push_queue(notice uuid,recipient uuid);
create function private.test_queue() returns trigger language plpgsql as $$begin insert into private.test_push_queue values(new.id,new.recipient); return new;end$$;
create trigger test_queue after insert on private.activity_notices for each row execute function private.test_queue();
create function private.study_group_access(g uuid,u uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from private.study_reading_members where group_id=g and user_id=u and status='accepted') and not exists(select 1 from private.suspensions where user_id=u)
 and not exists(select 1 from private.study_reading_members m join private.friend_blocks b on (b.actor=u and b.target=m.user_id) or (b.target=u and b.actor=m.user_id) where m.group_id=g and m.status='accepted');$$;
create function private.study_activity_visible(uuid,text,text,text) returns boolean language sql as $$ select false $$;
create function private.activity_snapshot_v3() returns jsonb language sql stable security definer set search_path='' as $$select jsonb_build_object('items',coalesce(jsonb_agg(jsonb_build_object('id',id,'kind',kind,'target',target,'created_at',created_at,'is_read',is_read)),'[]'::jsonb),'unread',count(*) filter(where not is_read)) from private.activity_notices where recipient=auth.uid() and private.study_activity_visible(recipient,kind,target,source);$$;
grant usage on schema private,auth to authenticated;
create function public.activity_snapshot_v4() returns jsonb language sql security invoker as $$select private.activity_snapshot_v3();$$;
revoke all on function public.activity_snapshot_v4() from public,anon;grant execute on function public.activity_snapshot_v4() to authenticated;
