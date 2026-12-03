-- A human decision supersedes the automatic six-hour recheck, for every
-- moderator. Keep the original decision/audit; do not silently republish items.
create function private.settle_moderation_recheck(p_kind text,p_id text)
returns void language plpgsql security definer set search_path='' as $$
begin
  update private.moderation_rechecks set state='skipped',lease_id=null,lease_until=null
    where kind=p_kind and source_id=p_id;
  delete from private.safety_review_flags where kind=p_kind and source_id=p_id;
  update private.moderator_push_queue set state='cancelled'
    where category=p_kind and source_id=p_id and state='pending';
end $$;
revoke all on function private.settle_moderation_recheck(text,text) from public,anon,authenticated;

create or replace function private.enqueue_moderation_recheck()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_kind text:=tg_argv[0]; expected text:=case when tg_argv[0]='testimony' then 'published' else 'approved' end;
begin
  -- Authenticated staff review RPCs run with the moderator's verified identity.
  -- Automatic screening uses the service role, without a member auth.uid().
  if tg_op='UPDATE' and new.status::text in (expected,'rejected','removed')
     and auth.uid() is not null and private.is_staff() then
    perform private.settle_moderation_recheck(v_kind,new.id::text);
    return new;
  end if;
  if new.status::text<>expected then return new; end if;
  if tg_op='UPDATE' and old.status::text=new.status::text then return new; end if;
  insert into private.moderation_rechecks(kind,source_id) values(v_kind,new.id::text)
    on conflict(kind,source_id) do update set due_at=now()+interval '6 hours',lease_id=null,lease_until=null,attempts=0,state='pending';
  return new;
end $$;

-- Confession decisions use a service-only RPC; its atomic audit distinguishes
-- a human decision from auto_approved and records the actual moderator.
create function private.confession_human_review_complete()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.action in ('approved','rejected') and new.target is not null
     and exists(select 1 from private.staff where user_id=new.actor)
     and not exists(select 1 from private.suspensions where user_id=new.actor) then
    perform private.settle_moderation_recheck('confession',new.target);
  end if;
  return new;
end $$;
revoke all on function private.confession_human_review_complete() from public,anon,authenticated;
create trigger confession_human_review_complete after insert on public.confession_audit
  for each row execute function private.confession_human_review_complete();

-- All writers lock the content before its job. This prevents a recheck that
-- was already running from undoing a newer human decision or deadlocking it.
do $$
declare fn text; signature regprocedure; old_head text; new_head text;
begin
  foreach signature in array array[
    'public.moderation_recheck_finish(uuid,uuid,jsonb,text)'::regprocedure,
    'public.moderation_recheck_finish_priority(uuid,uuid,jsonb,text,boolean)'::regprocedure
  ] loop
    fn:=pg_get_functiondef(signature);
    old_head:='select * into j from private.moderation_rechecks where id=p_job for update;';
    new_head:='select * into j from private.moderation_rechecks where id=p_job;
      if not found then return false; end if;
      if j.kind=''confession'' then perform 1 from public.confessions where id=j.source_id for update;
      elsif j.kind=''discussion'' then perform 1 from public.community_posts where id::text=j.source_id for update;
      elsif j.kind=''prayer'' then perform 1 from private.prayer_requests where id::text=j.source_id for update;
      elsif j.kind=''testimony'' then perform 1 from private.testimonies where id::text=j.source_id for update;
      elsif j.kind=''comment'' then perform 1 from public.comments where id::text=j.source_id for update;
      elsif j.kind=''giving'' then perform 1 from public.pay_forward_submissions where id::text=j.source_id for update;
      end if;
      select * into j from private.moderation_rechecks where id=p_job for update;';
    if position(old_head in fn)=0 then raise exception 'Unexpected recheck function: %',signature; end if;
    execute replace(fn,old_head,new_head);
  end loop;
end $$;

-- Cancel unsent alerts for resolved content, without touching phone-delivered
-- alerts or altering an unresolved item. There is no private-text backfill.
update private.moderator_push_queue set state='cancelled'
  where state='pending' and not private.moderation_item_pending(category,source_id);
