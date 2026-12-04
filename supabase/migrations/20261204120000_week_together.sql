-- A week together: small private groups that meet for seven days.
--
-- People choose a topic and wait in a forming group. On its Monday the group
-- opens if at least 4 people are in it (more than 8 are split into several
-- groups); otherwise it waits for the next Monday and nobody loses their place.
-- An open group lasts seven days, is read-only afterwards and is deleted three
-- days later. If most of the group wants to keep meeting, it stays open for
-- another week.
--
-- Messages live in the existing group chat tables (a closed room per group),
-- so reporting, blocking, staff review and staff alerts work as they do today.
-- Only members can read or write. Adults only; no links; nothing public.
-- Apply by hand (docs/operations/pending-server-steps.md); safe to run again.

create table if not exists private.week_adults (
 user_id uuid primary key references auth.users(id) on delete cascade,
 confirmed_at timestamptz not null default now()
);
create table if not exists private.week_groups (
 id uuid primary key default gen_random_uuid(),
 topic text not null check(topic ~ '^[a-z0-9-]{2,40}$'),
 language text not null check(language in('en','pt','es','ru')),
 -- The Monday the group opens, or tries to.
 starts_on date not null,
 status text not null default 'forming' check(status in('forming','open')),
 -- The closed chat room that holds the messages; deleting it deletes the group.
 chat_id uuid unique references private.group_chats(id) on delete cascade,
 ends_at timestamptz,
 week integer not null default 1,
 -- True once the "keep meeting?" answer has been counted for the current week.
 settled boolean not null default false,
 created_at timestamptz not null default now()
);
create unique index if not exists week_one_forming on private.week_groups(topic,language) where status='forming';
create table if not exists private.week_members (
 group_id uuid not null references private.week_groups(id) on delete cascade,
 -- One group at a time for each person.
 user_id uuid not null unique references auth.users(id) on delete cascade,
 joined_at timestamptz not null default now(),
 stay boolean,
 primary key(group_id,user_id)
);
alter table private.week_adults enable row level security;
alter table private.week_groups enable row level security;
alter table private.week_members enable row level security;
revoke all on private.week_adults,private.week_groups,private.week_members from public,anon,authenticated;

-- The Monday on or after a date.
create or replace function private.week_monday(d date) returns date language sql immutable set search_path='' as $$
 select d + ((8 - extract(isodow from d)::int) % 7);
$$;
revoke all on function private.week_monday(date) from public,anon,authenticated;

-- A short name for a member inside one group, so user ids never leave the server.
create or replace function private.week_member_key(p_group uuid,p_user uuid) returns text language sql immutable set search_path='' as $$
 select substr(md5(p_group::text||':'||p_user::text),1,16);
$$;
revoke all on function private.week_member_key(uuid,uuid) from public,anon,authenticated;

-- Opens, extends, closes and deletes groups. Called at the start of every
-- command, so no scheduler is needed; it is cheap when nothing is due.
create or replace function private.week_tick() returns void
language plpgsql security definer set search_path='' as $$
declare
 g private.week_groups; today date := (now() at time zone 'UTC')::date;
 n int; k int; yes_count int; i int; room uuid; new_group uuid; extra uuid[]; member record;
begin
 perform pg_advisory_xact_lock(hashtextextended('week-together',0));
 -- Three days after a group ends, its messages are deleted with it.
 delete from private.group_chats c using private.week_groups w
  where w.chat_id=c.id and w.status='open' and w.ends_at < now()-interval '3 days';
 -- When a week ends: keep meeting if at least 3 people, and most of the group, said yes.
 for g in select * from private.week_groups where status='open' and not settled and ends_at<=now() for update loop
  select count(*),count(*) filter(where stay) into n,yes_count from private.week_members where group_id=g.id;
  if yes_count>=3 and yes_count*2>n then
   delete from private.week_members where group_id=g.id and stay is distinct from true;
   update private.week_members set stay=null where group_id=g.id;
   update private.week_groups set ends_at=ends_at+interval '7 days',starts_on=starts_on+7,week=week+1 where id=g.id;
  else
   update private.week_groups set settled=true where id=g.id;
  end if;
 end loop;
 -- On its Monday a forming group opens with 4 or more people, in rooms of at most 8.
 for g in select * from private.week_groups where status='forming' and starts_on<=today for update loop
  select count(*) into n from private.week_members where group_id=g.id;
  if n<4 then
   update private.week_groups set starts_on=private.week_monday(today+1) where id=g.id;
   continue;
  end if;
  k := ceil(n/8.0)::int;
  extra := array[]::uuid[];
  for i in 1..k loop
   insert into private.group_chats(slug,title,description,position,open)
    values('week-'||substr(replace(gen_random_uuid()::text,'-',''),1,24),jsonb_build_object('en','A week together'),jsonb_build_object('en',g.topic),0,false)
    returning id into room;
   if i=1 then
    update private.week_groups set status='open',chat_id=room,starts_on=today,
     ends_at=(today+7)::timestamp at time zone 'UTC'+interval '12 hours' where id=g.id;
   else
    insert into private.week_groups(topic,language,starts_on,status,chat_id,ends_at)
     values(g.topic,g.language,today,'open',room,(today+7)::timestamp at time zone 'UTC'+interval '12 hours')
     returning id into new_group;
    extra := extra||new_group;
   end if;
  end loop;
  -- Deal people into the rooms in the order they joined, so rooms are even.
  if k>1 then
   i := 0;
   for member in select user_id from private.week_members where group_id=g.id order by joined_at,user_id loop
    if i % k > 0 then
     update private.week_members set group_id=extra[i % k] where user_id=member.user_id;
    end if;
    i := i+1;
   end loop;
  end if;
 end loop;
end $$;
revoke all on function private.week_tick() from public,anon,authenticated;

-- Everything the app does with groups goes through this one command.
create or replace function private.week_together(p_action text,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 u uuid := auth.uid(); my_name text; mine private.week_members; g private.week_groups;
 v_lang text; v_topic text; today date := (now() at time zone 'UTC')::date; target_id uuid; v_body text;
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
  -- The same rules as the open group chats: hidden are removed messages,
  -- suspended authors, anyone blocked in either direction, and messages with
  -- two open reports (a small room) until staff decide.
  return coalesce((select jsonb_agg(x order by x.created_at,x.id) from (
   select m.id,m.body,coalesce(d.name,'') as name,m.sender=u as mine,m.created_at,private.week_member_key(g.id,m.sender) as key
   from private.group_messages m left join private.friend_directory d on d.user_id=m.sender
   where m.chat_id=g.chat_id and not m.removed
    and (p_data->>'before' is null or (m.created_at,m.id)<((p_data->>'before')::timestamptz,(p_data->>'beforeId')::uuid))
    and (m.sender=u or (
     not exists(select 1 from private.suspensions s where s.user_id=m.sender)
     and not exists(select 1 from private.friend_blocks b where (b.actor=u and b.target=m.sender) or (b.actor=m.sender and b.target=u))
     and not exists(select 1 from public.blocks b where (b.user_id=u and b.blocked_user_id=m.sender) or (b.user_id=m.sender and b.blocked_user_id=u))
     and (select count(*) from private.group_reports r where r.message_id=m.id and not r.resolved)<2))
   order by m.created_at desc,m.id desc limit 80) x),'[]'::jsonb);

 elsif p_action='send' then
  if g.ends_at<=now() then raise exception 'ended'; end if;
  if my_name is null then raise exception 'name_required'; end if;
  v_body := trim(p_data->>'body');
  if v_body is null or char_length(v_body) not between 1 and 1000 then raise exception 'invalid_input'; end if;
  -- Words only: no links in a room of people who have just met.
  if v_body ~* '(https?://|www\.|\m[a-z0-9-]+\.(com|net|org|io|me|co|ly|app|link|xyz|ru|br)\M)' then raise exception 'no_links'; end if;
  perform pg_advisory_xact_lock(hashtextextended(u::text,3));
  if (select count(*) from private.group_messages where sender=u and created_at>now()-interval '1 minute')>=5
   or (select count(*) from private.group_messages where sender=u and created_at>now()-interval '1 hour')>=60 then raise exception 'rate_limited'; end if;
  insert into private.group_messages(chat_id,sender,body) values(g.chat_id,u,v_body);
  return '{}'::jsonb;
 end if;
 raise exception 'invalid_action';
end $$;
revoke all on function private.week_together(text,jsonb) from public,anon,authenticated;
grant execute on function private.week_together(text,jsonb) to authenticated;
create or replace function public.week_together(p_action text,p_data jsonb default '{}') returns jsonb
language sql security invoker set search_path='' as $$select private.week_together(p_action,p_data);$$;
revoke all on function public.week_together(text,jsonb) from public,anon;
grant execute on function public.week_together(text,jsonb) to authenticated;

-- Groups also open on time when nobody happens to open the app that morning.
do $$ begin
 if exists(select 1 from pg_extension where extname='pg_cron') then
  perform cron.schedule('grace-week-together','5 * * * *','select private.week_tick()');
 end if;
end $$;
