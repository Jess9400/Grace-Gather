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
let group, shared;
const another = "44444444-4444-4444-8444-444444444444";
test("create a multi-person reading with explicit acceptance and real invitation notices", async () => {
  await db.query(
    "insert into auth.users(id,email,email_confirmed_at) values($1,'d@example.com',now())",
    [another],
  );
  for (const [user, name] of [
    [owner, "Reader A"],
    [guest, "Reader B"],
    [stranger, "Reader C"],
    [another, "Reader D"],
  ])
    await as(user, "select public.friends_command('directory',$1) r", [
      JSON.stringify({ name, discoverable: true }),
    ]);
  await db.query(
    "insert into private.friend_links(sender,recipient,status) values($1,$2,'accepted'),($1,$3,'accepted'),($1,$4,'accepted')",
    [owner, guest, stranger, another],
  );
  const request = "55555555-5555-4555-8555-555555555555";
  group = (
    await call(owner, "invite_group", {
      request,
      plan: 0,
      peers: [guest, stranger],
    })
  ).id;
  assert.equal(
    (
      await call(owner, "invite_group", {
        request,
        plan: 0,
        peers: [guest, stranger],
      })
    ).id,
    group,
    "retry created another group",
  );
  const pending = (await call(guest, "invitations")).find(
    (r) => r.id === group,
  );
  assert.equal(pending.status, "pending");
  assert.equal(pending.group, true);
  assert.equal(pending.members.length, 3);
  assert.equal(
    (await call(owner, "invitations")).find((r) => r.id === group).owner,
    true,
  );
  await assert.rejects(
    call(guest, "shared", { invitation: group }),
    /acceptance_required/,
  );
  await assert.rejects(
    call(another, "shared", { invitation: group }),
    /unavailable/,
  );
  assert.equal(
    (
      await db.query(
        "select count(*)::int n from private.activity_notices where kind='study_invitation' and target=$1",
        [group],
      )
    ).rows[0].n,
    2,
  );
  await call(owner, "save", {
    verse: "web:MRK.1.1",
    reference: "Mark 1:1",
    kind: "plan",
    context: "0",
    body: "Group note",
  });
  assert.equal(
    (await call(owner, "shared", { invitation: group })).length,
    0,
    "private notes are not shared automatically",
  );
  await call(guest, "respond", { invitation: group, response: "accepted" });
  assert.equal(
    (await call(guest, "shared", { invitation: group })).length,
    0,
    "accepting does not expose private notes",
  );
  await call(owner, "share", {
    invitation: group,
    verse: "web:MRK.1.1",
    kind: "plan",
    context: "0",
  });
  shared = (await call(guest, "shared", { invitation: group }))[0];
  assert.equal(shared.body, "Group note");
  assert.equal(shared.invitation, group);
  assert.equal(
    (await call(stranger, "shared_all")).length,
    0,
    "pending person cannot see shared copies",
  );
  await call(stranger, "respond", { invitation: group, response: "accepted" });
  assert.equal((await call(stranger, "shared_all"))[0].body, "Group note");
});
test("all accepted members can comment, and only their author can delete a comment", async () => {
  const comment = await call(guest, "comment", {
    invitation: group,
    note: shared.id,
    body: "B reply",
  });
  await call(stranger, "comment", {
    invitation: group,
    note: shared.id,
    body: "C reply",
  });
  assert.equal(
    (await call(owner, "comments", { invitation: group, note: shared.id }))
      .length,
    2,
  );
  await call(owner, "delete_comment", {
    invitation: group,
    note: shared.id,
    comment: comment.id,
  });
  assert.equal(
    (await call(owner, "comments", { invitation: group, note: shared.id }))
      .length,
    2,
  );
  await call(guest, "delete_comment", {
    invitation: group,
    note: shared.id,
    comment: comment.id,
  });
  assert.equal(
    (await call(owner, "comments", { invitation: group, note: shared.id }))
      .length,
    1,
  );
  const { rows } = await db.query(
    "select * from private.activity_notices where kind='study_comment' and target=$1",
    [group],
  );
  assert.ok(rows.some((r) => r.recipient === owner));
  assert.ok(rows.some((r) => r.recipient === stranger));
  const notice = rows.find(
    (r) => r.recipient === owner && r.actor === stranger,
  );
  assert.equal(
    (
      await db.query("select private.study_activity_visible($1,$2,$3,$4) ok", [
        owner,
        notice.kind,
        notice.target,
        notice.source,
      ])
    ).rows[0].ok,
    true,
  );
  assert.equal(
    (
      await db.query(
        "select private.member_push_still_relevant($1,'activity',$2) ok",
        [owner, notice.id],
      )
    ).rows[0].ok,
    true,
  );
});
test("old private rooms remain separate from new groups and shared search paginates correctly", async () => {
  await call(owner, "invite", { plan: 0, peer: guest });
  const legacy = (await call(guest, "invitations")).find((r) => !r.group);
  await call(guest, "respond", { invitation: legacy.id, response: "accepted" });
  await call(owner, "share", {
    invitation: legacy.id,
    kind: "plan",
    context: "0",
    verse: "web:MRK.1.1",
  });
  assert.equal(
    (await call(stranger, "shared_all")).length,
    1,
    "third group member does not see the pair room",
  );
  assert.equal((await call(owner, "shared_all")).length, 2);
  assert.equal((await call(owner, "shared_all", { offset: 1 })).length, 1);
  assert.equal(
    (await call(owner, "shared_all", { search: "no match" })).length,
    0,
  );
  await assert.rejects(
    call(guest, "invite_group", {
      invitation: group,
      plan: 0,
      peers: [another],
    }),
    /forbidden/,
  );
});
test("leaving and blocking revoke access immediately; former Pro can still leave", async () => {
  await db.query(
    "insert into private.friend_blocks(actor,target) values($1,$2)",
    [guest, stranger],
  );
  await assert.rejects(
    call(guest, "comments", { invitation: group, note: shared.id }),
    /acceptance_required/,
  );
  assert.equal(
    (await call(guest, "shared_all")).filter((r) => r.invitation === group)
      .length,
    0,
  );
  await db.query(
    "delete from private.friend_blocks where actor=$1 and target=$2",
    [guest, stranger],
  );
  await db.exec("update private.pro_rollout set enforced=true");
  await assert.rejects(
    call(guest, "comment", {
      invitation: group,
      note: shared.id,
      body: "limit",
    }),
    /pro_required/,
  );
  assert.equal((await call(guest, "leave", { invitation: group })).left, true);
  await assert.rejects(
    call(guest, "shared", { invitation: group }),
    /acceptance_required/,
  );
  await db.exec("update private.pro_rollout set enforced=false");
  await call(owner, "invite_group", {
    invitation: group,
    plan: 0,
    peers: [another],
  });
  assert.equal(
    (await call(another, "invitations")).find((r) => r.id === group).status,
    "pending",
  );
  await call(another, "respond", { invitation: group, response: "accepted" });
  assert.equal(
    (await call(another, "shared", { invitation: group })).length,
    1,
  );
  await call(owner, "unshare", { invitation: group, note: shared.id });
  assert.equal(
    (await call(another, "shared", { invitation: group })).length,
    0,
  );
  assert.equal(
    (await call(owner, "notes")).length,
    1,
    "unsharing preserves original note",
  );
});
test("new tables and helper functions cannot bypass the authenticated RPC", async () => {
  for (const table of [
    "study_reading_groups",
    "study_reading_members",
    "study_group_notes",
    "study_group_comments",
  ]) {
    await assert.rejects(
      as(another, `select * from private.${table}`),
      /permission denied/,
    );
    assert.equal(
      (
        await db.query(
          "select relrowsecurity ok from pg_class where oid=$1::regclass",
          ["private." + table],
        )
      ).rows[0].ok,
      true,
    );
  }
  await assert.rejects(
    as(another, "select private.study_group_rows($1)", [owner]),
    /permission denied/,
  );
  await db.exec("set role anon");
  await assert.rejects(
    db.query("select public.study_notebook('invitations','{}')"),
    /permission denied/,
  );
  await db.exec("reset role");
});
