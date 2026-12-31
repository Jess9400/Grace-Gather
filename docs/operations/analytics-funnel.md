# Funnel analytics: what is counted and how to read it

PostHog (EU servers) counts pseudonymous, account-linked usage events. Events never include what
someone writes, prays or records, their name or email, prices, or which small
step they opened. People can switch analytics off in Profile. Analytics is off
in development builds.

## The funnel, in order

| Step | Event | Details sent |
| --- | --- | --- |
| Installed the app | `Application Installed` (PostHog, automatic) | app version |
| Opened the app | `Application Opened` (PostHog, automatic) | app version (the opening address is removed on the phone) |
| Saw sign-in | `sign_in_viewed` | — |
| Signed in | `signed_in` | — |
| Finished onboarding | `onboarding_completed` | tradition, language |
| Finished or skipped the intro walk | `intro_finished` | skipped yes/no |
| Saved a journal entry (and received a verse) | `journal_entry_saved` | ai, voice, edited, **first** (true for their first entry) |
| Opened the small step | `small_step_opened` | — |
| Saw the Pro sheet | `paywall_viewed` | trigger: `journal_entry_limit`, `journal_followup_limit`, `study_monthly_limit`, `pro` or `membership` |
| Started a purchase | `purchase_started` | plan: `monthly` or `yearly` |
| Purchase finished | `purchase_completed` | plan, pro yes/no |
| Purchase failed or cancelled | `purchase_failed` | plan, cancelled yes/no |
| Restored purchases | `restore_completed` | pro yes/no |

Community events (`candle_lit`, `prayer_request_created`, `gathering_joined`,
`friend_added`, …) are unchanged.

## Building the daily funnel in PostHog (no code)

1. Product analytics → New insight → **Funnel**.
2. Steps: `Application Installed` → `sign_in_viewed` → `signed_in` →
   `onboarding_completed` → `journal_entry_saved` (filter `first = true`) →
   `paywall_viewed` → `purchase_started` → `purchase_completed`.
3. Conversion window: 14 days. Save it to a dashboard and add a daily trend of
   `purchase_completed`.
4. Breakdown by `$app_version` after each release; by `language` on
   `onboarding_completed` to compare Brazil and the US.

## Trials, renewals and cancellations

These happen in the App Store, not in the app, so the app cannot count them.
RevenueCat records them. Its dashboard shows MRR, trials, conversions and
churn without any setup. RevenueCat also offers a PostHog integration that
sends those events into the same funnel.

- [x] Connected RevenueCat → PostHog on 30 November 2026, using the supplied
  project ingestion key and **EU** region. Saved status is Active after reload;
  default `rc_*` purchase/trial/renewal/cancellation events are configured.
  Subscriber-attribute copying is off. The sandbox API key remains empty to
  keep test purchases out of production analytics; use a separate sandbox
  PostHog project for end-to-end testing.
- [x] **Paused on 2 December 2026, at Jessica's request.** RevenueCat's PostHog
  integration was Active, with no per-customer consent filter. The app's
  `shareUsageData()` only changes the PostHog SDK on that device; neither that
  choice nor a server-side consent record was connected to RevenueCat's direct
  export. Saved the integration as **Disabled**, preserving its EU region,
  keys and event names. The separate subscription webhook remains Active.
  Purchases, entitlement verification and RevenueCat's own billing dashboard
  do not depend on the PostHog integration. No subscription event was sent
  just to test analytics, and no app release is required for this pause.
- [x] Identity configuration checked: app analytics identifies the account UUID;
  RevenueCat uses the same UUID. RevenueCat falls back to its App User ID when
  `$posthogUserId` is absent, so no extra attribute is required for that case.
  [RevenueCat identity documentation](https://www.revenuecat.com/docs/integrations/third-party-integrations/posthog).
- [ ] Before re-enabling subscription analytics, persist the analytics choice
  per account and forward subscription events through a consent-aware server
  path. Unknown/disabled consent must prevent export; consent lookup or
  analytics delivery failure must never prevent purchases or entitlement
  updates. Keep the direct RevenueCat → PostHog integration Disabled so it
  cannot bypass that check. Verify opt-out, opt-in, account switching and
  renewal while the app is closed in a separate analytics test project.
- [ ] Verify event delivery and identity after a purchase in the designated test
  analytics project. No events have been delivered or purchase-tested yet.

## Before the build with these events is submitted

- [x] Published and verified 30 November 2026 in App Store Connect: Analytics
  purposes for Product Interaction, User ID, Device ID and Sensitive Info.
  All are linked to identity; no advertising/tracking use is declared.
- [x] Added and published Purchase History on 30 November 2026: linked to the
  account, used for App Functionality and Analytics, not tracking. Verified in
  Apple's product-page preview. Billing remains disabled.
- [x] Published 30 November 2026: in-app and public privacy wording mentions
  PostHog, usage data, account-linked identifiers, language and tradition in all
  four languages. PR #285 consolidated duplicate translated sections and deployed
  successfully. Review RevenueCat wording again before enabling billing.
