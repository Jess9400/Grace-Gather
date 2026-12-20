import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = (file) => readFileSync(root + file, "utf8");
const require = createRequire(import.meta.url);
const ts = require("../node_modules/typescript");
const module = { exports: {} };
runInNewContext(
  ts.transpileModule(read("src/lib/analytics.ts"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
  {
    module, exports: module.exports, process: { env: {} }, globalThis: {},
    require: (id) => (id === "react-native" ? { Platform: { OS: "ios" } } : { default: function PostHog() {} }),
  },
);
const { withoutAddresses } = module.exports;

test("private link tokens in the opening address never leave the phone", () => {
  const opened = withoutAddresses({
    event: "Application Opened",
    properties: { url: "awaychurch://gathering/abc?speaker=SECRET", $current_url: "https://x/friends?invite=SECRET", $app_version: "1.0.1" },
    $set_once: { $initial_current_url: "https://x/?invite=SECRET", $initial_os: "iOS" },
  });
  assert.doesNotMatch(JSON.stringify(opened), /SECRET/);
  assert.equal(opened.event, "Application Opened");
  assert.equal(opened.properties.$app_version, "1.0.1");
  assert.equal(opened.$set_once.$initial_os, "iOS");
  // Nothing is added to an event that had no such fields.
  assert.deepEqual(JSON.parse(JSON.stringify(withoutAddresses({ event: "candle_lit" }))), { event: "candle_lit" });
  assert.match(read("src/lib/analytics.ts"), /before_send: withoutAddresses/);
});

test("the way in and the way to Pro are counted, with fixed details only", () => {
  const signIn = read("src/app/sign-in.tsx");
  // Counted when someone signed out sees sign-in, not when a new person is sent on to the walk first.
  assert.match(signIn, /if \(signedIn === false && introSeen !== null && \(Platform\.OS === "web" \|\| returning \|\| introSeen \|\| router\.canGoBack\(\)\)\)\s*track\("sign_in_viewed"\)/);
  assert.match(signIn, /track\("signed_in"\)/);
  const diary = read("src/components/DiaryPage.tsx");
  assert.match(diary, /track\("journal_entry_saved", \{[^}]*first \}\)/);
  // Which small step was opened could say how someone feels: never sent.
  assert.match(read("src/app/entry/[id].tsx"), /track\("small_step_opened"\);/);
  const paywall = read("src/components/ProPaywall.tsx");
  for (const event of ["paywall_viewed", "purchase_started", "purchase_completed", "purchase_failed", "restore_completed"])
    assert.match(paywall, new RegExp(event), event);
  // Only the plan's length: never a price.
  assert.match(paywall, /const plan = selected\?\.kind \?\? "unknown";/);
  assert.doesNotMatch(paywall, /track\([^)]*price/);
  // No crisis or support flag is ever sent with the journal event.
  assert.doesNotMatch(diary, /track\("journal_entry_saved", \{[^}]*(safety|support)/);
});
