import test from "node:test";
import assert from "node:assert/strict";
import { createNotificationPoll } from "../src/lib/notification-poll.ts";
import { readFileSync } from "node:fs";

test("one provider above the stack owns polling; bell consumers only read context", () => {
  const read = (file) => readFileSync(new URL("../src/" + file, import.meta.url), "utf8");
  const root = read("app/_layout.tsx");
  assert.equal((root.match(/<NotificationCountsProvider>/g) ?? []).length, 1);
  assert.match(root, /<NotificationCountsProvider>[\s\S]*<Routes \/>[\s\S]*<\/NotificationCountsProvider>/);
  const provider = read("lib/notification-counts.tsx");
  assert.match(provider, /export function useUnreadCounts\(\) \{\s*return useContext\(Counts\);/);
  assert.doesNotMatch(read("lib/prayers.ts").split("export function usePrayerUnread()")[0], /setInterval|\.rpc\(/);
});

const flush = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
function clock() {
  let now = 0, id = 0;
  const jobs = new Map();
  return {
    options: {
      now: () => now,
      schedule: (fn, delay) => { jobs.set(++id, { fn, at: now + delay }); return id; },
      cancel: (key) => jobs.delete(key),
    },
    get jobs() { return jobs; },
    async advance(ms) {
      now += ms;
      for (const [key, job] of [...jobs]) if (job.at <= now) { jobs.delete(key); job.fn(); }
      await flush();
    },
  };
}

test("many bell refreshes cannot overlap a slow request; next poll waits for completion", async () => {
  const time = clock();
  let calls = 0, finish;
  const poll = createNotificationPoll(() => { calls++; return new Promise((resolve) => { finish = resolve; }); }, time.options);
  poll.setActive(true);
  await flush();
  for (let i = 0; i < 40; i++) poll.refresh();
  await time.advance(10_000);
  assert.equal(calls, 1);
  finish(true);
  await flush();
  await time.advance(29_999);
  assert.equal(calls, 1);
  await time.advance(1);
  assert.equal(calls, 2);
  poll.stop();
  finish(true);
  await flush();
  assert.equal(time.jobs.size, 0);
});

test("failures back off and repeated refreshes cannot bypass cooldown", async () => {
  const time = clock();
  let calls = 0;
  const poll = createNotificationPoll(async () => { calls++; return false; }, time.options);
  poll.setActive(true);
  await flush();
  for (let i = 0; i < 40; i++) poll.refresh();
  await time.advance(59_999);
  assert.equal(calls, 1);
  await time.advance(1);
  assert.equal(calls, 2);
  await time.advance(119_999);
  assert.equal(calls, 2);
  await time.advance(1);
  assert.equal(calls, 3);
  poll.stop();
});

test("background and account disposal abort pending requests and leave no timer", async () => {
  const time = clock();
  let signal, finish;
  const poll = createNotificationPoll((value) => {
    signal = value;
    return new Promise((resolve) => { finish = resolve; });
  }, time.options);
  poll.setActive(true);
  await flush();
  poll.setActive(false);
  assert.equal(signal.aborted, true);
  finish(false);
  await flush();
  assert.equal(time.jobs.size, 0);
  poll.stop();
  poll.setActive(true);
  await time.advance(120_000);
  assert.equal(time.jobs.size, 0);
});

test("stalled requests receive an abort signal at twelve seconds", async () => {
  const time = clock();
  let signal, finish;
  const poll = createNotificationPoll((value) => {
    signal = value;
    return new Promise((resolve) => { finish = resolve; });
  }, time.options);
  poll.setActive(true);
  await flush();
  await time.advance(12_000);
  assert.equal(signal.aborted, true);
  finish(false);
  await flush();
  poll.stop();
  assert.equal(time.jobs.size, 0);
});
