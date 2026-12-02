-- Additive metadata for owned notes. Sharing still uses the existing explicit
-- copy + accepted-membership checks; no private note is moved into a group.
alter table private.study_context_notes add column created_at timestamptz;
-- Older notes retain a null creation time: their last edit is the only known date.
alter table private.study_context_notes alter column created_at set default now();
alter table private.study_context_notes add column formatting jsonb not null default '[]'::jsonb
 check(jsonb_typeof(formatting)='array' and jsonb_array_length(formatting)<=300);

create index study_context_notes_owner_id on private.study_context_notes(user_id,id);

alter function private.study_notebook(text,jsonb) rename to study_notebook_before_formatting;
revoke all on function private.study_notebook_before_formatting(text,jsonb) from public,anon,authenticated;
create function private.study_notebook(p_action text,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); result jsonb; marks jsonb; mark jsonb; b text; skip integer; needle text; snapshot timestamptz; cursor_id uuid;
begin
 if u is null or not exists(select 1 from auth.users where id=u and (email_confirmed_at is not null or phone_confirmed_at is not null)) then raise exception 'sign_in_required'; end if;
 if octet_length(coalesce(p_data,'{}')::text)>110000 then raise exception 'invalid_input'; end if;
 if p_action='notes_page' then
  skip:=greatest(0,least(1000000,coalesce((p_data->>'offset')::integer,0)));
  needle:=left(trim(coalesce(p_data->>'search','')),200);
  select coalesce(jsonb_agg(to_jsonb(n)-'user_id' order by n.updated_at desc,n.id),'[]') into result from
   (select * from private.study_context_notes where user_id=u and
    (needle='' or strpos(lower(body),lower(needle))>0 or strpos(lower(reference),lower(needle))>0)
    order by updated_at desc,id limit 11 offset skip) n;
  return result;
 elsif p_action='export_notes' then
  snapshot:=least(now(),coalesce((p_data->>'snapshot')::timestamptz,now()));
  cursor_id:=(p_data->>'cursor')::uuid;
  select coalesce(jsonb_agg(to_jsonb(n)-'user_id' order by n.id),'[]') into result from
   (select * from private.study_context_notes where user_id=u and coalesce(created_at,updated_at)<=snapshot
    and (cursor_id is null or id>cursor_id) order by id limit 50) n;
  return jsonb_build_object('rows',result,'snapshot',snapshot);
 end if;
 if p_action='save' and p_data ? 'formatting' then
  marks:=p_data->'formatting'; b:=trim(coalesce(p_data->>'body',''));
  if jsonb_typeof(marks) is distinct from 'array' or jsonb_array_length(marks)>300 then raise exception 'invalid_formatting'; end if;
  for mark in select value from jsonb_array_elements(marks) loop
   if jsonb_typeof(mark)<>'object' or coalesce(mark->>'style','') not in('bold','underline','highlight')
   or coalesce(mark->>'start','') !~ '^[0-9]{1,5}$' or coalesce(mark->>'end','') !~ '^[0-9]{1,5}$'
   or (mark->>'start')::integer >= (mark->>'end')::integer or (mark->>'end')::integer > length(b)*2 then raise exception 'invalid_formatting'; end if;
  end loop;
 end if;
 -- Delegate authorization and existing Pro, input, pair/group and block checks.
 result:=private.study_notebook_before_formatting(p_action,p_data-'formatting');
 if p_action='save' then
  -- Older clients have no formatting: clear old ranges when their text changes.
  update private.study_context_notes set formatting=coalesce(marks,'[]')
  where user_id=u and id=(result->>'id')::uuid;
 elsif p_action='notes' then
  select coalesce(jsonb_agg(x.value||jsonb_build_object('created_at',n.created_at,'formatting',n.formatting) order by x.ordinality),'[]') into result
  from jsonb_array_elements(result) with ordinality x(value,ordinality)
  join private.study_context_notes n on n.id::text=x.value->>'id' and n.user_id=u;
 end if;
 return result;
end;$$;
revoke all on function private.study_notebook(text,jsonb) from public,anon;
grant execute on function private.study_notebook(text,jsonb) to authenticated;
