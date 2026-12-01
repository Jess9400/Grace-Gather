-- New, explicitly accepted groups. Existing one-to-one rooms are not combined.
create table private.study_reading_groups (
 id uuid primary key default gen_random_uuid(),
 owner uuid not null references auth.users(id) on delete cascade,
 request_id uuid not null default gen_random_uuid(),
 plan integer not null check(plan between 0 and 14),
 created_at timestamptz not null default now(),
 unique(owner,request_id)
);
create table private.study_reading_members (
 group_id uuid not null references private.study_reading_groups(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 status text not null check(status in('pending','accepted','declined','revoked')),
 updated_at timestamptz not null default now(),
 primary key(group_id,user_id)
);
create index study_reading_member_inbox on private.study_reading_members(user_id,status);
create table private.study_group_notes (
 id uuid primary key default gen_random_uuid(),
 group_id uuid not null references private.study_reading_groups(id) on delete cascade,
 author uuid not null references auth.users(id) on delete cascade,
 note_id uuid not null references private.study_context_notes(id) on delete cascade,
 verse text not null, reference text not null, body text not null check(length(body) between 1 and 20000),
 updated_at timestamptz not null default now(),
 unique(group_id,author,note_id)
);
create index study_group_notes_room on private.study_group_notes(group_id,updated_at desc,id);
create table private.study_group_comments (
 id uuid primary key default gen_random_uuid(),
 note_id uuid not null references private.study_group_notes(id) on delete cascade,
 author uuid not null references auth.users(id) on delete cascade,
 body text not null check(length(body) between 1 and 4000),
 created_at timestamptz not null default now()
);
create index study_group_comments_thread on private.study_group_comments(note_id,created_at,id);
create index study_group_comments_rate on private.study_group_comments(author,created_at);
alter table private.study_reading_groups enable row level security;
alter table private.study_reading_members enable row level security;
alter table private.study_group_notes enable row level security;
alter table private.study_group_comments enable row level security;
revoke all on private.study_reading_groups,private.study_reading_members,private.study_group_notes,private.study_group_comments from public,anon,authenticated;

-- Access is checked at each read/write, not copied into a client claim. A block
-- with any accepted member disables this member's group access immediately.
create function private.study_group_access(g uuid,u uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from private.study_reading_members where group_id=g and user_id=u and status='accepted')
 and not exists(select 1 from private.suspensions where user_id=u)
 and not exists(select 1 from private.study_reading_members m join private.friend_blocks b
 on (b.actor=u and b.target=m.user_id) or (b.target=u and b.actor=m.user_id)
 where m.group_id=g and m.status='accepted');
$$;
revoke all on function private.study_group_access(uuid,uuid) from public,anon,authenticated;

create function private.study_group_rows(u uuid) returns setof jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',g.id,'plan',g.plan,'group',true,'owner',g.owner=u,'peer',g.owner,
 'status',me.status,'outgoing',false,'name',coalesce((select string_agg(d.name,', ' order by m.updated_at,m.user_id)
 from private.study_reading_members m left join private.friend_directory d on d.user_id=m.user_id
 where m.group_id=g.id and m.status='accepted' and m.user_id<>u),''),
 'members',coalesce((select jsonb_agg(jsonb_build_object('peer',m.user_id,'name',coalesce(d.name,''),'status',m.status) order by m.updated_at,m.user_id)
 from private.study_reading_members m left join private.friend_directory d on d.user_id=m.user_id
 where m.group_id=g.id and m.status in('pending','accepted')),'[]'))
 from private.study_reading_groups g join private.study_reading_members me on me.group_id=g.id and me.user_id=u
 where me.status in('pending','accepted') and not exists(select 1 from private.suspensions where user_id in(u,g.owner))
 and not exists(select 1 from private.friend_blocks where (actor=u and target=g.owner) or (target=u and actor=g.owner))
 order by g.created_at desc limit 100;
$$;
revoke all on function private.study_group_rows(uuid) from public,anon,authenticated;

-- One union supports notebook pagination/search across old private rooms and new
-- groups without downloading all notes, or skipping records at page boundaries.
create function private.study_shared_rows(u uuid) returns setof jsonb language sql stable security definer set search_path='' as $$
 select to_jsonb(x) from (
 select s.id,s.note_id,s.invitation,s.verse,s.reference,s.body,s.updated_at,s.author=u as mine,d.name,i.plan,coalesce(cn.kind,'plan') as kind,coalesce(cn.context_id,i.plan::text) as context_id
 from private.study_shared_notes s join private.study_plan_invites i on i.id=s.invitation
 left join private.study_context_notes cn on cn.id=s.note_id left join private.friend_directory d on d.user_id=s.author
 where u in(i.inviter,i.invitee) and i.status='accepted'
 and not exists(select 1 from private.friend_blocks where (actor=i.inviter and target=i.invitee) or (actor=i.invitee and target=i.inviter))
 and not exists(select 1 from private.suspensions where user_id in(i.inviter,i.invitee))
 union all
 select s.id,s.note_id,s.group_id,s.verse,s.reference,s.body,s.updated_at,s.author=u,d.name,g.plan,cn.kind,cn.context_id
 from private.study_group_notes s join private.study_reading_groups g on g.id=s.group_id
 join private.study_context_notes cn on cn.id=s.note_id left join private.friend_directory d on d.user_id=s.author
 where private.study_group_access(s.group_id,u) and not exists(select 1 from private.suspensions where user_id=s.author)
 ) x;
$$;
revoke all on function private.study_shared_rows(uuid) from public,anon,authenticated;

alter function private.study_notebook(text,jsonb) rename to study_notebook_before_groups;
revoke all on function private.study_notebook_before_groups(text,jsonb) from public,anon,authenticated;
create function private.study_notebook(p_action text,p_data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); g private.study_reading_groups; me private.study_reading_members;
 n private.study_context_notes; sn private.study_group_notes; peer_id uuid; member_count integer;
 result jsonb; old_rows jsonb; skip integer; needle text; k text; ctx text; b text; comment_id uuid;
begin
 if u is null or not exists(select 1 from auth.users where id=u and (email_confirmed_at is not null or phone_confirmed_at is not null)) then raise exception 'sign_in_required'; end if;
 if octet_length(coalesce(p_data,'{}')::text)>85000 then raise exception 'invalid_input'; end if;
 skip:=greatest(0,least(5000,coalesce((p_data->>'offset')::integer,0)));
 if p_action='invitations' then
  old_rows:=private.study_notebook_before_groups(p_action,p_data);
  return old_rows || coalesce((select jsonb_agg(x) from private.study_group_rows(u) x),'[]');
 end if;
 if p_action='shared_all' then
  if not private.can_participate() then raise exception 'forbidden'; end if;
  needle:=left(trim(coalesce(p_data->>'search','')),200);
  select coalesce(jsonb_agg(x order by x->>'updated_at' desc,x->>'id'),'[]') into result from
   (select x from private.study_shared_rows(u) x where needle='' or strpos(lower(x->>'body'),lower(needle))>0 or strpos(lower(x->>'reference'),lower(needle))>0
   order by x->>'updated_at' desc,x->>'id' limit 50 offset skip) r;
  return result;
 end if;
 if p_data ? 'invitation' then select * into g from private.study_reading_groups where id=(p_data->>'invitation')::uuid for update; end if;
 if p_action='invite_group' then
  perform private.require_pro();
  if not private.can_participate() then raise exception 'forbidden'; end if;
  if jsonb_typeof(p_data->'peers') is distinct from 'array' or jsonb_array_length(p_data->'peers') not between 1 and 12 then raise exception 'invalid_target'; end if;
  perform pg_advisory_xact_lock(hashtextextended(u::text,251201));
  if (select count(*) from private.study_reading_members m join private.study_reading_groups r on r.id=m.group_id where r.owner=u and m.user_id<>u and m.updated_at>now()-interval '1 day')+jsonb_array_length(p_data->'peers')>40 then raise exception 'rate_limited'; end if;
  if g.id is null and not(p_data ? 'invitation') and p_data ? 'request' then
   select * into g from private.study_reading_groups where owner=u and request_id=(p_data->>'request')::uuid for update;
   if g.id is not null and g.plan<>(p_data->>'plan')::integer then raise exception 'invalid_target'; end if;
  end if;
  if g.id is null then
   if p_data ? 'invitation' then raise exception 'unavailable'; end if;
   if coalesce((p_data->>'plan')::integer,-1) not between 0 and 14 then raise exception 'invalid_target'; end if;
   insert into private.study_reading_groups(owner,request_id,plan) values(u,coalesce((p_data->>'request')::uuid,gen_random_uuid()),(p_data->>'plan')::integer) returning * into g;
   insert into private.study_reading_members values(g.id,u,'accepted',now());
  elsif g.owner<>u or not private.study_group_access(g.id,u) then raise exception 'forbidden'; end if;
  select count(*) into member_count from private.study_reading_members where group_id=g.id and status in('pending','accepted');
  if member_count+(select count(distinct value::uuid) from jsonb_array_elements_text(p_data->'peers') where not exists(select 1 from private.study_reading_members where group_id=g.id and user_id=value::uuid and status in('pending','accepted')))>12 then raise exception 'group_full'; end if;
  for peer_id in select distinct value::uuid from jsonb_array_elements_text(p_data->'peers') loop
   if peer_id=u or not exists(select 1 from private.friend_links where status='accepted' and ((sender=u and recipient=peer_id) or (recipient=u and sender=peer_id))) then raise exception 'friend_required'; end if;
   if exists(select 1 from private.suspensions where user_id=peer_id) or exists(select 1 from private.friend_blocks b join private.study_reading_members m on m.group_id=g.id and m.status in('pending','accepted') where (b.actor=peer_id and b.target=m.user_id) or (b.target=peer_id and b.actor=m.user_id)) then raise exception 'unavailable'; end if;
   insert into private.study_reading_members values(g.id,peer_id,'pending',now()) on conflict(group_id,user_id) do update set status='pending',updated_at=now() where private.study_reading_members.status in('declined','revoked');
  end loop;
  return jsonb_build_object('id',g.id);
 end if;
 if g.id is null then return private.study_notebook_before_groups(p_action,p_data); end if;
 select * into me from private.study_reading_members where group_id=g.id and user_id=u for update;
 if me.user_id is null then raise exception 'unavailable'; end if;
 if p_action='leave' then
  if g.owner=u then
   update private.study_reading_members set status='revoked',updated_at=now() where group_id=g.id;
   delete from private.study_group_notes where group_id=g.id;
  else
   update private.study_reading_members set status='revoked',updated_at=now() where group_id=g.id and user_id=u;
   delete from private.study_group_notes where group_id=g.id and author=u;
   delete from private.study_group_comments c using private.study_group_notes s where c.note_id=s.id and s.group_id=g.id and c.author=u;
  end if;
  return jsonb_build_object('left',true);
 end if;
 if not private.can_participate() then raise exception 'forbidden'; end if;
 if p_action='respond' then
  if me.status<>'pending' or p_data->>'response' not in('accepted','declined') then raise exception 'forbidden'; end if;
  if p_data->>'response'='accepted' then
   perform private.require_pro();
   if exists(select 1 from private.study_reading_members m join private.friend_blocks b on (b.actor=u and b.target=m.user_id) or (b.target=u and b.actor=m.user_id) where m.group_id=g.id and m.status='accepted') then raise exception 'unavailable'; end if;
  end if;
  update private.study_reading_members set status=p_data->>'response',updated_at=now() where group_id=g.id and user_id=u;
  return jsonb_build_object('updated',true);
 end if;
 if not private.study_group_access(g.id,u) then raise exception 'acceptance_required'; end if;
 if p_action='shared' then
  needle:=left(trim(coalesce(p_data->>'search','')),200);
  select coalesce(jsonb_agg(x order by x->>'updated_at' desc,x->>'id'),'[]') into result from
   (select x from private.study_shared_rows(u) x where x->>'invitation'=g.id::text
   and (needle='' or strpos(lower(x->>'body'),lower(needle))>0 or strpos(lower(x->>'reference'),lower(needle))>0)
   order by x->>'updated_at' desc,x->>'id' limit 50 offset skip) r;
  return result;
 elsif p_action='share' then
  perform private.require_pro();
  k:=coalesce(p_data->>'kind','personal'); ctx:=coalesce(p_data->>'context','');
  select * into n from private.study_context_notes where user_id=u and kind=k and context_id=ctx and verse=p_data->>'verse';
  if n.id is null then raise exception 'note_required'; end if;
  if k='plan' and ctx<>g.plan::text then raise exception 'wrong_plan'; end if;
  insert into private.study_group_notes(group_id,author,note_id,verse,reference,body) values(g.id,u,n.id,n.verse,n.reference,n.body)
   on conflict(group_id,author,note_id) do update set body=excluded.body,reference=excluded.reference,updated_at=now();
  return jsonb_build_object('shared',true);
 end if;
 select * into sn from private.study_group_notes where id=(p_data->>'note')::uuid and group_id=g.id;
 if sn.id is null or exists(select 1 from private.suspensions where user_id=sn.author) then raise exception 'unavailable'; end if;
 if p_action='unshare' then
  delete from private.study_group_notes where id=sn.id and author=u;
  return jsonb_build_object('removed',true);
 elsif p_action='comments' then
  select coalesce(jsonb_agg(to_jsonb(x)),'[]') into result from (
   select c.id,c.body,c.created_at,c.author=u as mine,d.name from private.study_group_comments c left join private.friend_directory d on d.user_id=c.author
   where c.note_id=sn.id and not exists(select 1 from private.suspensions where user_id=c.author)
   order by c.created_at,c.id limit 50 offset skip) x;
  return result;
 elsif p_action='comment' then
  perform private.require_pro(); b:=trim(coalesce(p_data->>'body',''));
  if length(b) not between 1 and 4000 then raise exception 'invalid_input'; end if;
  perform pg_advisory_xact_lock(hashtextextended(u::text,251125));
  if (select count(*) from private.study_group_comments where author=u and created_at>now()-interval '1 hour')+(select count(*) from private.study_note_comments where author=u and created_at>now()-interval '1 hour')>=60 then raise exception 'rate_limited'; end if;
  insert into private.study_group_comments(note_id,author,body) values(sn.id,u,b) returning id into comment_id;
  return jsonb_build_object('saved',true,'id',comment_id);
 elsif p_action='delete_comment' then
  delete from private.study_group_comments where id=(p_data->>'comment')::uuid and note_id=sn.id and author=u;
  return jsonb_build_object('deleted',true);
 end if;
 raise exception 'invalid_action';
end;$$;
revoke all on function private.study_notebook(text,jsonb) from public,anon;
grant execute on function private.study_notebook(text,jsonb) to authenticated;
create or replace function public.study_notebook(p_action text,p_data jsonb default '{}'::jsonb) returns jsonb language sql security invoker set search_path='' as $$select private.study_notebook(p_action,p_data);$$;
revoke all on function public.study_notebook(text,jsonb) from public,anon;
grant execute on function public.study_notebook(text,jsonb) to authenticated;

create function private.study_group_member_notice() returns trigger language plpgsql security definer set search_path='' as $$
declare owner_id uuid;
begin
 select owner into owner_id from private.study_reading_groups where id=new.group_id;
 if new.user_id=owner_id then return new; end if;
 if new.status='pending' and (tg_op='INSERT' or old.status in('revoked','declined')) then
  insert into private.activity_notices(recipient,actor,kind,target,source) values(new.user_id,owner_id,'study_invitation',new.group_id::text,new.user_id::text||':'||new.updated_at::text) on conflict do nothing;
 elsif tg_op='UPDATE' and new.status='accepted' and old.status='pending' then
  insert into private.activity_notices(recipient,actor,kind,target,source) values(owner_id,new.user_id,'study_invitation',new.group_id::text,new.user_id::text||':accepted:'||new.updated_at::text) on conflict do nothing;
 end if;
 return new;
end;$$;
revoke all on function private.study_group_member_notice() from public,anon,authenticated;
create trigger study_group_member_notice after insert or update of status on private.study_reading_members for each row execute function private.study_group_member_notice();
create function private.study_group_comment_notice() returns trigger language plpgsql security definer set search_path='' as $$
declare room uuid;
begin
 select group_id into room from private.study_group_notes where id=new.note_id;
 insert into private.activity_notices(recipient,actor,kind,target,source)
 select m.user_id,new.author,'study_comment',room::text,new.id::text from private.study_reading_members m
 where m.group_id=room and m.user_id<>new.author and private.study_group_access(room,m.user_id) on conflict do nothing;
 return new;
end;$$;
revoke all on function private.study_group_comment_notice() from public,anon,authenticated;
create trigger study_group_comment_notice after insert on private.study_group_comments for each row execute function private.study_group_comment_notice();
alter function private.study_activity_visible(uuid,text,text,text) rename to study_activity_before_groups;
revoke all on function private.study_activity_before_groups(uuid,text,text,text) from public,anon,authenticated;
create function private.study_activity_visible(p_user uuid,p_kind text,p_target text,p_source text) returns boolean language plpgsql stable security definer set search_path='' as $$
declare g private.study_reading_groups; m private.study_reading_members;
begin
 select * into g from private.study_reading_groups where id::text=p_target;
 if g.id is null then return private.study_activity_before_groups(p_user,p_kind,p_target,p_source); end if;
 select * into m from private.study_reading_members where group_id=g.id and user_id=p_user;
 if m.status is null or m.status not in('pending','accepted') then return false; end if;
 if exists(select 1 from private.suspensions where user_id in(p_user,g.owner)) or exists(select 1 from private.friend_blocks where (actor=p_user and target=g.owner) or (target=p_user and actor=g.owner)) then return false; end if;
 if p_kind='study_invitation' then return true; end if;
 return private.study_group_access(g.id,p_user) and exists(select 1 from private.study_group_comments c join private.study_group_notes n on n.id=c.note_id where c.id::text=p_source and n.group_id=g.id and not exists(select 1 from private.suspensions where user_id=c.author));
end;$$;
revoke all on function private.study_activity_visible(uuid,text,text,text) from public,anon,authenticated;
