# Next TestFlight build — 30 November 2026

## Build 18 crash follow-up — 2 December

- Jessica reports a crash after submitting a written journal and when opening
  Manage membership. The admin account does not reproduce it.
- The new remaining-allowance formatter uses `Intl.PluralRules`, which Hermes
  does not implement. Saved-entry and membership/paywall rendering both reach
  that formatter for regular accounts; admins return before that call.
- Replace the unsupported API with integer plural forms for English,
  Portuguese, Spanish and Russian. Membership management does not compute
  journal-limit copy. No entitlement, price or usage allowance changes.
- Apple's build-18 crash report confirms a native abort but does not identify
  the JavaScript line. A read-only check of the Free tester's journal timestamps
  and counts confirms entries were saved that day; no journal text was read.
  Treat this as evidence of a render failure after persistence, not proof that
  every attempted entry on every account was saved.
- Theology opens a closeable loading sheet during membership verification,
  then shows a spinner while remote study notes load. Closing while waiting
  prevents late content or a late paywall from reopening. Keep Pro gates intact.
- Regression checks deliberately remove or break `Intl.PluralRules`, exercise
  all supported languages and independent daily pools, and test pending,
  allowed, denied and cancelled Theology access.
- Validation: 365 mobile tests, TypeScript and Expo lint passed. These are
  automated regression checks, not proof of physical-iPhone execution.
- Before accepting the replacement iPhone build: use a regular Free account
  and a regular Pro account (not just an admin). Submit written entries, open
  the saved entry and its limit notice, and open Profile → Membership → Manage
  subscription. Check remaining counts and reset copy. Repeat Theology on a
  slower connection and close it before the request finishes.
- Build 18 remains affected until a new binary is installed. A Cloudflare or
  Supabase deployment alone cannot fix the installed build. No simulator or
  physical-iPhone runtime verification has been performed for this fix.

## Interface cleanup follow-up — 1 December

- Discover: publisher cards show a real opening excerpt and one title link;
  no repeated "Read deeper" action or attribution pretending to be a summary.
  Verify old cards after the backfill described in pending server steps.
- Story reading: paragraphs and source headings remain readable; the PDF
  cover title is not repeated above the story body. Sources remain accessible.
- Notifications: Settings opens separately from inbox categories. After v4
  deployment, test invitation/acceptance/comment wording with person + plan.
- Unburden: Share opens the composer directly with wood artwork retained.
  On iPhone, switch between writing and recording, preview audio, remove it,
  then return to text. Permission and sharing checks must still be present.
- Gathering creation: short title/description labels; limits appear for an
  invalid attempt. Topic suggestions, date/time and host speaking choices work.
- Study: Simple/Deeper reference lists start collapsed. Opening the footnote
  must expose full attribution and working source links.
- Preferences: change Community AI and another preference, leave without
  saving, and verify neither changed. Repeat and use Save changes; verify both
  persist. Privacy details remain readable under their disclosure.
- Navigation: labels stay below their icons on wide screens and phones;
  nothing spreads sideways across a tab.
- Cards: quiet outlines, compact secondary actions, readable text in both
  normal and large-text settings. Check recording/keyboard behavior on a
  physical phone; the browser cannot verify those native interactions.

This cleanup leaves payments, memberships, church animations and journal
editing behavior as they were. No new TestFlight build is started by it.

## Build 17 test findings (30 November)

- Daily Verse widget works after adding it through the iPhone Home Screen widget gallery (Jessica confirmed).
- Checkout is enabled in this TestFlight build, but Jessica sees no purchasable plans. Initially Apple's Paid Apps Agreement was **New**. Jessica subsequently completed the forms; Apple's Business page now shows the Paid Apps Agreement, bank account and tax forms **Active**. A later build-17 retry still showed purchases unavailable. Active status is not a certification of the accuracy of the submitted legal/tax facts.
- Verified the EAS preview App Store SDK key matches RevenueCat. A read-only RevenueCat offerings request for the selected tester returned HTTP 200, current offering `default`, and both real Apple product IDs in the monthly/annual packages. RevenueCat also records that tester connecting through the iOS SDK in app version 1.0.1. Apple subscription-group and product localizations exist in all four supported languages. These checks prove connectivity/configuration, not a successful on-device StoreKit product fetch or purchase.
- The exact iPhone failure is not yet established: build 17 swallows offering/eligibility errors. Apple agreement propagation can take up to 24 hours according to RevenueCat support; allow that window before spending another build solely for this issue. Subscription review screenshots are still missing and must be completed before paid submission; a missing screenshot alone is not proof of the TestFlight fetch failure. The workers.dev web card intentionally says memberships are being prepared while web billing is off.
- At 18:25–18:53 UTC, logs showed 8,211 badge requests across four authenticated accounts, mostly native iPhone requests; 504s and >100-second service waits occurred. By 18:54 UTC requests had recovered. Database reports healthy, with no blocked queries at inspection. Do not claim this proves the sole cause of the incident.
- Prepared a shared notification-count provider above navigation. Retained headers no longer start independent polls; checks do not overlap, abort after 12 seconds, pause in background and back off after failures. This requires a new native build to affect installed build 17; no over-the-air update is configured here.
- Prepared a retryable App Store plan-loading error and preserved prices when only trial eligibility fails. Unknown eligibility never promises a free trial.
- Keep public payments and membership enforcement off. No build, purchase or public release is triggered by this fix.

## Reading, sharing and recording follow-up

- PR #291 merged on 30 November after reconciling #287–#293. The single badge
  provider preserves the v3 friend-notification snapshot fallback. Its merge
  validation passed 331 mobile tests, TypeScript and lint.
- Daily and seven-day devotionals now use four readable stages with a clear
  active step. Shared-note comments expand on demand; note/plan management is
  tucked behind options. Sheet headings stay outside the scrolling content.
- Read with a friend keeps existing rooms even if friend lookup fails, offers
  a plan choice when empty, and supports inviting another partner into a
  separate room. Leaving requires confirmation. Notebook notes have a direct
  share control and an explicit accepted-partner selection.
- iOS friend-link sharing separates the URL from its message and does not count
  dismissing the share sheet as sharing. Journal text has no horizontal rules
  behind it; the existing iPhone editor and scrolling behavior are preserved.
- Confession audio mode replaces the empty text field with a recording panel,
  elapsed time and start/stop controls. No automatic transcription is implied.
- The live friend request/acceptance trigger and v3 snapshot passed a
  transaction-only test; the test was rolled back. A separate three-account
  test confirmed two partners can accept the same plan and a note shared with
  one remains hidden from the other. No test notification was sent to a phone.
- Physical follow-up: check native recording/preview/remove, long journal
  typing with keyboard open, sharing/cancelling from the iPhone share sheet,
  and receiving a new friend acceptance on another phone. Build 17 does not
  contain these changes or the recently merged v3 friend-notification UI.
- Follow-up validation: 335 mobile tests, TypeScript, Expo lint, both database
  friend-notification integration tests, and an iOS production bundle export
  passed. Browser checks covered the devotional stages, empty reading-room
  action and notebook share chooser. No new TestFlight build was started.

## Scope

### Design corrections after #294

- Restore the journal rules below each complete text line, with the same line
  height and scroll offset as the native editor. Font scaling is applied once
  to both the font and the ruled spacing; keep the existing keyboard viewport.
- Replace the devotional tile grid with a quiet progress line. Give Pray and
  Act prominent serif headings and keep their instructions in the main sheet.
- Add a visible Shared reading entry above the progress dashboard, accepted
  partner selectors for each plan, and Invite another person beside them.
  Notes/comments stay scoped to the chosen pair, including within a plan.
- Align price, billing period and offer rows on monthly/yearly cards. Put the
  savings badge below the price and stack cards on narrow/large-text screens.
  No price, trial, payment switch or membership allowance is changed.
- Validation: 335 mobile tests, TypeScript and Expo lint pass. Browser checked
  journal text against restored rules, devotional Pray, and the Shared reading
  entrance. Native scroll/font alignment and real checkout still need the next
  iPhone check; the prototype uses sample partners and sends no invitations.

Test the current app with payments and membership allowance enforcement OFF.

### Friends screen cleanup — 1 December

- One search field beside Share my friend link; the magnifying glass is inside
  the field and both tapping it and the keyboard Search action submit a query.
- My Friends contains accepted friends and opens their private chats. Friend
  Requests contains incoming and outgoing requests with the existing controls.
- A sent request leaves search results and appears once under Friend Requests;
  accepting moves the person into My Friends. No duplicate sent-request toast.
- Public-name/findability settings remain available from Friend search settings.
  No migration, function deployment or notification behavior changes.
- Browser checked search and both lists without sending/cancelling a request.
  Check narrow iPhone layout and incoming accept/decline on the next build.
Do not treat this build as a ready-to-sell subscription release. Jessica
authorized TestFlight-only checkout testing after the readiness check.

Use the explicit `testflight-payments` build/submit profile for that test. It
inherits the existing TestFlight identity and signing configuration and enables
checkout only in that binary. Normal TestFlight, production and web defaults
are unchanged. Do not submit this test build to public App Review automatically.
Server-wide membership enforcement stays off, so allowance counts and store
entitlements can be inspected, but live quota rejection is not yet exercised.

## Verified before building

- Latest functional main includes #274–#284: seasonal art/readings, Bible text
  sizes, widget instructions, Pro card and Continue free, journal Home fix,
  annual introductory-price display and staff AI-budget alerts.
- No new functional PR is waiting to merge. #227 is an older version-number PR;
  it is not included automatically. Keep #118 and older proposals deferred.
- TestFlight configuration preflight and fresh iOS JavaScript/asset export pass
  (101 assets; this is not a signed binary or physical-device test).
- All 310 mobile tests, TypeScript and ESLint pass. Two separate AI-budget
  database tests pass. This does not claim the repository-wide suite is green:
  #279 reports existing landing/native database-fixture failures separately.
- Cloudflare app, landing and Pages production checks passed for #284.
- Preview build environment has public Supabase settings, the RevenueCat Apple
  SDK key and EXPO_PUBLIC_PRO_BILLING_ENABLED=false. Analytics uses the embedded
  public PostHog EU project fallback when no environment override is supplied.
- App and DailyVerse signing profiles both contain
  group.com.graceandgather.ios.dailyverse.
- Live AI-budget alert functions, private permissions and minute-by-minute
  moderator sender verified. 350/500 thresholds and duplicate suppression
  passed rollback-only live checks without sending a test push. One eligible
  moderator phone is currently registered. Backend enforcement remains false.
- Public privacy URL currently listed with Apple is reachable and redirects to
  https://www.graceandgather.online/privacy. It describes journal/account storage,
  AI processing/retention, RevenueCat and PostHog.

## Privacy cleanup in this audit

- Removed duplicate analytics paragraphs in Portuguese, Spanish and Russian;
  keep one accurate paragraph per language explaining pseudonymous account-linked
  analytics, including tradition/language, and the Profile opt-out.
- Regenerated app/public/landing policy copies from the same source.
- Filled the previously empty privacyPolicyUrl in release/readiness.json.
  Other legal/device review flags are not automatically ticked: several are old
  release gates that still require current evidence, not build-configuration errors.
- Updated and published the App Store privacy label on 30 November 2026:
  Product Interaction, User ID, Device ID and Sensitive Info now include Analytics.
  Verified the product-page preview classifies them as linked to identity, with
  no advertising/tracking use. Existing functionality/personalization purposes
  were preserved.
- Purchase History added and published on 30 November 2026 at Jessica's request:
  App Functionality and Analytics, linked to identity, no tracking. Verified
  Purchases appears in the product-page preview under Data Linked to You.
- Rechecked current GitHub main: #285 is the latest merge and its Cloudflare
  checks passed. Live gathering-token v13, llm-journey v29, bible-study v8,
  membership-sync v2 and revenuecat-webhook v2 are ACTIVE. Server enforcement
  remains false; moderator sending and reply-cache cleanup cron jobs are active.

## Test on iPhone after installing

- [ ] Confirm the new build number in TestFlight before testing.
- [ ] Existing session stays signed in; fresh account can finish onboarding.
- [ ] Walk → matching doors → interior transitions smoothly on a fresh account;
      returning user sees the expected entrance. Test all three traditions.
- [ ] Journal: write a long entry with the keyboard open; scroll to the caret,
      submit, receive a verse/action, send a follow-up and use the header Home.
      Reopen the saved entry on a second signed-in device.
- [ ] Pro card: optional/free wording and Continue free are visible; closing
      does not subscribe. No purchase prompt or allowance enforcement while off.
- [ ] Bible Aa cycles through all sizes; verse and chapter use the chosen size.
- [ ] Add Daily verse widget, verify verse/language, tap it to open the church.
- [ ] December artwork, Advent/Orthodox content and evening reminders follow
      local day/language. Check large text and reduced-motion settings.
- [ ] Confession audio/text submission, comfort, thanks, moderation and notification
      links work on two accounts. Test on-device alerts on each moderator phone.
- [ ] Gathering reservation/create/join, immediate two-way audio, mute permissions,
      scheduled ending, avatar and replies work with two phones.
- [ ] Analytics opt-out works for app events. Do not use private writing as test
      analytics data. Confirm EU event delivery with sample non-private activity.
- [ ] Privacy/support links, permission choices, account deletion and journal export
      remain reachable and accurate.

## Before paid launch / submission with subscriptions

- [ ] Use the actual final paywall screenshot as the review screenshot for both
      Apple products (currently MISSING_METADATA). Localizations and review notes
      are saved. First subscriptions must be submitted with the app update.
- [x] Connected both Apple status notification URLs to RevenueCat using V2 on
      30 November. Apple test-notification results report SUCCESS for production
      and sandbox; RevenueCat displays the receipt time. This is a connection
      test, not a purchase/renewal test.
- [ ] Complete sandbox purchases, restore, cancellation, expiry/refund, account
      switch and two-device checks; current verified setup is not a purchase test.
- [ ] Ensure server-side RevenueCat → PostHog events respect the analytics opt-out;
      the app SDK opt-out alone does not prove this. Use separate sandbox analytics.
      Direct forwarding was disabled on 2 December; purchases/webhooks remain active.
      Keep it disabled until forwarding can honour account-level consent.
- [ ] Apple saved the annual discount campaign with trial stacking in all 169
      enabled storefronts; code generation is blocked until the subscription is
      approved. No redeemable code exists. Do not advertise redemption as live.
- [ ] Verify discounted annual offer redemption and regular renewal terms after
      approval; never promise a code discount on the ordinary Subscribe route.
- [x] Publish and verify the current Apple analytics privacy purposes.
- [x] Add, publish and verify Purchase History with linked functionality/analytics use.
- [ ] Recheck Small Business approval/effective date; do not assume the 15% fee.
- [ ] Enable client billing and server quotas only with Jessica's launch approval
      after the approved version and tested purchases are available.

## TestFlight purchase test

- General sandbox entitlement acceptance remains disabled. The backend setting
  `PRO_SANDBOX_TEST_USER_IDS` permits only the two selected regular-member accounts
  to receive Pro from verified sandbox purchases. Test account identifiers stay
  out of Git. Clearing the setting revokes future sandbox verification.
- Sign in using the selected Apple account, open Profile → Membership and choose
  a plan. Complete only the TestFlight sandbox purchase, then verify Membership
  shows Pro, restore on a second device and test cancellation/expiry. Keep the
  live App Store installation separate from the test.
- After installing, capture the real upgrade card and attach it to both Apple
  subscription review records. They currently have descriptions/review notes
  in all four languages but no review screenshots.
- Test both plans; a repeat test purchase may not be trial eligible. Inspect the
  Apple purchase sheet for current trial and renewal terms. The annual offer-code
  campaign still cannot issue codes until Apple approves the subscription.
- Record actual purchase/webhook/restore results before considering billing live.

### Scoped Free/Pro limit testing — ready on 2 December

The live backend now enforces limits only for the two accounts Jessica selected
in chat. Enrolment expires on 16 December 2026. The Free account has no purchase;
the Pro account retains its verified sandbox subscription. No fabricated paid
entitlement or forced downgrade is used. Global enforcement remains off.

Use **testflight-payments**, not the plain testflight profile, for the next build:
it includes the client billing/gate flag. Older builds may exercise server limits
but will not contain the latest feedback and reset wording from #315.

- [ ] Free account: receive one journal response and one follow-up. A second
  guided entry or follow-up opens the matching reset-or-upgrade sheet. Close it
  and confirm saved entries remain readable.
- [ ] Free account: browse Pro, then tap a protected tool, including a direct
  Theology link. Confirm checkout appears before protected content runs.
- [ ] Pro account: use three guided entries and three follow-ups **total** in a
  day. The fourth of either shows a reset time without another upgrade pitch.
- [ ] Ask AI: the Pro allowance is 60 per calendar month. The server boundary
  was verified transactionally without making 60 paid AI calls; verify the
  remaining-count and exhaustion UI during the phone test.
- [ ] Check local-midnight daily reset, first-of-month study reset and a failed
  response not consuming an allowance. Synthetic server checks already pass;
  actual device layout/wording still needs TestFlight.
- [ ] After Free tests, make a TestFlight sandbox purchase on that account;
  verify Pro unlocks, restore, expiry, account switching and no access leak.
  Do not upgrade the Free tester before finishing the Free-only checks.
- [ ] Confirm an ordinary non-enrolled account stays unaffected and admins
  remain exempt. Never enable the global switch to run these tests.

Operator controls: `private.pro_test_accounts` is not client-readable or writable.
Its `expires_at` controls the cohort; removing an enrolment restores the ordinary
pre-launch behaviour without changing purchases. When public rollout is approved,
the existing global switch still applies to everyone. Test account enrolment does
not grant sandbox access by itself: keep the separate sandbox-verification list
aligned if testers change. Never add emails, user IDs, receipts or keys to Git.
- This preparation passed all 313 mobile tests, TypeScript, ESLint, inherited
  EAS build/submit profile validation and both app/widget signing-profile checks.
  Expo reports two free iOS builds remaining in the cycle ending 1 December.
- Deployed `membership-sync` and `revenuecat-webhook` v4 with the sandbox tester
  restriction. RevenueCat's authenticated TEST event received HTTP 200 from the
  Supabase webhook. Server-wide enforcement was rechecked false. Four membership
  database regression tests also passed. Actual purchase/restore still needs the
  tester's device.


## Friends, reading invitations and daily-verse widget — 1 December

- [x] One top friend search beside Share my friend link, with the search control
  inside the field; separate My Friends and Friend Requests lists.
- [x] Notifications has a Friend requests filter, including received requests and
  acceptance updates. Opening a request selects the pending-request list.
- [x] Read together restored beside My study notebook with matching row typography.
  Shared reading and invitations live inside it; the selected reading screen no
  longer fetches or displays shared notes/comment editors.
- [x] Notebook share opens a recipient chooser directly, then the shared copy's
  private comments. Only accepted reading partners are offered; plan notes stay
  with partners on the matching plan. Shared rows name the reading partner.
- [x] Shared-note comment notifications open the notebook's shared notes for that
  reading pair, rather than the invitation screen.
- [x] Daily-verse widget redesigned with a candlelit gradient, subtle sanctuary
  arches, serif verse, clearer reference/footer; existing daily timeline,
  preferred Bible, offline verses and church tap destination preserved.
- [x] Local browser checked Read together, selected reading, direct notebook
  sharing chooser and Friend requests filter without sending any real invitations
  or notes. App tests (335), friend-notification SQL tests (2), TypeScript, lint
  and iPhone SDK widget type-check passed. No simulator or new build was used.
- [x] Live database checked: friend notice and push triggers enabled. There were
  no pending friendships at inspection; existing request/acceptance notices were
  already read. No migration/function deploy is required by this UI change.
- [ ] On the next iPhone build: send a fresh friend request between two regular
  accounts. Verify the bell, Friend requests filter, correct destination and an
  actual iPhone banner with phone-alert permission enabled. Database queue tests
  do not establish APNs delivery.
- [ ] On the next iPhone build: inspect both widget sizes, long verse wrapping,
  larger text, midnight refresh and tap-to-church.
- [ ] Read the same plan with two accepted partners. Share from the notebook to
  each pair, check comments and notification destination, and confirm one pair
  cannot read the other's notes. Pending invitations must not permit sharing.

## Membership card and gate recheck — 1 December

- [x] Larger gold Membership links (16 pt, at least 44 pt touch targets) and more
  readable renewal/legal text; Manage subscription continues to open Apple's
  subscription controls.
- [x] Upgrade prompts no longer show Restore purchases. Profile → Membership
  keeps it inside Help with an existing purchase; restoring remains distinct
  from cancellation and does not start another subscription.
- [x] Pro benefits explicitly include theology, historical background and cultural
  context with sources, in English, Portuguese, Spanish and Russian.
- [x] The chosen regular-member TestFlight account has a verified Pro entitlement
  in the live database. Global `pro_rollout.enforced` remained false on inspection;
  this task did not activate live gates or quotas.
- [x] All 335 mobile tests and five database membership tests pass, including
  free/expired write and Ask AI rejection, verified Pro/admin access, and open
  access when rollout is off. TypeScript and lint pass.
- [ ] Before enabling restrictions: test a regular free account with enforcement
  enabled in the test environment. Enter Pro, dismiss the offer, browse previews,
  and tap devotionals, reading plans, word tools, maps/context and Ask AI; each
  protected action should reopen the closeable offer. Public discussions remain
  free, and existing saved writing remains readable.
- [ ] Complete TestFlight checkout from a blocked action, return to that tool,
  verify access and confirm Profile → Membership shows Pro and Manage subscription.
  Test restore from purchase help, then expiry/cancellation and a different app
  account without an entitlement. Cancelling in Apple should retain access until
  its actual expiry; app sign-out must not cancel the Apple subscription.


### Read together: group invitations and visible shared conversations

- From Read together, Invite someone asks for the plan and then the friends immediately; it never takes you through Start this plan or a second Read together button.
- Invite two friends to one group. Both must accept; pending invitees cannot read group notes. Check the accepted/pending member list and invitations on each account.
- Shared reading and Shared notes are both visible inside Read together. Private notebook notes appear only after explicit sharing to the named group. Open a shared note's Comments and reply from all three accounts.
- Share a note from the notebook to a group; confirm the selected group's accepted members are clearly identified. Other private notes and existing one-to-one reading conversations stay separate.
- From the author's note options, turn it into a public discussion draft; verify private comments are absent and do not publish test content.
- Leave the group and confirm access is revoked. If its creator leaves, confirm the warning explains that the group closes for everyone. The original private notebook notes remain.
- Confirm invitation/acceptance/comment notices and actual iPhone push delivery. Database tests verify eligibility, not a physical notification banner.

## Reading-plan grouping and notebook scope — 1 December

- Read Together lists each plan once, with participants beneath it, including
  pending participants. Opening a plan preserves its accepted groups and older
  private conversations; existing one-to-one notes are not silently disclosed
  to other readers. Further invitations reuse the owner's accepted group for
  that plan. When starting a new group from older private readings, accepted
  friends are preselected; sending and each recipient's acceptance remain explicit.
- My study notebook contains All, Personal study, Devotionals and Reading plans.
  It lists only the account's original notes. Shared notes and comments live
  in Read Together; sharing a notebook note opens the selected reading's Shared
  notes view. Existing shared-comment notification links open that view too.
- TypeScript, Expo lint and 341 mobile tests pass. Signed-in browser checks
  confirm Ruth appears once with Taya and Jay, pending invitations remain visible,
  the notebook has no Shared notes tab, and its share audience chooser still works.
  No real invitation, note sharing or comment was submitted during browser checks.
- No database migration or Edge Function deployment is needed for this change.
- Next TestFlight: verify sharing into one accepted group, comments from two other
  members, a shared-comment notification opening Read Together, and continued
  isolation of older private conversations. No new native build was created here.

## Notification time, shared-note alerts and visible Profile tools

- Notifications show their local date/time. Grouped updates use the newest
  timestamp while preserving the exact unread IDs to clear.
- A newly shared note alerts each accepted group member except the author;
  legacy accepted pairs work too. Pending, blocked, revoked and suspended
  readers cannot see the note alert. Editing an existing shared copy does not
  generate duplicates. Unsharing revokes both inbox and pending push eligibility.
- Shared-note alerts use the existing discreet phone-alert queue, with no note
  content in the payload. On a physical iPhone, verify delivery then opening
  Read Together → Shared notes. No historical-share notification backfill.
- Profile has compact Phone alerts, Journal backup & export and Restore links.
  Rating, widget instructions and evening-reminder information are visible on
  the website as well. iPhone settings remain device-only, clearly identified.
- Phone alerts has an explicit on/off status; denied permission offers iPhone
  Settings. Returning from Settings refreshes the status. No permission prompt
  is triggered merely by opening the page.
- Study tools has space above its card and shares the list's icon/text alignment.

## Journal allowance notices and returning to saved conversations — 2 December

- Jessica confirmed that the Free/Pro gates worked in the controlled test.
  Allowances remain Free: one guided entry and one follow-up per day; Pro:
  three guided entries and three follow-ups total per day across all entries.
- Pro daily notices show the two remaining counts independently. With two or
  one entries left and no follow-ups, offer Write another entry; with no entries
  but replies left, offer Open a saved entry. Only when both counts are zero
  should the final daily notice appear. Verify the local reset date/time.
- Free members retain their existing reset-time notice and the choice to come
  back after reset or upgrade. Ask AI's monthly limit remains separate.
- Open a saved entry with previous messages: Continue this conversation keeps
  its messages and context. While replies are exhausted, show when they return.
  Reopen the entry the next day or foreground the app after local midnight;
  allowance should refresh without sending a message automatically.
- Leave Home for free Bible Study before its delayed introductory offer
  finishes loading: no offer should appear over the reader. Pro entry points
  and protected tools retain their closeable upgrade card.
- Validation: 360 mobile tests, TypeScript, Expo lint and web export pass.
  Rendered the actual notice component at phone-card widths and inspected the
  two-entry, one-entry and both-exhausted states. This does not replace the
  next physical iPhone check. No backend or allowance-rule change is required;
  no new native build was started.
