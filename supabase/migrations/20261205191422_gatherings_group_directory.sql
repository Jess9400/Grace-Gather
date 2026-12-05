-- Show topic availability across private rooms without exposing membership
-- or conversation identifiers. The existing join checks and locks still
-- decide where each member can join. Older requests can omit the stage.
create or replace function private.week_together(p_action text,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 u uuid := auth.uid(); my_name text; mine private.week_members; g private.week_groups;
 v_lang text; v_topic text; stage text := p_data->>'stage'; today date := (now() at time zone 'UTC')::date; target_id uuid; v_body text; new_message_id uuid;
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
   'live',coalesce((select jsonb_object_agg(room.topic,jsonb_build_object(
       'startsOn',room.starts_on,'endsAt',room.ends_at,'joinable',room.joinable))
     from (
       select distinct on (w.topic) w.topic,w.starts_on,w.ends_at,
         (w.week=1 and w.starts_on>=today-1 and members.count<8) as joinable
       from private.week_groups w
       cross join lateral (select count(*) from private.week_members x where x.group_id=w.id) members
       where w.status='open' and w.language=v_lang and w.ends_at>now()
       order by w.topic,joinable desc,w.ends_at desc,w.id
     ) room),'{}'::jsonb),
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
  if stage is not null and stage not in ('live','upcoming') then raise exception 'invalid_input'; end if;
  if not exists(select 1 from private.week_adults where user_id=u) then raise exception 'adult_required'; end if;
  if my_name is null then raise exception 'name_required'; end if;
  if g.id is not null then
   -- A finished week does not hold anyone back from the next one.
   if g.status='open' and g.ends_at<=now() then delete from private.week_members where user_id=u;
   else raise exception 'already_in'; end if;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('week-join:'||v_topic||':'||v_lang,0));
  -- A live listing joins only an open room with room left. An upcoming
  -- listing joins the waiting list even when another room is already open.
  g := null;
  if stage is distinct from 'upcoming' then
   select w.* into g from private.week_groups w
    where w.status='open' and w.week=1 and w.topic=v_topic and w.language=v_lang
      and w.ends_at>now() and w.starts_on>=today-1
      and (select count(*) from private.week_members x where x.group_id=w.id)<8
    order by (select count(*) from private.week_members x where x.group_id=w.id),w.created_at limit 1;
  end if;
  if g.id is null then
   if stage='live' then raise exception 'group_closed'; end if;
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
