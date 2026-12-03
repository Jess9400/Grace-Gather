# iPhone regression checklist — 2 December 2026

## What can be tested in installed build 18

- Retry a 10-second and a 1-minute confession recording. Preview, share,
  confirm it appears in My confessions/burdens, and check its real review
  status. The M4A MIME compatibility fix is deployed as `confessions` v16.
  This deployment preserves the existing shared helpers and authentication.
- Test with Community AI allowed, then without it. A recording requiring
  manual review must remain pending; no failure may be reported as success.
- If a retry fails, retain the draft and record the time and error shown.
  Do not repeatedly tap Share or disclose the private recording in a bug report.
- Continue testing unaffected features: widget, gatherings, friend notifications
  and reading groups. Build 18 will not acquire the pending interface changes.
- Do not keep retrying the known written-journal/Membership crash. The native
  allowance fix requires a replacement binary; Cloudflare cannot update it.

## Required checks in the replacement build

Use regular Free and Pro accounts, plus one admin comparison. An admin alone
cannot verify allowance rendering because admins skip that code. The operator
test cohort is separate from public enforcement, which remains off.

Latest 3 December validation: 406 mobile tests, TypeScript and ESLint pass after
including main through #332. Private Scripture-mark SQL checks pass in disposable
Postgres; live storage permissions and advisory counts are verified. The broader
legacy root suite is not green: 234/251 pass. Three retired Worker tests import
the absent `worker/api.js`; thirteen native-backend checks share a fixture setup
failure because PGlite has no `cron` schema; one landing test still expects
“coming soon” instead of the released App Store link. These test-harness issues
are separate from physical iPhone validation; this PR does not claim an all-suite
pass or change the released landing page to satisfy a stale assertion.

See [the build 19 regression fixes](build19-regressions.md) for the latest
recording, widget and journal recovery retest requirements.

See [the 3 December pre-build audit](prebuild-2026-12-03.md) for the exact revision,
live deployment checks and remaining device/release requirements. Use the
`testflight-payments` build profile for checkout testing: the ordinary preview
environment deliberately has billing disabled. Do not enable limits for all users
as part of creating the test build.

### Journal, limits and navigation

- [ ] Submit a written Free entry: save once, receive its verse, explanation
      and action, and reopen it from My Journal without a crash.
- [ ] Type and edit a long entry with the keyboard open. Scroll to the last
      line; the finished-writing button must not cover the caret. Text sits
      above the journal rules at normal and larger text sizes.
- [ ] Did this help → Yes returns Home; No reveals chat. Check that the action
      remains the primary visual action and the conversation stays available.
- [ ] Free: 1 guided entry and 1 follow-up daily. Further use shows reset time
      and upgrade choice; closing the card preserves saved writing.
- [ ] Pro: 3 guided entries and 3 follow-ups total per day, not 3 per entry.
      After exhausting replies with entries left, show the remaining entry
      count and allow a new entry. Show the final daily pause only when both
      pools are exhausted; do not pitch another subscription to paid members.
- [ ] After the local-midnight reset, reopen an earlier conversation and
      continue. Switching accounts must not retain the previous allowance.
- [ ] Journal Home, back navigation, failed reply/retry and audio journal
      recording/transcription retain writing and do not create duplicates.

### Membership and study

- [ ] My study notebook remains the existing button in the panel grid, with no
      duplicate shortcut. Add a note opens/focuses its editor ABOVE the passage,
      including after expanding a long chapter. Verify keyboard and large text.
- [ ] Save a verse and highlight a verse. Tap anywhere on the verse text;
      controls appear directly below it, including deep in an expanded chapter.
      Confirm immediate visual feedback, account persistence after reopen,
      correct text/edition/reference and separate Notes / Saved verses / Highlights
      tabs. Marking saves automatically; authored notes still use Save note.
- [ ] Notebook: search each collection and paginate 10 items per page. Remove a
      bookmark/highlight, close the notebook and confirm the reading is updated.
      Open a saved verse without opening a blank note editor. Account switching
      must never show another member's marks. Test write gates with a controlled
      Free account; expired Pro keeps reading/removing its saved library.
- [ ] Notebook keeps one continuous cream page with a binding, simple dividers,
      timestamps and Devotional / Reading plan tags. Saved verses and Highlights
      use the same page. The existing notebook button in the panel grid is unchanged.
- [ ] Ask AI uses a short question placeholder in all four languages. Its accuracy
      reminder is available under the collapsed About Ask AI disclosure.
- [ ] Membership card lists study notes, saved verses and highlights in all four
      languages. Context/Theology/Words/Parallel reading retain their existing
      verse/chapter scope and accurate source/edition labels.
- [ ] In verse and whole-chapter study, Add a note → type → × closes the
      editor. Reopen it and verify the draft is retained during that visit.
      Save, close and reopen: saved text/formatting stay intact. × never deletes
      a note and does not implicitly save an unfinished draft to the account.
- [ ] Approve a pending item using moderator A. Moderator B must see the same
      decision after foreground/refresh; the unchanged item must not return
      six hours later. A new member report can still request another review.

- [ ] Profile → Membership opens without a crash on both Free and Pro.
- [ ] Manage subscription opens Apple's management screen; return to the app
      and confirm access remains correct. Cancellation is managed by Apple.
- [ ] TestFlight sandbox checkout, trial eligibility, restore, account switching
      and expiry. Verify displayed store prices and renewal terms; do not use
      the live App Store app for fake-money testing.
- [ ] Free Bible opens without an unsolicited paywall. Pro entry/buttons may
      offer upgrade; close the card and continue browsing the preview.
- [ ] Protected tools and direct Theology links remain gated. On a slow
      connection, Theology shows a loading sheet immediately. Back closes it;
      a late request must not reopen the sheet or a paywall. Verify errors/retry.
- [ ] Pro Ask AI shows the 60-per-calendar-month allowance and reset wording.
      Use the controlled boundary test; do not spend 60 real requests to test it.
- [ ] Smoke-test English, Portuguese, Spanish and Russian allowance wording.

### Confession/Unburden recording

- [ ] Record 10 seconds, 1 minute and up to 5 minutes. The recorder stops at
      5 minutes. There is no minimum duration rule; empty/incomplete files
      are rejected. The independent upload cap remains 5 MiB (5,242,880 bytes).
- [ ] Preview, pause/replay, edit, remove and rerecord. Audio controls must not
      overlap surrounding text, including at larger text sizes.
- [ ] Share once and see progress/success, then verify the item and review
      status in My confessions/burdens. A failed upload preserves the draft.
- [ ] On a size or format error, show one accurate warning in the preview,
      not another warning behind it. A MIME error must not be called oversized.
- [ ] Test comfort reply, private thanks and their correct notification targets.

### Friends, reading and notifications

- [ ] The search row says Share my link. Share/cancel the native share sheet.
- [ ] Request cards show an avatar, name, one status and compact actions.
      Send, cancel, accept, decline and block with two accounts. No duplicate
      request card; accepted friends move to My Friends.
- [ ] Friend request/acceptance, reading invitation/acceptance, shared note and
      comment notifications show person, event, plan and time. Test in-app and
      iPhone alerts with permission allowed; tapping targets the correct item.
- [ ] Read together invites directly to a group. Invite two accepted friends
      to the same plan; it appears once with all accepted members. Private
      notes stay private until explicitly shared; members can comment.
- [ ] Share from the notebook, open that note's private discussion, and check
      public-discussion conversion remains an explicit action.
- [ ] Devotional Pray/Act, reading progress, notebook search/pagination and
      Home Screen widget still work after these changes.

### Final smoke test

- [ ] Fresh login/onboarding; returning login/session persistence; sign out.
- [ ] Walk → wooden doors → church transition, tour targets, candle, night
      lighting and church sound. Sound currently respects iPhone Silent mode.
- [ ] Join a gathering with two phones: prompt two-way audio, mute/hand raise,
      reservation confirmation and end-time cleanup.
- [ ] Privacy/Terms links, AI permission changes, phone alerts, export/restore
      and account deletion remain accessible.

## Devotional artwork, widget branding and voice comfort

- [ ] Daily devotionals and the seven-day course: Read, Reflect, Pray and Act
      have a clear stage heading, quiet book artwork and readable content.
      Verify large text and all four languages; notes and collapsed Sources
      remain accessible.
- [ ] Small and medium iPhone widgets display the real Grace & Gather logo
      and name, preserve verse readability, and still open the church.
- [ ] Account menu: Sign out appears immediately below Church preferences.
      It signs out, clears phone-alert registrations when available and keeps
      journal data. A failed sign-out displays a retry notice.
- [ ] Offer comfort: choose Record instead, see the large elapsed timer and
      stop recording. Maximum remains five minutes / 5 MiB, with no minimum
      duration beyond a valid nonempty recording. Preview and listen before
      sending. The writing field is hidden in recording mode.
- [ ] Recorded comfort: grant or decline the separate audio safety permission;
      confirm safe consented audio is checked and uncertainty remains pending.
      Failure preserves the local draft; successful send clears it. The author
      can listen after approval, thank the listener and receive activity alerts.
- [ ] Keep text-only comfort working; reservations, one-response uniqueness,
      blocks, anonymity and moderator review must still apply to both formats.

Backend: `confessions` v16 deployed and read back on 2 December. Only the entry
handler and service changed to accept audio for replies; all other live helpers
and JWT settings were preserved. No database migration was needed.

## Verification and build allowance

- Automated checks (3 December): 406 mobile tests, TypeScript and ESLint passed. Upload
  tests serialize native-client FormData and validate its MIME/size handling
  using synthetic voice-sized data; they are not physical recording tests.
- Expo's account-usage API on 2 December reports the Free cycle as 1 December
  2026–1 January 2027: iOS 1/15 used (14 left); Android 0/15 used (15 left).
  The Billing page still showed an older total; the dated direct usage query
  resolved that discrepancy. Recheck immediately before starting a build.
- Native widget Swift parsing and the configured logo image generation passed.
  The four devotional cards were visually checked with sample content; voice
  screenshots use the actual recorder with a sample recording state.
- This fix does not itself start a new build, turn on public limits or submit
  an App Store update. The replacement iPhone checks above remain open.


### Chapter study and notebook follow-up

- [ ] Free verse study has neither Read full chapter nor Study this chapter.
      Pro supports the subsequently approved Verse / Whole chapter scope below;
      it must not add chapter controls to the free study page.
- [ ] Notebook shows all owned notes in one list with contextual tags, full
      reference, date/time and Previous/Next pages of ten. Search across categories.
- [ ] Select words → Bold/Underline/Highlight: styles appear immediately. Save. Reopen and edit,
      including Portuguese accents, Cyrillic, emoji and insertion/deletion near marks.
- [ ] Export notebook → Save/print PDF. Confirm book/chapter/verse and dates,
      styled writing, all pages and no other member's private/shared copies.
      Website: printing stays on the app page (no blank pop-up or unrelated
      tab). Check Save as PDF in the browser's print dialog; cancel and retry.
      Native PDF generation and the iPhone share/Files sheet are unchanged.
- [ ] Read together → choose a group: members and its Shared notes are one
      screen, with no repeated plan selector or Open shared notes shortcut.
      Older pair conversations remain accessible under Earlier private readings.

### Pro study scope and paper reading layout

- [ ] Free Bible Study stays verse-only with its existing explanations.
- [ ] Pro Study keeps the same top navigation and passage picker. Verse / Whole
      chapter changes the reference; tool labels stay readable on a small phone.
- [ ] Scripture appears below the tiles on cream paper. Whole chapter starts
      with four verses; Show all / Show less expands and collapses the real text.
- [ ] Add a note opens the editor in either scope. Save different notes for a
      verse and its chapter, switch scopes, and verify each reopens automatically.
      Formatting, timestamp, ten-note notebook pages and export remain intact.
- [ ] Context and Theology: verse mode still uses the existing study page.
      Chapter mode shows source-backed overviews and references across the
      chapter, with accurate passage labels and collapsed attribution. Unverified
      edition numbering and missing coverage must be stated, never silently paired.
- [ ] Chapter Words covers the chapter's original words; tapping one uses the
      existing dictionary. Parallel reading shows numbered original/translation
      pairs; Explore this verse keeps grammar and concordance available.
- [ ] Ask AI receives the full selected chapter, retains consent and the same
      monthly quota, and rejects oversized context rather than truncating Scripture.
- [ ] Recheck Free/Pro/admin gates and all four languages. Closing a study tool
      returns to the same Pro tab and scope. No pricing or public-enforcement change.
