import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

let db;
const owner = "11111111-1111-4111-8111-111111111111",
  guest = "22222222-2222-4222-8222-222222222222",
  stranger = "33333333-3333-4333-8333-333333333333";
before(async () => {
  db = new PGlite();
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,phone_confirmed_at timestamptz);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid;$$;create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb;$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid(),auth.jwt() to authenticated,anon;
 create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);create function storage.foldername(name text) returns text[] language sql immutable as $$select (string_to_array(name,'/'))[1:array_length(string_to_array(name,'/'),1)-1];$$;alter table storage.objects enable row level security;grant usage on schema storage to authenticated;grant select,insert,update,delete on storage.objects to authenticated;
 alter default privileges in schema public grant all on tables to anon,authenticated,service_role;alter default privileges in schema public grant execute on functions to anon,authenticated,service_role;`);
  for (const file of (
    await readdir(new URL("../supabase/migrations/", import.meta.url))
  )
    .filter((f) => f.endsWith(".sql"))
    .sort())
    await db.exec(
      (
        await readFile(
          new URL("../supabase/migrations/" + file, import.meta.url),
          "utf8",
        )
      ).replace(/^select cron\.schedule\([^\n]+;$/gm, ""),
    );
  await db.query(
    "insert into auth.users(id,email,email_confirmed_at) values($1,'a@example.com',now()),($2,'b@example.com',now()),($3,'c@example.com',now())",
    [owner, guest, stranger],
  );
});
after(async () => {
  await db?.close();
});
async function as(user, sql, args = []) {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [user]);
  await db.exec("set role authenticated");
  try {
    return (await db.query(sql, args)).rows[0];
  } finally {
    await db.exec("reset role");
  }
}
const call = (user, action, data = {}) =>
  as(user, "select public.study_notebook($1,$2) r", [
    action,
    JSON.stringify(data),
  ]).then((r) => r.r);

test("owned notebook metadata and formatting persist without changing group access",async()=>{
 const note={verse:"web:JHN.1.1",reference:"John 1:1",body:"A thoughtful note",formatting:[{start:2,end:12,style:"bold"}]};
 await call(owner,"save",note);
 const saved=await call(owner,"note",{verse:note.verse});
 assert.ok(saved.created_at);assert.deepEqual(saved.formatting,note.formatting);
 assert.equal(await call(guest,"note",{verse:note.verse}),null);
 await assert.rejects(()=>call(owner,"save",{...note,formatting:[{start:0,end:9999,style:"bold"}]}),/invalid_formatting/);
 assert.deepEqual((await call(owner,"note",{verse:note.verse})).formatting,note.formatting);
 await call(owner,"save",{...note,formatting:undefined,body:"Changed on an older app"});
 assert.deepEqual((await call(owner,"note",{verse:note.verse})).formatting,[]);
});
test("ten-per-page UI receives one sentinel; search and full export stay owner-only",async()=>{
 for(let i=0;i<54;i++) await call(owner,"save",{kind:i%2?"devotional":"plan",context:String(i%2?"2026-12-02":1),verse:`web:MRK.1.${i+1}`,reference:`Mark 1:${i+1}`,body:`Synthetic ${i}`});
 await call(guest,"save",{verse:"web:MRK.2.1",reference:"Mark 2:1",body:"Another member"});
 const first=await call(owner,"notes_page",{}), second=await call(owner,"notes_page",{offset:10});
 assert.equal(first.length,11);assert.equal(second.length,11);assert.equal(first[10].id,second[0].id);
 assert.ok(!first.some(n=>n.body==="Another member"));assert.ok(!("user_id" in first[0]));
 assert.ok((await call(owner,"notes_page",{search:"Mark 1:54"})).every(n=>n.reference==="Mark 1:54"));
 const batch=await call(owner,"export_notes",{});
 assert.equal(batch.rows.length,50);
 const tail=await call(owner,"export_notes",{snapshot:batch.snapshot,cursor:batch.rows.at(-1).id});
 assert.equal(tail.rows.length,5);assert.equal(new Set([...batch.rows,...tail.rows].map(n=>n.id)).size,55);
 assert.ok([...batch.rows,...tail.rows].every(n=>n.body!=="Another member"));
});
test("export remains available after Pro expires, while writes still require Pro",async()=>{
 await db.query("insert into private.pro_test_accounts(user_id,expires_at) values($1,now()+interval '1 day')",[owner]);
 assert.ok((await call(owner,"export_notes",{})).rows.length);
 await assert.rejects(()=>call(owner,"save",{verse:"web:MRK.1.1",reference:"Mark 1:1",body:"Blocked"}),/pro_required/);
 await db.query("select set_config('request.jwt.claim.sub','',false)");await db.exec("set role anon");
 await assert.rejects(()=>db.query("select public.study_notebook('export_notes','{}')"),/permission denied|sign_in_required/);
 await db.exec("reset role");
});
