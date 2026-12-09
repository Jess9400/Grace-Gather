import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = (file) => readFileSync(root + file, "utf8");
const data = JSON.parse(read("src/lib/week-together.json"));
const ts = createRequire(import.meta.url)("../node_modules/typescript");
const load = (file, deps = {}) => {
  const module = { exports: {} };
  runInNewContext(ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, resolveJsonModule: true } }).outputText,
    { module, exports: module.exports, require: (id) => deps[id] ?? {} });
  return module.exports;
};
const week = load("src/lib/week-together.ts", { "./week-together.json": data });
const copy = load("src/lib/week-copy.ts");

test("every topic has seven days, each with a question, a step toward someone, and a verse, in every language", () => {
  assert.deepEqual(data.languages, ["en", "pt"]);
  for (const [id, topic] of Object.entries(data.topics)) {
    assert.equal(topic.days.length, 7, id);
    for (const lang of data.languages) {
      assert.ok(topic.title[lang] && topic.lead[lang], `${id} ${lang}`);
      topic.days.forEach((day, i) => {
        for (const part of [day.name, day.question, day.then, day.verse.ref, day.verse.text])
          assert.ok(part[lang]?.trim(), `${id} day ${i + 1} ${lang}`);
        assert.match(day.question[lang], /\?/, `${id} day ${i + 1} ${lang} asks something`);
      });
    }
  }
  assert.equal(week.weekTopic("lonely", "pt").days[0].question, "De onde você escreve, e o que fez você escolher este grupo?");
  assert.equal(week.weekTopic("nothing", "en"), null);
  // Other languages wait for their own questions rather than showing English.
  assert.equal(week.weekLanguage("ru"), null);
  assert.equal(week.weekLanguage("es"), null);
  assert.equal(week.weekLanguage("pt"), "pt");
});

test("the day of the week follows the person's own calendar, from 1 to 7", () => {
  const at = (s) => new Date(s);
  assert.equal(week.weekDayNumber("2026-12-07", at("2026-12-07T08:00:00")), 1);
  assert.equal(week.weekDayNumber("2026-12-07", at("2026-12-07T23:59:00")), 1);
  assert.equal(week.weekDayNumber("2026-12-07", at("2026-12-09T00:01:00")), 3);
  assert.equal(week.weekDayNumber("2026-12-07", at("2026-12-13T21:00:00")), 7);
  // West of UTC the room opens on Sunday evening; that is still day 1. A slow close stays on day 7.
  assert.equal(week.weekDayNumber("2026-12-07", at("2026-12-06T21:00:00")), 1);
  assert.equal(week.weekDayNumber("2026-12-07", at("2026-12-15T09:00:00")), 7);
});

test("the card says how close a group is to opening", () => {
  assert.equal(copy.weekFormingLine("en", 0), "Be the first. It opens with 4.");
  assert.equal(copy.weekFormingLine("en", 2), "2 are in. It opens with 4.");
  assert.equal(copy.weekFormingLine("en", 3), "3 are in. One more and it opens.");
  assert.equal(copy.weekFormingLine("en", 5), "5 are in. It is opening now.");
  assert.equal(copy.weekCopy("en", "opensAtFour"), "Opens with 4");
  assert.doesNotMatch(read("src/lib/week-copy.ts"), /Monday|segunda-feira/);
  assert.equal(copy.weekFormingLine("pt", 3), "3 já entraram. Falta só mais uma pessoa.");
  assert.equal(copy.weekFormingLine("en", 1), "1 person is in. It opens with 4.");
  assert.equal(copy.weekFormingLine("pt", 1), "1 pessoa já entrou. Abre com 4.");
  assert.equal(
    copy.weekCopy("en", "keepBody", { n: 3 }),
    "If at least four of you say yes, the group stays open another week for those who want to stay. Said yes so far: 3.",
  );
});

test("the calendar page is for gatherings; groups have their own page; Your people has joined groups", () => {
  const discover = read("src/app/(tabs)/explore.tsx");
  const gatherings = read("src/app/gather-calendar.tsx");
  const cards = read("src/components/GatheringGroups.tsx");
  assert.match(discover, /value: "all", label: tr\("Testimonies & stories"\) \},\s*\{ value: "discussions", label: tr\("Discussions"\) \},\s*\]/);
  assert.doesNotMatch(discover, /WeekCard|"groups"/);
  assert.match(read("src/app/entry/[id].tsx"), /selectedAction === "A19" \? \{ category: "all" \}/);
  assert.match(cards, /const topics = state \? ids\.flatMap/);
  assert.match(cards, /params: \{ topic, stage \}/);
  assert.match(cards, /typeLabel=\{say\("chatGroup"\)\}/);
  assert.doesNotMatch(cards, /<Subheading|yourGroups/);
  assert.match(read("src/components/GatherPhotoCard.tsx"), /<CategoryTag label=\{typeLabel\}/);
  assert.match(gatherings, /<GatheringCalendar[\s\S]*?\["upcoming", "live", "mine"\]/);
  assert.doesNotMatch(gatherings, /useGatheringGroups|suggestGroup/);
  assert.match(gatherings, /usePagination\(sessionCards, 5\)/);
  const groups = read("src/app/groups.tsx");
  assert.match(groups, /useGatheringGroups\(lang \? "live" : null, search\)/);
  assert.match(groups, /useGatheringGroups\(lang \? "upcoming" : null, search\)/);
  assert.match(groups, /router\.push\("\/week-suggest"\)/);
  assert.match(read("src/app/(tabs)/gatherings.tsx"), /onLink=\{\(\) => router\.push\("\/groups"\)\}/);
  assert.match(read("src/app/_layout.tsx"), /"gather-calendar",\s*"groups",/);
  assert.match(read("src/components/GatheringSessionCard.tsx"), /typeLabel=\{c\("liveSessionType"\)\}/);
  assert.match(read("src/components/GatheringSessionCard.tsx"), /<GatherPhotoCard[\s\S]*?banner=\{gatheringCoverSource/);
  assert.match(read("src/app/(tabs)/_layout.tsx"), /"gatherings",\s*churchCopy\(profile\.language, "gather"\),\s*"calendar-outline"/);
  const yourGroups = read("src/components/WeekCard.tsx");
  assert.match(read("src/components/PersonalGroups.tsx"), /onPress=\{\(\) => router\.push\("\/groups"\)/);
  assert.doesNotMatch(yourGroups, /weekTopicIds/);
  assert.match(gatherings, /<GatheringSessionCard[\s\S]*?onPress=\{\(\) => openGathering\(g\.id\)\}/);
  const detail = read("src/app/gathering/[id].tsx");
  assert.match(detail, /onPress=\{\(\) => void act\("reserve"\)\}/);
  assert.match(detail, /onPress=\{\(\) => void act\("leave"\)\}/);
  assert.doesNotMatch(gatherings, /LiveSessionCarousel|WeekCard/);
});

test("joining the selected group still requires age confirmation and keeps people safe", () => {
  assert.match(read("src/app/_layout.tsx"), /"week",\s*"week-people",/);
  const screen = read("src/app/week.tsx");
  assert.match(screen, /weekTopic\(topicParam, lang\)/);
  assert.match(screen, /weekCommand<\{ groupId\?: string \}>\("join", \{\s*topic: topic\.id, language: lang, stage, multipleGroups: true/);
  assert.match(screen, /const ready = isAdult && !!displayName && !liveClosed;/);
  assert.match(screen, /if \(needsSupport\(text\)\) setSupport\(true\);/);
  assert.match(screen, /\{support && <HelpLine gentle \/>\}/);
  assert.match(screen, /weekSafety\("report", m\.id\)/);
  assert.match(screen, /weekSafety\("block", m\.id\)/);
  // Friends are requested the ordinary way; nothing picks or matches people.
  const people = read("src/app/week-people.tsx");
  assert.match(people, /weekCommand\("befriend", \{ member: m\.key, \.\.\.weekRoomParams\(groupId\) \}\)/);
  assert.doesNotMatch(screen + people, /match|chose each other/i);
  // Nobody is tracked for what they write: only that they joined, and the topic.
  assert.match(screen, /track\("week_joined", \{ topic: topic\.id \}\);/);
});

test("group links select the requested membership and never fall back to another room", () => {
  const first = { id: "first", topic: "lonely", language: "en", status: "open" };
  const second = { id: "second", topic: "grief", language: "en", status: "forming" };
  const state = { mine: first, groups: [first, second] };
  assert.equal(week.selectWeekGroup(state), first);
  assert.equal(week.selectWeekGroup(state, "second"), second);
  assert.equal(week.selectWeekGroup(state, "missing"), undefined);
  assert.equal(week.selectWeekGroup(state, undefined, "grief", "upcoming", "en"), second);
  assert.equal(week.selectWeekGroup(state, undefined, "grief", "live", "en"), undefined);
  assert.equal(week.selectWeekGroup({ mine: first }, undefined, "lonely"), first);
});

test("new answers are those written by others since the group was last opened", () => {
  const mine = { status: "open", ended: false, latestAt: "2026-12-09T10:00:00.5+00:00" };
  assert.equal(week.weekHasNew(mine, ""), true);
  assert.equal(week.weekHasNew(mine, "2026-12-09T09:00:00+00:00"), true);
  assert.equal(week.weekHasNew(mine, "2026-12-09T10:00:00.5+00:00"), false);
  assert.equal(week.weekHasNew({ ...mine, latestAt: null }, ""), false);
  assert.equal(week.weekHasNew({ ...mine, ended: true }, ""), false);
  assert.equal(week.weekHasNew({ ...mine, status: "forming" }, ""), false);
  assert.equal(week.weekHasNew(null, ""), false);
  // An older server that does not send the time simply shows nothing.
  assert.equal(week.weekHasNew({ status: "open", ended: false }, ""), false);
});

test("answers are counted by person and by day", () => {
  const m = (key, at) => ({ key, created_at: at });
  const list = [m("a", "2026-12-07T10:00:00"), m("a", "2026-12-07T11:00:00"), m("b", "2026-12-08T09:00:00"), m("a", "2026-12-08T12:00:00")];
  assert.equal(week.weekAnsweredOn(list, "2026-12-07", 1), 1);
  assert.equal(week.weekAnsweredOn(list, "2026-12-07", 2), 2);
  assert.equal(week.weekAnsweredOn(list, "2026-12-07", 3), 0);
});

test("Your people has Groups and Friends; a discussion link still opens on its own; accessible from Profile", () => {
  const friends = read("src/app/friends.tsx");
  assert.match(friends, /\["groups", communityCopy\(profile\.language, "chatGroups"\), groupUnread\],\s*\["friends", c\("Friends"\), friendUnread \+ requestCount\],/);
  assert.doesNotMatch(friends, /\["discussions", c\("Discussions"\)/);
  assert.match(friends, /\{view !== "discussions" && \(\s*<View accessibilityRole="tablist"/);
  // Friend chats are the Friends tab, not a second list; older links to them still land there.
  assert.doesNotMatch(friends, /"Group chats"|"Friend chats"|chatTab/);
  assert.match(friends, /params\.view === "friendChats"\) \{\s*setView\("friends"\);/);
  assert.match(read("src/lib/community-copy.ts"), /chatGroups: \["Groups", "Grupos", "Grupos", "Группы"\]/);
  const discussions = read("src/components/Discussions.tsx");
  assert.match(discussions, /own\(topic\) \|\| topic\.replies\.some\(own\)/);
  assert.doesNotMatch(discussions, /setFilter|initialFilter/);
  // Older links can still open friend management, a direct chat, or a discussion.
  assert.match(friends, /params\.view === "friends" \|\| params\.view === "find" \|\| !!params\.add\s*\? "friends"/);
  assert.match(friends, /\? "friends"\s*:\s*"groups",/);
  assert.match(read("src/components/AccountMenuContent.tsx"), /pathname: "\/friends", params: \{ view: "friends" \}/);
  assert.match(read("src/app/week-people.tsx"), /params: \{ view: "friends", requests: "1" \}/);
});

test("the conversation is marked by day, and the last day points to the people", () => {
  const screen = read("src/app/week.tsx");
  assert.match(screen, /dayOf\(shown\[i - 1\]\) !== dayOf\(m\)\) \? dayMark\(dayOf\(m\)\)/);
  assert.match(screen, /\{day === 7 && !mine\.ended && people\("keepInTouch"\)\}/);
  assert.match(screen, /\{people\("keepInTouchEnded"\)\}/);
  assert.match(screen, /void markWeekSeen\(latestAt\)/);
  assert.match(screen, /if \(readIds\) void markGroupMessagesRead/);
  assert.match(screen, /if \(!state\.name && displayName\) await setWeekName\(displayName\)/);
});

test("suggested groups have a title and one line, no daily questions, and appear only once approved and open", () => {
  week.rememberSuggestedTopics({
    "s-abcdefabcdef": { title: "New in Lisbon", lead: "For anyone who moved here.", language: "en", open: true },
    "s-111111111111": { title: "Grupo antigo", lead: "", language: "pt", open: true },
    "s-222222222222": { title: "Closed one", lead: "", language: "en", open: false },
  });
  const idea = week.weekTopic("s-abcdefabcdef", "en");
  assert.equal(idea.title, "New in Lisbon");
  assert.equal(idea.suggested, true);
  assert.equal(idea.days.length, 0);
  assert.equal(week.weekTopic("lonely", "en").suggested, false);
  // The list: built-in topics, then open suggestions in this language only.
  assert.deepEqual([...week.weekTopicIdsFor("en")], [...week.weekTopicIds, "s-abcdefabcdef"]);
  assert.deepEqual([...week.weekTopicIdsFor("pt")], [...week.weekTopicIds, "s-111111111111"]);
  // A closed group a member was in still has its title.
  assert.equal(week.weekTopic("s-222222222222", "en").title, "Closed one");
  assert.equal(week.weekTopic("s-unknown00000", "en"), null);
});

test("the group screens work without daily questions, and the closest groups to opening come first", () => {
  const screen = read("src/app/week.tsx");
  assert.match(screen, /const today = mine\.week === 1 \? topic\.days\[day - 1\] \?\? null : null;/);
  assert.match(screen, /const daily = mine\.week === 1 && topic\.days\.length > 0;/);
  assert.match(screen, /topic\.suggested && topic\.lead \? topic\.lead : say\("openWeek"\)/);
  assert.match(read("src/components/WeekCard.tsx"), /topic\.days\[day - 1\]\?\.question \?\? \(topic\.lead \|\| topic\.title\)/);
  const list = read("src/components/GatheringGroups.tsx");
  assert.match(list, /\(state\.forming\[b\.id\]\?\.count \?\? 0\) - \(state\.forming\[a\.id\]\?\.count \?\? 0\)/);
  assert.match(list, /weekTopicIdsFor\(language\)/);
});

test("members suggest a group from Gather; moderators review ideas in Admin", () => {
  assert.match(read("src/app/groups.tsx"), /title=\{say\("suggestGroup"\)\} onPress=\{\(\) => router\.push\("\/week-suggest"\)\}/);
  assert.match(read("src/app/_layout.tsx"), /"week-people",\s*"week-suggest",/);
  const form = read("src/app/week-suggest.tsx");
  assert.match(form, /weekSuggest\("suggest", \{ title: title\.trim\(\), lead: lead\.trim\(\), language: lang, multipleGroups: true \}\)/);
  assert.match(form, /const ready = isAdult && !!name && title\.trim\(\)\.length >= 3 && !waiting && !busy;/);
  // Group ideas have their own line on the Admin dashboard, with a count.
  const admin = read("src/app/admin/index.tsx");
  assert.match(admin, /\["groupIdeas", \{ en: "Group ideas", pt: "Ideias de grupos", es: "Ideas de grupos", ru: "Идеи групп" \}\[profile\.language\]\]/);
  assert.match(admin, /weekSuggest<unknown\[\]>\("review_list"\)\s*\.then\(\(list\) => setGroupIdeas\(Array\.isArray\(list\) \? list\.length : 0\)\)/);
  assert.match(admin, /queue === "groupIdeas" \? \(\s*<Screen><GroupSuggestionsReview always \/><\/Screen>/);
  assert.doesNotMatch(read("src/components/ChatSafetyReports.tsx"), /GroupSuggestionsReview/);
  assert.match(read("src/components/GroupSuggestionsReview.tsx"), /weekSuggest\("review", \{ id, approve \}\)/);
  const listener = read("src/components/ModeratorPushListener.native.tsx");
  assert.match(listener, /screen === "groups"\) router\.push\("\/groups"\)/);
  assert.equal(copy.weekCopy("en", "suggestGroup"), "Suggest a group");
  assert.equal(copy.weekCopy("pt", "suggestGroup"), "Sugerir um grupo");
});

test("the Gather tab shows your people, a group, the next gatherings and a discussion, each in its own shape", () => {
  const hub = read("src/app/(tabs)/gatherings.tsx");
  const order = ["say(\"people\")", "say(\"groups\")", "say(\"gatherings\")", "say(\"discussions\")"].map((k) => hub.indexOf(`label={${k}}`));
  assert.ok(order.every((i, n) => i > 0 && (n === 0 || i > order[n - 1])), "people, groups, gatherings, discussions in that order");
  // A group: your own group (candles and today's question), or the group closest to opening, with the church picture.
  assert.match(hub, /if \(mine\?\.status === "open"\)/);
  assert.match(hub, /\(state\.forming\[b\]\?\.count \?\? 0\) - \(state\.forming\[a\]\?\.count \?\? 0\)/);
  assert.match(hub, /<WeekArt tradition=\{tradition\} view=\{weekArtView\(topic\.id\)\} crossAt=\{102\} style=\{s\.groupArt\}>/);
  // Each permanent topic shows its own part of the church; the first keeps the cross.
  const art = read("src/components/WeekArt.tsx");
  assert.match(art, /const TOPIC_VIEW: Record<string, WeekArtView> = \{ "new-to-faith": "table", friends: "pews" \};/);
  assert.match(art, /if \(!topicId\.startsWith\("s-"\)\) return "cross";/);
  assert.match(art, /top: Math\.max\(lowest, Math\.min\(0, crossAt - height \* FOCUS\[key\]\[view\]\)\)/);
  assert.match(read("src/components/GatheringGroups.tsx"), /view=\{weekArtView\(topic\.id\)\}/);
  for (const id of ["new-to-faith", "friends"]) assert.ok(data.topics[id], id);
  // Nothing in a group asks people to pick each other out in front of everyone.
  assert.doesNotMatch(JSON.stringify(data.topics), /as a friend|como amigo/i);
  // Gatherings: the next two, as dated rows; the calendar is one tap away.
  assert.match(hub, /\.slice\(0, 2\)/);
  assert.match(hub, /onLink=\{\(\) => router\.push\("\/gather-calendar"\)\}/);
  // A featured discussion opens its thread. The section link opens the personal list.
  assert.match(hub, /<Image source=\{scene\} style=\{s\.thumb\}/);
  // "All" opens every discussion; My discussions is one tap from there.
  assert.match(hub, /link=\{say\("all"\)\}\s*onLink=\{\(\) => router\.push\("\/all-discussions"\)\}/);
  const everyone = read("src/app/all-discussions.tsx");
  assert.match(everyone, /<PublicDiscussions\s+back/);
  assert.match(everyone, /router\.push\("\/discussions"\)/);
  assert.match(read("src/app/_layout.tsx"), /"all-discussions",/);
  // Group cards are a little shorter than gathering cards.
  assert.match(read("src/components/GatheringGroups.tsx"), /view=\{weekArtView\(topic\.id\)\}\s+compact/);
  assert.match(read("src/components/GatherPhotoCard.tsx"), /artCompact: \{ minHeight: 216 \}/);
  assert.match(hub, /router\.push\(\{ pathname: "\/discussion", params: \{ topic: topic\.id \} \}\)/);
  assert.match(read("src/app/_layout.tsx"), /"groups",\s*"discussions",/);
  assert.doesNotMatch(read("src/lib/week-copy.ts") + hub, /by writing|por escrito|No questions each day/);
  // Older links to the Gather tab still work.
  assert.match(hub, /journalMatch === "none"/);
  assert.match(read("src/app/_layout.tsx"), /"week-suggest",\s*"gather-calendar",/);
});

test("a group message shows at once; the safety check runs in the background and is tried twice", () => {
  const screen = read("src/app/week.tsx");
  // The draft clears and the message appears straight away, before the server answers.
  assert.match(screen, /setDraft\(""\);\s*setNotice\(""\);\s*const local = outgoing\(text\);\s*setOutbox\(\(list\) => \[\.\.\.list, local\]\);/);
  assert.match(screen, /const shown = \[\.\.\.messages, \.\.\.outbox\];/);
  // If sending fails, the words come back to the box.
  assert.match(screen, /setDraft\(\(current\) => current \|\| text\);/);
  const lib = read("src/lib/week-together.ts");
  // Sending returns once the message is saved; the check does not hold it up.
  assert.match(lib, /void \(async \(\) => \{\s*const first = await check\(\);/);
  assert.match(lib, /first\.publication === "pending" && first\.reason === "check_unavailable"/);
  assert.match(lib, /onChecked\?\.\(\);/);
});

test("gathering times never call formatRange directly (the iPhone app does not have it)", () => {
  for (const file of ["src/components/GatheringSessionCard.tsx", "src/app/gathering/[id].tsx"]) {
    assert.doesNotMatch(read(file), /\.formatRange\(/, file);
    assert.match(read(file), /formatTimeRange\(/, file);
  }
  const helper = load("src/lib/time-range.ts");
  // Without formatRange, as on the iPhone.
  const plain = (locale, options) => { const f = new Intl.DateTimeFormat(locale, options); return { format: (d) => f.format(d) }; };
  const NoRange = function (locale, options) { return plain(locale, options); };
  const src = ts.transpileModule(read("src/lib/time-range.ts"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const module = { exports: {} };
  runInNewContext(src, { module, exports: module.exports, Intl: { DateTimeFormat: NoRange } });
  const out = module.exports.formatTimeRange("en", new Date(2026, 11, 13, 19), new Date(2026, 11, 13, 20));
  assert.match(out, /^Sun, Dec 13, 7:00\s?PM – 8:00\s?PM/);
  assert.equal(typeof helper.formatTimeRange, "function");
});

test("the testimony form says what is missing before it can be shared", () => {
  const form = read("src/app/testimonies/edit.tsx");
  assert.match(form, /body\.trim\(\)\.length < 20 && \(\s*<Body small>\{t\("bodyMin"\)\.replace\("\{n\}", String\(20 - body\.trim\(\)\.length\)\)\}<\/Body>/);
  assert.match(form, /title\.trim\(\)\.length > 0 && title\.trim\(\)\.length < 3 && <Body small>\{t\("titleMin"\)\}/);
  assert.match(form, /!anonymous && !name\.trim\(\) && <Body small>\{t\("nameNeeded"\)\}/);
  // The hint matches the rule the form and the server use.
  assert.match(form, /body\.trim\(\)\.length >= 20 &&/);
});

test("an open group on screen hears about new messages at once, with nothing private on the line", () => {
  const live = read("src/lib/week-live.ts");
  // The signal carries no content, and each phone ignores its own.
  assert.match(live, /client\.channel\(`week-room:\$\{groupId\}`, \{\s+config: \{ broadcast: \{ self: false \} \},/);
  assert.match(live, /joined\.send\(\{ type: "broadcast", event: "new", payload: \{\} \}\)/);
  const code = live.split("\n").filter((l) => !/^\s*(\/\/|\/?\*)/.test(l)).join("\n");
  assert.doesNotMatch(code, /body|name|userId|profile/);
  // It leaves the line when the app is in the background and catches up on return.
  assert.match(live, /if \(state === "active"\) \{\s+join\(\);[\s\S]+?latest\.current\(\);\s+\} else leave\(\);/);
  const screen = read("src/app/week.tsx");
  assert.match(screen, /const announce = useWeekLive\(lookingAtGroup \? mine\.id : undefined, load\);/);
  // Others are told only after the safety check has finished.
  assert.match(screen, /sendWeekMessage\(text, groupId, \(\) => \{ announce\(\); if \(alive\.current\) void load\(\); \}\)/);
  // A message shows as soon as it is saved, so the others are told then too.
  assert.match(screen, /\.then\(\(\) => \{ announce\(\); forgetWeekState\(\); return load\(\); \}\)/);
  // The regular refresh stays as the fallback.
  assert.match(screen, /setInterval\(\(\) => void load\(\), 20000\)/);
});

test("text shrinks to fit one line with every word kept; nothing is dropped or wrapped to make it fit", () => {
  const { fitOneLine } = load("src/lib/one-line.ts");
  const label = "BEFORE CHRISTMAS · DAY 8";
  assert.equal(JSON.stringify(fitOneLine(label, 0)), JSON.stringify({ size: 11, spacing: 1.2, fits: true }), "before the width is known, the normal size");
  assert.equal(fitOneLine(label, 400).size, 11, "never larger than normal");
  for (const room of [162, 175, 190, 203]) {
    const fit = fitOneLine(label, room);
    assert.ok(fit.fits && fit.size >= 8.5 && fit.size <= 11, `${room}: ${fit.size}`);
    assert.ok(label.length * (fit.size * 0.68 + fit.spacing) <= room, `${room} fits`);
  }
  const one = read("src/components/OneLine.tsx");
  // The real width is measured out of sight, so the size is exact in any language.
  assert.match(one, /position: "absolute", width: 4000, flexDirection: "row", opacity: 0/);
  assert.match(one, /const exact = Math\.floor\(\(\(size \* room\) \/ natural\.width\) \* 10 - 1\) \/ 10;/);
  assert.match(one, /numberOfLines=\{1\}/);
  assert.doesNotMatch(one, /fallback/, "no shorter wording is ever swapped in");
  const card = read("src/components/AdventCard.tsx");
  // The whole label, in every language, down to a small size before anything else.
  assert.match(card, /<OneLine text=\{eyebrow\.toUpperCase\(\)\} style=\{s\.eyebrow\} size=\{11\} spacing=\{1\} smallest=\{7\} \/>/);
  // The title shrinks first; only one too long even at its smallest takes a second line.
  assert.match(card, /<OneLine text=\{title\} style=\{s\.title\} size=\{17\} spacing=\{0\} smallest=\{12\.5\} letter=\{0\.5\} wrapIfCramped wrapSize=\{15\} \/>/);
  assert.match(read("src/components/quiet-ui.tsx"), /<OneLine text="GRACE & GATHER" style=\{s\.brandText\} size=\{12\} spacing=\{2\.1\} smallest=\{8\} hideIfCramped \/>/);
  const hubPage = read("src/app/(tabs)/gatherings.tsx");
  assert.match(hubPage, /<OneLine text=\{`·  \$\{hint\}`\} style=\{s\.hint\} size=\{13\} spacing=\{0\} smallest=\{9\.5\} letter=\{WORD_LETTERS\} hideIfCramped \/>/);
  assert.match(hubPage, /live: \["Live", "Ao vivo", "En vivo", "Идёт"\],/);
  assert.match(read("src/components/DevotionalSteps.tsx"), /size=\{14\} spacing=\{0\} smallest=\{9\.5\} letter=\{WORDS\}/);
});

test("a gathering's date leaf is the same shape every day; today's is lit, with the word beside it", () => {
  const hub = read("src/app/(tabs)/gatherings.tsx");
  // No language's word for "today" is squeezed into the small square.
  assert.doesNotMatch(hub, /isToday \? say\("today"\) : start\.toLocaleDateString/);
  assert.match(hub, /<View style=\{\[s\.date, isToday && s\.dateToday\]\}>/);
  assert.match(hub, /dateToday: \{ backgroundColor: "#F1E4CB" \}/);
  assert.match(hub, /dateTodayText: \{ color: "#1B1612" \}/);
  assert.match(hub, /text=\{`\$\{isToday \? `\$\{say\("today"\)\} · ` : ""\}\$\{time\} · /);
});

test("a second group is offered to everyone; tapping Join on Free opens the Pro offer", () => {
  const list = read("src/components/GatheringGroups.tsx");
  // The list never closes a group to someone just because they are on Free.
  assert.match(list, /const closedToFree = blockedByMembership && !proBillingUIEnabled\(\);/);
  assert.match(list, /const canOpen = joined \|\| \(!mine && !closedToFree && \(stage === "upcoming" \|\| live\?\.joinable\)\);/);
  assert.match(list, /detail: closedToFree && !joined \? say\("alreadyInGroup"\) : detail,/);
  const screen = read("src/app/week.tsx");
  assert.match(screen, /\{viewingAnother && offerPro && !liveClosed \? \(/);
  assert.match(screen, /onPress=\{\(\) => showUpgrade\("week_group_limit"\)\}/);
  // Their own group stays one tap away.
  assert.match(screen, /<Button secondary title=\{say\("openYourGroup"\)\}/);
});
