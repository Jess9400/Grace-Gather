# Bible Study Pro: redesign prototype (30 Nov 2026)

A tap-through prototype of a calmer Pro study area. Open `index.html` in a
browser: switch between a Pro and a free member, try six journeys, and read
"What changed on this screen" beside the phone.

The published page also has a before-and-after view, with real screenshots of
today's app next to each new screen:
https://claude.ai/artifact/3bGniLhnVscwXUxA6Bboic

Nothing here is built into the app yet. It is a design reference to come back
to; nothing in the build or the website uses this folder.

## Why it was made

The owner tried Pro on 30 Nov 2026 and found it hard to know where to press,
what would happen and what they could do. A walk through every screen found:

- **Hard to find.** The only door from the Bible tab is a small gold "PRO"
  pill, and the Pro screen is titled "Bible Study", like the tab.
- **Offers instead of answers.** The Pro offer opens on entering Pro and again
  on almost every tap; nothing marks which buttons are Pro.
- **Tools named for something else.** "Words" searches the whole dictionary
  (and says "No matching words" before anything is typed); the verse's own
  Greek is under "Parallel reading". "Context" opens the free Deeper page,
  labelled "DEEPER". Tools open three different ways (sheet, page, floating
  box).
- **Buttons that look like labels.** Read · Reflect · Pray are buttons. In the
  devotional, "2026-11-30 · Read" reads like a status; there is no Back and no
  step count.
- **Plans.** Sixteen nearly identical book pictures, Bible in a Year last,
  filters cut off at the screen edge, and the plan page titled "Reading plans".
- **Small frictions.** Raw dates ("2026-11-30 · Not read"), a "Try again" with
  no message, four notebook tabs on two lines with Previous/Next pages, and a
  list of 66 books to choose a passage.
- **A crash, fixed separately in #289.** Ask AI, My study notebook and Read
  together each rendered a bare space inside a View, which stops the screen on
  iPhone.

## The redesign in short

1. The Bible tab gets one switch: **Read · Today · Plans**.
2. **One page for every verse**, wherever it is tapped (reader, plan,
   devotional): Simple and Deeper (free), then Pro tools that say what they do
   (Original words, What Christians teach, Ask about this verse), then the
   person's note, then Talk about it.
3. **Today** shows one next step per card: Begin the devotional, Read Mark 3,
   your week, a friend's invitation.
4. **The devotional** is a guided flow: "Step 2 of 4 · Reflect", Back and Next,
   a calm finish.
5. **Plans** are a short list with the current plan first and Bible in a Year
   featured; the plan page says what you will read and explains reading with a
   friend.
6. **Free members see small locks before they tap.** The offer appears only on
   a locked tap; "Not now" returns to the same place.

## Open questions before building

- Is Read · Today · Plans in the Bible tab, and one page per verse, the right
  direction? (Owner liked the prototype; Jessica built Pro and should agree.)
- Should free members be able to read today's devotional verse with Begin
  locked, as in the prototype?
- Build in stages, each tested in TestFlight: the verse page and locks first.
