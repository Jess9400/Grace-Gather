-- Pending received requests belong to Your people. Keep the earlier snapshot
-- callable for installed builds and retain acceptance notices.
create function private.activity_snapshot_v5() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  member uuid := auth.uid();
  snapshot jsonb := private.activity_snapshot_v4();
  items jsonb;
  unread integer;
  requests integer;
begin
  select coalesce(jsonb_agg(x.value order by x.ordinality),'[]'::jsonb),
    count(*) filter(where not (x.value->>'is_read')::boolean)
  into items,unread
  from jsonb_array_elements(snapshot->'items') with ordinality x(value,ordinality)
  where x.value->>'kind'<>'friend_request';

  select count(*) into requests
  from private.friend_links l
  join private.friend_directory d on d.user_id=l.sender
  where l.recipient=member and l.status='pending' and private.can_participate()
    and private.friend_activity_visible(member,'friend_request',l.id::text);

  return snapshot||jsonb_build_object('items',items,'unread',unread,'friendRequests',requests);
end; $$;

create function public.activity_snapshot_v5() returns jsonb
language sql stable security invoker set search_path='' as $$
  select private.activity_snapshot_v5();
$$;
revoke all on function private.activity_snapshot_v5(), public.activity_snapshot_v5() from public,anon;
grant execute on function private.activity_snapshot_v5(), public.activity_snapshot_v5() to authenticated;

-- Only opaque destination IDs enter the payload. The dispatcher checks that
-- each alert is still relevant before resolving its destination or sending.
create function private.member_push_destination(p_member uuid,p_kind text,p_source uuid) returns jsonb
language plpgsql stable set search_path='' as $$
declare item_key text;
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
    select target into item_key from private.activity_notices
    where id=p_source and recipient=p_member and kind='discussion_reply';
    if item_key is not null then
      return jsonb_build_object('screen','notifications','discussion',item_key);
    end if;
  end if;
  return jsonb_build_object('screen','notifications');
end; $$;
revoke all on function private.member_push_destination(uuid,text,uuid) from public,anon,authenticated;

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
  message:=case lang when 'pt' then 'Você tem uma nova atividade no Grace & Gather.'
   when 'es' then 'Tienes nueva actividad en Grace & Gather.'
   when 'ru' then 'В Grace & Gather есть новое событие.'
   else 'You have new activity in Grace & Gather.' end;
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
