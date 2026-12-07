import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

// A week together: small private groups that open as soon as 4 people are in,
// last seven days, and leave friendships behind.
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
async function approve(db,id) {
  await as(db,U[11],"select public.group_chat_command('review_message',$1::jsonb)",[JSON.stringify({id,approve:true})]);
}
// The old rule opened groups on their Monday; the date no longer matters.
const monday=db=>db.exec("update private.week_groups set starts_on=(now() at time zone 'UTC')::date where status='forming'");

test('the moderation service can screen group messages without private schema access', async () => {
 const db = await setup();
 try {
  for (const u of U.slice(0,4)) await join(db,u);
  const body = 'Glad to meet everyone.';
  const { id } = await call(db,U[0],'send',{body});
  const candidate = (member, role = 'service_role') =>
   as(db,member,'select public.group_auto_candidate($1,$2) as candidate',[id,member],role)
    .then(result => result.rows[0].candidate);
  assert.equal((await db.query("select has_schema_privilege('service_role','private','usage') as allowed")).rows[0].allowed,false);
  assert.equal(await candidate(U[0]),null,'the bot requires consent');
  await as(db,U[0],"select public.set_ai_community_permission(true,$1)",[U[0]]);
  assert.deepEqual(await candidate(U[0]),{body});
  assert.equal(await candidate(U[1]),null,'only the author can request screening');
  await assert.rejects(candidate(U[0],'authenticated'),/permission denied/);
  const result = await as(db,U[0],"select public.group_auto_result($1,$2,true,'{}') as status",[id,U[0]],'service_role');
  assert.equal(result.rows[0].status,'approved');
  assert.equal((await call(db,U[1],'messages'))[0].body,body);
 } finally { await db.close(); }
});

test('a group opens the moment its fourth member joins, and lasts seven days from then',async()=>{
 const db=await setup(); try {
  for (const n of [0,1,2]) await join(db,U[n]);
  let s=await state(db,U[0]);
  assert.equal(s.mine.status,'forming','three is not enough'); assert.equal(s.mine.count,3); assert.equal(s.forming.lonely.count,3);
  await assert.rejects(call(db,U[0],'messages'),/not_open/);
  // Waiting does not depend on the day of the week.
  await monday(db);
  assert.equal((await state(db,U[0])).mine.status,'forming');
  await join(db,U[3]);
  s=await state(db,U[3]);
  assert.equal(s.mine.status,'open','open as soon as the fourth person is in'); assert.equal(s.mine.count,4); assert.equal(s.mine.week,1);
  assert.deepEqual(s.forming,{},'the waiting list is now a group');
  const left=new Date(s.mine.endsAt)-Date.now();
  assert.ok(left>6.99*86400000 && left<=7*86400000,'seven days from the moment it opened');
  assert.equal(s.mine.startsOn,new Date().toISOString().slice(0,10));
 } finally { await db.close(); }
});

test('a room takes eight; the ninth starts the next waiting list; people join once, as adults with a name',async()=>{
 const db=await setup(); try {
  await db.query('delete from private.week_adults where user_id=$1',[U[9]]);
  await assert.rejects(join(db,U[9]),/adult_required/);
  await call(db,U[9],'adult');
  await db.query('delete from private.friend_directory where user_id=$1',[U[10]]);
  await assert.rejects(join(db,U[10]),/name_required/);
  // The first four open the room; the next four are late joiners in its first two days.
  for (let n=0;n<8;n++) await join(db,U[n]);
  await assert.rejects(join(db,U[0]),/already_in/);
  let s=await state(db,U[7]);
  assert.equal(s.mine.status,'open'); assert.equal(s.mine.count,8);
  // The room is full, so the ninth person waits for the next one.
  await join(db,U[8]);
  s=await state(db,U[8]);
  assert.equal(s.mine.status,'forming'); assert.equal(s.mine.count,1);
  assert.deepEqual((await db.query("select count(*)::int as n from private.week_members group by group_id order by n desc")).rows.map(r=>r.n),[8,1]);
  assert.equal((await db.query("select count(*)::int as n from private.group_chats where not open")).rows[0].n,1);
  // A waiting list that already holds more than eight (from before this rule) still splits evenly.
  const db2=await setup(); try {
   const g=(await db2.query("insert into private.week_groups(topic,language,starts_on) values('lonely','en',current_date+30) returning id")).rows[0].id;
   for (let n=0;n<9;n++) await db2.query('insert into private.week_members(group_id,user_id,joined_at) values($1,$2,now()+make_interval(secs=>$3))',[g,U[n],n]);
   await state(db2,U[0]);
   assert.deepEqual((await db2.query("select count(*)::int as n from private.week_members group by group_id order by n desc")).rows.map(r=>r.n),[5,4]);
  } finally { await db2.close(); }
 } finally { await db.close(); }
});

test('the directory separates live and upcoming joins and keeps rooms private', async () => {
 const db = await setup();
 try {
  for (const n of [0, 1, 2, 3]) await join(db, U[n]);
  await monday(db);
  const outsider = await state(db, U[4]);
  assert.equal(outsider.mine, null);
  assert.deepEqual(Object.keys(outsider.live.lonely).sort(), ['endsAt', 'joinable', 'startsOn']);
  assert.equal(outsider.live.lonely.joinable, true);
  assert.deepEqual((await call(db, U[4], 'state', { language: 'pt' })).live, {});
  await assert.rejects(call(db, U[4], 'messages'), /not_in_group/);

  await call(db, U[4], 'join', { topic: 'lonely', language: 'en', stage: 'upcoming' });
  assert.equal((await state(db, U[4])).mine.status, 'forming');
  for (const n of [5, 6, 7, 8]) {
   await call(db, U[n], 'join', { topic: 'lonely', language: 'en', stage: 'live' });
  }
  assert.equal((await state(db, U[5])).mine.status, 'open');
  const full = await state(db, U[9]);
  assert.equal(full.live.lonely.joinable, false);
  assert.equal(full.forming.lonely.count, 1);
  await assert.rejects(call(db, U[9], 'join', { topic: 'lonely', language: 'en', stage: 'live' }), /group_closed/);
  assert.equal((await state(db, U[9])).mine, null);
 } finally {
  await db.close();
 }
});

test('only members read and write; words only; the room is hidden from the open chats',async()=>{
 const db=await setup(); try {
  for (const n of [0,1,2,3]) await join(db,U[n]);
  await monday(db); await state(db,U[0]);
  const {id}=await call(db,U[0],'send_for_review',{body:'Hello from Lisbon.'});
  assert.deepEqual(await call(db,U[1],'messages'),[]);
  await approve(db,id);
  await assert.rejects(call(db,U[0],'send',{body:'see https://example.com'}),/no_links/);
  await assert.rejects(call(db,U[0],'send',{body:'write me at mysite.com'}),/no_links/);
  await assert.rejects(call(db,U[5],'messages'),/not_in_group/);
  await assert.rejects(call(db,U[5],'send',{body:'hi'}),/not_in_group/);
  const seen=await call(db,U[1],'messages');
  assert.equal(seen.length,1); assert.equal(seen[0].name,'Member 0'); assert.equal(seen[0].mine,false);
  assert.ok(!JSON.stringify(seen).includes(U[0]),'no user ids leave the server');
  // The open group chats never list or serve a week room.
  const open=(await as(db,U[5],"select public.group_chat_command('list','{}'::jsonb) as r")).rows[0].r;
  assert.ok(open.chats.every(c=>!c.slug.startsWith('week-')));
  const room=(await db.query('select chat_id from private.week_groups')).rows[0].chat_id;
  await assert.rejects(as(db,U[5],"select public.group_chat_command('messages',$1::jsonb)",[JSON.stringify({chat:room})]),/unavailable/);
  await assert.rejects(as(db,U[0],'select * from private.week_members'));
  // Reports use the existing pipeline; two reports hide a message in a small room.
  for (const n of [1,2]) await as(db,U[n],"select public.group_chat_command('report',$1::jsonb)",[JSON.stringify({message:seen[0].id,reason:'unkind'})]);
  assert.equal((await call(db,U[3],'messages')).length,0);
  assert.equal((await as(db,U[11],"select public.group_chat_command('reports','{}'::jsonb) as r")).rows[0].r.length,2);
 } finally { await db.close(); }
});

test('friends are made the ordinary way: a request to someone in your group, which they accept',async()=>{
 const db=await setup(); try {
  for (const n of [0,1,2,3]) await join(db,U[n]);
  await monday(db); await state(db,U[0]);
  const members=await call(db,U[0],'members');
  assert.equal(members.length,4); assert.ok(!JSON.stringify(members).includes(U[1]));
  const other=members.find(m=>m.name==='Member 1');
  await call(db,U[0],'befriend',{member:other.key});
  assert.deepEqual((await db.query('select sender,recipient,status from private.friend_links')).rows,[{sender:U[0],recipient:U[1],status:'pending'}]);
  assert.equal((await call(db,U[0],'members')).find(m=>m.name==='Member 1').friend,'sent');
  assert.equal((await call(db,U[1],'members')).find(m=>m.name==='Member 0').friend,'incoming');
  await assert.rejects(call(db,U[0],'befriend',{member:'0000000000000000'}),/invalid_target/);
  await assert.rejects(call(db,U[5],'befriend',{member:other.key}),/not_in_group/);
 } finally { await db.close(); }
});

test('after seven days the room is read-only, then deleted; four saying yes keeps it open',async()=>{
 const db=await setup(); try {
  for (const n of [0,1,2,3,4]) await join(db,U[n]);
  await monday(db); await state(db,U[0]);
  await call(db,U[0],'send',{body:'Day one.'});
  for (const n of [0,1,2,3]) await call(db,U[n],'stay',{stay:true});
  await call(db,U[4],'stay',{stay:false});
  await db.exec("update private.week_groups set ends_at=now()-interval '1 minute'");
  let s=await state(db,U[0]);
  assert.equal(s.mine.week,2,'four of five said yes'); assert.equal(s.mine.count,4); assert.equal(s.mine.ended,false);
  assert.equal((await state(db,U[4])).mine,null,'those who did not say yes are free to join another');
  await call(db,U[0],'send',{body:'Week two.'});
  // The second week ends with only three saying yes: read-only, and nobody is held back.
  for (const n of [0,1,2]) await call(db,U[n],'stay',{stay:true});
  await db.exec("update private.week_groups set ends_at=now()-interval '1 minute'");
  s=await state(db,U[0]);
  assert.equal(s.mine.ended,true);
  await assert.rejects(call(db,U[0],'send',{body:'too late'}),/ended/);
  assert.equal((await call(db,U[0],'messages')).length,2,'still readable');
  await join(db,U[1]);
  assert.equal((await state(db,U[1])).mine.status,'forming');
  await db.exec("update private.week_groups set ends_at=now()-interval '4 days' where status='open'");
  await state(db,U[0]);
  assert.equal((await db.query("select count(*)::int as n from private.group_messages")).rows[0].n,0,'messages are deleted three days after the end');
  assert.equal((await state(db,U[0])).mine,null);
 } finally { await db.close(); }
});

test('silent members do not stop the others from carrying on',async()=>{
 const db=await setup(); try {
  for (const n of [0,1,2,3,4,5,6,7]) await join(db,U[n]);
  await monday(db); await state(db,U[0]);
  for (const n of [0,1,2,3]) await call(db,U[n],'stay',{stay:true});
  await db.exec("update private.week_groups set ends_at=now()-interval '1 minute'");
  const s=await state(db,U[0]);
  assert.equal(s.mine.week,2,'four of eight said yes and four never answered'); assert.equal(s.mine.count,4);
  assert.equal((await state(db,U[7])).mine,null);
  // Three is no longer enough to carry on.
  for (const n of [0,1,2]) await call(db,U[n],'stay',{stay:true});
  await db.exec("update private.week_groups set ends_at=now()-interval '1 minute'");
  assert.equal((await state(db,U[0])).mine.ended,true);
 } finally { await db.close(); }
});

test('a reported message leaves the reporter\'s screen at once, and the state says when others last wrote',async()=>{
 const db=await setup(); try {
  for (const n of [0,1,2,3]) await join(db,U[n]);
  await monday(db);
  assert.equal((await state(db,U[0])).mine.latestAt,null);
  const {id}=await call(db,U[0],'send_for_review',{body:'Hello from me.'});
  await approve(db,id);
  const {rows:[{published_at}]}=await db.query('select published_at from private.group_messages where id=$1',[id]);
  assert.equal((await state(db,U[0])).mine.latestAt,null,'your own message is not news to you');
  const at=(await state(db,U[1])).mine.latestAt;
  assert.ok(at,'the others see that someone wrote');
  const seen=await call(db,U[1],'messages');
  assert.equal(new Date(published_at).getTime(),new Date(at).getTime());
  await as(db,U[1],"select public.group_chat_command('report',$1::jsonb)",[JSON.stringify({message:seen[0].id,reason:'unkind'})]);
  assert.equal((await call(db,U[1],'messages')).length,0,'hidden from the person who reported it');
  assert.equal((await state(db,U[1])).mine.latestAt,null);
  assert.equal((await call(db,U[2],'messages')).length,1,'still there for the others until a second report');
  assert.equal((await call(db,U[0],'messages')).length,1,'and for its author');
 } finally { await db.close(); }
});

test('the people who were waiting get a phone alert when their group opens; tapping it opens the group',async()=>{
 const db=await setup(); try {
  // Members 0, 1 and 3 have alerts turned on; member 2 does not.
  for (const n of [0,1,3]) await db.query("insert into private.member_push_devices(user_id,token,language) values($1,$2,'en')",[U[n],'ExponentPushToken[m'+n+']']);
  for (const n of [0,1,2]) await join(db,U[n]);
  await state(db,U[0]);
  assert.equal((await db.query("select count(*)::int as n from private.member_push_queue where kind='group'")).rows[0].n,0,'nothing while it waits');
  await join(db,U[3]); await state(db,U[3]);
  const queued=(await db.query("select user_id,source_id from private.member_push_queue where kind='group' order by user_id")).rows;
  assert.deepEqual(queued.map(r=>r.user_id),[U[0],U[1]],'the two who were waiting with alerts on; not the person who just joined');
  const group=(await db.query('select group_id from private.week_members where user_id=$1',[U[0]])).rows[0].group_id;
  assert.equal(queued[0].source_id,group);
  const one=async(sql,args)=>(await db.query(sql,args)).rows[0].r;
  assert.equal(await one("select private.member_push_still_relevant($1,'group',$2) as r",[U[0],group]),true);
  assert.deepEqual(await one("select private.member_push_destination($1,'group',$2) as r",[U[0],group]),{screen:'week',groupId:group});
  // Someone who left, or a group that has ended, is not alerted.
  await call(db,U[1],'leave');
  assert.equal(await one("select private.member_push_still_relevant($1,'group',$2) as r",[U[1],group]),false);
  await db.exec("update private.week_groups set ends_at=now()-interval '1 minute'");
  assert.equal(await one("select private.member_push_still_relevant($1,'group',$2) as r",[U[0],group]),false);
  // Other alerts still go where they went.
  assert.deepEqual(await one("select private.member_push_destination($1,'prayer',$2) as r",[U[0],group]),{screen:'notifications'});
  // Opening again later does not repeat the alert.
  await state(db,U[0]);
  assert.equal((await db.query("select count(*)::int as n from private.member_push_queue where kind='group'")).rows[0].n,2);
 } finally { await db.close(); }
});

test('the group and alert migrations are safe to run a second time',async()=>{
 const db=await setup(); try {
  for (const file of ['20261207120000_week_open_at_four.sql','20261207130000_week_open_push.sql','20261207140000_alerts_say_what_happened.sql','20261207150000_week_suggested_groups.sql'])
   await db.exec(await readFile(new URL('../supabase/migrations/'+file,import.meta.url),'utf8'));
  for (const n of [0,1,2,3]) await join(db,U[n]);
  assert.equal((await state(db,U[0])).mine.status,'open');
  assert.deepEqual((await db.query("select private.member_push_destination($1,'group',$1) as r",[U[0]])).rows[0].r,{screen:'week'});
  assert.deepEqual((await db.query("select private.member_push_destination($1,'prayer',$1) as r",[U[0]])).rows[0].r,{screen:'notifications'});
 } finally { await db.close(); }
});

test('a new message in your group alerts the other members, at most once an hour',async()=>{
 const db=await setup(); try {
  for (const n of [0,1,2]) await db.query("insert into private.member_push_devices(user_id,token,language) values($1,$2,'en')",[U[n],'ExponentPushToken[g'+n+']']);
  for (const n of [0,1,2,3]) await join(db,U[n]);
  await state(db,U[0]);
  await db.exec("delete from private.member_push_queue");
  const alerts=async()=>(await db.query("select user_id,source_id,group_key from private.member_push_queue where kind='group_message' order by user_id")).rows;
  const send=async(n,body)=>{ await call(db,U[n],'send',{body});
   return (await db.query('select id,pending from private.group_messages where sender=$1 order by created_at desc limit 1',[U[n]])).rows[0]; };
  // A message waiting for review alerts nobody; once it is approved the others are told.
  const first=await send(0,'Hello everyone.');
  if (first.pending) { assert.equal((await alerts()).length,0); await approve(db,first.id); }
  let rows=await alerts();
  assert.deepEqual(rows.map(r=>r.user_id),[U[1],U[2]],'the members with alerts on, never the writer');
  assert.equal(rows[0].source_id,first.id);
  const one=async(sql,args)=>(await db.query(sql,args)).rows[0].r;
  assert.equal(await one("select private.member_push_still_relevant($1,'group_message',$2) as r",[U[1],first.id]),true);
  assert.equal(await one("select private.member_push_still_relevant($1,'group_message',$2) as r",[U[0],first.id]),false,'not for the writer');
  assert.deepEqual(await one("select private.member_push_destination($1,'group_message',$2) as r",[U[1],first.id]),{screen:'week',groupId:rows[0].group_key});
  // Once the alert has gone out, more messages within the hour stay quiet.
  await db.exec("update private.member_push_queue set state='sent'");
  const second=await send(3,'Good to meet you.'); if (second.pending) await approve(db,second.id);
  rows=await alerts();
  assert.equal(rows.filter(r=>r.user_id===U[1]).length,1,'still one for a member alerted this hour');
  // An hour later the next message alerts again.
  await db.exec("update private.member_push_queue set created_at=created_at-interval '61 minutes'");
  const third=await send(3,'How was your day?'); if (third.pending) await approve(db,third.id);
  assert.equal((await alerts()).filter(r=>r.user_id===U[1]).length,2);
  // Reading the message makes its alert not worth sending.
  await as(db,U[1],"select public.people_mark_read('group',$1::uuid[],null)",[[third.id]]);
  assert.equal(await one("select private.member_push_still_relevant($1,'group_message',$2) as r",[U[1],third.id]),false);
 } finally { await db.close(); }
});

test('each phone alert says what kind of thing happened, without names or words',async()=>{
 const db=await setup(); try {
  const text=async(user,kind,source,lang='en')=>(await db.query('select private.member_push_text($1,$2,$3,$4) as r',[user,kind,source,lang])).rows[0].r;
  const none='00000000-0000-4000-8000-00000000ffff';
  assert.equal(await text(U[0],'message',none),'A friend sent you a message.');
  assert.equal(await text(U[0],'group',none),'Your group has opened. Come and say hello.');
  assert.equal(await text(U[0],'group_message',none,'pt'),'Há novas mensagens no seu grupo.');
  // A friend request, then the same link once accepted.
  await db.query("insert into private.friend_links(sender,recipient) values($1,$2)",[U[1],U[0]]);
  const link=(await db.query('select id from private.friend_links where recipient=$1',[U[0]])).rows[0].id;
  assert.equal(await text(U[0],'friendship',link),'You have a new friend request.');
  await db.query("update private.friend_links set status='accepted' where id=$1",[link]);
  assert.equal(await text(U[1],'friendship',link),'You have a new friend.');
  // Activity notices by their kind; anything unknown keeps the general sentence.
  const notice=async(kind)=>(await db.query("insert into private.activity_notices(recipient,actor,kind,target,source) values($1,$2,$3,'x',gen_random_uuid()::text) returning id",[U[0],U[1],kind])).rows[0].id;
  assert.equal(await text(U[0],'activity',await notice('confession_reply')),'Someone answered what you shared.');
  assert.equal(await text(U[0],'activity',await notice('discussion_reply'),'es'),'Alguien respondió a tu conversación.');
  assert.equal(await text(U[0],'activity',none),'You have new activity in Grace & Gather.');
  assert.equal(await text(U[0],'something_new',none,'ru'),'В Grace & Gather есть новое событие.');
  // The sender uses these words, and nothing private: no names in any sentence.
  const sender=(await db.query("select prosrc from pg_proc where proname='dispatch_member_pushes'")).rows[0].prosrc;
  assert.match(sender,/message:=private\.member_push_text\(j\.user_id,j\.kind,j\.source_id,lang\);/);
  const words=(await db.query("select prosrc from pg_proc where proname='member_push_text'")).rows[0].prosrc;
  assert.doesNotMatch(words,/\|\||name|body/i,'no names, topics or message text are ever added');
 } finally { await db.close(); }
});

// Suggested groups.
const suggest=(db,user,data)=>as(db,user,'select public.week_suggest($1,$2::jsonb) as r',['suggest',JSON.stringify({language:'en',...data})]).then(r=>r.rows[0].r);
const review=(db,user,action,data={})=>as(db,user,'select public.week_suggest($1,$2::jsonb) as r',[action,JSON.stringify(data)]).then(r=>r.rows[0].r);

test('a member suggests a group; nobody sees it until a moderator approves it, and the suggester is then in it',async()=>{
 const db=await setup(); try {
  await assert.rejects(suggest(db,U[0],{title:'Hi'}),/invalid_input/,'a title of at least 3 letters');
  await assert.rejects(suggest(db,U[0],{title:'Visit mysite.com'}),/no_links/);
  await suggest(db,U[0],{title:'New in Lisbon',lead:'For anyone who moved here recently.'});
  await assert.rejects(suggest(db,U[0],{title:'Another idea'}),/already_suggested/,'one waiting for review at a time');
  assert.deepEqual(await review(db,U[1],'topics',{}),{},'not visible before approval');
  assert.equal((await review(db,U[0],'mine',{})).status,'pending');
  await assert.rejects(review(db,U[1],'review_list'),/forbidden/);
  const [item]=await review(db,U[11],'review_list');
  assert.equal(item.title,'New in Lisbon');
  // Nobody can start a group on it before approval.
  const key=(await db.query('select key from private.week_topics where id=$1',[item.id])).rows[0].key;
  await assert.rejects(call(db,U[2],'join',{topic:key,language:'en'}),/unavailable/);
  await review(db,U[11],'review',{id:item.id,approve:true});
  await assert.rejects(review(db,U[11],'review',{id:item.id,approve:true}),/already_reviewed/);
  const topics=await review(db,U[1],'topics',{});
  assert.deepEqual(topics[key],{title:'New in Lisbon',lead:'For anyone who moved here recently.',language:'en',open:true});
  const s=await state(db,U[0]);
  assert.equal(s.mine.topic,key,'the suggester is in it already'); assert.equal(s.mine.status,'forming'); assert.equal(s.mine.count,1);
  assert.equal(s.forming[key].count,1);
  // The suggester is told, and the alert opens their group.
  await db.query("insert into private.member_push_devices(user_id,token,language) values($1,'ExponentPushToken[s0]','en')",[U[0]]);
  await db.exec("delete from private.member_push_queue");
  const text=(await db.query("select private.member_push_text($1,'group_suggestion',$2,'en') as r",[U[0],item.id])).rows[0].r;
  assert.equal(text,'Your group idea was approved. It opens when 4 people join.');
  assert.deepEqual((await db.query("select private.member_push_destination($1,'group_suggestion',$2) as r",[U[0],item.id])).rows[0].r,{screen:'week',groupId:s.mine.id});
  // Same rules as every group: open at 4.
  for (const n of [1,2,3]) await call(db,U[n],'join',{topic:key,language:'en'});
  assert.equal((await state(db,U[3])).mine.status,'open');
  // A new suggestion is allowed once the first has been reviewed; three a month at most.
  await suggest(db,U[0],{title:'Second idea'});
  await db.exec("update private.week_topics set status='declined' where title='Second idea'");
  await suggest(db,U[0],{title:'Third idea'});
  await db.exec("update private.week_topics set status='declined' where title='Third idea'");
  await assert.rejects(suggest(db,U[0],{title:'Fourth idea'}),/rate_limited/);
 } finally { await db.close(); }
});

test('a declined idea is answered kindly, and a suggested group that does not fill up in 7 days closes',async()=>{
 const db=await setup(); try {
  await suggest(db,U[5],{title:'Something else'});
  let [item]=await review(db,U[11],'review_list');
  await review(db,U[11],'review',{id:item.id,approve:false});
  assert.equal((await review(db,U[5],'mine',{})).status,'declined');
  assert.equal((await db.query("select private.member_push_text($1,'group_suggestion',$2,'en') as r",[U[5],item.id])).rows[0].r,'Thank you for your group idea. It was not opened this time.');
  assert.deepEqual((await db.query("select private.member_push_destination($1,'group_suggestion',$2) as r",[U[5],item.id])).rows[0].r,{screen:'groups'});
  assert.deepEqual(await review(db,U[1],'topics',{}),{},'a declined idea is never shown');
  // An approved idea with two people a week later closes; they are told.
  await db.query("insert into private.pro_test_accounts(user_id,expires_at) values($1,now()+interval '1 day'),($2,now()+interval '1 day')",[U[0],U[1]]);
  for (const n of [0,1]) await db.query("insert into private.member_push_devices(user_id,token,language) values($1,$2,'en')",[U[n],'ExponentPushToken[c'+n+']']);
  await suggest(db,U[0],{title:'Night shift workers'});
  [item]=await review(db,U[11],'review_list');
  await review(db,U[11],'review',{id:item.id,approve:true});
  const key=(await db.query('select key from private.week_topics where id=$1',[item.id])).rows[0].key;
  await call(db,U[1],'join',{topic:key,language:'en'});
  await db.exec("delete from private.member_push_queue");
  await state(db,U[0]);
  assert.equal((await state(db,U[0])).mine.count,2,'still waiting after a few days');
  await db.exec("update private.week_groups set created_at=now()-interval '8 days' where topic like 's-%'");
  assert.equal((await state(db,U[0])).mine,null,'closed');
  assert.equal((await state(db,U[0])).freeGroupAvailable,true,'an unlaunched group preserves the free participation');
  assert.equal((await state(db,U[1])).freeGroupAvailable,true,'the other waiting member keeps theirs too');
  assert.equal((await db.query('select status from private.week_topics where id=$1',[item.id])).rows[0].status,'closed');
  assert.deepEqual((await db.query("select user_id from private.member_push_queue where kind='group_closed' order by user_id")).rows.map(r=>r.user_id),[U[0],U[1]]);
  assert.equal((await db.query("select private.member_push_text($1,'group_closed',$2,'en') as r",[U[0],item.id])).rows[0].r,'The group you were waiting for did not fill up. Other groups are waiting for you.');
  await assert.rejects(call(db,U[2],'join',{topic:key,language:'en'}),/unavailable/,'a closed topic takes nobody');
  // Built-in topics are never closed this way.
  await join(db,U[3]);
  await db.exec("update private.week_groups set created_at=now()-interval '30 days' where topic='lonely'");
  assert.equal((await state(db,U[3])).mine.status,'forming');
 } finally { await db.close(); }
});

test('Free keeps its participation until a group opens and cannot spend it twice', async () => {
 const db=await setup(); try {
  await db.query("insert into private.pro_test_accounts(user_id,expires_at) values($1,now()+interval '1 day')",[U[0]]);
  assert.equal((await state(db,U[0])).freeGroupAvailable,true);
  await join(db,U[0]);
  assert.equal((await state(db,U[0])).freeGroupAvailable,true);
  await call(db,U[0],'leave');
  assert.equal((await state(db,U[0])).freeGroupAvailable,true);
  await call(db,U[0],'join',{topic:'grief',language:'en'});
  for (const u of U.slice(1,4)) await call(db,u,'join',{topic:'grief',language:'en'});
  const entries=await db.query("select group_id from private.week_free_participations where user_id=$1",[U[0]]);
  assert.equal(entries.rows.length,1,'fourth registration opens and charges in the same transaction');
  assert.equal((await state(db,U[0])).freeGroupAvailable,false);
  await call(db,U[0],'leave');
  await call(db,U[0],'join',{topic:'grief',language:'en',stage:'live'});
  await call(db,U[0],'leave');
  await assert.rejects(join(db,U[0]),/week_group_limit/);
  await db.query("delete from private.group_chats where id=(select chat_id from private.week_groups where id=$1)",[entries.rows[0].group_id]);
  await assert.rejects(join(db,U[0]),/week_group_limit/);
  assert.equal((await state(db,U[4])).freeGroupAvailable,null,'rollout remains off for the general public');
 } finally { await db.close(); }
});

test('Free joining a live group uses its participation and Pro can join successive groups', async () => {
 const db=await setup(); try {
  await db.query("insert into private.pro_test_accounts(user_id,expires_at) values($1,now()+interval '1 day'),($2,now()+interval '1 day')",[U[0],U[1]]);
  await db.query("insert into private.pro_entitlements(user_id,expires_at,verified_at,source_time,environment,active) values($1,now()+interval '1 day',now(),now(),'production',true)",[U[1]]);
  for (const u of U.slice(2,6)) await join(db,u);
  for (const u of U.slice(6,10)) await call(db,u,'join',{topic:'grief',language:'en'});
  for (const u of U.slice(0,2)) {
   await call(db,u,'join',{topic:'lonely',language:'en',stage:'live'});
   await call(db,u,'leave');
  }
  await assert.rejects(call(db,U[0],'join',{topic:'grief',language:'en',stage:'live'}),/week_group_limit/);
  await call(db,U[1],'join',{topic:'grief',language:'en',stage:'live'});
  assert.equal((await state(db,U[1])).mine.topic,'grief');
  assert.equal((await db.query("select count(*)::int as count from private.week_free_participations where user_id=$1",[U[1]])).rows[0].count,0);
  await assert.rejects(as(db,U[0],'select * from private.week_free_participations'),/permission denied/);
 } finally { await db.close(); }
});

test('verified Pro can belong to multiple rooms with public enforcement off', async () => {
 const db=await setup(); try {
  const pro=U[0], free=U[1];
  await db.query("insert into private.pro_entitlements(user_id,expires_at,verified_at,source_time,environment,active) values($1,now()+interval '1 day',now(),now(),'production',true)",[pro]);
  await db.query("insert into private.pro_test_accounts(user_id,expires_at) values($1,now()+interval '2 days')",[pro]);
  const enroll=(user,topic,stage='upcoming')=>call(db,user,'join',{topic,language:'en',stage,multipleGroups:true});
  const {groupId:first}=await enroll(pro,'lonely');
  const {groupId:second}=await enroll(pro,'grief');
  for (const user of U.slice(2,5)) await enroll(user,'lonely');
  for (const user of U.slice(5,8)) await enroll(user,'grief');
  assert.equal((await enroll(pro,'grief')).groupId,second,'a retry after opening does not create another group');
  assert.equal((await state(db,pro)).multipleGroups,true);
  assert.equal((await state(db,free)).freeGroupAvailable,null,'public enforcement stays off');
  assert.equal((await state(db,pro)).mine.id,first,'the legacy default remains stable');
  assert.deepEqual((await state(db,pro)).groups.map(g=>[g.id,g.status]),[[first,'open'],[second,'open']]);
  await enroll(free,'lonely','live');
  await assert.rejects(enroll(free,'grief','live'),/already_in/,'a client flag alone cannot unlock Pro');
  await assert.rejects(call(db,free,'messages',{groupId:second}),/not_in_group/);
  await assert.rejects(call(db,pro,'send',{body:'No selected room'}),/group_selection_required/);

  const message=(await call(db,U[5],'send',{groupId:second,body:'Hello group two'})).id;
  await approve(db,message);
  assert.deepEqual(await call(db,pro,'messages',{groupId:first}),[]);
  assert.deepEqual((await call(db,pro,'messages',{groupId:second})).map(m=>m.id),[message]);
  const activity=async()=>(await as(db,pro,'select public.people_activity() as r')).rows[0].r;
  assert.equal((await activity()).group,1);
  assert.deepEqual((await activity()).groupUnread,{[second]:1});
  assert.equal((await db.query("select private.member_push_destination($1,'group_message',$2) as r",[pro,message])).rows[0].r.groupId,second);
  await as(db,pro,"select public.people_mark_read('group',$1::uuid[],null)",[[message]]);
  assert.deepEqual((await activity()).groupUnread,{});
  await call(db,pro,'stay',{groupId:second,stay:true});
  assert.deepEqual((await state(db,pro)).groups.map(g=>g.stay),[null,true]);
  assert.equal((await call(db,pro,'members',{groupId:second})).length,4);

  await suggest(db,pro,{title:'A third group',multipleGroups:true});
  const [item]=await review(db,U[11],'review_list');
  await review(db,U[11],'review',{id:item.id,approve:true});
  assert.equal((await state(db,pro)).groups.length,3,'approval adds a group without replacing the others');
  assert.equal((await db.query("select count(*)::int n from private.week_free_participations where user_id=$1",[pro])).rows[0].n,0);
  await call(db,pro,'leave',{groupId:second});
  assert.equal((await state(db,pro)).groups.length,2,'leaving one room preserves the other memberships');
  await assert.rejects(call(db,pro,'members',{groupId:second}),/not_in_group/);
  await db.query("update private.pro_entitlements set expires_at=now()-interval '1 minute' where user_id=$1",[pro]);
  assert.equal((await state(db,pro)).multipleGroups,false);
  await assert.rejects(enroll(pro,'grief','live'),/already_in/);
 } finally { await db.close(); }
});
