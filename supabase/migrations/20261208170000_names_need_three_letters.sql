-- A name others see needs at least three letters.
--
-- The app has this rule where a name is typed. This is the same rule on the
-- server, so no version of the app can save a one- or two-letter name.
--
-- It applies only when a name is set or changed. People who already have a
-- shorter name keep working: saving other settings does not touch them, and
-- their name stays until they change it. An empty name is still accepted
-- here, because a profile can be saved before its name is chosen; the app
-- asks for the name before onboarding can finish.
--
-- Apply by hand like every migration (docs/operations/pending-server-steps.md);
-- safe to run again.

create or replace function private.name_needs_three_letters() returns trigger
language plpgsql set search_path='' as $$
declare n int := char_length(btrim(coalesce(new.name,'')));
begin
  if (tg_op='INSERT' or new.name is distinct from old.name) and n between 1 and 2 then
    raise exception 'name_too_short';
  end if;
  return new;
end;
$$;
revoke all on function private.name_needs_three_letters() from public,anon,authenticated;
drop trigger if exists name_needs_three_letters on public.profiles;
create trigger name_needs_three_letters before insert or update of name on public.profiles
for each row execute function private.name_needs_three_letters();

-- The name shown on a discussion post or reply follows the same rule.
create or replace function private.alias_needs_three_letters() returns trigger
language plpgsql set search_path='' as $$
begin
  if char_length(btrim(coalesce(new.alias,'')))<3 then raise exception 'name_too_short'; end if;
  return new;
end;
$$;
revoke all on function private.alias_needs_three_letters() from public,anon,authenticated;
drop trigger if exists alias_needs_three_letters on public.community_posts;
create trigger alias_needs_three_letters before insert on public.community_posts
for each row execute function private.alias_needs_three_letters();
