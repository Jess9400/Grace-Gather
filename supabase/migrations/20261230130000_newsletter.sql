-- Public web requests go through the Edge Function. Never expose the mailing list.
create table private.newsletter (
 email text primary key check(length(email)<=254 and email=lower(trim(email))),
 locale text not null check(locale in ('en','pt','es','ru')),
 requested_at timestamptz not null default now(),
 confirmed_at timestamptz,
 consent_version text not null default 'web-2026-12-30',
 confirmation uuid unique default gen_random_uuid(),
 removal uuid unique not null default gen_random_uuid()
);
alter table private.newsletter enable row level security;
revoke all on private.newsletter from public,anon,authenticated,service_role;
create function public.newsletter_action(op text, address text default null, lang text default null, token uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 if op='subscribe' then
  perform pg_advisory_xact_lock(30122601);
  delete from private.newsletter where confirmed_at is null and requested_at<now()-interval '24 hours';
  if (select count(*) from private.newsletter where requested_at>now()-interval '1 hour')>=30 then return '"busy"'; end if;
  insert into private.newsletter(email,locale) values(address,lang)
   on conflict(email) do nothing returning jsonb_build_object('code',confirmation,'remove',removal) into result;
 elsif op='confirm' then
  update private.newsletter set confirmed_at=now(),confirmation=null where confirmation=token
   and requested_at>now()-interval '24 hours' returning 'true'::jsonb into result;
 elsif op='unsubscribe' then
  delete from private.newsletter where removal=token;
  return 'true';
 elsif op='failed' then
  delete from private.newsletter where confirmation=token and confirmed_at is null;
 elsif op='recipient' then
  select jsonb_build_object('email',email,'remove',removal) into result from private.newsletter
    where email=address and locale=lang and confirmed_at is not null;
 end if;
 return result;
end;$$;
revoke all on function public.newsletter_action(text,text,text,uuid) from public,anon,authenticated;
grant execute on function public.newsletter_action(text,text,text,uuid) to service_role;
