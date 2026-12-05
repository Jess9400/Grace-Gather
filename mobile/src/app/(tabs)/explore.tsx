import { communityCopy } from "../../lib/community-copy";
import SafetyFooter from "../../components/SafetyFooter";
import { useCallback, useEffect, useRef, useState } from "react";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { Pressable, Text, View } from "react-native";
import {
  Screen,
  Heading,
  Body,
  Field,
  Notice,
  Busy,
  Button,
  colors,
} from "../../components/community-ui";
import DiscoverPost from "../../components/DiscoverPost";
import PublicDiscussions from "../../components/PublicDiscussions";
import { useApp } from "../../lib/state";
import { useDiscover, useInteractions } from "../../lib/discover";
import { useInterfaceCopy } from "../../lib/use-interface-copy";
import { journalReturnId } from "../../lib/journal-navigation";
export default function Explore() {
  const tr = useInterfaceCopy();
  const { profile, entries } = useApp(),
    c = (k: string) => communityCopy(profile.language, k),
    { category: requested, returnEntry } = useLocalSearchParams<{
      category?: string;
      returnEntry?: string;
    }>();
  // Discover is for reading: testimonies and stories, and public discussions.
  // Group discovery is on the Gatherings calendar.
  const category = requested === "discussions" ? "discussions" : "all";
  const [search, setSearch] = useState(""),
    [query, setQuery] = useState("");
  const feed = useDiscover("all", query, profile.language),
    reactions = useInteractions(feed.items.map((x) => x.id));
  const visibleStories = feed.items.filter(
    (item) => !item.tradition || item.tradition === profile.tradition,
  );
  useEffect(() => {
    const timer = setTimeout(() => setQuery(search), 300);
    return () => clearTimeout(timer);
  }, [search]);
  // Refresh the newest stories on return and every two minutes, keeping older pages.
  const latest = useRef(feed);
  useEffect(() => {
    latest.current = feed;
  });
  const visited = useRef(false);
  useFocusEffect(
    useCallback(() => {
      const fresh = () => {
        const now = latest.current;
        if (!now.loading) void now.load(false, true);
      };
      if (visited.current) fresh();
      visited.current = true;
      const timer = setInterval(fresh, 120000);
      return () => clearInterval(timer);
    }, []),
  );
  const sections = (
    <View
      accessibilityRole="tablist"
      style={{
        flexDirection: "row",
        borderBottomWidth: 1,
        borderBottomColor: colors.line,
      }}
    >
      {[
        { value: "all", label: tr("Testimonies & stories") },
        { value: "discussions", label: tr("Discussions") },
      ].map((option) => {
        const selected = category === option.value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => router.setParams({ category: option.value })}
            style={{
              flex: 1,
              minHeight: 48,
              justifyContent: "center",
              alignItems: "center",
              paddingHorizontal: 5,
              borderBottomWidth: selected ? 2 : 0,
              borderBottomColor: colors.gold,
            }}
          >
            <Text
              style={{
                color: selected ? colors.ink : colors.muted,
                fontSize: 14,
                lineHeight: 20,
                fontWeight: selected ? "600" : "400",
                textAlign: "center",
              }}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
  const searchLabel = c("searchDiscover");
  const discoverHeader = (
    <>
      <Heading>{c("discover")}</Heading>
      <Body>{c("discoverIntro")}</Body>
      <Field
        label={searchLabel}
        hideLabel
        placeholder={searchLabel}
        value={search}
        onChangeText={setSearch}
      />
      {sections}
    </>
  );
  const back = !!journalReturnId(returnEntry, entries);
  if (category === "discussions")
    return <PublicDiscussions query={query} header={discoverHeader} back={back} />;
  return (
    <Screen
      key={category}
      place="window"
      back={back}
      home
      onNearEnd={
        category === "all" && feed.more && !feed.loading && !feed.error && query === search
          ? () => void feed.load(true)
          : undefined
      }
    >
      {discoverHeader}
      <>
          <Button compact
            icon="create-outline"
            title={c("shareTestimony")}
            onPress={() => router.push("/testimonies/edit")}
          />
          <Notice
            text={
              feed.error && visibleStories.length
                ? tr("Could not refresh. Showing earlier stories.")
                : feed.error || reactions.error
            }
          />
          {!!feed.error && (
            <Button
              secondary
              title={c("retry")}
              onPress={() => void feed.retry()}
            />
          )}
          {visibleStories.map((item) => (
            <DiscoverPost key={item.id} item={item} interactions={reactions} />
          ))}
          {feed.loading && <Busy />}
          {!feed.loading &&
            !feed.error &&
            !visibleStories.length &&
            !feed.more && (
              <Body>
                {profile.language === "pt" && !query
                  ? "Ainda não há histórias em português. Volte em breve."
                  : c("noStories")}
              </Body>
            )}
      </>
      <SafetyFooter />
    </Screen>
  );
}
