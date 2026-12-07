-- Bind the private helpers when these service-only wrappers are defined.
-- The service role can execute the helpers but cannot look up names in private.
create or replace function public.group_auto_candidate(p_post uuid,p_actor uuid)
returns jsonb language sql stable security invoker set search_path=''
return private.group_auto_candidate(p_post,p_actor);

create or replace function public.group_auto_result(p_post uuid,p_actor uuid,p_publish boolean,p_flags text[])
returns text language sql security invoker set search_path=''
return private.group_auto_result(p_post,p_actor,p_publish,p_flags);
