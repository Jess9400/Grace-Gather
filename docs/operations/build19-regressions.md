# Build 19 regression fixes — 3 December 2026

## Findings and changes

- **Audio confession and comfort:** no failed upload reached the function in
  the reported test window. Native `File.slice()` creates a Blob from a typed
  array; React Native's BlobManager throws for typed arrays. Pass the decrypted
  Expo File directly to Expo multipart encoding. The server already accepts
  M4A MIME aliases. Keep the encrypted draft on failures and clear only the
  temporary playback file. No consent, publication or moderation bypass.
- **Unanswered chat:** two live 502s reported `invalid_model_response`, field
  `support`. Retry generation once and validate again. Do not invent a missing
  safety flag, silently fabricate a reply, or consume two journal allowances.
  This backend fix is live as `llm-journey` v34, with read-back verification.
- **Retry placement:** retry belongs to the last unanswered user message.
  The empty composer no longer becomes a retry button. Retrying reuses the
  saved message and its ID; it does not append another user message. Refresh
  allowance status after both success and failure. Quota failures keep their
  upgrade/reset notice rather than an outage message.
- **Daily limits:** wording explicitly names guided journal entries or journal
  follow-up replies in all four languages. The saved conversation shows a
  live hours/minutes countdown and reset date when replies are exhausted.
  Free remains 1 guided entry + 1 reply daily. Pro remains 3 guided entries +
  3 replies TOTAL daily. Admin exemptions remain intentional.
- **Repetition:** hope, gratitude, joy, peace and answered-prayer themes gain
  verse paths drawn from already supplied, explained Scripture. New broad-theme
  entries consider recent invitations before reusing the same action. Safety,
  privacy, candle and financial constraints remain. Saved responses stay saved;
  this does not rewrite anyone's earlier journal. Different unmet needs can
  legitimately call for the same action; this is not random variation.
- **Widget:** reserve vertical space for the complete verse, let it wrap with
  layout priority, and size longer small-widget readings appropriately. All
  bundled readings are complete verses of at most 90 characters. Branding and
  deep link remain.
- **Chapter controls:** selected reference sits above the action row. Save and
  Highlight share the row and can wrap their own labels instead of pushing the
  second control underneath. Notebook design and its grid button are untouched.

## Verification

414 mobile tests passed, including Expo's installed multipart converter and
FormData patch with native File behavior (not a browser File). 17 targeted chat
backend/UI tests passed; the handler repair case verifies one allowance hold
and two separately rate-limited provider attempts. TypeScript, lint, Deno check
and Swift parsing passed. The deployed v34 entry point and new helper match
prepared source. No private journal text or recording was read for diagnosis.

Current read-only membership check correctly recognizes the Apple test account
as Pro. Failed model replies release their allowance. Sandbox membership can
expire/renew more quickly than production; use the actual status on Membership.

## Still needs a physical iPhone

Do not call this end-to-end native audio or widget verification complete based
on JavaScript tests or Swift parsing. No simulator or new build was started.

- Record and submit a 10-second and 1-minute confession, then a comfort reply;
  play them from the receiving account and confirm publication/review status.
- Add medium and small widgets in Portuguese and Russian; confirm the full
  verse stays inside both widgets and tapping opens the church.
- Use a regular Free account and a regular Pro account. Exhaust their independent
  pools, close the notice, see the saved-message retry/countdown, return after
  reset, and retry without a duplicate user message or double allowance charge.
- Check chapter Save/Highlight side by side at standard and larger text sizes.
- Write three distinct entries on a broad theme; compare verse/action relevance
  and check that older saved entries remain unchanged.
