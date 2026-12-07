-- A phone alert when a waiting group opens. Apply after
-- 20261207120000_week_open_at_four.sql; safe to run again.
--
-- When the fourth person joins, everyone who was already waiting gets
-- "Your group has opened. Come and say hello." Tapping it opens the group.
-- Only phones that have alerts turned on receive it, like every other alert.
-- The alert does not name the group's topic.

-- 1. A new kind of alert.
alter table private.member_push_queue drop constraint if exists member_push_queue_kind_check;
alter table private.member_push_queue add constraint member_push_queue_kind_check
 check(kind in ('activity','message','friendship','testimony_comment','prayer','gathering','group'));

-- 2. It is still worth sending while the person is in that group and it is open.
--    Every other kind is decided as before.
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
 end if;
 return private.member_push_before_groups(p_user,p_kind,p_source);
end; $$;
revoke all on function private.member_push_still_relevant(uuid,text,uuid) from public,anon,authenticated;
revoke all on function private.member_push_before_groups(uuid,text,uuid) from public,anon,authenticated;

-- 3. Tapping it opens the group. Every other kind goes where it went before.
do $$ begin
 if to_regprocedure('private.member_push_destination_before_groups(uuid,text,uuid)') is null then
  alter function private.member_push_destination(uuid,text,uuid) rename to member_push_destination_before_groups;
 end if;
end $$;
create or replace function private.member_push_destination(p_member uuid,p_kind text,p_source uuid) returns jsonb
language plpgsql stable set search_path='' as $$
begin
 if p_kind='group' then return jsonb_build_object('screen','week'); end if;
 return private.member_push_destination_before_groups(p_member,p_kind,p_source);
end; $$;
revoke all on function private.member_push_destination(uuid,text,uuid) from public,anon,authenticated;
revoke all on function private.member_push_destination_before_groups(uuid,text,uuid) from public,anon,authenticated;

-- 4. The words. Unchanged from 20261205170422 except the message for 'group'.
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
  -- A group that has just opened says so (without naming its topic); every
  -- other alert keeps the same general words.
  message:=case when j.kind='group' then
    case lang when 'pt' then 'Seu grupo abriu. Venha dizer olá.'
     when 'es' then 'Tu grupo ya abrió. Ven a saludar.'
     when 'ru' then 'Ваша группа открылась. Заходите поздороваться.'
     else 'Your group has opened. Come and say hello.' end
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
