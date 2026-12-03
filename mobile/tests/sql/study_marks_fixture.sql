-- Synthetic users and membership only; NEVER run on the live project.
begin;
create schema auth;
create schema private;
create table auth.users(id uuid primary key,email_confirmed_at timestamptz,phone_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create function private.require_pro() returns void language plpgsql as $$begin
 if current_setting('test.pro',true) is distinct from 'on' then raise exception 'pro_required'; end if;
end$$;
create function private.can_participate() returns boolean language sql as $$select current_setting('test.suspended',true) is distinct from 'on'$$;
grant usage on schema public,private,auth to authenticated;
insert into auth.users values
 ('00000000-0000-0000-0000-000000000001',now(),null),
 ('00000000-0000-0000-0000-000000000002',now(),null),
 ('00000000-0000-0000-0000-000000000003',null,null);
