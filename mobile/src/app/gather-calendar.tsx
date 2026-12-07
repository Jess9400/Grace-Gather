import { useClock } from "../lib/use-clock";
import SafetyFooter from "../components/SafetyFooter";
import { useCallback, useState, useEffect } from "react";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { View } from "react-native";
import GatheringSessionCard from "../components/GatheringSessionCard";
import {
  Screen,
  Heading,
  Body,
  Button,
  Notice,
  Busy,
  Field,
  Card,
} from "../components/community-ui";
import { FilterStrip, TextAction } from "../components/CommunityControls";
import GatheringCalendar from "../components/GatheringCalendar";
import { useGatheringGroups } from "../components/GatheringGroups";
import { Pagination, usePagination } from "../components/Pagination";
import { useApp } from "../lib/state";
import { communityCopy } from "../lib/community-copy";
import { backend } from "../lib/backend";
import { gathering, audioCommand, Gathering } from "../lib/gatherings";
import { isPersonalSession, nextSessionPerSeries } from "../lib/gathering-list";
import { storyText } from "../lib/discover";
import { weekLanguage } from "../lib/week-together";
import { weekCopy } from "../lib/week-copy";
// Every gathering and group, with the calendar, filters and search. The Gather
// tab shows the few that matter now and links here ("Calendar ›", "All ›").
export default function GatherCalendar() {
  const now = useClock();
  const { journalMatch, tab: requestedTab } = useLocalSearchParams<{
    journalMatch?: string;
    tab?: string;
  }>();
  const { profile } = useApp(),
    c = (k: string) => communityCopy(profile.language, k);
  const [items, setItems] = useState<Gathering[]>([]),
    [counts, setCounts] = useState<Record<string, number>>({}),
    [tab, setTab] = useState(requestedTab === "live" || requestedTab === "mine" ? requestedTab : "upcoming"),
    [search, setSearch] = useState(""),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true),
    [selected, setSelected] = useState(""),
    [configured, setConfigured] = useState<boolean | null>(null),
    // Only the team hosts gatherings for now (see the hosts_only migration).
    [canHost, setCanHost] = useState(false);
  useEffect(() => {
    void Promise.resolve(backend?.rpc("staff_role")).then((r) =>
      setCanHost(!!r?.data),
    );
  }, []);
  const load = useCallback(async (manual = false) => {
    if (manual) setLoading(true);
    try {
      setItems(await gathering("list"));
      setError("");
      if ((await backend?.auth.getSession())?.data.session) {
        try {
          const data = await audioCommand("catalog");
          setCounts(
            Object.fromEntries(
              data.rooms.map((r: { id: string; participants: number }) => [
                r.id,
                r.participants,
              ]),
            ),
          );
        } catch {
          setCounts({});
        }
      }
    } catch {
      setError(backend ? "gatheringsLoadError" : "gatheringsNotConnected");
    } finally {
      setLoading(false);
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      void load();
      const timer = setInterval(() => void load(), 30000);
      return () => clearInterval(timer);
    }, [load]),
  );
  useEffect(() => {
    void backend?.functions
      .invoke("gathering-token", { method: "GET" })
      .then((r) => setConfigured(r.error ? null : r.data?.configured === true));
  }, []);
  const key = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  const visible = items.filter(
    (g) =>
      (tab === "mine"
        ? isPersonalSession(g, now)
        : g.status === "published" &&
          Date.parse(g.ends_at) > now &&
          (tab === "live"
            ? Date.parse(g.starts_at) <= now
            : Date.parse(g.starts_at) > now && !g.hosting && !g.reserved)) &&
      (!selected || key(new Date(g.starts_at)) === selected) &&
      `${storyText(g.title, profile.language)} ${storyText(g.description, profile.language)} ${g.topic} ${g.host_name}`
        .toLocaleLowerCase()
        .includes(search.trim().toLocaleLowerCase()),
  );
  // A weekly series is one listing, leading to its next matching session.
  // The calendar still marks every occurrence, and choosing a date selects it.
  const sorted = nextSessionPerSeries(visible);
  const { cards: groupCards, status: groupStatus } = useGatheringGroups(
    tab === "upcoming" || tab === "live" ? tab : null,
    search,
  );
  const searchLabel = c(tab !== "mine" && weekLanguage(profile.language) ? "searchSessionsAndGroups" : "searchSessions");
  const openGathering = (id: string) =>
    router.push({ pathname: "/gathering/[id]", params: { id } });
  const sessionCards = sorted.map((g) => (
    <GatheringSessionCard
      key={g.id}
      session={g}
      now={now}
      participants={counts[g.id]}
      onPress={() => openGathering(g.id)}
    />
  ));
  const paging = usePagination([...groupCards, ...sessionCards], 5);
  const { onPageChange: setPage } = paging;
  return (
    <Screen back home>
      <Heading>{c("gatherings")}</Heading>
      <Body>{c("gatherIntro")}</Body>
      {journalMatch === "none" && (
        <Body>
          {
            {
              en: "No matching gathering was found. You can explore others below.",
              pt: "Não encontramos um encontro correspondente. Você pode explorar outros abaixo.",
              es: "No encontramos un encuentro que coincida. Puedes explorar otros abajo.",
              ru: "Подходящей встречи не нашлось. Другие встречи можно посмотреть ниже.",
            }[profile.language]
          }
        </Body>
      )}
      <Card>
        <GatheringCalendar
          gatherings={items}
          selected={selected}
          onSelect={(value) => {
            setSelected(value);
            setPage(0);
          }}
          onOpen={openGathering}
        />
      </Card>
      <Field
        label={searchLabel}
        hideLabel
        placeholder={searchLabel}
        value={search}
        onChangeText={(value) => {
          setSearch(value);
          setPage(0);
        }}
      />
      <FilterStrip
        compact
        value={tab}
        onChange={(value) => {
          setTab(value);
          setPage(0);
        }}
        options={["upcoming", "live", "mine"].map((value) => ({
          value,
          label: c(value),
        }))}
      />
      {canHost && (
        <Button
          compact
          icon="add"
          title={c("createGathering")}
          onPress={() => router.push("/gathering/create")}
        />
      )}
      {/* Members suggest groups; a moderator approves them before anyone sees them. */}
      {tab === "upcoming" && !!weekLanguage(profile.language) && (
        <Button compact secondary icon="bulb-outline" title={weekCopy(weekLanguage(profile.language)!, "suggestGroup")}
          onPress={() => router.push("/week-suggest")} />
      )}
      {groupStatus}
      <Notice text={error ? c(error) : ""} />
      {error === "gatheringsLoadError" && (
        <TextAction
          title={c("reloadSessions")}
          disabled={loading}
          onPress={() => void load(true)}
        />
      )}
      {configured === false && <Body small>{c("audioSetupNote")}</Body>}
      {!!selected && (
        <TextAction
          title={c("clearDate")}
          icon="close-circle-outline"
          onPress={() => {
            setSelected("");
            setPage(0);
          }}
        />
      )}
      {loading && <Busy />}
      {!loading && !error && !visible.length && (
        <Body>
          {c(
            tab === "live"
              ? "noLive"
              : tab === "mine"
                ? "noMySessions"
                : "noUpcoming",
          )}
        </Body>
      )}
      <View style={{ gap: 8 }}>{paging.items}</View>
      <Pagination {...paging} />
      <SafetyFooter />
    </Screen>
  );
}
