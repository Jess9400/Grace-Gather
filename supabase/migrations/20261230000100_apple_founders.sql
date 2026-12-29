-- Durable Apple holds share Stripe's unique slots. A pending StoreKit payment
-- (including Ask to Buy) can complete later. Never release on a client claim.
create table private.apple_founder_snapshots(
  user_id uuid primary key references auth.users(id) on delete cascade,
  source_time timestamptz not null,
  sandbox_transaction text unique
);
alter table private.apple_founder_snapshots enable row level security;
revoke all on private.apple_founder_snapshots from public,anon,authenticated,service_role;
create or replace function private.is_founder(p_user uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from private.founding_orders where user_id=p_user and state='paid')
 or exists(select 1 from private.apple_founder_snapshots where user_id=p_user and sandbox_transaction is not null);
$$;

create function public.apple_founder_availability(p_user uuid,p_reserve boolean,p_sandbox boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare r private.founding_orders; hold jsonb;
begin
 if p_user is null or private.has_pro(p_user) then return false; end if;
 if p_sandbox then return true; end if;
 perform pg_advisory_xact_lock(7999100);
 select * into r from private.founding_orders where user_id=p_user and state='held' for update;
 if found then return coalesce(r.session_id='apple:'||r.id::text,false); end if;
 if not p_reserve then return (select count(slot)<100 from private.founding_orders); end if;
 hold:=public.founding_reserve(p_user);
 if hold->>'status'<>'held' then return false; end if;
 return public.founding_transition((hold->>'id')::uuid,'apple:'||(hold->>'id'),null,'attach');
end;$$;

create function public.sync_apple_founder(p_user uuid,p_transaction text,p_sandbox boolean,p_source timestamptz)
returns boolean language plpgsql security definer set search_path='' as $$
declare r private.founding_orders;
begin
 if p_source is null or p_source>now()+interval '5 minutes' or p_transaction='' then raise exception 'invalid_snapshot'; end if;
 if not exists(select 1 from auth.users where id=p_user) then return false; end if;
 perform pg_advisory_xact_lock(7999100);
 insert into private.apple_founder_snapshots(user_id,source_time,sandbox_transaction)
 values(p_user,p_source,case when p_sandbox then p_transaction end)
 on conflict(user_id) do update set source_time=excluded.source_time,sandbox_transaction=excluded.sandbox_transaction
 where excluded.source_time>private.apple_founder_snapshots.source_time;
 if not found then return private.is_founder(p_user); end if;
 select * into r from private.founding_orders where user_id=p_user and session_id='apple:'||id::text
 and state in ('held','paid') for update;
 if p_sandbox then return private.is_founder(p_user); end if;
 if p_transaction is null then
   if r.state='paid' then perform public.founding_transition(r.id,r.session_id,r.intent_id,'revoked'); end if;
 elsif r.id is null then
   raise exception 'apple_order_missing';
 else
   perform public.founding_transition(r.id,r.session_id,'apple:'||p_transaction,'paid');
 end if;
 return private.is_founder(p_user);
end;$$;
revoke all on function public.sync_apple_founder(uuid,text,boolean,timestamptz),public.apple_founder_availability(uuid,boolean,boolean) from public,anon,authenticated;
grant execute on function public.sync_apple_founder(uuid,text,boolean,timestamptz),public.apple_founder_availability(uuid,boolean,boolean) to service_role;
