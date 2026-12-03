-- Private Scripture bookmarks/highlights, separate from authored study notes.
create table private.study_passage_marks (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 kind text not null check(kind in ('saved','highlight')),
 verse text not null check(length(verse) between 1 and 160),
 reference text not null check(length(reference) between 1 and 160),
 body text not null check(length(body) between 1 and 12000),
 edition text not null check(length(edition)<=250),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(user_id,kind,verse)
);
alter table private.study_passage_marks enable row level security;
revoke all on private.study_passage_marks from public,anon,authenticated;
create index study_passage_marks_owner_page on private.study_passage_marks(user_id,kind,updated_at desc,id);

create function private.study_passage_marks(p_action text,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); k text:=p_data->>'kind'; v text:=p_data->>'verse'; result jsonb; skip integer; needle text; r private.study_passage_marks; snap timestamptz;
begin
 if u is null or not exists(select 1 from auth.users where id=u and (email_confirmed_at is not null or phone_confirmed_at is not null)) then raise exception 'sign_in_required'; end if;
 if octet_length(coalesce(p_data,'{}')::text)>150000 then raise exception 'invalid_input'; end if;
 if p_action='passage' then
   if jsonb_typeof(p_data->'verses') is distinct from 'array' or jsonb_array_length(p_data->'verses')>250 then raise exception 'invalid_input'; end if;
   select coalesce(jsonb_agg(to_jsonb(m)-'user_id'),'[]') into result
   from private.study_passage_marks m where user_id=u and verse in(select jsonb_array_elements_text(p_data->'verses'));
   return result;
 end if;
 if k is null or k not in('saved','highlight') then raise exception 'invalid_input'; end if;
 if p_action in ('list','export') then
   needle:=left(trim(coalesce(p_data->>'search','')),200);
   skip:=greatest(0,least(1000000,coalesce((p_data->>'offset')::integer,0)));
   if p_action='export' then
     snap:=least(now(),coalesce((p_data->>'snapshot')::timestamptz,now()));
     select coalesce(jsonb_agg(to_jsonb(m)-'user_id' order by m.id),'[]') into result from
       (select * from private.study_passage_marks where user_id=u and kind=k and created_at<=snap
        and (p_data->>'cursor' is null or id>(p_data->>'cursor')::uuid) order by id limit 50) m;
     return jsonb_build_object('rows',result,'snapshot',snap);
   end if;
   select coalesce(jsonb_agg(to_jsonb(m)-'user_id' order by m.updated_at desc,m.id),'[]') into result from
     (select * from private.study_passage_marks where user_id=u and kind=k and
      (needle='' or strpos(lower(body),lower(needle))>0 or strpos(lower(reference),lower(needle))>0)
      order by updated_at desc,id limit 11 offset skip) m;
   return result;
 end if;
 if v is null or v !~ '^[A-Za-z0-9:_~.-]{1,160}$' then raise exception 'invalid_input'; end if;
 if p_action='remove' then
   delete from private.study_passage_marks where user_id=u and kind=k and verse=v;
   return 'null'::jsonb;
 elsif p_action='save' then
   perform private.require_pro();
   if not private.can_participate() then raise exception 'not_allowed'; end if;
   if length(trim(coalesce(p_data->>'reference',''))) not between 1 and 160
     or length(trim(coalesce(p_data->>'body',''))) not between 1 and 12000
     or length(coalesce(p_data->>'edition',''))>250 then raise exception 'invalid_input'; end if;
   insert into private.study_passage_marks(user_id,kind,verse,reference,body,edition)
    values(u,k,v,trim(p_data->>'reference'),trim(p_data->>'body'),coalesce(p_data->>'edition',''))
    on conflict(user_id,kind,verse) do update set reference=excluded.reference,body=excluded.body,edition=excluded.edition,updated_at=now()
    returning * into r;
   return to_jsonb(r)-'user_id';
 end if;
 raise exception 'invalid_action';
end $$;
revoke all on function private.study_passage_marks(text,jsonb) from public,anon;
grant execute on function private.study_passage_marks(text,jsonb) to authenticated;
create function public.study_passage_marks(p_action text,p_data jsonb default '{}') returns jsonb
language sql security invoker set search_path='' as $$select private.study_passage_marks(p_action,p_data)$$;
revoke all on function public.study_passage_marks(text,jsonb) from public,anon;
grant execute on function public.study_passage_marks(text,jsonb) to authenticated;
