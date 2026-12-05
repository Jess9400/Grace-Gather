import { test, before, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import {
  parseCommunityScreening,
  parseCommunityDecision,
  readCommunityScreenRequest,
} from "../supabase/functions/_shared/community-screening-policy.js";
let db;
const alice = "11111111-1111-4111-8111-111111111111",
  bob = "22222222-2222-4222-8222-222222222222",
  staff = "33333333-3333-4333-8333-333333333333",
  third = "44444444-4444-4444-8444-444444444444";
before(async () => {
  db = new PGlite();
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid;$$;create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb;$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid(),auth.jwt() to authenticated,anon;
 create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);create function storage.foldername(name text) returns text[] language sql immutable as $$select (string_to_array(name,'/'))[1:array_length(string_to_array(name,'/'),1)-1];$$;alter table storage.objects enable row level security;grant usage on schema storage to authenticated;grant select,insert,update,delete on storage.objects to authenticated;
 alter default privileges in schema public grant all on tables to anon,authenticated,service_role;alter default privileges in schema public grant execute on functions to anon,authenticated,service_role;`);
  for (const file of (
    await readdir(new URL("../supabase/migrations/", import.meta.url))
  )
    .filter((f) => f.endsWith(".sql"))
    .sort())
    await db.exec(
      // PGlite has no pg_cron worker. Skip registration only; all functions,
      // tables and authorization policies still run in this test database.
      (await readFile(
        new URL("../supabase/migrations/" + file, import.meta.url),
        "utf8",
      )).replace(/^select cron\.schedule\([^\n]+;$/gm, ""),
    );
  await db.query(
    `insert into auth.users(id,email,email_confirmed_at) values($1,'private-alice@example.com',now()),($2,'private-bob@example.com',now()),($3,'staff@example.com',now()),($4,'third@example.com',now())`,
    [alice, bob, staff, third],
  );
  await db.query("insert into private.staff values($1,'moderator')", [staff]);
  await db.query(
    "insert into public.profiles(id,name,tradition) values($1,'Private profile name','catholic')",
    [alice],
  );
});
beforeEach(async () => {
  await db.exec(
    "delete from private.community_audit;delete from public.community_posts;delete from private.community_activity;delete from public.blocks;delete from private.suspensions;delete from private.ai_community_permission;",
  );
});
after(async () => {
  await db?.close();
});
async function as(user, sql, args = [], role = "authenticated") {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [user]);
  await db.exec("set role " + role);
  try {
    return await db.query(sql, args);
  } finally {
    await db.exec("reset role");
  }
}
async function snapshot(user, topic = null) {
  return (
    await as(user, "select public.community_snapshot($1) result", [topic])
  ).rows[0].result;
}
async function submit(
  user = alice,
  {
    title = "A real question",
    body = "What does this passage mean?",
    alias = "Chosen alias",
    perspective = "Open discussion",
    verse = "web:GEN.1.3",
    reference = "Genesis 1:3",
    parent = null,
  } = {},
) {
  return (
    await as(user, "select public.community_submit($1,$2,$3,$4,$5,$6,$7) id", [
      title,
      body,
      alias,
      perspective,
      verse,
      reference,
      parent,
    ])
  ).rows[0].id;
}
const review = (id, approve = true, user = staff) =>
  as(user, "select public.community_review($1,$2)", [id, approve]);
test("deleting a test account cascades its journal without exposing or removing another account's journal", async () => {
  const owner = "55555555-5555-4555-8555-555555555555";
  const other = "66666666-6666-4666-8666-666666666666";
  try {
    await db.query("insert into auth.users(id,email,email_confirmed_at) values($1,'journal-owner@example.invalid',now()),($2,'journal-other@example.invalid',now())", [owner, other]);
    await as(owner, "insert into public.account_journals(user_id,entries) values($1,$2::jsonb)", [owner, JSON.stringify([{id:"owner-entry"}])]);
    await as(other, "insert into public.account_journals(user_id,entries) values($1,$2::jsonb)", [other, JSON.stringify([{id:"other-entry"}])]);
    const inaccessible = await as(other, "delete from public.account_journals where user_id=$1 returning user_id", [owner]);
    assert.equal(inaccessible.rows.length, 0);
    await db.query("delete from auth.users where id=$1", [owner]);
    assert.equal((await db.query("select count(*)::int n from public.account_journals where user_id=$1", [owner])).rows[0].n, 0);
    assert.equal((await as(other, "select count(*)::int n from public.account_journals where user_id=$1", [other])).rows[0].n, 1);
  } finally {
    await db.query("delete from auth.users where id in ($1,$2)", [owner, other]);
  }
});
test("AI permissions default off and can only be changed by the account holder", async () => {
  assert.equal((await as(alice, "select public.ai_journal_permission() value")).rows[0].value, false);
  assert.equal((await as(alice, "select public.ai_community_permission() value")).rows[0].value, false);
  await assert.rejects(as(alice, "select public.set_ai_journal_permission(true,$1)", [bob]), /not_allowed/);
  await assert.rejects(as(alice, "select public.ai_community_permission_for($1)", [bob]));
  await as(alice, "select public.set_ai_journal_permission(true,$1)", [alice]);
  assert.equal((await as(alice, "select public.ai_journal_permission() value")).rows[0].value, true);
  await as(alice, "select public.set_ai_journal_permission(false,$1)", [alice]);
  assert.equal((await as(alice, "select public.ai_journal_permission() value")).rows[0].value, false);
});
test("discussion translation requires consent from both author and reader and stops after withdrawal", async () => {
  const id = await submit(alice);
  await review(id);
  const items = JSON.stringify([{source: "community_body", id}]);
  const sources = async () => (await as(bob, "select public.ai_translation_sources($1::jsonb) value", [items])).rows[0].value;
  assert.deepEqual(await sources(), []);
  await as(bob, "select public.set_ai_community_permission(true,$1)", [bob]);
  assert.deepEqual(await sources(), []);
  await as(alice, "select public.set_ai_community_permission(true,$1)", [alice]);
  assert.equal((await sources())[0].text, "What does this passage mean?");
  await as(alice, "select public.set_ai_community_permission(false,$1)", [alice]);
  assert.deepEqual(await sources(), []);
});
test("discussion search only returns approved readable results and paginates", async () => {
  const visible = await submit(alice, { title: "Finding hope", body: "What does hope mean?" });
  const pending = await submit(alice, { title: "Hope pending" });
  await review(visible);
  const search = async (user, term) => (await as(user, "select public.community_feed_search($1) as result", [term])).rows[0].result;
  assert.deepEqual((await search(bob, "hope")).topics.map((x) => x.id), [visible]);
  assert(!(await search(bob, "hope")).topics.some((x) => x.id === pending));
  await db.query("insert into public.community_posts(author,alias,title,body,perspective,status,created_at) select $1,'Alice','Hope '||n,'A question','Open discussion','approved',now()-make_interval(secs=>n) from generate_series(1,21) n", [alice]);
  const page = await search(bob, "hope");
  assert.equal(page.topics.length, 20);
  assert(page.nextCursor);
  const next = (await as(bob, "select public.community_feed_search($1,$2,$3) as result", ["hope",page.nextCursor.before,page.nextCursor.id])).rows[0].result;
  assert.equal(next.topics.length, 2);
  await as(bob, "insert into public.blocks(user_id,blocked_user_id) values($1,$2)", [bob,alice]);
  assert.equal((await search(bob, "hope")).topics.length, 0);
  await assert.rejects(search(bob, "x"), /invalid_search/);
});
test("suspended members cannot submit Pay it forward recommendations", async () => {
  await db.query("insert into private.suspensions(user_id,reason) values($1,'test')", [alice]);
  await assert.rejects(as(alice,"select public.pay_forward_submit($1,$2,$3,$4)",["Helping","A local suggestion","","https://example.org"]),/sign_in_required/);
});
const autoReview=(id,actor,publish,flags=[])=>as('', 'select public.community_auto_result($1,$2,$3,$4,$5) result',[id,actor,publish,flags,'Automated safety assessment'],'service_role');
test('automatic moderation is service-only, scoped to the author and cannot grant staff rights',async()=>{
 const id=await submit();
 await assert.rejects(as(alice,'select public.community_auto_candidate($1,$2)',[id,alice]));
 await assert.rejects(as(alice,'select public.community_auto_result($1,$2,true,array[]::text[],\'safe\')',[id,alice]));
 assert.equal((await autoReview(id,bob,true)).rows[0].result,'unchanged');
 assert.equal((await autoReview(id,alice,true)).rows[0].result,'approved');
 assert.equal((await snapshot(bob)).topics[0].status,'approved');
 assert.equal((await snapshot(alice)).moderator,false);
});
test('flags override an automated allow and held posts cannot be repeatedly auto-approved',async()=>{
 const id=await submit();
 assert.equal((await autoReview(id,alice,true,['needs_context'])).rows[0].result,'held');
 assert.equal((await snapshot(bob)).topics.length,0);
 assert.equal((await autoReview(id,alice,true)).rows[0].result,'unchanged');
 assert.equal((await snapshot(bob)).topics.length,0);
});
test('the moderation agent can hold a reported approved post or keep a safe reported post',async()=>{
 const id=await submit(); await autoReview(id,alice,true);
 await as(bob,'select public.community_report($1,$2)',[id,'A concern']);
 assert.equal((await autoReview(id,bob,false,['abuse'])).rows[0].result,'held');
 assert.equal((await snapshot(third)).topics.length,0);
 const other=await submit(alice,{title:'Another question'}); await autoReview(other,alice,true);
 await as(bob,'select public.community_report($1,$2)',[other,'Please check']);
 assert.equal((await autoReview(other,bob,true)).rows[0].result,'approved');
 assert.equal((await snapshot(bob)).topics.some(t=>t.id===other),true);
});
test('automated parser requires explicit safe and certain output, rejecting malformed decisions',()=>{
 assert.equal(parseCommunityDecision(JSON.stringify({publish:true,uncertain:false,flags:[],summary:'Ordinary respectful question.'})).publish,true);
 assert.equal(parseCommunityDecision(JSON.stringify({publish:true,uncertain:true,flags:[],summary:'More context needed.'})).publish,false);
 assert.equal(parseCommunityDecision(JSON.stringify({publish:true,uncertain:false,flags:['spam'],summary:'Spam.'})).publish,false);
 assert.throws(()=>parseCommunityDecision(JSON.stringify({publish:true,flags:[],summary:'Missing certainty.'})),/invalid_model_response/);
 assert.throws(()=>parseCommunityDecision(JSON.stringify({publish:true,uncertain:false,flags:['grant_admin'],summary:'Bad instruction.'})),/invalid_model_response/);
});
test("Community RPCs require auth and raw tables stay closed even to client staff", async () => {
  await assert.rejects(
    as("", "select public.community_snapshot()", [], "anon"),
  );
  await assert.rejects(
    as("", "select public.community_snapshot()"),
    /unauthorized/,
  );
  for (const user of [alice, staff]) {
    for (const table of [
      "public.community_posts",
      "public.community_reports",
      "private.community_audit",
      "private.community_screening",
    ])
      await assert.rejects(as(user, "select * from " + table));
    await assert.rejects(
      as(
        user,
        "insert into public.community_posts(author,alias,title,body) values($1,'Alias','Title','Spoof')",
        [bob],
      ),
    );
  }
  await assert.rejects(
    as(
      alice,
      "select public.community_screening_result(gen_random_uuid(),array[]::text[],'ok')",
    ),
  );
});
test("submissions are pending, aliases explicit, and only active staff can publish", async () => {
  const id = await submit();
  let mine = await snapshot(alice);
  assert.equal(mine.topics[0].author, alice);
  assert.equal(mine.topics[0].name, "Chosen alias");
  assert.equal(mine.topics[0].status, "pending");
  assert.equal((await snapshot(bob)).topics.length, 0);
  assert.equal((await snapshot(staff)).moderator, true);
  assert.equal(mine.moderator, false);
  await assert.rejects(review(id, true, alice), /not_allowed/);
  await assert.rejects(
    as(alice, "update public.community_posts set status='approved'"),
  );
  await review(id);
  const published = (await snapshot(bob)).topics[0];
  assert.equal(published.status, "approved");
  assert.equal(
    JSON.stringify(published).includes("private-alice@example.com"),
    false,
  );
  assert.equal(
    JSON.stringify(published).includes("Private profile name"),
    false,
  );
  assert.equal(JSON.stringify(published).includes("catholic"), false);
  // A second moderator cannot silently undo the first decision; a published
  // post is taken down through a report (see the report test below).
  await assert.rejects(review(id, false), /already_reviewed/);
  assert.equal((await snapshot(bob)).topics.length, 1);
  assert.deepEqual(
    (
      await db.query("select action from private.community_audit order by id")
    ).rows.map((r) => r.action),
    ["submit", "approve"],
  );
});
test("replies require an approved readable root and inherit exact edition links", async () => {
  const id = await submit(alice, {
    verse: "brenton:PSA.22.1",
    reference: "Psalm 22:1",
  });
  await assert.rejects(submit(bob, { parent: id }), /not_found/);
  await review(id);
  const reply = await submit(bob, {
    parent: id,
    title: "Ignored",
    verse: "web:PSA.22.1",
    reference: "Not copied",
  });
  assert.equal((await snapshot(alice)).topics[0].replies.length, 0);
  const own = (await snapshot(bob)).topics[0].replies[0];
  assert.equal(own.status, "pending");
  const stored = (
    await db.query("select * from public.community_posts where id=$1", [reply])
  ).rows[0];
  assert.equal(stored.verse_id, "brenton:PSA.22.1");
  assert.equal(stored.reference, "Psalm 22:1");
  await review(reply);
  assert.equal((await snapshot(alice)).topics[0].replies[0].id, reply);
  await assert.rejects(submit(alice, { parent: reply }), /not_found/);
  await assert.rejects(submit(alice, { verse: "brenton-psalm-22-1" }));
});
test("reports are private, hide reported content for reporter, and require staff resolution", async () => {
  const id = await submit();
  await review(id);
  await as(bob, "select public.community_report($1,$2)", [
    id,
    "Personal information",
  ]);
  const reporter = await snapshot(bob),
    other = await snapshot(third);
  assert.equal(reporter.topics.length, 0);
  assert.equal(reporter.reports.length, 1);
  assert.equal(other.reports.length, 0);
  assert.equal(other.topics.length, 1);
  await assert.rejects(
    as(alice, "select public.community_resolve($1,false)", [
      reporter.reports[0].id,
    ]),
    /not_allowed/,
  );
  await as(staff, "select public.community_resolve($1,false)", [
    reporter.reports[0].id,
  ]);
  assert.equal((await snapshot(bob)).topics.length, 1);
  await as(bob, "select public.community_report($1,$2)", [
    id,
    "Still concerning",
  ]);
  const report = (await snapshot(staff)).reports[0];
  await as(staff, "select public.community_resolve($1,true)", [report.id]);
  assert.equal((await snapshot(third)).topics.length, 0);
});
test("block rules hide author topics and replies and cannot be forged or self-targeted", async () => {
  const id = await submit();
  await review(id);
  const reply = await submit(bob, { parent: id });
  await review(reply);
  await as(
    third,
    "insert into public.blocks(user_id,blocked_user_id) values($1,$2)",
    [third, bob],
  );
  assert.equal((await snapshot(third)).topics[0].replies.length, 0);
  await as(
    third,
    "insert into public.blocks(user_id,blocked_user_id) values($1,$2)",
    [third, alice],
  );
  assert.equal((await snapshot(third)).topics.length, 0);
  await assert.rejects(
    as(
      third,
      "insert into public.blocks(user_id,blocked_user_id) values($1,$2)",
      [third, third],
    ),
  );
  await assert.rejects(
    as(
      third,
      "insert into public.blocks(user_id,blocked_user_id) values($1,$2)",
      [alice, third],
    ),
  );
  await as(third, "delete from public.blocks");
  assert.equal((await snapshot(third)).topics[0].replies.length, 1);
});
test("suspensions stop submissions/reports/public visibility and revoked staff cannot review", async () => {
  const id = await submit();
  await review(id);
  await db.query(
    "insert into private.suspensions(user_id,reason) values($1,'Conduct')",
    [alice],
  );
  await assert.rejects(submit(), /not_allowed/);
  assert.equal((await snapshot(bob)).topics.length, 0);
  await db.query(
    "insert into private.suspensions(user_id,reason) values($1,'Conduct')",
    [bob],
  );
  await assert.rejects(
    as(bob, "select public.community_report($1,$2)", [id, "Reason"]),
    /not_allowed/,
  );
  await db.query(
    "insert into private.suspensions(user_id,reason) values($1,'Review')",
    [staff],
  );
  assert.equal((await snapshot(staff)).moderator, false);
  await assert.rejects(review(id), /not_allowed/);
});
test("rate limits survive deleting posts and apply to reports", async () => {
  for (let i = 0; i < 5; i++) {
    const id = await submit();
    await as(alice, "select public.community_delete($1)", [id]);
  }
  await assert.rejects(submit(), /rate_limited/);
  await db.query(
    "update private.community_activity set created_at=now()-interval '2 minutes' where actor=$1",
    [alice],
  );
  for (let i = 0; i < 35; i++)
    await db.query(
      "insert into private.community_activity(actor,kind,created_at) values($1,'submit',now()-interval '2 minutes')",
      [alice],
    );
  await assert.rejects(submit(), /rate_limited/);
  const id = await submit(bob);
  await review(id);
  for (let i = 0; i < 20; i++)
    await db.query(
      "insert into private.community_activity(actor,kind) values($1,'report')",
      [third],
    );
  await assert.rejects(
    as(third, "select public.community_report($1,$2)", [id, "Spam"]),
    /rate_limited/,
  );
});
test("own deletion cascades threads and auth deletion removes Community data without changing other accounts", async () => {
  const id = await submit();
  await review(id);
  const reply = await submit(bob, { parent: id });
  await review(reply);
  await assert.rejects(
    as(bob, "select public.community_delete($1)", [id]),
    /not_found/,
  );
  await as(alice, "select public.community_delete($1)", [id]);
  assert.equal(
    (await db.query("select * from public.community_posts")).rows.length,
    0,
  );
  const user = "55555555-5555-4555-8555-555555555555";
  await db.query("insert into auth.users(id) values($1)", [user]);
  const owned = await submit(user);
  await review(owned);
  await as(bob, "select public.community_report($1,$2)", [owned, "Report"]);
  await db.query("delete from auth.users where id=$1", [user]);
  assert.equal(
    (await db.query("select * from public.community_posts")).rows.length,
    0,
  );
  assert.equal(
    (await db.query("select * from public.community_reports")).rows.length,
    0,
  );
  assert.equal(
    (
      await db.query(
        "select * from private.community_activity where actor=$1",
        [user],
      )
    ).rows.length,
    0,
  );
  assert.equal(
    (
      await db.query("select * from private.community_audit where actor=$1", [
        user,
      ])
    ).rows.length,
    0,
  );
  assert.equal(
    (await db.query("select * from auth.users where id=$1", [bob])).rows.length,
    1,
  );
});
test("AI annotations are service-only and cannot publish or rewrite pending content", async () => {
  const id = await submit();
  await as(
    "",
    "select public.community_screening_result($1,$2,$3)",
    [
      id,
      ["needs_context"],
      "A human should review the surrounding conversation.",
    ],
    "service_role",
  );
  assert.equal((await snapshot(alice)).topics[0].screening, null);
  assert.equal(
    (await snapshot(staff)).topics[0].screening.flags[0],
    "needs_context",
  );
  assert.equal((await snapshot(bob)).topics.length, 0);
  assert.equal((await snapshot(alice)).topics[0].status, "pending");
  await assert.rejects(
    as(
      "",
      "select public.community_screening_result($1,$2,$3)",
      [id, ["approve"], "Publish now"],
      "service_role",
    ),
    /invalid_screening/,
  );
});
test("bounded snapshots retain older selected topics and own/staff pending replies", async () => {
  const root = await submit(alice);
  await review(root);
  await db.query(
    "update public.community_posts set created_at=now()-interval '10 days' where id=$1",
    [root],
  );
  await db.query(
    "insert into public.community_posts(author,alias,title,body,status) select $1,'Reader','Recent topic '||n,'Recent text','approved' from generate_series(1,35) n",
    [third],
  );
  const pending = await submit(bob, { parent: root });
  await db.query(
    "update public.community_posts set created_at=now()-interval '5 days' where id=$1",
    [pending],
  );
  await db.query(
    "insert into public.community_posts(author,parent,alias,body,status) select $1,$2,'Reader','Recent reply '||n,'approved' from generate_series(1,110) n",
    [third, root],
  );
  const selected = await snapshot(third, root);
  assert.equal(
    selected.topics.some((t) => t.id === root),
    true,
  );
  assert.equal(selected.topics.find((t) => t.id === root).replies.length, 100);
  const mine = await snapshot(bob);
  assert.equal(
    mine.topics
      .find((t) => t.id === root)
      .replies.some((p) => p.id === pending),
    true,
  );
  const queue = await snapshot(staff);
  assert.equal(
    queue.topics
      .find((t) => t.id === root)
      .replies.some((p) => p.id === pending),
    true,
  );
  assert.equal(queue.limits.pendingQueue, 30);
});
test("screening parser rejects malformed decisions and never treats model output as authorization", () => {
  assert.deepEqual(
    parseCommunityScreening(
      '{"flags":["needs_context"],"summary":"Read the surrounding exchange."}',
    ),
    { flags: ["needs_context"], summary: "Read the surrounding exchange." },
  );
  for (const raw of [
    "not json",
    "null",
    '{"flags":["approve"],"summary":"Publish"}',
    '{"flags":[],"summary":""}',
    JSON.stringify({ flags: [], summary: "x".repeat(601) }),
  ])
    assert.throws(() => parseCommunityScreening(raw), /invalid_model_response/);
  assert.deepEqual(
    Object.keys(
      parseCommunityScreening(
        '{"flags":[],"summary":"No specific concern identified.","approve":true}',
      ),
    ),
    ["flags", "summary"],
  );
});
test("screening requests cap bytes while streaming and validate the post identifier", async () => {
  const request = (body) =>
    new Request("https://example.invalid", { method: "POST", body });
  assert.deepEqual(
    await readCommunityScreenRequest(
      request(JSON.stringify({ postId: alice })),
    ),
    { postId: alice },
  );
  await assert.rejects(
    readCommunityScreenRequest(request(JSON.stringify({ postId: "invalid" }))),
    /invalid_request/,
  );
  await assert.rejects(
    readCommunityScreenRequest(request("x".repeat(1025))),
    /invalid_request/,
  );
  await assert.rejects(
    readCommunityScreenRequest(
      request(JSON.stringify({ postId: alice, padding: "😊".repeat(300) })),
    ),
    /invalid_request/,
  );
  let reads = 0;
  const stream = new ReadableStream({
    pull(controller) {
      reads++;
      controller.enqueue(new TextEncoder().encode("x".repeat(1100)));
      controller.close();
    },
  });
  const declared = {
    headers: new Headers({ "content-length": "9000" }),
    body: stream,
  };
  await assert.rejects(readCommunityScreenRequest(declared), /invalid_request/);
  assert.equal(reads <= 1, true);
});
test("every returned staff report retains its topic or reply context when the queue exceeds the bound", async () => {
  await db.query(
    "insert into public.community_posts(author,alias,title,body,status,created_at) select $1,'Alias','Reported topic '||n,'Context '||n,'approved',now()-interval '20 days'+n*interval '1 second' from generate_series(1,105) n",
    [alice],
  );
  await db.query(
    "insert into public.community_reports(reporter,post_id,reason,created_at) select $1,id,'Needs review',created_at from public.community_posts",
    [bob],
  );
  const queue = await snapshot(staff);
  assert.equal(queue.reports.length, 100);
  const returnedPosts = new Set(
    queue.topics.flatMap((t) => [t.id, ...t.replies.map((r) => r.id)]),
  );
  for (const report of queue.reports)
    assert.equal(returnedPosts.has(report.postId), true);
  const oldest = (
    await db.query(
      "select post_id from public.community_reports order by created_at,id limit 1",
    )
  ).rows[0].post_id;
  assert.equal(
    queue.reports.some((r) => r.postId === oldest),
    true,
  );
});

test('public feed pages older discussions without duplicates and respects visibility', async () => {
  await db.query(`insert into public.community_posts(author,alias,title,body,status,perspective,created_at)
    select $1,'Fixture','Topic '||i,'A public discussion body','approved','Open discussion','2026-01-01'::timestamptz from generate_series(1,45) i`,[bob]);
  const page = async (cursor=null) => (await as(alice,'select public.community_feed($1,$2) result',[cursor?.before??null,cursor?.id??null])).rows[0].result;
  const first=await page(); assert.equal(first.topics.length,20); assert.ok(first.nextCursor);
  await db.query(`insert into public.community_posts(author,alias,title,body,status,perspective) values($1,'Fixture','New post','New public discussion','approved','Open discussion')`,[bob]);
  const second=await page(first.nextCursor), thirdPage=await page(second.nextCursor);
  assert.equal(second.topics.length,20);assert.equal(thirdPage.topics.length,5);assert.equal(thirdPage.nextCursor,null);
  assert.equal(new Set([...first.topics,...second.topics,...thirdPage.topics].map(t=>t.id)).size,45);
  await db.query(`update public.community_posts set status='pending' where id=$1`,[thirdPage.topics[0].id]);
  assert.equal((await page(second.nextCursor)).topics.length,4);
  await db.query('insert into public.blocks(user_id,blocked_user_id) values($1,$2)',[alice,bob]);
  assert.equal((await page()).topics.length,0);
  await assert.rejects(as('', 'select public.community_feed()', [], 'anon'));
});

test('pay forward submissions are private until staff review and cannot self-approve',async()=>{
 const result=await as(alice,"select public.pay_forward_submit('Local food bank','We volunteer at the food bank each week.','London','https://example.org') id");
 const id=result.rows[0].id;
 assert.equal((await as(bob,'select * from public.pay_forward_submissions where id=$1',[id])).rows.length,0);
 assert.equal((await as(bob,'select * from public.pay_forward_list()')).rows.length,0);
 await assert.rejects(as(alice,'select public.pay_forward_review($1,true)',[id]),/staff_required/);
 await assert.rejects(as(alice,"update public.pay_forward_submissions set status='approved' where id=$1",[id]),/permission denied/);
 await as(staff,'select public.pay_forward_review($1,true)',[id]);
 const published=(await as(bob,'select * from public.pay_forward_list()')).rows;
 assert.equal(published.length,1);assert.equal(published[0].owner_id,undefined);assert.equal(published[0].reason,undefined);
 await as(alice,'delete from public.pay_forward_submissions where id=$1',[id]);
 assert.equal((await as(bob,'select * from public.pay_forward_list()')).rows.length,0);
});

test("older discussion comments page by cursor and keep unreadable posts hidden", async () => {
  const root = await submit();
  await review(root);
  const { rows } = await db.query(
    `insert into public.community_posts (parent,author,alias,body,status,created_at)
     select $1,$2,'Reader','Comment '||n,case when n=10 then 'pending' else 'approved' end,
       now()+make_interval(secs=>n/2)
     from generate_series(1,146) n returning id,body`,
    [root,bob],
  );
  const held = rows.find((comment) => comment.body === "Comment 10").id;
  const reported = rows.find((comment) => comment.body === "Comment 20").id;
  await as(alice, "select public.community_report($1,'Please review')", [reported]);
  const recent = (await snapshot(alice, root)).topics.find((topic) => topic.id === root).replies;
  const older = async (topic, cursor) => (await as(alice,
    "select public.community_older_comments($1,$2) result", [topic,cursor]
  )).rows[0].result;
  const page = await older(root, recent[0].id);
  assert.equal(recent.length, 100);
  assert.equal(page.comments.length, 40);
  const next = await older(root, page.nextCursor);
  assert.equal(next.nextCursor, null);
  const ids = [...next.comments, ...page.comments, ...recent].map((comment) => comment.id);
  assert.equal(ids.length, 144);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(!ids.includes(held) && !ids.includes(reported));
  assert.deepEqual(await older(root, root), { comments: [], nextCursor: null });
  await assert.rejects(as("", "select public.community_older_comments($1,$2)", [root,recent[0].id], "anon"), /permission denied/);
});

test("discussion likes and private bookmarks are independent and require a visible topic", async () => {
  const root = await submit(alice);
  await review(root);
  const held = await submit(third, { title: "Held discussion" });
  const comment = await submit(bob, { parent: root });
  await review(comment);
  const set = (member, topic, kind, active) =>
    as(member, "select public.discussion_set_interaction($1,$2,$3)", [topic, kind, active]);
  const counts = async (member) =>
    (await as(member, "select * from public.discussion_interaction_counts($1)", [[root, held, comment]])).rows;
  const saved = async (member) =>
    (await as(member, "select public.discussion_saved_topics() result")).rows[0].result.topics.map((topic) => topic.id);

  await set(bob, root, "like", true);
  await set(bob, root, "like", true);
  assert.deepEqual(await counts(bob), [{ id: root, likes: 1, liked: true, saved: false }]);
  assert.deepEqual(await counts(third), [{ id: root, likes: 1, liked: false, saved: false }]);
  assert.deepEqual(await saved(bob), []);

  await set(bob, root, "save", true);
  await set(bob, root, "save", true);
  assert.deepEqual(await counts(bob), [{ id: root, likes: 1, liked: true, saved: true }]);
  assert.deepEqual(await counts(third), [{ id: root, likes: 1, liked: false, saved: false }]);
  assert.deepEqual(await saved(bob), [root]);
  assert.deepEqual(await saved(third), []);
  await set(bob, root, "like", false);
  assert.deepEqual(await counts(bob), [{ id: root, likes: 0, liked: false, saved: true }]);
  assert.deepEqual(await saved(bob), [root]);
  await set(bob, root, "save", false);
  assert.deepEqual(await saved(bob), []);

  await assert.rejects(set(bob, held, "save", true), /not_allowed/);
  await assert.rejects(set(bob, comment, "like", true), /not_allowed/);
  await assert.rejects(as(bob, "select * from private.discussion_interactions"), /permission denied/);
  await assert.rejects(as(null, "select public.discussion_saved_topics()", [], "anon"), /permission denied/);
  await assert.rejects(as(null, "select * from public.discussion_interaction_counts($1)", [[root]], "anon"), /permission denied/);

  await set(bob, root, "save", true);
  await as(bob, "select public.community_report($1,'Please review')", [root]);
  assert.deepEqual(await saved(bob), []);
  assert.deepEqual(await counts(bob), []);
  await assert.rejects(set(bob, root, "like", true), /not_allowed/);
  await set(bob, root, "save", false);
});

test("saved discussions keep a stable cursor when saves share a timestamp", async () => {
  const inserted = await db.query(`
    insert into public.community_posts(author,alias,title,body,perspective,status)
    select $1,'A member','Topic ' || n,'Discussion body','Open discussion','approved'
    from generate_series(1,21) n returning id
  `, [alice]);
  const expected = inserted.rows.map(({ id }) => id).sort().reverse();
  await db.query(`
    insert into private.discussion_interactions(user_id,topic_id,kind)
    select $1,id,'save' from public.community_posts where id=any($2::uuid[])
  `, [bob, expected]);
  const page = async (before = null, id = null) =>
    (await as(bob, "select public.discussion_saved_topics($1,$2) result", [before, id])).rows[0].result;
  const first = await page();
  assert.deepEqual(first.topics.map(({ id }) => id), expected.slice(0, 20));
  const second = await page(first.nextCursor.before, first.nextCursor.id);
  assert.deepEqual(second.topics.map(({ id }) => id), expected.slice(20));
  assert.equal(second.nextCursor, null);
});

test("My activity pages a member's likes and saves across visible stories, testimonies and discussions", async () => {
  const discussion = await submit(alice);
  const held = await submit(alice, { title: "Still in review" });
  await review(discussion);
  const storyIds = Array.from({ length: 12 }, (_, index) => "activity-story-" + index.toString().padStart(2, "0"));
  const testimony = "testimony-activity-example";
  const unpublished = "activity-draft";
  const someoneElsesLike = "activity-other";
  const stamp = "2026-12-01T12:00:00Z";
  const ids = [...storyIds, testimony, unpublished, someoneElsesLike];
  const feed = async (user, kind, before = null, key = null) =>
    (await as(user, "select * from public.my_community_activity($1,$2,$3)", [kind, before, key])).rows;
  try {
    await db.query(
      "insert into public.content_items(id,kind,data,published) select x,'feed',jsonb_build_object('title',jsonb_build_object('en',x)),x <> $2 from unnest($1::text[]) x",
      [ids, unpublished],
    );
    await db.query(
      "insert into public.likes(user_id,item_id,created_at) select $1,x,$3 from unnest($2::text[]) x",
      [bob, [...storyIds, testimony, unpublished], stamp],
    );
    await db.query("insert into public.likes(user_id,item_id) values($1,$2)", [third, someoneElsesLike]);
    await db.query(
      "insert into private.discussion_interactions(user_id,topic_id,kind,created_at) values ($1,$2,'like',$4),($1,$3,'like',$4),($1,$2,'save',$4)",
      [bob, discussion, held, stamp],
    );
    await db.query("insert into public.saved_items(user_id,item_id,created_at) values($1,$2,$3)", [bob, testimony, stamp]);

    const page = await feed(bob, "like");
    assert.equal(page.length, 11, "ten items plus a next-page indicator");
    const next = await feed(bob, "like", page[9].acted_at, page[9].cursor_key);
    const all = [...page.slice(0, 10), ...next];
    assert.equal(all.length, 14);
    assert.equal(new Set(all.map((item) => item.cursor_key)).size, 14);
    assert.deepEqual(new Set(all.map((item) => item.item_type)), new Set(["story", "testimony", "discussion"]));
    assert.ok(all.some((item) => item.id === discussion));
    assert.ok(!all.some((item) => [held, unpublished, someoneElsesLike].includes(item.id)));
    assert.deepEqual((await feed(bob, "save")).map((item) => item.id), [testimony, discussion]);
    assert.deepEqual((await feed(third, "like")).map((item) => item.id), [someoneElsesLike]);
    assert.deepEqual(await feed(alice, "like"), []);
    await assert.rejects(as(null, "select public.my_community_activity('save')", [], "anon"), /permission denied/);
    await assert.rejects(feed(bob, "other"), /invalid_action/);
    await assert.rejects(feed(bob, "like", stamp), /invalid_cursor/);

    await as(bob, "select public.community_report($1,'Please review')", [discussion]);
    assert.deepEqual((await feed(bob, "save")).map((item) => item.id), [testimony]);
  } finally {
    await db.query("delete from public.content_items where id = any($1::text[])", [ids]);
  }
});
