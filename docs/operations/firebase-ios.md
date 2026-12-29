# iOS measurement for 1.0.6

The Spark project grace-and-gather-8701d has one production iOS app, com.graceandgather.ios (App Store 6833897169). Its GA4 property links to Google Ads 766-396-5752. Auto-tagging is enabled. Personalized advertising and optional sharing are disabled. Use the project-scoped EAS production file variable GOOGLE_SERVICES_IOS_PLIST. Never commit that file. A new native build is required.

| GA4 key event | Google Ads use | Trigger |
| --- | --- | --- |
| first_open | Download, primary | Firebase's automatic first launch after consent. May include reinstalls or upgrades from builds without Firebase. |
| sign_up | Signup, secondary | First verified email or Apple sign-in |
| start_trial | Engagement, secondary | Verified free introductory period |
| paid_subscription | Subscribe paid, secondary | First verified payment or conversion of a previously observed trial, with local price and ISO currency |

Keep automatic purchase and renewal events out of these Ads goals. Duplicate transaction checks are local per original transaction. No purchase history is replayed from before consent. Delayed purchases require StoreKit updates or a subsequent foreground entitlement check. Use store reports for net revenue and refunds.

## Before App Store submission

- Verify the iOS privacy labels, tracking purpose, optional analytics switch and localized policy for this release. Check first launch with tracking allowed and denied on separate clean installations. In a local Xcode run use Firebase DebugView with a test configuration and the Firebase debug launch argument. Do not import debug data as paid conversions.
- Confirm one first open, a verified registration, and no registration on returning login. Disable sharing and revoke tracking independently. Verify no further Google measurement and check existing Meta and StoreKit behavior. No ad personalization, screen names, journal text, user IDs or private links should be passed to Firebase by app code.
- Sandbox transactions must not produce custom production billing conversions. Verify a real transaction after release before using paid subscriptions for bidding. Check duplicate suppression on restore. Keep the StoreKit writer in charge of SKAdNetwork.
- Check Google Ads diagnostics for the Firebase source after real traffic, separately from GA4 event receipt. Use All conversions for secondary events. Do not treat first opens as audited App Store downloads.
