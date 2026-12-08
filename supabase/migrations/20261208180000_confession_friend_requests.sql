alter table private.friend_links
  add column comfort_request boolean not null default false;

-- Retain the normal request, acceptance and notifications. While an
-- outgoing comfort request is pending, its list entry omits the peer.
alter function private.friends_command(text,jsonb) rename to friends_command_core;
revoke all on function private.friends_command_core(text,jsonb) from public, anon, authenticated;

create function private.friends_command(p_action text,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  member uuid := auth.uid();
  result jsonb;
  links jsonb;
begin
  if p_action='accept' and exists (
    select 1 from private.friend_links l
    join public.confession_blocks b
      on (b.actor=l.sender and b.target=l.recipient) or (b.actor=l.recipient and b.target=l.sender)
    where l.id=(p_data->>'id')::uuid and l.recipient=member and l.comfort_request
  ) then
    raise exception 'unavailable';
  end if;
  result := private.friends_command_core(p_action,p_data);
  if p_action<>'list' then return result; end if;

  select coalesce(jsonb_agg(
    case when l.comfort_request and l.status='pending' and l.sender=member then
      x.item || jsonb_build_object('peer',l.id,'username',null,'name','Friend','hiddenPeer',true)
    else x.item end order by x.position
  ),'[]'::jsonb) into links
  from jsonb_array_elements(result->'links') with ordinality x(item,position)
  join private.friend_links l on l.id=(x.item->>'id')::uuid
  where not (l.comfort_request and l.status='pending' and exists (
    select 1 from public.confession_blocks b
    where (b.actor=l.sender and b.target=l.recipient) or (b.actor=l.recipient and b.target=l.sender)
  ));
  return jsonb_set(result,'{links}',links);
end;
$$;
revoke all on function private.friends_command(text,jsonb) from public, anon;
grant execute on function private.friends_command(text,jsonb) to authenticated;

-- Resolve the recipient from the published reply on the server. The
-- authenticated caller must own the original confession.
create function private.confession_friend_request(p_reply text,p_send boolean) returns text
language plpgsql security definer set search_path='' as $$
declare
  member uuid := auth.uid();
  peer uuid;
  link private.friend_links;
begin
  if member is null or not private.can_participate() or not exists (
    select 1 from auth.users where id=member
      and (email_confirmed_at is not null or phone_confirmed_at is not null)
  ) then raise exception 'sign_in_required'; end if;

  select reply.author into peer
  from public.confessions reply join public.confessions burden on burden.id=reply.parent
  where reply.id=p_reply and reply.kind='reply' and reply.status='approved'
    and burden.kind='confession' and burden.status='approved' and burden.author=member
    and reply.author<>member;
  if peer is null or exists(select 1 from private.suspensions where user_id=peer)
    or exists(select 1 from public.confession_blocks
      where (actor=member and target=peer) or (actor=peer and target=member))
    or exists(select 1 from private.friend_blocks
      where (actor=member and target=peer) or (actor=peer and target=member))
    or (select count(*) from public.profiles where id in(member,peer)
      and char_length(btrim(name))>=3) <> 2
  then return 'unavailable'; end if;

  if p_send then
    perform pg_advisory_xact_lock(hashtextextended(least(member,peer)::text||greatest(member,peer)::text,0));
    perform pg_advisory_xact_lock(hashtextextended(member::text,1));
  end if;
  select * into link from private.friend_links l
    where least(l.sender,l.recipient)=least(member,peer)
      and greatest(l.sender,l.recipient)=greatest(member,peer);
  if link.status='pending' and link.sender=member and link.comfort_request then return 'sent'; end if;
  if link.id is not null and (link.status<>'declined' or link.updated_at>=now()-interval '7 days')
  then return 'unavailable'; end if;
  if not coalesce(p_send,false) then return 'available'; end if;

  if (select count(*) from private.friend_links where sender=member and updated_at>now()-interval '1 day')>=20
  then raise exception 'rate_limited'; end if;
  insert into private.friend_directory(user_id,name,discoverable)
    select id,btrim(name),false from public.profiles where id in(member,peer)
    on conflict(user_id) do nothing;
  if link.id is null then
    insert into private.friend_links(sender,recipient,comfort_request) values(member,peer,true);
  else
    update private.friend_links set sender=member,recipient=peer,status='pending',
      updated_at=now(),comfort_request=true where id=link.id;
  end if;
  return 'sent';
end;
$$;
revoke all on function private.confession_friend_request(text,boolean) from public, anon;
grant execute on function private.confession_friend_request(text,boolean) to authenticated;

create function public.confession_friend_request(p_reply text,p_send boolean default false) returns text
language sql security invoker set search_path='' as $$
  select private.confession_friend_request(p_reply,p_send);
$$;
revoke all on function public.confession_friend_request(text,boolean) from public, anon;
grant execute on function public.confession_friend_request(text,boolean) to authenticated;
