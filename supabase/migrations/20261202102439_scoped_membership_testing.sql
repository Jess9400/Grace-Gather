-- Test the real Free/Pro gates for explicitly selected accounts while the
-- public rollout remains off. No entitlement, price or allowance is overridden.
-- Enrolment is operator-only, time-limited, and never based on editable profiles.
create table private.pro_test_accounts (
 user_id uuid primary key references auth.users(id) on delete cascade,
 expires_at timestamptz not null,
 created_at timestamptz not null default now(),
 check (expires_at > created_at)
);
alter table private.pro_test_accounts enable row level security;
revoke all on private.pro_test_accounts from public,anon,authenticated,service_role;

create function private.pro_enforced(p_user uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select coalesce((select enforced from private.pro_rollout where id),false)
   or exists(select 1 from private.pro_test_accounts
     where user_id=p_user and expires_at>now());
$$;
revoke all on function private.pro_enforced(uuid) from public,anon,authenticated,service_role;

create or replace function private.require_pro() returns void
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'sign_in_required'; end if;
 if private.pro_enforced(auth.uid()) and not private.has_pro(auth.uid()) then
   raise exception 'pro_required';
 end if;
end;$$;
revoke all on function private.require_pro() from public,anon,authenticated;

-- Preserve the public invoker wrapper and existing private auth checks.
create or replace function private.membership_status() returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); tz text; d date; pro boolean; adm boolean; lim integer;
begin
 if u is null then raise exception 'sign_in_required'; end if;
 tz:=private.member_time_zone(u); d:=private.member_today(u);
 adm:=private.pro_admin(u); pro:=private.has_pro(u); lim:=case when pro then 3 else 1 end;
 return jsonb_build_object('plan',case when pro then 'pro' else 'free' end,'admin',adm,
 'enforced',private.pro_enforced(u),
 'entries',greatest(0,lim-(select count(*) from private.journal_allowance_requests where user_id=u and day=d and kind='entry' and (state='complete' or state='pending' and created_at>now()-interval '10 minutes'))),
 'followups',greatest(0,lim-(select count(*) from private.journal_allowance_requests where user_id=u and day=d and kind='followup' and (state='complete' or state='pending' and created_at>now()-interval '10 minutes'))),
 'resetsAt',((d+1)::timestamp at time zone tz),
 'studyRemaining',greatest(0,60-(select count(*) from private.journal_allowance_requests where user_id=u and day>=date_trunc('month',d)::date and kind='study' and (state='complete' or state='pending' and created_at>now()-interval '10 minutes'))),
 'studyResetsAt',((date_trunc('month',d::timestamp)+interval '1 month') at time zone tz),
 'timeZone',tz,
 'verifiedAt',(select verified_at from private.pro_entitlements where user_id=u),
 'expiresAt',(select expires_at from private.pro_entitlements where user_id=u and active));
end;$$;
revoke all on function private.membership_status() from public,anon;
grant execute on function private.membership_status() to authenticated;

create or replace function public.reserve_journal_allowance(p_user uuid,p_kind text,p_key text) returns jsonb language plpgsql security definer set search_path='' as $$
declare r private.journal_allowance_requests; d date; period_start date; lim integer; pro boolean;
begin
 if p_kind not in ('entry','followup','study') or p_key !~ '^[a-f0-9]{64}$' or p_user is null then raise exception 'invalid_request'; end if;
 if not exists(select 1 from auth.users where id=p_user) then raise exception 'sign_in_required'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,711));
 d:=private.member_today(p_user);
 -- Replies are cached only for the current allowance day; no journal text is stored here.
 delete from private.journal_allowance_requests where user_id=p_user and ((kind<>'study' and day<d) or (kind='study' and day<date_trunc('month',d)::date));
 period_start:=case when p_kind='study' then date_trunc('month',d)::date else d end;
 select * into r from private.journal_allowance_requests where user_id=p_user and kind=p_kind and request_key=p_key;
 if found and r.state='complete' then return jsonb_build_object('allowed',true,'replay',true,'result',r.result); end if;
 if found and r.state='pending' and r.created_at>now()-interval '10 minutes' then return jsonb_build_object('allowed',false,'error','request_pending'); end if;
 pro:=private.has_pro(p_user); lim:=case when p_kind='study' then 60 when pro then 3 else 1 end;
 if p_kind='study' and private.pro_enforced(p_user) and not pro then return jsonb_build_object('allowed',false,'error','pro_required'); end if;
 if private.pro_enforced(p_user) and not private.pro_admin(p_user) and
   (select count(*) from private.journal_allowance_requests where user_id=p_user and day>=period_start and kind=p_kind and (state='complete' or state='pending' and created_at>now()-interval '10 minutes'))>=lim
 then return jsonb_build_object('allowed',false,'error',case when p_kind='entry' then 'journal_entry_limit' when p_kind='study' then 'study_monthly_limit' else 'journal_followup_limit' end); end if;
 insert into private.journal_allowance_requests(user_id,kind,request_key,day,state) values(p_user,p_kind,p_key,d,'pending')
 on conflict(user_id,kind,request_key) do update set day=d,state='pending',created_at=clock_timestamp(),result=null returning * into r;
 return jsonb_build_object('allowed',true,'id',r.id,'replay',false);
end;$$;
revoke all on function public.reserve_journal_allowance(uuid,text,text) from public,anon,authenticated;
grant execute on function public.reserve_journal_allowance(uuid,text,text) to service_role;

