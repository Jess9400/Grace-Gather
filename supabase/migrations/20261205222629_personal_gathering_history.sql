-- Store proof of joining separately from a reservation, which may be removed on exit.
create table private.gathering_attendance (
  user_id uuid not null references auth.users(id) on delete cascade,
  gathering_id uuid not null references public.gatherings(id) on delete cascade,
  attended_at timestamptz not null default now(),
  primary key (user_id, gathering_id)
);
create index gathering_attendance_by_gathering on private.gathering_attendance (gathering_id);
alter table private.gathering_attendance enable row level security;
revoke all on private.gathering_attendance from public, anon, authenticated;

-- Only the Edge Function can write after confirming a participant in LiveKit.
create function public.record_gathering_attendance(p_user uuid, p_gathering uuid)
returns void language sql security definer set search_path = '' as $$
  insert into private.gathering_attendance(user_id, gathering_id)
  select p_user, g.id
  from public.gatherings g
  where g.id = p_gathering and g.status = 'published'
    and g.starts_at <= now() and g.ends_at > now()
    and (g.host_id = p_user or exists (
      select 1 from public.memberships m where m.gathering_id = g.id and m.user_id = p_user
    ))
    and not exists (
      select 1 from private.gathering_bans b where b.gathering_id = g.id and b.user_id = p_user
    )
  on conflict (user_id, gathering_id) do nothing;
$$;
revoke all on function public.record_gathering_attendance(uuid,uuid) from public, anon, authenticated;
grant execute on function public.record_gathering_attendance(uuid,uuid) to service_role;

-- Preserve a private label and date when an opened chat group leaves the active list.
-- No chat content or group roster is retained here.
create table private.week_group_history (
  user_id uuid not null references auth.users(id) on delete cascade,
  group_id uuid not null,
  topic text not null,
  left_at timestamptz not null,
  primary key (user_id, group_id)
);
alter table private.week_group_history enable row level security;
revoke all on private.week_group_history from public, anon, authenticated;

create function private.archive_week_group_membership()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'week_groups' then
    if old.status = 'open' and old.ends_at is not null then
      insert into private.week_group_history (user_id, group_id, topic, left_at)
      select m.user_id, old.id, old.topic, least(now(), old.ends_at)
      from private.week_members m join auth.users u on u.id = m.user_id
      where m.group_id = old.id
      on conflict (user_id, group_id) do update
      set left_at = greatest(week_group_history.left_at, excluded.left_at);
    end if;
  else
    insert into private.week_group_history (user_id, group_id, topic, left_at)
    select old.user_id, g.id, g.topic, least(now(), g.ends_at)
    from private.week_groups g
    where g.id = old.group_id and g.status = 'open' and g.ends_at is not null
      and exists (select 1 from auth.users u where u.id = old.user_id)
    on conflict (user_id, group_id) do update
    set left_at = greatest(week_group_history.left_at, excluded.left_at);
  end if;
  return old;
end;
$$;
revoke all on function private.archive_week_group_membership() from public, anon, authenticated;
create trigger archive_departing_week_member before delete on private.week_members
  for each row execute function private.archive_week_group_membership();
create trigger archive_closing_week_group before delete on private.week_groups
  for each row execute function private.archive_week_group_membership();

create function private.personal_gathering_history(p_before timestamptz, p_before_key text)
returns table (item_type text, id text, title jsonb, acted_at timestamptz, cursor_key text)
language sql stable security definer set search_path = '' as $$
  with own_membership as (
    select w.id, w.topic, w.ends_at, w.settled
    from private.week_members m
    join private.week_groups w on w.id = m.group_id
    where m.user_id = (select auth.uid()) and w.status = 'open'
  ), finished_groups as (
    select id, topic, ends_at as left_at
    from own_membership where settled and ends_at <= now()
    union all
    select h.group_id, h.topic, h.left_at
    from private.week_group_history h
    where h.user_id = (select auth.uid())
      and not exists (select 1 from own_membership m where m.id = h.group_id)
  ), items as (
    select 'gathering'::text as item_type, g.id::text as id, g.title, a.attended_at as acted_at,
      'gathering:' || g.id::text as cursor_key
    from private.gathering_attendance a join public.gatherings g on g.id = a.gathering_id
    where a.user_id = (select auth.uid())
      and (g.status = 'ended' or (g.status = 'published' and g.ends_at <= now()))
    union all
    select 'chat_group', f.id::text, to_jsonb(f.topic), f.left_at, 'chat_group:' || f.id::text
    from finished_groups f
  )
  select i.item_type, i.id, i.title, i.acted_at, i.cursor_key from items i
  where (p_before is null and p_before_key is null)
    or (i.acted_at, i.cursor_key) < (p_before, p_before_key)
  order by i.acted_at desc, i.cursor_key desc
  limit 11;
$$;
create function public.my_gathering_history(
  p_before timestamptz default null, p_before_key text default null
)
returns table (item_type text, id text, title jsonb, acted_at timestamptz, cursor_key text)
language sql stable security invoker set search_path = '' as $$
  select * from private.personal_gathering_history(p_before,p_before_key);
$$;
revoke all on function private.personal_gathering_history(timestamptz,text),
  public.my_gathering_history(timestamptz,text) from public, anon, authenticated;
grant execute on function private.personal_gathering_history(timestamptz,text),
  public.my_gathering_history(timestamptz,text) to authenticated;
