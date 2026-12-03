-- Disposable PostgreSQL fixture; never run against a deployed project.
begin;
do $$ begin
 if not exists(select 1 from pg_roles where rolname='anon') then create role anon; end if;
 if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if;
end $$;
create schema auth;
create schema private;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create table private.staff(user_id uuid primary key);
create table private.suspensions(user_id uuid);
create function private.is_staff() returns boolean language sql stable as $$select exists(select 1 from private.staff where user_id=auth.uid())$$;
create table public.confessions(id text primary key,status text,author uuid);
create table public.community_posts(id uuid primary key,status text,reviewed_at timestamptz);
create table private.prayer_requests(id uuid primary key,status text,review_reason text);
create table private.testimonies(id uuid primary key,status text,updated_at timestamptz);
create table public.content_items(id text,published boolean);
create table public.comments(id uuid primary key,status text);
create table public.pay_forward_submissions(id uuid primary key,status text,reason text);
create table public.confession_audit(id text,actor uuid,action text,target text,note text,created bigint);
create table private.safety_review_flags(kind text,source_id text,created_at timestamptz default now(),unique(kind,source_id));
create table private.moderator_push_queue(category text,source_id text,state text);
create table private.moderation_rechecks(id uuid primary key default gen_random_uuid(),kind text,source_id text,due_at timestamptz default now()+interval '6 hours',lease_id uuid,lease_until timestamptz,attempts integer default 0,state text default 'pending',unique(kind,source_id));
create function public.ai_community_permission_for(uuid) returns boolean language sql as $$select true$$;
create function private.moderation_item_pending(text,text) returns boolean language sql as $$select exists(select 1 from public.confessions where id=$2 and status in('pending','reported'))$$;
create function public.moderation_recheck_candidate(p_kind text,p_id text) returns jsonb language sql as $$select jsonb_build_object('id',id) from public.confessions where id=p_id and status='approved'$$;
