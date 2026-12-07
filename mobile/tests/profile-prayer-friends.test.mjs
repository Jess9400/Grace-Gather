import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = (file) => readFileSync(root + file, "utf8");

test("the account menu lists Your people before Pay it forward", () => {
  const menu = read("src/components/AccountMenuContent.tsx");
  assert.ok(menu.indexOf('"Your people"') > 0 && menu.indexOf('"Your people"') < menu.indexOf('"pay"'));
});

test("Pray for others never shows your own requests, and nobody reads 0 prayed", () => {
  const page = read("src/components/PrayerPage.tsx");
  assert.match(page, /requestRows = \(tab === "mine" \? data\?\.mine : data\?\.requests\.filter\(\(p\) => !p\.own\)\)/);
  assert.match(page, /usePagination\(mode === "requests" \? requestRows : \[\], 6\)/);
  assert.match(page, /requestPagination\.items\.map/);
  assert.match(page, /p\.count === 0\s*\?\s*tr\("Shared with the community\. We'll let you know when someone prays for you\."\)/);
  assert.match(page, /p\.count === 0\s*\?\s*tr\("Be the first to pray for this\."\)/);
  const copy = JSON.parse(read("src/lib/interface-translations.json"));
  for (const key of ["Shared with the community. We'll let you know when someone prays for you.", "1 person prayed for you", "Be the first to pray for this.", "1 person has prayed"])
    for (const language of ["pt", "es", "ru"]) assert.ok(copy[key]?.[language], `${language}: ${key}`);
});

test("a member who has not set up their directory can choose a username", () => {
  const page = read("src/app/friends.tsx");
  assert.match(page, /directoryKnown && !hasName && !invitation && !finding && \(/);
  assert.match(page, /title=\{c\("Choose your username"\)\}/);
});

test("praying for a request clears its notifications without Mark read", () => {
  const page = read("src/components/PrayerPage.tsx");
  // Tapping "I prayed for you" also marks that request's invitations read.
  assert.match(page, /onPress=\{\(\) => void pray\(p\.id\)\}/);
  assert.match(page, /if \(!\(await act\("pray", id\)\)\) return;\s*(?:track\("prayed_for_someone"\);\s*)?for \(const n of answered\(id\)\) await act\("read", n\.id\);/);
  // Invitations already prayed for clear themselves; "someone prayed for you" stays until read.
  assert.match(page, /!n\.is_read && n\.kind !== "prayed" && n\.request\?\.prayed && !cleared\.current\.has\(n\.id\)/);
  assert.match(read("src/components/HomeNotice.tsx"), /!\(value\.kind !== "prayed" && value\.request\?\.prayed\)/);
});
