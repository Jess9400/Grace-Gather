-- The account profile owns the name. Keep the directory's cached copy so
-- existing messages, invitations and notices use the same display label.
-- Directory membership and the legacy name-search preference stay intact.
alter table private.friend_directory drop constraint friend_directory_name_check;
alter table private.friend_directory add constraint friend_directory_name_check
  check (char_length(btrim(name)) between 1 and 60);

create function private.bind_friend_profile_name() returns trigger
language plpgsql set search_path='' as $$
declare profile_name text; profile_language text;
begin
  select nullif(btrim(p.name),''),p.language into profile_name,profile_language
  from public.profiles p where p.id=new.user_id;
  if found then
    new.name:=coalesce(profile_name,'@'||new.username,
      case profile_language when 'pt' then 'Amigo' when 'es' then 'Amigo'
        when 'ru' then 'Друг' else 'Friend' end);
  elsif new.username is not null then
    new.name:='@'||new.username;
  end if;
  return new;
end; $$;
revoke all on function private.bind_friend_profile_name() from public,anon,authenticated;
create trigger bind_friend_profile_name
before insert or update of name,username on private.friend_directory
for each row execute function private.bind_friend_profile_name();

create function private.sync_friend_profile_name() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_op='UPDATE' and new.name is not distinct from old.name
    and new.language is not distinct from old.language then return new; end if;
  -- Serialize changes with username choice and directory setup for this member.
  perform pg_advisory_xact_lock(hashtextextended('friend-profile:'||new.id,0));
  update private.friend_directory set name=name where user_id=new.id;
  return new;
end; $$;
revoke all on function private.sync_friend_profile_name() from public,anon,authenticated;
create trigger sync_friend_profile_name
after insert or update of name,language on public.profiles
for each row execute function private.sync_friend_profile_name();

update private.friend_directory d set name=d.name
where d.username is not null or exists(select 1 from public.profiles p where p.id=d.user_id);

-- Usernames are always searchable, even when name search was disabled.
create or replace function private.friend_username_command(p_action text,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 u uuid := auth.uid();
 want text := lower(ltrim(trim(coalesce(p_data->>'username','')),'@'));
 problem text;
 base text;
begin
 if u is null or not private.can_participate() or not exists(select 1 from auth.users where id=u and (email_confirmed_at is not null or phone_confirmed_at is not null)) then
  raise exception 'sign_in_required';
 end if;
 if octet_length(p_data::text)>2000 then raise exception 'invalid_input'; end if;
 problem := private.friend_username_problem(want,u);
 if p_action='check' then
  base := left(regexp_replace(want,'[^a-z0-9_]','','g'),16);
  return jsonb_build_object('available',problem is null,'reason',problem,
   'suggestions',case when problem in('username_taken','username_reserved') and base ~ '^[a-z][a-z0-9_]{1,}$' then coalesce((
    select jsonb_agg(c) from (select distinct c from (
     select base||'_'||(10+floor(random()*90))::int as c from generate_series(1,12)) z
     where private.friend_username_problem(z.c,u) is null limit 3) y),'[]'::jsonb) else '[]'::jsonb end);
 elsif p_action='set' then
  if problem is not null then raise exception '%',problem; end if;
  perform pg_advisory_xact_lock(hashtextextended('friend-username:'||want,0));
  if private.friend_username_problem(want,u) is not null then raise exception 'username_taken'; end if;
  perform pg_advisory_xact_lock(hashtextextended('friend-profile:'||u,0));
  insert into private.friend_directory(user_id,name,discoverable,username)
  values(u,'@'||want,false,want)
  on conflict(user_id) do update set username=excluded.username;
  return jsonb_build_object('username',want);
 end if;
 raise exception 'invalid_action';
exception when unique_violation then
 raise exception 'username_taken';
end $$;
revoke all on function private.friend_username_command(text,jsonb) from public,anon,authenticated;
grant execute on function private.friend_username_command(text,jsonb) to authenticated;
create or replace function public.friend_username_command(p_action text,p_data jsonb default '{}') returns jsonb
language sql security invoker set search_path='' as $$select private.friend_username_command(p_action,p_data);$$;
revoke all on function public.friend_username_command(text,jsonb) from public,anon;
grant execute on function public.friend_username_command(text,jsonb) to authenticated;

-- friends_command, unchanged except: list and search return usernames, and
-- search also finds people by @username.
create or replace function private.friends_command(p_action text,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 u uuid := auth.uid(); target_id uuid; link private.friend_links; result jsonb;
 q text := trim(coalesce(p_data->>'query','')); msg private.friend_messages;
 handle text := lower(ltrim(trim(coalesce(p_data->>'query','')),'@'));
begin
 if u is null or not private.can_participate() or not exists(select 1 from auth.users where id=u and (email_confirmed_at is not null or phone_confirmed_at is not null)) then
  raise exception 'sign_in_required';
 end if;
 if octet_length(p_data::text)>12000 then raise exception 'invalid_input'; end if;
 if p_action='directory' then
  perform pg_advisory_xact_lock(hashtextextended('friend-profile:'||u,0));
  insert into private.friend_directory(user_id,name,discoverable) values(u,trim(p_data->>'name'),coalesce((p_data->>'discoverable')::boolean,false))
  on conflict(user_id) do update set name=excluded.name,discoverable=excluded.discoverable;
  return '{}'::jsonb;
 elsif p_action='list' then
  select jsonb_build_object('me', (select to_jsonb(d) - 'user_id' from private.friend_directory d where d.user_id=u),
   'links',coalesce((select jsonb_agg(x order by x.updated_at desc) from (
    select l.id,l.status,l.sender=u as outgoing,l.updated_at,d.name,d.username,d.user_id as peer
    from private.friend_links l join private.friend_directory d on d.user_id=case when l.sender=u then l.recipient else l.sender end
    where u in(l.sender,l.recipient) and l.status in('pending','accepted')
     and not exists(select 1 from private.friend_blocks b where (b.actor=u and b.target=d.user_id) or (b.actor=d.user_id and b.target=u))
    order by l.updated_at desc limit 200) x),'[]'::jsonb),
   -- Tells the app this server knows usernames, so it can ask for one.
   'usernames',true,
   'blocked',coalesce((select jsonb_agg(jsonb_build_object('peer',b.target,'name',d.name,'username',d.username)) from private.friend_blocks b join private.friend_directory d on d.user_id=b.target where b.actor=u),'[]'::jsonb)) into result;
  return result;
 elsif p_action='search' then
  if char_length(q)<2 or char_length(q)>60 then return '[]'::jsonb; end if;
  -- "@jess" looks only at usernames; plain words match the name or the start
  -- of a username. An exact username comes first.
  return coalesce((select jsonb_agg(x) from (select d.user_id as peer,d.name,d.username from private.friend_directory d
   where d.user_id<>u
   and ((d.discoverable and left(q,1)<>'@' and position(lower(q) in lower(d.name))>0)
    or (char_length(handle)>=2 and starts_with(d.username,handle)))
   and not exists(select 1 from private.suspensions s where s.user_id=d.user_id)
   and not exists(select 1 from private.friend_blocks b where (b.actor=u and b.target=d.user_id) or (b.actor=d.user_id and b.target=u))
   order by coalesce(d.username=handle,false) desc,lower(d.name),d.user_id limit 20) x),'[]'::jsonb);
 elsif p_action in('request','block','unblock') then
  target_id := (p_data->>'peer')::uuid;
  if target_id is null or target_id=u then raise exception 'invalid_target'; end if;
  perform pg_advisory_xact_lock(hashtextextended(least(u,target_id)::text||greatest(u,target_id)::text,0));
  if p_action='block' then
   insert into private.friend_blocks values(u,target_id) on conflict do nothing;
   update private.friend_links set status='declined',updated_at=now() where least(sender,recipient)=least(u,target_id) and greatest(sender,recipient)=greatest(u,target_id);
  elsif p_action='unblock' then
   delete from private.friend_blocks where actor=u and target=target_id;
  else
   perform pg_advisory_xact_lock(hashtextextended(u::text,1));
   if not exists(select 1 from private.friend_directory where user_id=u) or not exists(select 1 from private.friend_directory where user_id=target_id and (discoverable or username is not null))
    or exists(select 1 from private.suspensions where user_id=target_id)
    or exists(select 1 from private.friend_blocks where (actor=u and target=target_id) or(actor=target_id and target=u)) then raise exception 'unavailable'; end if;
   if (select count(*) from private.friend_links where sender=u and updated_at>now()-interval '1 day')>=20 then raise exception 'rate_limited'; end if;
   insert into private.friend_links(sender,recipient) values(u,target_id) on conflict do nothing;
   -- A declined request has a cooldown; crossed requests never auto-accept.
   update private.friend_links set sender=u,recipient=target_id,status='pending',updated_at=now()
    where least(sender,recipient)=least(u,target_id) and greatest(sender,recipient)=greatest(u,target_id)
    and status='declined' and updated_at<now()-interval '7 days';
  end if;
  return '{}'::jsonb;
 elsif p_action='reports' then
  if not private.is_staff() then raise exception 'forbidden'; end if;
  return coalesce((select jsonb_agg(x) from (select r.id,r.reason,m.body,r.created_at from private.friend_reports r join private.friend_messages m on m.id=r.message_id where not r.resolved order by r.created_at limit 100) x),'[]'::jsonb);
 elsif p_action='resolve_report' then
  if not private.is_staff() then raise exception 'forbidden'; end if;
  update private.friend_reports set resolved=true where id=(p_data->>'id')::uuid;
  return '{}'::jsonb;
 end if;
 select * into link from private.friend_links where id=(p_data->>'id')::uuid and u in(sender,recipient) for update;
 if link.id is null then raise exception 'forbidden'; end if;
 target_id := case when link.sender=u then link.recipient else link.sender end;
 if p_action in('accept','decline','remove') then
  if p_action='accept' and (link.recipient<>u or link.status<>'pending') then raise exception 'forbidden'; end if;
  if p_action='accept' and (exists(select 1 from private.friend_blocks where (actor=u and target=target_id) or(actor=target_id and target=u)) or exists(select 1 from private.suspensions where user_id=target_id)) then raise exception 'unavailable'; end if;
  update private.friend_links set status=case when p_action='accept' then 'accepted' else 'declined' end,updated_at=now() where id=link.id;
  return '{}'::jsonb;
 elsif p_action='report' then
  select * into msg from private.friend_messages where id=(p_data->>'message')::uuid and link_id=link.id and sender<>u;
  if msg.id is null then raise exception 'forbidden'; end if;
  insert into private.friend_reports(message_id,reporter,reason) values(msg.id,u,trim(p_data->>'reason')) on conflict(message_id,reporter) do nothing;
  return '{}'::jsonb;
 end if;
 if link.status<>'accepted' or exists(select 1 from private.friend_blocks where (actor=u and target=target_id) or(actor=target_id and target=u)) or exists(select 1 from private.suspensions where user_id=target_id) then raise exception 'unavailable'; end if;
 if p_action='messages' then
  return coalesce((select jsonb_agg(x order by x.created_at,x.id) from (
   select id,body,sender=u as mine,created_at from private.friend_messages where link_id=link.id
    and (p_data->>'before' is null or (created_at,id)<((p_data->>'before')::timestamptz,(p_data->>'beforeId')::uuid))
    order by created_at desc,id desc limit 50) x),'[]'::jsonb);
 elsif p_action='send' then
  perform pg_advisory_xact_lock(hashtextextended(u::text,2));
  if (select count(*) from private.friend_messages where sender=u and created_at>now()-interval '1 minute')>=20 then raise exception 'rate_limited'; end if;
  insert into private.friend_messages(link_id,sender,body) values(link.id,u,trim(p_data->>'body'));
  return '{}'::jsonb;
 end if;
 raise exception 'invalid_action';
end $$;
revoke all on function private.friends_command(text,jsonb) from public,anon,authenticated;
grant execute on function private.friends_command(text,jsonb) to authenticated;

-- A private thank-you opens the owned comfort reply. Push copy stays generic.
create or replace function private.member_push_destination(p_member uuid,p_kind text,p_source uuid) returns jsonb
language plpgsql stable set search_path='' as $$
declare item_key text; notice_kind text;
begin
  if p_kind='message' then
    select l.id::text into item_key from private.friend_messages m
    join private.friend_links l on l.id=m.link_id
    where m.id=p_source and l.status='accepted' and p_member in (l.sender,l.recipient) and m.sender<>p_member;
    if item_key is not null then
      return jsonb_build_object('screen','friends','chat',item_key);
    end if;
  elsif p_kind='friendship' then
    if exists(select 1 from private.friend_links l where l.id=p_source and l.status='pending' and l.recipient=p_member) then
      return jsonb_build_object('screen','friends','requests','1');
    end if;
  elsif p_kind='testimony_comment' then
    select item_id into item_key from public.comments where id=p_source;
    return jsonb_build_object('screen','story','id',item_key);
  elsif p_kind='activity' then
    select n.target,n.kind into item_key,notice_kind from private.activity_notices n
    where n.id=p_source and n.recipient=p_member and n.kind in ('discussion_reply','confession_thanks');
    if notice_kind='discussion_reply' then
      return jsonb_build_object('screen','notifications','discussion',item_key);
    elsif notice_kind='confession_thanks' then
      return jsonb_build_object('screen','notifications','thankYouItem',item_key,'privateThanks',p_source);
    end if;
  end if;
  return jsonb_build_object('screen','notifications');
end; $$;
revoke all on function private.member_push_destination(uuid,text,uuid) from public,anon,authenticated;
