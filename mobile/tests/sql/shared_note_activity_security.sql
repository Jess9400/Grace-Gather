-- Isolated fixture only; fake accounts exist exclusively in the disposable DB.
begin;
insert into private.friend_directory values('00000000-0000-0000-0000-000000000001','Reader A');
insert into private.study_reading_groups values('10000000-0000-0000-0000-000000000000',0);
insert into private.study_reading_members values
('10000000-0000-0000-0000-000000000000','00000000-0000-0000-0000-000000000001','accepted'),
('10000000-0000-0000-0000-000000000000','00000000-0000-0000-0000-000000000002','accepted'),
('10000000-0000-0000-0000-000000000000','00000000-0000-0000-0000-000000000003','pending');
insert into private.study_group_notes values('20000000-0000-0000-0000-000000000000','10000000-0000-0000-0000-000000000000','00000000-0000-0000-0000-000000000001','Secret note body');
do $$declare n private.activity_notices; j jsonb;begin
 assert (select count(*) from private.activity_notices)=1,'Author/pending member notified';
 select * into n from private.activity_notices;
 assert n.recipient='00000000-0000-0000-0000-000000000002';
 assert n.source='shared:20000000-0000-0000-0000-000000000000';
 assert (select count(*) from private.test_push_queue)=1,'Existing activity trigger did not run';
 assert private.study_activity_visible(n.recipient,n.kind,n.target,n.source);
 perform set_config('request.jwt.claim.sub',n.recipient::text,true);
 j:=private.activity_snapshot_v4();
 assert j->'items'->0->>'event'='shared'; assert j->'items'->0->>'name'='Reader A';
 assert j->'items'->0 ? 'created_at'; assert position('Secret note body' in j::text)=0,'Private text entered inbox';
end$$;
update private.study_group_notes set body='Updated copy';
do $$begin assert (select count(*) from private.activity_notices)=1,'Editing spammed alerts';end$$;
insert into private.friend_blocks values('00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000001');
do $$begin assert not (select private.study_activity_visible(recipient,kind,target,source) from private.activity_notices),'Block failed to revoke visibility';end$$;
delete from private.friend_blocks;
update private.study_reading_members set status='revoked' where user_id='00000000-0000-0000-0000-000000000002';
do $$begin assert not (select private.study_activity_visible(recipient,kind,target,source) from private.activity_notices),'Leaving failed to revoke visibility';end$$;
update private.study_reading_members set status='accepted' where user_id='00000000-0000-0000-0000-000000000002';
delete from private.study_group_notes;
do $$begin assert not (select private.study_activity_visible(recipient,kind,target,source) from private.activity_notices),'Unsharing failed to revoke visibility';end$$;
-- Multiple accepted readers each get one notice, while pending users did not.
update private.study_reading_members set status='accepted' where user_id='00000000-0000-0000-0000-000000000003';
insert into private.study_group_notes values('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000000','00000000-0000-0000-0000-000000000001','Another secret');
do $$begin
 assert (select count(*) from private.activity_notices where source='shared:20000000-0000-0000-0000-000000000001')=2,'Accepted group recipients missing';
end$$;
insert into private.suspensions values('00000000-0000-0000-0000-000000000003');
do $$begin
 assert not private.study_activity_visible('00000000-0000-0000-0000-000000000003','study_comment','10000000-0000-0000-0000-000000000000','shared:20000000-0000-0000-0000-000000000001'),'Suspended member retained access';
end$$;
-- Older one-to-one rooms also receive one notice, with the same access rules.
insert into private.study_plan_invites values('30000000-0000-0000-0000-000000000000','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002',1,'accepted');
insert into private.study_shared_notes values('40000000-0000-0000-0000-000000000000','30000000-0000-0000-0000-000000000000','00000000-0000-0000-0000-000000000001','Legacy secret');
do $$declare n private.activity_notices;begin
 select * into n from private.activity_notices where source='shared:40000000-0000-0000-0000-000000000000';
 assert n.id is not null; assert private.study_activity_visible(n.recipient,n.kind,n.target,n.source);
 assert not private.study_activity_visible('00000000-0000-0000-0000-000000000003',n.kind,n.target,n.source),'Outsider saw pair note';
end$$;
update private.study_plan_invites set status='revoked';
do $$begin assert not (select private.study_activity_visible(recipient,kind,target,source) from private.activity_notices where source='shared:40000000-0000-0000-0000-000000000000');end$$;
do $$begin
 assert not has_function_privilege('anon','public.activity_snapshot_v4()','execute');
 assert not has_function_privilege('authenticated','private.study_note_share_notice()','execute');
end$$;
rollback;
