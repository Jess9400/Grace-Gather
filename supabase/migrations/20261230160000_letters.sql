-- Draft. No cron, user backfill or automatic enrolment.
alter table private.newsletter
 add column member uuid unique references auth.users(id) on delete cascade,
 add column topics text[] not null default '{letters,news,offers}',
 add column zone text,
 add column last_visit timestamptz,
 add column series_start date,
 add column changed timestamptz not null default now();

create table private.letter_log(
 owner uuid references private.newsletter(removal) on delete cascade,
 slot text, kind text not null, regular boolean not null, claimed timestamptz not null default now(),
 delivered boolean not null default false, primary key(owner,slot));
create table private.letter_calendar(
 slug text primary key check(slug ~ '^[a-z0-9-]{1,60}$'),
 kind text not null check(kind in ('feature','sunday','debate','friday','season','milestone','founders','invite','founding')),
 local_date date not null, approved boolean default false not null,
 copy jsonb not null default '{}', topic uuid references public.community_posts(id) on delete cascade,
 check(kind<>'debate' or topic is not null));
alter table private.letter_log enable row level security;
alter table private.letter_calendar enable row level security;
revoke all on private.letter_log, private.letter_calendar from public,anon,authenticated,service_role;

-- The existing client calls set_time_zone on launch and foreground. BEFORE INSERT
-- also runs on conflict when the time zone is unchanged. Never record nonmembers.
create function private.letter_visit() returns trigger language plpgsql security definer set search_path='' as $$
begin
 update private.newsletter set last_visit=now(),zone=new.time_zone
 where member=new.user_id and 'pause'=any(topics) and (last_visit is null or last_visit<now()-interval '5 minutes');
 return new;
exception when others then return new; -- newsletter errors must never interrupt sign-in
end;$$;
revoke all on function private.letter_visit() from public,anon,authenticated;
create trigger letter_visit before insert on private.member_time_zones for each row execute function private.letter_visit();

-- Only the server resolves a verified account. A footer token may reduce consent only.
create function public.letter_options(uid uuid, ticket uuid, choices text[], lang text, tz text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare addr text; n private.newsletter; today date;
begin
 if uid is not null then
  select lower(email) into addr from auth.users where id=uid and email_confirmed_at is not null and deleted_at is null;
  if addr is null then raise exception 'verified email required'; end if;
  select * into n from private.newsletter where email=addr and confirmed_at is not null for update;
 elsif ticket is not null then
  select * into n from private.newsletter where removal=ticket and confirmed_at is not null for update;
  if not found or (choices is not null and not choices <@ n.topics) then raise exception 'invalid preferences'; end if;
  addr:=n.email;
 else raise exception 'missing identity'; end if;
 if choices is null then return jsonb_build_object('choices',coalesce(n.topics,'{}')); end if;
 if not choices <@ array['letters','news','offers','pause','gather','replies','prayer','study'] or
    choices @> array['prayer','study'] then raise exception 'invalid choices'; end if;
 if cardinality(choices)=0 then delete from private.newsletter where email=addr; return '{"ok":true}'; end if;
 if uid is null then
  update private.newsletter set topics=choices,changed=now(),last_visit=case when 'pause'=any(choices) then last_visit end where removal=ticket;
 else
  if not exists(select from pg_catalog.pg_timezone_names where name=tz) then raise exception 'invalid zone'; end if;
  today:=(now() at time zone tz)::date;
  delete from private.newsletter where member=uid and email<>addr;
  insert into private.newsletter(email,locale,confirmed_at,confirmation,consent_version,member,topics,zone,last_visit,series_start)
  values(addr,lang,now(),null,'account-v1',uid,choices,tz,case when 'pause'=any(choices) then now() end,today+1)
  on conflict(email) do update set locale=lang,confirmed_at=coalesce(private.newsletter.confirmed_at,now()),
   confirmation=null,consent_version='account-v1',member=uid,topics=choices,zone=tz,changed=now(),
   last_visit=excluded.last_visit,removal=case when private.newsletter.confirmed_at is null then gen_random_uuid() else private.newsletter.removal end,
   series_start=case when ('prayer'=any(choices) and 'prayer'=any(n.topics)) or ('study'=any(choices) and 'study'=any(n.topics)) then n.series_start else today+1 end;
 end if;
 return '{"ok":true}';
end;$$;

-- Only a newly verified production entitlement can start this email.
-- Keep mail failures isolated from the checkout/receipt transaction.
alter table private.newsletter add column upgraded_at timestamptz;
create function private.pro_letter() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='pro_entitlements' then
   if not new.active or new.environment<>'production' or new.expires_at<=now() then return new; end if;
   if tg_op='UPDATE' and old.active and old.environment='production' then return new; end if;
 else
   if new.state<>'paid' then return new; end if;
   if tg_op='UPDATE' and old.state='paid' then return new; end if;
 end if;
 update private.newsletter set upgraded_at=now()
 where member=new.user_id and confirmed_at is not null and 'news'=any(topics);
 return new;
exception when others then return new;
end;$$;
revoke all on function private.pro_letter() from public,anon,authenticated;
create trigger pro_letter after insert or update on private.pro_entitlements for each row execute function private.pro_letter();
create trigger lifetime_letter after insert or update on private.founding_orders for each row execute function private.pro_letter();
create function private.letter_pro(uid uuid) returns boolean language sql stable set search_path='' as $$
 select exists(select from private.pro_entitlements where user_id=uid and active and environment='production' and (expires_at is null or expires_at>now()))
 or exists(select from private.founding_orders where user_id=uid and state='paid');
$$;
revoke all on function private.letter_pro(uuid) from public,anon,authenticated;

-- Atomic claim. No email list export. A failed or ambiguous delivery stays
-- reserved until reviewed to avoid duplicate sends. The dispatcher is off by default.
create function public.letter_claim(allow_offer boolean default false, allow_marketing boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare n record; j record; age integer; recent integer; idle integer; topic_count integer;
begin
 perform pg_catalog.pg_advisory_xact_lock(30122602);
 for n in select a.*, now() at time zone coalesce(a.zone,'UTC') as localnow from private.newsletter a
 where confirmed_at is not null and (member is null or exists(select from auth.users u where u.id=a.member and lower(u.email)=a.email and u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until<now())))
 and not exists(select from private.suspensions s where s.user_id=a.member)
 order by a.confirmed_at for update of a skip locked loop
 age:=n.localnow::date-(n.confirmed_at at time zone coalesce(n.zone,'UTC'))::date;
 idle:=floor(extract(epoch from now()-n.last_visit)/86400);
 select count(*) into recent from private.letter_log where owner=n.removal and regular and claimed>now()-interval '7 days';
 for j in
 with slots(k,tag,category,is_regular,priority,item) as (
 select case when g.starts_at<=now()+interval '15 minutes' then 'soon' else 'tomorrow' end,
 g.id::text||'-'||extract(epoch from g.starts_at),'gather',false,1,jsonb_build_object('start',g.starts_at,'path','gathering/'||g.id)
 from public.gatherings g where 'gather'=any(n.topics) and g.status='published'
 and ((g.starts_at>now() and g.starts_at<=now()+interval '15 minutes') or
 (g.starts_at>now()+interval '23 hours 45 minutes' and g.starts_at<=now()+interval '24 hours'))
 and (g.host_id=n.member or exists(select from public.memberships m where m.user_id=n.member and m.gathering_id=g.id))
 and not exists(select from private.gathering_bans b where b.user_id=n.member and b.gathering_id=g.id)
 union all
 select 'upgrade','once','news',false,0,'{}'::jsonb where n.upgraded_at>now()-interval '24 hours' and private.letter_pro(n.member)
 union all
 select 'welcome','once','letters',false,2,'{}'::jsonb where n.upgraded_at is null and now()-n.confirmed_at<interval '24 hours'
 union all
 select x,n.series_start::text||'-'||n.localnow::date,x,false,3,jsonb_build_object('day',n.localnow::date-n.series_start+1)
 from unnest(n.topics) x where x in ('study','prayer') and n.localnow::date-n.series_start between 0 and 6
 union all
 select 'replies',n.localnow::date::text,'replies',false,4,'{"path":"discussions"}'::jsonb
 where 'replies'=any(n.topics) and exists(select from public.community_posts p join public.community_posts c on c.parent=p.id
 where p.author=n.member and c.author<>p.author and p.status='approved' and c.status='approved'
 and exists(select from private.activity_notices a where a.recipient=n.member and a.kind='discussion_reply'
 and a.source=c.id::text and not a.is_read and a.created_at>greatest(now()-interval '24 hours',n.changed))
 and not exists(select from public.blocks b where (b.user_id,b.blocked_user_id) in ((p.author,c.author),(c.author,p.author))))
 union all
 select case age when 2 then 'start' else 'discover' end,'once','letters',true,5,'{}'::jsonb where (age=2 or age between 4 and 9)
 union all
 select case when idle<21 then 'week' else 'returning' end,extract(epoch from n.last_visit)::text,'pause',true,6,'{}'::jsonb where (idle between 7 and 10 or idle between 21 and 24)
 union all
 select c.kind,c.slug,case c.kind when 'founding' then 'offers' when 'feature' then 'news' else 'letters' end,true,7,
 jsonb_build_object('subject',c.copy->n.locale->>'subject','body',c.copy->n.locale->>'body','path',case when c.kind='debate' then 'discussion?topic='||c.topic end)
 from private.letter_calendar c where approved and c.local_date=n.localnow::date
 and (c.kind not in ('sunday','debate','friday') or extract(isodow from c.local_date)=case c.kind when 'sunday' then 7 when 'debate' then 3 else 5 end) and (c.kind<>'founding' or allow_offer)
 and (c.copy='{}' or (length(c.copy->n.locale->>'subject')>0 and length(c.copy->n.locale->>'body')>0))
 and (c.kind<>'debate' or c.topic='7a0a3cf4-63aa-4309-9cf1-13dfcbb486ba' or c.copy<>'{}')
 and (c.kind<>'debate' or exists(select from public.community_posts p where p.id=c.topic and p.parent is null and p.status='approved'))
 and (c.kind<>'friday' or exists(select from public.gatherings g where g.status='published' and g.visibility='public' and starts_at between now() and now()+interval '7 days' and language=n.locale))
 union all
 select 'feedback',to_char(n.localnow,'YYYY-MM'),'news',true,8,'{}'::jsonb where age>=28 and extract(day from n.localnow)=1
 )
 select * from slots where category=any(n.topics)
 and (allow_marketing or k in ('upgrade','tomorrow','soon','replies'))
 and (category='gather' or k='upgrade' or (k='welcome' and extract(hour from n.localnow) between 8 and 19) or extract(hour from n.localnow)=9)
 and (not is_regular or (recent<2 and not exists(select from private.letter_log where owner=n.removal and regular and claimed>now()-interval '20 hours')))
 and not exists(select from private.letter_log where owner=n.removal and slot=k||'-'||tag)
 order by priority,tag limit 1
 loop
 insert into private.letter_log(owner,slot,kind,regular) values(n.removal,j.k||'-'||j.tag,j.k,j.is_regular);
 if j.k='friday' then
  j.item:=j.item||jsonb_build_object('start',(select min(starts_at) from public.gatherings where status='published' and visibility='public' and starts_at between now() and now()+interval '7 days' and language=n.locale));
 end if;
 if j.k='milestone' then select count(*) into topic_count from public.community_posts where parent is null and status='approved'; end if;
 return j.item||jsonb_build_object('kind',j.k,'slot',j.k||'-'||j.tag,'lang',n.locale,'email',n.email,'remove',n.removal,'zone',coalesce(n.zone,'UTC'),'count',topic_count,'version',n.changed);
 end loop;
 end loop;
 return null;
end;$$;
create function public.letter_finish(ticket uuid, job text) returns void language sql security definer set search_path='' as $$
 update private.letter_log set delivered=true where owner=ticket and slot=job;
$$;
revoke all on function public.letter_claim(boolean,boolean),public.letter_finish(uuid,text),public.letter_options(uuid,uuid,text[],text,text) from public,anon,authenticated;
grant execute on function public.letter_claim(boolean,boolean),public.letter_finish(uuid,text),public.letter_options(uuid,uuid,text[],text,text) to service_role;

-- Let the previous dispatcher keep its one-hour reminder for everyone else.
create function public.letter_reminders(uid uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from private.newsletter n join auth.users u on u.id=n.member
 where n.member=uid and n.confirmed_at is not null and n.email=lower(u.email) and 'gather'=any(n.topics));
$$;
revoke all on function public.letter_reminders(uuid) from public,anon,authenticated;
grant execute on function public.letter_reminders(uuid) to service_role;

-- Recheck consent version and foreground activity just before handoff.
create function public.letter_current(ticket uuid, revision timestamptz, category text) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from private.newsletter a where removal=ticket and confirmed_at is not null and changed=revision
 and (category<>'upgrade' or private.letter_pro(a.member))
 and (category not in ('week','returning') or last_visit<=now()-interval '7 days')
 and (member is null or exists(select from auth.users u where u.id=a.member and lower(u.email)=a.email and u.email_confirmed_at is not null and u.deleted_at is null)));
$$;
revoke all on function public.letter_current(uuid,timestamptz,text) from public,anon,authenticated;
grant execute on function public.letter_current(uuid,timestamptz,text) to service_role;

-- Editorial queue, never approved on creation. A debate needs a reviewed public topic.
insert into private.letter_calendar(slug,kind,local_date,topic)
select k||'-'||to_char(d,'YYYYMMDD'),k,d::date,
 case when k='debate' then '7a0a3cf4-63aa-4309-9cf1-13dfcbb486ba'::uuid end
from generate_series(current_date,current_date+27,interval '1 day') d
join (values ('sunday',7),('debate',3),('friday',5)) plan(k,dow)
 on extract(isodow from d)=dow
where k<>'debate' or exists(select from public.community_posts where id='7a0a3cf4-63aa-4309-9cf1-13dfcbb486ba' and status='approved');
