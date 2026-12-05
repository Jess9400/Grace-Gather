import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (file) => readFileSync(new URL("../src/" + file, import.meta.url), "utf8");

test("testimony rows still open the editor and offer published viewing and confirmed deletion", () => {
  const list = read("components/MyTestimoniesList.tsx");
  assert.match(list, /<ActivityRow[\s\S]*?onPress=\{edit\}/);
  assert.match(list, /item.status === "published"[\s\S]*?pathname: "\/story\/\[id\]"/);
  assert.match(list, /title: t\("delete"\)[\s\S]*?setRemoving\(item\)/);
  assert.match(list, /<PreviewDialog[\s\S]*?t\("deleteConfirm"\)[\s\S]*?remove\(removing.id\)/);
  assert.match(read("app/testimonies/edit.tsx"), /draft\?\.status === "rejected"[\s\S]*?draft.rejection_reason/);
});

test("notification rows retain their destinations and mark-read actions", () => {
  const activity = read("components/ActivityNotices.tsx");
  assert.match(activity, /<ActivityRow[\s\S]*?openActivity\(item, ids\)/);
  assert.match(activity, /rpc\("activity_mark_read"[\s\S]*?router.push\(activityDestination\(item\)\)/);
  const gatherings = read("components/GatheringReminders.tsx");
  assert.match(gatherings, /<ActivityRow[\s\S]*?!item.is_read && !\(await read\(item.id\)\)[\s\S]*?pathname: "\/gathering\/\[id\]"/);
  assert.match(gatherings, /title: c\("markRead"\), onPress: \(\) => void read\(item.id\)/);
  const prayers = read("components/PrayerPage.tsx");
  assert.match(prayers, /<ActivityRow[\s\S]*?setSelectedNoticeId\(n.id\)/);
  assert.match(prayers, /card\(selectedNotice.request\)/);
  assert.match(prayers, /onPress: \(\) => void act\("read", n.id\)/);
  assert.match(prayers, /title=\{tr\("Mark prayer notifications read"\)\}/);
});
