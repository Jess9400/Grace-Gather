import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (file) => readFileSync(new URL("../" + file, import.meta.url), "utf8");

test("a new person writes first and gets a verse before any account", () => {
  const signIn = read("src/app/sign-in.tsx");
  assert.match(signIn, /return <Redirect href="\/first-write" \/>/);
  const layout = read("src/app/_layout.tsx");
  // Public, outside the sign-in guard.
  assert.ok(layout.indexOf('name="first-write"') < layout.indexOf("guard={signedIn}"));
  assert.match(layout, /<FirstEntryHandoff \/>/);
});

test("AI is only used after the person allows it on that screen, with the same wording", () => {
  const page = read("src/app/first-write.tsx");
  // The consent card uses the app's existing permission copy.
  for (const key of ["title", "benefit", "permissionSummary", "consent", "allowGuidance", "continueWithout"])
    assert.match(page, new RegExp(`aiCopy\\(lang, "${key}"\\)`), key);
  // Only "Allow" asks the server; "Continue without AI" and danger never do.
  assert.match(page, /onPress=\{\(\) => void finish\(true\)\}/);
  assert.match(page, /onPress=\{\(\) => void finish\(false\)\}/);
  assert.match(page, /request: useAI \? \(\) => requestFirstReply\(text, settings\) : undefined/);
  assert.match(page, /if \(needsSupport\(text\) \|\| unclearWriting\(text\)\) void finish\(false\);/);
  // Onboarding shows the switch already on, and the account consent is only
  // saved when onboarding is saved (saveProfile calls set_ai_journal_permission).
  const onboarding = read("src/app/onboarding.tsx");
  assert.match(onboarding, /if \(pending\.aiConsented\)\s*setP\(/);
});

test("the server holds replies before an account to tight limits", () => {
  const server = read("../supabase/functions/llm-journey/index.ts");
  assert.match(server, /\.test\(req\.url\)\) return firstReply\(req\)/);
  const first = server.slice(server.indexOf("async function firstReply"));
  // Consent version, safety and unclear writing are checked before any AI call.
  assert.ok(first.indexOf("journeyInput(payload)") < first.indexOf("reserve_first_reply"));
  assert.ok(first.indexOf("needsSupport(input.text)") < first.indexOf("reserve_first_reply"));
  assert.ok(first.indexOf("reserve_first_reply") < first.indexOf("entryReply("));
  // No follow-ups and no connected actions before an account; only hashes kept.
  assert.match(first, /entryReply\(input,\{supportsConnectedActions:false\}\)/);
  assert.match(first, /digest\(salt\+':network:'\+network\)/);
  assert.doesNotMatch(first, /mode==='conversation'/);
  const sql = read("../supabase/migrations/20261229120000_first_reply_before_sign_in.sql");
  assert.match(sql, /limits int\[\]:=array\[2,20,200,400\]/);
  assert.match(sql, /'global:'\|\|day/);
  assert.match(sql, /from public,anon,authenticated/);
  assert.match(sql, /to service_role/);
});

test("the page joins the journal after sign-in, then the Pro offer shows once", () => {
  const handoff = read("src/components/FirstEntryHandoff.tsx");
  assert.ok(handoff.indexOf("await saveEntry(pending.entry, true)") < handoff.indexOf("clearPendingFirstEntry()"));
  assert.match(handoff, /if \(takeProOffer\(\) && proBillingUIEnabled\(\)\) showUpgrade\("pro"\)/);
  const onboarding = read("src/app/onboarding.tsx");
  const finish = onboarding.slice(onboarding.indexOf("async function finish()"));
  assert.ok(finish.indexOf("offerProAfterFirstEntry()") < finish.indexOf("await saveProfile("));
});
