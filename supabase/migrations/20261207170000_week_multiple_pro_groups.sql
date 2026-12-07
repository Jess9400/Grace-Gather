-- Keep the per-room membership key and lift the account-wide unique constraint.
alter table private.week_members drop constraint week_members_user_id_key;
create index week_members_by_user on private.week_members(user_id,joined_at,group_id);

-- A suggestion from an older app should not automatically put its author in
-- a second room that the installed app has no way to open.
alter table private.week_topics add column allow_multiple_groups boolean not null default false;

create or replace function private.week_tick() returns void
language plpgsql security definer set search_path='' as $$
declare
 g private.week_groups; today date := (now() at time zone 'UTC')::date;
 n int; k int; yes_count int; i int; room uuid; new_group uuid; extra uuid[]; member record;
begin
 perform pg_advisory_xact_lock(hashtextextended('week-together',0));
 -- A suggested group that has not reached 4 people a week after it was
 -- approved closes. The people waiting are told, and its topic leaves the list.
 for g in select w.* from private.week_groups w join private.week_topics t on t.key=w.topic
  where w.status='forming' and t.status='approved' and w.created_at<now()-interval '7 days'
   and (select count(*) from private.week_members x where x.group_id=w.id)<4 for update of w loop
  begin
   perform private.queue_member_push(m.user_id,'group_closed',t.id)
    from private.week_members m join private.week_topics t on t.key=g.topic where m.group_id=g.id;
  exception when others then raise warning 'Group closing alert could not be queued';
  end;
  update private.week_topics set status='closed' where key=g.topic;
  delete from private.week_groups where id=g.id;
 end loop;
 -- Three days after a group ends, its messages are deleted with it.
 delete from private.group_chats c using private.week_groups w
  where w.chat_id=c.id and w.status='open' and w.ends_at < now()-interval '3 days';
 -- When a week ends: the group keeps meeting if at least 4 people said yes
 -- (the same number it takes to open one), for those who said yes.
 for g in select * from private.week_groups where status='open' and not settled and ends_at<=now()
  order by ends_at,id for update loop
  select count(*) into yes_count from private.week_members
  where group_id=g.id and stay and private.week_has_participation(user_id,g.id);
  if yes_count>=4 then
   delete from private.week_members where group_id=g.id
    and (stay is distinct from true or not private.week_has_participation(user_id,g.id));
   perform private.week_consume_participation(m.user_id,g.id)
    from private.week_members m where m.group_id=g.id;
   update private.week_members set stay=null where group_id=g.id;
   update private.week_groups set ends_at=ends_at+interval '7 days',starts_on=starts_on+7,week=week+1 where id=g.id;
  else
   update private.week_groups set settled=true where id=g.id;
  end if;
 end loop;
 -- A waiting group opens as soon as 4 people are in it, whatever the day, in
 -- rooms of at most 8. Until then it simply waits; nobody loses their place.
 for g in select * from private.week_groups where status='forming' order by created_at,id for update loop
  -- A person may have joined while rollout was disabled or while they had Pro.
  -- Check again before counting the members who can actually open this group.
  delete from private.week_members m where m.group_id=g.id
   and not private.week_has_participation(m.user_id,g.id);
  select count(*) into n from private.week_members where group_id=g.id;
  if n<4 then continue; end if;
  k := ceil(n/8.0)::int;
  extra := array[]::uuid[];
  for i in 1..k loop
   insert into private.group_chats(slug,title,description,position,open)
    values('week-'||substr(replace(gen_random_uuid()::text,'-',''),1,24),jsonb_build_object('en','A week together'),jsonb_build_object('en',g.topic),0,false)
    returning id into room;
   if i=1 then
    update private.week_groups set status='open',chat_id=room,starts_on=today,
     ends_at=now()+interval '7 days' where id=g.id;
   else
    insert into private.week_groups(topic,language,starts_on,status,chat_id,ends_at)
     values(g.topic,g.language,today,'open',room,now()+interval '7 days')
     returning id into new_group;
    extra := extra||new_group;
   end if;
  end loop;
  -- Deal people into the rooms in the order they joined, so rooms are even.
  if k>1 then
   i := 0;
   for member in select user_id from private.week_members where group_id=g.id order by joined_at,user_id loop
    if i % k > 0 then
     update private.week_members set group_id=extra[i % k] where group_id=g.id and user_id=member.user_id;
    end if;
    i := i+1;
   end loop;
  end if;
  -- Charge only the rooms that actually opened, using each member's final room
  -- in case a large waiting list was split. Renewing a room does not run here.
  perform private.week_consume_participation(m.user_id,m.group_id)
   from private.week_members m where m.group_id=g.id or m.group_id=any(extra);
  -- Tell the people who were waiting that their group has opened. The person
  -- whose joining opened it is in the app already. A failed alert never
  -- stops a group from opening.
  begin
   perform private.queue_member_push(m.user_id,'group',m.group_id)
    from private.week_members m
    where (m.group_id=g.id or m.group_id=any(extra)) and m.user_id is distinct from auth.uid();
  exception when others then raise warning 'Group opening alert could not be queued';
  end;
 end loop;
end $$;

create or replace function private.week_together(p_action text,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 u uuid := auth.uid(); my_name text; g private.week_groups;
 requested_group uuid; joined_group uuid; memberships jsonb; group_count integer;
 multiple_groups boolean; room_selection boolean;
 v_lang text; v_topic text; stage text := p_data->>'stage'; today date := (now() at time zone 'UTC')::date; target_id uuid; v_body text; new_message_id uuid;
begin
 if u is null or not private.can_participate() or not exists(select 1 from auth.users where id=u and (email_confirmed_at is not null or phone_confirmed_at is not null)) then
  raise exception 'sign_in_required';
 end if;
 if octet_length(p_data::text)>6000 then raise exception 'invalid_input'; end if;
 perform private.week_tick();
 select name into my_name from private.friend_directory where user_id=u;
 requested_group := nullif(p_data->>'groupId','')::uuid;
 multiple_groups := private.has_pro(u);
 select w.* into g from private.week_members m join private.week_groups w on w.id=m.group_id
  where m.user_id=u and (requested_group is null or w.id=requested_group)
  order by (w.status='open' and w.ends_at<=now()),m.joined_at,w.id limit 1;

 if p_action='state' then
  v_lang := p_data->>'language';
  select coalesce(jsonb_agg(
   jsonb_build_object(
    'id',w.id,'topic',w.topic,'language',w.language,'status',w.status,
    'startsOn',w.starts_on,'endsAt',w.ends_at,'week',w.week,
    'ended',w.status='open' and w.ends_at<=now(),
    'count',(select count(*) from private.week_members x where x.group_id=w.id),
    'stay',m.stay,
    'latestAt',(select max(coalesce(msg.published_at,msg.created_at)) from private.group_messages msg
     where msg.chat_id=w.chat_id and msg.sender<>u and private.group_message_visible(msg,u)),
    'staying',(select count(*) from private.week_members x where x.group_id=w.id and x.stay)
   ) order by (w.status='open' and w.ends_at<=now()),m.joined_at,w.id
  ),'[]'::jsonb) into memberships
  from private.week_members m join private.week_groups w on w.id=m.group_id where m.user_id=u;
  return jsonb_build_object(
   'adult',exists(select 1 from private.week_adults where user_id=u),
   'name',my_name,
   'freeGroupAvailable',case when private.week_uses_free_participation(u)
    then private.week_has_participation(u,null) else null end,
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
   'multipleGroups',multiple_groups,
   'groups',memberships,
   -- Existing clients still read the same shape for their default room.
   'mine',memberships->0);

 elsif p_action='adult' then
  insert into private.week_adults(user_id) values(u) on conflict do nothing;
  return '{}'::jsonb;

 elsif p_action='join' then
  v_topic := p_data->>'topic'; v_lang := p_data->>'language';
  if v_topic is null or v_topic !~ '^[a-z0-9-]{2,40}$' or v_lang is null or v_lang not in('en','pt','es','ru') then raise exception 'invalid_input'; end if;
  if stage is not null and stage not in ('live','upcoming') then raise exception 'invalid_input'; end if;
  if not exists(select 1 from private.week_adults where user_id=u) then raise exception 'adult_required'; end if;
  if my_name is null then raise exception 'name_required'; end if;
  room_selection := multiple_groups and coalesce(p_data->'multipleGroups'='true'::jsonb,false);
  if not room_selection then
   if exists(
    select 1 from private.week_members m join private.week_groups w on w.id=m.group_id
    where m.user_id=u and (w.status='forming' or w.ends_at>now())
   ) then raise exception 'already_in'; end if;
   delete from private.week_members m using private.week_groups w
   where m.group_id=w.id and m.user_id=u and w.status='open' and w.ends_at<=now();
  end if;

  -- A retry returns the person's existing room, including when their
  -- waiting room just opened, instead of enrolling them a second time.
  if room_selection then
   select w.id into joined_group
    from private.week_members m join private.week_groups w on w.id=m.group_id
    where m.user_id=u and w.topic=v_topic and w.language=v_lang
     and (w.status='forming' or w.ends_at>now())
    order by m.joined_at,w.id limit 1;
   if joined_group is not null then return jsonb_build_object('groupId',joined_group); end if;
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
  if not private.week_has_participation(u,g.id) then raise exception 'week_group_limit'; end if;
  if g.status='open' then perform private.week_consume_participation(u,g.id); end if;
  insert into private.week_members(group_id,user_id) values(g.id,u);
  -- The fourth registration and the group's opening commit together.
  if g.status='forming' then
   perform private.week_tick();
   -- Opening can move this member into another room for the same topic.
   select w.id into joined_group from private.week_members m join private.week_groups w on w.id=m.group_id
   where m.user_id=u and w.topic=v_topic and w.language=v_lang and (w.status='forming' or w.ends_at>now())
   order by (w.id=g.id) desc,w.id limit 1;
  else
   joined_group := g.id;
  end if;
  return jsonb_build_object('groupId',coalesce(joined_group,g.id));
 end if;

 if g.id is null then raise exception 'not_in_group'; end if;
 -- Older clients can read their default room. Room-changing actions require
 -- a selection once there is more than one room to avoid acting on another.
 if requested_group is null and p_action in ('leave','stay','send','send_for_review','befriend') then
  select count(*) into group_count from private.week_members where user_id=u;
  if group_count>1 then raise exception 'group_selection_required'; end if;
 end if;

 if p_action='leave' then
  delete from private.week_members where group_id=g.id and user_id=u;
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
  if coalesce((p_data->>'stay')::boolean,false) and not private.week_has_participation(u,g.id) then
   raise exception 'week_group_limit';
  end if;
  update private.week_members set stay=coalesce((p_data->>'stay')::boolean,false) where group_id=g.id and user_id=u;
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

create or replace function private.week_suggest(p_action text,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 u uuid := auth.uid(); v_title text; v_lead text; v_lang text; pick private.week_topics; new_group uuid;
begin
 if u is null or not private.can_participate() then raise exception 'sign_in_required'; end if;
 if octet_length(coalesce(p_data,'{}'::jsonb)::text)>2000 then raise exception 'invalid_input'; end if;

 if p_action='topics' then
  -- Titles for every suggested topic that is open to join or has a group.
  return coalesce((select jsonb_object_agg(t.key,jsonb_build_object('title',t.title,'lead',t.lead,'language',t.language,'open',t.status='approved'))
   from private.week_topics t
   where t.status='approved' or exists(select 1 from private.week_groups w where w.topic=t.key)),'{}'::jsonb);

 elsif p_action='mine' then
  -- The person's latest suggestion and what became of it.
  return (select jsonb_build_object('title',t.title,'status',t.status,'createdAt',t.created_at)
   from private.week_topics t where t.suggested_by=u order by t.created_at desc limit 1);

 elsif p_action='suggest' then
  if not exists(select 1 from auth.users where id=u and (email_confirmed_at is not null or phone_confirmed_at is not null)) then raise exception 'sign_in_required'; end if;
  if not exists(select 1 from private.week_adults where user_id=u) then raise exception 'adult_required'; end if;
  if not exists(select 1 from private.friend_directory where user_id=u) then raise exception 'name_required'; end if;
  v_title := btrim(regexp_replace(coalesce(p_data->>'title',''),'\s+',' ','g'));
  v_lead := btrim(regexp_replace(coalesce(p_data->>'lead',''),'\s+',' ','g'));
  v_lang := p_data->>'language';
  if char_length(v_title) not between 3 and 60 or char_length(v_lead)>160 or v_lang is null or v_lang not in('en','pt') then raise exception 'invalid_input'; end if;
  if (v_title||' '||v_lead) ~* '(https?://|www\.|\m[a-z0-9-]+\.(com|net|org|io|me|co|ly|app|link|xyz|ru|br)\M)' then raise exception 'no_links'; end if;
  perform pg_advisory_xact_lock(hashtextextended('week-suggest:'||u::text,0));
  if exists(select 1 from private.week_topics where suggested_by=u and status='pending') then raise exception 'already_suggested'; end if;
  if (select count(*) from private.week_topics where suggested_by=u and created_at>now()-interval '30 days')>=3 then raise exception 'rate_limited'; end if;
  insert into private.week_topics(language,title,lead,suggested_by,allow_multiple_groups)
  values(v_lang,v_title,v_lead,u,coalesce(p_data->'multipleGroups'='true'::jsonb,false));
  return '{}'::jsonb;

 elsif p_action='review_list' then
  if not private.community_moderator() then raise exception 'forbidden'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'title',t.title,'lead',t.lead,'language',t.language,'createdAt',t.created_at) order by t.created_at)
   from private.week_topics t where t.status='pending'),'[]'::jsonb);

 elsif p_action='review' then
  if not private.community_moderator() then raise exception 'forbidden'; end if;
  perform pg_advisory_xact_lock(hashtextextended('week-together',0));
  select * into pick from private.week_topics where id=(p_data->>'id')::uuid and status='pending' for update;
  if pick.id is null then raise exception 'already_reviewed'; end if;
  if coalesce((p_data->>'approve')::boolean,false) then
   update private.week_topics set status='approved',reviewed_at=now(),reviewed_by=u where id=pick.id;
   -- The group starts waiting at once, with the person who suggested it in it
   -- if they still qualify to start another group.
   insert into private.week_groups(topic,language,starts_on) values(pick.key,pick.language,(now() at time zone 'UTC')::date) returning id into new_group;
   if pick.suggested_by is not null
    and private.week_has_participation(pick.suggested_by,new_group)
    and not exists(select 1 from private.suspensions where user_id=pick.suggested_by)
    and ((pick.allow_multiple_groups and private.has_pro(pick.suggested_by)) or not exists(
     select 1 from private.week_members m join private.week_groups w on w.id=m.group_id
     where m.user_id=pick.suggested_by and (w.status='forming' or w.ends_at>now())
    )) then
    if not private.has_pro(pick.suggested_by) then
     delete from private.week_members m using private.week_groups w
     where m.group_id=w.id and m.user_id=pick.suggested_by and w.status='open' and w.ends_at<=now();
    end if;
    insert into private.week_members(group_id,user_id) values(new_group,pick.suggested_by);
   end if;
  else
   update private.week_topics set status='declined',reviewed_at=now(),reviewed_by=u where id=pick.id;
  end if;
  if pick.suggested_by is not null then
   begin perform private.queue_member_push(pick.suggested_by,'group_suggestion',pick.id);
   exception when others then raise warning 'Group suggestion alert could not be queued';
   end;
  end if;
  return '{}'::jsonb;
 end if;
 raise exception 'invalid_action';
end; $$;

create or replace function private.people_activity() returns jsonb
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
  ), unread_groups as (
    select me.group_id,count(*) as unread from private.week_members me
      join private.week_groups g on g.id=me.group_id and g.status='open' and g.ends_at>now()
      join private.group_messages m on m.chat_id=g.chat_id and m.sender<>me.user_id
       and m.published_at is not null and m.published_at>=me.joined_at
      where me.user_id=auth.uid() and private.can_participate()
        and private.group_message_visible(m,me.user_id)
        and not exists(select 1 from private.group_message_reads r where r.user_id=me.user_id and r.message_id=m.id)
    group by me.group_id
  )
  select jsonb_build_object(
    'group',coalesce((select sum(unread) from unread_groups),0),
    'groupUnread',coalesce((select jsonb_object_agg(group_id,unread) from unread_groups),'{}'::jsonb),
    'comments', coalesce((select sum(count) from discussion_threads),0),
    'discussions', coalesce((select jsonb_agg(to_jsonb(t)-'latest' order by latest desc)
      from (select * from discussion_threads order by latest desc limit 100) t),'[]'::jsonb),
    'groupReview', case when private.community_moderator() then
      (select count(*) from private.group_messages where pending and not removed) else 0 end);
$$;

create or replace function private.member_push_destination(p_member uuid,p_kind text,p_source uuid) returns jsonb
language plpgsql stable set search_path='' as $$
declare room uuid;
begin
 if p_kind='group' then
  select group_id into room from private.week_members where group_id=p_source and user_id=p_member;
 elsif p_kind='group_message' then
  select g.id into room from private.group_messages msg join private.week_groups g on g.chat_id=msg.chat_id
   join private.week_members m on m.group_id=g.id and m.user_id=p_member where msg.id=p_source;
 elsif p_kind='group_suggestion' then
  select g.id into room from private.week_members m join private.week_groups g on g.id=m.group_id
   join private.week_topics t on t.key=g.topic where t.id=p_source and m.user_id=p_member
   order by (g.status='open' and g.ends_at<=now()),m.joined_at,g.id limit 1;
 end if;
 if room is not null then return jsonb_build_object('screen','week','groupId',room); end if;
 if p_kind in ('group','group_message','group_closed','group_suggestion') then
  return jsonb_build_object('screen','groups');
 end if;
 return private.member_push_destination_before_groups(p_member,p_kind,p_source);
end; $$;
