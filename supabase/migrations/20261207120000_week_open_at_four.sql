-- Groups open the moment four people are in, instead of waiting for Monday.
-- Apply after 20261205120000_week_polish.sql; safe to run again. It replaces
-- one function (private.week_tick) and changes three things:
--
-- 1. A waiting group opens as soon as its fourth member joins, on any day.
--    (The app asks for the group's state right after a join, and that is when
--    this runs, so the fourth person sees the group open at once.)
-- 2. The seven days count from that moment: it closes exactly 7 days later.
-- 3. Keep meeting: at least 4 people must say yes (it was 3).
--
-- Still 4 to open, 8 at most, late joiners during the first two days.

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
 end loop;
end $$;
revoke all on function private.week_tick() from public,anon,authenticated;
