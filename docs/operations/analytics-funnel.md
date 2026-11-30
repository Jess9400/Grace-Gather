# Funnel analytics: what is counted and how to read it

PostHog (EU servers) counts anonymous usage events. Events never include what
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

- [ ] When billing is configured: in RevenueCat → Integrations → PostHog, add
  the PostHog project key and the **EU** host, and follow its instructions for
  linking a RevenueCat customer to the PostHog person. That may need one small
  app change (setting a subscriber attribute with the PostHog ID). This review
  could not open RevenueCat's documentation to confirm the exact attribute, so
  check it there before changing the app.

## Before the build with these events is submitted

- [ ] App Store Connect → App Privacy: declare Usage Data → Product
  Interaction (analytics, linked to the user by an anonymous ID) and, once
  billing is on, Purchase History. The 1.0 answers said "no analytics".
- [x] Prepared 30 November 2026: in-app and public privacy wording now mentions usage data, account-linked identifiers, language and tradition in all four languages. Publishing remains part of the pending deployment. The public privacy policy (`landing/public/privacy.html`) should mention
  PostHog in every language and RevenueCat once billing is on, like the in-app
  policy does.
