-- Faster, sturdier safety checks for group messages.
--
-- 1. Group chat gets its own AI allowance (20 a minute and 300 a day per
--    person, 20,000 a day for the whole app), so a lively chat can no longer
--    use up the 500-a-day allowance shared by the journal, voice notes and
--    posts, and that allowance can no longer hold chat messages back.
-- 2. A short message whose exact text the check approved in the last 30 days
--    ("Amen", "Praying for you") is published at once without asking the AI
--    again. Only a hash of the text is kept. A message a moderator removes is
--    forgotten, so it is checked again next time.
-- 3. A message whose check could not run is tried again by the server each
--    minute (eight tries over about four hours) instead of waiting for a
--    moderator to notice it.
--
-- The older functions keep working, so this can be applied before the
-- community-moderate function is deployed. Apply by hand like every
-- migration (docs/operations/pending-server-steps.md); safe to run again.

-- Unchanged from 20261130120000_ai_budget_alert.sql except for 'group_message'.
create or replace function public.reserve_ai_request(p_user uuid,p_kind text) returns boolean language plpgsql security definer set search_path='' as $$
declare keys text[]; limits int[]:=array[5,30,500]; pre text:=''; i int; t timestamptz:=clock_timestamp(); used int;
begin
 if p_kind not in ('journey','transcribe','community_screening','community_moderation','group_message') or not exists(select 1 from auth.users where id=p_user) then return false;end if;
 if p_kind='group_message' then limits:=array[20,300,20000]; pre:='chat-'; end if;
 perform pg_advisory_xact_lock(731209441);
 delete from private.ai_usage where expires_at<t;
 keys:=array[pre||'minute:'||p_user::text||':'||to_char(t at time zone 'UTC','YYYYMMDDHH24MI'),pre||'day:'||p_user::text||':'||to_char(t at time zone 'UTC','YYYYMMDD'),pre||'global:'||to_char(t at time zone 'UTC','YYYYMMDD')];
 for i in 1..3 loop
  if coalesce((select requests from private.ai_usage where key=keys[i]),0)>=limits[i] then return false;end if;
 end loop;
 for i in 1..3 loop
  insert into private.ai_usage(key,requests,expires_at) values(keys[i],1,t+interval '2 days') on conflict(key) do update set requests=private.ai_usage.requests+1;
 end loop;
 -- Tell staff once when the whole app passes 70% of the daily AI limit, and
 -- once when it is reached (the count rises one at a time under the lock).
 -- Group chat tells them once, at 70% of its own allowance.
 select requests into used from private.ai_usage where key=keys[3];
 if p_kind='group_message' then
  if used=ceil(limits[3]*0.7)::int then perform private.queue_ai_budget_alert(to_char(t at time zone 'UTC','YYYYMMDD')||':chat70'); end if;
 elsif used=ceil(limits[3]*0.7)::int or used=limits[3] then
  perform private.queue_ai_budget_alert(to_char(t at time zone 'UTC','YYYYMMDD')||':'||case when used=limits[3] then '100' else '70' end);
 end if;
 return true;
end;$$;
revoke all on function public.reserve_ai_request(uuid,text) from public,anon,authenticated;
grant execute on function public.reserve_ai_request(uuid,text) to service_role;

create table if not exists private.group_known_texts(
 hash bytea primary key,
 approved_at timestamptz not null default now()
);
alter table private.group_known_texts enable row level security;
create table if not exists private.group_check_attempts(
 message_id uuid primary key references private.group_messages(id) on delete cascade,
 attempts int not null default 0,
 next_at timestamptz not null default now()
);
alter table private.group_check_attempts enable row level security;
create table if not exists private.group_sweep_tickets(
 id uuid primary key default gen_random_uuid(),
 expires_at timestamptz not null
);
alter table private.group_sweep_tickets enable row level security;

-- Only short messages are remembered: those are the ones people repeat.
create or replace function private.group_text_hash(p_body text) returns bytea
language sql immutable set search_path='' as $$
  select case when char_length(n) between 1 and 80 then sha256(convert_to(n,'UTF8')) end
  from (select lower(btrim(regexp_replace(coalesce(p_body,''),'\s+',' ','g'))) as n) x
$$;
revoke all on function private.group_text_hash(text) from public,anon,authenticated;

-- Unchanged from 20261205140610_people_activity_and_group_moderation.sql
-- except that an approval is remembered and a hold is forgotten.
create or replace function private.group_auto_result(p_post uuid,p_actor uuid,p_publish boolean,p_flags text[]) returns text
language plpgsql security definer set search_path='' as $$
declare c jsonb; h bytea;
begin
  if p_publish is null or p_flags is null or not p_flags <@
    array['abuse','threat','hate','sexual_exploitation','privacy','spam','self_harm','needs_context','scam','harmful_advice']::text[]
    then raise exception 'invalid_screening'; end if;
  perform 1 from private.group_messages where id=p_post for update;
  c:=private.group_auto_candidate(p_post,p_actor);
  if c is null then return 'unchanged'; end if;
  h:=private.group_text_hash(c->>'body');
  delete from private.group_check_attempts where message_id=p_post;
  if p_publish and cardinality(p_flags)=0 then
    update private.group_messages set pending=false,published_at=clock_timestamp(),reviewed_at=clock_timestamp() where id=p_post;
    if h is not null then
      insert into private.group_known_texts(hash) values(h) on conflict(hash) do update set approved_at=now();
    end if;
    return 'approved';
  end if;
  update private.group_messages set reviewed_at=clock_timestamp(),screening_flags=p_flags where id=p_post;
  if h is not null then delete from private.group_known_texts where hash=h; end if;
  return 'held';
end;
$$;

-- One call that starts a check: publishes a remembered text at once, or takes
-- one request from the chat allowance and hands back the text to check.
create or replace function private.group_check_begin(p_post uuid,p_actor uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare c jsonb; h bytea;
begin
  perform 1 from private.group_messages where id=p_post for update;
  c:=private.group_auto_candidate(p_post,p_actor);
  if c is null then return jsonb_build_object('publication','unchanged'); end if;
  h:=private.group_text_hash(c->>'body');
  if h is not null and exists(select 1 from private.group_known_texts where hash=h and approved_at>now()-interval '30 days') then
    update private.group_messages set pending=false,published_at=clock_timestamp(),reviewed_at=clock_timestamp() where id=p_post;
    delete from private.group_check_attempts where message_id=p_post;
    return jsonb_build_object('publication','approved','known',true);
  end if;
  if not public.reserve_ai_request(p_actor,'group_message') then
    return jsonb_build_object('publication','pending','reason','rate_limited');
  end if;
  return jsonb_build_object('body',c->>'body');
end;
$$;
-- Bound when defined (as in 20261207181029): the service role may run the
-- private helper but cannot look names up in the private schema.
create or replace function public.group_check_begin(p_post uuid,p_actor uuid)
returns jsonb language sql security invoker set search_path=''
return private.group_check_begin(p_post,p_actor);

-- A removed message is checked afresh the next time someone writes it.
create or replace function private.group_known_text_forget() returns trigger
language plpgsql security definer set search_path='' as $$
declare h bytea:=private.group_text_hash(new.body);
begin
  if h is not null then delete from private.group_known_texts where hash=h; end if;
  return null;
end;
$$;
revoke all on function private.group_known_text_forget() from public,anon,authenticated;
drop trigger if exists group_known_text_forget on private.group_messages;
create trigger group_known_text_forget after update of removed on private.group_messages
for each row when (new.removed and not old.removed) execute function private.group_known_text_forget();

-- The worker presents the one-time ticket the scheduler made and receives up
-- to ten waiting messages. Each try waits longer than the last: 1, 2, 4, 8,
-- 16, 32, 64 and 120 minutes. After the eighth the message stays in the
-- moderators' list, as it does today.
create or replace function private.group_sweep_claim(p_ticket uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare picked jsonb;
begin
  delete from private.group_sweep_tickets where id=p_ticket and expires_at>now();
  if not found then return '[]'::jsonb; end if;
  with due as (
    select m.id,m.sender from private.group_messages m
    left join private.group_check_attempts a on a.message_id=m.id
    where m.pending and not m.removed and m.reviewed_at is null
      and m.created_at<now()-interval '20 seconds' and m.created_at>now()-interval '1 day'
      and coalesce(a.attempts,0)<8 and coalesce(a.next_at,now())<=now()
      and public.ai_community_permission_for(m.sender)
      and not exists(select 1 from private.suspensions s where s.user_id=m.sender)
    order by m.created_at,m.id limit 10
    for update of m skip locked
  ), counted as (
    insert into private.group_check_attempts(message_id,attempts,next_at)
    select id,1,now()+interval '1 minute' from due
    on conflict(message_id) do update set attempts=private.group_check_attempts.attempts+1,
      next_at=now()+least(power(2,private.group_check_attempts.attempts)::int,120)*interval '1 minute'
    returning message_id
  )
  select coalesce(jsonb_agg(jsonb_build_object('id',d.id,'sender',d.sender)),'[]'::jsonb) into picked
  from due d join counted c on c.message_id=d.id;
  return picked;
end;
$$;
create or replace function public.group_sweep_claim(p_ticket uuid)
returns jsonb language sql security invoker set search_path=''
return private.group_sweep_claim(p_ticket);

revoke all on function private.group_auto_result(uuid,uuid,boolean,text[]), private.group_check_begin(uuid,uuid),
  public.group_check_begin(uuid,uuid), private.group_sweep_claim(uuid), public.group_sweep_claim(uuid) from public, anon, authenticated;
grant execute on function private.group_auto_result(uuid,uuid,boolean,text[]), private.group_check_begin(uuid,uuid),
  public.group_check_begin(uuid,uuid), private.group_sweep_claim(uuid), public.group_sweep_claim(uuid) to service_role;

-- Each minute: if a message is still waiting for its check, ask the worker
-- to run it. Nothing is sent when nothing is waiting. The ticket proves the
-- request came from here; it works once and expires after two minutes.
create or replace function private.dispatch_group_checks() returns void
language plpgsql security definer set search_path='' as $$
declare ticket uuid;
begin
  delete from private.group_sweep_tickets where expires_at<now();
  if not exists(
    select 1 from private.group_messages m
    left join private.group_check_attempts a on a.message_id=m.id
    where m.pending and not m.removed and m.reviewed_at is null
      and m.created_at<now()-interval '20 seconds' and m.created_at>now()-interval '1 day'
      and coalesce(a.attempts,0)<8 and coalesce(a.next_at,now())<=now()
      and public.ai_community_permission_for(m.sender)
      and not exists(select 1 from private.suspensions s where s.user_id=m.sender)
  ) then return; end if;
  insert into private.group_sweep_tickets(expires_at) values(now()+interval '2 minutes') returning id into ticket;
  perform net.http_post(
    url:='https://gxuwmgztksktacwvdipy.supabase.co/functions/v1/community-moderate',
    headers:=jsonb_build_object('Content-Type','application/json','x-group-sweep',ticket::text),
    body:=jsonb_build_object('postId',ticket),timeout_milliseconds:=60000);
end;
$$;
revoke all on function private.dispatch_group_checks() from public,anon,authenticated;
select cron.schedule('grace-group-checks','* * * * *','select private.dispatch_group_checks()');
