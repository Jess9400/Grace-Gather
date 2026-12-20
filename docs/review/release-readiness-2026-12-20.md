# iOS 1.0.5 build 34 review, 20 December 2026

App Store Connect reports 1.0.4 (29) ready for sale and 1.0.5 (34) valid in internal TestFlight. Keep submission manual. The November verification snapshot describes an earlier build.

## Evidence for the eleven closed checks

- The tester completed email verification and account deletion on iPhone. These cover OTP delivery and deletion.
- The tester confirmed encrypted journal restore, Apple sign-in and revocation, microphone and notification permissions, hosting with audio, push delivery, VoiceOver and large text. This covers six device checks on the tested build. Repeat the changed flows below on the update.
- The owner confirmed exempt encryption. Apple reports non-exempt encryption false on build 34.
- Successful production journal and discussion requests verified provider connectivity. Response quality and safety require separate review.
- Mobile npm audit --omit=dev reported eight moderate findings, zero high or critical. The affected chains include glob and minimatch in build tooling and uuid under @bacons/xcode. No direct imports of these packages were found in mobile/src. Keep filenames and glob inputs trusted. Recheck patched dependency versions before the next native build. Some automatic fixes propose a major Expo downgrade. This review records residual findings.

## Eight open owner checks

| Flag | Evidence still needed |
| --- | --- |
| privacyPolicyReviewed | Compare public and in-app policies with the current processors, analytics, consent and deletion flows. |
| dataRetentionReviewed | Confirm actual deletion and backup windows with the service operators, including logs and AI processing. |
| applePrivacyLabelsReviewed | Compare published App Privacy answers with actual tracking, identifiers, user content and billing data flows. |
| appStoreAgeRatingReviewed | Verify the questionnaire against public discussions, private messaging, gatherings and moderation. |
| contentRightsReviewed | Confirm redistribution and attribution for each Bible edition, commentary, audio and image. |
| fourLanguageReviewComplete | Approve English, Brazilian Portuguese, Spanish and Russian copy including permissions and billing. |
| moderationStaffAssigned | Confirm named coverage and escalation ownership for reports and live gatherings. |
| llmPrivacyConsentSafetyReviewed | Verify refusal, withdrawal, sensitive writing and safety responses using synthetic prompts. |

## Retest the delivered update

On an online relaunch, save a first journal entry on a free account, return Home and wait beyond the former timer. Check that no offer appears. Ask a follow-up referring to the opening passage. Check Portuguese feed titles, bodies and replies, toggle Ver original, then compare the open thread. Check Restore Purchases progress, result and access on an eligible tester. Confirm the entrance animation on immediate tap. The embedded build predates the client changes. Test a clean first launch separately.

## Attribution

Meta Events Manager showed three completed registrations and one install on December 20. The newest registration time matched the consented test. The dashboard still requests an SDK update and public release. The signed app uses FBSDKCoreKit 19.1.0, matching the latest published SDK checked today. Recheck after public rollout. No spend or charges are required for this checklist.

Use [the attribution runbook](../operations/meta-ios-verification.md) after release. Match the first real campaign cohort to Ads Manager installs and registrations, allowing for delayed aggregate reporting. Compare eligible production trial starts and first paid subscriptions with store records and their price and currency. Check for duplicate events after restores. Keep sandbox transactions excluded.
