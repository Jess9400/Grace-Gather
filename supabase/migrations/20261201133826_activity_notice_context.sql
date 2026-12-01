-- Enrich only rows already authorized by v3. Older clients keep their snapshot.
create function private.activity_snapshot_v4() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare base jsonb; enriched jsonb;
begin
 base := private.activity_snapshot_v3();
 select coalesce(jsonb_agg(
   case when x.value->>'kind' in ('study_invitation','study_comment') then
     x.value || jsonb_build_object(
       'name',d.name,'plan',coalesce(g.plan,i.plan),
       'event',case when n.kind='study_comment' then 'comment'
                    when n.source like '%:accepted:%' then 'accepted' else 'invited' end)
   else x.value end order by x.ordinality),'[]'::jsonb)
 into enriched
 from jsonb_array_elements(base->'items') with ordinality x(value,ordinality)
 left join private.activity_notices n on n.id::text=x.value->>'id' and n.recipient=auth.uid()
 left join private.friend_directory d on d.user_id=n.actor
 left join private.study_reading_groups g on g.id::text=n.target
 left join private.study_plan_invites i on i.id::text=n.target;
 return jsonb_set(base,'{items}',enriched);
end $$;
revoke all on function private.activity_snapshot_v4() from public,anon;
grant execute on function private.activity_snapshot_v4() to authenticated;
create function public.activity_snapshot_v4() returns jsonb
language sql stable security invoker set search_path='' as $$
 select private.activity_snapshot_v4();
$$;
revoke all on function public.activity_snapshot_v4() from public,anon;
grant execute on function public.activity_snapshot_v4() to authenticated;

-- Editorial excerpts can only be set by a backend process for the same
-- published, allowlisted source. No authenticated client gains write access.
create function public.story_set_excerpt(p_id text,p_url text,p_excerpt text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if p_url !~ '^https://christianfaithstories[.]org/wp-content/uploads/[0-9]{4}/[0-9]{2}/[a-zA-Z0-9%._-]+[.]pdf$'
 or p_excerpt is null or length(btrim(p_excerpt)) not between 1 and 500 then
  raise exception 'invalid_excerpt';
 end if;
 update public.content_items set data=jsonb_set(data,'{summary}',coalesce(data->'summary','{}'::jsonb)||jsonb_build_object('en',btrim(p_excerpt)))
 where id=p_id and kind='feed' and published and data->>'origin'='publisher' and data->>'url'=p_url
 and (coalesce(data->'summary'->>'en','')='' or data->'summary'->>'en' ~* '^A devotional story by .+, shared by .+[.]$');
end $$;
revoke all on function public.story_set_excerpt(text,text,text) from public,anon,authenticated;
grant execute on function public.story_set_excerpt(text,text,text) to service_role;
