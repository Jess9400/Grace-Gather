-- Lifetime sales are independent of subscription sync. A sold place stays
-- counted after account deletion, a dispute or a refund. Only abandoned
-- sessions release inventory. No payment/customer details on public profiles.
create table private.founding_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  slot integer check(slot between 1 and 100) unique,
  state text not null default 'held' check(state in ('held','paid','revoked','expired')),
  created_at timestamptz not null default now(),
  session_id text unique,
  intent_id text unique,
  check ((state='expired') = (slot is null)),
  check (state not in ('paid','revoked') or intent_id is not null)
);
alter table private.founding_orders enable row level security;
revoke all on private.founding_orders from public,anon,authenticated,service_role;
create unique index founding_one_per_member on private.founding_orders(user_id)
  where state in ('held','paid');

create function public.founding_reserve(p_user uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r private.founding_orders; place integer;
begin
  -- Lock only while allocating. The unique slot constraint independently caps sales.
  perform pg_advisory_xact_lock(7999100);
  -- An unattached session URL was never returned. Bound its hold even if Stripe was down.
  update private.founding_orders set state='expired',slot=null where state='held'
    and session_id is null and created_at<now()-interval '35 minutes';
  if p_user is null or private.has_pro(p_user) then
    return jsonb_build_object('status','already_pro');
  end if;
  select * into r from private.founding_orders where user_id=p_user and state='held' for update;
  if not found then
    select min(i) into place from generate_series(1,100) i
    where not exists(select 1 from private.founding_orders where slot=i);
    if place is null then return jsonb_build_object('status','full'); end if;
    insert into private.founding_orders(user_id,slot) values(p_user,place) returning * into r;
  end if;
  return jsonb_build_object('status','held','id',r.id,'session',r.session_id,
    'deadline',floor(extract(epoch from r.created_at))+2100);
end;$$;

-- Only verified Stripe events finalize a purchase. Replays are harmless.
create function public.founding_transition(p_id uuid,p_session text,p_intent text,p_action text)
returns boolean language plpgsql security definer set search_path='' as $$
declare r private.founding_orders;
begin
  select * into r from private.founding_orders where id=p_id for update;
  if not found or p_session is null or (r.session_id is not null and r.session_id<>p_session)
    or (r.intent_id is not null and r.intent_id is distinct from p_intent)
    then raise exception 'founding_order_mismatch'; end if;
  if p_action='attach' then
    if r.state<>'held' then return false; end if;
    update private.founding_orders set session_id=p_session where id=p_id;
  elsif p_action='expired' then
    update private.founding_orders set session_id=p_session,state='expired',slot=null
      where id=p_id and state='held';
  elsif p_action in ('paid','revoked') and p_intent is not null then
    if r.session_id is null then raise exception 'unattached_session'; end if;
    if r.state='expired' then raise exception 'expired_order_payment'; end if;
    update private.founding_orders set session_id=p_session,intent_id=p_intent,state=p_action
      where id=p_id and state in ('held','paid');
  else raise exception 'bad_transition';
  end if;
  return true;
end;$$;
revoke all on function public.founding_reserve(uuid),public.founding_transition(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.founding_reserve(uuid),public.founding_transition(uuid,text,text,text) to service_role;

create function private.is_founder(p_user uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from private.founding_orders where user_id=p_user and state='paid');
$$;
revoke all on function private.is_founder(uuid) from public,anon,authenticated;
create or replace function private.has_pro(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_founder(p_user) or private.pro_admin(p_user)
    or exists (select 1 from private.staff where user_id = p_user and role = 'moderator')
    or exists (select 1 from private.pro_entitlements
               where user_id = p_user and active and expires_at > now());
$$;
revoke all on function private.has_pro(uuid) from public, anon, authenticated;

-- Preserve the existing quota calculations and invoker wrapper.
alter function private.membership_status() rename to membership_with_quotas;
revoke all on function private.membership_with_quotas() from public,anon,authenticated;
create function private.membership_status() returns jsonb
language sql stable security definer set search_path='' as $$
  select private.membership_with_quotas() ||
    case when private.is_founder(auth.uid())
      then '{"founder":true,"plan":"pro","expiresAt":null}'::jsonb
      else '{"founder":false}'::jsonb end;
$$;
revoke all on function private.membership_status() from public,anon;
grant execute on function private.membership_status() to authenticated;
