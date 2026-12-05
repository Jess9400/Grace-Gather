-- Navigate beyond the existing discussion snapshot's most recent comments.
-- The cursor is a comment ID from the same thread. Public moderation and
-- block rules still apply to every comment on the page.
create function private.community_older_comments(p_topic uuid, p_before uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  with cursor_post as (
    select r.created_at, r.id
    from public.community_posts r
    join public.community_posts root on root.id = r.parent
    where r.id = p_before
      and root.id = p_topic and root.parent is null and root.status = 'approved'
      and auth.uid() is not null and private.community_readable(root.id)
  ), candidates as materialized (
    select r.id, r.author, r.alias, r.body, r.status, r.perspective, r.created_at
    from public.community_posts r
    cross join cursor_post anchor
    where r.parent = p_topic and r.status = 'approved'
      and (r.created_at, r.id) < (anchor.created_at, anchor.id)
      and private.community_readable(r.id)
      and not exists (select 1 from public.blocks b
        where b.user_id = auth.uid() and b.blocked_user_id = r.author)
      and not exists (select 1 from private.suspensions s where s.user_id = r.author)
      and not exists (select 1 from public.community_reports rep
        where rep.reporter = auth.uid() and rep.post_id = r.id and not rep.resolved)
    order by r.created_at desc, r.id desc limit 41
  ), page as (
    select * from candidates order by created_at desc, id desc limit 40
  )
  select jsonb_build_object(
    'comments', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'author', author, 'name', alias, 'body', body,
        'status', status, 'perspective', perspective
      ) order by created_at, id) from page
    ), '[]'::jsonb),
    'nextCursor', case when (select count(*) from candidates) > 40
      then (select id from page order by created_at, id limit 1) end
  );
$$;
create function public.community_older_comments(p_topic uuid, p_before uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
  select private.community_older_comments(p_topic, p_before);
$$;
revoke all on function private.community_older_comments(uuid,uuid),
  public.community_older_comments(uuid,uuid) from public,anon;
grant execute on function private.community_older_comments(uuid,uuid),
  public.community_older_comments(uuid,uuid) to authenticated;

-- Match the archive cursor at the boundary even when timestamps are equal.
create or replace function public.community_snapshot(p_topic uuid default null) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb; mod boolean:=private.community_moderator();
begin
 if auth.uid() is null then raise exception 'unauthorized';end if;
 with selected_reports as (
  select * from public.community_reports where reporter=auth.uid() or (mod and not resolved)
  order by case when mod and not resolved then 0 else 1 end,
   case when mod and not resolved then created_at end asc,created_at desc,id limit 100
 ), roots as (
  select p.* from public.community_posts p where p.parent is null and private.community_readable(p.id)
  and (p.id in (select id from public.community_posts where parent is null and status='approved' and private.community_readable(id) order by created_at desc,id limit 30)
   or p.id=p_topic
   or p.id in (select coalesce(parent,id) from public.community_posts where author=auth.uid() order by created_at desc,id limit 30)
   or (mod and p.id in (select coalesce(parent,id) from public.community_posts where status='pending' order by created_at desc,id limit 30))
   or (mod and p.id in (select coalesce(p2.parent,p2.id) from public.community_posts p2 join selected_reports r on r.post_id=p2.id)))
 ), serialized as (
  select p.created_at,p.id,jsonb_build_object('id',p.id,'author',p.author,'name',p.alias,'title',p.title,'body',p.body,'status',p.status,'perspective',p.perspective,'verseId',p.verse_id,'reference',p.reference,
   'screening',case when mod then (select jsonb_build_object('flags',flags,'summary',summary,'createdAt',created_at) from private.community_screening where post_id=p.id) else null end,
   'replies',coalesce((select jsonb_agg(reply order by created_at,id) from (
    select r.created_at,r.id,jsonb_build_object('id',r.id,'author',r.author,'name',r.alias,'body',r.body,'status',r.status,'perspective',r.perspective,
     'screening',case when mod then (select jsonb_build_object('flags',flags,'summary',summary,'createdAt',created_at) from private.community_screening where post_id=r.id) else null end) reply
    from public.community_posts r where r.parent=p.id and private.community_readable(r.id) and (
     r.id in (select id from public.community_posts where parent=p.id and status='approved' and private.community_readable(id) order by created_at desc,id desc limit 100)
     or r.id in (select id from public.community_posts where parent=p.id and author=auth.uid() order by created_at desc,id desc limit 30)
     or (mod and r.id in (select id from public.community_posts where parent=p.id and status='pending' order by created_at desc,id limit 30))
     or (mod and r.id in (select post_id from selected_reports))
    )
   ) limited),'[]'::jsonb)) topic from roots p
 )
 select jsonb_build_object('topics',coalesce((select jsonb_agg(topic order by created_at desc,id) from serialized),'[]'::jsonb),
  'blocked',coalesce((select jsonb_agg(blocked_user_id) from public.blocks where user_id=auth.uid()),'[]'::jsonb),
  'reports',coalesce((select jsonb_agg(jsonb_build_object('id',id,'postId',post_id,'reason',reason,'resolved',resolved) order by resolved,created_at,id) from selected_reports),'[]'::jsonb),
  'moderator',mod,'userId',auth.uid(),'limits',jsonb_build_object('topics',30,'repliesPerTopic',100,'ownSubmissions',30,'pendingQueue',30,'reports',100)) into result;
 return result;
end;$$;
