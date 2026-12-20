# iOS 1.0.5 build 34 review, 20 December 2026

App Store Connect reports 1.0.4 (29) ready for sale and 1.0.5 (34) valid in internal TestFlight. Keep submission manual. The November verification snapshot describes an earlier build.

## Evidence for the eleven closed checks

- The tester completed email verification and account deletion on iPhone. These cover OTP delivery and deletion.
- The tester confirmed encrypted journal restore, Apple sign-in and revocation, microphone and notification permissions, hosting with audio, push delivery, VoiceOver and large text. This covers six device checks on the tested build. Repeat the changed flows below on the update.
- The owner confirmed exempt encryption. Apple reports non-exempt encryption false on build 34.
- Successful production journal and discussion requests verified provider connectivity. Response quality and safety require separate review.
- Mobile npm audit --omit=dev reported eight moderate findings, zero high or critical. The affected chains include glob and minimatch in build tooling and uuid under @bacons/xcode. No direct imports of these packages were found in mobile/src. Keep filenames and glob inputs trusted. Recheck patched dependency versions before the next native build. Some automatic fixes propose a major Expo downgrade. This review records residual findings.

## Final eight checks, 20 December

The release review covers the features and copy shipped in 1.0.5. It records engineering checks and owner confirmations. It does not certify every user translation, grant new licenses or independently audit provider infrastructure.

| Check | Evidence |
| --- | --- |
| Privacy policy | Both Apple listing privacy URLs resolved to the [public policy](https://www.graceandgather.online/privacy) with HTTP 200. Support returned 200. Compared the public and in-app notices with optional Meta tracking, Apple and RevenueCat, Supabase, LiveKit, AI processing and deletion. |
| Retention | Checked 30-day recoverable deletion with client cleanup, optional conversation cleanup, separate exports and backups, and daily/monthly reply expiry. Verified 24 successful hourly cache cleanup jobs in the previous day. [Alibaba Cloud's standard policy](https://www.alibabacloud.com/help/en/model-studio/data-retention-policy) allows up to 30 days with security and legal exceptions. The private backup plan is guidance only. No independent recovery schedule was assumed. |
| Apple privacy | App Store Connect shows published labels. Device ID, purchases and product interaction are marked for tracking. Linked data includes contact, coarse location, sensitive info, account identifiers, messages, audio and other user content. Reviewed against [Apple's definitions](https://developer.apple.com/app-store/app-privacy-details/). |
| Age rating | Verified the live questionnaire via Apple API and App Information. It includes messaging, social media, user-generated content and wellness. No unrestricted web access or in-app ads. Check the new location sharing and dating fields by January 15, 2027 or when editing that section. No dating or peer location-sharing feature was identified. |
| Content rights | Owner confirmed licensed assets and writing. Reviewed SCRIPTURE_SOURCES.md, BIBLE_COLLECTIONS.md, multilingual edition records, Bíblia Livre credits, and the CC BY-SA notices in mobile/public/study-notes/README.md. The release excludes Matos Soares and Lopukhin. |
| Languages | Reviewed release notes in five locales, covering English, Brazilian Portuguese, Spanish and Russian. Verified 62 nonempty membership keys per language, restoration feedback, tracking, AI permission and original-text controls. The tester confirmed the automatic feed and journal changes on iPhone. |
| Moderation | Owner identified the on-duty contact for reports and escalations. Verified their moderator role privately and active moderator notifications and screening jobs. |
| AI consent and safety | Reviewed permission gates for journal guidance and transcription, same-entry context, author and reader translation consent, and withdrawal. The 534 passing tests include failed consent saves, revocation, sensitive audio review and synthetic danger language in all four languages. |

## Delivery boundary

The tester confirmed the updated feed and journal. Build 34's embedded bundle predates the OTA client changes, including restore feedback. A fresh install may need an online relaunch. Continue to monitor fresh installations after rollout. The version inherits automatic release after Apple approval.

## Attribution

Meta Events Manager showed three completed registrations and one install on December 20. The newest registration time matched the consented test. The dashboard still requests an SDK update and public release. The signed app uses FBSDKCoreKit 19.1.0, matching the latest published SDK checked today. Recheck after public rollout. No spend or charges are required for this checklist.

Use [the attribution runbook](../operations/meta-ios-verification.md) after release. Match the first real campaign cohort to Ads Manager installs and registrations, allowing for delayed aggregate reporting. Compare eligible production trial starts and first paid subscriptions with store records and their price and currency. Check for duplicate events after restores. Keep sandbox transactions excluded.
