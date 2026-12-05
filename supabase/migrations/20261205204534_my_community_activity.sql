-- Only the signed-in member's visible discussion interactions cross the
-- private schema boundary. Feed items continue to use their existing RLS.
create index discussion_interactions_likes_by_member
  on private.discussion_interactions (user_id, created_at desc, topic_id desc)
  where kind = 'like';

create index likes_by_member_activity
  on public.likes (user_id, created_at desc, item_id desc);

create function private.my_discussion_activity(
  p_kind text, p_before timestamptz, p_before_key text
) returns table (item_type text, id text, title jsonb, acted_at timestamptz, cursor_key text)
language sql stable security definer set search_path = '' as $$
  select 'discussion'::text, t.id::text, to_jsonb(t.title), i.created_at,
    'discussion:' || t.id::text
  from private.discussion_interactions i
  join public.community_posts t on t.id = i.topic_id
  where i.user_id = (select auth.uid())
    and i.kind = p_kind
    and private.discussion_topic_visible(t.id)
    and (p_before is null or
      (i.created_at, 'discussion:' || t.id::text) < (p_before, p_before_key))
  order by i.created_at desc, ('discussion:' || t.id::text) desc
  limit 11;
$$;

create function public.my_community_activity(
  p_kind text, p_before timestamptz default null, p_before_key text default null
) returns table (item_type text, id text, title jsonb, acted_at timestamptz, cursor_key text)
language plpgsql stable security invoker set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not_allowed'; end if;
  if p_kind is null or p_kind not in ('like', 'save') then raise exception 'invalid_action'; end if;
  if (p_before is null) <> (p_before_key is null) then raise exception 'invalid_cursor'; end if;

  return query
    with member_actions as (
      select l.item_id, l.created_at
      from public.likes l
      where p_kind = 'like' and l.user_id = (select auth.uid())
      union all
      select s.item_id, s.created_at
      from public.saved_items s
      where p_kind = 'save' and s.user_id = (select auth.uid())
    ), items as (
      select case when c.id like 'testimony-%' then 'testimony' else 'story' end as item_type,
        c.id, c.data->'title' as title, a.created_at as acted_at, 'story:' || c.id as cursor_key
      from member_actions a join public.content_items c on c.id = a.item_id
      where c.kind = 'feed' and c.published
        and (p_before is null or (a.created_at, 'story:' || c.id) < (p_before, p_before_key))
      union all
      select d.item_type, d.id, d.title, d.acted_at, d.cursor_key
      from private.my_discussion_activity(p_kind, p_before, p_before_key) d
    )
    select a.item_type, a.id, a.title, a.acted_at, a.cursor_key
    from items a
    order by a.acted_at desc, a.cursor_key desc
    limit 11;
end;
$$;

revoke all on function private.my_discussion_activity(text,timestamptz,text),
  public.my_community_activity(text,timestamptz,text) from public, anon, authenticated;
grant execute on function private.my_discussion_activity(text,timestamptz,text),
  public.my_community_activity(text,timestamptz,text) to authenticated;
