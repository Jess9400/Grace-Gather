import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';



const U=Array.from({length:12},(_,n)=>`00000000-0000-4000-8000-0000000000${String(n).padStart(2,'0')}`);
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
  // Twelve members with a public name, all confirmed adults unless a test says otherwise.
  for (let n=0;n<12;n++) {
   await db.query("insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())",[U[n],`m${n}@example.test`]);
   await db.query("insert into private.friend_directory(user_id,name) values($1,$2)",[U[n],'Member '+n]);
   await db.query("insert into private.week_adults(user_id) values($1)",[U[n]]);
  }
  await db.query("insert into private.staff(user_id,role) values($1,'moderator')",[U[11]]);
  return db;
}
async function as(db,user,sql,args=[],role='authenticated') {
  await db.exec('reset role'); await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]); await db.exec('set role '+role);
  try { return await db.query(sql,args); } finally { await db.exec('reset role'); }
}

// Discussion posts and replies show at once and are checked right after. A
// post the check does not pass is taken back out and goes to the moderators.
const agree=(db,user)=>as(db,user,'select public.set_ai_community_permission(true,$1)',[user]);
const submit=async(db,user,title,body,parent=null)=>(await as(db,user,'select public.community_submit($1,$2,$3,$4,$5,$6,$7) as id',[title,body,'Member','Open discussion',null,null,parent])).rows[0].id;
const service=async(db,sql,args=[])=>{ await db.exec('set role service_role'); try { return (await db.query(sql,args)).rows[0]; } finally { await db.exec('reset role'); } };
const candidate=async(db,id,actor)=>(await service(db,'select public.community_auto_candidate($1,$2) as r',[id,actor])).r;
const result=async(db,id,actor,publish,flags=[])=>(await service(db,"select public.community_auto_result($1,$2,$3,$4::text[],'Checked') as r",[id,actor,publish,flags])).r;
const row=async(db,id)=>(await db.query('select status,reviewed_at is not null as checked from public.community_posts where id=$1',[id])).rows[0];

test('a discussion and a reply show at once, then the check confirms them',async()=>{
 const db=await setup(); try {
  await agree(db,U[0]); await agree(db,U[1]);
  const topic=await submit(db,U[0],'Praying when it is hard','How do you keep praying on the days it feels empty?');
  assert.deepEqual(await row(db,topic),{status:'approved',checked:false});
  // Someone else can reply straight away, before any check has run.
  const reply=await submit(db,U[1],'','I keep it to one sentence on those days.',topic);
  assert.deepEqual(await row(db,reply),{status:'approved',checked:false});
  // The check still runs on each, for its writer only.
  assert.equal((await candidate(db,topic,U[0])).body,'How do you keep praying on the days it feels empty?');
  assert.equal(await candidate(db,topic,U[1]),null,'only the writer’s own check');
  assert.equal(await result(db,topic,U[0],true),'approved');
  assert.deepEqual(await row(db,topic),{status:'approved',checked:true});
  assert.equal(await candidate(db,topic,U[0]),null,'checked once');
  assert.equal(await result(db,reply,U[1],true),'approved');
  assert.deepEqual(await row(db,reply),{status:'approved',checked:true});
  assert.deepEqual((await db.query("select action from private.community_audit where post_id=$1 and action like 'auto%'",[topic])).rows,[{action:'auto_publish'}]);
 } finally { await db.close(); }
});

test('a post the check does not pass is taken back out and goes to the moderators',async()=>{
 const db=await setup(); try {
  await agree(db,U[0]);
  const topic=await submit(db,U[0],'A topic','Something the check will not allow.');
  assert.equal((await row(db,topic)).status,'approved');
  assert.equal(await result(db,topic,U[0],false,['abuse']),'held');
  assert.deepEqual(await row(db,topic),{status:'pending',checked:true});
  // A moderator can still decide.
  await as(db,U[11],'select public.community_review($1,true)',[topic]);
  assert.equal((await row(db,topic)).status,'approved');
 } finally { await db.close(); }
});

test('no head start without AI permission, when suspended, or under a discussion that is not showing',async()=>{
 const db=await setup(); try {
  const quiet=await submit(db,U[2],'From someone who has not agreed','This one waits for review as before.');
  assert.deepEqual(await row(db,quiet),{status:'pending',checked:false});
  assert.ok(await candidate(db,quiet,U[2]),'and can still be checked the old way');
  await agree(db,U[3]);
  await db.query('insert into private.suspensions(user_id,reason) values($1,$2)',[U[3],'test']);
  const id=(await db.query("insert into public.community_posts(author,alias,title,body) values($1,'Member','Topic','From a suspended member.') returning id",[U[3]])).rows[0].id;
  assert.equal((await row(db,id)).status,'pending');
  // A reply written straight into a held discussion does not show.
  await agree(db,U[4]);
  const under=(await db.query("insert into public.community_posts(author,parent,alias,body) values($1,$2,'Member','A reply under a held topic.') returning id",[U[4],quiet])).rows[0].id;
  assert.equal((await row(db,under)).status,'pending');
 } finally { await db.close(); }
});

test('three unchecked posts is the most anyone can have showing',async()=>{
 const db=await setup(); try {
  await agree(db,U[0]);
  const ids=[];
  for (const n of [1,2,3,4]) ids.push(await submit(db,U[0],`Topic ${n}`,`Post number ${n} in a row.`));
  assert.deepEqual(await Promise.all(ids.map(async id=>(await row(db,id)).status)),['approved','approved','approved','pending']);
  await result(db,ids[0],U[0],true);
  assert.equal((await row(db,await submit(db,U[0],'Topic 5','After one check came back.'))).status,'approved');
  // The fourth is checked and shown in the usual way.
  assert.equal(await result(db,ids[3],U[0],true),'approved');
  assert.deepEqual(await row(db,ids[3]),{status:'approved',checked:true});
 } finally { await db.close(); }
});

test('a member’s report of a showing post is still checked and resolved as before',async()=>{
 const db=await setup(); try {
  await agree(db,U[0]);
  const topic=await submit(db,U[0],'A topic','An ordinary post.');
  await result(db,topic,U[0],true);
  await as(db,U[1],'select public.community_report($1,$2)',[topic,'Please look at this']);
  assert.ok(await candidate(db,topic,U[1]));
  assert.equal(await result(db,topic,U[1],true),'approved');
  assert.equal((await db.query('select resolved from public.community_reports where post_id=$1',[topic])).rows[0].resolved,true);
  assert.deepEqual((await db.query("select action from private.community_audit where post_id=$1 and action like 'auto%' order by created_at",[topic])).rows.map(r=>r.action),['auto_publish','auto_keep']);
 } finally { await db.close(); }
});

test('shared links reveal only reviewed public text from one thread, without write access', async () => {
 const db = await setup();
 try {
  const guest = async (id, before = null) =>
    (await as(db, '', 'select public.shared_discussion($1,$2) as page', [id,before], 'anon')).rows[0].page;
  await agree(db,U[0]);
  const topic = await submit(db,U[0],'A question','How do you pray?');
  assert.equal(await guest(topic),null);
  await result(db,topic,U[0],true);
  const sources = async (items) => (await service(db,'select public.shared_translation_sources($1,$2::jsonb) as result',[topic,JSON.stringify(items)])).result;
  const fields=[{id:topic,source:'community_title'},{id:topic,source:'friend_message'}];
  assert.deepEqual(await sources(fields),[{id:topic,source:'community_title',text:'A question'}]);
  await as(db,U[0],'select public.set_ai_community_permission(false,$1)',[U[0]]);
  assert.deepEqual(await sources(fields),[]);
  await assert.rejects(as(db,'',"select public.shared_translation_sources($1,'[]')",[topic],'anon'),/permission denied/);
  assert.equal((await service(db,"select public.reserve_shared_translation() as ok")).ok,true);
  await db.exec("update private.shared_translation_usage set requests=2000");
  assert.equal((await service(db,"select public.reserve_shared_translation() as ok")).ok,false);
  const held = await submit(db,U[2],'','Waiting for review.',topic);
  assert.equal(await guest(held),null);
  assert.deepEqual(await guest(topic),{title:'A question',body:'How do you pray?',verseId:null,reference:null,comments:[],nextCursor:null});
  await db.query(`insert into public.community_posts(parent,author,alias,body,status,reviewed_at)
    select $1,$2,'Hidden name','Reply '||n,'approved',now() from generate_series(1,42) n`,[topic,U[1]]);
  const first = await guest(topic);
  assert.equal(first.comments.length,40);
  assert.deepEqual(Object.keys(first.comments[0]).sort(),['body','id']);
  const last = await guest(topic,first.nextCursor);
  assert.equal(last.comments.length,2);
  assert.equal(last.nextCursor,null);
  assert.equal(new Set([...first.comments,...last.comments].map(c=>c.id)).size,42);
  assert.deepEqual((await guest(topic,held)).comments,[]);
  await assert.rejects(as(db,'','select * from public.community_posts',[],'anon'),/permission denied/);
  await assert.rejects(as(db,'',"select public.community_submit('','Hello','Member','Open discussion',null,null,$1)",[topic],'anon'),/permission denied|unauthorized/);
  await assert.rejects(as(db,U[3],'select public.shared_discussion($1)',[topic]),/permission denied/);
  await db.query("insert into private.suspensions(user_id,reason) values($1,'test')",[U[1]]);
  assert.deepEqual((await guest(topic)).comments,[]);
  await db.query("update public.community_posts set status='removed' where id=$1",[topic]);
  assert.equal(await guest(topic),null);
 } finally { await db.close(); }
});
