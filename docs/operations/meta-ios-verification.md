# Verify Grace & Gather iOS ad measurement

Build 31 predates these changes. Its TestFlight update and successful email verification did not produce a visible event in Meta during the observed window. An SDK flush requests transmission. Only Meta can confirm receipt.

## Local checks

Run `npm test` in mobile on macOS with Swift installed. The Meta tests cover permission changes, registration deduplication and StoreKit decisions. Test doubles cannot verify networking, attribution or reporting. The Expo config pins three matching 19.1.0 podspecs to Meta's release commit. Inspect the Podfile.lock on the next authorized build and verify all three resolve to 19.1.0.

## Next authorized device test

1. Open [Test Events](https://eventsmanager.facebook.com/events_manager2/list/app/29805444162385457/test_events) and select Today in Overview. Record the baseline, device time and build number. Use the Facebook app account with access to the dataset. Keep automatic purchase logging off to prevent double counting.
2. Use a spare iPhone for a clean install. Keep existing journals and recordings intact. With ATT permission, launch, background and reopen. Check the SDK activation in Console using the subsystem `com.graceandgather.ios` and category `AdMeasurement`. Check Meta separately for activation and installation. Meta handles session boundaries and install deduplication. An update can generate the first SDK install ping. Use a separate production App Store campaign to validate paid attribution.
3. Complete a first email verification or new Apple sign-in. Check for one registration and no additional registration on subsequent sign-in. Compare the local queue message with the event count and timestamp in Meta. Keep emails, IDs, journal text and verification codes out of reports.
4. In TestFlight, verify sandbox checkout and restore do not generate trial or subscription conversions. Look for the sandbox exclusion in Console. In production, verify a genuine free trial reports StartTrial and the first paid charge reports Subscribe with the actual currency and amount. Check a direct paid start too. Restore and subsequent renewals must not add events.
5. On a separate device that declines ATT, repeat launch and registration. Expect no SDK activation or conversions from this integration.

Subscription measurement runs on the device. A conversion that occurs while the app is closed requires a subsequent launch with an active entitlement and the original local consent and trial history. A device change, uninstall or expiration can prevent recovery. Do not rely on this for billing or comprehensive revenue reporting.

If the SDK queues an event and Meta remains empty, review Diagnostics, app event restrictions and SDK errors. Have the account owner review any Meta Business Tools acknowledgment before proceeding. Avoid synthetic production conversions.
