-- Disposable database only, after the moderation schema and new migration.
insert into private.staff values ('10000000-0000-0000-0000-000000000001'),('20000000-0000-0000-0000-000000000002');
create trigger recheck_confession after insert or update of status on public.confessions for each row execute function private.enqueue_moderation_recheck('confession');
create trigger recheck_discussion after insert or update of status on public.community_posts for each row execute function private.enqueue_moderation_recheck('discussion');
insert into public.confessions values ('test-confession','pending','30000000-0000-0000-0000-000000000003');
-- Service-side automatic approval still schedules the first safety check.
update public.confessions set status='approved' where id='test-confession';
do $$ begin
 if not exists(select 1 from private.moderation_rechecks where source_id='test-confession' and state='pending') then raise exception 'auto check missing'; end if;
end $$;
-- AI holds it, then a moderator explicitly approves it. A running older lease
-- must be invalidated even though confession review uses the service role.
update public.confessions set status='reported' where id='test-confession';
insert into private.safety_review_flags values ('confession','test-confession',now());
insert into private.moderator_push_queue values ('confession','test-confession','pending'),('confession','test-confession','sent');
update private.moderation_rechecks set lease_id='40000000-0000-0000-0000-000000000004',lease_until=now()+interval '4 minutes';
update public.confessions set status='approved' where id='test-confession';
insert into public.confession_audit values ('review-a','10000000-0000-0000-0000-000000000001','approved','test-confession','Checked the context',1);
do $$ declare result boolean; begin
 if not exists(select 1 from private.moderation_rechecks where source_id='test-confession' and state='skipped' and lease_id is null) then raise exception 'human decision not final'; end if;
 if exists(select 1 from private.safety_review_flags where source_id='test-confession') then raise exception 'stale priority'; end if;
 if exists(select 1 from private.moderator_push_queue where source_id='test-confession' and state='pending') then raise exception 'stale alert'; end if;
 if not exists(select 1 from private.moderator_push_queue where source_id='test-confession' and state='sent') then raise exception 'delivery history removed'; end if;
 select public.moderation_recheck_finish_priority(id,'40000000-0000-0000-0000-000000000004','{"id":"test-confession"}','hold',true) into result from private.moderation_rechecks where source_id='test-confession';
 if result then raise exception 'stale worker overrode human decision'; end if;
 if exists(select 1 from public.confessions where id='test-confession' and status<>'approved') then raise exception 'approval undone'; end if;
end $$;
-- Both moderators see the same status; a new member report remains reviewable.
set local request.jwt.claim.sub='20000000-0000-0000-0000-000000000002';
do $$ begin
 if private.moderation_item_pending('confession','test-confession') then raise exception 'second moderator sees stale item'; end if;
end $$;
set local request.jwt.claim.sub='';
update public.confessions set status='reported' where id='test-confession';
do $$ begin
 if not private.moderation_item_pending('confession','test-confession') then raise exception 'new report suppressed'; end if;
end $$;
-- Direct authenticated review RPCs settle the same queue for other features.
insert into public.community_posts(id,status) values('50000000-0000-0000-0000-000000000005','approved');
update public.community_posts set status='pending';
set local request.jwt.claim.sub='10000000-0000-0000-0000-000000000001';
update public.community_posts set status='approved';
do $$ begin
 if not exists(select 1 from private.moderation_rechecks where kind='discussion' and state='skipped') then raise exception 'discussion review rescheduled'; end if;
 if has_function_privilege('authenticated','private.settle_moderation_recheck(text,text)','execute') then raise exception 'member can stop checks'; end if;
end $$;
rollback;
