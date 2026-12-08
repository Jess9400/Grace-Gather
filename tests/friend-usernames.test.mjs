import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

let db;
const owner = "11111111-1111-4111-8111-111111111111",
  guest = "22222222-2222-4222-8222-222222222222",
  stranger = "33333333-3333-4333-8333-333333333333",
  fourth = "44444444-4444-4444-8444-444444444444";
before(async () => {
  db = new PGlite();
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,phone_confirmed_at timestamptz);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid;$$;create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb;$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid(),auth.jwt() to authenticated,anon;
 create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);create function storage.foldername(name text) returns text[] language sql immutable as $$select (string_to_array(name,'/'))[1:array_length(string_to_array(name,'/'),1)-1];$$;alter table storage.objects enable row level security;grant usage on schema storage to authenticated;grant select,insert,update,delete on storage.objects to authenticated;
 alter default privileges in schema public grant all on tables to anon,authenticated,service_role;alter default privileges in schema public grant execute on functions to anon,authenticated,service_role;`);
  for (const file of (await readdir(new URL("../supabase/migrations/", import.meta.url))).filter((f) => f.endsWith(".sql")).sort())
    await db.exec((await readFile(new URL("../supabase/migrations/" + file, import.meta.url), "utf8")).replace(/^select cron\.schedule\([^\n]+;$/gm, ""));
  await db.query("insert into auth.users(id,email,email_confirmed_at) values($1,'a@example.com',now()),($2,'b@example.com',now()),($3,'c@example.com',now()),($4,'d@example.com',now())", [owner, guest, stranger, fourth]);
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
const username = (user, action, data = {}) =>
  as(user, "select public.friend_username_command($1,$2) r", [action, JSON.stringify(data)]).then((r) => r.r);
const friends = (user, action, data = {}) =>
  as(user, "select public.friends_command($1,$2) r", [action, JSON.stringify(data)]).then((r) => r.r);

test("two people can share a name but never a username", async () => {
  await as(owner, "insert into public.profiles(id,name) values($1,'Jessica')", [owner]);
  await as(guest, "insert into public.profiles(id,name) values($1,'Jessica')", [guest]);
  await friends(owner, "directory", { name: "Old nickname", discoverable: true });
  await friends(guest, "directory", { name: "Jessica", discoverable: true });
  assert.deepEqual(await username(owner, "set", { username: "@Jessica" }), { username: "jessica" });
  const taken = await username(guest, "check", { username: "jessica" });
  assert.equal(taken.available, false);
  assert.equal(taken.reason, "username_taken");
  assert.ok(taken.suggestions.length > 0 && taken.suggestions.every((s) => /^jessica_\d\d$/.test(s)));
  await assert.rejects(username(guest, "set", { username: "JESSICA" }), /username_taken/);
  await username(guest, "set", { username: "jess.lisbon" });
  // Your own username counts as free for you, and you can change it.
  assert.equal((await username(owner, "check", { username: "jessica" })).available, true);
  await username(owner, "set", { username: "jessica_m" });
  assert.equal((await username(stranger, "check", { username: "jessica" })).available, true);
});

test("usernames follow simple rules", async () => {
  for (const bad of ["jo", "1jess", "jess ica", "jéss", "jess..m", "jess.", "a".repeat(21), "джесс"])
    assert.equal((await username(stranger, "check", { username: bad })).reason, "username_invalid", bad);
  assert.equal((await username(stranger, "check", { username: "admin" })).reason, "username_reserved");
  assert.equal((await username(stranger, "check", { username: "GraceAndGather" })).reason, "username_reserved");
  await assert.rejects(username(stranger, "set", { username: "support" }), /username_reserved/);
  // A member can choose a username even before setting a display name.
  await username(stranger, "set", { username: "sam_k" });
  let me = (await friends(stranger, "list")).me;
  assert.equal(me.name, "@sam_k");
  assert.equal(me.username, "sam_k");
  await as(stranger, "insert into public.profiles(id,name) values($1,'Samuel')", [stranger]);
  me = (await friends(stranger, "list")).me;
  assert.equal(me.name, "Samuel");
});

test("search shows usernames and finds an exact @username first", async () => {
  const byName = await friends(fourth, "search", { query: "jessica" });
  assert.deepEqual(byName.map((p) => p.username).sort(), ["jess.lisbon", "jessica_m"]);
  assert.ok(byName.every((p) => p.name === "Jessica"));
  const exact = await friends(fourth, "search", { query: "@jess.lisbon" });
  assert.deepEqual(exact.map((p) => p.username), ["jess.lisbon"]);
  // "@" looks only at usernames, from the start.
  assert.deepEqual(await friends(fourth, "search", { query: "@lisbon" }), []);
  assert.deepEqual((await friends(fourth, "search", { query: "jessica_m" })).map((p) => p.username), ["jessica_m"]);
  // A username can always be found, even if the older name-search preference is off.
  assert.deepEqual((await friends(fourth, "search", { query: "@sam_k" })).map((p) => p.name), ["Samuel"]);
  assert.deepEqual(await friends(fourth, "search", { query: "Samuel" }), []);
  // Friends and requests carry the username, and the app learns the server knows usernames.
  await friends(fourth, "directory", { name: "Dee", discoverable: false });
  await friends(fourth, "request", { peer: guest });
  const list = await friends(fourth, "list");
  assert.equal(list.usernames, true);
  assert.equal(list.links[0].username, "jess.lisbon");
  assert.equal((await friends(guest, "list")).links[0].username, null);
  await friends(fourth, "request", { peer: stranger });
  assert.ok((await friends(stranger, "list")).links.some((link) => link.peer === fourth));
});

test("only the profile edits the public name, including a short name from before and a cleared name", async () => {
  // A name needs three letters now; one saved before the rule keeps working.
  await assert.rejects(as(guest, "update public.profiles set name='J' where id=$1", [guest]), /name_too_short/);
  await assert.rejects(as(guest, "update public.profiles set name=' Jo ' where id=$1", [guest]), /name_too_short/);
  await db.exec("alter table public.profiles disable trigger name_needs_three_letters");
  await as(guest, "update public.profiles set name='J' where id=$1", [guest]);
  await db.exec("alter table public.profiles enable trigger name_needs_three_letters");
  // Saving other settings does not disturb the old short name.
  await as(guest, "update public.profiles set city='Lisbon', name='J' where id=$1", [guest]);
  await friends(guest, "directory", { name: "Legacy override", discoverable: false });
  assert.equal((await friends(guest, "list")).me.name, "J");
  assert.equal((await friends(fourth, "search", { query: "@jess.lisbon" }))[0].name, "J");
  assert.equal((await friends(fourth, "list")).links.find((link) => link.peer === guest).name, "J");
  const link = (await as(guest, "select public.friend_invite_command('link') result")).result;
  const preview = (await as(fourth, "select public.friend_invite_command('preview',$1) result",
    [JSON.stringify({ token: link.token })])).result;
  assert.equal(preview.name, "J");
  await as(guest, "update public.profiles set name='' where id=$1", [guest]);
  assert.equal((await friends(fourth, "search", { query: "@jess.lisbon" }))[0].name, "@jess.lisbon");
  await as(guest, "update public.profiles set name='Jess' where id=$1", [guest]);
  assert.equal((await friends(fourth, "search", { query: "@jess.lisbon" }))[0].name, "Jess");
});

test("a discussion post needs a name of three letters too", async () => {
  await db.exec("reset role");
  const post = (alias) => db.query("insert into public.community_posts(author,alias,title,body) values($1,$2,'Topic','Body text') returning id", [guest, alias]);
  await assert.rejects(post("T"), /name_too_short/);
  await assert.rejects(post(" Jo "), /name_too_short/);
  assert.ok((await post("Ana")).rows[0].id);
});

test("only the confession author can request friendship, and the listener remains private until accepting", async () => {
  const author = "55555555-5555-4555-8555-555555555555";
  const listener = "66666666-6666-4666-8666-666666666666";
  await db.query("insert into auth.users(id,email,email_confirmed_at) values($1,'author@example.test',now()),($2,'listener@example.test',now())", [author, listener]);
  await as(author, "insert into public.profiles(id,name) values($1,'Mara')", [author]);
  await as(listener, "insert into public.profiles(id,name) values($1,'Rosa')", [listener]);
  await db.query(`insert into public.confessions(id,kind,parent,author,body,theme,response_type,language,status,created)
    values ('test-burden','confession',null,$1,'A feeling','grief','listen','en','approved',1),
      ('test-comfort','reply','test-burden',$2,'A kind response','grief','listen','en','pending',2)`, [author, listener]);
  const request = (member, send = false) => as(member,
    "select public.confession_friend_request('test-comfort',$1) as status", [send]).then(row => row.status);
  assert.equal(await request(author, true), "unavailable");
  await db.query("update public.confessions set status='approved' where id='test-comfort'");
  assert.equal(await request(stranger, true), "unavailable");
  assert.equal(await request(listener, true), "unavailable");
  assert.equal(await request(author), "available");
  assert.equal(await request(author, true), "sent");
  assert.equal(await request(author, true), "sent");
  const [outgoing] = (await friends(author, "list")).links;
  assert.equal(outgoing.hiddenPeer, true);
  assert.equal(outgoing.peer, outgoing.id);
  assert.equal(outgoing.username, null);
  assert.equal(outgoing.name, "Friend");
  const [incoming] = (await friends(listener, "list")).links;
  assert.equal(incoming.name, "Mara");
  assert.equal(incoming.id, outgoing.id);
  await db.query("insert into public.confession_blocks(actor,target) values($1,$2)", [listener, author]);
  assert.deepEqual((await friends(author, "list")).links, []);
  await assert.rejects(friends(listener, "accept", { id: outgoing.id }), /unavailable/);
  await db.query("delete from public.confession_blocks where actor=$1 and target=$2", [listener, author]);
  await friends(listener, "accept", { id: outgoing.id });
  const [accepted] = (await friends(author, "list")).links;
  assert.equal(accepted.status, "accepted");
  assert.equal(accepted.name, "Rosa");
  assert.equal(accepted.peer, listener);
});

test("signed-out visitors cannot check or take usernames", async () => {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub','',false)");
  await db.exec("set role anon");
  await assert.rejects(db.query("select public.friend_username_command('check','{\"username\":\"abc\"}')"), /permission denied/);
  await assert.rejects(db.query("select public.confession_friend_request('test-comfort',true)"), /permission denied/);
  await db.exec("reset role");
});
