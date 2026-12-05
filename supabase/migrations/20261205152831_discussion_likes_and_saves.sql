create table private.discussion_interactions (
  user_id uuid not null references auth.users(id) on delete cascade,
  topic_id uuid not null references public.community_posts(id) on delete cascade,
  kind text not null check (kind in ('like','save')),
  created_at timestamptz not null default now(),
  primary key (user_id, topic_id, kind)
);
alter table private.discussion_interactions enable row level security;
revoke all on private.discussion_interactions from public, anon, authenticated;

-- Topic lookups serve like counts and cascade deletes. Bookmark lists order
-- by the time the signed-in member saved each topic.
create index discussion_interactions_topic on private.discussion_interactions(topic_id, kind);
create index discussion_interactions_bookmarks
  on private.discussion_interactions(user_id, created_at desc, topic_id desc) where kind='save';

create function private.discussion_topic_visible(p_topic uuid) returns boolean
language sql stable set search_path='' as $$
  select auth.uid() is not null and exists (
    select 1 from public.community_posts p
    where p.id=p_topic and p.parent is null and p.status='approved'
      and private.community_readable(p.id)
      and not exists (select 1 from public.blocks b
        where b.user_id=auth.uid() and b.blocked_user_id=p.author)
      and not exists (select 1 from public.community_reports r
        where r.reporter=auth.uid() and r.post_id=p.id and not r.resolved)
      and not exists (select 1 from private.suspensions s where s.user_id=p.author)
  );
$$;
revoke all on function private.discussion_topic_visible(uuid) from public, anon, authenticated;

create function private.discussion_interaction_counts(p_topics uuid[])
returns table (id uuid, likes bigint, liked boolean, saved boolean)
language sql stable security definer set search_path='' as $$
  select topic, count(i.user_id) filter (where i.kind='like'),
    coalesce(bool_or(i.user_id=auth.uid() and i.kind='like'),false),
    exists (select 1 from private.discussion_interactions s
      where s.user_id=auth.uid() and s.topic_id=topic and s.kind='save')
  from (select distinct topic from unnest(p_topics) as requested(topic)
    where cardinality(p_topics)<=30 and private.discussion_topic_visible(topic)) visible
  left join private.discussion_interactions i on i.topic_id=topic and i.kind='like'
  group by topic;
$$;

create function private.discussion_set_interaction(p_topic uuid,p_kind text,p_active boolean)
returns void language plpgsql security definer set search_path='' as $$
declare member uuid := auth.uid();
begin
  if member is null then raise exception 'not_allowed'; end if;
  if p_topic is null or p_kind is null or p_kind not in ('like','save') or p_active is null then
    raise exception 'invalid_action';
  end if;
  if p_active then
    if not private.can_participate() or not private.discussion_topic_visible(p_topic) then
      raise exception 'not_allowed';
    end if;
    insert into private.discussion_interactions(user_id,topic_id,kind) values(member,p_topic,p_kind)
    on conflict do nothing;
  else
    delete from private.discussion_interactions where user_id=member and topic_id=p_topic and kind=p_kind;
  end if;
end;
$$;

create function private.discussion_saved_topics(p_before timestamptz,p_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'not_allowed'; end if;
  if (p_before is null) <> (p_id is null) then raise exception 'invalid_cursor'; end if;
  return (
    with candidates as materialized (
      select i.topic_id,i.created_at
      from private.discussion_interactions i
      where i.user_id=auth.uid() and i.kind='save' and private.discussion_topic_visible(i.topic_id)
        and (p_before is null or (i.created_at,i.topic_id)<(p_before,p_id))
      order by i.created_at desc,i.topic_id desc limit 21
    ), page as (
      select * from candidates order by created_at desc,topic_id desc limit 20
    )
    select jsonb_build_object('topics',coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',p.id,'author',p.author,'name',p.alias,'title',p.title,'body',p.body,
        'status',p.status,'perspective',p.perspective,'verseId',p.verse_id,
        'reference',p.reference,'replies','[]'::jsonb
      ) order by s.created_at desc,s.topic_id desc)
      from page s join public.community_posts p on p.id=s.topic_id
    ),'[]'::jsonb),'nextCursor',case when (select count(*) from candidates)>20 then
      (select jsonb_build_object('before',created_at,'id',topic_id)
       from page order by created_at,topic_id limit 1)
    end)
  );
end;
$$;

create function public.discussion_interaction_counts(p_topics uuid[])
returns table (id uuid, likes bigint, liked boolean, saved boolean)
language sql stable security invoker set search_path='' as $$
  select * from private.discussion_interaction_counts(p_topics);
$$;
create function public.discussion_set_interaction(p_topic uuid,p_kind text,p_active boolean)
returns void language sql security invoker set search_path='' as $$
  select private.discussion_set_interaction(p_topic,p_kind,p_active);
$$;
create function public.discussion_saved_topics(p_before timestamptz default null,p_id uuid default null)
returns jsonb language sql stable security invoker set search_path='' as $$
  select private.discussion_saved_topics(p_before,p_id);
$$;

revoke all on function private.discussion_interaction_counts(uuid[]),
  private.discussion_set_interaction(uuid,text,boolean), private.discussion_saved_topics(timestamptz,uuid),
  public.discussion_interaction_counts(uuid[]), public.discussion_set_interaction(uuid,text,boolean),
  public.discussion_saved_topics(timestamptz,uuid) from public, anon;
grant execute on function private.discussion_interaction_counts(uuid[]),
  private.discussion_set_interaction(uuid,text,boolean), private.discussion_saved_topics(timestamptz,uuid),
  public.discussion_interaction_counts(uuid[]), public.discussion_set_interaction(uuid,text,boolean),
  public.discussion_saved_topics(timestamptz,uuid) to authenticated;
