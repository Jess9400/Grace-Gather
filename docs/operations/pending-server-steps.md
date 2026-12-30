# Pending server steps

## Founding membership (January candidate, sales disabled)

- [x] Deployed founding-checkout and founding-webhook v1 on 29 December 2026. Both status and checkout returned HTTP 200 with status closed and no URL. The webhook returned HTTP 503 while unconfigured. No founding secrets or founding orders table were present. The SQL tests passed in an isolated local cluster. No production subscription functions were modified.
- [x] Applied 20261229120000_founding_members.sql on 29 December after an isolated database test and a single-migration dry run. Verified no differences in existing Pro access and zero orders. Prepared a one-time USD 79.99 product in the business sandbox only.
- [ ] Follow the [staging and Apple review checklist](founding-members.md) before any rollout. Keep both checkout switches off until separately authorized. No build was started by this change.

## Shared discussion links (17 December 2026)

- [x] Applied `20261220111707_shared_discussion.sql` and deployed `translate-discussion` v1 on 20 December. Verified anonymous read-only RPC access and rejection of private-message sources. Anyone with a thread ID can read reviewed, approved posts and replies, including existing ones. Names and account IDs are omitted. No changes to member writes or private groups.
- [ ] Build `mobile` with the production public Supabase URL and publishable key using `npm run build:web`. Deploy with `mobile/wrangler.jsonc` so the Worker and assets ship together. Publish the landing page and include the updated posting notices in the next native release.
- [ ] Share a reviewed test thread on Facebook and verify the card opens that thread in a signed-out browser. Check automatically loaded comments and translations, sign in and post a reply, then check that removing the post hides the public thread on reload.

## Personal gathering history

- [x] Applied `20261205222629_personal_gathering_history.sql` and deployed
  `gathering-token` v16 to production on 5 December 2026. Supabase recorded
  the migration as `20261205224925`. Verified RLS on both history tables,
  service-only attendance writes, authenticated history access, and HTTP 401
  for signed-out attendance requests.
- [ ] Join and finish a test live session and verify it appears in My activity
  for the attendee. Verify a member who only reserved is excluded. End a test
  chat group and check that its history entry survives the scheduled message
  cleanup. Past sessions without attendance records and previously deleted
  groups cannot be backfilled from reservations.

## Private thank-you notes for comfort

- [x] Applied `20261205213143_confession_thank_you_notes.sql` and deployed
  the `confessions` Edge Function (v17) to production on 5 December 2026.
  Supabase recorded the migration as `20261205214417`. Verified RLS on the
  notes table, service-only RPC access, and HTTP 401 for signed-out requests.
- [ ] With two test accounts, verify heart-only delivery and approved note
  delivery. Confirm the notification opens the reply with the heart animation
  and that the note text appears only in the recipient's reply detail.
- [x] Verified in production on 20 December 2026 — `20261207181144_screen_private_comfort_notes.sql`.
- [ ] Test automatic approval with
  community AI consent and staff review without it. Notes already waiting
  remain in the Confessions review queue.

## My activity

- [x] Applied `20261205204534_my_community_activity.sql` to production on
  5 December 2026. Supabase recorded it as `20261205210434`.
  A rolled-back test verified account isolation for Likes and Saved, hid
  unpublished and blocked content, and confirmed authenticated access.
  No Edge Function deployment was needed.

## Chat group discovery in Gatherings

- [x] Applied `20261205191422_gatherings_group_directory.sql` to
  production on 5 December 2026. Supabase recorded it as `20261205194015`.
  A rolled-back test verified live availability, private room access, and
  explicit upcoming and live joins. No Edge Function deployment was needed.
- [ ] Verify both Gathering filters with signed-in accounts. Confirm that
  choosing an upcoming group joins the waiting list and that a live group
  with space opens after joining. Check that existing session reservations
  still open from the calendar.

## Profile names and username lookup

- [x] Applied `20261205173736_canonical_friend_profile_names.sql` to
  production on 5 December 2026. Supabase recorded it as `20261205184146`.
  Verified existing directory names match Profile. A rolled-back test passed
  for username lookup, friend links, and private thank-you routing. No Edge
  Function deployment was needed.

## Friend chat alerts and incoming requests

- [x] Applied `20261205170422_friend_chat_and_request_notifications.sql` to
  production on 5 December 2026. Supabase recorded it as `20261205172102`.
  A rolled-back test verified incoming-request counts, acceptance notices,
  private-chat alert routing and unread clearing. No Edge Function deployment
  was needed.
- [ ] With a signed-in device opted into phone alerts, verify receipt and
  opening of a private message. Verify general Notifications retains friend
  acceptances and Your people shows incoming requests.

## Discussion likes and saves

- [x] Applied `20261205152831_discussion_likes_and_saves.sql` to production on
  5 December 2026. Supabase recorded it as `20261205154823`. A rolled-back
  test verified private bookmarks and independent likes. No Edge Function
  deployment was needed.
- [ ] In the app, like a discussion from Discover and confirm the count in its
  thread. Save it and verify it appears in My discussions on the same account,
  then remove the bookmark. Open its shared link while signed out and verify
  sign-in returns to the discussion.

## Older discussion comments

- [x] Applied `20261205151037_older_discussion_comments.sql` in production.
  Supabase recorded version `20261207134904`. Authenticated members can call
  the older-comments RPC and signed-out visitors cannot. The discussion's
  existing visibility rules apply.
- [ ] Open an older discussion page on a signed-in test device.

## Your people unread badges and group message review

- [x] On 5 December 2026, Codex deployed `community-moderate` v14 and applied
  `20261205140610_people_activity_and_group_moderation.sql` to production from
  merged PR #356. The five deployed files match the merged source and JWT
  verification remains off at the gateway, with authentication checked by the
  function. Verified private receipts, RLS, signed-in badge access, service-only
  automatic publication and the pending default for new group messages.
- [x] Production rollback test with synthetic members and moderators confirmed
  author-only pending messages, one shared moderation decision, and independent
  unread counts and receipts for group messages and discussion comments.
- [ ] Verify with two member accounts and two moderators. Check that the
  author sees their held message while other members cannot read it or receive
  an unread badge. Approve it once, verify the other moderator's queue updates,
  then open the group to clear just that unread count. Also test a friend
  message and an approved public comment. Their badges belong to Your people.
- [x] Verified in production on 20 December 2026 — `20261207181029_restore_automatic_group_screening.sql`.
- [ ] Verify a consented new message can be
  approved automatically and a held message still reaches the staff queue.

## Explicit Christian study-reference fallback (4 December 2026)

No migration or Edge Function deployment is needed. When a Catholic or
Orthodox reader has no existing study for a passage, matching shared study
references are offered behind “View Christian study references.” The notice
identifies them as other Christian sources; opening it never changes the
reader's Bible or tradition. Existing source matching, chapter/book scope,
attribution, English-language fallback and Pro checks remain in place.
Unmatched or unavailable references are never advertised as available.

- [x] Automated availability checks in all four languages; existing passage
  alignment and Pro-access regressions pass. Typecheck and lint pass.
- [ ] On the next app build, open an Orthodox New Testament passage with
  shared notes and no curated study: the offer is collapsed initially;
  opening it shows the reference and its sources. Check the same flow for
  a Catholic passage with verified correspondence. Existing studies remain
  visible, and unavailable/unmatched sources show no false offer.

## Discussions translated out of the reader's own language (4 Dec 2026)

An English reader saw their own English discussion in Spanish. The
translation function now names the language to the AI ("English", not the
code "en"), skips text already in the reader's language, and refuses a reply
that is clearly in another language. The app needs no new build for this.

- [x] Deployed `translate-conversation` v8 and verified the deployed handler
  skips text already written in the reader's language.

- [ ] Check: with the app in English, open Discover → Discussions and a
  discussion written in English. It stays in English, with no "See original".
  A discussion written in another language is still translated.

## Build 19 journal reply recovery (3 Dec 2026)

- [x] Deployed `llm-journey` v34 on 3 Dec 2026. A malformed required
  safety/reply envelope now gets one fresh provider attempt, under the same
  journal allowance hold. A missing safety field is never assumed false.
  Both attempts must pass the existing validation; an unrecoverable failure
  releases the journal allowance. Each provider attempt retains the service
  rate limit. Read-back confirmed both changed files match the prepared source.
- [x] Public usage enforcement remains OFF. Controlled test accounts and
  administrator exemptions are unchanged. No schema or consent changes.
- [ ] iPhone: retry the existing unanswered message in build 19. The retry
  control moves beside that message in the next app build; native recording
  upload and widget text layout fixes also require the next binary.

## Human moderation decisions (3 Dec 2026)

- [x] Applied `20261203093403_moderation_human_decision.sql` on 3 Dec 2026.
  The six-hour check was reopening an unchanged confession after a human
  approval, and that approval scheduled another check. Human decisions now
  settle that job and invalidate its lease; authenticated staff review RPCs
  use the same rule for other content. New member reports remain reviewable.
- [x] Verified the deployed trigger, private-only helper grants and consistent
  content-before-job lock order in both recheck finishers. Two moderator
  identities return identical live queue counts. No private content was read
  or auto-approved during the audit. An item already reopened by the old
  worker remains pending until a moderator reviews it again.
- [x] Disposable PostgreSQL regression: automatic approval still queues a
  check; human review clears its priority and unsent alerts; an old worker
  cannot undo the decision; a new report remains pending; another moderator
  sees the same status. Reproduce in an empty LOCAL database with
  `node mobile/scripts/moderation-regression.mjs | psql <local-connection> -v ON_ERROR_STOP=1`.
- [x] Compared all deployed source files for `bible-study` v11,
  `llm-journey` v32 and `confessions` v16 with this checkout: all match.
  Live controlled Free/Pro access checks pass. Public enforcement remains OFF;
  the two scoped test accounts remain enabled. No Edge Function redeploy needed.
- [ ] Two-account iPhone check: approve once, foreground the other moderator's
  app and verify the item disappears. A previously delivered iPhone alert
  is history; opening it checks the current queue. New app code refreshes
  the moderator inbox every 10 seconds while visible and on foreground.

Server changes merged into `main` that are not live until someone applies them.
Supabase does not deploy from GitHub automatically: migrations and edge
functions are applied by hand. When a step is done, tick it and add the date
and who did it. Remove an item once it is done and verified.

## Stand-in Bibles for traditions without one (3 Dec 2026)

Portuguese and Spanish Orthodox readers now get the Catholic Figueiredo and
Torres Amat Bibles, and Russian Catholic readers get the Synodal Bible, each
with a note saying so. The app works with this on its own, but the server
still rejects these combinations until the two functions that read the Bible
list are redeployed.

- [x] Deployed `bible-study` (version 12) and `llm-journey` (version 33) on
  3 Dec 2026 by Claude Code at the owner's request, from `main` at commit
  15d481c. Both are ACTIVE with JWT verification still off. No database
  migration was needed.

  ```bash
  npx supabase functions deploy bible-study --no-verify-jwt --project-ref <project-ref>
  npx supabase functions deploy llm-journey --no-verify-jwt --project-ref <project-ref>
  ```

- [ ] Check: with Orthodox + Portuguese, Ask AI on the Study tab answers
  instead of failing, and a journal reply includes a Figueiredo verse.

## Shared-note alerts (new follow-up)

- [x] Applied `20261201164019_shared_note_activity.sql` on 1 Dec 2026 by Codex
  at Jessica's request. No Edge Function deployment is required. Verified both
  insert-only sharing triggers, private function grants and the existing push
  visibility recheck for accepted groups and older private pairs. Security
  advisors are unchanged from the pre-deployment baseline.
- [ ] Check a new explicit note share with consenting accounts. No past shares
  are backfilled and no private note text enters the notification payload.
- Local isolated checks cover recipient filtering, duplicate suppression on
  updates, unsharing, leaving, blocks, older pair rooms and private-text exclusion.

## Interface polish — notification context and publisher excerpts (1 Dec 2026)

Deployed on 1 Dec 2026 by Codex at Jessica's request after merging #305.

- [x] Applied `20261201133826_activity_notice_context.sql` to Grace & Gather.
  The v4 snapshot adds the public actor name, plan and event to authorized
  reading activity. Older clients retain v3; confession responders stay anonymous.
- [x] Deployed `daily-stories` v8 and `story-reader` v9, retaining their existing
  JWT configuration. The follow-up cover parser preserves opening paragraphs
  when PDFs put metadata and narrative on the same line.
- [x] Filled all 22 existing English publisher cards with short quotations
  extracted from their actual source PDFs. Used the service-only
  `story_set_excerpt` function; real summaries and other language fields were
  preserved. Verified zero eligible cards remain without excerpts.
- [x] Checked production Discover and a complete publisher story in the browser;
  excerpts, paragraphs and collapsed Sources are present. Reading notices show
  the person, plan and acceptance event.
- [x] Ran rollback-only checks for two existing notification recipients: v3/v4
  unread counts and item counts agree; confession replies contain no name.
  No notifications were sent or marked read during these checks.
- [ ] Next two-account device check: send a new reading invitation, accept it,
  add a shared-note comment, and check phone delivery plus clearing only the
  selected activity. This release did not send messages to real users.

Validation: 347 mobile tests, TypeScript/lint, five Deno extraction tests and
function type checks; earlier disposable PostgreSQL checks cover recipient
isolation, revoked visibility, anonymous denial and excerpt write permissions.
No new native/TestFlight build was started.

## Gathering host controls (#223, merged 23 Nov 2026)

Lets the host choose who can speak, mute everyone, and see raised hands first.
Apply in this order, before the next app build is released:

- [x] **1. Database migration.** Done 23 Nov 2026 by the owner. Apply
  `supabase/migrations/20261123120000_gathering_speak_mode.sql` (adds
  `public.gatherings.speak_mode`, default `invited`). It is idempotent. Check:
  `select speak_mode, count(*) from public.gatherings group by 1;` shows
  `invited`.
- [ ] **2. Deploy the `gathering-token` edge function.** From the repository root
  on the latest `main`:

  ```bash
  npx supabase functions deploy gathering-token --no-verify-jwt --project-ref <project-ref>
  ```

  Keep `--no-verify-jwt`: the function checks the user itself, and joining
  gatherings fails without it (see `supabase/config.toml`).
- [ ] **3. Test with two phones** on the new app build: create a gathering with
  "Only people I allow"; the second phone sees only "Raise hand"; "Allow
  speaking" lets it unmute; "Mute everyone" and "Let everyone speak" work live.

The function is safe before the migration (it then treats every gathering as
"everyone", as before), and an older app keeps working against the new server.

## Personal sentence in English and Portuguese journal replies (#225)

The journal reply gains one or two sentences written to what the person wrote,
above the verse. English and Portuguese for now. No database change.

- [x] *Done 29 Nov 2026: version 29 deployed from `main` (780b427).* **1. Deploy the `llm-journey` edge function.** From the repository root on
  the latest `main`:

  ```bash
  npx supabase functions deploy llm-journey --no-verify-jwt --project-ref <project-ref>
  ```

  Keep `--no-verify-jwt`, as for `gathering-token` (see `supabase/config.toml`).
  It can go out together with `gathering-token` above.
- [ ] **2. Check on the next app build:** with AI replies on and the app in
  English, then in Portuguese, write a journal entry; a short personal
  paragraph appears above "A word for you". Spanish and Russian show the reply
  as before.

## Journal action priority

- [x] *Done 29 Nov 2026: version 29 deployed from `main` (780b427).* Deploy `llm-journey` after merging the community-first action rules. Use the deployment command above. No database migration is needed.
- [ ] Release the matching app update for live availability checks. Verify that an eligible burden offers listening, an empty listening room offers the mapped independent step, and gratitude opens Pay it Forward.

## "Mute everyone" returns people to listening (#235)

Mute everyone now takes speaking permission away in every gathering, so people
cannot switch their microphone back on until they raise a hand and the host
allows them, or the host chooses "Let everyone speak". An "Everyone" gathering
becomes "Only people I allow" when muted. Found in a two-phone test on
24 Nov 2026. Server-side: works on the current app build once deployed.

- [x] Deployed gathering-token version 12 to production on 24 November 2026.

- [ ] **2. Two-phone check:** in an "Only people I allow" gathering, allow the
  second phone to speak, tap Mute everyone, and confirm the second phone shows
  only "Raise hand" until allowed again.

## Guest speakers (#236)

Hosts can invite guest speakers through a private link, or mark someone as a
guest in the room. Guests can switch their microphone on at any time.

**Order matters:** the function reads the new columns, so apply the migration
first. Deploying the function before it would stop people joining gatherings.

- [x] **1. Database migration:** done 24 Nov 2026 by the owner in the SQL
  Editor. Apply
  `supabase/migrations/20261124120000_gathering_guest_speakers.sql` (adds
  `memberships.guest_speaker` and `gatherings.speaker_token`). Idempotent.
- [x] Applied the private speaker-link migration and deployed gathering-token version 12. Verified that ordinary clients cannot read the links table and that room actions require sign-in.

- [ ] **3. Two-phone check on the next app build:** the host taps "Invite a
  guest speaker" and sends the link; the second phone joins with it, shows
  "Guest speaker" and can unmute at any time, even after "Mute everyone".
  "Stop being a guest speaker" and "Make listener" take that away.

## Friend links (#242)

Members share a private link; whoever opens it and confirms becomes their
friend, without search and without being findable. No edge function.

- [x] **1. Database migration:** done 24 Nov 2026 by the owner in the SQL
  Editor. Apply
  `supabase/migrations/20261124150000_friend_invite_links.sql` (adds
  `private.friend_directory.invite_token` and `public.friend_invite_command`).
  Until it is applied, "Share my friend link" shows "Could not complete this".
- [ ] **2. Check:** "Share my friend link" on Your people, open the link on a
  second account, confirm "Add … as a friend", and both see each other under
  Friends.


## Study notebook and reading-plan invitations

- [x] Applied `study_notebook_and_plan_invitations` and `study_invitation_peer_identity` to production on 25 November 2026. Confirmed RLS, no direct client read access, and no anonymous RPC access.
- [x] Verified account note save/search/delete in the signed-in local preview and three-account consent/isolation behavior in disposable PostgreSQL.
- [ ] On the next app build, test with two real accounts: invite an accepted friend, accept from their own Read together screen, explicitly share a note, confirm the other account can read it, and leave/unshare to revoke access. No extra Edge Function is required.

## Bible Study progress on the account (#254)

Reading-plan days, "Seven days with God" and today's Read · Reflect · Pray
follow the account to a new phone or the web. No edge function.

- [x] **1. Database migration:** confirmed table and RPC live on 25 November 2026. Repository migration: `supabase/migrations/20261125120000_study_progress_sync.sql`
  (adds `private.study_progress` and `public.study_progress`). It is safe to
  run twice. Until it is applied, progress keeps working on each device as
  before; it just doesn't travel. Check: `select count(*) from
  private.study_progress;` runs (0 rows at first).
- [ ] **2. Check on the next app build:** start a plan and mark a day on the
  phone, then open Bible Study on the web with the same account; the plan
  shows the same day.

## Pro daily devotionals and original-language tools

- [x] Applied `20261125165504_daily_devotional_history.sql` on 25 November 2026. Confirmed RLS, no anonymous execution, no direct client table access and the public invoker wrapper. Local two-account tests pass; updates merge reading steps without erasing completion.
- [x] Confirmed the existing #254 study_progress table and RPC are already present on production. The older unchecked deployment item above is stale; remaining #254 work is the two-device app test.
- [x] First 31 four-language devotionals approved: Jessica explicitly confirmed both her and Taya’s approval on 26 November 2026. The review file includes the exact manuscript SHA-256. This is owner/editorial review, not a claim of professional theological review.
- [x] Batch 02 (30 entries, days 32–61, 26 December 2026–24 January 2027) approved; Jessica confirmed completion of the requested review on 26 November 2026.
- [ ] Write, translate and jointly approve the remaining 304 entries. The 365 date slots are a schedule, not 365 finished devotionals. `npm run devotionals:check` intentionally fails until the year is complete and approved.
- [ ] Merge and deploy only after the first editorial batch has been approved. Default builds omit draft content; a preview build must never be used for production distribution.
- [ ] Next phone build: check Greek/Hebrew glyphs, RTL Hebrew word order, word selection and concordance scrolling, then confirm history on a second device.

Original texts and concordance are versioned static assets deployed with the web build; no paid API or new AI calls are used. Native apps download only the selected chapter and a small concordance shard. Longer lexical definitions remain excluded under their separate permission notice. Full unverified verse-by-verse denominational coverage is not claimed.

## Pro shared study notes and Ask AI (draft #255)

- [x] Deployed `20261125185506_study_context_notes_and_comments.sql` and `20261125190219_study_personal_note_legacy_sync.sql`. Context notes and private comments have no direct client access. Invitations and comments create generic activity notices and use the existing member push queue; expired/blocked/revoked sharing is checked again before sending.
- [x] Local SQL tests cover context separation, opt-in sharing, comments from both participants, third-party denial, notification recipients, push eligibility, revocation, and compatibility with older clients. Personal note saves/deletes also update/delete the legacy copy.
- [x] Browser confirmed both active plans, blank dictionary search, Hebrew lookup, a real contextual AI answer, and separate notebook tabs. Ask AI uses the already deployed `bible-study` function with existing consent and server allowances; no new unbounded AI endpoint.
- [ ] Test on two devices after the app update: invite/accept, save a plan note, explicitly Share, open it under the plan or notebook → Reading plans, comment both ways, and check phone delivery. SQL verifies queue eligibility, not actual APNs delivery.
- [ ] Public handoff copies only the author's own shared note into the normal discussion composer; review and Post remain explicit. Partner comments remain private. Verify the final composer on a device without posting private test content.

## Pro memberships / paywall — draft, awaiting Jessica and Taya

Do not activate product limits on the current live build. The draft migration defaults `private.pro_rollout.enforced` to false.

### Gate audit follow-up — 2 December 2026

- [x] Applied `20261202102439_scoped_membership_testing.sql` on 2 December.
  `membership_status`, protected study writes and allowance reservations now use
  the same server-owned, expiring test cohort. Only Jessica's two selected
  regular accounts are enrolled, until 16 December; global enforcement is still
  **false**. Account identifiers are not stored in Git. No entitlement was changed.
  Both accounts are allowed to verify real sandbox purchases; general sandbox
  acceptance stays off. No Edge Function redeployment is needed for this SQL change.
  Twelve database regressions pass (including seven new cohort tests); live
  transactional checks confirmed Free 1/1, Pro 3/3/60 and precise quota errors,
  then rolled all synthetic usage back. Security WARN findings are unchanged.
- [x] Redeployed `bible-study` as ACTIVE version 10 with the current shared
  purchase-verification helper and server-controlled sandbox tester allowlist.
  Downloaded the deployed bundle and confirmed all ten files match the local
  deployment sources exactly. No keys, product settings or database rules changed;
  `private.pro_rollout.enforced` remains **false**.
- [x] Prepared the old `?panel=theology` route to check membership before opening
  the panel. Simple/Deeper explanations and public discussions remain free.
  Regression checks cover pending/denied access, leaving during a check, and
  free study links.
- [x] Connected the existing four-language reset-or-upgrade sentence to free
  users' limit sheets. Existing Pro members retain the reset-only pause.
- [ ] Include the client fixes in the next TestFlight build, then verify the
  exhausted Free and Pro sheets on an iPhone with appropriately scoped test
  enforcement. This deployment does not enable enforcement for live members.

- [ ] Review pricing/allowances and budget in `docs/product/pro-membership-paywall.md`; set the exact regional store price points (three monthly tiers: USA US$8 / other countries US$6 / Brazil US$3.50 equivalent; annual discount 15%: USA US$81.60 / other countries US$61.20 / Brazil US$35.70 equivalent).
- [ ] Finish RevenueCat real App Store configuration, products, three-day eligible introductory offer, regional prices and offering; agree restore/transfer policy and restrict sandbox access.
- [ ] Configure native **public** SDK keys for the next build; keep server secret/webhook authorization out of Git. Entitlement: `grace_gather_pro`.
- [x] Applied `20261126102547_pro_membership_allowances.sql`, `20261126113552_pro_allowance_cache_cleanup.sql` and `20261126122628_pro_membership_invoker_wrapper.sql` to production on 26 November 2026. Deployed `membership-sync`, `revenuecat-webhook`, `llm-journey` and `bible-study`. Verified enforcement remains **false**. Payment secrets/products remain unconfigured; no billing activation.
- [x] Applied `20261126190000_pro_membership_fixes.sql` in the SQL Editor: done 27 November 2026 by the owner (local-midnight days, leaving a shared plan after Pro ends, cleanup margin). Enforcement stays off.
- [x] On 28 November 2026, deployed `llm-journey` version 28 and `bible-study` version 8 from the merged #257/#258 code. Both are ACTIVE; unsigned requests return 401. The shared membership refresh preserves last verified paid access during a RevenueCat outage. Confirmed `private.pro_rollout.enforced=false`; no payments or limits activated. Authenticated purchase/outage checks remain part of TestFlight testing.
- [ ] Validate the authenticated RevenueCat webhook and server lookups: purchase, restore, cancellation, expiry, refund, grace, renewal, transfer and repeated/out-of-order notices.
- [ ] Test next TestFlight build with free/Pro/admin accounts, quota expiry/reset, two devices, both store prices, trial eligibility and failed replies. Include subscriptions in Apple review.
- [x] Prepared four-language subscription/privacy wording and hourly cleanup migration in the draft PR; not deployed. Journal response copies expire at the next UTC day; study copies at the next UTC calendar month. Current-period records stay intact so cleanup cannot replenish allowances.
- [x] On 26 November verified `grace-pro-cache-cleanup` is active on `7 * * * *`, pg_cron is installed, and manually executed cleanup successfully (0 expired records in the new cache). Anonymous membership lookup and client entitlement grants/cleanup are denied. The public membership wrapper uses invoker rights; the implementation is private and checks the caller. No new security WARN beyond the pre-deployment baseline remains.
- [ ] Check the first scheduled cleanup execution in `cron.job_run_details` after the hourly run. Review public policy links with the eventual real payment configuration.
- [ ] Only after the approved new version and purchases are available: explicitly activate the rollout, verify upgrade succeeds, and monitor costs. Nothing in this draft performs that switch.


**Launch interlock (Taya review feedback):** `EXPO_PUBLIC_PRO_BILLING_ENABLED` defaults to false in web and native builds. While false, Pro navigation does not call the new membership RPC or block people if the migration is absent; checkout and Restore are hidden. This is a deliberate pre-launch mode, not an outage fallback. When built with that flag true, the app also honours the server `enforced=false` switch. Once enforcement is true, unknown membership fails closed. Server access checks remain authoritative regardless of a modified client's build flag. Enable the app flag only for the payment-ready build; enable server enforcement only after that version is approved and purchases work. Both switches remain off in this deployment.

## Journal: unclear writing (#258)

- [x] Deployed `llm-journey` version 28 on 28 November 2026, including the unclear-writing check for older clients. Shared journal/unclear-writing tests pass; live unsigned requests are rejected. No database change.

## Wider crisis word list and one-tap 988 (this PR)

The journal's urgent check now recognises indirect ways of saying someone is
in danger (for example "I can't go on", "took all my pills", "nobody would miss
me") in four languages. The app and the server keep the same list; a test keeps
them identical. No database change.

- [x] *Done 29 Nov 2026: version 29 deployed from `main` (780b427).* **1. Deploy the `llm-journey` edge function** from the latest `main`
  after merging (same command as above, keep `--no-verify-jwt`). Until then the
  server uses the old list; the new app build checks the new list on the phone
  either way.
- [ ] **2. Check on the next app build:** write "I can't go on" in the journal;
  the support card appears instead of a verse. With the phone's region set to
  United States (or Profile → country), the card shows "Call 988" and
  "Text 988"; with Brazil, "Call 188". Help → "Find support" shows the same
  buttons. Ordinary entries ("I can't go on the trip") still get a verse.

## Abuse is never met with "forgive one another"; safety before the daily limit

Writing about being hit, threatened, assaulted or controlled gets a new "harm"
theme: Psalm 34:18, private steps only (someone you trust, or a short prayer),
and a confidential domestic-violence line (US 1-800-799-7233 / text 88788,
Brazil 180, elsewhere findahelpline.com). When the day's personal replies are
used up, the server still checks for danger and abuse before answering with the
limit, so those entries get the support card or the harm theme instead of the
upgrade sheet. Ordinary entries over the limit still get the upgrade sheet.
No database change. Merge after the crisis-words PR (#261).

- [x] *Done 29 Nov 2026: version 29 deployed from `main` (780b427).* **1. Deploy the `llm-journey` edge function** from the latest `main`
  (same command as above, keep `--no-verify-jwt`). The app recognises abuse on
  its own either way; the deploy adds the server-side theme, the prompt rule
  and the check before the daily limit.
- [ ] **2. Check on the next app build:** write "My husband hits me when he
  drinks". The reply shows Psalm 34:18, "Reach out to someone you trust" (not
  "Request a prayer") and the domestic-violence line with Call/Text buttons for
  a US phone. Write "We argued again and my son won't talk to me": it keeps the
  ordinary conflict theme.

## Alert at 70% of the daily AI budget

Staff with moderator phone alerts get one push when the whole app passes 70%
of the shared daily AI limit (350 of 500 calls) and one when the limit is
reached. Once it is reached, journal replies use the simple fallback until
00:00 UTC. The limit itself is unchanged. Alerts carry no user content.

- [x] **1. Live functions verified on 30 November 2026.** All four functions
  from `supabase/migrations/20261130120000_ai_budget_alert.sql` were already
  installed when deployment checks began (applied directly, with no matching
  migration-history entry). No unnecessary reinstallation was performed.
- [x] **2. Server checks passed:** rollback-only live tests checked the 350th
  and 500th calls, duplicate suppression, refusal of the 501st call and stale-day
  cancellation. No real AI calls or test phone alerts were sent. Anonymous and
  ordinary members cannot reserve calls or queue alerts. The moderator sender
  runs every minute; one eligible moderator device is registered. Billing/quota
  enforcement remains off. Both local AI-budget tests pass.
- [ ] **3. Physical delivery:** confirm each moderator's phone has moderator
  alerts enabled, and confirm receipt when a real threshold is reached.

## Friend requests and accepted friendships in Notifications

Friend requests and "you are now friends" now appear in Notifications and on
Home, with the friend's name. Before, they only reached people who had switched
on phone alerts, and someone whose friend link was used was never told. Phone
alerts keep using the existing friendship alert. No edge function.

- [x] **1. Database migration verified live, 30 November 2026.** The trigger and
  v3 snapshot passed a request/acceptance test inside a rolled-back transaction.
  Repository source: `supabase/migrations/20261130150000_friend_notifications.sql`.
  It also lists requests that are already waiting. Safe in either order
  with the app: installed app versions never see the new notices, and the new
  app falls back to the old list until the migration is applied. Check:
  `select kind, count(*) from private.activity_notices where kind like 'friend_%' group by 1;`
  shows the waiting requests.
- [ ] **2. Check on the next app build** with two accounts: send a request and
  the other account sees "… sent you a friend request" under Notifications;
  accept it and the first account sees "You and … are now friends". Open a
  friend link on a second account: its owner is told too. For phone alerts,
  "Phone alerts" must be switched on in the receiving account.

## Unique usernames for finding friends

Many people can share a public name, so each person now chooses a unique
@username the first time they search for friends (or in Friend search
settings). Search shows usernames, and "@name" finds exactly that person.
No edge function.

- [ ] **1. Database migration.** Apply
  `supabase/migrations/20261201120000_friend_usernames.sql` (adds
  `private.friend_directory.username` with a unique index, the
  `friend_username_command` function, and usernames in friend lists and
  search). Safe in either order with the app: installed app versions keep
  working unchanged, and the new app only asks for a username once this is
  applied. Check: `select count(*) filter (where username is not null),
  count(*) from private.friend_directory;` runs, and
  `select public.friend_username_command('check','{"username":"admin"}');`
  as a signed-in user answers `"reason": "username_reserved"`.
- [ ] **2. Check on the next app build** with two accounts: search for a name,
  get asked to choose a username, pick a taken one and see free alternatives,
  save, and see the search run. The other account sees your @username on the
  request, and "@yourname" in search finds only you.

## Accepted reading groups and direct invitations (1 December 2026)

- [x] Applied `20261201110252_accepted_reading_groups.sql` to production on 1 December 2026. New groups require every invitee to accept; no existing private rooms were combined. The authenticated invoker RPC and private access checks deny pending users, strangers, blocks and revoked members.
- [x] Live rollback-only three-account check passed: invite, accept, share, comment both ways, recipient notices and leaving. No synthetic users or test invitations remain. Four new tables have RLS and no direct client grants. Advisor WARN findings unchanged; no new exposed definer RPC. Payment enforcement remains false.
- [x] Disposable database checks cover group retry idempotency, old pair-room isolation, shared-note pagination/search, author-only deletion, former-Pro leaving, invitation/comment notice eligibility and grants. No new Edge Function is required.
- [ ] After merging the UI, test three real consenting accounts: Read together → Invite someone → choose a plan → choose friends → Send invitations. Accept on the other accounts; share a saved note from the notebook to the named group, then comment in Read together → Shared notes. Confirm the generic in-app notice and physical iPhone push on both receiving phones.
- [ ] A note's options can create a public discussion draft from the author's own note. Posting is explicit; private replies are never copied. Verify on the new app build without publishing test notes.

## Journal reply: keep long paragraphs, retry missing ones

The personal paragraph above the verse was dropped when it ran over 320
characters or had a line break, and a missing one was never asked for again,
leaving only the verse. Now a long paragraph is kept (line breaks become
spaces; only one over 900 characters ends at its last full sentence), and a
missing one is asked for once more. (The app
also opens the reply with a few warm words for the feeling whenever no
paragraph comes, so this step improves replies but nothing breaks without it.)
No database change.

- [x] **1. Live deployment verified on 1 Dec 2026 by Codex** at Jessica's
  request. `llm-journey` v31 was already active; its entrypoint and all 11
  bundled dependencies match merged #308 (`bf88045`) exactly. Preserved
  `verify_jwt = false` with authentication inside the handler. All 18 targeted
  journal tests pass. The deployment command for reference:

  ```bash
  npx supabase functions deploy llm-journey --no-verify-jwt --project-ref <project-ref>
  ```

- [ ] **2. Check on the next app build:** in English and Portuguese, write a few
  entries; each reply opens with a short paragraph, then "A word for you".
  In Spanish and Russian (no personal paragraph yet), the reply opens with a
  few warm words for the feeling.


## Chapter study and private notebook formatting (2 December 2026)

Follow-up correction: whole-chapter study and both chapter links were removed
at Jessica's request. Study returns to individual verses in Free and Pro. The
notebook metadata, pagination, formatting and export migration stays in place;
previously saved chapter notes are retained. No further server deployment is
needed for this correction. Formatting now displays immediately after applying
a style; the stable plain-text editor remains available via Edit note.

- [x] Applied `20261202160000_study_notebook_formatting.sql` before publishing
  this UI. Adds optional original creation time and safe formatting ranges,
  plus owner-only ten-note pagination and cursor-based private notebook export.
  Existing notes retain their last-edited date; no creation date is invented.
  Existing public RPC, Pro write triggers and accepted-reading checks remain.
  No Edge Function change is needed. Payment/allowance rollout is unchanged.
  Live migration: `20261202155351` (`study_notebook_formatting`). Rollback-only
  synthetic checks passed for formatting, timestamps, pagination, export and
  isolation from another member's notes.
- [x] Disposable Postgres validation: all migrations apply; formatting round
  trip, invalid range rollback, older-client compatibility, paged search,
  cursor export, stranger/anonymous isolation and read/export after Pro expiry.
- [ ] On the next iPhone build: select text, apply bold/underline/highlight,
  preview, save and reopen a note. Export to PDF/Files; confirm only your own
  notes are included. Verify keyboard and large text without Simulator claims.
- [ ] With consenting accounts, open a group directly and switch Shared
  reading/Shared notes. Older private readings remain separate, never merged.

## Additive Pro chapter study (2 December 2026, approved layout follow-up)

Jessica approved reintroducing whole-chapter scope only inside Pro, alongside
unchanged verse study. Scripture uses cream paper; Add a note is available in
both scopes. Chapter commentary keeps source ranges across the chapter and
labels the scope; existing single-verse source selection is unchanged.

No new server deployment or migration is required. The existing notebook RPC
accepts separate chapter keys, and Bible Ask AI already accepts bounded, chunked
context for a complete chapter. Consent, membership checks, quotas and the
payments/enforcement rollout remain unchanged. The previous chapter removal
above describes the earlier correction, not the approved additive follow-up.

- [x] Typecheck, lint and automated scope/source/edition/AI-budget checks.
- [x] Local browser fixture: passage picking, four-verse expansion, separate
  verse/chapter notes, chapter word dictionary and parallel reading, plus
  localized chapter references. Fixture checks do not claim real account writes.
- [ ] Complete the new Pro study section in the replacement iPhone checklist.

## Private saved verses and highlights (3 December 2026)

- [x] Applied `20261203103009_study_saved_passages.sql` (live history version
  `20261203104811`, name `study_saved_passages`). Owner-only private storage is
  separate from authored notes. The authenticated invoker RPC uses the existing
  verified-account, participation and Pro guards for writes. Anonymous calls and
  direct table reads are denied. Account deletion cascades to these marks.
- [x] Rollback-only synthetic Postgres checks: duplicate save/upsert, separate
  save/highlight kinds, literal search, 10-item pages plus a sentinel, cursor
  export, stranger isolation, suspended/unverified/signed-out rejection, Pro
  write enforcement, and read/remove after expiry. Live RLS/privileges verified;
  security/performance advisory counts remain unchanged. No real member data was
  created during verification. Public enforcement remains OFF.
- [x] Browser fixture: verse and chapter marking, separate notebook tabs, note
  opening above Scripture, and unchanged notebook grid button. Existing Context,
  Theology, original-text alignment and commentary selection are not modified.
- [ ] Complete the saved verse/highlight iPhone checks in the replacement build.
  Highlights are whole verses selected by their number, not arbitrary text spans.
  No additional Edge Function deployment is needed for this storage migration.

## Thematic groups in Gather

Small private groups that open with four people and meet for seven days.

- [x] **1. Verify the base group backend** from
  `supabase/migrations/20261204120000_week_together.sql`. It adds three tables and the
  `week_together` command, and schedules an hourly check so groups open on
  time. The tables, command, and active hourly job were verified in production
  on 4 December 2026.
- [x] **1b. Verify the group updates** from
  `supabase/migrations/20261205120000_week_polish.sql`. Confirmed in production
  on 5 December 2026 that group state includes the latest visible activity and
  the group lifecycle keeps the group open when at least three members opt in.
- [x] **1c. Applied** `supabase/migrations/20261207120000_week_open_at_four.sql`
  (after 1b; safe to run again). It replaces one function: a waiting group
  opens the moment its fourth member joins (no more waiting for Monday), lasts
  seven days from that moment, and needs four yes votes to keep meeting.
- [x] **1d. Applied** `supabase/migrations/20261207130000_week_open_push.sql`
  (after 1c; safe to run again). Two phone alerts for groups: when a group
  opens, the people who were waiting get "Your group has opened. Come and say
  hello."; when someone writes in a group, the other members get "New
  messages in your group.", at most one an hour for each group. Tapping
  either opens the group. It adds two alert kinds and one trigger on group
  messages, wraps the two alert helpers, and replaces the alert sender and
  the group opener with those additions. No Edge Function deploy. To check:
  with alerts on for a waiting account, let a fourth account join (the alert
  arrives within about a minute), then send a message from another member.
- [x] **1e. Applied** `supabase/migrations/20261207140000_alerts_say_what_happened.sql`
  (after 1d; safe to run again). Phone alerts now say what kind of thing
  happened ("A friend sent you a message.", "Someone prayed for you.") instead
  of "You have new activity", still with no names, topics or message text.
  It adds one function for the words and replaces the alert sender to use it.
- [x] **1f. Applied** `supabase/migrations/20261207150000_week_suggested_groups.sql`
  (after 1e; safe to run again). Members can suggest a group (a title and one
  line); moderators approve or decline it in Admin → Chat reports, under
  "Group ideas". Approved, it joins the list with the person who suggested it
  already in it, same rules as every group. A suggested group that has not
  reached 4 people 7 days after approval closes and the people waiting are
  told. It adds one table, one command (`week_suggest`), a guard on new
  groups, two alert kinds, and replaces the alert helpers, the alert words
  and the group opener. No Edge Function deploy.
- [x] Verified the four group and alert migrations above against production
  functions and triggers and recorded their existing state in the migration
  ledger without rerunning their SQL.
- [x] Applied `20261207160000_thematic_group_participation.sql`. Supabase
  recorded version `20261207140608`. A rolled-back production test checked
  unspent waiting participation, charging at opening, a refused second Free
  group, and successive Pro groups. Public enforcement remains off.
- [ ] **2. Check with four test accounts:** in Gather → Groups, join "Feeling
  lonely" (confirm 18+, choose a name). Confirm the fourth join opens the group
  and the waiting accounts receive a phone alert. Send a message, try a link
  (it is refused), report a message (it appears in Admin with the chat
  reports), and add a friend from "People in this group".
- [ ] **3. Founders join the first groups** as ordinary members, so the first
  weeks have people in them.

## Faster safety check for group messages (7 December 2026)

Group messages get their own AI allowance, a memory for short texts already
approved, a verdict-only check with a short wait and one retry, and a server
re-check each minute for messages whose check could not run. No app update.

- [x] **1. Database migration.** Verified
  `supabase/migrations/20261208120000_group_check_speed.sql` in production
  and recorded it in the migration ledger on 7 December 2026 without replaying
  the SQL. Later changes to screening functions are in
  `20261208140000_group_publish_first.sql`. It replaces `reserve_ai_request`
  (adds the `group_message` kind: 20 a
  minute and 300 a day per person, 20,000 a day app-wide, counted apart from
  the shared 500) and `group_auto_result`, adds three small private tables and
  schedules `grace-group-checks` each minute. The scheduler calls
  `https://gxuwmgztksktacwvdipy.supabase.co/functions/v1/community-moderate`
  with a one-time ticket; it needs no new secret.
- [x] **2. Deployed `community-moderate` v15** from `main` (87cd1cb) on
  7 December 2026, 20:04 UTC. It refuses a request without sign-in (401) and
  a made-up re-check ticket opens nothing. Was: deploy the function (it also picks up the
  changed `_shared/qwen.ts` and new `_shared/group-check.js`). Before step 1
  it falls back to the earlier database calls, so either order is safe.
- [ ] **3. Check:** send "Amen" twice in a group from two accounts. Check
  the `group_check` outcomes for the initial AI check and reuse of the prior
  approval on the second send. Recent successful one-minute runs of
  `grace-group-checks` were verified in production.
- [ ] **4. Budget:** review the chat allowance numbers against the Alibaba
  bill after the first busy week. Staff get one phone alert when chat passes
  70% of its daily allowance.

## Groups of six (7 December 2026)

- [x] **1. Database migration.** Verified both production functions against
  `supabase/migrations/20261208130000_week_groups_of_six.sql` and recorded it
  in the migration ledger on 7 December 2026 without replaying the SQL.
  Groups admit up to six people, and existing groups of seven or eight retain
  their members. The Suggest a group screen says "up to 6" from the next build.

## Group messages show at once, checked right after (7 December 2026)

Founders' decision: a message in a seven-day group appears for the others the
moment it is sent; the safety check runs straight after and a message it does
not pass is taken back out and goes to the moderators.

- [x] **1. Database migration.** Verified the active production trigger and
  all six function definitions against
  `supabase/migrations/20261208140000_group_publish_first.sql`. Recorded it
  in the migration ledger on 7 December 2026 without replaying the SQL.
  The policy applies to current app versions with `community-moderate` v15.
  Public Pro enforcement remains off.
- [ ] **2. Check with two accounts in one group:** a message appears on the
  second phone without waiting for the check. With the next app build it
  arrives within a second or two; on the current build, at the next
  20-second refresh.
- [ ] **3. To go back to check-first:** `drop trigger group_publish_first on
  private.group_messages;` Nothing else needs undoing.

## Discussions show at once, checked right after (8 December 2026)

Founders' decision, the same order the seven-day groups got: a discussion
post or reply appears the moment it is sent; the safety check runs straight
after and a post it does not pass is taken back out and goes to the
moderators.

- [x] **1. Database migration.** Verified the active production trigger and
  both screening functions in
  `supabase/migrations/20261208150000_discussions_publish_first.sql`.
  Recorded the migration in the ledger on 8 December 2026 without replaying
  the SQL.
- [ ] **2. Check with two accounts:** a reply appears for the second account
  without waiting; a post from an account that has not allowed AI checks
  still waits in Admin.
- [ ] **3. To go back to check-first:** `drop trigger community_publish_first
  on public.community_posts;`

## Names need three letters (8 December 2026)

- [x] **1. Database migration.** Applied
  `supabase/migrations/20261208170000_names_need_three_letters.sql` to
  production on 8 December 2026 and reconciled the server-assigned version
  to the repository timestamp. Verified both active trigger definitions and
  their permissions. Automated database tests cover saving a valid name,
  declining a short name, and keeping an existing short name when other
  preferences change.
- [ ] **2. Check:** in Preferences, a two-letter name cannot be saved; a
  three-letter one can.

## App Review follow-up

- [x] Applied `20261208180000_confession_friend_requests.sql` to production
  on 8 December 2026 and reconciled its recorded version. A rolled-back test
  verified that the confession author can send a request after approval, the
  comforter's profile stays hidden until acceptance, and a block prevents
  acceptance.
- [x] Deployed both Apple app association files and the branded Gathering
  fallback. Apple's CDN serves the Gathering routes for both domains.
  Enabled Associated Domains on the production app identifier and verified
  it is included in the App Store provisioning profile.
- [ ] Open an ordinary link and a private speaker link from Messages on a
  signed-in iPhone. Both should open the exact gathering in the app.
- [ ] On a fresh account, verify the first tour has the same arrows as
  Explore the church, keeps room and tab navigation disabled, and ends by
  returning to the welcome card.
- [x] App Store Connect processed the iPhone upgrade screenshot for both
  Pro subscriptions and marked both ready to submit. Created the 1.0.1
  version draft, updated the listing and App Review notes, and verified
  password sign-in for the existing review account. Public Pro enforcement
  was verified off before starting the payments-enabled build.

## December 30 — lifetime access and newsletter

- [x] Applied the Apple founder migration and deployed apple-founder v1, membership-sync v12 and revenuecat-webhook v12. Verified signed-out requests return 401, no founding orders exist and web checkout stays closed. Receipt sync remains off.
- [ ] Capture the review screenshot on the January build and run the sandbox tests in founding-members.md before opening sales. Leave availability unset for now.
- [x] Installed the private newsletter table and service-only RPC. Tested confirmation, duplicate signup, removal and consent checks in a rolled-back transaction.
- [ ] Verify the sender domain in Resend and configure NEWSLETTER_RESEND_KEY (sending only) and NEWSLETTER_FROM separately from transactional mail. Verify inbox delivery, opt-in and unsubscribe with a consenting tester. Keep NEWSLETTER_SEND_SECRET unset until a campaign is authorized. Campaign POST action recipient requires the dedicated bearer secret, campaign slug, subject, body, email and matching lang. Include the business mailing address and use the same slug for retries. Never import existing app users.

## Lifecycle emails — awaiting design approval
- [x] Resend accepted one preview per language for the authorized tester. Removed the temporary proof endpoint.
- [ ] Follow [letters.md](letters.md) for staged deployment, approved return address, end-to-end preference and link checks, and separate scheduler approval. Do not activate by merging.
