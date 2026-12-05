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
  for (const file of (await readdir(new URL("../supabase/migrations/", import.meta.url))).filter((f) => f.endsWith(".sql")).sort())
    await db.exec((await readFile(new URL("../supabase/migrations/" + file, import.meta.url), "utf8")).replace(/^select cron\.schedule\([^\n]+;$/gm, ""));
  await db.query("insert into auth.users(id,email,email_confirmed_at) values($1,'a@example.com',now()),($2,'b@example.com',now()),($3,'c@example.com',now())", [owner, guest, stranger]);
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
const invite = (user, action, data = {}) =>
  as(user, "select public.friend_invite_command($1,$2) r", [action, JSON.stringify(data)]).then((r) => r.r);
const friends = (user, action, data = {}) =>
  as(user, "select public.friends_command($1,$2) r", [action, JSON.stringify(data)]).then((r) => r.r);

const snapshot = (user, fn = "activity_snapshot_v3") => as(user, `select public.${fn}() r`).then((r) => r.r);
const friendItems = (snap) => snap.items.filter((i) => i.kind.startsWith("friend_"));
const queued = async (user, kind) =>
  (await db.query("select count(*)::int n from private.member_push_queue where user_id=$1 and kind=$2", [user, kind])).rows[0].n;

test("pending requests go to Your people and accepted requests still reach Notifications", async () => {
  await db.query("insert into private.member_push_devices(user_id,token,language) values($1,'ExponentPushToken[owner]','en'),($2,'ExponentPushToken[guest]','en')", [owner, guest]);
  await friends(owner, "directory", { name: "Tanya", discoverable: true });
  await friends(guest, "directory", { name: "Jess", discoverable: true });
  await friends(guest, "request", { peer: owner });
  const mine = await snapshot(owner);
  assert.equal(mine.unread, 1);
  assert.deepEqual(friendItems(mine).map((i) => [i.kind, i.name, i.is_read]), [["friend_request", "Jess", false]]);
  // Installed app versions don't know the kind, so they never see it.
  assert.equal(friendItems(await snapshot(owner, "activity_snapshot_v2")).length, 0);
  assert.equal((await snapshot(owner, "activity_snapshot_v2")).unread, 0);
  // One phone alert (the friendship one that opens Friends), not two.
  assert.equal(await queued(owner, "friendship"), 1);
  assert.equal(await queued(owner, "activity"), 0);

  const link = (await friends(owner, "list")).links[0];
  const pending = await snapshot(owner, "activity_snapshot_v5");
  assert.equal(pending.friendRequests, 1);
  assert.deepEqual(friendItems(pending), []);
  assert.equal(pending.unread, 0);
  assert.equal((await snapshot(guest, "activity_snapshot_v5")).friendRequests, 0);
  const destination = (kind, user, source) =>
    db.query("select private.member_push_destination($1,$2,$3) result", [user, kind, source])
      .then(({ rows }) => rows[0].result);
  assert.deepEqual(await destination("friendship", owner, link.id), { screen: "friends", requests: "1" });
  await friends(owner, "accept", { id: link.id });
  // The answered request leaves the inbox; the sender is told.
  assert.equal(friendItems(await snapshot(owner)).length, 0);
  assert.equal((await snapshot(owner)).unread, 0);
  assert.deepEqual(friendItems(await snapshot(guest)).map((i) => [i.kind, i.name]), [["friend_accepted", "Tanya"]]);
  assert.equal(await queued(guest, "friendship"), 1);
  assert.equal((await snapshot(owner, "activity_snapshot_v5")).friendRequests, 0);
  assert.deepEqual(friendItems(await snapshot(guest, "activity_snapshot_v5")).map((i) => i.kind), ["friend_accepted"]);
  assert.deepEqual(await destination("friendship", guest, link.id), { screen: "notifications" });

  await friends(guest, "send", { id: link.id, body: "Private test message" });
  const incoming = await friends(owner, "messages", { id: link.id });
  assert.equal(incoming.length, 1);
  assert.equal(incoming[0].mine, false);
  assert.equal((await as(owner, "select public.friend_unread() total")).total, 1);
  assert.equal((await as(owner, "select unread::int from public.friend_unread_list() where link_id=$1", [link.id])).unread, 1);
  assert.deepEqual(await destination("message", owner, incoming[0].id), { screen: "friends", chat: link.id });
  assert.deepEqual(await destination("message", stranger, incoming[0].id), { screen: "notifications" });
  await assert.rejects(friends(stranger, "messages", { id: link.id }), /forbidden/);
  await as(owner, "select public.friend_mark_read($1,$2)", [link.id, incoming[0].id]);
  assert.equal((await as(owner, "select public.friend_unread() total")).total, 0);
  const alert = (await db.query("select source_id from private.member_push_queue where user_id=$1 and kind='friendship'", [guest])).rows[0];
  assert.equal((await db.query("select private.member_push_still_relevant($1,'friendship',$2) r", [guest, alert.source_id])).rows[0].r, true);
});

test("a friend link tells its owner who used it, and blocks hide friend notices", async () => {
  await friends(stranger, "directory", { name: "Maria", discoverable: false });
  const { token } = await invite(owner, "link");
  await invite(stranger, "accept", { token });
  const items = friendItems(await snapshot(owner));
  assert.deepEqual(items.map((i) => [i.kind, i.name]), [["friend_accepted", "Maria"]]);
  // The owner's phone alert is no longer cancelled before sending.
  const alert = (await db.query("select source_id from private.member_push_queue where user_id=$1 and kind='friendship' order by created_at desc limit 1", [owner])).rows[0];
  assert.equal((await db.query("select private.member_push_still_relevant($1,'friendship',$2) r", [owner, alert.source_id])).rows[0].r, true);
  // The person who opened the link isn't told about their own action.
  assert.equal(friendItems(await snapshot(stranger)).length, 0);
  await friends(owner, "block", { peer: stranger });
  assert.equal(friendItems(await snapshot(owner)).filter((i) => i.name === "Maria").length, 0);
});
