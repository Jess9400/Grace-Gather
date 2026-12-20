-- A link opens one reviewed public thread. Members continue to use the
-- authenticated snapshot, including their own blocks and reports.
create function private.shared_discussion(p_topic uuid, p_before uuid default null)
returns jsonb language sql stable security definer set search_path = '' as $$
  with root as (
    select id, title, body, verse_id, reference from public.community_posts p
    where p.id = p_topic and p.parent is null and p.status = 'approved'
      and p.reviewed_at is not null
      and not exists (select from private.suspensions s where s.user_id = p.author)
  ), candidates as materialized (
    select r.id, r.body, r.created_at
    from root join public.community_posts r on r.parent = root.id
    where r.status = 'approved' and r.reviewed_at is not null
      and not exists (select from private.suspensions s where s.user_id = r.author)
      and (p_before is null or (r.created_at, r.id) < (
        select a.created_at, a.id from public.community_posts a
        where a.id = p_before and a.parent = root.id and a.status = 'approved'
          and a.reviewed_at is not null
          and not exists (select from private.suspensions s where s.user_id = a.author)
      ))
    order by r.created_at desc, r.id desc limit 41
  ), page as (
    select * from candidates order by created_at desc, id desc limit 40
  )
  select jsonb_build_object(
    'title', title, 'body', body, 'verseId', verse_id, 'reference', reference,
    'comments', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'body', body)
      order by created_at, id) from page), '[]'::jsonb),
    'nextCursor', case when (select count(*) from candidates) > 40
      then (select id from page order by created_at, id limit 1) end
  ) from root;
$$;
create function public.shared_discussion(p_topic uuid, p_before uuid default null)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select private.shared_discussion(p_topic, p_before);
$$;
revoke all on function private.shared_discussion(uuid,uuid), public.shared_discussion(uuid,uuid) from public, authenticated;
grant execute on function private.shared_discussion(uuid,uuid) to anon;
grant execute on function public.shared_discussion(uuid,uuid) to anon;

-- Only the translation service may resolve IDs. Never accept visitor text,
-- even when the caller supplies an otherwise valid public discussion ID.
create function public.shared_translation_sources(p_topic uuid, p_items jsonb)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',p.id,'source',item.source,
    'text',case when item.source='community_title' then p.title else p.body end
  )), '[]'::jsonb)
  from jsonb_to_recordset(p_items) as item(id uuid,source text)
  join public.community_posts p on p.id=item.id
  join public.community_posts root on root.id=p_topic and root.parent is null
    and (p.id=root.id or p.parent=root.id)
  join private.ai_community_permission a on a.user_id=p.author
    and a.allowed and a.community_version='community-ai-2026-11-14'
  where root.status='approved' and root.reviewed_at is not null
    and p.status='approved' and p.reviewed_at is not null
    and (item.source='community_body' or (item.source='community_title' and p.id=root.id))
    and not exists (select from private.suspensions where user_id in (p.author,root.author))
    and jsonb_array_length(p_items) between 1 and 6;
$$;

-- Anonymous traffic has a separate, bounded pool. No text or IP is stored.
create table private.shared_translation_usage (
  bucket timestamptz primary key, requests integer not null
);
alter table private.shared_translation_usage enable row level security;
revoke all on private.shared_translation_usage from public,anon,authenticated;
create function public.reserve_shared_translation() returns boolean
language plpgsql security definer set search_path='' as $$
declare minute_start timestamptz := date_trunc('minute',clock_timestamp());
begin
  perform pg_advisory_xact_lock(75590);
  delete from private.shared_translation_usage where bucket <= minute_start - interval '1 day';
  if (select sum(requests) from private.shared_translation_usage) >= 2000
    or (select requests from private.shared_translation_usage where bucket=minute_start) >= 60
    then return false; end if;
  insert into private.shared_translation_usage values(minute_start,1)
    on conflict(bucket) do update set requests=private.shared_translation_usage.requests+1;
  return true;
end $$;
revoke all on function public.reserve_shared_translation(), public.shared_translation_sources(uuid,jsonb)
  from public,anon,authenticated;
grant execute on function public.reserve_shared_translation(), public.shared_translation_sources(uuid,jsonb)
  to service_role;
