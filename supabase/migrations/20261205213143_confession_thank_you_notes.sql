create table private.confession_thank_you_notes (
  reply_id text primary key references public.confessions(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 240),
  status text not null check (status in ('pending', 'approved', 'rejected')),
  revision uuid not null default gen_random_uuid(),
  submitted_at timestamptz not null default now()
);
alter table private.confession_thank_you_notes enable row level security;
revoke all on private.confession_thank_you_notes from public, anon, authenticated;
create index confession_thank_you_notes_pending on private.confession_thank_you_notes (submitted_at)
  where status = 'pending';

-- The verified Confessions function supplies the account and decides who may
-- enter the moderation queue. The note is delivered through the existing
-- thank-you notification only once the listener can read it.
create function public.confession_thank_you_command(p_action text, p_actor uuid, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  reply public.confessions;
  note private.confession_thank_you_notes;
  sender uuid;
  message text;
  decision text;
  allowed boolean;
begin
  if p_actor is null then return jsonb_build_object('error','forbidden'); end if;

  if p_action = 'queue' then
    return (select coalesce(jsonb_agg(jsonb_build_object(
      'id',n.reply_id,'body',n.body,'revision',n.revision
    ) order by n.submitted_at,n.reply_id),'[]'::jsonb)
    from (select * from private.confession_thank_you_notes
      where status='pending' order by submitted_at,reply_id limit 100) n);
  end if;

  if p_action = 'info' then
    select * into reply from public.confessions where id=p_data->>'id' and kind='reply';
  else
    select * into reply from public.confessions where id=p_data->>'id' and kind='reply' for update;
  end if;
  if not found then return jsonb_build_object('error','not_found'); end if;

  select author into sender from public.confessions where id=reply.parent;
  select * into note from private.confession_thank_you_notes where reply_id=reply.id;

  if p_action = 'info' then
    if p_actor=sender and reply.status='approved' and reply.thanked=0 and note.status in ('pending','rejected') then
      return jsonb_build_object('thankNoteStatus',note.status);
    end if;
    if p_actor=reply.author and note.status='approved'
       and private.confession_thanks_visible(reply.author,reply.id,sender) then
      return jsonb_build_object('thankNote',note.body);
    end if;
    return '{}'::jsonb;
  end if;

  allowed := reply.status='approved' and sender<>reply.author
    and not exists(select 1 from public.confession_blocks b where
      (b.actor=sender and b.target=reply.author) or (b.actor=reply.author and b.target=sender))
    and not exists(select 1 from public.blocks b where
      (b.user_id=sender and b.blocked_user_id=reply.author) or (b.user_id=reply.author and b.blocked_user_id=sender))
    and not exists(select 1 from private.suspensions s where s.user_id in (sender,reply.author));

  if p_action = 'send' then
    if p_actor is distinct from sender or not allowed then return jsonb_build_object('error','forbidden'); end if;
    if reply.thanked=1 then return jsonb_build_object('status','sent'); end if;
    if note.status='pending' then return jsonb_build_object('status','pending'); end if;
    if p_data ? 'note' and jsonb_typeof(p_data->'note') not in ('null','string') then
      return jsonb_build_object('error','invalid');
    end if;
    message := btrim(coalesce(p_data->>'note',''));
    if char_length(message)>240 then return jsonb_build_object('error','invalid'); end if;
    if message='' then
      update public.confessions set thanked=1 where id=reply.id;
      return jsonb_build_object('status','sent');
    end if;
    insert into private.confession_thank_you_notes(reply_id,body,status)
      values(reply.id,message,'pending')
    on conflict(reply_id) do update
      set body=excluded.body,status='pending',revision=gen_random_uuid(),submitted_at=now();
    return jsonb_build_object('status','pending');

  elsif p_action = 'review' then
    if p_actor=sender or p_actor=reply.author then return jsonb_build_object('error','self_review'); end if;
    if note.status is distinct from 'pending' or note.revision::text is distinct from p_data->>'revision' or reply.thanked=1 then
      return jsonb_build_object('error','already_reviewed');
    end if;
    decision := p_data->>'decision';
    if decision is null or decision not in ('approved','rejected') then return jsonb_build_object('error','invalid'); end if;
    if not allowed then decision := 'rejected'; end if;
    update private.confession_thank_you_notes set status=decision where reply_id=reply.id;
    if decision='approved' then update public.confessions set thanked=1 where id=reply.id; end if;
    insert into public.confession_audit(id,actor,action,target,note,created)
      values(gen_random_uuid()::text,p_actor,'thank_you_'||decision,reply.id,'',floor(extract(epoch from now())*1000));
    return jsonb_build_object('status',decision);
  end if;
  return jsonb_build_object('error','invalid');
end;
$$;

revoke all on function public.confession_thank_you_command(text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.confession_thank_you_command(text,uuid,jsonb) to service_role;
