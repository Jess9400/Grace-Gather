-- Discussion posts and replies show at once and are checked right after.
--
-- The same order the seven-day groups got in 20261208140000: a post appears
-- the moment it is sent, the safety check runs straight after, and a post
-- the check does not pass is taken back out and goes to the moderators.
-- The founders asked for this on 8 December 2026, so that nothing waits on a
-- person to approve it by hand.
--
-- What keeps the window small:
--  * only someone who has allowed AI checks, has a confirmed email and is not
--    suspended is shown at once; anyone else's post waits for review as before;
--  * someone with three posts still unchecked gets no head start until those
--    are checked;
--  * a reply is shown at once only under a discussion that is itself showing;
--  * the existing second look six hours after publication still applies.
--
-- The community-moderate function and the app need no change. Apply by hand
-- like every migration (docs/operations/pending-server-steps.md); safe to
-- run again. To go back: drop trigger community_publish_first on public.community_posts;

create or replace function private.community_publish_first() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.status='pending' and new.reviewed_at is null
     and public.ai_community_permission_for(new.author)
     and exists(select 1 from auth.users u where u.id=new.author and u.email_confirmed_at is not null)
     and not exists(select 1 from private.suspensions s where s.user_id=new.author)
     and (new.parent is null or exists(select 1 from public.community_posts r where r.id=new.parent and r.status='approved'))
     and (select count(*) from public.community_posts p
          where p.author=new.author and p.status='approved' and p.reviewed_at is null
            and p.created_at>now()-interval '1 day')<3
  then
    new.status := 'approved';
  end if;
  return new;
end;
$$;
revoke all on function private.community_publish_first() from public,anon,authenticated;
drop trigger if exists community_publish_first on public.community_posts;
create trigger community_publish_first before insert on public.community_posts
for each row execute function private.community_publish_first();

-- Both unchanged from 20261104190000_community_agent.sql except that the
-- writer's own post, showing but not yet checked, can be checked, and a
-- passing check then marks it as checked.
create or replace function public.community_auto_candidate(p_post uuid,p_actor uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',p.id,'title',p.title,'body',p.body,'perspective',p.perspective,
 'context',(select left(body,2000) from public.community_posts where id=p.parent),
 'report',(select reason from public.community_reports where post_id=p.id and reporter=p_actor and not resolved))
 from public.community_posts p where p.id=p_post
 and exists(select 1 from auth.users where id=p_actor and email_confirmed_at is not null)
 and not exists(select 1 from private.suspensions where user_id in (p_actor,p.author))
 and ((p.author=p_actor and p.status='pending' and p.reviewed_at is null)
  or (p.author=p_actor and p.status='approved' and p.reviewed_at is null and p.created_at>now()-interval '1 day')
  or (p.status='approved' and exists(select 1 from public.community_reports where post_id=p.id and reporter=p_actor and not resolved)));
$$;
create or replace function public.community_auto_result(p_post uuid,p_actor uuid,p_publish boolean,p_flags text[],p_summary text) returns text language plpgsql security definer set search_path='' as $$
declare target public.community_posts; allowed boolean;
begin
 if p_publish is null or p_flags is null or p_summary is null or char_length(trim(p_summary)) not between 1 and 600
 or not p_flags <@ array['abuse','threat','hate','sexual_exploitation','privacy','spam','self_harm','needs_context','scam','harmful_advice']::text[] then raise exception 'invalid_screening';end if;
 select * into target from public.community_posts where id=p_post for update;
 if target.id is null or public.community_auto_candidate(p_post,p_actor) is null then return 'unchanged';end if;
 allowed:=p_publish and cardinality(p_flags)=0;
 if target.parent is not null and not exists(select 1 from public.community_posts where id=target.parent and status='approved') then allowed:=false;end if;
 if not allowed then
  update public.community_posts set status='pending',reviewed_at=now() where id=p_post;
 elsif target.status='pending' or (target.author=p_actor and target.reviewed_at is null) then
  -- Also confirms a post that was already showing while it waited for this check.
  update public.community_posts set status='approved',reviewed_at=now() where id=p_post;
 else
  update public.community_reports set resolved=true,resolved_at=now() where post_id=p_post and reporter=p_actor;
 end if;
 insert into private.community_screening(post_id,flags,summary) values(p_post,p_flags,p_summary) on conflict(post_id) do update set flags=excluded.flags,summary=excluded.summary,created_at=now();
 insert into private.community_audit(actor,post_id,action) values(p_actor,p_post,case when not allowed then 'auto_hold' when target.status='approved' and not (target.author=p_actor and target.reviewed_at is null) then 'auto_keep' else 'auto_publish' end);
 return case when allowed then 'approved' else 'held' end;
end;$$;
revoke all on function public.community_auto_candidate(uuid,uuid),public.community_auto_result(uuid,uuid,boolean,text[],text) from public,anon,authenticated;
grant execute on function public.community_auto_candidate(uuid,uuid),public.community_auto_result(uuid,uuid,boolean,text[],text) to service_role;
