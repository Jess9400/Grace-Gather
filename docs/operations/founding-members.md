# Founding membership • January 2027 release candidate

Sales are closed. The website remains in preview and both server switches remain false. Do not enable sales before Apple confirms the web offer is permitted in the intended storefronts. If Apple requires a matching lifetime in-app purchase, keep sales off pending a separate StoreKit product, shared inventory and review. See [App Review Guidelines 3.1.3(b)](https://developer.apple.com/app-store/review/guidelines/#multiplatform-services).

## Offer and account rules

- The website links to https://app.graceandgather.online/founding-members in English, Brazilian Portuguese, Spanish and Russian. The landing site also redirects /founding-members there.
- One payment of US$79.99 or R$349.90 for Pro on the same account with standard Pro limits. Never renew. Existing Pro accounts, including staff, cannot buy again. A Stripe purchase never cancels an Apple subscription. Check for overlapping subscriptions before launch and advise people to use their original sign-in.
- The first 100 paid orders count permanently. Open Checkout sessions hold seats for 35 minutes. A verified expiration releases a hold. Never reclaim an attached session just by age. Reconcile delayed events with Stripe. Reservations without a returned checkout link age out automatically.
- Successful payment applies to the authenticated account via the signed webhook. The browser return only checks status. Build 34 can read the existing Pro field when refreshed. The gold badge appears on the member's own profile in the updated web and January clients. Never post payment status to discussions.
- Any refund or dispute revokes founder access permanently for that order. Review partial refunds, won disputes and account deletion requests manually. Account deletion unlinks the order. Confirm retention, tax, refund terms and handling of duplicate purchases before launch.

## Verification before activation

1. In staging apply 20261229120000_founding_members.sql after the moderator migration. Deploy founding-checkout and founding-webhook with both switches absent or false. Verify checkout returns closed with no Stripe calls. Keep existing RevenueCat settings. Deploy the app web bundle and landing assets together. Confirm the closed screen on desktop and phones in all four languages.
2. Configure a dedicated signed Stripe endpoint at /functions/v1/founding-webhook for checkout.session.completed, checkout.session.expired, charge.refunded and charge.dispute.created. Verify event delivery and replay handling. Use the two existing one-time prices (USD 79.99 and BRL 349.90) on one live product with product metadata `product=gg_founder_7999_v1` and `member_limit=100`. Confirm the live product and price independently. Use FOUNDING_PRICE_ID for USD and FOUNDING_BRL_PRICE_ID for BRL. Never use the sandbox ID or a standalone Payment Link. The database enforces inventory. Use a restricted key scoped to Checkout Session read/write, Prices and Products read and Payment Intents and Charges read. Store FOUNDING_STRIPE_KEY and FOUNDING_WEBHOOK_SECRET only in server secrets. Never expose these to Expo, Cloudflare assets or GitHub. Production deliberately rejects test-mode events. Run local fixtures without network access. Do not point test webhooks at production.
3. After the January Expo quota reset, choose the next available iOS version and build number in a release branch. Verify EAS remote build number against App Store Connect before building. Use the existing production profile and TestFlight first. Do not reuse the build 34 submission workflow. Exercise signed-in free, subscriber, staff, paid founder and revoked founder fixtures. Check launch, sign-out, account switching, restore, normal limits and the badge. No external checkout button or Stripe SDK belongs in iOS.
4. Before enabling real money, verify the complete flow in an isolated Stripe sandbox with a staging-only test-mode adapter. See the December sandbox results below. Repeat the integrated flow on staging with the intended Stripe account before launch. Confirm production support coverage, terms and Apple approval. Require separate release authorization. FOUNDING_APPLE_CONFIRMED and FOUNDING_CHECKOUT_ENABLED must both equal true to sell. No switch in the browser can override them.
5. To pause sales set FOUNDING_CHECKOUT_ENABLED to false. Expire outstanding open Checkout sessions in Stripe if they must stop accepting payment immediately. Keep webhooks and the entitlement table running for previous buyers. Monitor failed events and replay them from Stripe after recovery. Never grant access from a return URL, email or editable profile.

## Checks from the repository root

- Run deno test --node-modules-dir=none --allow-env --frozen supabase/tests/founding.test.ts without network permission.
- Run tests/sql/founding-members.sql using psql -X -v ON_ERROR_STOP=1 -f against an empty, disposable local PostgreSQL cluster only. It creates fixture roles and rolls back.
- In mobile run npm run typecheck and npm run lint.


## Sandbox verification on 29 December 2026

Two Stripe-hosted test checkouts completed for USD 79.99 each in a temporary, unclaimed sandbox. Both were fully refunded in test mode. No production account, entitlement or inventory was used.

- The test used disposable local PostgreSQL, the founding migration, fixture identity and subscription responses, a Stripe CLI test transport and local copies of the handlers. The sandbox used dynamic payment methods with a card selected and a local return URL. Production still requires live-mode events.
- The first checkout stayed on Free because the test copy still ignored test events. After limiting the local adapter to sandbox events, a fresh checkout unlocked Pro with founder true and no expiration. Replaying the signed event left one order. A new reservation returned already_pro.
- The local listener rejected unsigned input with HTTP 400. Both signed refund events and their replays returned HTTP 200. Both orders ended revoked and the test member reverted to Free.
- The production endpoint returned closed for both status and checkout before and after testing. The unconfigured production webhook returned HTTP 503. The public offer stays in preview.
- Pending checks include staging with real authentication and subscription sync, the production deployment configuration, in-app badge rendering and Apple review. Do not reuse temporary sandbox credentials in production.


## Production checks with sales closed • 29 December 2026

- The restricted key retrieved and validated both live prices and their shared product. No open Checkout sessions, orders or allocated places were found. Both switches were false. The server returned closed for status and checkout in each currency. Unsigned webhook requests returned HTTP 400.
- The website presents BRL first in Portuguese. Select currency by card issuer country before redirecting to Checkout, independently of the interface language. This is a customer choice. It does not restrict international cards from selecting BRL. Do not advertise the price as issuer-enforced. A hold locks the currency until expiration.
- The server checks the selected price before reserving inventory. The payment session, intent and captured charge must match. USD and BRL share the same 100 places. No live charge or refund was attempted. Before launch, test both currencies with the intended staging account and signed deliveries, including a Brazilian card, a duplicate click and a refund.
- Keep previewOnly true and both server switches false through Apple review. No native payment link is included. Ask App Review whether an equivalent lifetime non-consumable must be available in the app alongside existing subscriptions. Include the proposed flow and any matching in-app purchase in the submission notes. A guidance appointment cannot preapprove the feature.

## iOS 1.0.6 non-consumable

The iPhone paywall recognizes only the Apple non-consumable gracegather_pro_lifetime in a RevenueCat Lifetime package. Use the separate grace_gather_founder entitlement. Keep the default monthly and annual package IDs. Never route native users to Stripe. StoreKit supplies the price for each storefront.

Deploy the Apple migration before the apple-founder, membership-sync and revenuecat-webhook functions. APPLE_FOUNDER_SYNC enables verified receipt processing, including restores and refunds. Leave FOUNDING_IOS_ENABLED, FOUNDING_CHECKOUT_ENABLED and FOUNDING_APPLE_CONFIRMED off. Only add dedicated sandbox account UUIDs to APPLE_FOUNDER_TEST_USERS for a controlled test while the Apple product is unpublished. Remove them and refresh membership before release. Never use a production customer as a tester.

Test purchase, cancellation, pending approval, restore on another device, refund, and monthly and annual fallback on TestFlight. Test RevenueCat transfer behavior before release. Production StoreKit holds share the Stripe table and remain held for delayed approvals. A cancelled or abandoned order must be reconciled against Apple before releasing the hold. Do not launch without that reconciliation workflow. A user's device cannot free a slot or grant Pro. Investigate missing orders rather than granting a second place.
