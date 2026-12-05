import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const alice = "11111111-1111-4111-8111-111111111111";
const bob = "22222222-2222-4222-8222-222222222222";
const meeting = "33333333-3333-4333-8333-333333333333";
const week = "44444444-4444-4444-8444-444444444444";
const nextWeek = "55555555-5555-4555-8555-555555555555";
const migration = await readFile(
  new URL("../supabase/migrations/20261205222629_personal_gathering_history.sql", import.meta.url),
  "utf8",
);

async function fixture(t) {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create schema private;
    grant usage on schema auth, private to authenticated;
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    create table auth.users(id uuid primary key);
    create table public.gatherings(id uuid primary key, host_id uuid, title jsonb,
      status text, starts_at timestamptz, ends_at timestamptz);
    create table public.memberships(gathering_id uuid, user_id uuid, primary key(gathering_id,user_id));
    create table private.gathering_bans(gathering_id uuid, user_id uuid);
    create table private.group_chats(id uuid primary key);
    create table private.week_groups(id uuid primary key, topic text, status text,
      settled boolean default false, ends_at timestamptz,
      chat_id uuid references private.group_chats(id) on delete cascade);
    create table private.week_members(group_id uuid references private.week_groups(id) on delete cascade,
      user_id uuid unique references auth.users(id) on delete cascade);
    insert into auth.users values ('${alice}'),('${bob}');
    insert into public.gatherings values ('${meeting}','${bob}','{"en":"Faith and life"}','published',
      now()-interval '5 minutes',now()+interval '55 minutes');
    insert into public.memberships values ('${meeting}','${alice}');
  `);
  await db.exec(migration);
  return {
    db,
    async call(role, user, sql, args = []) {
      await db.query("select set_config('request.jwt.claim.sub',$1,false)", [user]);
      await db.exec("set role " + role);
      try {
        return (await db.query(sql, args)).rows;
      } finally {
        await db.exec("reset role");
      }
    },
  };
}

test("only verified attendance appears in the member's history after the session ends", async (t) => {
  const { db, call } = await fixture(t);
  const read = (user) => call("authenticated", user, "select * from public.my_gathering_history()");
  const record = "select public.record_gathering_attendance($1,$2)";
  assert.deepEqual(await read(alice), []);
  await assert.rejects(call("authenticated", alice, record, [alice, meeting]), /permission denied/);
  await assert.rejects(call("anon", "", "select * from public.my_gathering_history()"), /permission denied/);
  await assert.rejects(call("authenticated", bob, "select * from private.gathering_attendance"), /permission denied/);
  await call("service_role", "", record, [alice, meeting]);
  await call("service_role", "", record, [alice, meeting]);
  assert.deepEqual(await read(alice), []);
  await db.exec("update public.gatherings set status='ended'; delete from public.memberships;");
  const [visit] = await read(alice);
  assert.equal(visit.item_type, "gathering");
  assert.equal(visit.id, meeting);
  assert.deepEqual(visit.title, { en: "Faith and life" });
  assert.deepEqual(await read(bob), []);
  assert.equal((await read(alice)).length, 1);
  assert.deepEqual(await call("authenticated", alice, "select * from public.my_gathering_history($1,$2)", [visit.acted_at, visit.cursor_key]), []);
});

test("opened chat history survives expiry and departure, and is removed on account deletion", async (t) => {
  const { db, call } = await fixture(t);
  const read = (user) => call("authenticated", user, "select * from public.my_gathering_history()");
  await db.query("insert into private.group_chats values ($1)", [week]);
  await db.query(
    "insert into private.week_groups values ($1,'lonely','open',false,now()+interval '1 day',$1)",
    [week],
  );
  await db.query("insert into private.week_members values ($1,$2)", [week, alice]);
  assert.deepEqual(await read(alice), []);
  await db.exec("update private.week_groups set settled=true,ends_at=now()-interval '4 days'");
  const [finished] = await read(alice);
  assert.equal(finished.item_type, "chat_group");
  assert.equal(finished.title, "lonely");
  await db.exec("delete from private.group_chats");
  assert.deepEqual(await read(alice), [finished]);
  assert.deepEqual(await read(bob), []);

  await db.query("insert into private.week_groups values ($1,'faith','open',false,now()+interval '1 day',null)", [nextWeek]);
  await db.query("insert into private.week_members values ($1,$2)", [nextWeek, alice]);
  await db.query("delete from private.week_members where user_id=$1", [alice]);
  assert.equal((await read(alice)).length, 2);
  await db.query("insert into private.week_members values ($1,$2)", [nextWeek, alice]);
  assert.deepEqual(await read(alice), [finished]);
  await db.query("delete from auth.users where id=$1", [alice]);
  assert.deepEqual(await read(alice), []);
});
