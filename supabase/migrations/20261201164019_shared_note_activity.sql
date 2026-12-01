-- Distinguish shares through event='shared', retaining the installed clients'
-- study activity kind and reading destination. Updates do not send new alerts.
create function private.study_note_share_notice() returns trigger
language plpgsql security definer set search_path='' as $$
declare i private.study_plan_invites; peer uuid;
begin
 if tg_table_name='study_group_notes' then
  if not private.study_group_access(new.group_id,new.author) then return new; end if;
  insert into private.activity_notices(recipient,actor,kind,target,source)
  select m.user_id,new.author,'study_comment',new.group_id::text,'shared:'||new.id::text
  from private.study_reading_members m where m.group_id=new.group_id and m.user_id<>new.author
  and private.study_group_access(new.group_id,m.user_id) on conflict do nothing;
 else
  select * into i from private.study_plan_invites where id=new.invitation and status='accepted';
  if i.id is null or new.author not in(i.inviter,i.invitee) then return new; end if;
  peer:=case when new.author=i.inviter then i.invitee else i.inviter end;
  if exists(select 1 from private.suspensions where user_id in(peer,new.author))
  or exists(select 1 from private.friend_blocks where (actor=peer and target=new.author) or (actor=new.author and target=peer)) then return new; end if;
  insert into private.activity_notices(recipient,actor,kind,target,source)
  values(peer,new.author,'study_comment',i.id::text,'shared:'||new.id::text) on conflict do nothing;
 end if;
 return new;
end;$$;
revoke all on function private.study_note_share_notice() from public,anon,authenticated;
create trigger study_group_note_shared after insert on private.study_group_notes for each row execute function private.study_note_share_notice();
create trigger study_pair_note_shared after insert on private.study_shared_notes for each row execute function private.study_note_share_notice();

alter function private.study_activity_visible(uuid,text,text,text) rename to study_activity_before_note_shares;
revoke all on function private.study_activity_before_note_shares(uuid,text,text,text) from public,anon,authenticated;
create function private.study_activity_visible(p_user uuid,p_kind text,p_target text,p_source text) returns boolean
language plpgsql stable security definer set search_path='' as $$
begin
 if p_kind='study_comment' and left(p_source,7)='shared:' then
  return exists(select 1 from private.study_group_notes s where s.id::text=substring(p_source from 8) and s.group_id::text=p_target
   and private.study_group_access(s.group_id,p_user) and private.study_group_access(s.group_id,s.author))
  or exists(select 1 from private.study_shared_notes s join private.study_plan_invites i on i.id=s.invitation
   where s.id::text=substring(p_source from 8) and i.id::text=p_target and i.status='accepted'
   and p_user in(i.inviter,i.invitee) and s.author in(i.inviter,i.invitee)
   and not exists(select 1 from private.suspensions where user_id in(i.inviter,i.invitee))
   and not exists(select 1 from private.friend_blocks where (actor=i.inviter and target=i.invitee) or (actor=i.invitee and target=i.inviter)));
 end if;
 return private.study_activity_before_note_shares(p_user,p_kind,p_target,p_source);
end;$$;
revoke all on function private.study_activity_visible(uuid,text,text,text) from public,anon,authenticated;

create or replace function private.activity_snapshot_v4() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare base jsonb; enriched jsonb;
begin
 base:=private.activity_snapshot_v3();
 select coalesce(jsonb_agg(case when x.value->>'kind' in('study_invitation','study_comment') then
  x.value||jsonb_build_object('name',d.name,'plan',coalesce(g.plan,i.plan),
   'event',case when n.kind='study_comment' and left(n.source,7)='shared:' then 'shared'
   when n.kind='study_comment' then 'comment' when n.source like '%:accepted:%' then 'accepted' else 'invited' end)
  else x.value end order by x.ordinality),'[]'::jsonb)
 into enriched from jsonb_array_elements(base->'items') with ordinality x(value,ordinality)
 left join private.activity_notices n on n.id::text=x.value->>'id' and n.recipient=auth.uid()
 left join private.friend_directory d on d.user_id=n.actor
 left join private.study_reading_groups g on g.id::text=n.target
 left join private.study_plan_invites i on i.id::text=n.target;
 return jsonb_set(base,'{items}',enriched);
end;$$;
revoke all on function private.activity_snapshot_v4() from public,anon;
grant execute on function private.activity_snapshot_v4() to authenticated;
-- The existing activity push queue rechecks visibility before sending: removed
-- shares and former/blocked members cannot receive stale alerts. No note text
-- enters a notice or push. No backfill or alerts for historical shares.
