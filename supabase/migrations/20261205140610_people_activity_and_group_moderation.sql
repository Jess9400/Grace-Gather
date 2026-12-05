-- Keep previously visible messages visible. New messages wait for the same
-- consent-based screening used for discussion comments, or a staff decision.
alter table private.group_messages
  add column pending boolean not null default false,
  add column published_at timestamptz,
  add column reviewed_at timestamptz,
  add column reviewed_by uuid references auth.users(id) on delete set null,
  add column screening_flags text[] not null default '{}';
alter table private.group_messages alter column pending set default true;

create index group_pending_review on private.group_messages (created_at, id)
  where pending and not removed;
create table private.group_message_reads (
  user_id uuid not null references auth.users(id) on delete cascade,
  message_id uuid not null references private.group_messages(id) on delete cascade,
  primary key (user_id, message_id)
);
alter table private.group_message_reads enable row level security;
revoke all on private.group_message_reads from public, anon, authenticated;
create index group_message_reads_message on private.group_message_reads(message_id);

-- The caller must have access to the room separately. This is shared by chat
-- history, unread counts and receipts so hidden messages cannot add badges.
create function private.group_message_visible(m private.group_messages, p_user uuid, p_report_limit integer default 2, p_hide_reported boolean default true)
returns boolean language sql stable set search_path='' as $$
  select not m.removed and (m.sender=p_user or (
    not m.pending
    and not exists(select 1 from private.suspensions s where s.user_id=m.sender)
    and not exists(select 1 from private.friend_blocks b
      where (b.actor=p_user and b.target=m.sender) or (b.actor=m.sender and b.target=p_user))
    and not exists(select 1 from public.blocks b
      where (b.user_id=p_user and b.blocked_user_id=m.sender) or (b.user_id=m.sender and b.blocked_user_id=p_user))
    and (not p_hide_reported or not exists(select 1 from private.group_reports r where r.message_id=m.id and r.reporter=p_user))
    and (select count(*) from private.group_reports r where r.message_id=m.id and not r.resolved)<p_report_limit));
$$;
revoke all on function private.group_message_visible(private.group_messages,uuid,integer,boolean) from public, anon, authenticated;

create function private.people_activity() returns jsonb
language sql stable security definer set search_path='' as $$
  with unread_comments as materialized (
    select target, source, created_at from private.activity_notices
    where recipient=auth.uid() and not is_read and kind='discussion_reply'
  ), discussion_threads as (
    select p.id, p.title, count(*) as count, max(n.created_at) as latest
    from unread_comments n
    join public.community_posts p on p.id=n.target::uuid and p.status='approved'
    join public.community_posts reply on reply.id=n.source::uuid and reply.parent=p.id and reply.status='approved'
    where private.can_participate() and private.community_readable(p.id) and private.community_readable(reply.id)
    group by p.id, p.title
  )
  select jsonb_build_object(
    'group', (select count(*) from private.week_members me
      join private.week_groups g on g.id=me.group_id and g.status='open' and g.ends_at>now()
      join private.group_messages m on m.chat_id=g.chat_id and m.sender<>me.user_id
       and m.published_at is not null and m.published_at>=me.joined_at
      where me.user_id=auth.uid() and private.can_participate()
        and private.group_message_visible(m,me.user_id)
        and not exists(select 1 from private.group_message_reads r where r.user_id=me.user_id and r.message_id=m.id)),
    'comments', coalesce((select sum(count) from discussion_threads),0),
    'discussions', coalesce((select jsonb_agg(to_jsonb(t)-'latest' order by latest desc)
      from (select * from discussion_threads order by latest desc limit 100) t),'[]'::jsonb),
    'groupReview', case when private.community_moderator() then
      (select count(*) from private.group_messages where pending and not removed) else 0 end);
$$;

create function private.people_mark_read(p_kind text,p_ids uuid[],p_topic uuid) returns integer
language plpgsql security definer set search_path='' as $$
declare u uuid := auth.uid(); changed integer;
begin
  if u is null or not private.can_participate() or coalesce(cardinality(p_ids),0) not between 1 and 500 then return 0; end if;
  if p_kind='discussion' then
    update private.activity_notices n set is_read=true
    from public.community_posts reply
    where n.recipient=u and not n.is_read and n.kind='discussion_reply' and n.target=p_topic::text
      and reply.parent=p_topic and reply.id=any(p_ids) and n.source=reply.id::text
      and reply.status='approved' and private.community_readable(reply.id);
  elsif p_kind='group' then
    insert into private.group_message_reads(user_id,message_id)
    select u,m.id from private.week_members me
    join private.week_groups g on g.id=me.group_id and g.status='open'
    join private.group_messages m on m.chat_id=g.chat_id
    where me.user_id=u and m.id=any(p_ids) and m.sender<>u and m.published_at>=me.joined_at
      and private.group_message_visible(m,u)
    on conflict do nothing;
  else
    return 0;
  end if;
  get diagnostics changed=row_count;
  return changed;
end;
$$;
create function public.people_activity() returns jsonb
language sql stable security invoker set search_path='' as $$ select private.people_activity() $$;
create function public.people_mark_read(p_kind text,p_ids uuid[],p_topic uuid) returns integer
language sql security invoker set search_path='' as $$ select private.people_mark_read(p_kind,p_ids,p_topic) $$;
revoke all on function private.people_activity(), private.people_mark_read(text,uuid[],uuid),
  public.people_activity(), public.people_mark_read(text,uuid[],uuid) from public, anon;
grant execute on function private.people_activity(), private.people_mark_read(text,uuid[],uuid),
  public.people_activity(), public.people_mark_read(text,uuid[],uuid) to authenticated;

-- Only the author may request the initial screen. No other messages, profile
-- details, room membership or names are supplied to the AI service.
create function private.group_auto_candidate(p_post uuid,p_actor uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('body',m.body)
  from private.group_messages m where m.id=p_post and m.sender=p_actor
    and m.pending and not m.removed and m.reviewed_at is null
    and not exists(select 1 from private.suspensions s where s.user_id=m.sender)
    and public.ai_community_permission_for(m.sender);
$$;
create function private.group_auto_result(p_post uuid,p_actor uuid,p_publish boolean,p_flags text[]) returns text
language plpgsql security definer set search_path='' as $$
begin
  if p_publish is null or p_flags is null or not p_flags <@
    array['abuse','threat','hate','sexual_exploitation','privacy','spam','self_harm','needs_context','scam','harmful_advice']::text[]
    then raise exception 'invalid_screening'; end if;
  perform 1 from private.group_messages where id=p_post for update;
  if private.group_auto_candidate(p_post,p_actor) is null then return 'unchanged'; end if;
  if p_publish and cardinality(p_flags)=0 then
    update private.group_messages set pending=false,published_at=clock_timestamp(),reviewed_at=clock_timestamp() where id=p_post;
    return 'approved';
  end if;
  update private.group_messages set reviewed_at=clock_timestamp(),screening_flags=p_flags where id=p_post;
  return 'held';
end;
$$;
create function public.group_auto_candidate(p_post uuid,p_actor uuid) returns jsonb
language sql stable security invoker set search_path='' as $$ select private.group_auto_candidate(p_post,p_actor) $$;
create function public.group_auto_result(p_post uuid,p_actor uuid,p_publish boolean,p_flags text[]) returns text
language sql security invoker set search_path='' as $$ select private.group_auto_result(p_post,p_actor,p_publish,p_flags) $$;
revoke all on function private.group_auto_candidate(uuid,uuid), private.group_auto_result(uuid,uuid,boolean,text[]),
  public.group_auto_candidate(uuid,uuid), public.group_auto_result(uuid,uuid,boolean,text[]) from public, anon, authenticated;
grant execute on function private.group_auto_candidate(uuid,uuid), private.group_auto_result(uuid,uuid,boolean,text[]),
  public.group_auto_candidate(uuid,uuid), public.group_auto_result(uuid,uuid,boolean,text[]) to service_role;

create or replace function private.week_together(p_action text,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 u uuid := auth.uid(); my_name text; mine private.week_members; g private.week_groups;
 v_lang text; v_topic text; today date := (now() at time zone 'UTC')::date; target_id uuid; v_body text; new_message_id uuid;
begin
 if u is null or not private.can_participate() or not exists(select 1 from auth.users where id=u and (email_confirmed_at is not null or phone_confirmed_at is not null)) then
  raise exception 'sign_in_required';
 end if;
 if octet_length(p_data::text)>6000 then raise exception 'invalid_input'; end if;
 perform private.week_tick();
 select name into my_name from private.friend_directory where user_id=u;
 select * into mine from private.week_members where user_id=u;
 if mine.group_id is not null then select * into g from private.week_groups where id=mine.group_id; end if;

 if p_action='state' then
  v_lang := p_data->>'language';
  return jsonb_build_object(
   'adult',exists(select 1 from private.week_adults where user_id=u),
   'name',my_name,
   -- How many people are waiting for each topic in this language.
   'forming',coalesce((select jsonb_object_agg(w.topic,jsonb_build_object('startsOn',w.starts_on,
     'count',(select count(*) from private.week_members x where x.group_id=w.id)))
    from private.week_groups w where w.status='forming' and w.language=v_lang),'{}'::jsonb),
   'nextMonday',private.week_monday(today),
   'mine',case when g.id is null then null else jsonb_build_object(
    'topic',g.topic,'language',g.language,'status',g.status,'startsOn',g.starts_on,'endsAt',g.ends_at,'week',g.week,
    'ended',g.status='open' and g.ends_at<=now(),
    'count',(select count(*) from private.week_members x where x.group_id=g.id),
    'stay',mine.stay,
    -- When someone else last wrote, so the app can say there are new answers.
    'latestAt',(select max(coalesce(m.published_at,m.created_at)) from private.group_messages m
     where m.chat_id=g.chat_id and m.sender<>u and private.group_message_visible(m,u)),
    'staying',(select count(*) from private.week_members x where x.group_id=g.id and x.stay)) end);

 elsif p_action='adult' then
  insert into private.week_adults(user_id) values(u) on conflict do nothing;
  return '{}'::jsonb;

 elsif p_action='join' then
  v_topic := p_data->>'topic'; v_lang := p_data->>'language';
  if v_topic is null or v_topic !~ '^[a-z0-9-]{2,40}$' or v_lang is null or v_lang not in('en','pt','es','ru') then raise exception 'invalid_input'; end if;
  if not exists(select 1 from private.week_adults where user_id=u) then raise exception 'adult_required'; end if;
  if my_name is null then raise exception 'name_required'; end if;
  if g.id is not null then
   -- A finished week does not hold anyone back from the next one.
   if g.status='open' and g.ends_at<=now() then delete from private.week_members where user_id=u;
   else raise exception 'already_in'; end if;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('week-join:'||v_topic||':'||v_lang,0));
  -- A group in its first two days with a free place takes late joiners.
  select w.* into g from private.week_groups w
   where w.status='open' and w.week=1 and w.topic=v_topic and w.language=v_lang and w.starts_on>=today-1
    and (select count(*) from private.week_members x where x.group_id=w.id)<8
   order by (select count(*) from private.week_members x where x.group_id=w.id),w.created_at limit 1;
  if g.id is null then
   select * into g from private.week_groups w where w.status='forming' and w.topic=v_topic and w.language=v_lang;
   if g.id is null then
    insert into private.week_groups(topic,language,starts_on) values(v_topic,v_lang,private.week_monday(today)) returning * into g;
   end if;
  end if;
  insert into private.week_members(group_id,user_id) values(g.id,u);
  return '{}'::jsonb;
 end if;

 if g.id is null then raise exception 'not_in_group'; end if;

 if p_action='leave' then
  delete from private.week_members where user_id=u;
  -- An empty waiting list is removed; an open room goes when its last member leaves.
  if not exists(select 1 from private.week_members where group_id=g.id) then
   if g.chat_id is not null then delete from private.group_chats where id=g.chat_id;
   else delete from private.week_groups where id=g.id; end if;
  end if;
  return '{}'::jsonb;

 elsif p_action='members' then
  return coalesce((select jsonb_agg(x order by x.joined_at,x.key) from (
   select private.week_member_key(g.id,m.user_id) as key,coalesce(d.name,'') as name,m.user_id=u as mine,m.joined_at,
    (select case when l.status='accepted' then 'friends' when l.status='pending' and l.sender=u then 'sent'
      when l.status='pending' then 'incoming' else null end
     from private.friend_links l where least(l.sender,l.recipient)=least(u,m.user_id) and greatest(l.sender,l.recipient)=greatest(u,m.user_id)) as friend
   from private.week_members m left join private.friend_directory d on d.user_id=m.user_id
   where m.group_id=g.id
    and (m.user_id=u or (not exists(select 1 from private.suspensions s where s.user_id=m.user_id)
     and not exists(select 1 from private.friend_blocks b where (b.actor=u and b.target=m.user_id) or (b.actor=m.user_id and b.target=u))))) x),'[]'::jsonb);

 elsif p_action='befriend' then
  -- The ordinary friend request, between two people in the same group. The
  -- other person still has to accept; crossed requests never auto-accept.
  select m.user_id into target_id from private.week_members m
   where m.group_id=g.id and m.user_id<>u and private.week_member_key(g.id,m.user_id)=p_data->>'member';
  if target_id is null then raise exception 'invalid_target'; end if;
  perform pg_advisory_xact_lock(hashtextextended(least(u,target_id)::text||greatest(u,target_id)::text,0));
  perform pg_advisory_xact_lock(hashtextextended(u::text,1));
  if my_name is null or not exists(select 1 from private.friend_directory where user_id=target_id)
   or exists(select 1 from private.suspensions where user_id=target_id)
   or exists(select 1 from private.friend_blocks where (actor=u and target=target_id) or (actor=target_id and target=u)) then raise exception 'unavailable'; end if;
  if (select count(*) from private.friend_links where sender=u and updated_at>now()-interval '1 day')>=20 then raise exception 'rate_limited'; end if;
  insert into private.friend_links(sender,recipient) values(u,target_id) on conflict do nothing;
  update private.friend_links set sender=u,recipient=target_id,status='pending',updated_at=now()
   where least(sender,recipient)=least(u,target_id) and greatest(sender,recipient)=greatest(u,target_id)
   and status='declined' and updated_at<now()-interval '7 days';
  return '{}'::jsonb;

 elsif p_action='stay' then
  if g.status<>'open' or g.settled then raise exception 'unavailable'; end if;
  update private.week_members set stay=coalesce((p_data->>'stay')::boolean,false) where user_id=u;
  return '{}'::jsonb;
 end if;

 if g.status<>'open' or g.chat_id is null then raise exception 'not_open'; end if;

 if p_action='messages' then
  return coalesce((select jsonb_agg(x order by x.created_at,x.id) from (
   select m.id,m.body,coalesce(d.name,'') as name,m.sender=u as mine,m.created_at,m.pending,private.week_member_key(g.id,m.sender) as key
   from private.group_messages m left join private.friend_directory d on d.user_id=m.sender
   where m.chat_id=g.chat_id and private.group_message_visible(m,u)
    and (p_data->>'before' is null or (m.created_at,m.id)<((p_data->>'before')::timestamptz,(p_data->>'beforeId')::uuid))
   order by m.created_at desc,m.id desc limit 500) x),'[]'::jsonb);

 elsif p_action in ('send','send_for_review') then
  if g.ends_at<=now() then raise exception 'ended'; end if;
  if my_name is null then raise exception 'name_required'; end if;
  v_body := trim(p_data->>'body');
  if v_body is null or char_length(v_body) not between 1 and 1000 then raise exception 'invalid_input'; end if;
  -- Words only: no links in a room of people who have just met.
  if v_body ~* '(https?://|www\.|\m[a-z0-9-]+\.(com|net|org|io|me|co|ly|app|link|xyz|ru|br)\M)' then raise exception 'no_links'; end if;
  perform pg_advisory_xact_lock(hashtextextended(u::text,3));
  if (select count(*) from private.group_messages where sender=u and created_at>now()-interval '1 minute')>=5
   or (select count(*) from private.group_messages where sender=u and created_at>now()-interval '1 hour')>=60 then raise exception 'rate_limited'; end if;
  insert into private.group_messages(chat_id,sender,body) values(g.chat_id,u,v_body) returning id into new_message_id;
  return jsonb_build_object('id',new_message_id);
 end if;
 raise exception 'invalid_action';
end $$;

create or replace function private.group_chat_command(p_action text,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 u uuid := auth.uid(); chat private.group_chats; msg private.group_messages; my_name text; new_message_id uuid;
begin
 if u is null or not private.can_participate() or not exists(select 1 from auth.users where id=u and (email_confirmed_at is not null or phone_confirmed_at is not null)) then
  raise exception 'sign_in_required';
 end if;
 if octet_length(p_data::text)>6000 then raise exception 'invalid_input'; end if;
 -- Members write under the public name they chose for friends; never a profile or email.
 select name into my_name from private.friend_directory where user_id=u;
 if p_action='list' then
  return jsonb_build_object('me',case when my_name is null then null else jsonb_build_object('name',my_name) end,
   'chats',coalesce((select jsonb_agg(to_jsonb(x)-'position' order by x.position,x.slug) from (
    select c.id,c.slug,c.title,c.description,c.position,
     (select max(m.created_at) from private.group_messages m where m.chat_id=c.id and private.group_message_visible(m,u,3,false)) as latest_at
    from private.group_chats c where c.open) x),'[]'::jsonb));
 elsif p_action='name' then
  -- Sets the public name only; being findable in friend search stays as it was (off by default).
  insert into private.friend_directory(user_id,name,discoverable) values(u,trim(p_data->>'name'),false)
  on conflict(user_id) do update set name=excluded.name;
  return '{}'::jsonb;
 elsif p_action='pending_reviews' then
  if not private.community_moderator() then raise exception 'forbidden'; end if;
  return coalesce((select jsonb_agg(x) from (
   select m.id,m.body,m.created_at,m.screening_flags
   from private.group_messages m where m.pending and not m.removed
   order by case when m.screening_flags && array['self_harm','threat','sexual_exploitation','harmful_advice'] then 0 else 1 end,
    m.created_at,m.id limit 100) x),'[]'::jsonb);
 elsif p_action='review_message' then
  if not private.community_moderator() then raise exception 'forbidden'; end if;
  if p_data->>'approve' is null then raise exception 'invalid_input'; end if;
  update private.group_messages set pending=false,removed=not (p_data->>'approve')::boolean,
    published_at=case when (p_data->>'approve')::boolean then clock_timestamp() end,
    reviewed_at=clock_timestamp(),reviewed_by=u
  where id=(p_data->>'id')::uuid and pending and not removed;
  if not found then raise exception 'already_reviewed'; end if;
  return '{}'::jsonb;
 elsif p_action='reports' then
  if not private.is_staff() then raise exception 'forbidden'; end if;
  return coalesce((select jsonb_agg(x) from (
   select r.id,r.reason,m.body,coalesce(d.name,'') as name,r.created_at
   from private.group_reports r join private.group_messages m on m.id=r.message_id
   left join private.friend_directory d on d.user_id=m.sender
   where not r.resolved and not m.removed order by r.created_at limit 100) x),'[]'::jsonb);
 elsif p_action='resolve_report' then
  if not private.is_staff() then raise exception 'forbidden'; end if;
  select m.* into msg from private.group_messages m join private.group_reports r on r.message_id=m.id where r.id=(p_data->>'id')::uuid;
  if msg.id is null then raise exception 'forbidden'; end if;
  if coalesce((p_data->>'remove')::boolean,false) then
   update private.group_messages set removed=true where id=msg.id;
  end if;
  -- One decision settles every report of the same message.
  update private.group_reports set resolved=true where message_id=msg.id;
  return '{}'::jsonb;
 elsif p_action in('report','block') then
  select * into msg from private.group_messages where id=(p_data->>'message')::uuid and not removed and not pending and sender<>u
   and exists(select 1 from private.group_chats c where c.id=chat_id and (c.open or exists(
     select 1 from private.week_groups g join private.week_members w on w.group_id=g.id
     where g.chat_id=c.id and w.user_id=u)));
  if msg.id is null then raise exception 'forbidden'; end if;
  if p_action='report' then
   insert into private.group_reports(message_id,reporter,reason) values(msg.id,u,trim(p_data->>'reason')) on conflict(message_id,reporter) do nothing;
  else
   -- The same block as in friend chats: it also ends any friendship or request.
   perform pg_advisory_xact_lock(hashtextextended(least(u,msg.sender)::text||greatest(u,msg.sender)::text,0));
   insert into private.friend_blocks values(u,msg.sender) on conflict do nothing;
   update private.friend_links set status='declined',updated_at=now() where least(sender,recipient)=least(u,msg.sender) and greatest(sender,recipient)=greatest(u,msg.sender);
  end if;
  return '{}'::jsonb;
 end if;
 select * into chat from private.group_chats where id=(p_data->>'chat')::uuid and open;
 if chat.id is null then raise exception 'unavailable'; end if;
 if p_action='messages' then
  return coalesce((select jsonb_agg(x order by x.created_at,x.id) from (
   select m.id,m.body,coalesce(d.name,'') as name,m.sender=u as mine,m.created_at,m.pending
   from private.group_messages m left join private.friend_directory d on d.user_id=m.sender
   where m.chat_id=chat.id and private.group_message_visible(m,u,3,false)
    and (p_data->>'before' is null or (m.created_at,m.id)<((p_data->>'before')::timestamptz,(p_data->>'beforeId')::uuid))
   order by m.created_at desc,m.id desc limit 50) x),'[]'::jsonb);
 elsif p_action='send' then
  if my_name is null then raise exception 'name_required'; end if;
  perform pg_advisory_xact_lock(hashtextextended(u::text,3));
  if (select count(*) from private.group_messages where sender=u and created_at>now()-interval '1 minute')>=5
   or (select count(*) from private.group_messages where sender=u and created_at>now()-interval '1 hour')>=60 then raise exception 'rate_limited'; end if;
  insert into private.group_messages(chat_id,sender,body) values(chat.id,u,trim(p_data->>'body')) returning id into new_message_id;
  return jsonb_build_object('id',new_message_id);
 end if;
 raise exception 'invalid_action';
end $$;

-- Old app builds still open Notifications. Updated builds use the public
-- discussion ID to open Comments directly from the same generic push.
create or replace function private.dispatch_member_pushes() returns void language plpgsql security definer set search_path='' as $$
declare j private.member_push_queue; r record; payload jsonb; ticket jsonb; expo_key text; headers jsonb; lang text; message text; destination jsonb; item_key text;
begin
 delete from private.member_push_queue where created_at<now()-interval '30 days' and state in ('sent','cancelled','failed');
 select decrypted_secret into expo_key from vault.decrypted_secrets where name='expo_push_access_token' limit 1;
 headers:=jsonb_build_object('Content-Type','application/json');
 if expo_key is not null and expo_key<>'' then headers:=headers||jsonb_build_object('Authorization','Bearer '||expo_key); end if;
 for j in select * from private.member_push_queue where state='sending' for update skip locked limit 100 loop
  select status_code,content,timed_out,error_msg into r from net._http_response where id=j.request_id;
  if found then
   if r.status_code=200 and not r.timed_out and r.error_msg is null then
    begin payload:=r.content::jsonb; ticket:=payload->'data'; exception when others then ticket:=null; end;
    if ticket->>'status'='ok' and ticket->>'id' is not null then
     update private.member_push_queue set state='ticketed',ticket_id=ticket->>'id',due_at=now()+interval '15 minutes' where id=j.id;
    elsif ticket->'details'->>'error'='DeviceNotRegistered' then
     delete from private.member_push_devices where user_id=j.user_id and token=j.token;
    else update private.member_push_queue set state=case when attempts<3 then 'retry' else 'failed' end,due_at=now()+interval '2 minutes' where id=j.id; end if;
   else update private.member_push_queue set state=case when attempts<3 then 'retry' else 'failed' end,due_at=now()+interval '2 minutes' where id=j.id; end if;
  elsif j.due_at<now()-interval '5 minutes' then
   update private.member_push_queue set state=case when attempts<3 then 'retry' else 'failed' end,due_at=now()+interval '2 minutes' where id=j.id;
  end if;
 end loop;
 for j in select * from private.member_push_queue where state='ticketed' and due_at<=now() for update skip locked limit 100 loop
  if j.receipt_request_id is null then
   update private.member_push_queue set receipt_request_id=net.http_post(
    url:='https://exp.host/--/api/v2/push/getReceipts',headers:=headers,
    body:=jsonb_build_object('ids',jsonb_build_array(j.ticket_id))
   ),due_at=now()+interval '1 minute' where id=j.id;
  else
   select status_code,content,timed_out,error_msg into r from net._http_response where id=j.receipt_request_id;
   if found and r.status_code=200 and not r.timed_out and r.error_msg is null then
    begin payload:=r.content::jsonb; ticket:=payload->'data'->j.ticket_id; exception when others then ticket:=null; end;
    if ticket->>'status'='ok' then update private.member_push_queue set state='sent' where id=j.id;
    elsif ticket->'details'->>'error'='DeviceNotRegistered' then delete from private.member_push_devices where user_id=j.user_id and token=j.token;
    elsif ticket->>'status'='error' then update private.member_push_queue set state='failed' where id=j.id;
    elsif j.created_at<now()-interval '23 hours' then update private.member_push_queue set state='failed' where id=j.id;
    else update private.member_push_queue set receipt_request_id=null,due_at=now()+interval '5 minutes' where id=j.id; end if;
   elsif j.created_at<now()-interval '23 hours' then update private.member_push_queue set state='failed' where id=j.id;
   else update private.member_push_queue set receipt_request_id=null,due_at=now()+interval '5 minutes' where id=j.id; end if;
  end if;
 end loop;
 for j in select * from private.member_push_queue where state in ('pending','retry') and due_at<=now() order by due_at for update skip locked limit 50 loop
  if not private.member_push_still_relevant(j.user_id,j.kind,j.source_id) then
   update private.member_push_queue set state='cancelled' where id=j.id; continue;
  end if;
  select language into lang from private.member_push_devices where user_id=j.user_id and token=j.token;
  if lang is null then update private.member_push_queue set state='cancelled' where id=j.id; continue; end if;
  message:=case lang when 'pt' then 'Você tem uma nova atividade no Grace & Gather.'
   when 'es' then 'Tienes nueva actividad en Grace & Gather.'
   when 'ru' then 'В Grace & Gather есть новое событие.'
   else 'You have new activity in Grace & Gather.' end;
  destination:=jsonb_build_object('screen',case when j.kind='friendship' then 'friends' else 'notifications' end);
  if j.kind='testimony_comment' then
   select item_id into item_key from public.comments where id=j.source_id;
   destination:=jsonb_build_object('screen','story','id',item_key);
  elsif j.kind='activity' then
   select target into item_key from private.activity_notices
   where id=j.source_id and recipient=j.user_id and kind='discussion_reply';
   if item_key is not null then destination:=destination||jsonb_build_object('discussion',item_key); end if;
  end if;
  begin
   update private.member_push_queue set state='sending',attempts=attempts+1,due_at=now(),request_id=net.http_post(
    url:='https://exp.host/--/api/v2/push/send',headers:=headers,
    body:=jsonb_build_object('to',j.token,'title','Grace & Gather','body',message,'sound','default','data',destination)
   ) where id=j.id;
  exception when others then
   update private.member_push_queue set attempts=attempts+1,state=case when attempts+1<3 then 'retry' else 'failed' end,due_at=now()+interval '2 minutes' where id=j.id;
  end;
 end loop;
end; $$;
