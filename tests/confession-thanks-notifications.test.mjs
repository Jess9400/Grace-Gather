import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const alice = '11111111-1111-4111-8111-111111111111';
const bob = '22222222-2222-4222-8222-222222222222';
const staff = '33333333-3333-4333-8333-333333333333';

async function fixture() {
  const db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role service_role; create schema auth; create schema private;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    create table public.confessions(id text primary key, parent text, author uuid, kind text, status text, thanked int default 0);
    create table public.confession_audit(id text primary key, actor uuid, action text, target text, note text, created bigint);
    create table public.confession_blocks(actor uuid, target uuid);
    create table public.blocks(user_id uuid, blocked_user_id uuid);
    create table private.suspensions(user_id uuid);
    create table private.activity_notices(id uuid default gen_random_uuid() primary key,recipient uuid,actor uuid,kind text not null check(kind in ('confession_reply','discussion_reply')),target text,source text,is_read bool default false,created_at timestamptz default now(),unique(recipient,kind,source));
    create function private.activity_snapshot() returns jsonb language sql stable as $$
      select jsonb_build_object('pendingModeration',0,'unread',count(*) filter(where not is_read),'items',coalesce(jsonb_agg(jsonb_build_object('id',id,'kind',kind,'target',target,'is_read',is_read,'created_at',created_at)),'[]'::jsonb)) from private.activity_notices where recipient=auth.uid()
    $$;
    create function private.member_push_still_relevant(uuid,text,uuid) returns boolean language sql stable as $$ select false $$;
    insert into public.confessions(id,author,kind,status) values('parent','${alice}','confession','approved');
    insert into public.confessions(id,parent,author,kind,status) values('reply','parent','${bob}','reply','approved');
  `);
  await db.exec(await readFile(new URL('../supabase/migrations/20261116121620_confession_thanks_notifications.sql', import.meta.url), 'utf8'));
  return db;
}

test('a private thank-you is visible only to the comforter, with safe compatibility and push filtering', async (t) => {
  const db = await fixture();
  t.after(() => db.close());
  const [helper, other, author] = [bob, staff, alice];
  const routingMigration = await readFile(new URL('../supabase/migrations/20261205173736_canonical_friend_profile_names.sql', import.meta.url), 'utf8');
  await db.exec(routingMigration.slice(routingMigration.indexOf('create or replace function private.member_push_destination')));
  await db.exec(`update public.confessions set thanked=1 where id='reply'; update public.confessions set thanked=1 where id='reply'; select set_config('request.jwt.claim.sub','${helper}',false);`);
  let result = await db.query(`select public.activity_snapshot_v2() as snapshot`);
  assert.equal(result.rows[0].snapshot.unread, 1);
  assert.equal(result.rows[0].snapshot.items[0].kind, 'confession_thanks');
  assert.equal(Object.hasOwn(result.rows[0].snapshot.items[0], 'actor'), false);
  const id = result.rows[0].snapshot.items[0].id;
  const destination = async (recipient) => (await db.query(
    "select private.member_push_destination($1,'activity',$2) as destination",
    [recipient, id],
  )).rows[0].destination;
  assert.deepEqual(await destination(helper), { screen: 'notifications', thankYouItem: 'reply', privateThanks: id });
  assert.deepEqual(await destination(other), { screen: 'notifications' });
  assert.equal((await db.query(`select private.member_push_still_relevant('${helper}','activity','${id}') as relevant`)).rows[0].relevant, true);
  assert.equal((await db.query(`select private.activity_snapshot() as snapshot`)).rows[0].snapshot.unread, 0);
  await db.exec(`select set_config('request.jwt.claim.sub','${other}',false);`);
  assert.equal((await db.query(`select public.activity_snapshot_v2() as snapshot`)).rows[0].snapshot.unread, 0);
  await db.exec(`insert into public.confession_blocks values('${helper}','${author}'); select set_config('request.jwt.claim.sub','${helper}',false);`);
  assert.equal((await db.query(`select public.activity_snapshot_v2() as snapshot`)).rows[0].snapshot.unread, 0);
  assert.equal((await db.query(`select private.member_push_still_relevant('${helper}','activity','${id}') as relevant`)).rows[0].relevant, false);
});

test("private comfort notes notify only after approval and remain visible only to the recipient", async (t) => {
  const db = await fixture();
  t.after(() => db.close());
  await db.exec(await readFile(new URL('../supabase/migrations/20261205213143_confession_thank_you_notes.sql', import.meta.url), 'utf8'));
  await db.exec(`
    create table private.test_community_consent (user_id uuid primary key);
    create function public.ai_community_permission_for(p_user uuid) returns boolean
      language sql stable security definer set search_path='' as $$
      select exists(select 1 from private.test_community_consent where user_id=p_user)
    $$;
  `);
  await db.exec(await readFile(new URL('../supabase/migrations/20261207181144_screen_private_comfort_notes.sql', import.meta.url), 'utf8'));
  await db.exec('grant usage on schema private to authenticated');
  await db.exec('delete from public.confessions');
  await db.exec(`
    insert into public.confessions(id,kind,author,status)
    values ('note-burden','confession','${alice}','approved'),
           ('heart-burden','confession','${alice}','approved');
    insert into public.confessions(id,kind,parent,author,status)
    values ('note-reply','reply','note-burden','${bob}','approved'),
           ('heart-reply','reply','heart-burden','${bob}','approved');
  `);
  async function command(action, actor, values = {}) {
    await db.exec("set role service_role");
    try {
      const { rows } = await db.query(
        "select public.confession_thank_you_command($1,$2,$3) as result",
        [action, actor, JSON.stringify(values)],
      );
      return rows[0].result;
    } finally {
      await db.exec("reset role");
    }
  }
  async function notices(id) {
    const { rows } = await db.query(
      "select recipient from private.activity_notices where kind='confession_thanks' and target=$1",
      [id],
    );
    return rows.map((row) => row.recipient);
  }
  const id = "note-reply";
  const body = "Thank you for taking the time to listen.";
  await db.exec("set role authenticated");
  try {
    await assert.rejects(db.query("select * from private.confession_thank_you_notes"), /permission denied/);
    await assert.rejects(
      db.query("select public.confession_thank_you_command('queue',$1,'{}')", [alice]),
      /permission denied/,
    );
  } finally {
    await db.exec("reset role");
  }
  assert.deepEqual(await command("send", bob, { id, note: body }), { error: "forbidden" });
  assert.deepEqual(await command("send", alice, { id, note: "x".repeat(241) }), { error: "invalid" });
  assert.deepEqual(await command("send", alice, { id, note: body }), { status: "pending" });
  assert.deepEqual(await command("info", alice, { id }), { thankNoteStatus: "pending" });
  assert.deepEqual(await command("info", bob, { id }), {});
  assert.deepEqual(await notices(id), []);
  assert.deepEqual(await command("auto_candidate", alice, { id }), {}, "no consent keeps the note in staff review");
  await db.query("insert into private.test_community_consent values ($1)", [alice]);
  const [first] = await command("queue", staff);
  assert.equal(first.body, body);
  assert.deepEqual(await command("auto_candidate", alice, { id }), { body, revision: first.revision });
  assert.deepEqual(await command("auto_candidate", bob, { id }), {}, "only the sender can request a screen");
  const review = { id, revision: first.revision, decision: "approved" };
  assert.deepEqual(await command("review", bob, review), { error: "self_review" });
  assert.deepEqual(await command("review", staff, { ...review, decision: "rejected" }), { status: "rejected" });
  assert.deepEqual(await command("info", alice, { id }), { thankNoteStatus: "rejected" });
  assert.deepEqual(await notices(id), []);
  assert.deepEqual(await command("send", alice, { id, note: body }), { status: "pending" });
  const [second] = await command("queue", staff);
  assert.deepEqual(await command("review", staff, review), { error: "already_reviewed" });
  assert.deepEqual(await command("auto_approve", alice, review), { error: "already_reviewed" });
  const revision = { id, revision: second.revision };
  await db.query("delete from private.test_community_consent where user_id=$1", [alice]);
  assert.deepEqual(await command("auto_approve", alice, revision), { error: "forbidden" }, "withdrawn consent stops approval");
  await db.query("insert into private.test_community_consent values ($1)", [alice]);
  await db.query("insert into public.confession_blocks values ($1,$2)", [bob, alice]);
  assert.deepEqual(await command("auto_approve", alice, revision), { error: "forbidden" }, "a new block prevents delivery");
  await db.exec("delete from public.confession_blocks");
  assert.deepEqual(await command("auto_approve", alice, revision), { status: "approved" });
  assert.deepEqual(await command("auto_approve", alice, revision), { error: "already_reviewed" });
  assert.deepEqual(await command("info", bob, { id }), { thankNote: body });
  assert.deepEqual(await command("info", staff, { id }), {});
  assert.deepEqual(await command("send", alice, { id, note: "Another note" }), { status: "sent" });
  assert.deepEqual(await notices(id), [bob]);
  assert.deepEqual(await command("send", alice, { id: "heart-reply" }), { status: "sent" });
  assert.deepEqual(await notices("heart-reply"), [bob]);
  await db.exec(`insert into public.confession_blocks(actor,target) values ('${bob}','${alice}')`);
  assert.deepEqual(await command("info", bob, { id }), {});
  await db.exec(`delete from public.confession_blocks where actor='${bob}' and target='${alice}'`);
});
