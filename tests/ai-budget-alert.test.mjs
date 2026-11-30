import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

// Staff hear when the shared daily AI budget (500 calls) runs low: one alert
// at 70% and one at 100%, with no user content, and the limit itself unchanged.
const author='11111111-1111-4111-8111-111111111111', staff='33333333-3333-4333-8333-333333333333', other='44444444-4444-4444-8444-444444444444';
async function setup() {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls; create schema auth;
    create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,phone_confirmed_at timestamptz);
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    create function auth.jwt() returns jsonb language sql stable as $$select '{}'::jsonb$$;
    grant usage on schema auth to authenticated,anon; grant execute on function auth.uid(),auth.jwt() to authenticated,anon;
    create schema storage; create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
    create function storage.foldername(name text) returns text[] language sql immutable as $$select (string_to_array(name,'/'))[1:array_length(string_to_array(name,'/'),1)-1]$$;
    alter table storage.objects enable row level security; grant usage on schema storage to authenticated; grant select,insert,update,delete on storage.objects to authenticated;
    alter default privileges in schema public grant all on tables to anon,authenticated,service_role;
    alter default privileges in schema public grant execute on functions to anon,authenticated,service_role;`);
  for (const file of (await readdir(new URL('../supabase/migrations/',import.meta.url))).filter(f=>f.endsWith('.sql')).sort()) {
    const sql=(await readFile(new URL('../supabase/migrations/'+file,import.meta.url),'utf8')).replace(/^select cron\.schedule\([^\n]+;$/gm,'');
    await db.exec(sql);
  }
  await db.exec(`insert into auth.users(id,email,email_confirmed_at) values('${author}','author@example.test',now()),('${staff}','staff@example.test',now()),('${other}','other@example.test',now());
    insert into private.staff(user_id,role) values('${staff}','moderator');
    insert into private.moderator_devices(user_id,token) values('${staff}','ExponentPushToken[test-staff]');`);
  return db;
}
const today = "to_char(clock_timestamp() at time zone 'UTC','YYYYMMDD')";
const used = (db,n) => db.query(`insert into private.ai_usage(key,requests,expires_at) values('global:'||${today},$1,now()+interval '2 days') on conflict(key) do update set requests=excluded.requests`,[n]);
async function as(db,user,sql,args=[],role='authenticated') {
  await db.exec('reset role'); await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]); await db.exec('set role '+role);
  try { return await db.query(sql,args); } finally { await db.exec('reset role'); }
}
const reserve = async (db,user) => (await db.query("select public.reserve_ai_request($1,'journey') as ok",[user])).rows[0].ok;
const alerts = async (db) => (await db.query("select source_id,user_id,token from private.moderator_push_queue where category='ai_budget' order by source_id")).rows;

test('one alert when the day passes 70%, one when the limit is reached, and the limit still holds', async()=>{
 const db=await setup(); try {
  const day=(await db.query(`select ${today} as d`)).rows[0].d;
  await used(db,348);
  assert.equal(await reserve(db,author),true);
  assert.deepEqual(await alerts(db),[]);
  assert.equal(await reserve(db,author),true); // the 350th call of the day
  assert.deepEqual(await alerts(db),[{source_id:day+':70',user_id:staff,token:'ExponentPushToken[test-staff]'}]);
  assert.equal(await reserve(db,other),true);
  assert.equal((await alerts(db)).length,1,'only once at 70%');
  await used(db,499);
  assert.equal(await reserve(db,other),true); // the 500th
  assert.deepEqual((await alerts(db)).map(a=>a.source_id),[day+':100',day+':70']);
  assert.equal(await reserve(db,author),false,'the daily limit itself is unchanged');
  assert.equal((await alerts(db)).length,2);
 } finally { await db.close(); }
});

test('the alert stays relevant only on its own day and names no person or content', async()=>{
 const db=await setup(); try {
  const day=(await db.query(`select ${today} as d`)).rows[0].d;
  const pending=async id=>(await db.query("select private.moderation_item_pending('ai_budget',$1) as p",[id])).rows[0].p;
  assert.equal(await pending(day+':70'),true);
  assert.equal(await pending('20000101:70'),false);
  const sql=await readFile(new URL('../supabase/migrations/20261130120000_ai_budget_alert.sql',import.meta.url),'utf8');
  assert.match(sql,/'AI use has passed 70% of today''s limit\.'/);
  assert.match(sql,/'Today''s AI limit is reached: journal replies use the simple fallback until 00:00 UTC\.'/);
  // Suspended staff are never alerted; members can't call the alert directly.
  await db.query("insert into private.suspensions(user_id,reason) values($1,'test')",[staff]);
  await db.query("select private.queue_ai_budget_alert($1)",[day+':70']);
  assert.deepEqual(await alerts(db),[]);
  await assert.rejects(as(db,author,"select private.queue_ai_budget_alert('x')"));
  await assert.rejects(as(db,author,"select public.reserve_ai_request($1,'journey')",[author]));
 } finally { await db.close(); }
});
