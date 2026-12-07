-- Phone alerts for the one-week groups. Apply after
-- 20261207120000_week_open_at_four.sql; safe to run again.
--
-- 1. When the fourth person joins, everyone who was already waiting gets
--    "Your group has opened. Come and say hello."
-- 2. When someone writes in your group, you get "New messages in your group."
--    At most one an hour for each group, so a busy conversation does not buzz.
--
-- Tapping either opens the group. Only phones with alerts turned on receive
-- them, like every other alert. Neither names the group's topic, who wrote,
-- or what was written.

-- 1. Two new kinds of alert.
alter table private.member_push_queue drop constraint if exists member_push_queue_kind_check;
alter table private.member_push_queue add constraint member_push_queue_kind_check
 check(kind in ('activity','message','friendship','testimony_comment','prayer','gathering','group','group_message'));

-- 2. An opening is still worth announcing while the person is in that group
--    and it is open. New messages are worth announcing while the message is
--    still visible to the person and unread. Every other kind is decided as before.
do $$ begin
 if to_regprocedure('private.member_push_before_groups(uuid,text,uuid)') is null then
  alter function private.member_push_still_relevant(uuid,text,uuid) rename to member_push_before_groups;
 end if;
end $$;
create or replace function private.member_push_still_relevant(p_user uuid,p_kind text,p_source uuid) returns boolean
language plpgsql stable security definer set search_path='' as $$
begin
 if p_kind='group' then
  return not exists(select 1 from private.suspensions where user_id=p_user)
   and exists(select 1 from private.week_members m join private.week_groups g on g.id=m.group_id
    where m.user_id=p_user and g.id=p_source and g.status='open' and g.ends_at>now());
 elsif p_kind='group_message' then
  return not exists(select 1 from private.suspensions where user_id=p_user)
   and exists(select 1 from private.group_messages msg
    join private.week_groups g on g.chat_id=msg.chat_id and g.status='open' and g.ends_at>now()
    join private.week_members m on m.group_id=g.id and m.user_id=p_user
    where msg.id=p_source and msg.sender<>p_user and private.group_message_visible(msg,p_user)
     and not exists(select 1 from private.group_message_reads r where r.user_id=p_user and r.message_id=msg.id));
 end if;
 return private.member_push_before_groups(p_user,p_kind,p_source);
end; $$;
revoke all on function private.member_push_still_relevant(uuid,text,uuid) from public,anon,authenticated;
revoke all on function private.member_push_before_groups(uuid,text,uuid) from public,anon,authenticated;

-- 3. Tapping either opens the group. Every other kind goes where it went before.
do $$ begin
 if to_regprocedure('private.member_push_destination_before_groups(uuid,text,uuid)') is null then
  alter function private.member_push_destination(uuid,text,uuid) rename to member_push_destination_before_groups;
 end if;
end $$;
create or replace function private.member_push_destination(p_member uuid,p_kind text,p_source uuid) returns jsonb
language plpgsql stable set search_path='' as $$
begin
 if p_kind in ('group','group_message') then return jsonb_build_object('screen','week'); end if;
 return private.member_push_destination_before_groups(p_member,p_kind,p_source);
end; $$;
revoke all on function private.member_push_destination(uuid,text,uuid) from public,anon,authenticated;
revoke all on function private.member_push_destination_before_groups(uuid,text,uuid) from public,anon,authenticated;

-- 4. The words. Unchanged from 20261205170422 except the two group messages.
create or replace function private.dispatch_member_pushes() returns void language plpgsql security definer set search_path='' as $$
declare j private.member_push_queue; r record; payload jsonb; ticket jsonb; expo_key text; headers jsonb; lang text; message text; destination jsonb;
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
  -- The two group alerts say what happened (without the topic, the writer or
  -- the words); every other alert keeps the same general words.
  message:=case when j.kind='group' then
    case lang when 'pt' then 'Seu grupo abriu. Venha dizer olá.'
     when 'es' then 'Tu grupo ya abrió. Ven a saludar.'
     when 'ru' then 'Ваша группа открылась. Заходите поздороваться.'
     else 'Your group has opened. Come and say hello.' end
   when j.kind='group_message' then
    case lang when 'pt' then 'Há novas mensagens no seu grupo.'
     when 'es' then 'Hay mensajes nuevos en tu grupo.'
     when 'ru' then 'В вашей группе новые сообщения.'
     else 'New messages in your group.' end
   else case lang when 'pt' then 'Você tem uma nova atividade no Grace & Gather.'
     when 'es' then 'Tienes nueva actividad en Grace & Gather.'
     when 'ru' then 'В Grace & Gather есть новое событие.'
     else 'You have new activity in Grace & Gather.' end end;
  destination:=private.member_push_destination(j.user_id,j.kind,j.source_id);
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
revoke all on function private.dispatch_member_pushes() from public,anon,authenticated;

-- 5. Queue the alert when a group opens. Unchanged from
--    20261207120000 except the block that queues it.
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
 -- When a week ends: the group keeps meeting if at least 4 people said yes
 -- (the same number it takes to open one), for those who said yes.
 for g in select * from private.week_groups where status='open' and not settled and ends_at<=now() for update loop
  select count(*),count(*) filter(where stay) into n,yes_count from private.week_members where group_id=g.id;
  if yes_count>=4 then
   delete from private.week_members where group_id=g.id and stay is distinct from true;
   update private.week_members set stay=null where group_id=g.id;
   update private.week_groups set ends_at=ends_at+interval '7 days',starts_on=starts_on+7,week=week+1 where id=g.id;
  else
   update private.week_groups set settled=true where id=g.id;
  end if;
 end loop;
 -- A waiting group opens as soon as 4 people are in it, whatever the day, in
 -- rooms of at most 8. Until then it simply waits; nobody loses their place.
 for g in select * from private.week_groups where status='forming' for update loop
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
     update private.week_members set group_id=extra[i % k] where user_id=member.user_id;
    end if;
    i := i+1;
   end loop;
  end if;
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
revoke all on function private.week_tick() from public,anon,authenticated;

-- 6. Queue an alert when a message in a group becomes visible (it is written
--    already approved, or approved after review). Each member other than the
--    writer gets at most one alert an hour for that group.
create or replace function private.week_message_push_trigger() returns trigger
language plpgsql security definer set search_path='' as $$
declare g private.week_groups;
begin
 if new.pending or new.removed then return new; end if;
 if tg_op='UPDATE' and not old.pending and not old.removed then return new; end if;
 select * into g from private.week_groups w where w.chat_id=new.chat_id and w.status='open' and w.ends_at>now();
 if g.id is null then return new; end if;
 perform private.queue_member_push(m.user_id,'group_message',new.id,g.id::text)
  from private.week_members m
  where m.group_id=g.id and m.user_id<>new.sender
   and not exists(select 1 from private.member_push_queue q
    where q.user_id=m.user_id and q.kind='group_message' and q.group_key=g.id::text
     and q.state<>'cancelled' and q.created_at>now()-interval '1 hour');
 return new;
exception when others then raise warning 'Group message alert could not be queued'; return new;
end; $$;
revoke all on function private.week_message_push_trigger() from public,anon,authenticated;
drop trigger if exists week_message_push on private.group_messages;
create trigger week_message_push after insert or update of pending,removed on private.group_messages
for each row execute function private.week_message_push_trigger();
