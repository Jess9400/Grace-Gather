import { useCallback, useEffect, useRef, useState } from "react";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { Platform, Pressable, Share, StyleSheet, Switch, Text, TextInput, View } from "react-native";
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
  DiscussionRoom,
  StartDiscussion,
} from "../components/Discussions";
import { useApp } from "../lib/state";
import { useCommunity } from "../lib/discussion-state";
import { friends, markFriendMessagesRead, friendInvite, friendLinkUrl, type Friend, type Message, friendUsername } from "../lib/friends";
import { friendCopy } from "../lib/friends-copy";
import { cleanUsername, usernameSeed, usernameShapeOk } from "../lib/username";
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

// "Your people": discussions anyone can start and join, and 1:1 chats with
// friends. Every link to discussions in the app leads here.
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
  const [view, setView] = useState<"discussions" | "friends">(
      params.view === "friends" || params.view === "find" || !!params.add
        ? "friends"
        : "discussions",
    ),
    [topic, setTopic] = useState<string | null>(params.topic ?? null),
    [starting, setStarting] = useState(params.compose === "1"),
    [finding, setFinding] = useState(params.view === "find");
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
            openedFromNotice.current = friend.id;
            void friends("messages", { id: friend.id })
              .then((messages: Message[]) => {
                if (!alive) return;
                setMessages(messages);
                setOlder(messages.length === 50);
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
  // Discussions use the same public name as friend search; choosing one here
  // never makes anyone findable.
  const saveName = (next: string) =>
    run(async () => {
      await act("directory", { name: next, discoverable });
      setName(next);
    });
  if (starting)
    return (
      <StartDiscussion
        myName={hasName ? name : ""}
        onSaveName={saveName}
        initialTitle={getStudyDiscussionTopic()}
        verse={verse}
        onBack={() => setStarting(false)}
        onDone={() => {
          clearStudyDiscussionTopic();
          setStarting(false);
          setView("discussions");
        }}
      />
    );
  if (topic)
    return (
      <DiscussionRoom
        topicId={topic}
        myName={hasName ? name : ""}
        onSaveName={saveName}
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
            ["discussions", "Discussions"],
            ["friends", "Friends"],
          ] as const
        ).map(([id, title]) => (
          <Pressable
            key={id}
            accessibilityRole="tab"
            accessibilityState={{ selected: view === id }}
            onPress={() => {
              setNotice("");
              setView(id);
            }}
            style={[s.tab, view === id && s.tabOn]}
          >
            <Text style={[s.tabText, view === id && { color: colors.ink }]}>
              {c(title)}
            </Text>
          </Pressable>
        ))}
      </View>
      {view === "discussions" ? (
        <Discussions
          initialFilter={params.view === "mine" ? "mine" : "all"}
          verse={verse}
          onClearVerse={() => setVerse(null)}
          onOpen={setTopic}
          onStart={() => setStarting(true)}
        />
      ) : (
        <>
          <Text style={s.intro}>
            {c(
              "Private messages with people you've met, just between the two of you.",
            )}
          </Text>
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
              <Text style={s.topActionText}>{c("Share my friend link")}</Text>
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
              onPress={() => setFriendTab("requests")} style={[s.friendTab, friendTab === "requests" && s.friendTabOn]}>
              <Text style={[s.tabText, friendTab === "requests" && { color: colors.ink }]}>{c("Friend Requests")}{pending.length ? ` (${pending.length})` : ""}</Text>
            </Pressable>
          </View>
          {friendTab === "requests" && !pending.length && <Body>{c("No friend requests.")}</Body>}
          {friendTab === "requests" && pending.map((l) => (
            <Card key={l.id}>
              <Body>{l.name}</Body>
              <Body small>
                {l.username ? `@${l.username} · ` : ""}
                {c(l.outgoing ? "Request sent" : "Requests")}
              </Body>
              <View style={s.actions}>
                {!l.outgoing && (
                  <TextAction
                    title={c("Accept")}
                    disabled={busy}
                    onPress={() => void run(() => act("accept", { id: l.id }))}
                  />
                )}
                <TextAction
                  title={c(l.outgoing ? "Cancel request" : "Decline")}
                  disabled={busy}
                  onPress={() => void run(() => act("decline", { id: l.id }))}
                />
                <TextAction
                  title={c("Block")}
                  disabled={busy}
                  onPress={() => void run(() => act("block", { peer: l.peer }))}
                />
              </View>
            </Card>
          ))}
          {friendTab === "friends" && (accepted.length ? (
            <View style={s.list}>
              {accepted.map((l, i) => (
                <Pressable
                  key={l.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${c("Chat")}: ${l.name}`}
                  disabled={busy}
                  onPress={() => void run(() => open(l))}
                  style={({ pressed }) => [
                    s.row,
                    i < accepted.length - 1 && s.rowLine,
                    pressed && { opacity: 0.6 },
                  ]}
                >
                  <CelestialAvatar variant={avatarVariant(l.peer)} size={40} />
                  <View style={s.rowWho}>
                    <Text numberOfLines={1} style={s.rowName}>
                      {l.name}
                    </Text>
                    {!!l.username && (
                      <Text numberOfLines={1} style={s.rowHandle}>
                        @{l.username}
                      </Text>
                    )}
                  </View>
                  <Ionicons
                    name="chevron-forward"
                    size={18}
                    color={colors.muted}
                  />
                </Pressable>
              ))}
            </View>
          ) : (
            <Body>
              {c("No friends yet.")}
            </Body>
          ))}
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

type UsernameStatus =
  | "empty"
  | "mine"
  | "invalid"
  | "checking"
  | "free"
  | "taken"
  | "reserved"
  | "error";
const usernameReasons: Record<string, UsernameStatus> = {
  username_taken: "taken",
  username_reserved: "reserved",
};
// Asks the server, a moment after typing stops, whether a username is free.
function useUsernameCheck(value: string, mine: string | null, enabled: boolean) {
  const [result, setResult] = useState<{
    value: string;
    status: UsernameStatus;
    suggestions: string[];
  } | null>(null);
  const shapeOk = usernameShapeOk(value);
  useEffect(() => {
    if (!enabled || !shapeOk || value === mine) return;
    let live = true;
    const timer = setTimeout(() => {
      friendUsername("check", { username: value })
        .then((r) => {
          if (!live) return;
          setResult({
            value,
            status: r.available
              ? "free"
              : (usernameReasons[r.reason ?? ""] ?? "invalid"),
            suggestions: r.suggestions ?? [],
          });
        })
        .catch(() => {
          if (live) setResult({ value, status: "error", suggestions: [] });
        });
    }, 400);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [value, mine, shapeOk, enabled]);
  const status: UsernameStatus = !value
    ? "empty"
    : value === mine
      ? "mine"
      : !shapeOk
        ? "invalid"
        : result?.value === value
          ? result.status
          : "checking";
  return {
    status,
    suggestions: result?.value === value ? result.suggestions : [],
    ok: status === "free" || status === "mine",
  };
}

// The username box: "@" in front, what is wrong or free underneath, and a few
// free alternatives to tap when the one typed is taken.
function UsernameField({
  c,
  value,
  status,
  suggestions,
  onChange,
}: {
  c: (key: string) => string;
  value: string;
  status: UsernameStatus;
  suggestions: string[];
  onChange: (value: string) => void;
}) {
  const message =
    status === "free"
      ? c("@{username} is free.").replace("{username}", value)
      : status === "mine"
        ? c("This is your username.")
        : status === "checking"
          ? c("Checking…")
          : status === "taken"
            ? c("That username is taken.")
            : status === "reserved"
              ? c("That username isn't available.")
              : status === "error"
                ? c("Could not check this username. Please try again.")
                : c("At least 3 letters or numbers, starting with a letter. You can also use _ and .");
  return (
    <View style={{ gap: 4 }}>
      <Field
        label={c("Username")}
        value={`@${value}`}
        onChangeText={(text) => onChange(cleanUsername(text))}
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={21}
      />
      <Text
        accessibilityLiveRegion="polite"
        style={[
          s.handleStatus,
          (status === "free" || status === "mine") && { color: colors.goldInk },
        ]}
      >
        {(status === "free" || status === "mine") && "✓ "}
        {message}
      </Text>
      {suggestions.length > 0 && (
        <View style={s.handleSuggestions}>
          <Text style={s.handleStatus}>{c("Free:")}</Text>
          {suggestions.map((suggestion) => (
            <Pressable
              key={suggestion}
              accessibilityRole="button"
              onPress={() => onChange(suggestion)}
              style={({ pressed }) => [s.handleChip, pressed && { opacity: 0.7 }]}
            >
              <Text style={s.handleChipText}>@{suggestion}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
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
  tabText: {
    fontSize: 15,
    fontWeight: "600",
    color: colors.muted,
    textAlign: "center",
  },
  intro: { fontSize: 14, lineHeight: 20, color: colors.muted },
  actions: { flexDirection: "row", gap: 16, flexWrap: "wrap" },
  list: {
    backgroundColor: colors.white,
    borderRadius: 20,
    paddingVertical: 4,
    paddingHorizontal: 16,
    boxShadow:
      "0px 1px 2px rgba(48,44,40,0.05), 0px 8px 22px rgba(48,44,40,0.06)",
  },
  row: { minHeight: 68, flexDirection: "row", alignItems: "center", gap: 12 },
  rowLine: { borderBottomWidth: 1, borderBottomColor: colors.line },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontSize: 16, fontWeight: "700", color: colors.ink },
  rowWho: { flex: 1, minWidth: 0, gap: 2 },
  handleStatus: { fontSize: 14, lineHeight: 20, color: colors.muted },
  handleSuggestions: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
  },
  handleChip: {
    minHeight: 36,
    justifyContent: "center",
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.line,
  },
  handleChipText: { fontSize: 14, color: colors.ink },
  rowName: { fontSize: 16, fontWeight: "600", color: colors.ink },
  rowHandle: { fontSize: 13, color: colors.muted },
  note: { fontSize: 13, lineHeight: 19, color: colors.muted },
  topActions: { flexDirection: "row", flexWrap: "wrap", gap: 12, alignItems: "center" },
  searchBar: { flex: 1, flexBasis: 0, minWidth: 120, flexDirection: "row", alignItems: "center", minHeight: 48, borderWidth: 1, borderColor: colors.line, borderRadius: 18, backgroundColor: colors.white, paddingRight: 12 },
  searchIcon: { width: 44, minHeight: 48, alignItems: "center", justifyContent: "center" },
  searchInput: { flex: 1, minWidth: 0, color: colors.ink, fontSize: 16, paddingVertical: 12, backgroundColor: "transparent" },
  shareLink: { flexDirection: "row", gap: 8, alignItems: "center", minHeight: 48, maxWidth: "42%" },
  topActionText: { flexShrink: 1, fontSize: 14, lineHeight: 20, fontWeight: "500", color: colors.goldInk },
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
