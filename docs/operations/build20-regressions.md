# Build 20 journal gates and confession follow-up

## Corrections prepared on 3 December 2026

- A new guided entry checks its actual account allowance on opening and again
  on submission. When exhausted, the composer is replaced by the journal-specific
  reset message and membership action. The existing draft is retained. Status
  refreshes after closing checkout, account changes, foregrounding and midnight.
- A server quota rejection ends submission before saving or resolving a curated
  fallback. Successful guidance and its response are saved together. Transient
  provider failures retain the existing permitted-entry fallback behavior.
- The paywall remains one sheet. Removed the separate numeric Pro notice that
  replaced it after account status loaded. Free accounts have a pinned real App
  Store checkout action; current Pro subscribers see the limit and return action,
  without being asked to buy the same subscription again. Counts stay inline.
- The old limit notice's My Journal action opened `/library`, the legacy
  **Courses and books** screen. It was a navigation error, not generated advice.
  The replacement journal action opens `/history`.
- Study tools verify access before mounting a native modal, including chapter
  Theology. The pressed tile indicates loading, ignores duplicate taps and cancels
  stale navigation. Defensive chapter/legacy Theology gates also keep their
  native modal hidden until access is allowed. Membership lookup times out with
  the existing retry path instead of hanging forever.
- Preview/Edit resolve in all four languages for Catholic/Orthodox comfort too.
  The iPhone recorder keeps the elapsed duration across stop and reopening;
  older recordings without duration metadata omit the timer rather than show
  a fabricated zero-second duration.
- My submissions/Offer comfort refresh while visible and on returning to the
  foreground. Failure to clean up an uploaded local recording cannot turn an
  already successful submission into an apparent publication error.

## Live investigation (read-only)

The two recent audio confessions and audio comfort reply checked on 3 December
were present with **approved** status. Automatic approval means they need not
appear in the pending moderator queue. Authors are deliberately excluded from
their own Offer comfort list; their submission belongs in My burdens/confessions.
No journal, confession text or audio was opened for this investigation.

Public enforcement remains OFF. Account plan names in an old checklist are not
authoritative: inspect Profile → Membership on the account used for each test.
At investigation time, the two controlled non-admin accounts had changed plans:
`jesswei1994@icloud.com` was Free and `ciphernomad05@gmail.com` was Pro.

No backend migration or Edge Function deployment is required by this patch.
The server's existing atomic reservations remain authoritative. These client
fixes need a replacement iPhone build; a website deploy cannot update build 20.

## Replacement-build regression checks

- [ ] Enforced Free account, quota exhausted before opening: no new composer,
  one dismissible membership sheet, monthly/yearly selection and checkout visible.
- [ ] Quota consumed elsewhere after composer opens: submit is denied, draft
  preserved, no new saved entry, verse or action generated after closing checkout.
- [ ] Upgrade from the blocked composer: closing successful checkout refreshes
  allowance and permits writing without signing out or restarting.
- [ ] Pro account, entries exhausted and/or replies exhausted: no numeric second
  sheet, no extra subscription purchase, existing entries remain readable.
- [ ] Follow-up and entry pools remain separate: Pro has 3 entries and 3 replies
  total per day; Free has 1 entry and 1 reply. Admin exemption remains intentional.
- [ ] Midnight/foreground/account switch refreshes the composer without losing
  a draft or leaking another account's allowance.
- [ ] Free account → Pro → Whole chapter → each tool: loading is visible, paywall
  opens, X dismisses it, page remains responsive, protected contents stay gated.
- [ ] Paid/admin chapter tools and old Theology links still open appropriate
  content; leaving during a check never opens a late modal on another page.
- [ ] Record confession and comfort (10s and 1min): nonzero saved duration,
  localized Preview button, playback, submit once, truthful success status.
- [ ] Own post appears in My submissions; another eligible account sees approved
  posts in Offer comfort. Moderator queue shows only content requiring review.
- [ ] Check visible lists refresh when a pending post is approved elsewhere.

Do not submit the app for App Store review without Jessica's instruction.

## Follow-up verification and widget spacing (4 December 2026)

The live `reserve_journal_allowance` function was exercised with two synthetic
non-admin accounts inside a rollback-only subtransaction. Free accepted one
entry and one follow-up, then rejected the next of each. Pro accepted three
entries and three follow-ups, then rejected the next of each. Free study was
rejected with `pro_required`; Pro accepted 60 study requests and rejected the
61st with `study_monthly_limit`. Synthetic users, entitlements and request rows
were verified absent afterward. No real quota, subscription or journal changed.
Anonymous and normal authenticated roles cannot execute the reservation RPC;
only the service role can. The two live AI functions' purchase/quota helpers
match the repository. Public enforcement is still OFF; two controlled accounts
have time-limited enforcement, and admin exemptions remain intentional.

Catholic/Orthodox parallel reading retains their selected wording where a
verified mapping exists and uses the common original-language dataset. This is
not universal canon/numbering coverage: unmatched Septuagint/Psalm divisions
and books absent from the dataset are not silently paired with another verse.
The existing unmatched notice and independent original-text selector remain.

The widget's medium verse font is reduced from 21pt to 19pt; small verse fonts
from 14/17pt to 13/16pt. Additional inner padding is 4pt on small and 8pt
horizontal/6pt vertical on medium, beyond WidgetKit's system margins. Removing
the verse's forced intrinsic height lets minimum scaling work within available
height. Branding, background, selection and daily schedule are unchanged.
Swift parsing, 31 focused widget/gate/chapter tests, typecheck and lint passed.
Small/medium device appearance remains a next-build check, not a verified
iPhone screenshot. This patch does not deploy a new binary or enable limits.
