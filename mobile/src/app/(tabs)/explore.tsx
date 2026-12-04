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
import DiscoverActions from "../../components/DiscoverActions";
import DiscoverPost from "../../components/DiscoverPost";
import PublicDiscussions from "../../components/PublicDiscussions";
import WeekCard from "../../components/WeekCard";
import { weekLanguage } from "../../lib/week-together";
import { useApp } from "../../lib/state";
import { useDiscover, useInteractions } from "../../lib/discover";
import { friendCopy } from "../../lib/friends-copy";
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
  const groupLanguage = weekLanguage(profile.language);
  const category =
    requested === "groups" || requested === "discussions" || requested === "all"
      ? requested
      : groupLanguage
        ? "groups"
        : "all";
  const [search, setSearch] = useState(""),
    [query, setQuery] = useState(""),
    [groupSearch, setGroupSearch] = useState("");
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
        { value: "groups", label: c("chatGroups") },
        { value: "discussions", label: tr("Discussions") },
        { value: "all", label: tr("Testimonies & stories") },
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
  const searchLabel = c(category === "groups" ? "searchChatGroups" : "searchDiscover");
  const discoverHeader = (
    <>
      <Heading>{c("discover")}</Heading>
      <Field
        label={searchLabel}
        hideLabel
        placeholder={searchLabel}
        value={category === "groups" ? groupSearch : search}
        onChangeText={category === "groups" ? setGroupSearch : setSearch}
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
      {category === "groups" ? (
        <>
          <DiscoverActions
            actions={[
              {
                icon: "people-outline",
                title: friendCopy(profile.language, "Your people"),
                onPress: () => router.push({ pathname: "/friends", params: { view: "groups" } }),
              },
            ]}
          />
          {groupLanguage ? (
            <WeekCard key={profile.language} browse query={groupSearch} />
          ) : (
            <Body>{c("noChatGroups")}</Body>
          )}
        </>
      ) : (
        <>
          <DiscoverActions
            actions={[
              {
                icon: "create-outline",
                title: c("shareTestimony"),
                onPress: () => router.push("/testimonies/edit"),
                emphasis: true,
              },
              {
                icon: "document-text-outline",
                title: c("myTestimonies"),
                onPress: () => router.push("/testimonies"),
              },
            ]}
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
      )}
      <SafetyFooter />
    </Screen>
  );
}
