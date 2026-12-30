-- Manual release step only. Never run during preview.
-- Store the matching random Edge secret in Vault as letters_cron_secret first.
do $$
begin
 if not exists(select from vault.decrypted_secrets where name='letters_cron_secret' and length(decrypted_secret)>=32) then
  raise exception 'Missing letters cron credential';
 end if;
 perform cron.schedule('grace-letters','*/5 * * * *',$job$
  select net.http_post(
   url:='https://gxuwmgztksktacwvdipy.supabase.co/functions/v1/letters',
   headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||
     (select decrypted_secret from vault.decrypted_secrets where name='letters_cron_secret')),
   body:='{"action":"dispatch"}'::jsonb,timeout_milliseconds:=55000
  );
 $job$);
end;$$;
