import { useClock } from "../../lib/use-clock";
import SafetyFooter from "../../components/SafetyFooter";
import { useCallback, useState, useEffect } from "react";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { View } from "react-native";
import { ActivityRow } from "../../components/ActivityRow";
import {
  Screen,
  Heading,
  Body,
  Notice,
  Busy,
  Field,
  Card,
} from "../../components/community-ui";
import { FilterStrip, TextAction } from "../../components/CommunityControls";
import GatheringCalendar from "../../components/GatheringCalendar";
import { ChatsStrip } from "../../components/GatherHighlights";
import { useApp } from "../../lib/state";
import { communityCopy } from "../../lib/community-copy";
import { backend } from "../../lib/backend";
import { gathering, audioCommand, Gathering } from "../../lib/gatherings";
import { nextSessionPerSeries } from "../../lib/gathering-list";
import { storyText } from "../../lib/discover";
import { journalReturnId } from "../../lib/journal-navigation";
export default function Gatherings() {
  const now = useClock();
  const { journalMatch, returnEntry } = useLocalSearchParams<{
    journalMatch?: string;
    returnEntry?: string;
  }>();
  const { profile, entries } = useApp(),
    c = (k: string) => communityCopy(profile.language, k);
  const [items, setItems] = useState<Gathering[]>([]),
    [counts, setCounts] = useState<Record<string, number>>({}),
    [tab, setTab] = useState("upcoming"),
    [search, setSearch] = useState(""),
    [page, setPage] = useState(0),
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
        ? (g.reserved || g.hosting) && g.status === "published" && Date.parse(g.ends_at) > now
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
  const pages = Math.max(1, Math.ceil(sorted.length / 6));
  const activePage = Math.min(page, pages - 1);
  const scheduleFormat = new Intl.DateTimeFormat(profile.language, {
    weekday: "short", month: "short", day: "numeric",
    hour: "numeric", minute: "2-digit", timeZoneName: "short",
  });
  const openGathering = (id: string) =>
    router.push({ pathname: "/gathering/[id]", params: { id } });
  return (
    <Screen place="gather" back={!!journalReturnId(returnEntry, entries)} home>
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
      <ChatsStrip
        title={c("chatGroups")}
        hint={c("chatGroupsHint")}
        onPress={() =>
          router.navigate({ pathname: "/explore", params: { category: "groups" } })
        }
      />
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
        label={c("searchSessions")}
        hideLabel
        placeholder={c("searchSessions")}
        value={search}
        onChangeText={(value) => {
          setSearch(value);
          setPage(0);
        }}
      />
      <FilterStrip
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
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          flexWrap: "wrap",
        }}
      >
        {canHost && (
          <TextAction
            icon="add"
            title={c("createGathering")}
            onPress={() => router.push("/gathering/create")}
          />
        )}
      </View>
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
      <View style={{ gap: 8 }}>
        {sorted.slice(activePage * 6, (activePage + 1) * 6).map((g) => {
          const started = Date.parse(g.starts_at) <= now;
          const status = started
            ? counts[g.id] > 0
              ? `${c("live")} · ${counts[g.id]} ${c("listening")}`
              : c("readyToJoin")
            : g.hosting ? c("youAreHosting")
              : g.reserved ? c("reservedPlace") : c("upcoming");
          const schedule = scheduleFormat.formatRange(new Date(g.starts_at), new Date(g.ends_at));
          return (
            <ActivityRow
              key={g.id}
              icon={started ? "headset-outline" : "calendar-outline"}
              eyebrow={status}
              title={storyText(g.title, profile.language)}
              detail={[schedule, `${c("hostedBy")} ${g.host_name}`, g.topic,
                g.language.toUpperCase(), g.visibility === "invite" ? c("inviteOnly") : ""]
                .filter(Boolean).join(" · ")}
              onPress={() => openGathering(g.id)}
            />
          );
        })}
      </View>
      {pages > 1 && (
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <TextAction
            title={c("previousPage")}
            disabled={activePage === 0}
            onPress={() => setPage(activePage - 1)}
          />
          <Body small>
            {activePage + 1} / {pages}
          </Body>
          <TextAction
            title={c("nextPage")}
            disabled={activePage + 1 >= pages}
            onPress={() => setPage(activePage + 1)}
          />
        </View>
      )}
      <SafetyFooter />
    </Screen>
  );
}
