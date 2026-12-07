-- Phone alerts say what kind of thing happened, never who or what was said.
-- Apply after 20261207130000_week_open_push.sql; safe to run again.
--
-- Before, every alert except the group ones read "You have new activity in
-- Grace & Gather." Now each says what it is about ("A friend sent you a
-- message.", "Someone prayed for you.") with no names, topics or words, so a
-- lock screen still shows nothing private. Anything not listed keeps the
-- general sentence. Where alerts go when tapped is unchanged.

create or replace function private.member_push_text(p_user uuid,p_kind text,p_source uuid,p_lang text) returns text
language plpgsql stable security definer set search_path='' as $$
declare sub text;
begin
 if p_kind='group' then
  return case p_lang when 'pt' then 'Seu grupo abriu. Venha dizer olá.' when 'es' then 'Tu grupo ya abrió. Ven a saludar.' when 'ru' then 'Ваша группа открылась. Заходите поздороваться.' else 'Your group has opened. Come and say hello.' end;
 elsif p_kind='group_message' then
  return case p_lang when 'pt' then 'Há novas mensagens no seu grupo.' when 'es' then 'Hay mensajes nuevos en tu grupo.' when 'ru' then 'В вашей группе новые сообщения.' else 'New messages in your group.' end;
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

-- The sender, unchanged from 20261207130000 except that the words come from
-- member_push_text.
create or replace function private.dispatch_member_pushes() returns void language plpgsql security definer set search_path='' as $$
declare j private.member_push_queue; r record; payload jsonb; ticket jsonb; expo_key text; headers jsonb; lang text; message text; destination jsonb;
begin
 delete from private.member_push_queue where created_at<now()-interval '30 days' and state in ('sent','cancelled','failed');
 select decrypted_secret into expo_key from vault.decrypted_secrets where name='expo_push_access_token' limit 1;
 headers:=jsonb_build_object('Content-Type','application/json');
 if expo_key is not null and expo_key<>'' then headers:=headers||jsonb_build_object('Authorization','Bearer '||expo_key); end if;
 for j in select * from private.member_push_queue where state='sending' for update skip locked limit 100 loop
  select status_code,content,timed_out,error_msg into r from net._http_response where id=j.request_id;
  if found then
   if r.status_code=200 and not r.timed_out and r.error_msg is null then
    begin payload:=r.content::jsonb; ticket:=payload->'data'; exception when others then ticket:=null; end;
    if ticket->>'status'='ok' and ticket->>'id' is not null then
     update private.member_push_queue set state='ticketed',ticket_id=ticket->>'id',due_at=now()+interval '15 minutes' where id=j.id;
    elsif ticket->'details'->>'error'='DeviceNotRegistered' then
     delete from private.member_push_devices where user_id=j.user_id and token=j.token;
    else update private.member_push_queue set state=case when attempts<3 then 'retry' else 'failed' end,due_at=now()+interval '2 minutes' where id=j.id; end if;
   else update private.member_push_queue set state=case when attempts<3 then 'retry' else 'failed' end,due_at=now()+interval '2 minutes' where id=j.id; end if;
  elsif j.due_at<now()-interval '5 minutes' then
   update private.member_push_queue set state=case when attempts<3 then 'retry' else 'failed' end,due_at=now()+interval '2 minutes' where id=j.id;
  end if;
 end loop;
 for j in select * from private.member_push_queue where state='ticketed' and due_at<=now() for update skip locked limit 100 loop
  if j.receipt_request_id is null then
   update private.member_push_queue set receipt_request_id=net.http_post(
    url:='https://exp.host/--/api/v2/push/getReceipts',headers:=headers,
    body:=jsonb_build_object('ids',jsonb_build_array(j.ticket_id))
   ),due_at=now()+interval '1 minute' where id=j.id;
  else
   select status_code,content,timed_out,error_msg into r from net._http_response where id=j.receipt_request_id;
   if found and r.status_code=200 and not r.timed_out and r.error_msg is null then
    begin payload:=r.content::jsonb; ticket:=payload->'data'->j.ticket_id; exception when others then ticket:=null; end;
    if ticket->>'status'='ok' then update private.member_push_queue set state='sent' where id=j.id;
    elsif ticket->'details'->>'error'='DeviceNotRegistered' then delete from private.member_push_devices where user_id=j.user_id and token=j.token;
    elsif ticket->>'status'='error' then update private.member_push_queue set state='failed' where id=j.id;
    elsif j.created_at<now()-interval '23 hours' then update private.member_push_queue set state='failed' where id=j.id;
    else update private.member_push_queue set receipt_request_id=null,due_at=now()+interval '5 minutes' where id=j.id; end if;
   elsif j.created_at<now()-interval '23 hours' then update private.member_push_queue set state='failed' where id=j.id;
   else update private.member_push_queue set receipt_request_id=null,due_at=now()+interval '5 minutes' where id=j.id; end if;
  end if;
 end loop;
 for j in select * from private.member_push_queue where state in ('pending','retry') and due_at<=now() order by due_at for update skip locked limit 50 loop
  if not private.member_push_still_relevant(j.user_id,j.kind,j.source_id) then
   update private.member_push_queue set state='cancelled' where id=j.id; continue;
  end if;
  select language into lang from private.member_push_devices where user_id=j.user_id and token=j.token;
  if lang is null then update private.member_push_queue set state='cancelled' where id=j.id; continue; end if;
  message:=private.member_push_text(j.user_id,j.kind,j.source_id,lang);
  destination:=private.member_push_destination(j.user_id,j.kind,j.source_id);
  begin
   update private.member_push_queue set state='sending',attempts=attempts+1,due_at=now(),request_id=net.http_post(
    url:='https://exp.host/--/api/v2/push/send',headers:=headers,
    body:=jsonb_build_object('to',j.token,'title','Grace & Gather','body',message,'sound','default','data',destination)
   ) where id=j.id;
  exception when others then
   update private.member_push_queue set attempts=attempts+1,state=case when attempts+1<3 then 'retry' else 'failed' end,due_at=now()+interval '2 minutes' where id=j.id;
  end;
 end loop;
end; $$;
revoke all on function private.dispatch_member_pushes() from public,anon,authenticated;
