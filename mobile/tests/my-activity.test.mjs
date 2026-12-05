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
