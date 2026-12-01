-- Unique usernames for finding friends (December 2026).
--
-- Many people can share a public name ("Jessica"), so search alone cannot
-- tell them apart. Each person now chooses a unique @username the first time
-- they look for friends. It is shown next to their name in search, requests
-- and friend lists, and "@name" in search finds exactly that person.
--
-- Backwards compatible: people without a username keep working, older app
-- builds keep calling friends_command exactly as before, and nothing is
-- required of anyone until the app asks.

alter table private.friend_directory add column if not exists username text;
alter table private.friend_directory drop constraint if exists friend_directory_username_format;
alter table private.friend_directory add constraint friend_directory_username_format
 check (username is null or (username ~ '^[a-z][a-z0-9_.]{2,19}$' and username !~ '\.\.' and username !~ '\.$'));
create unique index if not exists friend_directory_username on private.friend_directory(username) where username is not null;

-- Why a username cannot be used, or null when it can.
create or replace function private.friend_username_problem(p_username text, p_user uuid)
returns text language sql stable security definer set search_path='' as $$
 select case
  when p_username is null or p_username !~ '^[a-z][a-z0-9_.]{2,19}$' or p_username ~ '\.\.' or p_username ~ '\.$' then 'username_invalid'
  when p_username = any(array['admin','administrator','support','help','staff','moderator','mod','moderation',
   'official','team','system','root','null','undefined','anonymous','everyone','me','you',
   'grace','gather','graceandgather','gracegather','grace_and_gather','grace.and.gather','grace_gather','grace.gather']) then 'username_reserved'
  when exists(select 1 from private.friend_directory d where d.username=p_username and d.user_id is distinct from p_user) then 'username_taken'
 end $$;
revoke all on function private.friend_username_problem(text,uuid) from public,anon,authenticated;

-- check: is this username free (with a few free alternatives when it is not)?
-- set:   take it. Needs a public name, given here or saved earlier.
create or replace function private.friend_username_command(p_action text,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 u uuid := auth.uid();
 want text := lower(ltrim(trim(coalesce(p_data->>'username','')),'@'));
 nm text := trim(coalesce(p_data->>'name',''));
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
  if exists(select 1 from private.friend_directory where user_id=u) then
   update private.friend_directory set username=want where user_id=u;
  else
   if char_length(nm) not between 2 and 40 then raise exception 'name_required'; end if;
   insert into private.friend_directory(user_id,name,discoverable,username) values(u,nm,false,want);
  end if;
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
   where d.discoverable and d.user_id<>u
   and ((left(q,1)<>'@' and position(lower(q) in lower(d.name))>0)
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
   if not exists(select 1 from private.friend_directory where user_id=u) or not exists(select 1 from private.friend_directory where user_id=target_id and discoverable)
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
