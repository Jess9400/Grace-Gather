# Grace & Gather distribution plan, December 2026

Written 2 December 2026 for Taya and Jess. Covers the three weeks to 22 December, with a budget of $100.

**How to read the evidence.** The code facts come from `main` at commit `b322bf9` (2 December). The market facts come from web searches run on 2 December 2026. This session could not open web pages directly, so every market figure is taken from a search-result summary of the linked page. Many are third-party estimates or founders' own claims. Check a figure on its page before repeating it in public. Where I found nothing, I say "no evidence found". Install and payer forecasts are my own arithmetic from stated assumptions, not benchmarks.

**Assumption about audience.** This plan targets English speakers, mainly in the US, because that is the audience you described (women 20–45, between churches or far from home) and a US member pays $8 a month against about $3.50 in Brazil. The Brazil parish plan still makes sense for Lent; it is not the fastest path to revenue this month.

---

## The short answer

**$3k MRR by 22 December is not realistic through distribution alone.** Three facts decide it:

1. **Nobody can pay today.** The paywall is built, but payments are switched off and Apple has not approved the subscriptions. The paid build is being submitted on 2 December. If Apple approves in its usual 1–2 days, payments are live around 4–5 December and the first trials convert around 7–8 December, leaving about two and a half weeks of selling. If Apple sends the first subscription submission back once, add 3–5 days. *(Corrected 2 December: the first version of this report assumed a Friday submission and a slower review.)*
2. **$3k MRR needs about 430–550 paying members.** At US prices a member is worth about $7 a month ($8 monthly, or $81.60 yearly which counts as $6.80). The app is free with an optional upgrade, and the industry median for that model is about 2% of downloads paying by day 35 ([RevenueCat 2026](https://www.revenuecat.com/blog/growth/subscription-app-trends-benchmarks-2026)). That means roughly 20,000–27,000 installs. You have 0 today.
3. **$100 buys 12–40 installs** at current US ad prices. Money cannot close the gap.

**A realistic number for 22 December: 25–55 paying members, about $175–400 MRR,** if payments go live by 5 December (15–35 members if approval slips a week). If one video takes off, $500–900. Reaching $3k MRR is plausible by Lent (Ash Wednesday is 10 February 2027) if the video format work below finds a repeatable winner. That date is my estimate, not a promise.

**Where the first 300 paying members most likely come from.** Mostly from short videos and slideshows on TikTok and Instagram: your own accounts run as a disciplined format test, plus small Christian creators who show the app to their followers. That is how every small faith app I could find got going in 2025–2026. The first 30 will come from people you talk to one by one: your own contacts, replies to people asking online how to find Christian friends, and creators' audiences. Most of the 300 will arrive after 22 December, through the New Year (the biggest download days of the year for Bible apps) and Lent.

---

## Step 1. What we have (from the code)

### What the app does today

| Screen | What it does |
| --- | --- |
| Home (the church) | An illustrated church you walk around: doors, pews, candles. An Advent line with a wreath and 25 daily readings sits on Home from 1 December. Christmas artwork runs to 7 January. |
| Talk to God (journal) | Write or record privately. After saving you get a short personal reply, one Bible verse and one small next step. A safety check shows a help line instead of a verse when someone writes about self-harm or abuse. |
| Bible and study | Bible reader in four languages with Simple and Deeper notes (free). Pro adds a study workspace, word tools, reading plans, a daily devotional, a notebook, Ask AI, and Read Together with a friend. |
| Discover | Stories, testimonies and discussions. Publisher story links are imported daily. |
| Confession (Unburden) | A private place to write or record, and "Offer comfort" to others. |
| Gather | Scheduled live voice gatherings (host controls who speaks), discussions, prayer requests, friends with @usernames and friend links. |
| Profile | Membership card, preferences, notifications, privacy, delete account. |

### What is built for growth

| Thing | Status |
| --- | --- |
| Paywall | Built (`ProPaywall.tsx`). Shown when a free limit is reached, from Profile, and once after a calm first journal entry. Has a "Continue free" button. |
| Free vs Pro | Free: journal, Advent, prayer, candles, community, Bible, 1 guided entry and 1 follow-up a day. Pro: 3 guided entries and 3 replies a day, 60 Ask AI answers a month, study tools, plans, devotionals, Read Together. |
| Prices | Agreed in `docs/product/pro-membership-paywall.md`: US $8 a month or $81.60 a year; other countries $6 or $61.20; Brazil about $3.50 or $35.70 in reais. 3-day free trial. An early-access yearly offer (US $56 first year, code `GRACE30`) is prepared but blocked until Apple approves the subscription. |
| Payments | RevenueCat (`react-native-purchases`). **Switched off.** The docs say the subscriptions still need a review screenshot and must be submitted with a new build. A TestFlight tester saw "no purchasable plans" on build 17. |
| Analytics | PostHog. Counts install, sign-in, onboarding done, first journal entry, paywall seen, purchase started and completed. RevenueCat sends trials, renewals and cancellations. |
| Share | "Share this verse" makes a 1080×1350 card with the app name on it (`ShareVerse.tsx`). Text shares include the website address. |
| Invites | Friend links exist. They open `grace-gather.findflockie.workers.dev/friends…`, not the App Store or a branded address. |
| Push | Optional opt-in in onboarding. "A word each evening" reminder offered after the first verse. Daily verse home-screen widget. |
| Rating prompt | Built. Asks after a return from Bible Study. |
| Deep links | Only the custom scheme `awaychurch://`. No universal links, so a web link cannot open the app. |
| Landing page | Links to the App Store, Instagram and TikTok. No campaign tracking on the App Store link. |

**Not sure:** which of these are in the public App Store version. The repo sets version 1.0.1 on 24 November, and there are no over-the-air updates. The verse share card, the Advent readings, the evening reminder and the paywall were merged between 26 November and 2 December. If the public build is older than that, people installing today do not get them. **Jess should confirm this first; it changes what we can show in videos.**

### What a new user sees in the first 2 minutes

1. A three-step walk up a road to the church, in the phone's language (can be skipped).
2. Sign-in: Apple, or an emailed code. Nothing works without it.
3. Onboarding: language, tradition and agreeing to the terms; then name, city and an optional notifications button; sometimes an optional email step.
4. The church doors open, a short tour of the church plays, then Home.
5. They have to find the journal (the pews or the Talk to God tab), write, and save before they get their first verse.

That is roughly 7–9 screens before the first moment of value. For cold traffic from a 15-second video, this is the biggest risk in the whole plan.

### What is missing that a channel would need

| Missing | Why it matters | Effort |
| --- | --- | --- |
| Live payments | No channel can produce revenue until this is on. | Submit build plus Apple review: about 4–10 days in total |
| Knowing where installs come from | Without it we cannot tell which channel works. | 1–2 hours for App Store campaign links; half a day for a "How did you hear about us?" question |
| Codes for creators and churches | Apple offer codes cannot be created until the subscription is approved. | 1 hour after approval |
| A way for a church to buy for its members | No group plan, no leader page. | Several days; not for this month |
| Friend links that open the app or the App Store | The current link opens a web address most people will not trust. | 1 hour for a quick fix, 1–2 days for proper universal links |
| Availability in Europe | Taya reports the app cannot be distributed in Europe yet, and that people who saw the TikTok posts wanted to download it and could not. Apple requires a "trader status" declaration (EU Digital Services Act) before an app is offered in EU countries; a seller of paid subscriptions counts as a trader, and the trader's address, phone and email are then shown on EU App Store pages. This is from memory and not checked today; confirm the exact wording in App Store Connect. | About 1 hour to fill in, then Apple's verification, which can take a few days |
| Android | About half of US viewers of any video cannot install. | Weeks; not for this month |
| Value before sign-in | Cold visitors hit a sign-in wall first. | 2–3 days; decide after seeing the funnel numbers |

---

## Step 3. What the research found

### 1. How faith apps got their first users

| App | What they did early | Numbers | Source |
| --- | --- | --- | --- |
| Hallow | Team of eight messaged their own networks, mostly on LinkedIn. Then a Kickstarter. Then Catholic creators with 10K–100K followers; one podcast partnership (Pints with Aquinas) worked and they repeated it. Handing out flyers at church events failed. | Reached "over 10,000 people right away"; Kickstarter raised $25,709 from 316 backers; "virtually no paid ad spend" in the first three months | [Starter Story](https://www.starterstory.com/stories/how-we-started-the-first-ever-catholic-meditation-app), [Consumer Startups](https://www.consumerstartups.com/p/hallow-building-a-9-figure-prayer-app) |
| Dwell | Kickstarter before launch. | About $128,859 from 2,262 backers | [Kicktraq](https://www.kicktraq.com/projects/47059836/dwell-scripture-listening-app/) |
| Glorify | Influencers shared it with their own communities; founders' church networks. | No early numbers found | [a16z](https://a16z.com/?p=16429) |
| Lectio 365 | Launched in 2019 to the existing 24-7 Prayer movement. | No first-year numbers found; 2 million downloads later | [Lectio 365](https://lectio365.com/?p=2746) |
| YouVersion | Was among the first 200 free apps when the App Store opened in 2008. | About 83,000 installs in the first days | [Religion News](https://religionnews.com/2018/07/26/with-330-million-downloads-top-bible-app-celebrates-10-years/) |
| Pray.com | A consumer app, not sold to churches. Partnered with churches during COVID. Later used TV ads for older users. | Downloads reportedly up 955% in the pandemic | [RevenueCat interview](https://www.revenuecat.com/blog/growth/ryan-beck-pray-com-sub-club) |
| Bible Chat | Heavy paid ads and many TikTok and Instagram accounts. Bids on about 2,000 App Store keywords. | Estimated $3.6M ad spend in a year | [Appfigures](https://appfigures.com/resources/insights/20250418?f=5), [MUA Show](https://mobileuseracquisitionshow.com/episode/%E2%9C%9D%EF%B8%8Fdeconstructing-bible-chats-3-6m-ad-engine-faith-emotion-transformation-%E2%9C%9D%EF%B8%8F/) |
| Faithy | A network of TikTok and Reels accounts (one write-up counts 47) posting faceless slideshows with the app on slide 2. Took months to get a first hit. | Reported 100K downloads and $20K MRR in 90 days | [Social Growth Engineers](https://www.socialgrowthengineers.com/faithy-bible-app-goes-from-0-to-20k-mrr-in-90-days) |
| Bible BFF | 49 creator-run TikTok accounts; one faceless slideshow got 5.6M views. Weekly plan at $6.99, nothing free after the trial. | Reported $60K MRR within 1–2 months | [Social Growth Engineers](https://www.socialgrowthengineers.com/newly-released-gen-z-bible-is-now-a-60k-mrr-app) |
| Bible Word Study (solo developer) | Waited for a 4.8 rating before any ads; ads began more than six months after launch. | About $60,000 a month by estimate | [X post](https://x.com/rdominguezibar/status/2115466085419937857) |
| BibleSwipe (solo developer) | Long-term deal with one Christian creator with about 1M followers who posts daily. | Founder posted about $1,300 MRR around day 21 (not confirmed to be this app) | [Stringers](https://stringers.io/en/apps/ios_6791399960.html) |

**What the cases have in common.** None of the small apps started with churches or ads. They started with the founders' own contacts, then creators and their own short-video accounts. Two had an audience before launch (Lectio 365, Hallow's Kickstarter backers). The 2025–2026 winners ran many accounts with one repeatable format and waited weeks or months for the first hit. The Faithy, Bible BFF and solo-developer figures are secondhand and unverified.

### 2. Small non-faith apps with a similar shape

- **Flame** (couples app): 4–5 phones each running 3–5 TikTok accounts; reported $3K to $10K MRR in under eight months, 250,000 downloads and 58 million organic views with no ad spend ([Stork](https://www.stork.ai/blog/how-5-phones-built-a-10kmonth-app), a secondary blog).
- **Stackr** (tracker app): the founder made slideshows himself on a few accounts, 2–3 posts a day each, reaching roughly $5,000–10,000 a month ([BigGo](https://finance.biggo.com/news/ae010b23f566e07b)).
- **A Y Combinator social app:** 300K users and over $1M a year in six months through founder-led and creator-led TikTok and Instagram ([TechCrunch](https://techcrunch.com/2025/09/24/these-yc-founders-pivoted-5-times-before-building-a-social-app-that-nabbed-300k-users-and-over-1m-arr-in-6-months)).
- **Reddit:** one founder says 60 of his first 100 users came from a single thread with 14K views; another was banned twice in a week for promoting ([Indie Hackers](https://www.indiehackers.com/post/how-i-got-my-first-100-users-via-reddit-8639b39777)). Both are self-reported.
- **Journaling and friendship apps with real revenue write-ups:** no evidence found.

### 3. Churches as a channel

- **Who decides:** usually several people (lead or executive pastor, an operations lead, sometimes an elder). In Baptist and evangelical churches the pastor often decides alone; Catholic parishes route bigger purchases through the diocese. Non-denominational churches are the most open to new tools ([Michael Visser](https://www.michaelhvisser.com/articles/selling-to-churches), [scrap.io](https://scrap.io/church-marketing-email-list)).
- **How long:** sources say buying is slow and built on relationships; none gave a measured number.
- **What they pay for:** Hallow sells parishes flat-fee packages by size (a 2024 package ran from $250 for under 500 parishioners to $3,000 for 2,000 or more). RightNow Media charges by weekly attendance, about $155 a month for 101–200 people ([Hallow for parishes](https://hallow.com/communities/parishes/), [RightNow Media](https://www.rightnowmedia.org/us/pricing)).
- **Reaching many at once:** the Church Communications Facebook group has more than 28,000 church leaders ([Text In Church](https://www.textinchurch.com/blog/facebook-group)). Marketplaces, newsletters and conferences with prices: no evidence found.
- **Warning:** Hallow's early flyers at church events were a flop ([Consumer Startups](https://www.consumerstartups.com/p/hallow-building-a-9-figure-prayer-app)).

**Verdict:** churches are a channel for Lent, not for the next three weeks. We also lack what a church would need: codes, a group plan, a leader page.

### 4. Paid ads right now

| Channel | Cost per install (US, iPhone) | Source |
| --- | --- | --- |
| Meta (Instagram, Facebook) | About $3–8 | [makeappads](https://makeappads.com/guides/app-install-ads-cost) |
| TikTok | About $2.50–4.50 | [RocketShip HQ](https://www.rocketshiphq.com/tiktok-ad-pricing-vs-meta-google/) |
| Apple Search Ads | Median $1.91 per tap, $4.06 per install | [AppTweak](https://www.apptweak.com/en/aso-blog/apple-ads-benchmarks) |

- These are vendor guides that disagree with each other. A figure for faith apps specifically: no evidence found.
- One worked example puts a paid subscriber at about $58 on Meta ([Airbridge](https://www.airbridge.io/en/blog/cost-per-trial-cost-per-subscription-subscription-app-ua-metrics)). At that price $100 buys one or two members.
- Meta needs about 50 installs a week per ad set to learn, roughly $35 a day ([Tryvizup](https://www.tryvizup.com/blog/meta-ads-minimum-budget-requirements-2026)). **$100 for the month is below the smallest budget that teaches anything on Meta or TikTok.** The only paid test that fits is a small Apple Search Ads test on exact keywords.
- **Creative that works for faith apps** (from teardowns of Bible Chat's ads): name the exact person ("Christians who…"), promise a small time cost ("5 minutes a day"), show a before and after, and use phone lock-screen style images ([RocketShip HQ](https://www.rocketshiphq.com/i-deconstructed-1000-biblechat-reviews-and-160-ad-creatives-heres-how-id-2x-their-creative-led-growth/)).

### 5. Faith creators

- **Rates:** one Christian-creator directory lists 10K–50K creators at $300–1,000 for an Instagram post and $200–800 for a TikTok ([Brands for Creators](https://brandsforcreators.com/find/christian-influencers)). General guides put 1K–10K creators at $50–200 a TikTok video and the median paid video at about $175 ([Content Rewards](https://contentrewards.com/articles/ugc-creator-rates)).
- **Engagement:** in a study of 36 American Christian Instagram creators, small accounts did best: 2.90% for the smallest tier against 1.26% for micro and 0.23% for the largest ([virev](https://virev.ai/blog/christian-influencers)).
- **Results for apps:** Hallow's Pints with Aquinas partnership and BibleSwipe's creator deal are the only cases found, and neither gives install numbers. Otherwise: no evidence found.
- **What this means for $100:** we cannot pay normal fees. We can offer a free year, free months to give away, and later a share of sales. Aim at accounts with 2K–30K followers.

### 6. Other things

- **Season:** YouVersion's record day was the first Sunday of January 2025 (about 798,000 installs), and New Year's Day was its third busiest ever. December use also rises ([ChurchLeaders](https://churchleaders.com/news/503794-youversion-bible-app-breaks-download-record.html)). Hallow's biggest moments are its Lent and Advent challenges.
- **Young adults:** Gen Z weekly Bible reading reportedly rose from 30% to 49% in a year (Barna and Gloo, via [Christianity Today](https://www.christianitytoday.com/2025/11/bible-reading-is-up-among-gen-z-millennials/)).
- **YouVersion reading plans:** ministries publish plans through a partner portal (Biola and others do). The requirements and how long approval takes: no evidence found.
- **Reddit rules:** I could not read the current rules of r/Christianity or r/TrueChristian. r/Christians bans "excessive" self-promotion. Expect direct app links from a new account to be removed.
- **Pinterest:** works for Christian blogs when a verse pin has a searchable title ("Bible verses about…"). For app installs: no evidence found.
- **Newsletters:** small newsletters charge a flat $100–300 a placement (general benchmark). A faith-specific price: no evidence found.
- **Podcasts, Facebook groups, campus ministries, expat churches, Discord:** no evidence found of apps reporting results.
- **Competitors for "Christian friends":** the App Store results are mostly dating apps that add "friendship" (Holy, CDFF, FaithCircle). A non-dating place for Christian friendship looks open.
- **App Store review:** Apple says 90% of submissions are reviewed within 48 hours, but developer forums report waits of a week or more in October and November 2026 ([MacRumors](https://www.macrumors.com/2024/12/02/app-store-review-times-holidays/), [Apple forums](https://developer.apple.com/forums/thread/852627)).

---

## Step 4. The channels

**Assumptions used in every forecast below** (mine, to be replaced with real numbers):

- Payments go live around 10 December, so paying counts cover about 12 days.
- Cold visitors (video, search, ads): 1–2% of installs pay. Warm visitors (a friend, a creator they trust, a personal reply): 3–6%.
- Organic video: 0.1–0.3% of views become installs. No benchmark was found for this.

"Paying" means a member whose trial has converted by 22 December.

### A. Slideshow and short-video accounts (TikTok and Instagram)
- **Do:** run 3 accounts, each with one fixed format, 2 posts a day each. Formats: (1) verse slideshows with the plain-language explanations you already have, with an in-app screenshot on slide 2; (2) screen recordings of walking into the church and lighting a candle; (3) Taya talking to camera about believing and feeling alone in it.
- **Evidence:** Faithy, Bible BFF, Flame, Stackr (links above). All secondhand.
- **Cost:** $0. Taya 8–10 hours a week; agents draft slides and captions.
- **First result:** 3–10 days for a signal. Faithy took months for a first hit.
- **3-week forecast:** 126 posts. Low: 60,000 views × 0.1% = 60 installs, 1 paying. High: 1,000,000 views (one hit) × 0.3% = 3,000 installs, 45 paying.
- **Could go wrong:** no post takes off in three weeks; viewers on Android cannot install; viewers quit at the sign-in wall.

### B. Small Christian creators, gifted not paid
- **Do:** DM 60 women creators with 2K–30K followers who post about faith, moving, loneliness or church hunting. Offer a free year, no script. After Apple approves the subscription, give each a code with free months for followers.
- **Evidence:** Hallow's 10K–100K creators; BibleSwipe's creator deal; small accounts get the highest engagement.
- **Cost:** $0 (free memberships). Taya 4 hours a week; an agent builds the list and drafts each DM.
- **First result:** 5–10 days.
- **3-week forecast:** 60 DMs → 6–9 posts. Low: 6 posts × 1,000 views × 0.5% = 30 installs, 1 paying. High: 9 × 8,000 × 1% = 720 installs, 30 paying.
- **Could go wrong:** few replies in December; creators ask for a fee; posts lack a disclosure (they must say it was gifted).

### C. Your own contacts, one by one
- **Do:** Taya and Jess each message 75 people they know personally. Ask them to try it for 3 days, say what confused them, and leave an App Store rating if they like it.
- **Evidence:** Hallow's first step (10,000 people through personal networks). The solo Bible Word Study developer waited for a 4.8 rating before spending.
- **Cost:** $0. 3 hours each, once.
- **First result:** same day.
- **3-week forecast:** 150 messages → 40–100 installs, 2–10 paying, 15–30 ratings.
- **Could go wrong:** friends install to be kind and never return. Still worth it for the ratings and the feedback.

### D. Answering people who ask how to find Christian friends
- **Do:** find live threads on Reddit, Threads and Facebook groups. Taya writes a real, helpful reply from her own account, and mentions the app once, saying she is one of the two people who made it. Check each community's rules or ask the moderators first. Agents find threads and draft; a person posts.
- **Evidence:** founders' self-reported Reddit results; the bans are just as real.
- **Cost:** $0. Taya 3 hours a week.
- **First result:** 1–3 days.
- **3-week forecast:** 40 replies. Low 20 installs, 1 paying. High 300 installs, 9 paying.
- **Could go wrong:** removals and bans; it reads as an ad. Never automate posting and never post as a pretend user.

### E. A Christmas Eve gathering for people who are alone
- **Do:** host one live voice gathering in the app on Thursday 24 December (for example 8pm Eastern): candles, a reading, a short prayer. Announce it everywhere from 10 December. Run one rehearsal gathering the week before.
- **Evidence:** Hallow's seasonal challenges are its growth engine. For us: untested.
- **Cost:** $0. Taya 4 hours in total. Jess: a two-phone test of gatherings on the public build.
- **First result:** installs from about 15 December; falls after the 22 December goal but gives every other channel something specific to invite people to.
- **3-week forecast:** 20–300 installs, 0–9 paying.
- **Could go wrong:** the room is empty, or audio fails live. Rehearse.

### F. Apple Search Ads, $50 test
- **Do:** exact-match keywords only, for example "prayer journal", "christian friends", "bible journal", "advent devotional", "church community". Start after payments are live.
- **Evidence:** US median $4.06 an install; Bible Chat leans on search ads.
- **Cost:** $50. Jess or Taya 2 hours.
- **First result:** 2–3 days.
- **3-week forecast:** 12–30 installs, 0–1 paying. The point is to learn which words people search and whether those visitors finish onboarding.
- **Could go wrong:** bids too low to get shown; too few installs to read.

### G. Put $30 behind the best organic post
- **Do:** once one post clearly beats the rest, boost that post only.
- **Evidence:** untested for us.
- **Cost:** $30. 30 minutes.
- **3-week forecast:** 4–12 installs, 0 paying. It tells us whether paid viewers behave like organic ones.
- **Could go wrong:** nothing; the cost is capped.

### H. App Store listing (keywords, subtitle, screenshots, ratings)
- **Do:** put "prayer journal" and "Christian friends" style phrases in the subtitle and keyword field; lead the screenshots with the church and the journal verse; ask early users for ratings.
- **Evidence:** general App Store guidance; no numbers for new faith apps found.
- **Cost:** $0. Taya writes, Jess submits with the next build. 3 hours.
- **First result:** 1–2 weeks after approval.
- **3-week forecast:** 20–200 installs, 0–4 paying.
- **Could go wrong:** common words are crowded; rankings move slowly.

### I. Sharing built into the app
- **Do:** make the verse card, friend link and Read Together invite all carry one trusted link to the App Store.
- **Evidence:** untested; these loops are small until there are many users.
- **Cost:** $0. Jess 1 hour for the quick fix.
- **3-week forecast:** 5–60 installs, 0–2 paying.
- **Could go wrong:** too few users for it to matter yet.

### J. Founding-member offer
- **Do:** use the prepared early-access yearly offer ($56 first year in the US) as the launch offer for contacts and creators' followers, with an honest end date.
- **Evidence:** Hallow and Dwell both raised early money from supporters before growth.
- **Cost:** $0. Jess half a day to a day after approval.
- **Effect:** no new installs; it raises the share who pay and brings cash up front (30 members = $1,680 cash, but only about $140 of MRR).
- **Could go wrong:** blocked until Apple approves the subscription.

### K. Ten conversations with young-adult and campus leaders
- **Do:** email 10 leaders (young adults pastors, campus ministers, a church communications person). Ask for 15 minutes and offer their group free access for Lent. Sell nothing.
- **Evidence:** churches move slowly; Hallow's flyers failed.
- **Cost:** $0. Taya 2 hours a week.
- **First result:** 2–6 weeks.
- **3-week forecast:** 0–100 installs, 0–3 paying.
- **Could go wrong:** no replies in December.

### L. People far from home
- **Do:** post where they gather: groups for military spouses, travel nurses, au pairs, international students and expats. One helpful post per group with the Christmas Eve invitation, where rules allow.
- **Evidence:** untested; no evidence found.
- **Cost:** $0. Taya 2 hours a week.
- **3-week forecast:** 10–150 installs, 0–5 paying.
- **Could go wrong:** group rules; posts removed.

### M. A YouVersion reading plan
- **Do:** apply to the partner portal with a 7-day plan, "When you believe but feel alone".
- **Evidence:** other ministries publish plans; approval time unknown.
- **Cost:** $0. Agent drafts, Taya edits, 3 hours.
- **3-week forecast:** 0. This is for Lent.

### N. Pinterest
- **Do:** an agent turns the verse list into pins titled "Bible verses for when you feel alone" and similar, linked to the landing page.
- **Evidence:** works for blogs; no evidence for apps.
- **Cost:** $0. Agent time; Taya 1 hour a week.
- **3-week forecast:** 0–50 installs, 0–1 paying. Slow by nature.

### O. Guesting on small Christian women's podcasts
- **Do:** pitch 15 shows now for January and Lent.
- **Evidence:** Hallow's first creator win was a podcast. Lead time is weeks.
- **3-week forecast:** 0.

### P. Posting the build in public (Threads, X, LinkedIn)
- **Do:** Taya posts the real numbers a few times a week.
- **Evidence:** BibleSwipe's founder does this; it draws creators and other founders more than users.
- **3-week forecast:** 10–100 installs, 0–2 paying.

### Q. Directories
- **Do:** list the app on faith.tools and Product Hunt.
- **Evidence:** untested.
- **Cost:** 1 hour.
- **3-week forecast:** 5–50 installs, 0–1 paying.

### R. New Year: "read the Bible with a friend" (28 December to 10 January)
- **Do:** prepare now; Read Together is built and is a Pro feature.
- **Evidence:** YouVersion's record days are in the first week of January.
- **3-week forecast:** 0 by 22 December. Probably the best two weeks you will have before Lent.

### S. Meta or TikTok install ads with the $100: do not
- 12–40 installs, 0–1 paying, and too little data to learn from.

### T. Church flyers, bulletins and bought email lists: do not
- Hallow tried flyers and they failed; cold lists hurt trust.

### U. Paid newsletter slots: do not (this month)
- A single placement would take the whole budget, with no faith-specific evidence.

---

## Step 5. Ranking, choice and challenge

### Ranked by paying members in 3 weeks per hour and dollar

| Rank | Channel | Installs (low–high) | Paying (low–high) | Cost | Hours a week |
| --- | --- | --- | --- | --- | --- |
| 1 | C. Own contacts | 40–100 | 2–10 | $0 | 6, once |
| 2 | B. Small creators, gifted | 30–720 | 1–30 | $0 | 4 |
| 3 | A. Slideshow and video accounts | 60–3,000 | 1–45 | $0 | 8–10 |
| 4 | D. Answering "Christian friends" threads | 20–300 | 1–9 | $0 | 3 |
| 5 | E. Christmas Eve gathering | 20–300 | 0–9 | $0 | 4, once |
| 6 | J. Founding-member offer | 0 | lifts the others | $0 | Jess 1 day |
| 7 | L. Far-from-home groups | 10–150 | 0–5 | $0 | 2 |
| 8 | H. App Store listing | 20–200 | 0–4 | $0 | 3, once |
| 9 | I. In-app sharing | 5–60 | 0–2 | $0 | Jess 1 hour |
| 10 | K. Leader conversations | 0–100 | 0–3 | $0 | 2 |
| 11 | P. Build in public | 10–100 | 0–2 | $0 | 1 |
| 12 | F. Apple Search Ads test | 12–30 | 0–1 | $50 | 2, once |
| 13 | Q. Directories | 5–50 | 0–1 | $0 | 1, once |
| 14 | N. Pinterest | 0–50 | 0–1 | $0 | 1 |
| 15 | G. Boost best post | 4–12 | 0 | $30 | 0.5 |
| 16 | M, O, R (YouVersion plan, podcasts, New Year) | 0 | 0 | $0 | prepare only |
| — | S, T, U | do not | | | |

### Do now

**Top 3:**
1. **A. Slideshow and video accounts.** The only channel here with a ceiling high enough to matter, and the one every comparable app used.
2. **B. Small creators, gifted.** Borrowed trust, no cash.
3. **C plus D. Talk to people one by one:** your contacts, and people asking online how to find Christian friends. Slow, but it produces the first payers, the first ratings and the words your audience uses.

**Two small tests:**
- **F. Apple Search Ads, $50,** once payments are live.
- **E. The Christmas Eve gathering,** which costs nothing and gives every post a reason to exist.

**Budget:** $50 search ads, $30 boost for the best post, $20 held back.

### Arguing against the top pick

Why the video accounts might fail:

- **The first TikTok posts reached people who could not install.** They brought 12 followers and viewers who asked to download, but the app is not available in Europe yet, and TikTok tends to show a new account's videos to people in the poster's own region first (from memory, not verified today). Until either Europe is opened or the accounts reach US viewers, views cannot become installs. *(Corrected 2 December: the first version of this report wrongly said the TikTok posts got nothing.)*
- **Format discipline still matters:** fixed formats, two posts a day per account, the app visible by slide 2.
- **Faithy needed months for a first hit** with far more accounts. Three weeks may simply be too short.
- **Our first two minutes are long.** A viewer who taps through meets a walk, a sign-in wall and three onboarding steps before any verse. Views may not turn into users.
- **iPhone only**, so many viewers cannot install.
- **Payments are not live**, so the earliest installs cannot pay.

**What to look for in the first 5 days (by Tuesday 8 December):**

| What we see | What it means | What to do |
| --- | --- | --- |
| 30 posts and none above 1,000 views | The hooks are not working | Replace all three hooks; keep the schedule |
| 20,000+ total views but fewer than 10 installs | People watch and do not come | Fix the bio link and the last slide; show the app earlier |
| Installs come but under 40% finish onboarding | The app loses them | Stop pushing traffic; Jess shortens the first two minutes |
| One format gets 3× the views of the others | A winner | Move all three accounts to that format |

If none of the first three rows improves after a second 5-day round, stop daily posting and put the hours into creators and one-by-one conversations.

### What not to do

- **Paid install ads with $100.** Too small to learn from, and a paid member costs about $58.
- **Selling to churches this month.** Slow, several deciders, and we have no codes or group plan. Start ten conversations for Lent and nothing more.
- **Flyers, bulletins, bought church email lists.** Hallow's flyers failed.
- **Pretend-user accounts or automated replies on Reddit.** It gets accounts banned, and for an app about trust it is the wrong way to start. Agents draft; a named person posts and says who they are.
- **Brazil and the US at once.** Two languages halve every hour you have. One market until the format works.
- **Locking the whole app to force payment.** With almost no users and no ratings, it would mostly produce bad reviews.
- **Android.** It would take Jess away from payments, the one thing blocking all revenue.
- **Counting cash as MRR.** A $56 yearly sale is $56 in the bank and under $5 of MRR. Track both.

---

## Step 6. The plan

### This week, day by day

| Day | Jess | Taya | Agents |
| --- | --- | --- | --- |
| **Wed 2 Dec** | Confirm what is in the public build. Find why plans do not load in build 17. Create App Store campaign links, one per channel. | Message 30 people you know. Open two more TikTok accounts and matching Instagram accounts. Pick the Christmas Eve time. | List 80 creators (2K–30K followers). Collect 30 live "Christian friends" threads. Draft 20 slideshows from the verse list. |
| **Thu 3 Dec** | Add the subscription review screenshot. Point the share card and friend link at the App Store campaign link. | Start posting, 2 a day per account. Send 20 creator DMs. Reply to 5 threads. Message 25 more people. | Draft a personal first line for each DM. Draft replies for Taya to rewrite. |
| **Fri 4 Dec** | **Submit the paid build to Apple** with the subscriptions. | 20 creator DMs. 5 replies. Film three talking-to-camera videos. Message the last 20 people. | Draft next week's 40 slideshows. Draft the App Store subtitle and keywords. |
| **Sat 5 Dec** | Build the PostHog funnel dashboard, split by campaign link. | Look at which posts did best and why. Schedule Sunday's posts. | Draft the YouVersion plan and the podcast pitch list. |
| **Sun 6 Dec** | Rest. | Post "It's not too late to start Advent" (second Sunday). Light day. | — |
| **Mon 7 Dec** | Answer Apple if they come back. Two-phone test of a gathering. | Follow up creators who replied. 20 more DMs. 5 replies. Email 10 young-adult leaders. | List far-from-home groups and their rules. |
| **Tue 8 Dec** | Prepare offer codes and the founding-member button, ready for approval. | **Five-day review** with the table above. Announce the Christmas Eve gathering. | Summarise numbers per channel for the review. |

From 9 December: keep the posting schedule, start the $50 search-ads test the day payments go live, send codes to creators, hold a rehearsal gathering around 17 December, and begin New Year content on 21 December.

### Ready-to-use assets

Fill the brackets with true details. Do not send anything that is not true for you.

**1. Message to people you know**

> Hey [name]. Jess and I finally got our app into the App Store. It's a quiet little church on your phone. You light a candle, write to God, and get a verse back.
>
> Would you try it for three days and tell me the first thing that confused you? I'd rather hear it from you than from a stranger.
>
> And if you end up liking it, a rating in the App Store would help us more than anything this month.
>
> [App Store link]

**2. Creator DM**

> Hi [name], I'm Taya. A friend and I made a small app called Grace & Gather. It's for people who believe but feel alone in it.
>
> Your video about [the specific thing she said] is pretty much why we built it.
>
> Can I send you a free year? No script, no strings. If you like it, I'd love for you to show your people, and I can give you free months to hand out. If it's not your thing, no hard feelings.

Follow-up if she says yes:

> Thank you! Here's your access: [how]. We're two people with almost no budget, so I can't pay a proper fee yet. What I can do is free months for your followers and a share of anything that comes through your link once that's set up. If you do post, please say it was gifted so nobody feels tricked.

**3. Reply to someone asking how to find Christian friends**

Only where the rules allow it, from Taya's own account, rewritten each time.

> I was in the same spot [when/where, your real story]. A few things that helped me:
>
> 1. [One practical thing that has nothing to do with the app.]
> 2. [A second one.]
> 3. I should say I'm one of two people building an app for exactly this, Grace & Gather. There's a prayer wall and small live voice gatherings. It's new and still small, so it won't fix this by itself, but you'd be welcome.
>
> Either way, I hope you find your people. It took me [how long].

**4. Three video concepts**

*Concept 1, slideshow (account 1).* "Verses for when…"
- Slide 1 hook: **"Verses for when you believe but feel alone in it"**
- Slide 2: a screenshot of the verse card inside the app.
- Slides 3–5: one verse each, with your one-line plain explanation under it.
- Last slide: "I keep these in an app called Grace & Gather. It's free on iPhone. Link in bio."
- Other hooks for the same format: "Verses for your first Christmas away from home". "Verses for when church feels far away". "What this verse means, in plain words".

*Concept 2, screen recording (account 2).* "POV"
- Text on screen: **"POV: you moved cities and still haven't found a church"**
- Video: the road, the doors opening, lighting a candle, writing one line, the verse appearing. 12–15 seconds, quiet music.
- End text: "A church away from church. Free on iPhone."
- Other hooks: "POV: it's 11pm and you want to pray but don't know how to start". "I light a candle here every night before bed".

*Concept 3, Taya to camera (account 3).*
- Hook, first two seconds: **"Reddit is full of people asking how to find Christian friends. Not dating. Not counselling. Not a sermon."**
- Then: "Two of us built a small place for that. You can pray for a stranger, sit in a live prayer room, or just light a candle and say nothing."
- End: "We're tiny. Come be one of the first. It's called Grace & Gather."
- Other hooks: "I believe in God and I have no Christian friends. Anyone else?" "If you're spending Christmas Eve alone, come sit with us."

**5. Christmas Eve invitation (post and caption)**

> Spending Christmas Eve by yourself this year? Come sit with us.
>
> Thursday 24 December, [time and time zone], inside the Grace & Gather app. Candles, the Christmas reading, a short prayer, a few voices. You can keep your mic off the whole time.
>
> Free. iPhone. Link in bio.

**6. Email to a young-adults or campus leader (for Lent)**

> Subject: for the ones who drift over Christmas break
>
> Hi [name],
>
> I'm Taya. A friend and I built a small app called Grace & Gather for people who believe but feel alone in it: students home for break, people who just moved, people between churches.
>
> I'm not selling anything. I'd like 15 minutes to show you and hear what you'd change. If it's useful, your group can have it free through Lent.
>
> Would a short call next week work?
>
> Taya

### What to measure

| Channel | Measure | Double down | Stop |
| --- | --- | --- | --- |
| A. Video accounts | Views per post; installs per 10,000 views (from campaign links) | One format at 3× the others, or 10+ installs per 10,000 views | See the five-day table; two failed rounds |
| B. Creators | Replies per 20 DMs; installs per post | 3+ yeses per 20 DMs; a post that brings 30+ installs → ask that creator for a series | Under 1 yes per 20 after 60 DMs → change who you approach |
| C. Own contacts | Installs, ratings, day-3 return | Anyone who comes back on day 3 → ask them to invite one friend | Done after 150 messages |
| D. Thread replies | Replies kept up; installs | 5+ installs from one reply → more in that community | Two removals or one ban in a community → leave it |
| E. Christmas Eve | Sign-ups, people in the rehearsal room | 10+ people in the rehearsal → make it weekly | Fewer than 3 in the rehearsal → run it as a small invited group |
| F. Search ads | Cost per install; share who finish onboarding | Under $3 an install and 50%+ finish onboarding → ask for more budget | Over $6 an install after $25 → stop |
| Whole funnel (PostHog) | Install → signed in → onboarding done → first entry → paywall seen → trial → paid | 40%+ of installs reach a first entry; 5%+ start a trial | Under 25% reach a first entry → fix the app before adding traffic |

### What Jess needs to build or change, in order

| # | Change | Why | Effort |
| --- | --- | --- | --- |
| 1 | Get payments live: fix plan loading, add the review screenshot, submit the build with the subscriptions, switch on after approval | Nothing earns until this is done | 1–2 days, then Apple review |
| 2 | Confirm the public build includes the share card, Advent, evening reminder and paywall; if not, they ship with #1 | Videos must show what people will get | 1 hour to check |
| 2a | Open the app in Europe: complete Apple's trader status for the EU in App Store Connect, and check which countries are switched on under Availability | The people already asking to download are there | About 1 hour, then Apple's verification |
| 3 | App Store campaign links per channel (video accounts 1–3, creators, contacts, threads, search ads) and a PostHog dashboard | To know what works | 2–3 hours |
| 4 | "How did you hear about us?" one-tap question in onboarding | The only reliable way to see organic sources | Half a day |
| 5 | Share card, friend link and Read Together invite all use the App Store campaign link | Trust, and tracking of in-app sharing | 1 hour |
| 6 | After approval: offer codes for creators and the founding-member yearly button (`GRACE30`) | Lets creators give something; raises conversion | 1 day |
| 7 | New subtitle, keywords and screenshots in the App Store | Search installs | 2 hours, with the build |
| 8 | Two-phone test of gatherings on the public build | The Christmas Eve gathering depends on it | 2 hours |
| 9 | Only if the funnel shows under 25% reaching a first entry: shorten the first two minutes (skip the tour, land on the journal, or show a first verse before sign-in) | Cold traffic will not wait | 2–3 days |
| 10 | Later: universal links, a leader page and group codes for churches | Needed for Lent, not now | Several days |

---

## Sources

Faith apps
- Hallow: [Starter Story](https://www.starterstory.com/stories/how-we-started-the-first-ever-catholic-meditation-app), [Consumer Startups](https://www.consumerstartups.com/p/hallow-building-a-9-figure-prayer-app), [Catholic Witness](https://www.catholicwitness.org/hallow-app-co-founder-shares-his-journey-helping-others-build-a-daily-habit-of-prayer/), [Hallow for parishes](https://hallow.com/communities/parishes/)
- Dwell: [Kicktraq](https://www.kicktraq.com/projects/47059836/dwell-scripture-listening-app/)
- Glorify: [a16z](https://a16z.com/?p=16429)
- Lectio 365: [Lectio 365](https://lectio365.com/?p=2746)
- YouVersion: [Religion News](https://religionnews.com/2018/07/26/with-330-million-downloads-top-bible-app-celebrates-10-years/), [ChurchLeaders](https://churchleaders.com/news/503794-youversion-bible-app-breaks-download-record.html)
- Pray.com: [RevenueCat interview](https://www.revenuecat.com/blog/growth/ryan-beck-pray-com-sub-club), [TechCrunch](https://techcrunch.com/2017/06/29/pray-com-a-community-building-app-for-faith-organizations-raises-2m-in-seed-funding)
- Bible Chat: [Appfigures](https://appfigures.com/resources/insights/20250418?f=5), [MUA Show](https://mobileuseracquisitionshow.com/episode/%E2%9C%9D%EF%B8%8Fdeconstructing-bible-chats-3-6m-ad-engine-faith-emotion-transformation-%E2%9C%9D%EF%B8%8F/), [RocketShip HQ](https://www.rocketshiphq.com/i-deconstructed-1000-biblechat-reviews-and-160-ad-creatives-heres-how-id-2x-their-creative-led-growth/)
- Faithy and Bible BFF: [Social Growth Engineers, Faithy](https://www.socialgrowthengineers.com/faithy-bible-app-goes-from-0-to-20k-mrr-in-90-days), [Social Growth Engineers, Bible BFF](https://www.socialgrowthengineers.com/newly-released-gen-z-bible-is-now-a-60k-mrr-app)
- Solo developers: [Bible Word Study, X post](https://x.com/rdominguezibar/status/2115466085419937857), [BibleSwipe, Stringers](https://stringers.io/en/apps/ios_6791399960.html)

Other small apps
- [Flame, Stork](https://www.stork.ai/blog/how-5-phones-built-a-10kmonth-app), [Stackr, BigGo](https://finance.biggo.com/news/ae010b23f566e07b), [YC social app, TechCrunch](https://techcrunch.com/2025/09/24/these-yc-founders-pivoted-5-times-before-building-a-social-app-that-nabbed-300k-users-and-over-1m-arr-in-6-months), [Reddit first users, Indie Hackers](https://www.indiehackers.com/post/how-i-got-my-first-100-users-via-reddit-8639b39777)

Churches
- [Michael Visser](https://www.michaelhvisser.com/articles/selling-to-churches), [scrap.io](https://scrap.io/church-marketing-email-list), [RightNow Media pricing](https://www.rightnowmedia.org/us/pricing), [Text In Church](https://www.textinchurch.com/blog/facebook-group)

Paid ads and benchmarks
- [makeappads](https://makeappads.com/guides/app-install-ads-cost), [RocketShip HQ on TikTok vs Meta](https://www.rocketshiphq.com/tiktok-ad-pricing-vs-meta-google/), [AppTweak Apple Ads benchmarks](https://www.apptweak.com/en/aso-blog/apple-ads-benchmarks), [Airbridge](https://www.airbridge.io/en/blog/cost-per-trial-cost-per-subscription-subscription-app-ua-metrics), [Tryvizup](https://www.tryvizup.com/blog/meta-ads-minimum-budget-requirements-2026)
- [RevenueCat 2026 benchmarks](https://www.revenuecat.com/blog/growth/subscription-app-trends-benchmarks-2026), [RevenueCat on trial length](https://www.revenuecat.com/blog/growth/free-trial-length)

Creators
- [Brands for Creators](https://brandsforcreators.com/find/christian-influencers), [virev](https://virev.ai/blog/christian-influencers), [Content Rewards](https://contentrewards.com/articles/ugc-creator-rates)

Other
- [Christianity Today on Bible reading](https://www.christianitytoday.com/2025/11/bible-reading-is-up-among-gen-z-millennials/), [MacRumors on holiday review times](https://www.macrumors.com/2024/12/02/app-store-review-times-holidays/), [Apple developer forums](https://developer.apple.com/forums/thread/852627)

App facts: this repository at commit `b322bf9`, especially `docs/product/pro-membership-paywall.md`, `docs/operations/analytics-funnel.md`, `docs/operations/testflight-2026-11-30.md`, `mobile/src/components/ProPaywall.tsx`, `mobile/src/components/ShareVerse.tsx`, `mobile/src/lib/friends.ts`.
