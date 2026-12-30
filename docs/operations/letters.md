# Grace & Gather letters — preview only

The production newsletter signup stays in place until review. No native release is needed. Never import account emails. Verified members can choose topics in the web profile and save directly. The public form still needs proof of mailbox ownership. Its existing consent covers reflections, news and offers only. Footer links can reduce consent or remove the subscription. Turning all topics off deletes the row and its dispatch history. Do not use the legacy campaign endpoint alongside this scheduler.

## Before release

- Review the four proofs. They show sample data, inert buttons and one day of each series. The tested recipient is outside the mailing list. Verify the sender, postal address, opt-out and preference changes on an isolated staging project. Keep Resend click rewriting off for confirmation and removal tokens.
- Apply the migration after the original newsletter migration. Deploy newsletter, letters and notifications-dispatch together, then deploy landing and web preferences. Leave LETTERS_ENABLED, NEWSLETTER_SEND_SECRET and LETTERS_FOUNDING_APPROVED unset. Do not enable the previous manual sender.
- Validate on staging with one verified tester and a separate anonymous signup. Test changing languages, opting out, deleted accounts, permission errors, opening the correct discussion, RSVP cancellation, returning on day 7 and the unavailable founder purchase. Check the unsupported-email fallback and Gmail mobile.
- Only after owner approval, set LETTERS_POSTAL_ADDRESS, set a random LETTERS_CRON_SECRET and put its matching value in Vault as letters_cron_secret. Install supabase/scripts/letters-schedule.sql on the named production project with pg_cron and pg_net enabled. Set LETTERS_ENABLED to approved last. Disable by unsetting it and unscheduling grace-letters. Keep founding off until separate sales clearance, calendar approval and explicit LETTERS_FOUNDING_APPROVED=yes.
- Inspect failed HTTP jobs and undelivered claims before retrying. A claim is held even on uncertain provider failure. The delivered column means provider acceptance only. Check Resend logs separately for delivery. Do not blindly clear reservations. UTM and provider tags separate locale and creative. They cannot prove an install, purchase or return.

## Schedule

Member device times use the web preference zone and the existing foreground time-zone request for opted-in inactivity reminders. Only successful online requests count. Anonymous web subscribers without a zone use UTC. Welcome goes out during daylight hours. Regular mail runs during the 09:00 hour with a rolling two-per-seven-days cap and at least 20 hours between messages. Onboarding tips target days 2 and 4. Day 4 may defer up to day 9. A skipped editorial issue expires that day. Reactivation targets 7 and 21 full days away with three extra days for rate limits. The app records no journal or confession content for this feature.

Welcome, requested gathering reminders, daily unread discussion summaries and explicitly selected seven-day journeys are separate from the editorial cap. One journey at a time, starting the next local morning. Reminders require a published event and hosting or membership. They target 24 hours and 15 minutes before the start. The previous hour reminder stays in place for people outside this flow. Feedback targets the first of the month after 28 days for news subscribers.

## Editorial approval

The first four weeks are draft slots. Review each before approving, and extend by adding dated rows in private.letter_calendar. Use a unique slug and a local_date. Sunday reflections, Wednesday debates and Friday gathering roundups check their weekday. Friday needs an upcoming public gathering in that language. A debate requires a published root topic and localized copy when changing the example topic. Never reuse the same weekly copy by accident. Supply copy as a JSON object keyed by en, pt, es and ru each containing subject and body. Omitted languages in a nonempty object are skipped. Seasonal default copy is Advent. Optional draft copy and example dates for Christmas, Lent and Easter are in supabase/scripts/letters-seasons.sql. Review dates for each tradition. Feature, founders, invite, milestone, season and founding also use dated approval. The milestone count comes from approved root discussions only. No automatic retrieval of personal stories.

## Local verification

Run deno test --node-modules-dir=none supabase/functions/letters/render_test.ts and psql -f supabase/tests/letters-local.psql against an empty temporary database. This tests a minimal schema and rolls back. It does not verify production delivery.

The owner approved the original 20 designs. The separate Pro welcome is a preview. Verified members who selected product news can receive it once per subscription to the mailing list following a production entitlement transition or paid lifetime order. This is a tool guide, not a payment receipt. Trials that grant production Pro can qualify. Sandbox events, ordinary renewals and staff-only access do not qualify. A new activation must still be active at dispatch. No backfill.

## Separate service and marketing switches
The owner confirmed the Pro design too. LETTERS_ENABLED=approved enables only explicitly requested gathering reminders, discussion reply summaries and instructions on newly activated Pro access. The separate marketing switch requires both LETTERS_MARKETING=approved and a valid LETTERS_POSTAL_ADDRESS. The dispatcher and SQL claim both enforce the service-only allowlist before marketing approval. The separate founding offer switch remains mandatory.
