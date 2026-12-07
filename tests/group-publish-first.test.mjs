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
const call=async(db,user,action,data={})=>(await as(db,user,'select public.week_together($1,$2::jsonb) as r',[action,JSON.stringify(data)])).rows[0].r;
const state=(db,user)=>call(db,user,'state',{language:'en'});
const join=(db,user)=>call(db,user,'join',{topic:'lonely',language:'en'});

// Group messages show at once and are checked right after. A message the
// check does not pass is taken back out and goes to the moderators.
const agree=(db,user)=>as(db,user,'select public.set_ai_community_permission(true,$1)',[user]);
const service=async(db,sql,args=[])=>{ await db.exec('set role service_role'); try { return (await db.query(sql,args)).rows[0]; } finally { await db.exec('reset role'); } };
const begin=async(db,id,actor)=>(await service(db,'select public.group_check_begin($1,$2) as r',[id,actor])).r;
const result=async(db,id,actor,publish,flags=[])=>(await service(db,'select public.group_auto_result($1,$2,$3,$4::text[]) as r',[id,actor,publish,flags])).r;
const row=async(db,id)=>(await db.query('select pending,removed,published_at is not null as showing,reviewed_at is not null as checked,screening_flags as flags from private.group_messages where id=$1',[id])).rows[0];
const seenBy=async(db,user)=>(await call(db,user,'messages')).map(m=>m.body);
async function openGroup(db){ for (const u of U.slice(0,4)) { await agree(db,u); await join(db,u); } }

test('a message shows for the others at once, then the check confirms it',async()=>{
 const db=await setup(); try {
  for (const n of [1,2,3]) await db.query("insert into private.member_push_devices(user_id,token,language) values($1,$2,'en')",[U[n],'ExponentPushToken[p'+n+']']);
  await openGroup(db);
  await db.exec("delete from private.member_push_queue");
  const body='Glad to meet everyone here.';
  const {id}=await call(db,U[0],'send_for_review',{body});
  assert.deepEqual(await row(db,id),{pending:false,removed:false,showing:true,checked:false,flags:[]});
  assert.deepEqual(await seenBy(db,U[1]),[body],'another member reads it before any check has run');
  const shownAt=(await db.query('select published_at from private.group_messages where id=$1',[id])).rows[0].published_at;
  // The check still runs on it, and approval keeps the moment it first showed.
  assert.deepEqual(await begin(db,id,U[0]),{body});
  assert.equal(await result(db,id,U[0],true),'approved');
  assert.deepEqual(await row(db,id),{pending:false,removed:false,showing:true,checked:true,flags:[]});
  assert.equal(String((await db.query('select published_at from private.group_messages where id=$1',[id])).rows[0].published_at),String(shownAt));
  assert.deepEqual(await begin(db,id,U[0]),{publication:'unchanged'},'checked once');
  // The others were alerted when it first showed.
  assert.equal((await db.query("select count(*)::int as n from private.member_push_queue where kind='group_message'")).rows[0].n,3);
 } finally { await db.close(); }
});

test('a message the check does not pass is taken back out and goes to the moderators',async()=>{
 const db=await setup(); try {
  await openGroup(db);
  const body='Something the check will not allow.';
  const {id}=await call(db,U[0],'send_for_review',{body});
  assert.deepEqual(await seenBy(db,U[1]),[body]);
  await begin(db,id,U[0]);
  assert.equal(await result(db,id,U[0],false,['abuse']),'held');
  assert.deepEqual(await row(db,id),{pending:true,removed:false,showing:false,checked:true,flags:['abuse']});
  assert.deepEqual(await seenBy(db,U[1]),[],'the others no longer see it');
  const mine=await call(db,U[0],'messages');
  assert.equal(mine.length,1); assert.equal(mine[0].pending,true,'the writer sees it waiting');
  const queue=(await as(db,U[11],"select public.group_chat_command('pending_reviews','{}'::jsonb) as r")).rows[0].r;
  assert.ok(JSON.stringify(queue).includes(id),'it is in the moderators’ list');
  // A moderator can still let it through.
  await as(db,U[11],"select public.group_chat_command('review_message',$1::jsonb)",[JSON.stringify({id,approve:true})]);
  assert.deepEqual(await seenBy(db,U[1]),[body]);
 } finally { await db.close(); }
});

test('no head start without AI permission, when suspended, or outside the seven-day groups',async()=>{
 const db=await setup(); try {
  for (const u of U.slice(0,4)) await join(db,u);          // nobody has agreed to AI checks
  let {id}=await call(db,U[0],'send_for_review',{body:'Hello from someone who has not agreed.'});
  assert.equal((await row(db,id)).pending,true);
  assert.deepEqual(await seenBy(db,U[1]),[]);
  await agree(db,U[2]);
  ({id}=await call(db,U[2],'send_for_review',{body:'Hello from someone who has agreed.'}));
  assert.equal((await row(db,id)).showing,true);
  // An older app that uses the plain send action gets the same treatment.
  ({id}=await call(db,U[2],'send',{body:'Sent by an older version of the app.'}));
  assert.equal((await row(db,id)).showing,true);
  // A suspended member's message, however it is written, never shows first.
  const chat=(await db.query('select chat_id from private.week_groups limit 1')).rows[0].chat_id;
  await agree(db,U[3]);
  await db.query('insert into private.suspensions(user_id,reason) values($1,$2)',[U[3],'test']);
  id=(await db.query('insert into private.group_messages(chat_id,sender,body) values($1,$2,$3) returning id',[chat,U[3],'From a suspended member.'])).rows[0].id;
  assert.equal((await row(db,id)).pending,true);
  // A chat that is not one of the seven-day groups keeps the old order.
  const other=(await db.query(`insert into private.group_chats(slug,title,description) values('other-room','{"en":"Room"}','{"en":"Room"}') returning id`)).rows[0].id;
  id=(await db.query('insert into private.group_messages(chat_id,sender,body) values($1,$2,$3) returning id',[other,U[2],'In another kind of room.'])).rows[0].id;
  assert.equal((await row(db,id)).pending,true);
 } finally { await db.close(); }
});

test('three unchecked messages is the most anyone can have showing',async()=>{
 const db=await setup(); try {
  await openGroup(db);
  const ids=[];
  for (const n of [1,2,3,4]) ids.push((await call(db,U[0],'send_for_review',{body:`Message number ${n} in a row.`})).id);
  assert.deepEqual(await Promise.all(ids.map(async id=>(await row(db,id)).showing)),[true,true,true,false]);
  assert.equal((await seenBy(db,U[1])).length,3);
  // Once one is checked there is room again; the fourth is checked and shown in the usual way.
  await begin(db,ids[0],U[0]); await result(db,ids[0],U[0],true);
  const next=(await call(db,U[0],'send_for_review',{body:'One more after a check came back.'})).id;
  assert.equal((await row(db,next)).showing,true);
  assert.deepEqual(await begin(db,ids[3],U[0]),{body:'Message number 4 in a row.'});
  assert.equal(await result(db,ids[3],U[0],true),'approved');
  assert.equal((await row(db,ids[3])).showing,true);
  // Someone else is not held back by this member's backlog.
  const theirs=(await call(db,U[1],'send_for_review',{body:'A reply from another member.'})).id;
  assert.equal((await row(db,theirs)).showing,true);
 } finally { await db.close(); }
});

test('a showing message whose check could not run is picked up by the server re-check',async()=>{
 const db=await setup(); try {
  await openGroup(db);
  const {id}=await call(db,U[0],'send_for_review',{body:'The check did not reach the AI.'});
  await db.query("update private.group_messages set created_at=now()-interval '2 minutes' where id=$1",[id]);
  const ticket=(await db.query("insert into private.group_sweep_tickets(expires_at) values(now()+interval '2 minutes') returning id")).rows[0].id;
  assert.deepEqual((await service(db,'select public.group_sweep_claim($1) as r',[ticket])).r,[{id,sender:U[0]}]);
  // A remembered short text is confirmed without the AI and keeps showing.
  const amen=(await call(db,U[1],'send_for_review',{body:'Amen'})).id;
  await begin(db,amen,U[1]); await result(db,amen,U[1],true);
  const again=(await call(db,U[2],'send_for_review',{body:'amen'})).id;
  assert.deepEqual(await begin(db,again,U[2]),{publication:'approved',known:true});
  assert.deepEqual(await row(db,again),{pending:false,removed:false,showing:true,checked:true,flags:[]});
 } finally { await db.close(); }
});
