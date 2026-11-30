-- Friend requests and accepted friendships appear in Notifications, with the
-- person's public friend name. Until now they only reached people who had
-- switched on phone alerts, and a friend link's owner was never told at all.
--
-- Phone alerts stay with the existing friendship alert (it opens Friends, which
-- older app versions understand), so notices of these kinds don't queue a
-- second, generic activity alert.
alter table private.activity_notices drop constraint activity_notices_kind_check;
alter table private.activity_notices add constraint activity_notices_kind_check check(kind in('confession_reply','discussion_reply','confession_thanks','study_invitation','study_comment','friend_request','friend_accepted'));

create function private.friend_activity_notice() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status='pending' and (tg_op='INSERT' or old.status is distinct from 'pending') then
  insert into private.activity_notices(recipient,actor,kind,target,source)
  values(new.recipient,new.sender,'friend_request',new.id::text,new.id::text||':request:'||new.updated_at::text) on conflict do nothing;
 elsif new.status='accepted' and (tg_op='INSERT' or old.status is distinct from 'accepted') then
  -- A friend link creates an accepted row from the person who opened it, so
  -- its owner (the recipient) is told. An accepted request tells its sender.
  insert into private.activity_notices(recipient,actor,kind,target,source)
  values(case when tg_op='INSERT' then new.recipient else new.sender end,
         case when tg_op='INSERT' then new.sender else new.recipient end,
         'friend_accepted',new.id::text,new.id::text||':accepted:'||new.updated_at::text) on conflict do nothing;
 end if;
 -- Once a request is answered, its request notice is done.
 if new.status<>'pending' then
  update private.activity_notices set is_read=true where kind='friend_request' and target=new.id::text and not is_read;
 end if;
 return new;
exception when others then raise warning 'Friend notice could not be saved'; return new;
end; $$;
revoke all on function private.friend_activity_notice() from public,anon,authenticated;
create trigger friend_activity_notice after insert or update of status on private.friend_links for each row execute function private.friend_activity_notice();

create or replace function private.member_activity_push_trigger() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if not new.is_read and new.kind not in('friend_request','friend_accepted') then perform private.queue_member_push(new.recipient,'activity',new.id); end if;
 return new;
exception when others then raise warning 'Member activity alert could not be queued'; return new;
end; $$;

-- A request shows while it is waiting; a friendship while it lasts. Blocks and
-- suspensions hide both.
create function private.friend_activity_visible(p_user uuid,p_kind text,p_target text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from private.friend_links l where l.id::text=p_target and p_user in(l.sender,l.recipient)
  and ((p_kind='friend_request' and l.status='pending' and l.recipient=p_user) or (p_kind='friend_accepted' and l.status='accepted'))
  and not exists(select 1 from private.friend_blocks b where (b.actor=l.sender and b.target=l.recipient) or (b.actor=l.recipient and b.target=l.sender))
  and not exists(select 1 from private.suspensions s where s.user_id in(l.sender,l.recipient)));
$$;
revoke all on function private.friend_activity_visible(uuid,text,text) from public,anon,authenticated;

-- Installed app versions don't know these kinds, so the existing snapshots
-- leave them out; activity_snapshot_v3 includes them with the friend's name.
alter function private.activity_snapshot_for_version(boolean) rename to activity_snapshot_before_friends;
create function private.activity_snapshot_for_version(p_v2 boolean) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare base jsonb; items jsonb; unread integer;
begin
 base:=private.activity_snapshot_before_friends(p_v2);
 select coalesce(jsonb_agg(x order by x->>'created_at' desc),'[]'),count(*) filter(where not (x->>'is_read')::boolean) into items,unread
 from jsonb_array_elements(base->'items') x where x->>'kind' not in('friend_request','friend_accepted');
 return jsonb_set(jsonb_set(base,'{items}',items),'{unread}',to_jsonb(unread));
end; $$;
revoke all on function private.activity_snapshot_for_version(boolean) from public,anon,authenticated;
create function private.activity_snapshot_v3() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare base jsonb; items jsonb; unread integer;
begin
 base:=private.activity_snapshot_before_friends(true);
 select coalesce(jsonb_agg(x order by x->>'created_at' desc),'[]'),count(*) filter(where not (x->>'is_read')::boolean) into items,unread
 from (
  select case when x->>'kind' in('friend_request','friend_accepted') then x||jsonb_build_object('name',d.name) else x end x
  from jsonb_array_elements(base->'items') x
  left join private.activity_notices n on x->>'kind' in('friend_request','friend_accepted') and n.id::text=x->>'id' and n.recipient=auth.uid()
  left join private.friend_directory d on d.user_id=n.actor
  where x->>'kind' not in('friend_request','friend_accepted') or (n.id is not null and private.friend_activity_visible(n.recipient,n.kind,n.target))
 ) v;
 return jsonb_set(jsonb_set(base,'{items}',items),'{unread}',to_jsonb(unread));
end; $$;
revoke all on function private.activity_snapshot_v3() from public,anon,authenticated;
grant execute on function private.activity_snapshot_v3() to authenticated;
create function public.activity_snapshot_v3() returns jsonb language sql stable security definer set search_path='' as $$
 select private.activity_snapshot_v3()
$$;
revoke all on function public.activity_snapshot_v3() from public,anon;
grant execute on function public.activity_snapshot_v3() to authenticated;

-- The friendship alert also reaches a friend link's owner, who is the
-- recipient of the accepted row the link creates.
alter function private.member_push_still_relevant(uuid,text,uuid) rename to member_push_before_friends;
create function private.member_push_still_relevant(p_user uuid,p_kind text,p_source uuid) returns boolean language plpgsql stable security definer set search_path='' as $$
begin
 if p_kind='friendship' and not exists(select 1 from private.suspensions where user_id=p_user)
  and private.friend_activity_visible(p_user,'friend_accepted',p_source::text) then return true; end if;
 return private.member_push_before_friends(p_user,p_kind,p_source);
end; $$;
revoke all on function private.member_push_still_relevant(uuid,text,uuid) from public,anon,authenticated;

-- Requests already waiting were silent in the app: list them too. No phone
-- alert is queued for these.
insert into private.activity_notices(recipient,actor,kind,target,source)
select recipient,sender,'friend_request',id::text,id::text||':pending-backfill'
from private.friend_links l where status='pending'
 and not exists(select 1 from private.activity_notices n where n.kind='friend_request' and n.target=l.id::text and n.recipient=l.recipient)
on conflict do nothing;
