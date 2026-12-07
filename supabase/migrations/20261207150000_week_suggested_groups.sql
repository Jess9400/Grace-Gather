-- Members suggest groups. Apply after 20261207140000_alerts_say_what_happened.sql;
-- safe to run again.
--
-- A member suggests a group: a short title and one line about it. Nobody else
-- sees it until a moderator approves it. Approved, it appears among the groups
-- with the same rules as every group (4 to open, 8 at most, 7 days), and the
-- person who suggested it is in it already. Suggested groups have no daily
-- questions; people simply talk about the topic.
--
-- One suggestion waits for review at a time per person, and at most three a
-- month. A suggested group that has not reached 4 people 7 days after it was
-- approved closes, and the people waiting are told.

create table if not exists private.week_topics (
 id uuid primary key default gen_random_uuid(),
 -- The key groups use as their topic ("s-" and 12 letters or digits).
 key text not null unique default 's-'||substr(replace(gen_random_uuid()::text,'-',''),1,12) check(key ~ '^s-[a-z0-9]{12}$'),
 language text not null check(language in('en','pt')),
 title text not null check(char_length(btrim(title)) between 3 and 60),
 lead text not null default '' check(char_length(lead)<=160),
 suggested_by uuid references auth.users(id) on delete set null,
 status text not null default 'pending' check(status in('pending','approved','declined','closed')),
 created_at timestamptz not null default now(),
 reviewed_at timestamptz,
 reviewed_by uuid references auth.users(id) on delete set null
);
create index if not exists week_topics_status on private.week_topics(status,language,created_at);
create index if not exists week_topics_suggester on private.week_topics(suggested_by,created_at);
alter table private.week_topics enable row level security;
revoke all on private.week_topics from public,anon,authenticated;

-- A suggested topic can only gather people once it is approved.
create or replace function private.week_topic_guard() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.topic like 's-%' and not exists(select 1 from private.week_topics t
   where t.key=new.topic and t.language=new.language and t.status='approved') then
  raise exception 'unavailable';
 end if;
 return new;
end; $$;
revoke all on function private.week_topic_guard() from public,anon,authenticated;
drop trigger if exists week_topic_guard on private.week_groups;
create trigger week_topic_guard before insert on private.week_groups
for each row execute function private.week_topic_guard();

-- Suggesting, and reviewing suggestions.
create or replace function private.week_suggest(p_action text,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 u uuid := auth.uid(); v_title text; v_lead text; v_lang text; pick private.week_topics; new_group uuid;
begin
 if u is null or not private.can_participate() then raise exception 'sign_in_required'; end if;
 if octet_length(coalesce(p_data,'{}'::jsonb)::text)>2000 then raise exception 'invalid_input'; end if;

 if p_action='topics' then
  -- Titles for every suggested topic that is open to join or has a group.
  return coalesce((select jsonb_object_agg(t.key,jsonb_build_object('title',t.title,'lead',t.lead,'language',t.language,'open',t.status='approved'))
   from private.week_topics t
   where t.status='approved' or exists(select 1 from private.week_groups w where w.topic=t.key)),'{}'::jsonb);

 elsif p_action='mine' then
  -- The person's latest suggestion and what became of it.
  return (select jsonb_build_object('title',t.title,'status',t.status,'createdAt',t.created_at)
   from private.week_topics t where t.suggested_by=u order by t.created_at desc limit 1);

 elsif p_action='suggest' then
  if not exists(select 1 from auth.users where id=u and (email_confirmed_at is not null or phone_confirmed_at is not null)) then raise exception 'sign_in_required'; end if;
  if not exists(select 1 from private.week_adults where user_id=u) then raise exception 'adult_required'; end if;
  if not exists(select 1 from private.friend_directory where user_id=u) then raise exception 'name_required'; end if;
  v_title := btrim(regexp_replace(coalesce(p_data->>'title',''),'\s+',' ','g'));
  v_lead := btrim(regexp_replace(coalesce(p_data->>'lead',''),'\s+',' ','g'));
  v_lang := p_data->>'language';
  if char_length(v_title) not between 3 and 60 or char_length(v_lead)>160 or v_lang is null or v_lang not in('en','pt') then raise exception 'invalid_input'; end if;
  if (v_title||' '||v_lead) ~* '(https?://|www\.|\m[a-z0-9-]+\.(com|net|org|io|me|co|ly|app|link|xyz|ru|br)\M)' then raise exception 'no_links'; end if;
  perform pg_advisory_xact_lock(hashtextextended('week-suggest:'||u::text,0));
  if exists(select 1 from private.week_topics where suggested_by=u and status='pending') then raise exception 'already_suggested'; end if;
  if (select count(*) from private.week_topics where suggested_by=u and created_at>now()-interval '30 days')>=3 then raise exception 'rate_limited'; end if;
  insert into private.week_topics(language,title,lead,suggested_by) values(v_lang,v_title,v_lead,u);
  return '{}'::jsonb;

 elsif p_action='review_list' then
  if not private.community_moderator() then raise exception 'forbidden'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'title',t.title,'lead',t.lead,'language',t.language,'createdAt',t.created_at) order by t.created_at)
   from private.week_topics t where t.status='pending'),'[]'::jsonb);

 elsif p_action='review' then
  if not private.community_moderator() then raise exception 'forbidden'; end if;
  select * into pick from private.week_topics where id=(p_data->>'id')::uuid and status='pending' for update;
  if pick.id is null then raise exception 'already_reviewed'; end if;
  if coalesce((p_data->>'approve')::boolean,false) then
   update private.week_topics set status='approved',reviewed_at=now(),reviewed_by=u where id=pick.id;
   -- The group starts waiting at once, with the person who suggested it in it
   -- (unless they have joined another group since, or can no longer take part).
   insert into private.week_groups(topic,language,starts_on) values(pick.key,pick.language,(now() at time zone 'UTC')::date) returning id into new_group;
   if pick.suggested_by is not null
    and not exists(select 1 from private.suspensions where user_id=pick.suggested_by)
    and not exists(select 1 from private.week_members m join private.week_groups w on w.id=m.group_id
     where m.user_id=pick.suggested_by and (w.status='forming' or w.ends_at>now())) then
    delete from private.week_members where user_id=pick.suggested_by;
    insert into private.week_members(group_id,user_id) values(new_group,pick.suggested_by);
   end if;
  else
   update private.week_topics set status='declined',reviewed_at=now(),reviewed_by=u where id=pick.id;
  end if;
  if pick.suggested_by is not null then
   begin perform private.queue_member_push(pick.suggested_by,'group_suggestion',pick.id);
   exception when others then raise warning 'Group suggestion alert could not be queued';
   end;
  end if;
  return '{}'::jsonb;
 end if;
 raise exception 'invalid_action';
end; $$;
revoke all on function private.week_suggest(text,jsonb) from public,anon,authenticated;
grant execute on function private.week_suggest(text,jsonb) to authenticated;
create or replace function public.week_suggest(p_action text,p_data jsonb default '{}') returns jsonb
language sql security invoker set search_path='' as $$select private.week_suggest(p_action,p_data);$$;
revoke all on function public.week_suggest(text,jsonb) from public,anon;
grant execute on function public.week_suggest(text,jsonb) to authenticated;

-- Two more kinds of alert: a waiting suggested group closed, and a decision on
-- your suggestion.
alter table private.member_push_queue drop constraint if exists member_push_queue_kind_check;
alter table private.member_push_queue add constraint member_push_queue_kind_check
 check(kind in ('activity','message','friendship','testimony_comment','prayer','gathering','group','group_message','group_closed','group_suggestion'));

-- Worth sending: a closed group while the person is not in another group; a
-- decision always. Every other kind is decided as before (20261207130000).
create or replace function private.member_push_still_relevant(p_user uuid,p_kind text,p_source uuid) returns boolean
language plpgsql stable security definer set search_path='' as $$
begin
 if exists(select 1 from private.suspensions where user_id=p_user) and p_kind in ('group','group_message','group_closed','group_suggestion') then return false; end if;
 if p_kind='group' then
  return exists(select 1 from private.week_members m join private.week_groups g on g.id=m.group_id
    where m.user_id=p_user and g.id=p_source and g.status='open' and g.ends_at>now());
 elsif p_kind='group_message' then
  return exists(select 1 from private.group_messages msg
    join private.week_groups g on g.chat_id=msg.chat_id and g.status='open' and g.ends_at>now()
    join private.week_members m on m.group_id=g.id and m.user_id=p_user
    where msg.id=p_source and msg.sender<>p_user and private.group_message_visible(msg,p_user)
     and not exists(select 1 from private.group_message_reads r where r.user_id=p_user and r.message_id=msg.id));
 elsif p_kind='group_closed' then
  return not exists(select 1 from private.week_members where user_id=p_user);
 elsif p_kind='group_suggestion' then
  return exists(select 1 from private.week_topics where id=p_source and suggested_by=p_user and status<>'pending');
 end if;
 return private.member_push_before_groups(p_user,p_kind,p_source);
end; $$;
revoke all on function private.member_push_still_relevant(uuid,text,uuid) from public,anon,authenticated;

-- Where they lead: an approved suggestion opens the group; a closed group or
-- a declined idea opens the list of groups.
create or replace function private.member_push_destination(p_member uuid,p_kind text,p_source uuid) returns jsonb
language plpgsql stable set search_path='' as $$
begin
 if p_kind in ('group','group_message') then return jsonb_build_object('screen','week'); end if;
 if p_kind='group_suggestion' and exists(select 1 from private.week_members m join private.week_groups g on g.id=m.group_id
   join private.week_topics t on t.key=g.topic where t.id=p_source and m.user_id=p_member) then
  return jsonb_build_object('screen','week');
 end if;
 if p_kind in ('group_closed','group_suggestion') then return jsonb_build_object('screen','groups'); end if;
 return private.member_push_destination_before_groups(p_member,p_kind,p_source);
end; $$;
revoke all on function private.member_push_destination(uuid,text,uuid) from public,anon,authenticated;

-- The words, unchanged from 20261207140000 except the two new kinds.
create or replace function private.member_push_text(p_user uuid,p_kind text,p_source uuid,p_lang text) returns text
language plpgsql stable security definer set search_path='' as $$
declare sub text;
begin
 if p_kind='group' then
  return case p_lang when 'pt' then 'Seu grupo abriu. Venha dizer olá.' when 'es' then 'Tu grupo ya abrió. Ven a saludar.' when 'ru' then 'Ваша группа открылась. Заходите поздороваться.' else 'Your group has opened. Come and say hello.' end;
 elsif p_kind='group_message' then
  return case p_lang when 'pt' then 'Há novas mensagens no seu grupo.' when 'es' then 'Hay mensajes nuevos en tu grupo.' when 'ru' then 'В вашей группе новые сообщения.' else 'New messages in your group.' end;
 elsif p_kind='group_closed' then
  return case p_lang when 'pt' then 'O grupo que você esperava não completou. Outros grupos estão esperando por você.' when 'es' then 'El grupo que esperabas no se completó. Otros grupos te esperan.' when 'ru' then 'Группа, которую вы ждали, не собралась. Вас ждут другие группы.' else 'The group you were waiting for did not fill up. Other groups are waiting for you.' end;
 elsif p_kind='group_suggestion' then
  if exists(select 1 from private.week_topics where id=p_source and status='declined') then
   return case p_lang when 'pt' then 'Obrigado pela sua ideia de grupo. Desta vez ela não foi aberta.' when 'es' then 'Gracias por tu idea de grupo. Esta vez no se abrió.' when 'ru' then 'Спасибо за идею группы. В этот раз её не открыли.' else 'Thank you for your group idea. It was not opened this time.' end;
  end if;
  return case p_lang when 'pt' then 'Sua ideia de grupo foi aprovada. Ela abre quando 4 pessoas entrarem.' when 'es' then 'Tu idea de grupo fue aprobada. Se abre cuando se unan 4 personas.' when 'ru' then 'Вашу идею группы одобрили. Группа откроется, когда в ней будет 4 человека.' else 'Your group idea was approved. It opens when 4 people join.' end;
 elsif p_kind='message' then
  return case p_lang when 'pt' then 'Um amigo enviou uma mensagem para você.' when 'es' then 'Un amigo te envió un mensaje.' when 'ru' then 'Друг прислал вам сообщение.' else 'A friend sent you a message.' end;
 elsif p_kind='friendship' then
  if exists(select 1 from private.friend_links l where l.id=p_source and l.status='pending' and l.recipient=p_user) then
   return case p_lang when 'pt' then 'Você tem um novo pedido de amizade.' when 'es' then 'Tienes una nueva solicitud de amistad.' when 'ru' then 'Вам пришёл запрос в друзья.' else 'You have a new friend request.' end;
  end if;
  return case p_lang when 'pt' then 'Você tem um novo amigo.' when 'es' then 'Tienes un nuevo amigo.' when 'ru' then 'У вас новый друг.' else 'You have a new friend.' end;
 elsif p_kind='testimony_comment' then
  return case p_lang when 'pt' then 'Alguém comentou o seu testemunho.' when 'es' then 'Alguien comentó tu testimonio.' when 'ru' then 'Кто-то прокомментировал ваше свидетельство.' else 'Someone commented on your testimony.' end;
 elsif p_kind='gathering' then
  return case p_lang when 'pt' then 'Está chegando um encontro em que você se inscreveu.' when 'es' then 'Se acerca un encuentro al que te uniste.' when 'ru' then 'Скоро встреча, на которую вы записались.' else 'A gathering you joined is coming up.' end;
 elsif p_kind='prayer' then
  select kind into sub from private.prayer_notices where id=p_source;
  if sub='prayed' then
   return case p_lang when 'pt' then 'Alguém orou por você.' when 'es' then 'Alguien oró por ti.' when 'ru' then 'Кто-то помолился за вас.' else 'Someone prayed for you.' end;
  elsif sub='invitation' then
   return case p_lang when 'pt' then 'Alguém pediu oração.' when 'es' then 'Alguien pidió oración.' when 'ru' then 'Кто-то просит молитвы.' else 'Someone asked for prayer.' end;
  elsif sub='time' then
   return case p_lang when 'pt' then 'É hora de orar.' when 'es' then 'Es hora de orar.' when 'ru' then 'Время молитвы.' else 'It is time to pray.' end;
  end if;
 elsif p_kind='activity' then
  select kind into sub from private.activity_notices where id=p_source;
  if sub='confession_reply' then
   return case p_lang when 'pt' then 'Alguém respondeu ao que você compartilhou.' when 'es' then 'Alguien respondió a lo que compartiste.' when 'ru' then 'Кто-то ответил на то, чем вы поделились.' else 'Someone answered what you shared.' end;
  elsif sub='discussion_reply' then
   return case p_lang when 'pt' then 'Alguém respondeu à sua discussão.' when 'es' then 'Alguien respondió a tu conversación.' when 'ru' then 'Кто-то ответил в вашем обсуждении.' else 'Someone replied to your discussion.' end;
  elsif sub='confession_thanks' then
   return case p_lang when 'pt' then 'Alguém agradeceu as suas palavras.' when 'es' then 'Alguien te agradeció tus palabras.' when 'ru' then 'Кто-то поблагодарил вас за ваши слова.' else 'Someone thanked you for your words.' end;
  elsif sub='study_invitation' then
   return case p_lang when 'pt' then 'Você recebeu um convite para ler junto.' when 'es' then 'Te invitaron a leer juntos.' when 'ru' then 'Вас пригласили читать вместе.' else 'You are invited to read together.' end;
  elsif sub='study_comment' then
   return case p_lang when 'pt' then 'Alguém comentou as suas anotações.' when 'es' then 'Alguien comentó tus notas.' when 'ru' then 'Кто-то прокомментировал ваши заметки.' else 'Someone commented on your notes.' end;
  end if;
 end if;
 return case p_lang when 'pt' then 'Você tem uma nova atividade no Grace & Gather.' when 'es' then 'Tienes nueva actividad en Grace & Gather.' when 'ru' then 'В Grace & Gather есть новое событие.' else 'You have new activity in Grace & Gather.' end;
end; $$;
revoke all on function private.member_push_text(uuid,text,uuid,text) from public,anon,authenticated;

-- The group opener, unchanged from 20261207130000 except that it first closes
-- suggested groups that did not fill up in 7 days.
create or replace function private.week_tick() returns void
language plpgsql security definer set search_path='' as $$
declare
 g private.week_groups; today date := (now() at time zone 'UTC')::date;
 n int; k int; yes_count int; i int; room uuid; new_group uuid; extra uuid[]; member record;
begin
 perform pg_advisory_xact_lock(hashtextextended('week-together',0));
 -- A suggested group that has not reached 4 people a week after it was
 -- approved closes. The people waiting are told, and its topic leaves the list.
 for g in select w.* from private.week_groups w join private.week_topics t on t.key=w.topic
  where w.status='forming' and t.status='approved' and w.created_at<now()-interval '7 days'
   and (select count(*) from private.week_members x where x.group_id=w.id)<4 for update of w loop
  begin
   perform private.queue_member_push(m.user_id,'group_closed',t.id)
    from private.week_members m join private.week_topics t on t.key=g.topic where m.group_id=g.id;
  exception when others then raise warning 'Group closing alert could not be queued';
  end;
  update private.week_topics set status='closed' where key=g.topic;
  delete from private.week_groups where id=g.id;
 end loop;
 -- Three days after a group ends, its messages are deleted with it.
 delete from private.group_chats c using private.week_groups w
  where w.chat_id=c.id and w.status='open' and w.ends_at < now()-interval '3 days';
 -- When a week ends: the group keeps meeting if at least 4 people said yes
 -- (the same number it takes to open one), for those who said yes.
 for g in select * from private.week_groups where status='open' and not settled and ends_at<=now() for update loop
  select count(*),count(*) filter(where stay) into n,yes_count from private.week_members where group_id=g.id;
  if yes_count>=4 then
   delete from private.week_members where group_id=g.id and stay is distinct from true;
   update private.week_members set stay=null where group_id=g.id;
   update private.week_groups set ends_at=ends_at+interval '7 days',starts_on=starts_on+7,week=week+1 where id=g.id;
  else
   update private.week_groups set settled=true where id=g.id;
  end if;
 end loop;
 -- A waiting group opens as soon as 4 people are in it, whatever the day, in
 -- rooms of at most 8. Until then it simply waits; nobody loses their place.
 for g in select * from private.week_groups where status='forming' for update loop
  select count(*) into n from private.week_members where group_id=g.id;
  if n<4 then continue; end if;
  k := ceil(n/8.0)::int;
  extra := array[]::uuid[];
  for i in 1..k loop
   insert into private.group_chats(slug,title,description,position,open)
    values('week-'||substr(replace(gen_random_uuid()::text,'-',''),1,24),jsonb_build_object('en','A week together'),jsonb_build_object('en',g.topic),0,false)
    returning id into room;
   if i=1 then
    update private.week_groups set status='open',chat_id=room,starts_on=today,
     ends_at=now()+interval '7 days' where id=g.id;
   else
    insert into private.week_groups(topic,language,starts_on,status,chat_id,ends_at)
     values(g.topic,g.language,today,'open',room,now()+interval '7 days')
     returning id into new_group;
    extra := extra||new_group;
   end if;
  end loop;
  -- Deal people into the rooms in the order they joined, so rooms are even.
  if k>1 then
   i := 0;
   for member in select user_id from private.week_members where group_id=g.id order by joined_at,user_id loop
    if i % k > 0 then
     update private.week_members set group_id=extra[i % k] where user_id=member.user_id;
    end if;
    i := i+1;
   end loop;
  end if;
  -- Tell the people who were waiting that their group has opened. The person
  -- whose joining opened it is in the app already. A failed alert never
  -- stops a group from opening.
  begin
   perform private.queue_member_push(m.user_id,'group',m.group_id)
    from private.week_members m
    where (m.group_id=g.id or m.group_id=any(extra)) and m.user_id is distinct from auth.uid();
  exception when others then raise warning 'Group opening alert could not be queued';
  end;
 end loop;
end $$;
revoke all on function private.week_tick() from public,anon,authenticated;
