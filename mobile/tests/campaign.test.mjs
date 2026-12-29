import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import worker from '../discussion-worker.mjs';
import {dispatch} from '../marketing/publish.mjs';
const origin='https://app.graceandgather.online';
const topic='7a0a3cf4-63aa-4309-9cf1-13dfcbb486ba';
function fixture(t){
 const db=new DatabaseSync(':memory:');
 db.exec(readFileSync(new URL('../marketing/schema.sql',import.meta.url),'utf8'));
 const prepare=(query,...args)=>{
 const stmt=db.prepare(query);
 return {bind:(...a)=>prepare(query,...a),first:async()=>stmt.get(...args),all:async()=>({results:stmt.all(...args)}),run:async()=>({meta:stmt.run(...args)}),query};
 };
 const env={MARKETING:{prepare,batch:async list=>Promise.all(list.map(q=>q.query.startsWith('SELECT')?q.all():q.run()))},
 ASSETS:{fetch:()=>Response.json({url:'https://gxuwmgztksktacwvdipy.supabase.co',key:'sb_publishable_test'})}};
 let role='admin',visible=true;
 const sent=[];
 t.mock.method(globalThis,'fetch',async(url,options)=>{
 if(/staff_role|graph\.(facebook|threads)/.test(String(url)))assert.equal(options.redirect,'manual');
 if(String(url).endsWith('/staff_role'))return Response.json(role);
 if(String(url).endsWith('/shared_discussion'))return Response.json(visible?{title:'Test',body:'What do you think?'}:null);
 if(String(url).endsWith('/translate-discussion'))return new Response(null,{status:503});
 if(String(url).includes('/me?fields='))return Response.json(String(url).includes('threads.net')?{id:'2',username:'graceandgather.app'}:{id:'1455484030992614'});
 if(String(url).endsWith('?fields=status'))return Response.json({status:'FINISHED'});
 sent.push([url,options.body]);return Response.json({id:'123'});
 });
 const request=async(path,body,extra={},method=body?'POST':'GET')=>{
 const pending=[];
 const result=await worker.fetch(new Request(origin+path,{method,headers:{'user-agent':'Mozilla/5.0',authorization:'Bearer mock',origin,'content-type':'application/json',...extra},body:JSON.stringify(body)}),env,{waitUntil:p=>pending.push(p)});
 await Promise.all(pending);return result;
 };
 return {request,db,env,sent,admin:b=>request('/mkt/admin',b),setRole:r=>role=r,hide:()=>visible=false};
}
test('Apple links discard untrusted parameters and exclude previews from counts',async t=>{
 const {request,admin}=fixture(t);
 for(const ua of ['facebookexternalhit','WhatsApp','Twitterbot','meta-externalagent','Slackbot'])await request('/s/yt-jess-en',undefined,{'user-agent':ua});
 await request('/s/yt-jess-en',undefined,{},'HEAD');
 await request('/s/yt-jess-en',undefined,{'Sec-Purpose':'prefetch'});
 for(const header of ['DNT','Sec-GPC']){
 const privateLink=await request('/s/yt-jess-en',undefined,{[header]:'1'});
 assert.equal(privateLink.headers.get('location'),'https://apps.apple.com/app/apple-store/id6833897169');
 }
 const r=await request('/s/yt-jess-en?redirect=https://example.com&ct=bad');
 assert.equal(r.headers.get('location'),'https://apps.apple.com/app/apple-store/id6833897169?pt=129784112&ct=gg_youtube_en&mt=8');
 assert.deepEqual((await (await admin()).json()).counts.map(c=>[c.event,c.n]),[['click',1],['store',1]]);
});
test('ordinary and moderator accounts cannot manage links or see data',async t=>{
 const {admin,setRole,request}=fixture(t);
 for(const r of ['moderator',null]){setRole(r);assert.equal((await admin()).status,403);assert.equal((await admin({action:'pause',code:'fb-pt'})).status,403)}
 assert.equal((await request('/mkt/admin',undefined,{authorization:''})).status,403);
});
const data={action:'create',code:'fb-01',lang:'pt',channel:'facebook',topic};
test('discussion attribution retains preview and tracks only allowed events',async t=>{
 const {admin,request,hide}=fixture(t);
 assert.equal((await admin({...data,topic:'javascript:bad'})).status,400);
 assert.equal((await admin(data)).status,200);
 assert.equal((await admin(data)).status,409);
 assert.equal((await request('/s/fb-01')).headers.get('location'),origin+'/discussion?topic='+topic+'&preview=4&card=pt&gg=fb-01');
 assert.match((await request('/mkt/store/fb-01')).headers.get('location'),/ct=gg_facebook_pt/);
 assert.equal((await request('/mkt/event/fb-01?event=attempt',{})).status,200);
 assert.equal((await request('/mkt/event/fb-01?event=store',{})).status,400);
 assert.equal((await request('/mkt/event/fb-01?event=view',{},{origin:'https://example.org'})).status,400);
 const report={action:'apple',code:data.code,through:'2026-01-01',downloads:5};
 await admin(report);await admin(report);
 assert.equal((await (await admin()).json()).apple[0].downloads,5);
 await admin({action:'pause',code:data.code});assert.equal((await request('/s/fb-01')).status,404);
 hide();assert.equal((await admin({...data,code:'gone'})).status,422);
});
for(const channel of ['threads','facebook'])test(channel+' approval, concurrency and removal checks',async t=>{
 const {admin,env,sent,db}=fixture(t);
 await admin({...data,channel});
 const job={action:'schedule',code:data.code,copy:'Approved story',due:Math.ceil(Date.now()/1000)+600,approved:true};
 assert.equal((await admin(job)).status,400);
 Object.assign(env,{FB_PAGE_ID:'61597843364021',FB_PAGE_TOKEN:'mock',THREADS_USER_ID:'2',THREADS_TOKEN:'mock'});
 assert.equal((await admin({...job,approved:false})).status,400);
 assert.equal((await admin(job)).status,200);
 assert.equal((await admin(job)).status,409);
 db.exec('UPDATE jobs SET due=unixepoch()-2');
 await Promise.all([dispatch(env,async()=>true),dispatch(env,async()=>true)]);
 if(channel==='facebook')assert.equal(sent[0][0],'https://graph.facebook.com/v25.0/1455484030992614/feed');
 assert.equal(sent.length,channel==='threads'?2:1);
 assert.equal(sent[0][1].get(channel==='facebook'?'link':'link_attachment'),origin+'/s/fb-01');
 db.exec("UPDATE jobs SET state='queued'");
 await dispatch(env,async()=>false);
 assert.equal(db.prepare('SELECT state FROM jobs').get().state,'check');
});

test("wrong brand and expired tokens stop before a post",async t=>{
 const {verifyBrand}=await import('../marketing/publish.mjs');
 const env={THREADS_TOKEN:'mock',FB_PAGE_ID:'61597843364021',FB_PAGE_TOKEN:'mock'};
 t.mock.method(globalThis,'fetch',async()=>Response.json({id:'987',username:'other'}));
 for(const channel of ['threads','facebook'])await assert.rejects(verifyBrand(env,channel),/account_mismatch/);
 globalThis.fetch.mock.mockImplementation(async()=>Response.json({error:{code:190,message:'private'}},{status:400}));
 await assert.rejects(verifyBrand(env,'facebook'),{message:"http_400_meta_190"});
});

test('Threads waits for the same container and never retries publishing',async t=>{
 const {waitForContainer}=await import('../marketing/publish.mjs');
 let count=0;
 t.mock.method(globalThis,'fetch',async url=>{
   assert.equal(url,'https://graph.threads.net/v1.0/123?fields=status');
   return Response.json({status:++count===1?'IN_PROGRESS':'FINISHED'});
 });
 await waitForContainer('123','mock',async()=>{});
 assert.equal(count,2);
 globalThis.fetch.mock.mockImplementation(async()=>Response.json({status:'PUBLISHED'}));
 await assert.rejects(waitForContainer('123','mock'),/container_not_publishable/);
});

test('a slow Meta post gets a full minute and an ambiguous timeout stays on hold',async t=>{
 const {admin,env,db}=fixture(t);
 Object.assign(env,{FB_PAGE_ID:'61597843364021',FB_PAGE_TOKEN:'mock'});
 await admin(data);
 await admin({action:'schedule',code:data.code,copy:'Approved story',due:Math.ceil(Date.now()/1000)+600,approved:true});
 db.exec('UPDATE jobs SET due=unixepoch()-2');
 const timeout=t.mock.method(AbortSignal,'timeout');
 let attempts=0;
 globalThis.fetch.mock.mockImplementation(async(url,init)=>{
   if(init.method!=='POST')return Response.json({id:'1455484030992614'});
   attempts++;
   throw new DOMException('private','TimeoutError');
 });
 await dispatch(env,async()=>true);
 await dispatch(env,async()=>true);
 assert.ok(timeout.mock.calls.some(c=>c.arguments[0]===60000));
 assert.equal(attempts,1);
 assert.equal(db.prepare('SELECT state FROM jobs').get().state,'check');
 assert.equal(db.prepare('SELECT status FROM publisher_checks').get().status,'post_timeout');
});
