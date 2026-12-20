-- Complimentary Pro follows the trusted moderator role. Only admins bypass quotas.
create or replace function private.has_pro(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.pro_admin(p_user)
    or exists (select 1 from private.staff where user_id = p_user and role = 'moderator')
    or exists (select 1 from private.pro_entitlements
               where user_id = p_user and active and expires_at > now());
$$;
revoke all on function private.has_pro(uuid) from public, anon, authenticated;
