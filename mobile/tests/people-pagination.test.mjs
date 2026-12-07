import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const read = (file) => readFileSync(new URL("../src/" + file, import.meta.url), "utf8");

test("personal lists show ten items and clamp the page when items expire or are removed", () => {
  let requested = 0;
  const module = { exports: {} };
  runInNewContext(ts.transpileModule(read("components/Pagination.tsx"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText, {
    module,
    exports: module.exports,
    require(name) {
      if (name === "react") return { useState: () => [requested, (value) => { requested = value; }] };
      if (name === "./quiet-ui") return { colors: {} };
      if (name === "react-native") return { StyleSheet: { create: (styles) => styles } };
      return {};
    },
  });
  const { usePagination } = module.exports;
  const rows = Array.from({ length: 24 }, (_, i) => i + 1);
  const first = usePagination(rows);
  assert.deepEqual(Array.from(first.items), rows.slice(0, 10));
  assert.equal(first.pages, 3);
  first.onPageChange(1);
  const second = usePagination(rows);
  assert.deepEqual(Array.from(second.items), rows.slice(10, 20));
  second.onPageChange(2);
  const last = usePagination(rows);
  assert.deepEqual(Array.from(last.items), rows.slice(20));
  const afterExpiry = usePagination(rows.slice(0, 19));
  assert.equal(afterExpiry.page, 1);
  assert.equal(usePagination(rows).page, 1);
  const gather = usePagination(rows, 5);
  assert.equal(gather.pages, 5);
  assert.deepEqual(Array.from(gather.items), rows.slice(5, 10));
  const charities = usePagination(rows, 6);
  assert.equal(charities.pages, 4);
  assert.deepEqual(Array.from(charities.items), rows.slice(6, 12));
});

test("Your people and My discussions paginate their lists", () => {
  const people = read("app/friends.tsx");
  assert.match(people, /friendsPage = usePagination\(accepted\)/);
  assert.match(people, /requestsPage = usePagination\(pending\)/);
  const discussionList = read("components/Discussions.tsx");
  assert.match(discussionList, /usePagination\(rows\)[\s\S]*?paging\.items\.map/);
  const groupList = read("components/PersonalGroups.tsx");
  assert.match(groupList, /usePagination\(rows\)[\s\S]*?paging\.items\.map/);
});

test("My discussions shows unread threads and leaves reply receipts to the thread itself", () => {
  const page = read("app/discussions.tsx");
  assert.match(page, /<Heading>\{tr\("My discussions"\)\}<\/Heading>/);
  assert.match(page, /useUnreadCounts\(\)\?\.people\.discussions/);
  assert.match(page, /<Discussions\s+focusTopic=\{focusTopic\}\s+unread=\{unread\}/);
  assert.match(page, /onOpen=\{\(topic\) => router\.push\(\{ pathname: "\/discussion", params: \{ topic \} \}\)\}/);

  const list = read("components/Discussions.tsx");
  assert.match(list, /priority = \(id: string\) => id === focusTopic \? 0 : \(unreadByTopic\.get\(id\) \?\? 0\) > 0 \? 1 : 2/);
  assert.match(list, /\.sort\(\(a, b\) => priority\(a\.id\) - priority\(b\.id\)\)[\s\S]*?usePagination\(rows\)/);
  assert.match(list, /<UnreadBadge language=\{lang\} count=\{item\.count\}/);
  assert.match(list, /<DiscussionReadReceipt topicId=\{topicId\} commentIds=\{commentIds\}/);
  const activity = read("components/ActivityNotices.tsx");
  assert.match(activity, /if \(item\.kind === "discussion_reply"\) \{\s*(?:\/\/[^\n]*\n\s*)?router\.push\(activityDestination\(item\)\);\s*return;\s*\}[\s\S]*?activity_mark_read/);
});

test("shared burdens and comfort offered are paginated independently at six per page", () => {
  const confession = read("app/(tabs)/confession.tsx");
  assert.match(confession, /const MINE_PAGE_SIZE = 6/);
  assert.match(confession, /sharedPagination = usePagination\(mineRows.filter\(\(entry\) => entry.kind === "confession"\), MINE_PAGE_SIZE\)/);
  assert.match(confession, /offeredPagination = usePagination\(mineRows.filter\(\(entry\) => entry.kind === "reply"\), MINE_PAGE_SIZE\)/);
  assert.match(confession, /pagination: sharedPagination[\s\S]*?pagination: offeredPagination[\s\S]*?<Pagination \{\.\.\.pagination\}/);
});

test("confession and comfort detail use compact context and retain the full message and audio", () => {
  const confession = read("app/(tabs)/confession.tsx");
  const start = confession.indexOf("const detailCard");
  const detail = confession.slice(start, confession.indexOf("  function remove", start));
  assert.match(detail, /<ActivityRow/);
  assert.match(detail, /<Text selectable style=\{s.detailText\}>\{x.body\}/);
  assert.match(detail, /x.hasAudio && <ConfessionAudio/);
  assert.match(confession, /\{detailCard\(detail\)\}/);
  assert.match(confession, /\{detailCard\(reply\)\}/);
});

test("Pay it forward includes local charities and country directories, six per page", () => {
  assert.doesNotMatch(read("components/AccountMenuContent.tsx"), /route="\/library"/);
  assert.match(read("app/giving.tsx"), /!review && \([\s\S]*?<Disclosure title=\{copy\(profile.language, "pNearYou"\)\}>\s*<NearYouOrganizations/);
  const organizations = read("components/NearYouOrganizations.tsx");
  assert.match(organizations, /localOrganizations\(profile\)/);
  assert.match(organizations, /countryDirectories\[country\]/);
  assert.match(organizations, /usePagination\(rows, 6\)[\s\S]*?paging\.items\.map/);
  assert.match(organizations, /c\("charitySearchQuery"\), locationParts\.join\(", "\)/);
  assert.match(organizations, /https:\/\/www\.google\.com\/search\?q=" \+ encodeURIComponent\(query\)/);
  assert.match(read("app/organizations.tsx"), /<NearYouOrganizations/);
});

test("local charity matches respect city, country and a supplied region", () => {
  const catalog = JSON.parse(read("generated/catalog.json"));
  const module = { exports: {} };
  runInNewContext(ts.transpileModule(read("lib/content.ts"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  }).outputText, {
    module,
    exports: module.exports,
    require: (name) => name === "../generated/catalog.json" ? catalog : {},
  });
  const { localOrganizations } = module.exports;
  const saoPaulo = { city: " Sao  Paulo ", region: "sp", country: "br" };
  assert.deepEqual(Array.from(localOrganizations(saoPaulo), ({ id }) => id), [
    "ondina", "velho-amigo", "sefras",
  ]);
  assert.deepEqual(Array.from(localOrganizations({
    city: "Rio de Janeiro", region: "", country: "BR",
  }), ({ id }) => id), ["sefras"]);
  assert.equal(localOrganizations({ ...saoPaulo, region: "RJ" }).length, 0);
  assert.equal(localOrganizations({ ...saoPaulo, country: "PT" }).length, 0);
});
