-- Group messages show at once and are checked right after.
--
-- Until now a message waited, hidden, until its safety check finished. Now a
-- message in a group appears for the others the moment it is sent, the check
-- runs straight after, and a message the check does not pass is taken back
-- out of the group and goes to the moderators, as a held message always has.
-- The founders chose this on 7 December 2026: a harmful message can be
-- visible for the second or two the check takes.
--
-- What keeps that window small:
--  * only a member who has allowed AI checks and is not suspended is shown
--    at once; anyone else's message waits for review as before;
--  * someone with three messages still unchecked gets no head start until
--    those are checked, so a failing check cannot be used to post freely;
--  * links are still refused before anything is saved;
--  * the server re-check (each minute) covers a check that could not run.
--
-- Only the seven-day groups are changed. The community-moderate function and
-- the app need no change. Apply by hand like every migration
-- (docs/operations/pending-server-steps.md); safe to run again.

create or replace function private.group_publish_first() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.pending and not new.removed and new.reviewed_at is null
     and exists(select 1 from private.week_groups w where w.chat_id=new.chat_id)
     and public.ai_community_permission_for(new.sender)
     and not exists(select 1 from private.suspensions s where s.user_id=new.sender)
     and (select count(*) from private.group_messages m
          where m.sender=new.sender and not m.pending and not m.removed
            and m.reviewed_at is null and m.published_at is not null
            and m.created_at>now()-interval '1 day')<3
  then
    new.pending := false;
    new.published_at := clock_timestamp();
  end if;
  return new;
end;
$$;
revoke all on function private.group_publish_first() from public,anon,authenticated;
drop trigger if exists group_publish_first on private.group_messages;
create trigger group_publish_first before insert on private.group_messages
for each row execute function private.group_publish_first();

-- Unchanged from 20261205140610_people_activity_and_group_moderation.sql
-- except that a message already showing but not yet checked also qualifies.
create or replace function private.group_auto_candidate(p_post uuid,p_actor uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('body',m.body)
  from private.group_messages m where m.id=p_post and m.sender=p_actor
    and (m.pending or m.published_at is not null) and not m.removed and m.reviewed_at is null
    and not exists(select 1 from private.suspensions s where s.user_id=m.sender)
    and public.ai_community_permission_for(m.sender);
$$;

-- The next four are unchanged from 20261208120000_group_check_speed.sql except
-- that an approval keeps the time the message first showed, a hold hides it
-- again, and the re-check also looks at messages showing but not yet checked.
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
    update private.group_messages set pending=false,published_at=coalesce(published_at,clock_timestamp()),reviewed_at=clock_timestamp() where id=p_post;
    if h is not null then
      insert into private.group_known_texts(hash) values(h) on conflict(hash) do update set approved_at=now();
    end if;
    return 'approved';
  end if;
  -- A message that was already showing is taken back out of the group and
  -- waits for a moderator, like any other held message.
  update private.group_messages set pending=true,published_at=null,reviewed_at=clock_timestamp(),screening_flags=p_flags where id=p_post;
  if h is not null then delete from private.group_known_texts where hash=h; end if;
  return 'held';
end;
$$;

create or replace function private.group_check_begin(p_post uuid,p_actor uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare c jsonb; h bytea;
begin
  perform 1 from private.group_messages where id=p_post for update;
  c:=private.group_auto_candidate(p_post,p_actor);
  if c is null then return jsonb_build_object('publication','unchanged'); end if;
  h:=private.group_text_hash(c->>'body');
  if h is not null and exists(select 1 from private.group_known_texts where hash=h and approved_at>now()-interval '30 days') then
    update private.group_messages set pending=false,published_at=coalesce(published_at,clock_timestamp()),reviewed_at=clock_timestamp() where id=p_post;
    delete from private.group_check_attempts where message_id=p_post;
    return jsonb_build_object('publication','approved','known',true);
  end if;
  if not public.reserve_ai_request(p_actor,'group_message') then
    return jsonb_build_object('publication','pending','reason','rate_limited');
  end if;
  return jsonb_build_object('body',c->>'body');
end;
$$;

create or replace function private.group_sweep_claim(p_ticket uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare picked jsonb;
begin
  delete from private.group_sweep_tickets where id=p_ticket and expires_at>now();
  if not found then return '[]'::jsonb; end if;
  with due as (
    select m.id,m.sender from private.group_messages m
    left join private.group_check_attempts a on a.message_id=m.id
    where (m.pending or m.published_at is not null) and not m.removed and m.reviewed_at is null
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

create or replace function private.dispatch_group_checks() returns void
language plpgsql security definer set search_path='' as $$
declare ticket uuid;
begin
  delete from private.group_sweep_tickets where expires_at<now();
  if not exists(
    select 1 from private.group_messages m
    left join private.group_check_attempts a on a.message_id=m.id
    where (m.pending or m.published_at is not null) and not m.removed and m.reviewed_at is null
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
