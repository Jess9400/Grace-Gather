-- Alert staff when the app-wide AI budget runs low (review SS3, first step).
-- The shared limit stays 500 AI calls a day for now. Staff with moderator
-- phone alerts get one push when the day's use passes 70% (350 calls) and one
-- when the limit is reached, so a busy day is never discovered by accident.
-- Alerts carry no user content. Apply by hand like every migration
-- (docs/operations/pending-server-steps.md); it is safe to run again.

create or replace function private.queue_ai_budget_alert(p_source text) returns void
language plpgsql security definer set search_path='' as $$
begin
  insert into private.moderator_push_queue(user_id,token,category,source_id,due_at)
    select d.user_id,d.token,'ai_budget',p_source,now() from private.moderator_devices d
    join private.staff s on s.user_id=d.user_id
    where not exists(select 1 from private.suspensions x where x.user_id=d.user_id)
      and not exists(select 1 from private.moderator_push_queue q where q.user_id=d.user_id and q.token=d.token and q.category='ai_budget' and q.source_id=p_source);
end $$;
revoke all on function private.queue_ai_budget_alert(text) from public,anon,authenticated;

-- Unchanged from 20261104190000_community_agent.sql except for the alert.
create or replace function public.reserve_ai_request(p_user uuid,p_kind text) returns boolean language plpgsql security definer set search_path='' as $$
declare keys text[]; limits int[]:=array[5,30,500]; i int; t timestamptz:=clock_timestamp(); used int;
begin
 if p_kind not in ('journey','transcribe','community_screening','community_moderation') or not exists(select 1 from auth.users where id=p_user) then return false;end if;
 perform pg_advisory_xact_lock(731209441);
 delete from private.ai_usage where expires_at<t;
 keys:=array['minute:'||p_user::text||':'||to_char(t at time zone 'UTC','YYYYMMDDHH24MI'),'day:'||p_user::text||':'||to_char(t at time zone 'UTC','YYYYMMDD'),'global:'||to_char(t at time zone 'UTC','YYYYMMDD')];
 for i in 1..3 loop
  if coalesce((select requests from private.ai_usage where key=keys[i]),0)>=limits[i] then return false;end if;
 end loop;
 for i in 1..3 loop
  insert into private.ai_usage(key,requests,expires_at) values(keys[i],1,t+interval '2 days') on conflict(key) do update set requests=private.ai_usage.requests+1;
 end loop;
 -- Tell staff once when the whole app passes 70% of the daily AI limit, and
 -- once when it is reached (the count rises one at a time under the lock).
 select requests into used from private.ai_usage where key=keys[3];
 if used=ceil(limits[3]*0.7)::int or used=limits[3] then
  perform private.queue_ai_budget_alert(to_char(t at time zone 'UTC','YYYYMMDD')||':'||case when used=limits[3] then '100' else '70' end);
 end if;
 return true;
end;$$;
revoke all on function public.reserve_ai_request(uuid,text) from public,anon,authenticated;
grant execute on function public.reserve_ai_request(uuid,text) to service_role;

-- Unchanged from 20261116190220_community_safety_priority.sql except for 'ai_budget'.
create or replace function private.moderation_item_pending(p_category text,p_id text) returns boolean language plpgsql stable security definer set search_path='' as $$
begin
 case p_category
 when 'confession' then return exists(select 1 from public.confessions where id=p_id and status in ('pending','reported'));
 when 'discussion' then return exists(select 1 from public.community_posts where id::text=p_id and status='pending');
 when 'testimony' then return exists(select 1 from private.testimonies where id::text=p_id and status='pending');
 when 'prayer' then return exists(select 1 from private.prayer_requests where id::text=p_id and status='pending');
 when 'community_report' then return exists(select 1 from public.community_reports where id::text=p_id and not resolved);
 when 'prayer_report' then return exists(select 1 from private.prayer_reports r join private.prayer_requests p on p.id=r.request_id where r.request_id::text=p_id and p.status='approved');
 when 'report' then return exists(select 1 from public.reports where id::text=p_id and status='open');
 when 'friend_report' then return exists(select 1 from private.friend_reports where id::text=p_id and not resolved);
 when 'group_report' then return exists(select 1 from private.group_reports where id::text=p_id and not resolved);
 when 'gathering_report' then return exists(select 1 from private.gathering_safety_reports where id::text=p_id and not resolved);
 when 'comment' then return exists(select 1 from public.comments where id::text=p_id and status='pending');
 when 'giving' then return exists(select 1 from public.pay_forward_submissions where id::text=p_id and status='pending');
 when 'ai_budget' then return split_part(p_id,':',1)=to_char(now() at time zone 'UTC','YYYYMMDD');
 else return false; end case;
end $$;
revoke all on function private.moderation_item_pending(text,text) from public,anon,authenticated;

-- Unchanged from 20261116190220_community_safety_priority.sql except for the AI budget wording.
create or replace function private.dispatch_moderator_pushes() returns void language plpgsql security definer set search_path='' as $$
declare j private.moderator_push_queue; r record; payload jsonb; ticket jsonb; expo_key text; headers jsonb;
begin
 delete from private.moderator_push_queue where created_at<now()-interval '30 days' and state in ('sent','cancelled','failed');
 select decrypted_secret into expo_key from vault.decrypted_secrets where name='expo_push_access_token' limit 1;
 headers:=jsonb_build_object('Content-Type','application/json');
 if expo_key is not null and expo_key<>'' then headers:=headers||jsonb_build_object('Authorization','Bearer '||expo_key); end if;
 for j in select * from private.moderator_push_queue where state='sending' for update skip locked limit 100 loop
  select status_code,content,timed_out,error_msg into r from net._http_response where id=j.request_id;
  if found then
   if r.status_code=200 and not r.timed_out and r.error_msg is null then
    begin payload:=r.content::jsonb; ticket:=payload->'data'; exception when others then ticket:=null; end;
    if ticket->>'status'='ok' and ticket->>'id' is not null then
     update private.moderator_push_queue set state='ticketed',ticket_id=ticket->>'id',due_at=now()+interval '15 minutes' where id=j.id;
    elsif ticket->'details'->>'error'='DeviceNotRegistered' then
     delete from private.moderator_devices where user_id=j.user_id and token=j.token;
    else update private.moderator_push_queue set state=case when attempts<3 then 'pending' else 'failed' end,due_at=now()+interval '2 minutes' where id=j.id; end if;
   else update private.moderator_push_queue set state=case when attempts<3 then 'pending' else 'failed' end,due_at=now()+interval '2 minutes' where id=j.id; end if;
  elsif j.due_at < now()-interval '5 minutes' then
   update private.moderator_push_queue set state=case when attempts<3 then 'pending' else 'failed' end,due_at=now()+interval '2 minutes' where id=j.id;
  end if;
 end loop;
 -- Expo tickets are acknowledgements, not delivery confirmation. Check APNs
 -- receipts and remove tokens that Apple reports as no longer registered.
 for j in select * from private.moderator_push_queue where state='ticketed' and due_at<=now() for update skip locked limit 100 loop
  if j.receipt_request_id is null then
   update private.moderator_push_queue set receipt_request_id=net.http_post(
    url:='https://exp.host/--/api/v2/push/getReceipts',headers:=headers,
    body:=jsonb_build_object('ids',jsonb_build_array(j.ticket_id))
   ),due_at=now()+interval '1 minute' where id=j.id;
  else
   select status_code,content,timed_out,error_msg into r from net._http_response where id=j.receipt_request_id;
   if found and r.status_code=200 and not r.timed_out and r.error_msg is null then
    begin payload:=r.content::jsonb; ticket:=payload->'data'->j.ticket_id; exception when others then ticket:=null; end;
    if ticket->>'status'='ok' then update private.moderator_push_queue set state='sent' where id=j.id;
    elsif ticket->'details'->>'error'='DeviceNotRegistered' then delete from private.moderator_devices where user_id=j.user_id and token=j.token;
    elsif ticket->>'status'='error' then update private.moderator_push_queue set state='failed' where id=j.id;
    elsif j.created_at<now()-interval '23 hours' then update private.moderator_push_queue set state='failed' where id=j.id;
    else update private.moderator_push_queue set receipt_request_id=null,due_at=now()+interval '5 minutes' where id=j.id; end if;
   elsif j.created_at<now()-interval '23 hours' then update private.moderator_push_queue set state='failed' where id=j.id;
   else update private.moderator_push_queue set receipt_request_id=null,due_at=now()+interval '5 minutes' where id=j.id; end if;
  end if;
 end loop;
 for j in select * from private.moderator_push_queue where state='pending' and due_at<=now() order by due_at for update skip locked limit 50 loop
  if not exists(select 1 from private.staff s where s.user_id=j.user_id) or not private.moderation_item_pending(j.category,j.source_id) then
   update private.moderator_push_queue set state='cancelled' where id=j.id; continue;
  end if;
  update private.moderator_push_queue set state='sending',attempts=attempts+1,due_at=now(),request_id=net.http_post(
   url:='https://exp.host/--/api/v2/push/send',headers:=headers,
   body:=jsonb_build_object('to',j.token,'title','Grace & Gather','body',case when j.category='ai_budget' then case when split_part(j.source_id,':',2)='100' then 'Today''s AI limit is reached: journal replies use the simple fallback until 00:00 UTC.' else 'AI use has passed 70% of today''s limit.' end when private.moderation_is_priority(j.category,j.source_id) then 'A safety flag or member report needs review.' else 'A community item needs your review.' end,'sound','default','data',jsonb_build_object('screen','admin'))
  ) where id=j.id;
 end loop;
end; $$;
revoke all on function private.dispatch_moderator_pushes() from public,anon,authenticated;
