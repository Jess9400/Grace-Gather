# iOS ad measurement

Production builds use FBSDKCoreKit and Expo's sensitive META_IOS_CLIENT_TOKEN variable. This is the SDK client token. Never embed a Meta app secret or access token. The iPhone app and the Meta iOS settings must both have automatic purchase logging turned off. Do not enable a second purchase integration in RevenueCat.

## Release checks

- Review the App Store Connect privacy answers for Device ID, Product Interaction and Purchase History used for developer advertising and tracking before submitting 1.0.5.
- With a fresh iPhone install, decline tracking and check that no Meta initialization occurs. Repeat on a consenting device. Confirm the install and activation in Meta Events Manager for app 29805444162385457. A new SDK install on an existing device is excluded when the app documents folder predates the last day.
- Verify a new email code registration and a new Apple registration. Supabase confirmation and successful login timestamps within one second indicate first verification. Confirm one CompletedRegistration each and none on a later sign-in.
- Check a verified free introductory transaction for StartTrial, then the first paid transaction for Subscribe with actual price and currency. Repeat with a paid first purchase. A StoreKit sandbox transaction is intentionally excluded from production analytics. Do not create real charges for testing.
- The SDK reports on device. Delayed transactions, including conversions, require the app to run again with permission and a current entitlement. Expired subscriptions and renewals are not backfilled. Deduplication uses the original transaction ID on device. No account identifier or transaction ID is passed as an event parameter.
- Compare Meta delivery and attribution separately against App Store and RevenueCat totals. Consent, eligibility and attribution windows affect counts.
