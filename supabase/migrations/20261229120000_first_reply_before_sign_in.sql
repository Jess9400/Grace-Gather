-- One journal reply for a new person before they make an account (the
-- "write first" opening). Counted in private.ai_usage beside the member
-- limits, under the same lock. Only salted hashes of the phone's random ID and
-- the network address are kept, and they expire.
--   phone:   2 replies per 30 days (one, plus one retry if the first failed)
--   network: 20 a day (carriers share addresses, so this is generous)
--   app:     200 a day for all new people together
-- It also counts toward the app's daily AI limit (500 in reserve_ai_request),
-- and stops at 400 so members always keep the last 100.
create or replace function public.reserve_first_reply(p_network text,p_device text) returns boolean language plpgsql security definer set search_path='' as $$
declare used int; t timestamptz:=clock_timestamp(); day text:=to_char(t at time zone 'UTC','YYYYMMDD'); keys text[]; limits int[]:=array[2,20,200,400]; expiry interval[]:=array[interval '30 days',interval '2 days',interval '2 days',interval '2 days']; i int;
begin
 if coalesce(p_network,'') !~ '^[0-9a-f]{64}$' or coalesce(p_device,'') !~ '^[0-9a-f]{64}$' then return false;end if;
 perform pg_advisory_xact_lock(731209441);
 delete from private.ai_usage where expires_at<t;
 keys:=array['first:device:'||p_device,'first:network:'||p_network||':'||day,'first:global:'||day,'global:'||day];
 for i in 1..4 loop
  if coalesce((select requests from private.ai_usage where key=keys[i]),0)>=limits[i] then return false;end if;
 end loop;
 for i in 1..4 loop
  insert into private.ai_usage(key,requests,expires_at) values(keys[i],1,t+expiry[i]) on conflict(key) do update set requests=private.ai_usage.requests+1;
 end loop;
 -- The same staff alert reserve_ai_request sends at 70% of the app's daily
 -- AI limit, in case a new person's reply is the one that reaches it.
 select requests into used from private.ai_usage where key=keys[4];
 if used=ceil(500*0.7)::int then perform private.queue_ai_budget_alert(day||':70'); end if;
 return true;
end;$$;
revoke all on function public.reserve_first_reply(text,text) from public,anon,authenticated;
grant execute on function public.reserve_first_reply(text,text) to service_role;
