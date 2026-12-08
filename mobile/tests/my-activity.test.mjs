import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (file) => readFileSync(new URL("../src/" + file, import.meta.url), "utf8");

test("My activity replaces the profile shortcut and keeps the existing testimony manager", () => {
  const menu = read("components/AccountMenuContent.tsx");
  assert.match(menu, /"myActivity"[\s\S]*?route="\/my-activity"/);
  assert.doesNotMatch(menu, /route="\/testimonies"/);
  assert.match(read("app/testimonies/index.tsx"), /<Redirect href="\/my-activity"/);
  const activity = read("app/my-activity.tsx");
  assert.match(activity, /<MyTestimoniesList/);
  assert.match(activity, /value: "like"[\s\S]*?value: "save"/);
  assert.match(activity, /rpc\("my_community_activity"/);
  assert.match(activity, /pathname: "\/discussion", params: \{ topic: item\.id \}/);
  assert.match(activity, /pathname: "\/story\/\[id\]", params: \{ id: item\.id \}/);
});

test("past gatherings and chat groups appear in a private history view", () => {
  const activity = read("app/my-activity.tsx");
  assert.match(activity, /value: "gathering", label: c\("myGatherings"\)/);
  assert.match(activity, /rpc\("my_gathering_history", cursor\)/);
  assert.match(activity, /group \? "pastChatGroup" : "liveSessionType"/);
  assert.match(read("lib/audio-room.tsx"), /await room\.connect[\s\S]*?audioCommand\("attendance"/);
});

test("My activity includes the existing personal discussions with unread tags", () => {
  const activity = read("app/my-activity.tsx");
  assert.match(activity, /value: "discussions", label: tr\("My discussions"\)/);
  assert.match(activity, /useUnreadCounts\(\)\?\.people\.discussions/);
  assert.match(activity, /view === "discussions" \? \(\s*<Discussions\s+unread=\{unread\}\s+onOpen=\{\(topic\) => router\.push\(\{ pathname: "\/discussion", params: \{ topic \} \}\)\}/);
});

test("the Prayer Request lists use compact rows while opening the full request actions", () => {
  const prayers = read("components/PrayerPage.tsx");
  assert.match(prayers, /usePagination\(mode === "requests" \? requestRows : \[\], 6\)/);
  assert.match(prayers, /requestPagination\.items\.map[\s\S]*?<ActivityRow/);
  assert.match(prayers, /onPress=\{\(\) => setSelectedRequestId\(p\.id\)\}/);
  assert.match(prayers, /selectedRequest \? card\(selectedRequest\)/);
});
