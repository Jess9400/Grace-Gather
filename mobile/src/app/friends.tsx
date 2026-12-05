import { useCallback, useEffect, useRef, useState } from "react";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { AppState, Platform, Pressable, Share, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  Screen,
  Heading,
  Body,
  Field,
  Button,
  Card,
  Notice,
  colors,
  switchColors,
} from "../components/quiet-ui";
import { TextAction, Disclosure } from "../components/CommunityControls";
import ChatThread from "../components/ChatThread";
import Discussions, {
  DiscussionComments,
  StartDiscussion,
} from "../components/Discussions";
import { useApp } from "../lib/state";
import { useCommunity } from "../lib/discussion-state";
import { friends, markFriendMessagesRead, friendInvite, friendLinkUrl, type Friend, type Message, friendUsername } from "../lib/friends";
import { friendCopy } from "../lib/friends-copy";
import { churchCopy } from "../lib/church-copy";
import { communityCopy } from "../lib/community-copy";
import { usernameSeed } from "../lib/username";
import { UsernameField, useUsernameCheck } from "../components/UsernameField";
import { friendShareContent } from "../lib/friend-share";
import { discussionVerseId, getReadingVerse } from "../lib/bible";
import { useBibleFor } from "../lib/use-bible";
import {
  clearStudyDiscussionTopic,
  getStudyDiscussionTopic,
} from "../lib/study-discussion-draft";
import { CelestialAvatar } from "../components/MemberAvatar";
import { avatarVariant } from "../lib/avatar";
import { track } from "../lib/analytics";
import WeekCard from "../components/WeekCard";
import UnreadBadge, { unreadLabel } from "../components/UnreadBadge";
import { weekLanguage } from "../lib/week-together";
import { weekCopy } from "../lib/week-copy";
import { useInterfaceCopy } from "../lib/use-interface-copy";
import { refreshPrayerBadges, useUnreadCounts } from "../lib/notification-counts";
import FriendOptions from "../components/FriendOptions";

// Your people brings together chat groups, friends, and discussions. Direct
// links can open a conversation or start on one of those tabs.
// A discussion opened from a verse link waits for that verse's Bible to load,
// so the verse is there from the first moment.
export default function Friends() {
  const { verse } = useLocalSearchParams<{ verse?: string }>();
  const ready = useBibleFor(verse);
  return ready ? <FriendsForAccount /> : <Screen back home>{null}</Screen>;
}
function FriendsForAccount() {
  const { userId, moderator } = useCommunity();
  return (
    <FriendsScreen
      key={userId ?? "guest"}
      signedIn={!!userId}
      moderator={moderator}
    />
  );
}
function FriendsScreen({
  signedIn,
  moderator,
}: {
  signedIn: boolean;
  moderator: boolean;
}) {
  const { profile } = useApp(),
    c = (key: string) => friendCopy(profile.language, key);
  const tr = useInterfaceCopy();
  const counts = useUnreadCounts();
  const unreadFriendChats = counts?.messages ?? 0;
  // Read inside the focus effect without restarting it on every rename.
  const profileName = useRef(profile.name);
  useEffect(() => {
    profileName.current = profile.name;
  }, [profile.name]);
  const [links, setLinks] = useState<Friend[]>([]),
    [blocked, setBlocked] = useState<
      { peer: string; name: string; username?: string | null }[]
    >([]);
  // A unique @username, chosen the first time someone looks for friends.
  const [myUsername, setMyUsername] = useState<string | null>(null),
    // Only once the server knows usernames does the app ask for one.
    [usernamesOn, setUsernamesOn] = useState(false),
    [askUsername, setAskUsername] = useState(false),
    [usernameDraft, setUsernameDraft] = useState(""),
    // A username someone else took while this person was choosing it.
    [lostUsername, setLostUsername] = useState("");
  const needsUsername = usernamesOn && !myUsername;
  const [name, setName] = useState(""),
    [discoverable, setDiscoverable] = useState(false),
    [hasName, setHasName] = useState(false),
    // Once saved, the settings fold into one line with a short "Saved".
    [editingFindable, setEditingFindable] = useState(false),
    // Known once the server has answered, so the reminder below never flashes.
    [directoryKnown, setDirectoryKnown] = useState(false),
    [savedFlash, setSavedFlash] = useState(false);
  useEffect(() => {
    if (!savedFlash) return;
    const timer = setTimeout(() => setSavedFlash(false), 3000);
    return () => clearTimeout(timer);
  }, [savedFlash]);
  const [friendTab, setFriendTab] = useState<"friends" | "requests">("friends");
  const [query, setQuery] = useState(""),
    [results, setResults] = useState<
      { peer: string; name: string; username?: string | null }[] | null
    >(null);
  const [active, setActive] = useState<Friend | null>(null),
    [messages, setMessages] = useState<Message[]>([]),
    [older, setOlder] = useState(false);
  const [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false);
  // A verse's "Open a public discussion" and Bible study arrive with a verse
  // and/or compose=1; a link to one discussion arrives with its id.
  const params = useLocalSearchParams<{
    verse?: string;
    compose?: string;
    topic?: string;
    view?: string;
    requests?: string;
    from?: string;
    chat?: string;
    // A friend link: the token of the member who shared it.
    add?: string;
  }>();
  const openedFromNotice = useRef("");
  const linkedVerse = params.verse ? discussionVerseId(params.verse) : null,
    reading = linkedVerse ? getReadingVerse(linkedVerse) : null;
  const [verse, setVerse] = useState(
    linkedVerse && reading
      ? { id: linkedVerse, reference: reading.reference }
      : null,
  );
  // Groups exist only in the languages their questions are written in.
  const groupLang = weekLanguage(profile.language);
  const [view, setView] = useState<"discussions" | "chats" | "friends">(
      params.view === "friends" || params.view === "find" || !!params.add
        ? "friends"
        : params.view === "discussions" || !!params.topic || !!params.compose || !!params.verse
          ? "discussions"
          : "chats",
    ),
    [topic, setTopic] = useState<string | null>(params.topic ?? null),
    [starting, setStarting] = useState(params.compose === "1"),
    [finding, setFinding] = useState(params.view === "find");
  const [chatTab, setChatTab] = useState<"groups" | "friends">(
    params.view === "friendChats" || !!params.chat || (!params.view && unreadFriendChats > 0)
      ? "friends" : "groups",
  );
  const preferredChatTab = useRef(!!params.view || !!params.chat);
  useFocusEffect(useCallback(() => {
    if (!signedIn) return;
    refreshPrayerBadges();
    const timer = setInterval(() => {
      if (AppState.currentState !== "background" && AppState.currentState !== "inactive")
        refreshPrayerBadges();
    }, 10000);
    return () => clearInterval(timer);
  }, [signedIn]));
  useEffect(() => {
    if (preferredChatTab.current || params.view || params.chat || unreadFriendChats <= 0) return;
    preferredChatTab.current = true;
    setChatTab("friends");
  }, [params.view, params.chat, unreadFriendChats]);
  useFocusEffect(useCallback(() => {
    if (params.view === "groups" || params.view === "friendChats") {
      setView("chats");
      setChatTab(params.view === "friendChats" ? "friends" : "groups");
    } else if (params.view === "discussions") {
      setView("discussions");
    } else if (params.view === "friends") {
      setView("friends");
      if (params.requests === "1") setFriendTab("requests");
    }
  }, [params.view, params.requests]));
  useEffect(() => {
    let live = true;
    void Promise.resolve().then(() => {
      if (live && params.requests === "1") {
        setFriendTab("requests");
        setView("friends");
      }
    });
    return () => { live = false; };
  }, [params.requests]);
  const load = useCallback(async () => {
    const data = await friends("list");
    setLinks(data.links);
    setBlocked(data.blocked);
    setHasName(!!data.me);
    setMyUsername(data.me?.username ?? null);
    setUsernamesOn(data.usernames === true);
    return data;
  }, []);
  useFocusEffect(
    useCallback(() => {
      if (!signedIn) return;
      let alive = true;
      void friends("list")
        .then((data) => {
          if (!alive) return;
          setLinks(data.links);
          setBlocked(data.blocked);
          setHasName(!!data.me);
          setMyUsername(data.me?.username ?? null);
          setUsernamesOn(data.usernames === true);
          setDirectoryKnown(true);
          // A first-time visitor starts from their profile name.
          setName(data.me?.name ?? profileName.current ?? "");
          setDiscoverable(data.me?.discoverable ?? false);
          const friend = data.links.find(
            (link: Friend) =>
              link.id === params.chat && link.status === "accepted",
          );
          if (friend && openedFromNotice.current !== friend.id) {
            void friends("messages", { id: friend.id })
              .then((messages: Message[]) => {
                if (!alive) return;
                openedFromNotice.current = friend.id;
                setMessages(messages);
                setOlder(messages.length === 50);
                setView("chats");
                setChatTab("friends");
                setActive(friend);
                void markFriendMessagesRead(friend.id, messages).catch(
                  () => {},
                );
              })
              .catch(() => {
                if (alive)
                  setNotice("Could not complete this. Please try again.");
              });
          }
        })
        .catch(() => {
          if (alive) setNotice("Could not complete this. Please try again.");
        });
      // New requests and friends appear on their own; nothing to press. The
      // name and settings being edited are left alone.
      const quiet = () => {
        void friends("list")
          .then((data) => {
            if (!alive) return;
            setLinks(data.links);
            setBlocked(data.blocked);
            setHasName(!!data.me);
            setMyUsername(data.me?.username ?? null);
            setUsernamesOn(data.usernames === true);
          })
          .catch(() => {});
      };
      const timer = setInterval(quiet, 20000);
      return () => {
        alive = false;
        clearInterval(timer);
      };
    }, [signedIn, params.chat]),
  );
  // Refresh only while this conversation screen is focused; preserve older history and the draft.
  useFocusEffect(
    useCallback(() => {
      if (!active) return;
      let alive = true;
      const timer = setInterval(() => {
        void friends("messages", { id: active.id })
          .then((latest: Message[]) => {
            if (!alive) return;
            setNotice((previous) =>
              previous === "Could not complete this. Please try again."
                ? ""
                : previous,
            );
            setMessages((previous) => {
              const combined = new Map(
                previous.map((message) => [message.id, message]),
              );
              latest.forEach((message) => combined.set(message.id, message));
              return [...combined.values()].sort(
                (a, b) =>
                  a.created_at.localeCompare(b.created_at) ||
                  a.id.localeCompare(b.id),
              );
            });
            void markFriendMessagesRead(active.id, latest).catch(() => {});
          })
          .catch(() => {
            if (alive) {
              setNotice("Could not complete this. Please try again.");
            }
          });
      }, 5000);
      return () => {
        alive = false;
        clearInterval(timer);
      };
    }, [active]),
  );
  const usernameCheck = useUsernameCheck(
    usernameDraft,
    myUsername,
    usernamesOn && (askUsername || editingFindable),
  );
  const usernameOk = usernameCheck.ok && usernameDraft !== lostUsername;
  async function run(action: () => Promise<void>) {
    if (busy) return false;
    setBusy(true);
    setNotice("");
    try {
      await action();
      return true;
    } catch {
      setNotice("Could not complete this. Please try again.");
      return false;
    } finally {
      setBusy(false);
    }
  }
  // Someone opened a friend link: show whose it is before adding them.
  const [invitation, setInvitation] = useState<
    { name: string; self: boolean; friends: boolean } | "unavailable" | null
  >(null);
  useEffect(() => {
    if (!signedIn || !params.add) return;
    let alive = true;
    friendInvite("preview", { token: params.add })
      .then((data) => alive && setInvitation(data))
      .catch(() => alive && setInvitation("unavailable"));
    return () => {
      alive = false;
    };
  }, [signedIn, params.add]);
  const closeInvitation = () => {
    setInvitation(null);
    router.setParams({ add: undefined });
  };
  async function shareFriendLink(reset = false) {
    if (!hasName) {
      setFinding(true);
      setNotice("Save a public name first, then share your link.");
      return;
    }
    await run(async () => {
      const { token } = reset
        ? await friendInvite("reset")
        : await friendInvite("link");
      if (reset) setNotice("New link made. The old one no longer works.");
      const result = await Share.share(friendShareContent(Platform.OS, c("Add me as a friend on Grace & Gather:"), friendLinkUrl(token)));
      if (result.action === Share.sharedAction) track("friend_link_shared", { newLink: reset });
    });
  }
  // Takes the username; a name typed here creates the public profile too.
  async function saveUsername(next: string) {
    try {
      const saved = await friendUsername("set", { username: next, name });
      setMyUsername(saved.username ?? next);
      setHasName(true);
    } catch (error) {
      if (/username_taken/.test(String((error as Error)?.message)))
        setLostUsername(next);
      throw error;
    }
  }
  function searchPeople(chosen = false) {
    if (busy || query.trim().length < 2) return;
    // The first search asks for a username, then searches straight after.
    if (needsUsername && !chosen) {
      setUsernameDraft((old) => old || usernameSeed(name || profileName.current || ""));
      setAskUsername(true);
      return;
    }
    void run(async () => {
      const found = await friends("search", { query: query.trim() });
      setResults(found);
      if (found.length && found.every((person: { peer: string }) => links.some((link) => link.peer === person.peer))) {
        if (found.some((person: { peer: string }) => links.some((link) => link.peer === person.peer && link.status === "pending"))) setFriendTab("requests");
        else setFriendTab("friends");
      }
    });
  }
  async function act(action: string, data: Record<string, unknown>) {
    await friends(action, data);
    await load();
    if (action === "accept") setFriendTab("friends");
  }
  async function open(friend: Friend) {
    const data = await friends("messages", { id: friend.id });
    setMessages(data);
    setOlder(data.length === 50);
    setActive(friend);
    void markFriendMessagesRead(friend.id, data).catch(() => {});
  }
  if (!signedIn)
    return (
      <Screen back home>
        <Heading>{c("Your people")}</Heading>
        <Body>{c("Sign in to find friends and chat.")}</Body>
        <Button title={c("Sign in")} onPress={() => router.push("/sign-in")} />
      </Screen>
    );
  const displayName = profile.name.trim().slice(0, 40);
  const discussionName = displayName.length >= 2 ? displayName : tr("Friend");
  if (starting)
    return (
      <StartDiscussion
        myName={discussionName}
        initialTitle={getStudyDiscussionTopic()}
        verse={verse}
        onBack={() => params.from === "discover" && router.canGoBack() ? router.back() : setStarting(false)}
        onDone={() => {
          clearStudyDiscussionTopic();
          if (params.from === "discover" && router.canGoBack()) router.back();
          else { setStarting(false); setView("discussions"); }
        }}
      />
    );
  if (topic)
    return (
      <DiscussionComments
        topicId={topic}
        myName={discussionName}
        onBack={() =>
          params.from === "discover" && router.canGoBack()
            ? router.back()
            : setTopic(null)
        }
      />
    );
  if (active)
    return (
      <ChatThread
        privateTranslation
        title={active.name}
        subtitle={c("Private conversation")}
        rule={c(
          "Messages are shared with your friend. Reported messages can be reviewed by moderators.",
        )}
        backLabel={c("Back")}
        onBack={() => {
          setActive(null);
          setMessages([]);
          setNotice("");
        }}
        menuLabel={c("More")}
        menu={[
          {
            title: c("Remove friend"),
            onPress: () =>
              void run(async () => {
                await act("remove", { id: active.id });
                setActive(null);
              }),
          },
          {
            title: c("Block"),
            onPress: () =>
              void run(async () => {
                await act("block", { peer: active.peer });
                setActive(null);
              }),
          },
        ]}
        messages={messages}
        peerName={active.name}
        myName={name || undefined}
        locale={profile.language}
        empty={c("No messages yet. Be the first to say hello.")}
        olderLabel={c("Older messages")}
        onOlder={
          older && messages[0]
            ? () =>
                void run(async () => {
                  const data = await friends("messages", {
                    id: active.id,
                    before: messages[0].created_at,
                    beforeId: messages[0].id,
                  });
                  setMessages([...data, ...messages]);
                  setOlder(data.length === 50);
                })
            : undefined
        }
        actionsHint={c("Report")}
        renderActions={(message, close) => (
          <ReportMessage
            busy={busy}
            c={c}
            onCancel={close}
            onReport={(reason) =>
              void run(async () => {
                await friends("report", {
                  id: active.id,
                  message: message.id,
                  reason,
                });
                close();
              }).then((ok) => ok && setNotice("Report sent"))
            }
          />
        )}
        notice={notice ? c(notice) : ""}
        placeholder={c("Write a message")}
        sendLabel={c("Send")}
        maxLength={2000}
        busy={busy}
        onSend={(text) =>
          run(async () => {
            await friends("send", { id: active.id, body: text });
            const data = await friends("messages", { id: active.id });
            setMessages((previous) => {
              const combined = new Map(
                previous.map((message) => [message.id, message]),
              );
              data.forEach((message: Message) =>
                combined.set(message.id, message),
              );
              return [...combined.values()].sort(
                (a, b) =>
                  a.created_at.localeCompare(b.created_at) ||
                  a.id.localeCompare(b.id),
              );
            });
            void markFriendMessagesRead(active.id, data).catch(() => {});
          })
        }
      />
    );
  const pending = links.filter((l) => l.status === "pending"),
    accepted = links.filter((l) => l.status === "accepted");
  const unreadByFriend = new Map(counts?.friendThreads.map((thread) => [thread.link_id, Number(thread.unread)]));
  const groupUnread = counts?.people.group ?? 0;
  const friendUnread = unreadFriendChats;
  const requestCount = directoryKnown ? pending.filter((link) => !link.outgoing).length : counts?.friendRequests ?? 0;
  const tabLabel = (title: string, count: number) =>
    count > 0 ? `${title}. ${unreadLabel(profile.language, count)}` : title;
  const friendRows = accepted.length ? (
    <View style={s.list}>
      {accepted.map((l, i) => {
        const count = unreadByFriend.get(l.id) ?? 0;
        return (
          <Pressable key={l.id} accessibilityRole="button"
            accessibilityLabel={tabLabel(`${c("Chat")}: ${l.name}`, count)}
            disabled={busy} onPress={() => void run(() => open(l))}
            style={({ pressed }) => [
              s.row,
              count > 0 ? s.unreadRow : i < accepted.length - 1 && s.rowLine,
              pressed && { opacity: 0.6 },
            ]}>
            <CelestialAvatar variant={avatarVariant(l.peer)} size={40} />
            <View style={[s.rowWho, count > 0 && s.unreadWho]}>
              <Text numberOfLines={1} style={s.rowName}>{l.name}</Text>
              {!!l.username && <Text numberOfLines={1} style={s.rowHandle}>@{l.username}</Text>}
            </View>
            <UnreadBadge language={profile.language} count={count} />
            <Ionicons name="chevron-forward" size={18} color={colors.muted} accessible={false} />
          </Pressable>
        );
      })}
    </View>
  ) : <Body>{c("No friends yet.")}</Body>;
  return (
    <Screen back home>
      <View style={{ gap: 6 }}>
        <Heading>{c("Your people")}</Heading>
        <Text style={s.lede}>
          {c("Talk any day, not only at gatherings.")}
        </Text>
      </View>
      <View accessibilityRole="tablist" style={s.tabs}>
        {(
          [
            ["chats", churchCopy(profile.language, "chats"), friendUnread + groupUnread],
            ["discussions", c("Discussions"), counts?.people.comments ?? 0],
            ["friends", c("Friends"), requestCount],
          ] as const
        ).map(([id, title, count]) => (
          <Pressable
            key={id}
            accessibilityRole="tab"
            accessibilityLabel={id === "friends" && count > 0 ? `${title}. ${c("Friend Requests")} · ${count.toLocaleString(profile.language)}` : tabLabel(title, count)}
            accessibilityState={{ selected: view === id }}
            onPress={() => {
              preferredChatTab.current = true;
              setNotice("");
              setView(id);
            }}
            style={[s.tab, view === id && s.tabOn]}
          >
            <View style={s.tabLabel}>
              <Text style={[s.tabText, view === id && { color: colors.ink }]}>{title}</Text>
              <UnreadBadge compact language={profile.language} count={count} />
            </View>
          </Pressable>
        ))}
      </View>
      {view === "chats" ? (
        <>
          <View accessibilityRole="tablist" style={s.friendTabs}>
            {([
              ["groups", c("Group chats"), groupUnread],
              ["friends", c("Friend chats"), friendUnread],
            ] as const).map(([id, title, count]) => (
              <Pressable key={id} accessibilityRole="tab" accessibilityLabel={tabLabel(title, count)}
                accessibilityState={{ selected: chatTab === id }}
                style={[s.friendTab, chatTab === id && s.friendTabOn]} onPress={() => {
                  preferredChatTab.current = true;
                  setNotice("");
                  setChatTab(id);
                }}>
                <View style={s.tabLabel}>
                  <Text style={[s.tabText, chatTab === id && { color: colors.ink }]}>{title}</Text>
                  <UnreadBadge compact language={profile.language} count={count} />
                </View>
              </Pressable>
            ))}
          </View>
          <Notice text={notice ? c(notice) : ""} />
          {chatTab === "friends" ? friendRows : (
            <>
              {!!groupLang && <Text style={s.intro}>{weekCopy(groupLang, "groupsIntro")}</Text>}
              <WeekCard fallback={groupLang
                ? <Notice text={weekCopy(groupLang, "groupsOffline")} />
                : <Body>{communityCopy(profile.language, "noChatGroups")}</Body>} />
            </>
          )}
        </>
      ) : view === "discussions" ? (
        <Discussions
          verse={verse}
          onClearVerse={() => setVerse(null)}
          unread={counts?.people.discussions}
          onOpen={(id) => router.push({ pathname: "/discussion", params: { topic: id } })}
          onStart={() => setStarting(true)}
        />
      ) : (
        <>
          <Notice text={notice ? c(notice) : ""} />
          {/* First things first: without a public name nobody can find you. */}
          {directoryKnown && !hasName && !invitation && (
            <View style={s.findable}>
              <Text style={s.findableTitle}>{c("You're not visible to others yet.")}</Text>
              <Body small>
                {c("Choose a public name so friends can find you and you can add them.")}
              </Body>
              <Button
                title={c("Set up my profile for friends")}
                onPress={() => {
                  setFinding(true);
                  setEditingFindable(true);
                  setUsernameDraft(myUsername ?? usernameSeed(name || profileName.current || ""));
                }}
              />
            </View>
          )}
          {invitation && (
            <View style={s.findable}>
              {invitation === "unavailable" ? (
                <Body>{c("This friend link no longer works. Ask for a new one.")}</Body>
              ) : invitation.self ? (
                <Body>{c("This is your own friend link. Share it with people you know.")}</Body>
              ) : invitation.friends ? (
                <Body>{c("You are already friends with {name}.").replace("{name}", invitation.name)}</Body>
              ) : (
                <>
                  <Text style={s.findableTitle}>
                    {c("{name} invited you to be friends.").replace("{name}", invitation.name)}
                  </Text>
                  {!hasName && (
                    <>
                      <Body small>{c("Choose a public name first. {name} will see it.").replace("{name}", invitation.name)}</Body>
                      <Field
                        label={c("Your public name")}
                        value={name}
                        onChangeText={setName}
                        maxLength={40}
                      />
                    </>
                  )}
                  <Button
                    title={c("Add {name} as a friend").replace("{name}", invitation.name)}
                    disabled={busy || (!hasName && name.trim().length < 2)}
                    onPress={() =>
                      void run(async () => {
                        if (!hasName) await friends("directory", { name, discoverable });
                        await friendInvite("accept", { token: params.add });
                        track("friend_added", { via: "link" });
                        await load();
                        setInvitation({ ...invitation, friends: true });
                      }).then((ok) => ok && setNotice("You are now friends."))
                    }
                  />
                </>
              )}
              <TextAction title={c("Close")} onPress={closeInvitation} />
            </View>
          )}
          {/* One search field and one share action, above both friend lists. */}
          <View style={s.topActions}>
            <View style={s.searchBar}>
              <Pressable accessibilityRole="button" accessibilityLabel={c("Search")}
                disabled={busy || query.trim().length < 2} onPress={() => searchPeople()} style={s.searchIcon}>
                <Ionicons name="search" size={20} color={colors.muted} />
              </Pressable>
              <TextInput accessibilityLabel={c("Find friends")} placeholder={c(usernamesOn ? "Name or @username" : "Find friends")}
                placeholderTextColor={colors.muted} value={query} maxLength={60}
                onChangeText={(value) => { setQuery(value); setResults(null); }}
                returnKeyType="search" onSubmitEditing={() => searchPeople()} autoCorrect={false} autoCapitalize="none"
                style={s.searchInput} />
            </View>
            <Pressable accessibilityRole="button" disabled={busy} onPress={() => void shareFriendLink()}
              style={({ pressed }) => [s.shareLink, pressed && { opacity: 0.7 }]}>
              <Ionicons name="share-outline" size={18} color={colors.goldInk} />
              <Text style={s.topActionText}>{c("Share my link")}</Text>
            </Pressable>
          </View>
          {askUsername && needsUsername && (
            <View style={s.findable}>
              <Text style={s.findableTitle}>{c("Choose your username")}</Text>
              <Body small>
                {c("A few people can share a name. Your username is only yours, so friends can be sure they've found you.")}
              </Body>
              {!hasName && (
                <Field
                  label={c("Your public name")}
                  value={name}
                  onChangeText={setName}
                  maxLength={40}
                />
              )}
              <UsernameField
                c={c}
                value={usernameDraft}
                status={usernameDraft === lostUsername ? "taken" : usernameCheck.status}
                suggestions={usernameCheck.suggestions}
                onChange={setUsernameDraft}
              />
              <Button
                title={c("Save username")}
                disabled={busy || !usernameOk || (!hasName && name.trim().length < 2)}
                onPress={() =>
                  void run(async () => {
                    await saveUsername(usernameDraft);
                    setAskUsername(false);
                  }).then((ok) => ok && searchPeople(true))
                }
              />
              <TextAction title={c("Not now")} onPress={() => setAskUsername(false)} />
            </View>
          )}
          <TextAction title={c("Friend search settings")} onPress={() => setFinding(!finding)} />
          {finding && (
            <>
              {hasName && !editingFindable ? (
                <View style={[s.findable, s.findableRow]}>
                  <Text style={s.findableLabel}>
                    {(discoverable
                      ? c("Friends can find you as {name}.")
                      : c("Search can't find you. Friends can still add you with your link.")
                    ).replace("{name}", myUsername ? `${name} (@${myUsername})` : name)}
                  </Text>
                  {savedFlash ? (
                    <Text style={s.saved}>{c("Saved")} ✓</Text>
                  ) : (
                    <TextAction
                      title={c("Change")}
                      onPress={() => {
                        setEditingFindable(true);
                        setUsernameDraft(myUsername ?? usernameSeed(name));
                      }}
                    />
                  )}
                </View>
              ) : (
                // How others find you, in plain view: a name and one switch.
                <View style={s.findable}>
                  <Text style={s.findableTitle}>{c("How friends find you")}</Text>
                  <Field
                    label={c("Your public name")}
                    value={name}
                    onChangeText={setName}
                    maxLength={40}
                  />
                  {usernamesOn && (
                    <UsernameField
                      c={c}
                      value={usernameDraft}
                      status={usernameDraft === lostUsername ? "taken" : usernameCheck.status}
                      suggestions={usernameCheck.suggestions}
                      onChange={setUsernameDraft}
                    />
                  )}
                  <View style={s.findableRow}>
                    <Text style={s.findableLabel}>
                      {c("Let members find me by this name")}
                    </Text>
                    <Switch
                      {...switchColors}
                      accessibilityLabel={c("Let members find me by this name")}
                      value={discoverable}
                      onValueChange={setDiscoverable}
                    />
                  </View>
                  <Body small>
                    {c(
                      "Only your chosen name appears in search. Your email stays private.",
                    )}
                  </Body>
                  <Button
                    title={c("Save")}
                    disabled={busy || name.trim().length < 2 || (usernamesOn && !usernameOk)}
                    onPress={() =>
                      void run(async () => {
                        if (usernamesOn && usernameDraft !== myUsername)
                          await saveUsername(usernameDraft);
                        await act("directory", { name, discoverable });
                      }).then((ok) => {
                        if (!ok) return;
                        setEditingFindable(false);
                        setSavedFlash(true);
                      })
                    }
                  />
                  {hasName && (
                    <TextAction
                      icon="refresh"
                      title={c("Make a new friend link (the old one stops working)")}
                      disabled={busy}
                      onPress={() => void shareFriendLink(true)}
                    />
                  )}
                </View>
              )}
            </>
          )}
          {results?.length === 0 && <Body>{c("No one found with that name. They may not have turned on “Let members find me” yet.")}</Body>}
          {results?.filter((person) => !links.some((link) => link.peer === person.peer)).map((person) => (
            <Card key={person.peer}>
              <Body>{person.name}</Body>
              {!!person.username && <Body small>@{person.username}</Body>}
              <TextAction icon="person-add-outline" title={c("Add friend")} disabled={busy || !hasName}
                onPress={() => void run(async () => {
                  await act("request", { peer: person.peer });
                  track("friend_request_sent");
                  setFriendTab("requests");
                })} />
            </Card>
          ))}
          <View accessibilityRole="tablist" style={s.friendTabs}>
            <Pressable accessibilityRole="tab" accessibilityState={{ selected: friendTab === "friends" }}
              onPress={() => setFriendTab("friends")} style={[s.friendTab, friendTab === "friends" && s.friendTabOn]}>
              <Text style={[s.tabText, friendTab === "friends" && { color: colors.ink }]}>{c("My Friends")}</Text>
            </Pressable>
            <Pressable accessibilityRole="tab" accessibilityState={{ selected: friendTab === "requests" }}
              accessibilityLabel={c("Friend Requests") + (requestCount > 0 ? ` · ${requestCount.toLocaleString(profile.language)}` : "")}
              onPress={() => setFriendTab("requests")} style={[s.friendTab, friendTab === "requests" && s.friendTabOn]}>
              <View style={s.tabLabel}>
                <Text style={[s.tabText, friendTab === "requests" && { color: colors.ink }]}>{c("Friend Requests")}</Text>
                <UnreadBadge compact language={profile.language} count={requestCount} />
              </View>
            </Pressable>
          </View>
          {friendTab === "requests" && !pending.length && <Body>{c("No friend requests.")}</Body>}
          {friendTab === "requests" && pending.map((l) => (
            <View key={l.id} style={s.requestCard}>
              <View style={s.requestHeader}>
                <CelestialAvatar variant={avatarVariant(l.peer)} size={44} />
                <View style={s.rowWho}>
                  <Text style={s.rowName}>{l.name}</Text>
                  {!!l.username && <Text style={s.rowHandle}>@{l.username}</Text>}
                  <View style={s.requestStatus}>
                    <Ionicons name={l.outgoing ? "time-outline" : "person-add-outline"} size={14} color={colors.muted} />
                    <Text style={s.rowHandle}>{c(l.outgoing ? "Request sent" : "Friend request")}</Text>
                  </View>
                </View>
              </View>
              <View style={s.requestActions}>
                {!l.outgoing && (
                  <TextAction
                    icon="checkmark-outline"
                    title={c("Accept")}
                    disabled={busy}
                    onPress={() => void run(() => act("accept", { id: l.id }))}
                  />
                )}
                <TextAction
                  icon="close-outline"
                  title={c(l.outgoing ? "Cancel request" : "Decline")}
                  disabled={busy}
                  onPress={() => void run(() => act("decline", { id: l.id }))}
                />
                <TextAction
                  icon="ban-outline"
                  title={c("Block")}
                  disabled={busy}
                  onPress={() => void run(() => act("block", { peer: l.peer }))}
                />
              </View>
            </View>
          ))}
          {friendTab === "friends" && (accepted.length ? accepted.map((friend) => {
            const count = unreadByFriend.get(friend.id) ?? 0;
            const title = friend.username ? `${friend.name} · @${friend.username}` : friend.name;
            return (
              <View key={friend.id} style={s.friendManagementRow}>
                <Pressable accessibilityRole="button"
                  accessibilityLabel={tabLabel(`${c("Chat")}: ${title}`, count)}
                  disabled={busy} onPress={() => void run(() => open(friend))}
                  style={s.friendManagementChat}>
                  <Text style={s.rowName}>{title}</Text>
                  <UnreadBadge language={profile.language} count={count} />
                </Pressable>
                <FriendOptions label={`${c("More")} · ${friend.name}`} disabled={busy}
                  removeLabel={c("Remove friend")} blockLabel={c("Block")}
                  onRemove={() => void run(() => act("remove", { id: friend.id }))}
                  onBlock={() => void run(() => act("block", { peer: friend.peer }))} />
              </View>
            );
          }) : <Body>{c("No friends yet.")}</Body>)}
          {!!blocked.length && (
            <Disclosure title={c("Blocked members")}>
              {blocked.map((p) => (
                <TextAction
                  key={p.peer}
                  title={`${c("Unblock")} · ${p.name}${p.username ? ` (@${p.username})` : ""}`}
                  disabled={busy}
                  onPress={() =>
                    void run(() => act("unblock", { peer: p.peer }))
                  }
                />
              ))}
            </Disclosure>
          )}
        </>
      )}
    </Screen>
  );
}

// Reporting one message from a friend, with a short reason.
function ReportMessage({
  busy,
  c,
  onReport,
  onCancel,
}: {
  busy: boolean;
  c: (key: string) => string;
  onReport: (reason: string) => void;
  onCancel: () => void;
}) {
  const [reason, setReason] = useState("");
  return (
    <>
      <Field
        label={c("Reason for report")}
        value={reason}
        onChangeText={setReason}
        maxLength={500}
      />
      <Button
        title={c("Report")}
        disabled={busy || reason.trim().length < 3}
        onPress={() => onReport(reason)}
      />
      <TextAction title={c("Cancel")} onPress={onCancel} />
    </>
  );
}

const s = StyleSheet.create({
  lede: { fontSize: 15, lineHeight: 22, color: colors.muted },
  tabs: {
    flexDirection: "row",
    gap: 4,
    padding: 4,
    borderRadius: 24,
    backgroundColor: colors.pale,
  },
  tab: {
    flex: 1,
    minHeight: 44,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  tabOn: {
    backgroundColor: colors.white,
    boxShadow: "0px 2px 8px rgba(48,44,40,0.12)",
  },
  tabLabel: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "center", gap: 5 },
  tabText: {
    flexShrink: 1,
    fontSize: 15,
    fontWeight: "600",
    color: colors.muted,
    textAlign: "center",
  },
  intro: { fontSize: 14, lineHeight: 20, color: colors.muted },
  actions: { flexDirection: "row", gap: 16, flexWrap: "wrap" },
  requestCard: { padding: 16, gap: 14, borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  requestHeader: { flexDirection: "row", alignItems: "center", gap: 12 },
  requestStatus: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 3 },
  requestActions: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 16, paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.line },
  list: {
    backgroundColor: colors.white,
    borderRadius: 20,
    padding: 6,
    boxShadow:
      "0px 1px 2px rgba(48,44,40,0.05), 0px 8px 22px rgba(48,44,40,0.06)",
  },
  row: {
    minHeight: 68,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: "transparent",
  },
  rowLine: { borderBottomColor: colors.line },
  unreadRow: { borderColor: colors.gold + "80", borderRadius: 14, flexWrap: "wrap" },
  unreadWho: { minWidth: 64 },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontSize: 16, fontWeight: "700", color: colors.ink },
  rowWho: { flex: 1, minWidth: 0, gap: 2 },
  rowName: { fontSize: 16, fontWeight: "600", color: colors.ink },
  rowHandle: { fontSize: 13, color: colors.muted },
  note: { fontSize: 13, lineHeight: 19, color: colors.muted },
  topActions: { flexDirection: "row", flexWrap: "wrap", gap: 12, alignItems: "center" },
  searchBar: { flex: 1, flexBasis: 0, minWidth: 120, flexDirection: "row", alignItems: "center", minHeight: 48, borderWidth: 1, borderColor: colors.line, borderRadius: 18, backgroundColor: colors.white, paddingRight: 12 },
  searchIcon: { width: 44, minHeight: 48, alignItems: "center", justifyContent: "center" },
  searchInput: { flex: 1, minWidth: 0, color: colors.ink, fontSize: 16, paddingVertical: 12, backgroundColor: "transparent" },
  shareLink: { flexDirection: "row", gap: 8, alignItems: "center", minHeight: 48, maxWidth: "42%" },
  topActionText: { flexShrink: 1, fontSize: 14, lineHeight: 20, fontWeight: "500", color: colors.goldInk },
  friendManagementRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  friendManagementChat: { flex: 1, minHeight: 52, paddingVertical: 8, gap: 5, alignItems: "flex-start", justifyContent: "center" },
  friendTabs: { flexDirection: "row", borderBottomWidth: 1, borderColor: colors.line },
  friendTab: { flex: 1, minHeight: 48, alignItems: "center", justifyContent: "center", paddingHorizontal: 8, paddingVertical: 12, borderBottomWidth: 2, borderBottomColor: "transparent" },
  friendTabOn: { borderBottomColor: colors.gold },
  findable: {
    gap: 10,
    padding: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
  },
  findableTitle: { fontSize: 16, fontWeight: "600", color: colors.ink },
  findableRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  findableLabel: { flex: 1, fontSize: 15, lineHeight: 21, color: colors.ink },
  saved: { fontSize: 15, fontWeight: "600", color: colors.goldInk },
});
