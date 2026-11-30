# Next TestFlight build — 30 November 2026

## Scope

Test the current app with payments and membership allowance enforcement OFF.
Do not treat this build as a ready-to-sell subscription release. Do not start
another build automatically; Jessica requested a readiness check first.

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
- App Store privacy label inspected: Product Interaction, User ID, Device ID and
  Sensitive Info are declared linked to identity, but Analytics is absent from
  their stated purposes. Prepare/review those purposes before submitting this update.
  Add/review Purchase History for the release that enables subscriptions. No
  privacy attestation was published during this audit.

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
- [ ] Connect Apple production/sandbox status notification URLs to RevenueCat.
- [ ] Complete sandbox purchases, restore, cancellation, expiry/refund, account
      switch and two-device checks; current verified setup is not a purchase test.
- [ ] Ensure server-side RevenueCat → PostHog events respect the analytics opt-out;
      the app SDK opt-out alone does not prove this. Use separate sandbox analytics.
- [ ] Apple saved the annual discount campaign with trial stacking in all 169
      enabled storefronts; code generation is blocked until the subscription is
      approved. No redeemable code exists. Do not advertise redemption as live.
- [ ] Verify discounted annual offer redemption and regular renewal terms after
      approval; never promise a code discount on the ordinary Subscribe route.
- [ ] Review/publish updated Apple privacy purposes and Purchase History as needed.
- [ ] Recheck Small Business approval/effective date; do not assume the 15% fee.
- [ ] Enable client billing and server quotas only with Jessica's launch approval
      after the approved version and tested purchases are available.

No new EAS build or App Store submission was started by this audit.
