# Campaigns

Open https://app.graceandgather.online/admin as an administrator and choose Campaigns & tracking. The Worker checks staff_role for every report and mutation. Moderators cannot see this report.

Use one short code per placement. Leave the topic empty to send visitors to the App Store, or enter a public discussion UUID to show that discussion first. Language selects the share card. Pausing permanently disables the short link and cancels pending jobs. Previously shared public discussions remain readable.

Daily UTC counters count requests, not unique visitors. Known bots, prefetch, HEAD, DNT and GPC are excluded. Client events are estimates and can be blocked or spoofed. The signup signal uses the first email confirmation and sign-in timestamps following a sign-in tap within 30 minutes in the same tab. No app install callback, cross-device matching, IP addresses, comment text or account IDs are stored in these counters.

Apple reports first-time downloads by campaign. Starter links pool by platform and language to reduce suppression. Select separate attribution when creating a code for individual download reporting. Enter cumulative first-time downloads and report date from App Store Connect once per token. Never sum the same campaign across links. See https://developer.apple.com/help/app-store-connect-analytics/acquisition/campaign-links/

## Operations

Run from mobile. Apply marketing/schema.sql to the bound D1 database before the first deployment. Build the public web export before deploying the Worker. Run node --test tests/campaign.test.mjs tests/shared-link.test.mjs for isolated tests with mocked publishers.

Only connect authorized brand profiles. In Cloudflare Workers settings for grace-gather, set FB_PAGE_ID to 61597843364021. The Threads profile must match graceandgather.app and its numeric ID is resolved from the authorized account. THREADS_USER_ID can optionally pin this ID. Use encrypted secrets FB_PAGE_TOKEN (Page publishing access) and THREADS_TOKEN (threads_basic and threads_content_publish). Never paste credentials into a chat, commit or frontend. Rotate tokens before expiry. The UI checks configuration presence only.

Review permission, attribution, translation and the exact excerpt before approval. Label fictional stories and automated hosts clearly. Every post requires a separate code and explicit approval. The cron checks every ten minutes, skips unavailable topics and flags stale jobs. Cancel pending jobs before switching accounts. Inspect the platform manually for a job in check state before considering a new post. Successful posts retain their remote IDs. Removing credentials disables future sends.
