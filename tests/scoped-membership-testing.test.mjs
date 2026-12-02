import { before, after, test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

let db;
const ids = Array.from({ length: 5 }, (_, i) => `10000000-0000-4000-8000-00000000000${i + 1}`);
const [free, paid, ordinary, admin, expired] = ids;
before(async () => {
  db = new PGlite();
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
    create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,phone_confirmed_at timestamptz);
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid;$$;
    create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb;$$;
    grant usage on schema auth to authenticated,anon;grant execute on function auth.uid(),auth.jwt() to authenticated,anon;
    create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
    create function storage.foldername(name text) returns text[] language sql immutable as $$select (string_to_array(name,'/'))[1:array_length(string_to_array(name,'/'),1)-1];$$;
    alter table storage.objects enable row level security;grant usage on schema storage to authenticated;grant select,insert,update,delete on storage.objects to authenticated;
    alter default privileges in schema public grant all on tables to anon,authenticated,service_role;
    alter default privileges in schema public grant execute on functions to anon,authenticated,service_role;`);
  for (const file of (await readdir(new URL("../supabase/migrations/", import.meta.url))).filter(f => f.endsWith(".sql")).sort()) {
    await db.exec((await readFile(new URL("../supabase/migrations/" + file, import.meta.url), "utf8")).replace(/^select cron\.schedule\([^\n]+;$/gm, ""));
  }
  for (const id of ids) await db.query("insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())", [id, id + "@example.com"]);
  for (const id of [free, paid, admin, expired]) await db.query("insert into private.pro_test_accounts(user_id,expires_at) values($1,now()+interval '14 days')", [id]);
  await db.query("update private.pro_test_accounts set expires_at=now()-interval '1 second',created_at=now()-interval '1 day' where user_id=$1", [expired]);
  await db.query("insert into private.staff(user_id,role) values($1,'admin')", [admin]);
  await db.query("select public.sync_pro_entitlement($1,true,now()+interval '1 day','sandbox',now())", [paid]);
});
after(async () => { await db?.close(); });
async function as(user, sql, args = []) {
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [user]);
  await db.exec("set role authenticated");
  try { return (await db.query(sql, args)).rows[0]; }
  finally { await db.exec("reset role"); }
}
async function reserve(user, kind, index) {
  return (await db.query("select public.reserve_journal_allowance($1,$2,$3) r", [user, kind, index.toString(16).padStart(64, "0")])).rows[0].r;
}
const status = async user => (await as(user, "select public.membership_status() r")).r;
const save = user => as(user, "select public.study_notebook('save',$1) r", [JSON.stringify({ verse: "web:JHN.1.1", reference: "John 1:1", body: "Synthetic test note" })]);

test("only enrolled, unexpired accounts report enforcement while the public switch stays off", async () => {
  assert.equal((await db.query("select enforced from private.pro_rollout")).rows[0].enforced, false);
  for (const id of [free, paid, admin]) assert.equal((await status(id)).enforced, true);
  for (const id of [ordinary, expired]) assert.equal((await status(id)).enforced, false);
  assert.equal((await status(paid)).plan, "pro", "enrolment does not fake or remove a purchase");
});
test("Free test account gets one independent entry and follow-up, then the precise limit errors", async () => {
  for (const [kind, error] of [["entry", "journal_entry_limit"], ["followup", "journal_followup_limit"]]) {
    const first = await reserve(free, kind, 1);
    assert.equal(first.allowed, true);
    assert.equal((await reserve(free, kind, 2)).error, error, "pending holds count too");
    await db.query("select public.finish_journal_allowance($1,$2,$3)", [free, first.id, JSON.stringify({ test: true })]);
    assert.equal((await reserve(free, kind, 1)).replay, true, "retries do not spend another allowance");
    assert.equal((await reserve(free, kind, 3)).error, error);
  }
  assert.equal((await status(free)).entries, 0);
  assert.equal((await status(free)).followups, 0);
  assert.equal((await reserve(free, "study", 1)).error, "pro_required");
  await assert.rejects(save(free), /pro_required/);
});
test("Pro test account gets three daily entries, three total follow-ups and sixty monthly study replies", async () => {
  for (const [kind, count, error] of [["entry", 3, "journal_entry_limit"], ["followup", 3, "journal_followup_limit"], ["study", 60, "study_monthly_limit"]]) {
    for (let i = 1; i <= count; i++) assert.equal((await reserve(paid, kind, i)).allowed, true);
    assert.equal((await reserve(paid, kind, count + 1)).error, error);
  }
  assert.equal((await status(paid)).studyRemaining, 0);
  assert.equal((await save(paid)).r.saved, true);
});
test("ordinary and expired test accounts keep unrestricted pre-launch access", async () => {
  for (const id of [ordinary, expired]) {
    for (let i = 1; i <= 4; i++) assert.equal((await reserve(id, "entry", i)).allowed, true);
    assert.equal((await reserve(id, "study", 1)).allowed, true);
    assert.equal((await save(id)).r.saved, true);
  }
});
test("admins remain exempt; clients cannot enrol themselves, inspect testers, or forge entitlements", async () => {
  for (let i = 1; i <= 5; i++) assert.equal((await reserve(admin, "entry", i)).allowed, true);
  assert.equal((await save(admin)).r.saved, true);
  for (const role of ["anon", "authenticated", "service_role"]) {
    for (const privilege of ["SELECT", "INSERT", "UPDATE", "DELETE"]) {
      assert.equal((await db.query("select has_table_privilege($1,'private.pro_test_accounts',$2) ok", [role, privilege])).rows[0].ok, false);
    }
    assert.equal((await db.query("select has_function_privilege($1,'private.pro_enforced(uuid)','EXECUTE') ok", [role])).rows[0].ok, false);
  }
  await assert.rejects(as(free, "select * from private.pro_test_accounts"), /permission denied/);
  await assert.rejects(as(free, "select public.reserve_journal_allowance($1,'entry',repeat('a',64))", [free]), /permission denied/);
  await assert.rejects(as("", "select public.membership_status()"), /sign_in_required/);
});
test("failed replies release holds; local-midnight and monthly reset times remain accurate", async () => {
  await db.query("update private.journal_allowance_requests set day=private.member_today(user_id)-1 where user_id=$1", [free]);
  const r = await reserve(free, "entry", 20);
  assert.equal(r.allowed, true);
  await db.query("select public.finish_journal_allowance($1,$2,null)", [free, r.id]);
  assert.equal((await reserve(free, "entry", 21)).allowed, true);
  await as(free, "select public.set_time_zone('America/Sao_Paulo')");
  const s = await status(free);
  const expected = (await db.query("select ((private.member_today($1)+1)::timestamp at time zone 'America/Sao_Paulo') daily, ((date_trunc('month',private.member_today($1)::timestamp)+interval '1 month') at time zone 'America/Sao_Paulo') monthly", [free])).rows[0];
  assert.equal(Date.parse(s.resetsAt), Date.parse(expected.daily));
  assert.equal(Date.parse(s.studyResetsAt), Date.parse(expected.monthly));
  await db.query("update private.journal_allowance_requests set day=date_trunc('month',private.member_today($1))::date-1 where user_id=$1 and kind='study'", [paid]);
  assert.equal((await reserve(paid, "study", 100)).allowed, true);
});
test("revoked Pro loses paid access even within the test cohort; global activation still covers ordinary accounts", async () => {
  await db.query("select public.sync_pro_entitlement($1,false,now(),'sandbox',now()+interval '1 second')", [paid]);
  assert.equal((await status(paid)).plan, "free");
  await assert.rejects(save(paid), /pro_required/);
  await db.exec("update private.pro_rollout set enforced=true");
  assert.equal((await status(ordinary)).enforced, true);
  await assert.rejects(save(ordinary), /pro_required/);
  await db.exec("update private.pro_rollout set enforced=false");
});
